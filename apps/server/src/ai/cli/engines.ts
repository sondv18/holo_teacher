// SPDX-License-Identifier: GPL-3.0-or-later
// Claude và Codex chạy qua CLI đã cài trên máy, bằng THUÊ BAO người dùng đã đăng nhập (Claude Pro/Max, ChatGPT).
// Ba lớp chặn chi phí: (1) env chỉ allowlist, xóa mọi biến API key/billing (env.ts); (2) cờ ép đăng nhập thuê bao
// (Claude forceLoginMethod=claudeai, Codex forced_login_method=chatgpt); (3) trước mỗi lượt hỏi `auth status` /
// `login status`, không xác nhận được là thuê bao thì DỪNG. Không fallback sang API, không đọc token của CLI.
// HOLO Teacher chỉ cần sinh chữ: Claude không được cấp công cụ nào (--tools ""), không MCP; Codex sandbox
// read-only, tắt shell/ứng dụng/trình duyệt. Thư mục làm việc là thư mục tạm rỗng, xóa sau mỗi lượt.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AI_CLI_ENGINES, type AiCliEngine, type AiCliEngineStatusDto, type AiUsage } from '@teacher/shared';
import { AppError } from '../../core/errors.ts';
import { scrubKey, type ChatRequest, type ChatResult } from '../clients.ts';
import { resolveBinary } from './binary.ts';
import { subscriptionEnv } from './env.ts';
import { runCli } from './runner.ts';

type Any = Record<string, any>;

export const CLI_LIMITS = {
  /** Thời gian tối đa một lượt sinh nội dung */
  runMs: 10 * 60_000,
  /** Lệnh kiểm tra (--version, auth status) */
  checkMs: 20_000,
};

export const engineLabel = (k: AiCliEngine): string => AI_CLI_ENGINES.find((e) => e.id === k)!.label;

// ---------- trạng thái
type Method = AiCliEngineStatusDto['method'];

async function version(bin: string): Promise<string | null> {
  try {
    const r = await runCli({ bin, args: ['--version'], env: subscriptionEnv('claude'), timeoutMs: CLI_LIMITS.checkMs });
    return /\d+\.\d+\.\d+/.exec(`${r.stdout}${r.stderr}`)?.[0] ?? null;
  } catch {
    return null;
  }
}

/**
 * Hỏi CLI đang đăng nhập bằng gì. Chỉ coi là thuê bao khi CLI nói rõ như vậy (danh sách cho phép, không đoán).
 * Không đọc file đăng nhập; không trả chi tiết (có email) về trình duyệt.
 */
async function authMethod(kind: AiCliEngine, bin: string): Promise<{ authenticated: boolean; method: Method }> {
  try {
    if (kind === 'claude') {
      const r = await runCli({ bin, args: ['auth', 'status'], env: subscriptionEnv('claude'), timeoutMs: CLI_LIMITS.checkMs });
      let j: Any;
      try {
        j = JSON.parse(r.stdout.trim());
      } catch {
        return { authenticated: false, method: 'unknown' };
      }
      if (j.loggedIn !== true) return { authenticated: false, method: 'unknown' };
      const am = String(j.authMethod ?? '').toLowerCase();
      const prov = String(j.apiProvider ?? '').toLowerCase();
      const firstParty = prov === '' || prov === 'firstparty';
      if (firstParty && ['claude.ai', 'claudeai', 'oauth', 'subscription'].includes(am)) return { authenticated: true, method: 'subscription' };
      return { authenticated: true, method: /api|console|key/.test(am) || !firstParty ? 'api' : 'unknown' };
    }
    const r = await runCli({ bin, args: ['login', 'status'], env: subscriptionEnv('codex'), timeoutMs: CLI_LIMITS.checkMs });
    const out = `${r.stdout}\n${r.stderr}`;
    if (r.code !== 0 || /not logged in/i.test(out)) return { authenticated: false, method: 'unknown' };
    if (/api[ _-]?key/i.test(out)) return { authenticated: true, method: 'api' };
    if (/chatgpt/i.test(out)) return { authenticated: true, method: 'subscription' };
    return { authenticated: true, method: 'unknown' };
  } catch {
    return { authenticated: false, method: 'unknown' };
  }
}

