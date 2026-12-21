// SPDX-License-Identifier: GPL-3.0-or-later
// Schema dữ liệu vào (Zod) và kiểu dữ liệu trả về (DTO) dùng chung cho server và giao diện.
import { z } from 'zod';
import type { SystemRole } from './roles.ts';
import type { AiCliEngine, AiProviderKind } from './ai.ts';

const str = (max: number) => z.string().trim().max(max);
const optStr = (max: number) => z.string().trim().max(max).nullish().transform((v) => (v ? v : null));

export interface ApiErrorDto {
  code: string;
  message: string;
  details?: unknown;
  requestId?: string;
}

// ---------- xác thực
export const SetupInput = z.object({
  fullName: str(100).min(1),
  username: str(60).min(3).regex(/^[a-zA-Z0-9._@-]+$/, 'Tên đăng nhập chỉ gồm chữ không dấu, số và . _ @ -'),
  password: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự').max(200),
  setupToken: z.string().max(200).optional(),
});
export const LoginInput = z.object({ username: str(60).min(1), password: z.string().min(1).max(200) });
export const ChangePasswordInput = z.object({ current: z.string().min(1), next: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự').max(200) });

export interface MeDto {
  id: string;
  username: string;
  fullName: string;
  role: SystemRole;
  csrfToken: string;
}

// ---------- người dùng
export const UserInput = z.object({
  username: SetupInput.shape.username,
  fullName: str(100).min(1),
  role: z.enum(['admin', 'member']),
  password: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự').max(200).optional(),
  active: z.boolean().default(true),
});
export interface UserDto {
  id: string;
  username: string;
  fullName: string;
  role: SystemRole;
  active: boolean;
  lastLoginAt: number | null;
  createdAt: number;
}

// ---------- AI
export const AiProviderInput = z.object({
  kind: z.enum(['openai', 'gemini', 'openai_compatible']),
  name: str(100).min(1),
  /** Bỏ trống khi sửa = giữ key cũ */
  apiKey: z.string().trim().max(500).optional(),
  baseUrl: optStr(300),
  defaultModel: str(200).min(1, 'Chọn hoặc nhập model'),
  /** Model rẻ cho các việc nhẹ */
  fastModel: optStr(200),
  /** Model khác cho giáo viên chọn */
  extraModels: z.array(z.string().trim().min(1).max(200)).max(30).default([]),
  enabled: z.boolean().default(true),
  isDefault: z.boolean().default(false),
  /** Giá USD cho 1 triệu token (để ước tính chi phí) */
  priceIn: z.number().min(0).max(1000).default(0),
  priceOut: z.number().min(0).max(1000).default(0),
});
export interface AiProviderDto {
  id: string;
  kind: AiProviderKind;
  name: string;
  keyHint: string | null;
  /** Dùng được để viết: đã có key, hoặc AI nội bộ không cần key (Ollama trên máy) */
  usable: boolean;
  baseUrl: string | null;
  defaultModel: string;
  fastModel: string | null;
  /** Model khác giáo viên được chọn (ngoài model chính + model nhanh) */
  extraModels: string[];
  /** Mọi model giáo viên được chọn: model chính, model nhanh, model khác (không trùng) */
  models: string[];
  enabled: boolean;
  isDefault: boolean;
  priceIn: number;
  priceOut: number;
}

/** Trạng thái một AI chạy qua CLI (Claude/Codex) trên máy chạy HOLO Teacher. Không có token hay email. */
export interface AiCliEngineStatusDto {
  id: AiCliEngine;
  installed: boolean;
  version: string | null;
  authenticated: boolean;
  /** subscription = đăng nhập bằng thuê bao; api = đăng nhập bằng API key (bị từ chối) */
  method: 'subscription' | 'api' | 'unknown';
  /** Đã cài, đã đăng nhập bằng thuê bao: dùng được */
  ready: boolean;
  reason: string;
}
export interface AiCliStatusDto {
  /** false khi chạy trên VPS/máy chủ nhiều người dùng: chế độ thuê bao không dùng được */
  available: boolean;
  engine: AiCliEngine;
  /** Model của từng CLI; trống = mặc định của CLI */
  models: Record<AiCliEngine, string>;
  engines: AiCliEngineStatusDto[];
}
export const AiCliSettingsInput = z.object({
  engine: z.enum(['claude', 'codex']),
  models: z
    .object({
      claude: z.string().trim().max(100).regex(/^[\w.:\-[\]]*$/, 'Tên model không hợp lệ').default(''),
      codex: z.string().trim().max(100).regex(/^[\w.:\-[\]]*$/, 'Tên model không hợp lệ').default(''),
    })
    .default({ claude: '', codex: '' }),
});

export interface UsageRowDto {
  key: string;
  label: string;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  cost: number;
}
