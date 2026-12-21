// SPDX-License-Identifier: GPL-3.0-or-later
// AI thuê bao: Claude/Codex qua CLI đã cài, đăng nhập bằng thuê bao (Claude Pro/Max, ChatGPT). Dùng CLI giả lập, không gọi AI thật.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { Db } from '../apps/server/src/db/database.ts';
import { AppContext, type Actor } from '../apps/server/src/core/context.ts';
import { subscriptionEnv, strippedKeys } from '../apps/server/src/ai/cli/env.ts';
import { classifyCliError, cliFailureMessage } from '../apps/server/src/ai/cli/engines.ts';
import { pickAuthUrl, pickCode } from '../apps/server/src/ai/cli/login.ts';
import { setAiMode } from '../apps/server/src/teacher/ai.ts';
import { seedCatalog } from '../apps/server/src/teacher/catalog.ts';
import { Client, makeApp, setupOwner, sseEvents, type TestApp } from './helpers.ts';

const FAKE = path.resolve(__dirname, 'fixtures/fake-cli.mjs');
const LEAKS: Record<string, string> = {
  ANTHROPIC_API_KEY: 'sk-ant-api03-LEAKLEAKLEAK',
  ANTHROPIC_AUTH_TOKEN: 'LEAK-auth-token',
  ANTHROPIC_BASE_URL: 'https://leak.example.com',
  CLAUDE_CODE_USE_BEDROCK: '1',
  CLAUDE_CODE_USE_VERTEX: '1',
  CLAUDE_CODE_USE_FOUNDRY: '1',
  CLAUDE_CODE_OAUTH_TOKEN: 'LEAK-oauth',
  OPENAI_API_KEY: 'sk-proj-LEAKLEAKLEAK',
  CODEX_API_KEY: 'LEAK-codex-key',
  OPENAI_BASE_URL: 'https://leak.example.com/v1',
};
const QUESTIONS = JSON.stringify({ questions: [{ type: 'mcq', level: 1, stem: '3 × 4 = ?', options: ['12', '7', '1', '34'], answer: 'A', explanation: '3 × 4 = 12' }] });

interface Fake {
  dir: string;
  configure: (cfg: Record<string, unknown>) => void;
  calls: () => any[];
}
function fakeCli(kind: 'claude' | 'codex'): Fake {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `fake-${kind}-`));
  fs.copyFileSync(FAKE, path.join(dir, 'fake-cli.mjs'));
  const configure = (cfg: Record<string, unknown>) => {
    fs.writeFileSync(path.join(dir, 'fake-cli.json'), JSON.stringify({ kind, auth: 'subscription', reply: QUESTIONS, ...cfg }));
    fs.rmSync(path.join(dir, 'fake-cli-calls.jsonl'), { force: true });
  };
  configure({});
  const calls = () => {
    const f = path.join(dir, 'fake-cli-calls.jsonl');
    return fs.existsSync(f)
      ? fs
          .readFileSync(f, 'utf8')
          .trim()
          .split('\n')
          .map((l) => JSON.parse(l))
      : [];
  };
  return { dir, configure, calls };
}

const saved: Record<string, string | undefined> = {};
let claude: Fake;
let codex: Fake;
beforeAll(() => {
  for (const k of [...Object.keys(LEAKS), 'TC_CLAUDE_BIN', 'TC_CODEX_BIN']) saved[k] = process.env[k];
  Object.assign(process.env, LEAKS);
  claude = fakeCli('claude');
  codex = fakeCli('codex');
  process.env.TC_CLAUDE_BIN = path.join(claude.dir, 'fake-cli.mjs');
  process.env.TC_CODEX_BIN = path.join(codex.dir, 'fake-cli.mjs');
});
afterAll(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  for (const f of [claude, codex]) fs.rmSync(f.dir, { recursive: true, force: true });
});

async function prepare(engine: 'claude' | 'codex'): Promise<{ t: TestApp; owner: Client; lessonId: string }> {
  const t = await makeApp();
  seedCatalog(t.ctx);
  const owner = await setupOwner(t.app);
  const cat = await owner.ok('GET', '/catalog');
  const lesson = cat.lessons.find((l: any) => l.title === 'Bảng nhân 3');
  await owner.ok('PUT', '/ai/mode', { mode: 'subscription' });
  await owner.ok('PUT', '/ai/cli', { engine, models: { claude: 'sonnet', codex: '' } });
  return { t, owner, lessonId: lesson.id };
}

