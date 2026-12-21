// SPDX-License-Identifier: GPL-3.0-or-later
// Chạy tiến trình CLI: không qua shell, lời nhắc đưa vào stdin (không giới hạn độ dài dòng lệnh Windows),
// cắt stdout theo dòng (JSONL), hủy bằng AbortSignal (diệt cả cây tiến trình trên Windows).
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { launchOf } from './binary.ts';

function killTree(child: ChildProcess): void {
  if (!child.pid || child.exitCode !== null) return;
  if (process.platform === 'win32') {
    try {
      spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
      return;
    } catch {
      /* rơi xuống kill thường */
    }
  }
  try {
    child.kill('SIGKILL');
  } catch {
    /* đã thoát */
  }
}

export interface RunOpts {
  bin: string;
  args: string[];
  cwd?: string;
  env: Record<string, string>;
  stdin?: string;
  signal?: AbortSignal;
  /** Mỗi dòng stdout không rỗng */
  onLine?: (line: string) => void;
  /** Hết giờ thì diệt tiến trình (ms) */
  timeoutMs?: number;
}

export interface RunResult {
  code: number | null;
  stdout: string;
  stderr: string;
  aborted: boolean;
  timedOut: boolean;
}

export function runCli(o: RunOpts): Promise<RunResult> {
  const l = launchOf(o.bin);
  return new Promise((resolve, reject) => {
    let child: ChildProcess;
    try {
      child = spawn(l.command, [...l.prefix, ...o.args], {
        cwd: o.cwd,
        env: o.env,
        windowsHide: true,
        shell: false,
        stdio: [o.stdin === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
      });
    } catch (e) {
      reject(e instanceof Error ? e : new Error(String(e)));
      return;
    }
    let stdout = '';
    let stderr = '';
    let buf = '';
    let aborted = false;
    let timedOut = false;
    child.stdout!.setEncoding('utf8');
    child.stdout!.on('data', (chunk: string) => {
      if (stdout.length < 2_000_000) stdout += chunk;
      if (!o.onLine) return;
      buf += chunk;
      let nl: number;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).replace(/\r$/, '');
        buf = buf.slice(nl + 1);
        if (line.trim()) o.onLine(line);
      }
    });
    child.stdout!.on('end', () => {
      if (o.onLine && buf.trim()) o.onLine(buf.trim());
      buf = '';
    });
    child.stderr!.setEncoding('utf8');
    child.stderr!.on('data', (c: string) => {
      if (stderr.length < 20_000) stderr += c;
    });
    if (o.stdin !== undefined) {
      child.stdin!.on('error', () => {
        /* tiến trình thoát sớm: lỗi thật sẽ nằm ở mã thoát / stderr */
      });
      child.stdin!.end(o.stdin, 'utf8');
    }
    const onAbort = () => {
      aborted = true;
      killTree(child);
    };
    if (o.signal) {
      if (o.signal.aborted) onAbort();
      else o.signal.addEventListener('abort', onAbort, { once: true });
    }
    const timer = o.timeoutMs
      ? setTimeout(() => {
          timedOut = true;
          killTree(child);
        }, o.timeoutMs)
      : null;
    child.on('error', (e) => {
      if (timer) clearTimeout(timer);
      o.signal?.removeEventListener('abort', onAbort);
      reject(e);
    });
    child.on('close', (code) => {
      if (timer) clearTimeout(timer);
      o.signal?.removeEventListener('abort', onAbort);
      resolve({ code, stdout, stderr, aborted, timedOut });
    });
  });
}
