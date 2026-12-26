// SPDX-License-Identifier: GPL-3.0-or-later
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { z } from 'zod';
import { AiCliSettingsInput, AiProviderInput, ChangePasswordInput, LoginInput, SetupInput, UserInput } from '@teacher/shared';
import type { Actor, AppContext } from '../core/context.ts';
import { conflict, forbidden, unauthorized } from '../core/errors.ts';
import * as auth from '../app/auth.ts';
import { resetTopPassword, topAccounts } from '../app/recovery.ts';
import * as org from '../app/org.ts';
import * as providers from '../ai/providers.ts';
import * as cli from '../ai/cli/index.ts';
import { startLogin } from '../ai/cli/login.ts';
import { installState, startInstall } from '../ai/cli/install.ts';
import { requireAdmin } from '../app/access.ts';
import { registerTeacherRoutes } from './teacher-routes.ts';
import { SESSION_COOKIE } from './app.ts';
import { backupOptions, createBackup } from '../core/backup.ts';
import * as ordersExcel from '../app/ordersExcel.ts';
import { checkForUpdate } from '../app/updateCheck.ts';
import { EXIT_INSTALL_UPDATE, prepareInstall, startUpdate, updateState } from '../app/selfUpdate.ts';

const actorOf = (req: FastifyRequest): Actor => {
  if (!req.actor) throw unauthorized();
  return req.actor;
};
const Id = z.object({ id: z.string().min(1).max(64) });