function reasonOf(kind: AiCliEngine, s: Omit<AiCliEngineStatusDto, 'reason' | 'ready' | 'id'>): string {
  const name = engineLabel(kind);
  const plan = AI_CLI_ENGINES.find((e) => e.id === kind)!.plan;
  if (!s.installed) return `Chưa cài ${name} trên máy này.`;
  if (!s.authenticated) return `${name} chưa đăng nhập. Bấm "Đăng nhập bằng thuê bao" và đăng nhập tài khoản ${plan} trong trình duyệt.`;
  if (s.method === 'api') return `${name} đang đăng nhập bằng API key (tính phí theo lượt). HOLO Teacher chỉ dùng thuê bao: hãy đăng nhập lại bằng tài khoản ${plan}.`;
  if (s.method !== 'subscription') return `Không xác nhận được ${name} đang dùng thuê bao, nên HOLO Teacher không dùng. Hãy đăng nhập lại bằng tài khoản ${plan}.`;
  return `Sẵn sàng: ${name} đăng nhập bằng thuê bao ${plan}. Không dùng API key, không tính phí theo lượt.`;
}

export async function engineStatus(kind: AiCliEngine): Promise<AiCliEngineStatusDto> {
  const bin = resolveBinary(kind).path;
  const base = bin
    ? { installed: true, version: await version(bin), ...(await authMethod(kind, bin)) }
    : { installed: false, version: null, authenticated: false, method: 'unknown' as Method };
  const ready = base.installed && base.authenticated && base.method === 'subscription';
  return { id: kind, ...base, ready, reason: reasonOf(kind, base) };
}

// ---------- lỗi → tiếng Việt
export type CliFailure = 'quota' | 'auth' | 'version' | 'model' | 'network' | 'other';

export function classifyCliError(text: string): CliFailure {
  const t = text ?? '';
  if (/usage limit|rate.?limit|quota|limit reached|hit your limit|too many requests|\b429\b|out of credits|5-hour limit|weekly limit|hạn mức/i.test(t)) return 'quota';
  if (/not logged in|log ?in again|please (run )?\S*\s*login|unauthori[sz]ed|authentication|\b40[13]\b|(token|session) (has )?expired|invalid.{0,12}(token|credential)|forceLoginMethod|forced_login_method/i.test(t))
    return 'auth';
  if (/unexpected argument|unknown (option|argument)|unrecognized (option|argument)|unknown feature flag|found argument .* which wasn't expected/i.test(t)) return 'version';
  if (/model.{0,60}(not found|not exist|not supported|invalid|unavailable|does not have access|not available)|invalid model|unknown model/i.test(t)) return 'model';
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|ECONNRESET|EAI_AGAIN|network|fetch failed|getaddrinfo|socket hang up|connection (error|refused|reset|closed)|stream disconnected/i.test(t)) return 'network';
  return 'other';
}

/** Che key và email trong chi tiết lỗi trước khi trả về / ghi nhật ký. */
export function scrubCli(text: string): string {
  return scrubKey(text)
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '***@***')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cliFailureMessage(kind: AiCliEngine, raw: string): string {
  const name = engineLabel(kind);
  const d = scrubCli(raw).slice(0, 200);
  const tail = d ? ` (chi tiết: ${d})` : '';
  switch (classifyCliError(raw)) {
    case 'quota':
      return `${name}: đã hết hạn mức của gói thuê bao (giới hạn theo 5 giờ hoặc theo tuần). Chờ hạn mức khôi phục rồi thử lại; HOLO Teacher không chuyển sang API trả phí.${tail}`;
    case 'auth':
      return `${name}: chưa đăng nhập hoặc phiên đăng nhập đã hết hạn. Quản trị vào Cài đặt → AI, bấm "Đăng nhập bằng thuê bao".${tail}`;
    case 'version':
      return `${name}: phiên bản cài trên máy quá cũ, không nhận tùy chọn của HOLO Teacher. Cập nhật ${name} lên bản mới rồi thử lại.${tail}`;
    case 'model':
      return `${name}: model đã chọn không dùng được với tài khoản này. Để trống ô Model trong Cài đặt → AI để dùng model mặc định.${tail}`;
    case 'network':
      return `${name}: không kết nối được máy chủ AI. Kiểm tra mạng Internet rồi thử lại.${tail}`;
    default:
      return `${name} báo lỗi${d ? `: ${d}` : '. Hãy thử lại.'}`;
  }
}

// ---------- chạy
export interface CliChatRequest extends ChatRequest {
  /** Trống = model mặc định của CLI */
  model: string;
  /** Có dòng sự kiện mới (kể cả khi AI đang suy nghĩ, chưa ra chữ): để bộ đếm chờ không cắt ngang */
  onAlive?: () => void;
}

const abortError = () => Object.assign(new Error('Đã dừng'), { name: 'AbortError' });

/** Chặn trước khi chạy: phải cài, phải đăng nhập bằng thuê bao. Không xác nhận được → dừng, không fallback. */
async function requireSubscription(kind: AiCliEngine): Promise<string> {
  const name = engineLabel(kind);
  const bin = resolveBinary(kind).path;
  if (!bin) throw new AppError(409, 'AI_CLI_MISSING', `Chưa cài ${name} trên máy này. Quản trị vào Cài đặt → AI để cài ${name}.`);
  const a = await authMethod(kind, bin);
  if (!a.authenticated || a.method !== 'subscription') {
    const s = reasonOf(kind, { installed: true, version: null, ...a });
    throw new AppError(409, a.method === 'api' ? 'AI_CLI_API_BILLING' : 'AI_CLI_NOT_SUBSCRIPTION', `${s} (Cài đặt → AI)`);
  }
  return bin;
}

