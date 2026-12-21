// SPDX-License-Identifier: GPL-3.0-or-later
// Đăng nhập một chạm: máy chủ chạy LỆNH ĐĂNG NHẬP CHÍNH THỨC của CLI (mở trình duyệt để người dùng tự đăng nhập).
// HOLO Teacher không đọc, không giữ, không chuyển token: CLI tự lưu phiên đăng nhập của nó.
// claude: `claude auth login --claudeai` (thuê bao Claude; KHÔNG dùng --console vốn là API trả phí).
// codex:  `codex login` (ChatGPT), hoặc `codex login --device-auth` (lấy mã nhập tay khi trình duyệt không mở).
import { spawn, type ChildProcess } from 'node:child_process';
import type { AiCliEngine } from '@teacher/shared';
import { launchOf, resolveBinary } from './binary.ts';
import { subscriptionEnv } from './env.ts';
import { engineLabel } from './engines.ts';

export type LoginMode = 'browser' | 'device';

interface LoginSession {
  child: ChildProcess;
  url: string | null;
  code: string | null;
  done: boolean;
}

const sessions = new Map<AiCliEngine, LoginSession>();
const LOGIN_TIMEOUT_MS = 5 * 60_000;

function loginArgs(kind: AiCliEngine, mode: LoginMode): string[] {
  if (kind === 'claude') return ['auth', 'login', '--claudeai'];
  return mode === 'device' ? ['login', '--device-auth'] : ['login'];
}

const URL_RE = /https?:\/\/[^\s'"<>]+/g;
const CODE_RE = /(?:[Uu]ser[\s-]*[Cc]ode|[Cc]ode)[:\s]+((?=[A-Za-z0-9-]*[0-9-])[A-Za-z0-9][A-Za-z0-9-]{3,})|\b[A-Z0-9]{4}-[A-Z0-9]{4,5}\b/;
const isLoopback = (u: string) => /localhost|127\.0\.0\.1|\[::1\]/i.test(u);

/** Chọn trang đăng nhập của hãng (https, có authorize/oauth/device), bỏ địa chỉ loopback của CLI. Chỉ nhận https. */
export function pickAuthUrl(text: string): string | null {
  const urls = (text.match(URL_RE) ?? []).map((u) => u.replace(/[.,);\]]+$/, '')).filter((u) => u.startsWith('https://') && !isLoopback(u));
  return urls.find((u) => /authorize|oauth|auth\.|device|login/i.test(u)) ?? urls[0] ?? null;
}

export function pickCode(text: string): string | null {
  const m = CODE_RE.exec(text);
  return m ? (m[1] ?? m[0]).trim() : null;
}

export interface StartLoginResult {
  ok: boolean;
  url: string | null;
  code: string | null;
  message: string;
}

export async function startLogin(kind: AiCliEngine, mode: LoginMode = 'browser'): Promise<StartLoginResult> {
  const name = engineLabel(kind);
  const existing = sessions.get(kind);
  if (existing && !existing.done) {
    if (mode === 'browser') return { ok: true, url: existing.url, code: existing.code, message: 'Đang chờ bạn đăng nhập trong trình duyệt…' };
    try {
      existing.child.kill();
    } catch {
      /* đã thoát */
    }
    existing.done = true;
  }
  const bin = resolveBinary(kind).path;
  if (!bin) return { ok: false, url: null, code: null, message: `Chưa cài ${name} trên máy này.` };

  const l = launchOf(bin);
  const child = spawn(l.command, [...l.prefix, ...loginArgs(kind, mode)], { env: subscriptionEnv(kind), windowsHide: true, shell: false, stdio: ['ignore', 'pipe', 'pipe'] });
  const s: LoginSession = { child, url: null, code: null, done: false };
  sessions.set(kind, s);
  let buffer = '';
  const onData = (chunk: string) => {
    buffer = (buffer + chunk).slice(-20_000);
    s.url = pickAuthUrl(buffer) ?? s.url;
    s.code = pickCode(buffer) ?? s.code;
  };
  child.stdout?.setEncoding('utf8');
  child.stdout?.on('data', onData);
  child.stderr?.setEncoding('utf8');
  child.stderr?.on('data', onData);
  child.on('close', () => (s.done = true));
  child.on('error', () => (s.done = true));
  setTimeout(() => {
    if (!s.done) {
      try {
        s.child.kill();
      } catch {
        /* đã thoát */
      }
      s.done = true;
    }
  }, LOGIN_TIMEOUT_MS).unref();

  // Chờ tối đa vài giây để bắt được địa chỉ trang đăng nhập (và mã, nếu đăng nhập bằng mã)
  const t0 = Date.now();
  const wait = mode === 'device' ? 6000 : 4500;
  while (!s.done && !(s.url && (mode === 'browser' || s.code)) && Date.now() - t0 < wait) await new Promise((r) => setTimeout(r, 100));
  const message =
    mode === 'device'
      ? s.code
        ? 'Mở trang bên dưới rồi nhập mã đăng nhập.'
        : 'Đang lấy mã đăng nhập… mở trang bên dưới khi có.'
      : s.url
        ? 'Trình duyệt đã mở trang đăng nhập. Nếu không thấy, bấm liên kết bên dưới.'
        : 'Đang mở trình duyệt để đăng nhập…';
  return { ok: true, url: s.url, code: s.code, message };
}