const run = async (owner: Client, lessonId: string) => sseEvents((await owner.req('POST', '/ai/run', { task: 'questions', lessonId, count: 1 })).body);

describe('AI thuê bao qua CLI: môi trường không lọt API key', () => {
  it('env cho CLI chỉ gồm biến được phép, không có biến tính phí API của cả hai hãng', () => {
    for (const kind of ['claude', 'codex'] as const) {
      const env = subscriptionEnv(kind);
      for (const k of strippedKeys()) expect(env[k], `${kind}: ${k}`).toBeUndefined();
      expect(JSON.stringify(env)).not.toContain('LEAK');
    }
    expect(strippedKeys()).toEqual(expect.arrayContaining(['ANTHROPIC_API_KEY', 'ANTHROPIC_BASE_URL', 'CLAUDE_CODE_USE_BEDROCK', 'OPENAI_API_KEY', 'CODEX_API_KEY']));
  });
});

describe('AI thuê bao: Claude', () => {
  afterEach(() => claude.configure({}));

  it('sinh câu hỏi bằng Claude: không cấp công cụ, lời nhắc qua stdin, thư mục tạm rỗng, ghi nhận dùng AI', async () => {
    const { t, owner, lessonId } = await prepare('claude');
    const ev = await run(owner, lessonId);
    const done = ev.find((e) => e.type === 'done');
    expect(done, JSON.stringify(ev)).toBeTruthy();
    expect(done.provider).toBe('Claude');
    expect(done.model).toBe('sonnet');
    expect(done.result.questions[0].stem).toBe('3 × 4 = ?');
    expect(ev.some((e) => e.type === 'delta')).toBe(true);
    expect(done.usage).toEqual({ inputTokens: 125, outputTokens: 40 });

    const call = claude.calls().find((c) => c.argv[0] === '-p');
    expect(call).toBeTruthy();
    // Không công cụ, không MCP, ép đăng nhập thuê bao
    expect(call.argv[call.argv.indexOf('--tools') + 1]).toBe('');
    expect(call.argv).toContain('--strict-mcp-config');
    expect(call.argv.join(' ')).toContain('"forceLoginMethod":"claudeai"');
    for (const bad of ['--allowedTools', '--dangerously-skip-permissions', '--mcp-config', '--add-dir', 'bypassPermissions']) expect(call.argv).not.toContain(bad);
    // Env của tiến trình CLI không có key nào
    for (const k of strippedKeys()) expect(call.env[k], k).toBeUndefined();
    expect(JSON.stringify(call.env)).not.toContain('LEAK');
    // Lời nhắc đi qua stdin, không nằm trên dòng lệnh
    expect(call.stdin).toContain('Bảng nhân 3');
    expect(call.argv.join(' ')).not.toContain('Bảng nhân 3');
    // Thư mục làm việc tạm, rỗng, đã dọn sau khi chạy
    expect(call.cwdEntries).toEqual([]);
    expect(call.cwd).toContain('holo-teacher-ai-');
    expect(fs.existsSync(call.cwd)).toBe(false);

    const u = t.ctx.db.get<any>('SELECT * FROM ai_usage ORDER BY created_at DESC LIMIT 1');
    expect(u).toMatchObject({ provider_kind: 'claude_cli', provider_id: null, model: 'sonnet', ok: 1, cost: 0 });
  });

  it('CLI đăng nhập bằng API key → từ chối, không chạy, báo tiếng Việt', async () => {
    claude.configure({ auth: 'api' });
    const { owner, lessonId } = await prepare('claude');
    const err = (await run(owner, lessonId)).find((e) => e.type === 'error');
    expect(err.code).toBe('AI_CLI_API_BILLING');
    expect(err.message).toContain('đang đăng nhập bằng API key');
    expect(claude.calls().some((c) => c.argv[0] === '-p')).toBe(false);
  });

  it('không xác nhận được thuê bao (Bedrock, chưa đăng nhập) → dừng', async () => {
    for (const auth of ['bedrock', 'none']) {
      claude.configure({ auth });
      const { owner, lessonId } = await prepare('claude');
      const err = (await run(owner, lessonId)).find((e) => e.type === 'error');
      expect(err, auth).toBeTruthy();
      expect(['AI_CLI_API_BILLING', 'AI_CLI_NOT_SUBSCRIPTION']).toContain(err.code);
      expect(claude.calls().some((c) => c.argv[0] === '-p')).toBe(false);
    }
  });

  it('hết hạn mức thuê bao → câu tiếng Việt, không chuyển sang API', async () => {
    claude.configure({ error: 'API Error: 429 {"type":"rate_limit_error","message":"usage limit reached"}' });
    const { owner, lessonId } = await prepare('claude');
    const err = (await run(owner, lessonId)).find((e) => e.type === 'error');
    expect(err.message).toContain('Claude: đã hết hạn mức của gói thuê bao');
    expect(err.message).toContain('không chuyển sang API trả phí');
  });

  it('Claude chuyển sang tính phí dùng vượt mức → dừng ngay', async () => {
    claude.configure({ overage: true });
    const { owner, lessonId } = await prepare('claude');
    const t0 = Date.now();
    const err = (await run(owner, lessonId)).find((e) => e.type === 'error');
    expect(err.code).toBe('AI_CLI_OVERAGE');
    expect(Date.now() - t0).toBeLessThan(10_000);
  });

  it('trạng thái: đã cài, đã đăng nhập, dùng thuê bao; không trả email về trình duyệt', async () => {
    const { owner } = await prepare('claude');
    const st = await owner.ok('GET', '/ai/cli');
    expect(st.available).toBe(true);
    expect(st.engine).toBe('claude');
    const c = st.engines.find((e: any) => e.id === 'claude');
    expect(c).toMatchObject({ installed: true, version: '2.1.999', authenticated: true, method: 'subscription', ready: true });
    expect(JSON.stringify(st)).not.toContain('@example.com');
  });
});

