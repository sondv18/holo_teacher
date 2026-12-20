// SPDX-License-Identifier: GPL-3.0-or-later
// Gọi API AI trực tiếp bằng fetch (không phụ thuộc SDK). Hỗ trợ streaming SSE.
import { AI_PROVIDER_KINDS, type AiProviderKind, type AiUsage } from '@teacher/shared';
import { AppError } from '../core/errors.ts';

export interface ProviderConn {
  kind: AiProviderKind;
  name: string;
  baseUrl: string | null;
  apiKey: string | null;
}

export interface ChatRequest {
  model: string;
  system: string;
  user: string;
  /** Yêu cầu trả JSON */
  json?: boolean;
  signal?: AbortSignal;
  onDelta?: (text: string) => void;
}

export interface ChatResult {
  text: string;
  usage: AiUsage;
}

export function baseUrlOf(c: ProviderConn): string {
  const def = AI_PROVIDER_KINDS.find((k) => k.id === c.kind)!.defaultBaseUrl;
  return (c.baseUrl?.trim() || def).replace(/\/+$/, '');
}

/** Che mọi chuỗi giống API key (và chính key đang dùng) trong chi tiết lỗi trước khi trả về / ghi nhật ký. */
export function scrubKey(text: string, key?: string | null): string {
  let t = text;
  if (key && key.length >= 6) t = t.split(key).join('***');
  return t.replace(/\b(sk-[A-Za-z0-9_-]{6,}|AIza[A-Za-z0-9_-]{10,}|xai-[A-Za-z0-9_-]{6,})/g, '***');
}

/** Lỗi HTTP từ nhà cung cấp AI → câu tiếng Việt nói rõ nguyên nhân và cách xử lý (mã + chi tiết gốc ở cuối). */
export function aiHttpMessage(name: string, status: number, detail: string, key?: string | null): string {
  const d = scrubKey(String(detail ?? ''), key).replace(/\s+/g, ' ').trim().slice(0, 200);
  const reason =
    status === 401 || status === 403 || /api[ _-]?key|unauthori[sz]ed|invalid.{0,20}(key|token)|permission denied/i.test(d)
      ? 'API key không đúng, hết hạn hoặc đã bị thu hồi. Quản trị kiểm tra lại key ở Cài đặt > AI & API key.'
      : status === 429 || status === 402 || /quota|insufficient|rate.?limit|billing|credit|exhausted/i.test(d)
        ? 'Hết hạn mức (quota) hoặc gọi quá nhanh. Thử lại sau ít phút hoặc nạp thêm tín dụng ở nhà cung cấp.'
        : status === 404
          ? 'Không tìm thấy model hoặc địa chỉ API. Kiểm tra tên model trong Cài đặt > AI & API key.'
          : status >= 500
            ? 'Máy chủ AI đang lỗi hoặc quá tải. Thử lại sau.'
            : 'Nhà cung cấp AI từ chối yêu cầu.';
  return `${name}: ${reason} (mã ${status}${d ? `: ${d}` : ''})`;
}

/** Lỗi mạng khi gọi AI (mất mạng, sai địa chỉ, Ollama chưa bật…) → câu tiếng Việt. */
export function aiNetMessage(name: string, e: any): string {
  const code = String(e?.cause?.code ?? e?.code ?? '');
  const reason = /ENOTFOUND|EAI_AGAIN/.test(code)
    ? 'không có mạng Internet hoặc sai địa chỉ máy chủ AI.'
    : /ECONNREFUSED/.test(code)
      ? 'máy chủ AI không chạy hoặc từ chối kết nối (dùng Ollama: kiểm tra Ollama đã bật).'
      : /TIMEOUT|ETIMEDOUT/i.test(code)
        ? 'kết nối quá lâu, kiểm tra mạng.'
        : /ECONNRESET|EPIPE|UND_ERR_SOCKET/.test(code)
          ? 'mất kết nối giữa chừng, thử lại.'
          : 'lỗi mạng, kiểm tra kết nối Internet.';
  return `Không kết nối được ${name}: ${reason}${code ? ` (${code})` : ''}`;
}

async function failure(c: ProviderConn, res: Response): Promise<AppError> {
  let detail = '';
  try {
    const txt = await res.text();
    try {
      const j = JSON.parse(txt);
      detail = j?.error?.message ?? j?.message ?? txt;
    } catch {
      detail = txt;
    }
  } catch {
    /* bỏ qua */
  }
  return new AppError(502, 'AI_ERROR', aiHttpMessage(c.name, res.status, String(detail), c.apiKey));
}

async function doFetch(c: ProviderConn, url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (e: any) {
    if (e?.name === 'AbortError' || e?.name === 'TimeoutError') throw e;
    throw new AppError(502, 'AI_UNREACHABLE', aiNetMessage(c.name, e));
  }
}

/** Đọc luồng SSE, gọi onData với chuỗi sau "data:". */
async function readSse(res: Response, onData: (data: string) => void): Promise<void> {
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let idx: number;
    while ((idx = buf.search(/\r?\n\r?\n/)) >= 0) {
      const block = buf.slice(0, idx);
      buf = buf.slice(idx).replace(/^\r?\n\r?\n/, '');
      const data = block
        .split(/\r?\n/)
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trimStart())
        .join('\n');
      if (data) onData(data);
    }
  }
  if (buf.trim().startsWith('data:')) onData(buf.trim().slice(5).trimStart());
}

