// SPDX-License-Identifier: GPL-3.0-or-later
// Nhà cung cấp AI, chế độ AI và các việc AI hỗ trợ giáo viên.

export type AiProviderKind = 'openai' | 'gemini' | 'openai_compatible';

export const AI_PROVIDER_KINDS: { id: AiProviderKind; label: string; defaultBaseUrl: string; hint: string }[] = [
  { id: 'openai', label: 'OpenAI', defaultBaseUrl: 'https://api.openai.com/v1', hint: 'Lấy key tại platform.openai.com → API keys' },
  { id: 'gemini', label: 'Google Gemini', defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta', hint: 'Lấy key tại aistudio.google.com → Get API key' },
  {
    id: 'openai_compatible',
    label: 'Tương thích OpenAI (Ollama, OpenRouter…)',
    defaultBaseUrl: 'http://127.0.0.1:11434/v1',
    hint: 'Nhập địa chỉ API dạng …/v1. Ollama trên máy không cần key.',
  },
];

/**
 * AI mẫu cài sẵn (chưa có key). Mỗi AI hai model: model chính và model nhanh, rẻ; giáo viên chọn được cả hai. Tên model đổi theo thời gian: quản trị bấm "Lấy danh sách model" để cập nhật.
 * Giá để 0: quản trị nhập theo bảng giá hiện hành của nhà cung cấp.
 */
export const AI_PRESETS: { kind: AiProviderKind; name: string; baseUrl: string | null; defaultModel: string; fastModel: string; hint: string }[] = [
  { kind: 'openai', name: 'ChatGPT (OpenAI)', baseUrl: null, defaultModel: 'gpt-5', fastModel: 'gpt-5-mini', hint: 'Lấy key tại platform.openai.com → API keys' },
  { kind: 'gemini', name: 'Google Gemini', baseUrl: null, defaultModel: 'gemini-2.5-pro', fastModel: 'gemini-2.5-flash', hint: 'Lấy key tại aistudio.google.com → Get API key' },
  { kind: 'openai_compatible', name: 'Claude (Anthropic)', baseUrl: 'https://api.anthropic.com/v1', defaultModel: 'claude-sonnet-5-5', fastModel: 'claude-haiku-5-5', hint: 'Lấy key tại console.anthropic.com → API keys' },
  { kind: 'openai_compatible', name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', defaultModel: 'deepseek-chat', fastModel: 'deepseek-reasoner', hint: 'Lấy key tại platform.deepseek.com → API keys' },
  { kind: 'openai_compatible', name: 'Grok (xAI)', baseUrl: 'https://api.x.ai/v1', defaultModel: 'grok-4', fastModel: 'grok-3-mini', hint: 'Lấy key tại console.x.ai → API keys' },
];

/** Ollama chạy trên chính máy này: không cần key, không gửi dữ liệu ra Internet. */
export const OLLAMA_PRESET = {
  kind: 'openai_compatible' as AiProviderKind,
  name: 'Ollama (trên máy)',
  baseUrl: 'http://127.0.0.1:11434/v1',
  defaultModel: 'qwen2.5:7b',
  fastModel: 'qwen2.5:3b',
  hint: 'Cài Ollama tại ollama.com, chạy "ollama pull qwen2.5:7b" trước khi dùng.',
};

/**
 * Bốn chế độ dùng phần mềm (đề xuất sản phẩm mục 06):
 * - off: không AI, mọi chức năng soạn tay / từ mẫu / từ ngân hàng câu hỏi, không cần mạng;
 * - subscription: AI qua Claude hoặc Codex đã cài trên máy, đăng nhập bằng thuê bao của người dùng
 *   (Claude Pro/Max, ChatGPT). Không API key, không tính phí theo lượt. Chỉ bản chạy trên một máy;
 * - online: AI qua API key (OpenAI, Gemini, Claude…), cần Internet, có thể mất phí;
 * - offline: AI chạy trên máy bằng Ollama (chỉ địa chỉ nội bộ), không gửi dữ liệu ra ngoài.
 */
export type AiMode = 'off' | 'subscription' | 'online' | 'offline';
export const AI_MODES: { id: AiMode; label: string; hint: string }[] = [
  { id: 'off', label: 'Không dùng AI', hint: 'Soạn từ mẫu trống, tạo đề từ ngân hàng câu hỏi. Không cần mạng.' },
  {
    id: 'subscription',
    label: 'AI thuê bao (Claude, Codex)',
    hint: 'Dùng Claude hoặc Codex cài trên máy này, đăng nhập bằng thuê bao Claude Pro/Max hoặc ChatGPT. Không cần API key.',
  },
  { id: 'online', label: 'AI online (API key)', hint: 'Cần Internet và API key; nhà cung cấp có thể tính phí theo lượt dùng.' },
  { id: 'offline', label: 'AI offline (Ollama)', hint: 'AI chạy trên máy này; phụ thuộc RAM, CPU/GPU và chất lượng mô hình.' },
];

/** Việc AI làm trong HOLO Teacher. Kết quả luôn là bản nháp để giáo viên duyệt, sửa rồi mới lưu. */
export type AiTask = 'lesson_plan' | 'questions' | 'worksheet' | 'slides';
export const AI_TASK_LABELS: Record<AiTask, string> = {
  lesson_plan: 'Soạn giáo án',
  questions: 'Tạo câu hỏi',
  worksheet: 'Tạo phiếu bài tập',
  slides: 'Tạo slide bài giảng',
};

/** AI chạy qua chương trình dòng lệnh (CLI) đã cài trên máy, dùng thuê bao người dùng đã đăng nhập. */
export type AiCliEngine = 'claude' | 'codex';
export const AI_CLI_ENGINES: { id: AiCliEngine; label: string; plan: string; models: string[] }[] = [
  { id: 'claude', label: 'Claude', plan: 'Claude Pro/Max', models: ['sonnet', 'opus', 'haiku'] },
  { id: 'codex', label: 'Codex', plan: 'ChatGPT Plus/Pro', models: [] },
];

export interface AiUsage {
  inputTokens: number;
  outputTokens: number;
}