export async function cliChat(kind: AiCliEngine, r: CliChatRequest): Promise<ChatResult> {
  const bin = await requireSubscription(kind);
  if (r.signal?.aborted) throw abortError();
  // <tạm>/work: thư mục làm việc RỖNG của CLI; file lời nhắc hệ thống để ngoài nó
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'holo-teacher-ai-'));
  const work = path.join(dir, 'work');
  fs.mkdirSync(work);
  try {
    return kind === 'claude' ? await runClaude(bin, dir, work, r) : await runCodex(bin, work, r);
  } finally {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      /* Windows có thể còn giữ file vài giây; thư mục tạm sẽ được hệ thống dọn */
    }
  }
}

/** Tham số Claude: in ra JSONL, không công cụ, không MCP, không nạp cài đặt của người dùng, ép đăng nhập thuê bao. */
export function claudeArgs(model: string, systemFile: string): string[] {
  const args = [
    '-p',
    '--output-format', 'stream-json',
    '--verbose',
    '--include-partial-messages',
    '--tools', '',
    '--strict-mcp-config',
    '--setting-sources', 'project,local',
    '--disable-slash-commands',
    '--no-session-persistence',
    '--system-prompt-file', systemFile,
    '--settings', JSON.stringify({ forceLoginMethod: 'claudeai' }),
  ];
  if (model) args.push('--model', model);
  return args;
}

async function runClaude(bin: string, dir: string, work: string, r: CliChatRequest): Promise<ChatResult> {
  const systemFile = path.join(dir, 'system.txt');
  fs.writeFileSync(systemFile, r.system, 'utf8');
  let deltas = '';
  const messages: string[] = [];
  let result: string | null = null;
  let resultError = false;
  let overage = false;
  let quota = false;
  const usage: AiUsage = { inputTokens: 0, outputTokens: 0 };
  const ac = new AbortController();
  const stop = () => ac.abort();
  r.signal?.addEventListener('abort', stop, { once: true });
  try {
    const res = await runCli({
      bin,
      args: claudeArgs(r.model, systemFile),
      cwd: work,
      env: subscriptionEnv('claude'),
      stdin: r.user,
      signal: ac.signal,
      timeoutMs: CLI_LIMITS.runMs,
      onLine: (line) => {
        let m: Any;
        try {
          m = JSON.parse(line);
        } catch {
          return;
        }
        r.onAlive?.();
        if (m.type === 'stream_event') {
          const ev = m.event ?? {};
          if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta' && typeof ev.delta.text === 'string') {
            deltas += ev.delta.text;
            r.onDelta?.(ev.delta.text);
          }
        } else if (m.type === 'assistant') {
          const text = (m.message?.content ?? []).filter((c: Any) => c?.type === 'text').map((c: Any) => String(c.text ?? '')).join('');
          if (text) messages.push(text);
        } else if (m.type === 'rate_limit_event') {
          const info = m.rate_limit_info ?? {};
          // Hết hạn mức thuê bao mà Claude chuyển sang "dùng vượt mức" (tính tiền thêm): dừng ngay, không phát sinh phí.
          if (info.isUsingOverage === true) {
            overage = true;
            ac.abort();
          } else if (info.status === 'rejected') quota = true;
        } else if (m.type === 'result') {
          result = typeof m.result === 'string' ? m.result : null;
          resultError = m.is_error === true || (m.subtype !== undefined && m.subtype !== 'success');
          const u = m.usage ?? {};
          usage.inputTokens = Number(u.input_tokens ?? 0) + Number(u.cache_creation_input_tokens ?? 0) + Number(u.cache_read_input_tokens ?? 0);
          usage.outputTokens = Number(u.output_tokens ?? 0);
        }
      },
    });
    if (overage)
      throw new AppError(
        402,
        'AI_CLI_OVERAGE',
        'Claude: đã hết hạn mức thuê bao và đang chuyển sang tính phí dùng vượt mức. HOLO Teacher đã dừng để không phát sinh phí. Chờ hạn mức khôi phục rồi thử lại.',
      );
    if (res.aborted) throw abortError();
    if (res.timedOut) throw new AppError(504, 'AI_TIMEOUT', `Claude chạy quá ${Math.round(CLI_LIMITS.runMs / 60_000)} phút, đã dừng. Hãy thử lại.`);
    const text = result ?? (messages.join('\n') || deltas);
    if (resultError || res.code !== 0 || !text.trim()) {
      const raw = [quota ? 'usage limit reached' : '', resultError ? (result ?? '') : '', res.stderr, res.code !== 0 && !res.stderr ? res.stdout.slice(-500) : ''].filter(Boolean).join(' ');
      throw new AppError(502, 'AI_CLI_ERROR', cliFailureMessage('claude', raw || `mã thoát ${res.code}`));
    }
    return { text, usage };
  } finally {
    r.signal?.removeEventListener('abort', stop);
  }
}

