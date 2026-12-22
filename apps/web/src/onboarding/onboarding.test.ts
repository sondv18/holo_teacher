// SPDX-License-Identifier: GPL-3.0-or-later
// Kiểm thử module Hướng dẫn: lưu trữ, lọc vai trò, checklist, What's New, bản dịch và selector data-tour.
// Chỉ nạp các file thuần (không React, không Driver.js).
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { OnbStorage, normalize, storageKey, type KV } from './storage.ts';
import {
  autoStartJourney,
  autoStartTour,
  canView,
  checklistProgress,
  computeChecklist,
  journeySegments,
  nextPos,
  prevPos,
  resumePosition,
  routeAt,
  routeMatches,
  segmentForRoute,
  startStepForRoute,
  stepCounter,
  stepsForDevice,
  tourStatus,
  toursForRoute,
  visibleTours,
} from './registry.ts';
import { compareVersions, pendingWhatsNew } from './version.ts';
import { CHECKLIST, CHECKLIST_PERM, FULL_JOURNEY, JOURNEYS, ROLE_PERMISSIONS, TOURS, permissionsForRole } from './tours/index.ts';
import EN from './i18n.en.ts';
import type { TourDef, Viewer } from './types.ts';

const memKV = (): KV & { m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
};
const viewer = (role: 'owner' | 'admin' | 'member'): Viewer => ({ role, permissions: permissionsForRole(role) });

describe('Storage (localStorage theo tài khoản + cửa hàng)', () => {
  it('khóa tách theo app, cửa hàng, tài khoản', () => {
    expect(storageKey('pos', 'S1', 'U1')).toBe('holo.onb.v1:pos:S1:U1');
    const kv = memKV();
    const a = new OnbStorage('pos', 'S1', 'U1', kv);
    const b = new OnbStorage('pos', 'S1', 'U2', kv);
    a.markSeen('sales', 1, true, 100);
    expect(a.isSeen('sales')).toBe(true);
    expect(b.isSeen('sales')).toBe(false);
    expect(new OnbStorage('pos', 'S1', 'U1', kv).get().seen.sales).toEqual({ at: 100, v: 1, completed: true });
  });

  it('dữ liệu hỏng / thiếu trường / sai kiểu => mặc định, không ném lỗi', () => {
    const kv = memKV();
    kv.setItem(storageKey('pos', 'S', 'U'), '{không phải json');
    const s = new OnbStorage('pos', 'S', 'U', kv);
    expect(s.get().enabled).toBe(true);
    expect(normalize({ enabled: 'x', seen: { a: { at: 'x' }, b: { at: 5 } }, events: { e: 'x', f: 3 }, checklist: null, lastVersion: 3 })).toEqual({
      enabled: true,
      seen: { b: { at: 5, v: 1, completed: false } },
      events: { f: 3 },
      checklist: { hidden: false, collapsed: false },
      lastVersion: null,
      resume: null,
    });
    expect(normalize({ resume: { journeyId: 'j', tourId: 't', step: -1 } }).resume).toBeNull();
    expect(normalize({ resume: { journeyId: 'j', tourId: 't', step: 2, at: 5 } }).resume).toEqual({ journeyId: 'j', tourId: 't', step: 2, at: 5 });
  });

  it('ghi lỗi (hết dung lượng) vẫn giữ trạng thái trong phiên', () => {
    const kv = memKV();
    kv.setItem = () => {
      throw new Error('QuotaExceeded');
    };
    const s = new OnbStorage('pos', 'S', 'U', kv);
    s.setEnabled(false);
    expect(s.get().enabled).toBe(false);
  });

  it('sự kiện chỉ ghi lần đầu; reset giữ công tắc bật và phiên bản', () => {
    const s = new OnbStorage('pos', 'S', 'U', memKV());
    s.recordEvent('visit:/reports', 1);
    s.recordEvent('visit:/reports', 2);
    expect(s.get().events['visit:/reports']).toBe(1);
    s.setLastVersion('2.0.2');
    s.setEnabled(false);
    s.setChecklist({ hidden: true });
    s.markSeen('welcome');
    s.setResume({ journeyId: 'j', tourId: 'sales', step: 1, at: 1 });
    let calls = 0;
    s.subscribe(() => calls++);
    s.reset();
    expect(calls).toBe(1);
    expect(s.get()).toEqual({ enabled: true, seen: {}, events: {}, checklist: { hidden: false, collapsed: false }, lastVersion: '2.0.2', resume: null });
  });

  it('phiên bản nội dung tour: xem bản cũ => "Có cập nhật"', () => {
    const s = new OnbStorage('pos', 'S', 'U', memKV());
    const t: TourDef = { id: 'x', title: 'X', summary: '', steps: [], version: 2 };
    expect(tourStatus(t, s.get())).toBe('new');
    s.markSeen('x', 1);
    expect(tourStatus(t, s.get())).toBe('updated');
    expect(s.isSeen('x', 2)).toBe(false);
    s.markSeen('x', 2);
    expect(tourStatus(t, s.get())).toBe('seen');
  });
});