export function fileName(title: string, ext: string): string {
  const base = title.replace(/[\\/:*?"<>|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'tai-lieu';
  const ascii = base.replace(/đ/g, 'd').replace(/Đ/g, 'D').normalize('NFD').replace(/[^\x20-\x7e]/g, '');
  return `attachment; filename="${ascii}.${ext}"; filename*=UTF-8''${encodeURIComponent(base)}.${ext}`;
}

export async function registerRoutes(app: FastifyInstance, ctx: AppContext): Promise<void> {
  /** Đóng máy chủ sau khi trả lời xong; launcher đọc mã thoát để biết việc tiếp theo. */
  const exitSoon = (code: number) => {
    if (ctx.opts.exit) return ctx.opts.exit(code);
    setTimeout(() => {
      app.close().finally(() => {
        ctx.db.close();
        process.exit(code);
      });
    }, 100);
  };
  /** Máy khác trong mạng LAN không được đóng phần mềm và mở bộ cài trên máy này. */
  const onThisPc = (req: FastifyRequest) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.ip);
  const ownerHere = (req: FastifyRequest) => {
    if (actorOf(req).role !== 'owner') throw forbidden();
    if (!onThisPc(req)) throw forbidden('Chỉ cập nhật được trên chính máy cài phần mềm');
  };
  const P = '/api/v1';

  // ---------- hệ thống / xác thực
  app.get(`${P}/health`, async () => ({ ok: true, version: ctx.opts.version }));

  // ---------- launcher bản Windows (xác thực bằng token trong file cục bộ, xem app.ts)
  app.post(`${P}/launcher/backup`, async () => {
    if (!auth.isSetupDone(ctx)) return { ok: false };
    return { ok: true, file: path.basename(createBackup(ctx.db, backupOptions(ctx.opts.dataDir), 'thu-cong')) };
  });
  // Đặt lại mật khẩu khi chủ quên (biểu tượng cạnh đồng hồ). Danh sách dạng văn bản: mỗi dòng tên đăng nhập<TAB>họ tên.
  app.get(`${P}/launcher/accounts`, async (_req, reply) => {
    const list = auth.isSetupDone(ctx) ? topAccounts(ctx) : [];
    return reply.type('text/plain; charset=utf-8').send(list.map((a) => `${a.username}\t${a.fullName.replace(/\s+/g, ' ')}\n`).join(''));
  });
  app.post(`${P}/launcher/reset-password`, async (req) => {
    const b = (req.body ?? {}) as { username?: unknown; password?: unknown };
    resetTopPassword(ctx, String(b.username ?? ''), String(b.password ?? ''), 'launcher');
    return { ok: true };
  });
  app.post(`${P}/launcher/shutdown`, async (_req, reply) => {
    if (auth.isSetupDone(ctx)) {
      try {
        createBackup(ctx.db, backupOptions(ctx.opts.dataDir), 'thoat');
      } catch (e) {
        app.log.error(e);
      }
    }
    reply.send({ ok: true });
    exitSoon(0);
    return reply;
  });

  // ---------- Excel tài liệu soạn hằng ngày (giữ 5 bản cạnh bản sao lưu; quản trị)
  app.get(`${P}/orders-excel`, async (req) => {
    requireAdmin(actorOf(req));
    return { enabled: ordersExcel.ordersExcelEnabled(ctx), keep: ordersExcel.ORDERS_EXCEL_KEEP, items: ordersExcel.listOrdersExcel(ctx) };
  });
  app.put(`${P}/orders-excel`, async (req) => {
    const a = actorOf(req);
    requireAdmin(a);
    const { enabled } = z.object({ enabled: z.boolean() }).parse(req.body);
    ordersExcel.setOrdersExcelEnabled(ctx, enabled);
    ctx.audit(a, 'settings.orders_excel', null, null, { enabled });
    return { enabled };
  });
  app.get(`${P}/orders-excel/:name/download`, async (req, reply) => {
    requireAdmin(actorOf(req));
    const { name } = z.object({ name: z.string().max(64) }).parse(req.params);
    return reply
      .header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .header('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(name)}`)
      .send(ordersExcel.readOrdersExcel(ctx, name));
  });
  // Mở trang hiện tại trong trình duyệt mặc định (Chrome, Edge…) của máy đang chạy máy chủ.
  // Chỉ bản chạy trên máy, và chỉ khi yêu cầu đến từ chính máy đó (không cho máy khác trong LAN mở trình duyệt ở đây).
  // Có bản phát hành mới hơn không (chỉ báo, không tự tải).
  // Cập nhật ngay (bản cài Windows): tải, sao lưu, rồi thoát để launcher mở bộ cài
  app.post(`${P}/system/update/start`, async (req) => {
    ownerHere(req);
    return startUpdate(ctx);
  });
  app.get(`${P}/system/update/status`, async (req) => {
    ownerHere(req);
    return updateState(ctx);
  });
  app.post(`${P}/system/update/install`, async (req, reply) => {
    ownerHere(req);
    const r = await prepareInstall(ctx, actorOf(req));
    reply.send({ ok: true, ...r });
    exitSoon(EXIT_INSTALL_UPDATE);
    return reply;
  });
  app.get(`${P}/system/update-check`, async (req) => {
    actorOf(req);
    const u = await checkForUpdate(ctx);
    return onThisPc(req) ? u : { ...u, canInstall: false };
  });
  app.post(`${P}/system/open-browser`, async (req) => {
    if (ctx.isServer) throw forbidden('Chức năng này chỉ dùng khi chạy trên một máy');
    if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.ip)) throw forbidden('Chỉ mở được trình duyệt trên chính máy chạy HOLO Teacher');
    const b = z.object({ path: z.string().max(500).regex(/^\/[\w\-/?=&.%]*$/) }).parse(req.body);
    // Host đã được kiểm tra ở app.ts (chỉ localhost khi chạy trên máy)
    const url = `http://${req.headers.host ?? '127.0.0.1'}${b.path}`;
    if (process.env.TC_NO_OPEN !== '1') {
      // Không đi qua cmd: dấu & trong địa chỉ sẽ bị cmd hiểu thành tách lệnh
      if (process.platform === 'win32') spawn('rundll32', ['url.dll,FileProtocolHandler', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
      else spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
    return { ok: true, url };
  });
  app.get(`${P}/setup/status`, async () => ({
    setup: auth.isSetupDone(ctx),
    mode: ctx.isServer ? 'server' : 'desktop',
    needsToken: !!ctx.opts.server?.setupToken,
    version: ctx.opts.version,
  }));
  app.post(`${P}/setup`, async (req) => {
    auth.setup(ctx, SetupInput.parse(req.body));
    return { ok: true };
  });
  app.post(`${P}/auth/login`, async (req, reply) => {
    const r = auth.login(ctx, LoginInput.parse(req.body), req.ip, String(req.headers['user-agent'] ?? ''));
    reply.setCookie(SESSION_COOKIE, r.token, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: !!ctx.opts.server?.secureCookie,
      maxAge: 30 * 24 * 3600,
    });
    return r.me;
  });
  app.post(`${P}/auth/logout`, async (req, reply) => {
    auth.logout(ctx, actorOf(req));
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  });
  app.get(`${P}/auth/me`, async (req) => {
    const a = actorOf(req);
    return { id: a.userId, username: a.username, fullName: a.fullName, role: a.role, csrfToken: req.csrf };
  });
  app.post(`${P}/auth/password`, async (req) => {
    auth.changePassword(ctx, actorOf(req), ChangePasswordInput.parse(req.body));
    return { ok: true };
  });

  // ---------- người dùng
  app.get(`${P}/users`, async (req) => org.listUsers(ctx, actorOf(req)));
  app.post(`${P}/users`, async (req) => org.saveUser(ctx, actorOf(req), null, UserInput.parse(req.body)));
  app.put(`${P}/users/:id`, async (req) => org.saveUser(ctx, actorOf(req), Id.parse(req.params).id, UserInput.parse(req.body)));

  // ---------- AI
  app.get(`${P}/ai/providers`, async (req) => {
    actorOf(req);
    return providers.listProviders(ctx);
  });
  app.post(`${P}/ai/providers`, async (req) => providers.saveProvider(ctx, actorOf(req), null, AiProviderInput.parse(req.body)));
  app.put(`${P}/ai/providers/:id`, async (req) => providers.saveProvider(ctx, actorOf(req), Id.parse(req.params).id, AiProviderInput.parse(req.body)));
  app.delete(`${P}/ai/providers/:id`, async (req) => {
    providers.deleteProvider(ctx, actorOf(req), Id.parse(req.params).id);
    return { ok: true };
  });
  app.post(`${P}/ai/providers/test`, async (req) => {
    const b = z
      .object({
        id: z.string().optional(),
        kind: z.enum(['openai', 'gemini', 'openai_compatible']).optional(),
        apiKey: z.string().max(500).optional(),
        baseUrl: z.string().max(300).nullish(),
        model: z.string().max(200).optional(),
      })
      .parse(req.body);
    return providers.testProvider(ctx, actorOf(req), { ...b, baseUrl: b.baseUrl === undefined ? undefined : b.baseUrl || null });
  });

  // ---------- AI thuê bao: Claude/Codex CLI đã cài trên máy, đăng nhập bằng thuê bao người dùng (không API key)
  const Engine = z.object({ id: z.enum(['claude', 'codex']) });
  /** Đăng nhập, cài đặt chạy chương trình trên chính máy này: chỉ quản trị, chỉ bản chạy trên máy, chỉ từ chính máy đó. */
  const localAdmin = (req: FastifyRequest): void => {
    requireAdmin(actorOf(req));
    cli.requireDesktop(ctx);
    if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.ip)) throw forbidden('Chỉ làm được trên chính máy chạy HOLO Teacher');
  };
  app.get(`${P}/ai/cli`, async (req) => cli.cliStatus(ctx, actorOf(req)));
  app.put(`${P}/ai/cli`, async (req) => cli.setCliSettings(ctx, actorOf(req), AiCliSettingsInput.parse(req.body)));
  app.post(`${P}/ai/cli/:id/login`, async (req) => {
    localAdmin(req);
    const mode = z.object({ mode: z.enum(['browser', 'device']).optional() }).parse(req.body ?? {}).mode ?? 'browser';
    const r = await startLogin(Engine.parse(req.params).id, mode);
    if (!r.ok) throw conflict('AI_CLI_MISSING', r.message);
    return { url: r.url, code: r.code, message: r.message };
  });
  app.post(`${P}/ai/cli/:id/install`, async (req) => {
    localAdmin(req);
    const r = startInstall(Engine.parse(req.params).id);
    if (!r.started) throw conflict('AI_CLI_INSTALL', r.message);
    return r;
  });
  app.get(`${P}/ai/cli/:id/install-state`, async (req) => {
    localAdmin(req);
    return installState(Engine.parse(req.params).id);
  });

  await registerTeacherRoutes(app, ctx);
}