/** Tính năng cần tắt của Codex: chỉ tắt cái bản đang cài có (cờ lạ làm Codex báo lỗi và dừng). */
const CODEX_DISABLE = ['shell_tool', 'unified_exec', 'apps', 'plugins', 'browser_use', 'browser_use_external', 'computer_use', 'in_app_browser', 'image_generation', 'view_image', 'tool_suggest'];
const featureCache = new Map<string, Set<string>>();

async function codexFeatures(bin: string): Promise<Set<string>> {
  const hit = featureCache.get(bin);
  if (hit) return hit;
  const set = new Set<string>();
  try {
    const r = await runCli({ bin, args: ['features', 'list'], env: subscriptionEnv('codex'), timeoutMs: CLI_LIMITS.checkMs });
    for (const line of r.stdout.split(/\r?\n/)) {
      const name = /^([a-z0-9_]+)\s+/.exec(line.trim())?.[1];
      if (name) set.add(name);
    }
  } catch {
    /* bản cũ không có lệnh này */
  }
  if (set.size) featureCache.set(bin, set);
  return set;
}

/** Tham số Codex: JSONL, sandbox chỉ đọc, không hỏi duyệt, bỏ cấu hình riêng của người dùng, ép đăng nhập ChatGPT. */
export function codexArgs(model: string, dir: string, features: Set<string>): string[] {
  const args = [
    'exec', '-',
    '--json',
    '--sandbox', 'read-only',
    '--skip-git-repo-check',
    '--ephemeral',
    '--ignore-user-config',
    '--ignore-rules',
    '-C', dir,
    '-c', 'forced_login_method="chatgpt"',
    '-c', 'approval_policy="never"',
    '-c', 'web_search="disabled"',
  ];
  for (const f of CODEX_DISABLE) if (features.has(f)) args.push('--disable', f);
  if (model) args.push('-m', model);
  return args;
}

async function runCodex(bin: string, dir: string, r: CliChatRequest): Promise<ChatResult> {
  let final: string | null = null;
  let last: string | null = null;
  let fail: string | null = null;
  const usage: AiUsage = { inputTokens: 0, outputTokens: 0 };
  // Codex không có cờ system prompt ổn định giữa các bản: ghép vào đầu lời nhắc.
  const prompt = `${r.system}\n\n${r.user}`;
  const res = await runCli({
    bin,
    args: codexArgs(r.model, dir, await codexFeatures(bin)),
    cwd: dir,
    env: subscriptionEnv('codex'),
    stdin: prompt,
    signal: r.signal,
    timeoutMs: CLI_LIMITS.runMs,
    onLine: (line) => {
      let m: Any;
      try {
        m = JSON.parse(line);
      } catch {
        return;
      }
      r.onAlive?.();
      const type = String(m.type ?? '');
      if (type === 'item.completed' && m.item?.type === 'agent_message' && typeof m.item.text === 'string') {
        last = m.item.text;
        if (!m.item.phase || m.item.phase === 'final_answer') {
          final = m.item.text;
          r.onDelta?.(m.item.text);
        }
      } else if (type === 'turn.completed') {
        const u = m.usage ?? {};
        usage.inputTokens = Number(u.input_tokens ?? 0);
        usage.outputTokens = Number(u.output_tokens ?? 0) + Number(u.reasoning_output_tokens ?? 0);
      } else if (type === 'turn.failed' || type === 'error') {
        const e = m.error ?? m.message;
        fail = typeof e === 'string' ? e : String(e?.message ?? JSON.stringify(e ?? 'lỗi'));
      }
    },
  });
  if (res.aborted) throw abortError();
  if (res.timedOut) throw new AppError(504, 'AI_TIMEOUT', `Codex chạy quá ${Math.round(CLI_LIMITS.runMs / 60_000)} phút, đã dừng. Hãy thử lại.`);
  const text: string = final ?? last ?? '';
  if (fail || res.code !== 0 || !text.trim()) {
    const raw = [fail ?? '', res.stderr, res.code !== 0 && !res.stderr ? res.stdout.slice(-500) : ''].filter(Boolean).join(' ');
    throw new AppError(502, 'AI_CLI_ERROR', cliFailureMessage('codex', raw || `mã thoát ${res.code}`));
  }
  return { text, usage };
}