describe('Registry: lọc theo vai trò / quyền / màn', () => {
  const ids = (v: Viewer) => visibleTours(TOURS, v).map((t) => t.id);

  it('quyền suy từ vai trò: chủ hệ thống, quản trị có ai.manage; giáo viên chỉ content.use', () => {
    expect(ROLE_PERMISSIONS.owner).toContain('ai.manage');
    expect(ROLE_PERMISSIONS.admin).toContain('ai.manage');
    expect(ROLE_PERMISSIONS.member).toEqual(['content.use']);
    expect(permissionsForRole('khong-ro')).toEqual(['content.use']);
  });
  it('giáo viên không thấy tour Cài đặt AI', () => {
    const m = ids(viewer('member'));
    expect(m).toEqual(expect.arrayContaining(['welcome', 'catalog', 'library', 'plans', 'slides', 'questions', 'exams', 'worksheets', 'lesson-hub', 'classes']));
    expect(m).not.toContain('ai-setup');
  });
  it('chủ hệ thống, quản trị thấy tất cả', () => {
    expect(ids(viewer('owner')).length).toBe(TOURS.length);
    expect(ids(viewer('admin')).length).toBe(TOURS.length);
  });
  it('vai trò + quyền phải thỏa cả hai; chưa đăng nhập => không thấy gì', () => {
    const t: TourDef = { id: 'a', title: '', summary: '', roles: ['member'], perms: ['content.use'], steps: [] };
    expect(canView(t, viewer('member'))).toBe(true);
    expect(canView(t, viewer('admin'))).toBe(false);
    expect(canView(t, { role: 'member', permissions: [] })).toBe(false);
    expect(canView(t, null)).toBe(false);
  });
  it('khớp màn theo từng đoạn đường dẫn', () => {
    expect(routeMatches('/', '/')).toBe(true);
    expect(routeMatches('/', '/plans')).toBe(false);
    expect(routeMatches('/exams', '/exams')).toBe(true);
    expect(routeMatches('/exams', '/exams/abc')).toBe(true);
    expect(routeMatches('/exams', '/exams-x')).toBe(false);
  });
  it('nút ❓: tour của màn hiện tại, đã lọc quyền', () => {
    expect(toursForRoute(TOURS, '/settings', viewer('member'))).toEqual([]);
    expect(toursForRoute(TOURS, '/settings', viewer('admin')).map((t) => t.id)).toEqual(['ai-setup']);
    expect(toursForRoute(TOURS, '/exams/abc', viewer('member')).map((t) => t.id)).toEqual(['exams']);
    expect(toursForRoute(TOURS, '/lesson/xyz', viewer('member')).map((t) => t.id)).toEqual(['lesson-hub']);
  });
  it('hành trình đầy đủ tự hiện lần đầu cho mọi vai trò; xem rồi / tắt hướng dẫn => không tự hiện', () => {
    const s = new OnbStorage('teacher', 'S', 'U', memKV());
    for (const r of ['owner', 'admin', 'member'] as const) expect(autoStartJourney(JOURNEYS, TOURS, viewer(r), s.get())?.id).toBe(FULL_JOURNEY.id);
    expect(autoStartTour(TOURS, viewer('admin'), s.get())).toBeNull(); // tour lẻ không tự hiện
    s.markSeen(FULL_JOURNEY.id);
    expect(autoStartJourney(JOURNEYS, TOURS, viewer('member'), s.get())).toBeNull();
    s.reset();
    s.setEnabled(false);
    expect(autoStartJourney(JOURNEYS, TOURS, viewer('member'), s.get())).toBeNull();
  });
});

