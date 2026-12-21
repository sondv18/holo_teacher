// SPDX-License-Identifier: GPL-3.0-or-later
// Cài một chạm: tải TRÌNH CÀI CHÍNH THỨC của hãng về file tạm rồi chạy (không pipe thẳng vào iex), không cần Node/npm.
// claude: https://claude.ai/install.ps1             → %USERPROFILE%\.local\bin\claude.exe
// codex:  https://chatgpt.com/codex/install.ps1     → %LOCALAPPDATA%\Programs\OpenAI\Codex\bin\codex.exe
import { spawn, type ChildProcess } from 'node:child_process';
import type { AiCliEngine } from '@teacher/shared';
import { resolveBinary } from './binary.ts';
import { systemEnv } from './env.ts';

interface InstallSession {
  child: ChildProcess;
  done: boolean;
  failed: boolean;
  message: string;
  log: string;
}

const sessions = new Map<AiCliEngine, InstallSession>();

export const INSTALL_SCRIPT: Record<AiCliEngine, string> = {
  claude: 'https://claude.ai/install.ps1',
  codex: 'https://chatgpt.com/codex/install.ps1',
};
const INSTALL_TIMEOUT_MS = 10 * 60_000;

export interface InstallState {
  running: boolean;
  done: boolean;
  failed: boolean;
  installed: boolean;
  message: string;
}

const tail = (s: string, n = 8) =>
  s
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .slice(-n)
    .join('\n');

export function startInstall(kind: AiCliEngine): { started: boolean; message: string } {
  if (process.platform !== 'win32') return { started: false, message: 'Cài tự động chỉ hỗ trợ Windows. Hãy cài theo hướng dẫn của hãng.' };
  const existing = sessions.get(kind);
  if (existing && !existing.done) return { started: true, message: 'Đang cài đặt… vui lòng đợi.' };
  const ps = [
    "$ErrorActionPreference='Stop'",
    `$u='${INSTALL_SCRIPT[kind]}'`,
    "$tmp=Join-Path $env:TEMP ('holo-teacher-cli-'+[guid]::NewGuid().ToString('N')+'.ps1')",
    'Invoke-WebRequest -Uri $u -OutFile $tmp -UseBasicParsing',
    'try { & $tmp } finally { Remove-Item $tmp -Force -ErrorAction SilentlyContinue }',
  ].join('; ');
  const child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps], { env: systemEnv(), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const s: InstallSession = { child, done: false, failed: false, message: 'Đang tải và chạy trình cài đặt chính thức…', log: '' };
  sessions.set(kind, s);
  const onData = (b: string) => {
    s.log = (s.log + b).slice(-40_000);
  };
  child.stdout?.setEncoding('utf8');
  child.stdout?.on('data', onData);
  child.stderr?.setEncoding('utf8');
  child.stderr?.on('data', onData);
  child.on('close', (code) => {
    s.done = true;
    if (resolveBinary(kind).installed) {
      s.message = 'Cài đặt xong. Giờ bấm "Đăng nhập bằng thuê bao".';
    } else {
      s.failed = true;
      const t = tail(s.log);
      s.message = `Cài đặt không thành công (mã ${code ?? '?'}).${t ? ` ${t}` : ''}`;
    }
  });
  child.on('error', (e) => {
    s.done = true;
    s.failed = true;
    s.message = `Không chạy được trình cài đặt: ${e.message}`;
  });
  setTimeout(() => {
    if (!s.done) {
      try {
        s.child.kill();
      } catch {
        /* đã thoát */
      }
      s.done = true;
      s.failed = true;
      s.message = 'Cài đặt quá 10 phút, đã dừng. Hãy thử lại hoặc cài thủ công.';
    }
  }, INSTALL_TIMEOUT_MS).unref();
  return { started: true, message: 'Đã bắt đầu cài đặt, vui lòng đợi 1–2 phút.' };
}

export function installState(kind: AiCliEngine): InstallState {
  const s = sessions.get(kind);
  const installed = resolveBinary(kind).installed;
  if (!s) return { running: false, done: false, failed: false, installed, message: '' };
  return { running: !s.done, done: s.done, failed: s.failed, installed, message: s.message };
}