describe('AI thuê bao: Codex', () => {
  afterEach(() => codex.configure({}));

  it('sinh câu hỏi bằng Codex: sandbox chỉ đọc, tắt shell, ép đăng nhập ChatGPT, không lọt key', async () => {
    const { owner, lessonId } = await prepare('codex');
    const ev = await run(owner, lessonId);
    const done = ev.find((e) => e.type === 'done');
    expect(done, JSON.stringify(ev)).toBeTruthy();
    expect(done.provider).toBe('Codex');
    expect(done.result.questions).toHaveLength(1);
    const call = codex.calls().find((c) => c.argv[0] === 'exec');
    const a: string[] = call.argv;
    expect(a[a.indexOf('--sandbox') + 1]).toBe('read-only');
    expect(a.join(' ')).toContain('forced_login_method="chatgpt"');
    expect(a.join(' ')).toContain('approval_policy="never"');
    expect(a.join(' ')).toContain('--disable shell_tool');
    expect(a.join(' ')).toContain('--disable unified_exec');
    // Chỉ tắt tính năng bản đang cài có (cờ lạ làm Codex dừng)
    expect(a).not.toContain('computer_use');
    for (const bad of ['workspace-write', 'danger-full-access', '--approve-for-me', '--dangerously-bypass-approvals-and-sandbox', '--trust']) expect(a).not.toContain(bad);
    expect(a).toContain('--ignore-user-config');
    for (const k of strippedKeys()) expect(call.env[k], k).toBeUndefined();
    expect(JSON.stringify(call.env)).not.toContain('LEAK');
    expect(call.stdin).toContain('Bảng nhân 3');
    expect(call.cwdEntries).toEqual([]);
  });

  it('Codex đăng nhập bằng API key → từ chối', async () => {
    codex.configure({ auth: 'api' });
    const { owner, lessonId } = await prepare('codex');
    const err = (await run(owner, lessonId)).find((e) => e.type === 'error');
    expect(err.code).toBe('AI_CLI_API_BILLING');
    expect(codex.calls().some((c) => c.argv[0] === 'exec')).toBe(false);
  });

  it('lỗi của Codex được dịch sang tiếng Việt', async () => {
    codex.configure({ error: "You've hit your usage limit. Upgrade to Pro or try again later." });
    const { owner, lessonId } = await prepare('codex');
    const err = (await run(owner, lessonId)).find((e) => e.type === 'error');
    expect(err.message).toContain('Codex: đã hết hạn mức của gói thuê bao');
  });
});