describe('Hành trình liền mạch qua nhiều màn', () => {
  const ids = (v: Viewer) => journeySegments(FULL_JOURNEY, TOURS, v).map((t) => t.id);
  const t = (id: string) => TOURS.find((x) => x.id === id)!;
  const ADMIN = ['welcome', 'ai-setup', 'catalog', 'library', 'plans', 'slides', 'questions', 'exams', 'worksheets', 'lesson-hub', 'classes'];

  it('thứ tự nghiệp vụ giáo viên; màn không có quyền bị bỏ qua', () => {
    expect(ids(viewer('owner'))).toEqual(ADMIN);
    expect(ids(viewer('admin'))).toEqual(ADMIN);
    expect(ids(viewer('member'))).toEqual(ADMIN.filter((x) => x !== 'ai-setup'));
    expect(journeySegments({ id: 'x', title: '', summary: '', tourIds: ['khong-co', 'ai-setup', 'plans'] }, TOURS, viewer('member')).map((x) => x.id)).toEqual(['plans']);
  });

  it('chuyển bước qua màn: hết màn này sang bước đầu màn kế; lùi ở bước đầu về bước cuối màn trước; màn rỗng bị nhảy qua', () => {
    const lens = [3, 0, 2];
    expect(nextPos(lens, { seg: 0, step: 1 })).toEqual({ seg: 0, step: 2 });
    expect(nextPos(lens, { seg: 0, step: 2 })).toEqual({ seg: 2, step: 0 });
    expect(nextPos(lens, { seg: 2, step: 1 })).toBeNull();
    expect(prevPos(lens, { seg: 2, step: 0 })).toEqual({ seg: 0, step: 2 });
    expect(prevPos(lens, { seg: 0, step: 0 })).toBeNull();
  });

  it('bắt đầu từ màn hiện tại (nút ❓ ở màn giữa chạy màn đó → hết)', () => {
    const segs = journeySegments(FULL_JOURNEY, TOURS, viewer('admin'));
    expect(segmentForRoute(segs, '/')).toBe(0);
    expect(segmentForRoute(segs, '/settings')).toBe(1);
    expect(segmentForRoute(segs, '/plans')).toBe(4);
    expect(segmentForRoute(segs, '/slides')).toBe(5);
    expect(segmentForRoute(segs, '/exams/new')).toBe(7);
    expect(segmentForRoute(segs, '/guide')).toBe(-1);
    // Giáo án: danh sách (/plans) rồi trang soạn (/plans/new) trong cùng một màn
    const pl = t('plans');
    const steps = stepsForDevice(pl, true);
    expect(routeAt(pl, steps, 0)).toBe('/plans');
    expect(routeAt(pl, steps, 3)).toBe('/plans/new');
    expect(startStepForRoute(pl, steps, '/plans')).toBe(0);
    expect(routeAt(t('welcome'), stepsForDevice(t('welcome'), true), 0)).toBe('/');
  });

  it('tiếp tục từ chỗ dừng; màn không còn (đổi quyền) => từ đầu', () => {
    const segs = journeySegments(FULL_JOURNEY, TOURS, viewer('admin'));
    const r = (tourId: string, step: number) => ({ journeyId: FULL_JOURNEY.id, tourId, step, at: 1 });
    expect(resumePosition(segs, r('questions', 2), true, FULL_JOURNEY.id)).toEqual({ seg: 6, step: 2 });
    const member = journeySegments(FULL_JOURNEY, TOURS, viewer('member'));
    expect(resumePosition(member, r('questions', 2), true, FULL_JOURNEY.id)).toEqual({ seg: 5, step: 2 });
    expect(resumePosition(member, r('ai-setup', 1), true, FULL_JOURNEY.id)).toBeNull();
    expect(resumePosition(segs, r('plans', 1), true, 'khac')).toBeNull();
    expect(resumePosition(segs, null, true, FULL_JOURNEY.id)).toBeNull();
  });

  it('bộ đếm bước không tính bước bị bỏ qua', () => {
    expect(stepCounter(5, new Set([3]), 4)).toEqual({ current: 4, total: 4 });
    expect(stepCounter(5, new Set(), 0)).toEqual({ current: 1, total: 5 });
    expect(stepCounter(5, new Set([0]), 1)).toEqual({ current: 1, total: 4 });
  });

  it('tour Chào mừng không có bước tùy chọn: khung dash-start vẽ từ lúc vào màn, bấm ❓ khi đang tải tổng bước không đổi', () => {
    expect(t('welcome').steps.filter((s) => s.optional)).toEqual([]);
    expect(t('welcome').steps.some((s) => s.target === 'dash-start')).toBe(true);
  });

  it('mỗi màn trong hành trình có tên ngắn (nút "Tiếp: <màn> →"), màn và bước đầu có route', () => {
    for (const id of FULL_JOURNEY.tourIds) {
      expect(t(id).screen, id).toBeTruthy();
      expect(t(id).routes?.length, id).toBeGreaterThan(0);
      expect(t(id).steps[0]!.route, id).toBeTruthy();
    }
  });
});

