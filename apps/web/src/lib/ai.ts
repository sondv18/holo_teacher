// SPDX-License-Identifier: GPL-3.0-or-later
// Gọi AI qua máy chủ và nhận chữ dần (SSE trên fetch POST). Kết quả là bản nháp để giáo viên duyệt.
import { useQuery } from '@tanstack/react-query';
import type { AiMode, AiUsage, TeacherAiParams } from '@teacher/shared';
import { api, ApiError, apiHeaders, toError } from './api.ts';

export interface AiDone<T = any> {
  result: T;
  usage: AiUsage;
  model: string;
  provider: string;
}

export const useAiMode = () => useQuery({ queryKey: ['ai-mode'], queryFn: () => api.get<{ mode: AiMode }>('/ai/mode'), staleTime: 30_000 });

export async function runAi<T = any>(p: TeacherAiParams, onDelta: (chars: number) => void, signal?: AbortSignal, onStart?: (info: { provider: string; model: string }) => void): Promise<AiDone<T>> {
  let res: Response;
  try {
    res = await fetch('/api/v1/ai/run', { method: 'POST', headers: apiHeaders(), body: JSON.stringify(p), credentials: 'same-origin', signal });
  } catch (e: any) {
    if (e?.name === 'AbortError') throw e;
    throw new ApiError(0, 'NETWORK', 'Không kết nối được máy chủ');
  }
  if (!res.ok) throw await toError(res);
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let chars = 0;
  let done: AiDone<T> | null = null;
  for (;;) {
    let chunk: ReadableStreamReadResult<Uint8Array>;
    try {
      chunk = await reader.read();
    } catch (e: any) {
      if (e?.name === 'AbortError') throw e;
      throw new ApiError(0, 'NETWORK', 'Mất kết nối tới máy chủ khi AI đang viết. Hãy thử lại.');
    }
    const { value, done: end } = chunk;
    if (end) break;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, i).trim();
      buf = buf.slice(i + 2);
      if (!block.startsWith('data:')) continue;
      const ev = JSON.parse(block.slice(5));
      if (ev.type === 'start') onStart?.(ev);
      else if (ev.type === 'delta') {
        chars += ev.text.length;
        onDelta(chars);
      } else if (ev.type === 'done') done = ev;
      else if (ev.type === 'error') throw new ApiError(502, ev.code ?? 'AI_ERROR', ev.message);
    }
  }
  if (!done) throw new ApiError(502, 'AI_ERROR', 'AI dừng giữa chừng');
  return done;
}