describe('AI thuê bao: phân loại lỗi, đăng nhập, giới hạn', () => {
  it('phân loại và dịch lỗi CLI, che key và email', () => {
    expect(classifyCliError('Invalid API key · Please run /login')).toBe('auth');
    expect(classifyCliError('OAuth token has expired. Please log in again')).toBe('auth');
    expect(classifyCliError("error: unexpected argument '--ignore-rules' found")).toBe('version');
    expect(classifyCliError('Error: Unknown feature flag: shell_tool')).toBe('version');
    expect(classifyCliError('getaddrinfo ENOTFOUND api.anthropic.com')).toBe('network');
    expect(classifyCliError('The model gpt-9 does not exist or you do not have access')).toBe('model');
    expect(cliFailureMessage('codex', "error: unexpected argument '--ignore-rules' found")).toContain('Codex: phiên bản cài trên máy quá cũ');
    const m = cliFailureMessage('claude', 'boom sk-ant-api03-abcdefghijk for nguoi.dung@example.com');
    expect(m).not.toContain('sk-ant-api03-abcdefghijk');
    expect(m).not.toContain('nguoi.dung@example.com');
  });

  it('đăng nhập: chỉ nhận trang đăng nhập https của hãng, bỏ địa chỉ loopback; bắt được mã thiết bị', () => {
    const out = 'Listening on http://localhost:54545/callback\nOpen https://auth.openai.com/codex/device and enter code ABCD-1234';
    expect(pickAuthUrl(out)).toBe('https://auth.openai.com/codex/device');
    expect(pickCode(out)).toBe('ABCD-1234');
    expect(pickAuthUrl('http://127.0.0.1:1/x')).toBeNull();
  });

  it('chỉ quản trị cấu hình được; máy chủ nhiều người dùng không bật được chế độ thuê bao', async () => {
    const t = await makeApp();
    const owner = await setupOwner(t.app);
    await owner.ok('POST', '/users', { username: 'gv1', fullName: 'GV', role: 'member', password: 'giaovien123' });
    const gv = new Client(t.app);
    await gv.login('gv1', 'giaovien123');
    expect((await gv.req('PUT', '/ai/cli', { engine: 'codex' })).statusCode).toBe(403);
    expect((await gv.req('GET', '/ai/cli')).statusCode).toBe(403);
    expect((await gv.req('POST', '/ai/cli/claude/login', {})).statusCode).toBe(403);
    expect((await owner.req('PUT', '/ai/cli', { engine: 'claude', models: { claude: 'x; rm -rf', codex: '' } })).statusCode).toBe(422);
    // Máy khác trong mạng LAN không dùng chung thuê bao của máy này
    seedCatalog(t.ctx);
    await owner.ok('PUT', '/ai/mode', { mode: 'subscription' });
    const lessonId = (await owner.ok('GET', '/catalog')).lessons[0].id;
    const lan = await t.app.inject({
      method: 'POST',
      url: '/api/v1/ai/run',
      remoteAddress: '192.168.1.20',
      headers: { host: '127.0.0.1', cookie: owner.cookie, 'x-csrf-token': owner.csrf },
      payload: { task: 'questions', lessonId },
    });
    expect(lan.statusCode).toBe(409);
    expect(lan.json().code).toBe('AI_CLI_LOCAL_ONLY');

    const db = new Db(':memory:');
    db.migrate();
    const ctx = new AppContext(db, { dataDir: '.', version: 'test', masterKey: randomBytes(32), server: { allowedHosts: [], secureCookie: false, setupToken: 'x' } });
    const actor: Actor = { userId: 'u', username: 'owner', fullName: 'Chủ', role: 'owner', sessionId: 's' };
    expect(() => setAiMode(ctx, actor, 'subscription')).toThrow(/chỉ dùng ở bản cài trên máy tính/);
    expect(setAiMode(ctx, actor, 'online')).toBe('online');
  });
});