describe('Checklist người mới (tính từ dữ liệu thật)', () => {
  it('6 việc, mọi giáo viên đều thấy', () => {
    expect(CHECKLIST.map((c) => c.id)).toEqual(['library', 'plan', 'question', 'exam', 'worksheet', 'print']);
    for (const r of ['owner', 'admin', 'member']) expect(ROLE_PERMISSIONS[r]).toContain(CHECKLIST_PERM);
  });

  it('việc có dữ kiện: chỉ xong theo dữ liệu, xem tour không tính', () => {
    const s = new OnbStorage('teacher', 'S', 'U', memKV());
    s.markSeen('plans');
    const rows = computeChecklist(CHECKLIST, { hasPlan: false, hasLibrary: undefined }, s.get());
    expect(rows.find((r) => r.id === 'plan')!.done).toBe(false);
    const rows2 = computeChecklist(CHECKLIST, { hasLibrary: true, hasPlan: true, hasQuestion: true, hasExam: true, hasWorksheet: false }, s.get());
    expect(rows2.filter((r) => r.done).map((r) => [r.id, r.source])).toEqual([
      ['library', 'data'],
      ['plan', 'data'],
      ['question', 'data'],
      ['exam', 'data'],
    ]);
  });

  it('mở bản in A4: xong khi đã mở trang in giáo án / đề / phiếu', () => {
    const s = new OnbStorage('teacher', 'S', 'U', memKV());
    const get = () => computeChecklist(CHECKLIST, {}, s.get());
    expect(get().find((r) => r.id === 'print')!.done).toBe(false);
    s.recordEvent('print:worksheet');
    expect(get().find((r) => r.id === 'print')).toMatchObject({ done: true, source: 'event' });
    expect(checklistProgress(get())).toEqual({ done: 1, total: 6, complete: false });
  });

  it('hoàn thành đủ 6 việc', () => {
    const s = new OnbStorage('teacher', 'S', 'U', memKV());
    s.recordEvent('print:exam');
    const rows = computeChecklist(CHECKLIST, { hasLibrary: true, hasPlan: true, hasQuestion: true, hasExam: true, hasWorksheet: true }, s.get());
    expect(checklistProgress(rows).complete).toBe(true);
  });
});

