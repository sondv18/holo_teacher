// SPDX-License-Identifier: GPL-3.0-or-later
// Cấu hình chế độ AI thuê bao (Claude/Codex qua CLI): chọn CLI nào, model nào. Chỉ dùng khi chạy trên một máy.
import type { z } from 'zod';
import type { AiCliEngine, AiCliSettingsInput, AiCliStatusDto } from '@teacher/shared';
import type { Actor, AppContext } from '../../core/context.ts';
import { AppError } from '../../core/errors.ts';
import { requireAdmin } from '../../app/access.ts';
import { engineStatus } from './engines.ts';

export interface CliSettings {
  engine: AiCliEngine;
  models: Record<AiCliEngine, string>;
}

const DEFAULTS: CliSettings = { engine: 'claude', models: { claude: 'sonnet', codex: '' } };

export function getCliSettings(ctx: AppContext): CliSettings {
  const s = ctx.getSetting<Partial<CliSettings>>('ai_cli', {});
  return {
    engine: s.engine === 'codex' ? 'codex' : 'claude',
    models: { claude: s.models?.claude ?? DEFAULTS.models.claude, codex: s.models?.codex ?? DEFAULTS.models.codex },
  };
}

export function setCliSettings(ctx: AppContext, actor: Actor, i: z.infer<typeof AiCliSettingsInput>): CliSettings {
  requireAdmin(actor);
  requireDesktop(ctx);
  const v: CliSettings = { engine: i.engine, models: { claude: i.models.claude, codex: i.models.codex } };
  ctx.setSetting('ai_cli', v);
  ctx.audit(actor, 'ai.cli', 'setting', 'ai_cli', v);
  return v;
}

/**
 * Thuê bao Claude/Codex là của một người: chỉ cho dùng ở bản chạy trên một máy, không cho máy chủ nhiều người dùng
 * (VPS) dùng chung thuê bao của một người cho cả trường.
 */
export function requireDesktop(ctx: AppContext): void {
  if (ctx.isServer)
    throw new AppError(409, 'AI_CLI_SERVER', 'Chế độ AI thuê bao (Claude, Codex) chỉ dùng ở bản cài trên máy tính, không dùng trên máy chủ nhiều người dùng. Hãy dùng AI online bằng API key.');
}

export async function cliStatus(ctx: AppContext, actor: Actor): Promise<AiCliStatusDto> {
  requireAdmin(actor);
  const s = getCliSettings(ctx);
  if (ctx.isServer) return { available: false, engine: s.engine, models: s.models, engines: [] };
  const engines = await Promise.all((['claude', 'codex'] as const).map((k) => engineStatus(k)));
  return { available: true, engine: s.engine, models: s.models, engines };
}
