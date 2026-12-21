// SPDX-License-Identifier: GPL-3.0-or-later
// Dò chương trình claude/codex trên máy: biến TC_CLAUDE_BIN / TC_CODEX_BIN, rồi các vị trí cài đã biết, rồi PATH.
// Trên nhiều máy Windows, claude/codex không nằm trên PATH (trình cài đặt để ở thư mục người dùng).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { CliKind } from './env.ts';

const isWin = process.platform === 'win32';

export interface InstallInfo {
  installed: boolean;
  path: string | null;
}

function isFile(p: string | undefined | null): p is string {
  if (!p) return false;
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

function fromPath(name: string): string | null {
  try {
    const r = spawnSync(isWin ? 'where' : 'which', [name], { encoding: 'utf8', timeout: 8000, windowsHide: true });
    if (r.status !== 0 || !r.stdout) return null;
    const lines = r.stdout.split(/\r?\n/).map((l) => l.trim()).filter(isFile);
    // Chỉ nhận file chạy thẳng được (.exe). Bỏ shim .cmd/.ps1: chạy qua shell thì tham số có thể bị cmd hiểu sai.
    return lines.find((l) => !/\.(cmd|bat|ps1)$/i.test(l)) ?? null;
  } catch {
    return null;
  }
}

/**
 * User PATH đọc mới từ registry (Windows): trình cài vừa thêm thư mục vào PATH nhưng tiến trình máy chủ
 * đang chạy vẫn giữ PATH cũ, nên `where` chưa thấy cho tới khi khởi động lại.
 */
function fromFreshUserPath(name: string): string | null {
  if (!isWin) return null;
  try {
    const r = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', "[Environment]::GetEnvironmentVariable('Path','User')"], {
      encoding: 'utf8',
      timeout: 8000,
      windowsHide: true,
    });
    if (r.status !== 0 || !r.stdout) return null;
    for (const d of r.stdout.trim().split(';')) {
      const dir = d.trim();
      if (!dir) continue;
      const p = path.join(dir, `${name}.exe`);
      if (isFile(p)) return p;
    }
  } catch {
    /* không đọc được */
  }
  return null;
}

function claudeCandidates(): string[] {
  const home = process.env.USERPROFILE ?? process.env.HOME ?? '';
  const appdata = process.env.APPDATA ?? '';
  const local = process.env.LOCALAPPDATA ?? '';
  const out: string[] = [];
  if (isWin) {
    if (home) out.push(path.join(home, '.local', 'bin', 'claude.exe'), path.join(home, '.claude', 'local', 'claude.exe'));
    if (appdata) out.push(path.join(appdata, 'npm', 'node_modules', '@anthropic-ai', 'claude-code', 'bin', 'claude.exe'));
    if (local) out.push(path.join(local, 'Programs', 'claude', 'claude.exe'));
  } else if (home) {
    out.push(path.join(home, '.local', 'bin', 'claude'), path.join(home, '.claude', 'local', 'claude'), '/usr/local/bin/claude', '/opt/homebrew/bin/claude');
  }
  return out;
}

function codexCandidates(): string[] {
  const home = process.env.USERPROFILE ?? process.env.HOME ?? '';
  const appdata = process.env.APPDATA ?? '';
  const local = process.env.LOCALAPPDATA ?? '';
  const out: string[] = [];
  if (isWin) {
    // Trình cài chính thức: %LOCALAPPDATA%\Programs\OpenAI\Codex\bin (junction) → ~/.codex/packages/standalone/current/bin
    if (local) out.push(path.join(local, 'Programs', 'OpenAI', 'Codex', 'bin', 'codex.exe'));
    if (home) out.push(path.join(home, '.codex', 'packages', 'standalone', 'current', 'bin', 'codex.exe'), path.join(home, '.local', 'bin', 'codex.exe'));
    if (appdata) {
      const arch = process.arch === 'arm64' ? ['codex-win32-arm64', 'aarch64-pc-windows-msvc'] : ['codex-win32-x64', 'x86_64-pc-windows-msvc'];
      out.push(path.join(appdata, 'npm', 'node_modules', '@openai', 'codex', 'node_modules', '@openai', arch[0]!, 'vendor', arch[1]!, 'bin', 'codex.exe'));
    }
  } else if (home) {
    out.push(path.join(home, '.codex', 'packages', 'standalone', 'current', 'bin', 'codex'), path.join(home, '.local', 'bin', 'codex'), '/usr/local/bin/codex', '/opt/homebrew/bin/codex');
  }
  return out;
}

export function resolveBinary(kind: CliKind): InstallInfo {
  const override = process.env[kind === 'claude' ? 'TC_CLAUDE_BIN' : 'TC_CODEX_BIN'];
  if (override) return isFile(override) ? { installed: true, path: override } : { installed: false, path: null };
  for (const c of kind === 'claude' ? claudeCandidates() : codexCandidates()) if (isFile(c)) return { installed: true, path: c };
  const p = fromPath(kind) ?? fromFreshUserPath(kind);
  return p ? { installed: true, path: p } : { installed: false, path: null };
}

/** Cách chạy một đường dẫn: file thực thi chạy thẳng (không qua shell); .mjs/.js (CLI giả lập trong test) chạy bằng Node. */
export function launchOf(bin: string): { command: string; prefix: string[] } {
  if (/\.(m?js|cjs)$/i.test(bin)) return { command: process.execPath, prefix: [bin] };
  return { command: bin, prefix: [] };
}