describe("What's New theo số phiên bản", () => {
  const wn = (v: string): TourDef => ({ id: 'wn-' + v, title: '', summary: '', whatsNewVersion: v, steps: [] });
  const list = [wn('0.1.1'), wn('0.2.0'), wn('0.1.10')];
  it('so sánh phiên bản theo số', () => {
    expect(compareVersions('0.1.10', '0.1.9')).toBe(1);
    expect(compareVersions('0.1.0', '0.1.0')).toBe(0);
    expect(compareVersions('0.1', '0.1.1')).toBe(-1);
  });
  it('chỉ hiện sau khi cập nhật, một lần, lấy bản mới nhất trong khoảng', () => {
    expect(pendingWhatsNew(list, null, '0.1.1')).toBeNull();
    expect(pendingWhatsNew(list, '0.1.1', '0.1.1')).toBeNull();
    expect(pendingWhatsNew(list, '0.1.0', '0.1.1')?.id).toBe('wn-0.1.1');
    expect(pendingWhatsNew(list, '0.1.0', '0.1.10')?.id).toBe('wn-0.1.10');
    expect(pendingWhatsNew(list, '0.1.0', '1.0.0')?.id).toBe('wn-0.2.0');
    expect(pendingWhatsNew(list, '0.2.0', '1.0.0')).toBeNull();
  });
  it('bản 0.1.0 là bản đầu: chưa có tour Có gì mới; tour nào có thì không vượt phiên bản hiện tại', () => {
    const pkg = JSON.parse(fs.readFileSync(new URL('../../../../package.json', import.meta.url), 'utf8')) as { version: string };
    for (const t of TOURS.filter((x) => x.whatsNewVersion)) expect(compareVersions(t.whatsNewVersion!, pkg.version), t.id).toBeLessThanOrEqual(0);
  });
});

describe('Nội dung tour', () => {
  it('mã tour không trùng, mỗi tour có bước, checklist trỏ tới tour có thật', () => {
    const ids = TOURS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of TOURS) expect(t.steps.length, t.id).toBeGreaterThan(0);
    for (const c of CHECKLIST) expect(ids, c.id).toContain(c.tourId);
  });

  it('mọi câu hiển thị đều có bản dịch tiếng Anh', () => {
    const texts = new Set<string>();
    for (const t of TOURS) {
      texts.add(t.title).add(t.summary);
      for (const s of t.steps) texts.add(s.title).add(s.body);
    }
    for (const c of CHECKLIST) texts.add(c.title);
    for (const j of JOURNEYS) texts.add(j.title).add(j.summary);
    for (const t of TOURS) if (t.screen) texts.add(t.screen);
    const missing = [...texts].filter((x) => EN[x] === undefined);
    expect(missing).toEqual([]);
  });

  it('mọi câu t()/ot() trong giao diện module có bản dịch', () => {
    const dir = path.dirname(fileURLToPath(import.meta.url));
    const src = ['components.tsx', 'engine.ts'].map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
    const keys = [...src.matchAll(/\bot\('((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]!.replace(/\\'/g, "'"));
    expect(keys.length).toBeGreaterThan(10);
    expect(keys.filter((k) => EN[k] === undefined)).toEqual([]);
  });
});

describe('Selector data-tour có trong giao diện', () => {
  // Kiểm tra tĩnh: mỗi tên data-tour mà tour dùng phải được gắn trong mã nguồn giao diện (data-tour="…" hoặc tour="…" của Card/Tabs).
  // Kiểm tra trên màn hình thật (desktop + điện thoại): scripts/tour-selectors.e2e.ts (Playwright).
  const webSrc = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const files: string[] = [];
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.tsx$/.test(e.name)) files.push(p);
    }
  };
  walk(webSrc);
  const declared = new Set<string>();
  for (const f of files) for (const m of fs.readFileSync(f, 'utf8').matchAll(/\b(?:data-)?tour="([^"]+)"/g)) declared.add(m[1]!);

  for (const t of TOURS) {
    it(`tour ${t.id}`, () => {
      const missing: string[] = [];
      for (const s of t.steps) {
        const names = s.target ? (Array.isArray(s.target) ? s.target : [s.target]) : [];
        if (names.length && !names.some((n) => declared.has(n))) missing.push(names.join(' | '));
        if (s.advanceWhen?.appear && !declared.has(s.advanceWhen.appear)) missing.push(s.advanceWhen.appear);
        for (const n of names) if (!declared.has(n)) expect.soft(declared.has(n), `data-tour="${n}" (tour ${t.id})`).toBe(true);
      }
      expect(missing).toEqual([]);
    });
  }
});