async function chatOpenAI(c: ProviderConn, r: ChatRequest): Promise<ChatResult> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (c.apiKey) headers.Authorization = `Bearer ${c.apiKey}`;
  const body: Record<string, unknown> = {
    model: r.model,
    messages: [
      { role: 'system', content: r.system },
      { role: 'user', content: r.user },
    ],
    stream: true,
    stream_options: { include_usage: true },
  };
  if (r.json) body.response_format = { type: 'json_object' };
  const res = await doFetch(c, `${baseUrlOf(c)}/chat/completions`, { method: 'POST', headers, body: JSON.stringify(body), signal: r.signal });
  if (!res.ok) throw await failure(c, res);
  let text = '';
  const usage: AiUsage = { inputTokens: 0, outputTokens: 0 };
  await readSse(res, (data) => {
    if (data === '[DONE]') return;
    let j: any;
    try {
      j = JSON.parse(data);
    } catch {
      return;
    }
    if (j.error) throw new AppError(502, 'AI_ERROR', aiHttpMessage(c.name, Number(j.error.code) || 500, String(j.error.message ?? ''), c.apiKey));
    const d = j.choices?.[0]?.delta?.content;
    if (typeof d === 'string' && d) {
      text += d;
      r.onDelta?.(d);
    }
    if (j.usage) {
      usage.inputTokens = j.usage.prompt_tokens ?? usage.inputTokens;
      usage.outputTokens = j.usage.completion_tokens ?? usage.outputTokens;
    }
  });
  return { text, usage };
}

async function chatGemini(c: ProviderConn, r: ChatRequest): Promise<ChatResult> {
  const model = r.model.replace(/^models\//, '');
  const body: Record<string, unknown> = {
    systemInstruction: { parts: [{ text: r.system }] },
    contents: [{ role: 'user', parts: [{ text: r.user }] }],
  };
  if (r.json) body.generationConfig = { responseMimeType: 'application/json' };
  const res = await doFetch(c, `${baseUrlOf(c)}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': c.apiKey ?? '' },
    body: JSON.stringify(body),
    signal: r.signal,
  });
  if (!res.ok) throw await failure(c, res);
  let text = '';
  const usage: AiUsage = { inputTokens: 0, outputTokens: 0 };
  await readSse(res, (data) => {
    let j: any;
    try {
      j = JSON.parse(data);
    } catch {
      return;
    }
    if (j.error) throw new AppError(502, 'AI_ERROR', aiHttpMessage(c.name, Number(j.error.code) || 500, String(j.error.message ?? ''), c.apiKey));
    for (const p of j.candidates?.[0]?.content?.parts ?? []) {
      if (typeof p.text === 'string' && p.text && !p.thought) {
        text += p.text;
        r.onDelta?.(p.text);
      }
    }
    const reason = j.candidates?.[0]?.finishReason;
    if (reason === 'SAFETY' || reason === 'PROHIBITED_CONTENT') throw new AppError(502, 'AI_BLOCKED', `${c.name} từ chối nội dung này (bộ lọc an toàn)`);
    if (j.usageMetadata) {
      usage.inputTokens = j.usageMetadata.promptTokenCount ?? usage.inputTokens;
      usage.outputTokens = (j.usageMetadata.candidatesTokenCount ?? 0) + (j.usageMetadata.thoughtsTokenCount ?? 0);
    }
  });
  return { text, usage };
}

export function chat(c: ProviderConn, r: ChatRequest): Promise<ChatResult> {
  return c.kind === 'gemini' ? chatGemini(c, r) : chatOpenAI(c, r);
}

const NON_CHAT = /(embed|whisper|tts|dall-e|moderation|image|audio|realtime|transcribe|search|computer-use|sora|davinci|babbage|aqa)/i;

/** Danh sách model lấy trực tiếp từ nhà cung cấp (không cố định trong mã nguồn). */
export async function listModels(c: ProviderConn, signal?: AbortSignal): Promise<string[]> {
  if (c.kind === 'gemini') {
    const res = await doFetch(c, `${baseUrlOf(c)}/models?pageSize=1000`, { headers: { 'x-goog-api-key': c.apiKey ?? '' }, signal });
    if (!res.ok) throw await failure(c, res);
    const j = (await res.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
    return (j.models ?? [])
      .filter((m) => m.supportedGenerationMethods?.includes('generateContent') && !NON_CHAT.test(m.name))
      .map((m) => m.name.replace(/^models\//, ''))
      .sort();
  }
  const headers: Record<string, string> = {};
  if (c.apiKey) headers.Authorization = `Bearer ${c.apiKey}`;
  const res = await doFetch(c, `${baseUrlOf(c)}/models`, { headers, signal });
  if (!res.ok) throw await failure(c, res);
  const j = (await res.json()) as { data?: { id: string }[] };
  return (j.data ?? [])
    .map((m) => m.id)
    .filter((id) => c.kind !== 'openai' || !NON_CHAT.test(id))
    .sort();
}

/** Lấy đối tượng JSON đầu tiên trong văn bản AI trả về (có thể bọc trong ```json). */
export function extractJson<T = any>(text: string): T | null {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  const src = fenced ? fenced[1]! : text;
  const start = src.search(/[[{]/);
  if (start < 0) return null;
  const open = src[start]!;
  const close = open === '{' ? '}' : ']';
  const end = src.lastIndexOf(close);
  if (end <= start) return null;
  try {
    return JSON.parse(src.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}
