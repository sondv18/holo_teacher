// SPDX-License-Identifier: GPL-3.0-or-later
// Excel hằng ngày cạnh bản sao lưu (Cài đặt › Sao lưu, mặc định bật, giữ 5 bản gần nhất).
// HOLO Teacher không thu tiền: chứng từ chính là tài liệu soạn (giáo án, đề, phiếu học tập, bài giảng) tạo / sửa trong ngày.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import type { FastifyInstance } from 'fastify';
import { deckFromPlan, type CatalogDto } from '@teacher/shared';
import { Db } from '../apps/server/src/db/database.ts';
import { AppContext } from '../apps/server/src/core/context.ts';
import { buildApp } from '../apps/server/src/http/app.ts';
import { seedCatalog } from '../apps/server/src/teacher/catalog.ts';
import { exportOrdersExcel, ordersExcelDir, runDailyOrdersExcel } from '../apps/server/src/app/ordersExcel.ts';
import { Client, setupOwner } from './helpers.ts';

// exceljs là phụ thuộc của apps/server, nạp từ đó để đọc lại file đã xuất.
const ExcelJS = createRequire(new URL('../apps/server/package.json', import.meta.url))('exceljs') as typeof import('exceljs');
const DAY = 86_400_000;
const D = '2026-12-14';

let dir: string;
let clock: { now: number };
let ctx: AppContext;
let app: FastifyInstance;
let owner: Client;
let cat: CatalogDto;
const lessonId = (title: string) => cat.lessons.find((l) => l.title === title)!.id;

beforeEach(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tcxl-'));
  // 10:00 sáng 14/12/2026 theo giờ máy chạy test (app không có cài đặt múi giờ)
  clock = { now: new Date(2026, 11, 14, 10, 0, 0).getTime() };
  const db = new Db(':memory:');
  db.migrate();
  ctx = new AppContext(db, { dataDir: dir, version: 'test', masterKey: randomBytes(32), now: () => clock.now });
  seedCatalog(ctx);
  app = await buildApp(ctx);
  owner = await setupOwner(app);
  cat = await owner.ok('GET', '/catalog');
});
afterEach(async () => {
  await app.close();
  ctx.db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

/** Soạn một giáo án và một bộ slide dựng từ giáo án đó trong ngày. */
async function prepareDay() {
  const lid = lessonId('Bảng nhân 3');
  const d = await owner.ok('GET', `/plans/draft?lessonId=${lid}`);
  d.lessonId = lid;
  const plan = await owner.ok('POST', '/plans', { title: d.title, lessonId: lid, subjectId: d.subjectId, grade: d.grade, durationMin: 35, data: d.data });
  clock.now += 3_600_000;
  const deck = deckFromPlan({ title: d.title, subjectName: 'Toán', grade: d.grade, durationMin: 35, data: d.data }, []);
  await owner.ok('POST', '/slides', { title: 'Slide bảng nhân 3', lessonId: d.lessonId, planId: plan.id, subjectId: d.subjectId, grade: d.grade, data: deck });
  return { plan, draft: d };
}

describe('Excel tài liệu soạn hằng ngày', () => {
  it('mặc định bật; hôm nay chưa xuất, qua ngày thì xuất đúng 1 file; chạy lại không xuất trùng; ngày sau ghi tài liệu sửa lại', async () => {
    expect((await owner.ok<any>('GET', '/orders-excel')).enabled).toBe(true);
    const { plan, draft } = await prepareDay();
    expect(await runDailyOrdersExcel(ctx)).toEqual([]); // ngày đang làm chưa xuất
    clock.now += DAY;
    expect(await runDailyOrdersExcel(ctx)).toEqual([`DonHang_${D}.xlsx`]);
    expect(await runDailyOrdersExcel(ctx)).toEqual([]);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(path.join(ordersExcelDir(ctx), `DonHang_${D}.xlsx`));
    const ws = wb.getWorksheet('Tài liệu soạn')!;
    expect(ws.rowCount).toBe(3);
    expect(ws.getRow(2).getCell(1).value).toBe('Giáo án');
    expect(ws.getRow(2).getCell(2).value).toBe(plan.title);
    expect(ws.getRow(2).getCell(4).value).toBe(3);
    expect(ws.getRow(2).getCell(5).value).toBe('Bảng nhân 3');
    expect(ws.getRow(2).getCell(9).value).toBe('10:00 14/12/2026');
    expect(ws.getRow(2).getCell(11).value).toBe('Chủ');
    expect(ws.getRow(2).getCell(12).value).toBe('Soạn mới trong ngày');
    expect(ws.getRow(3).getCell(1).value).toBe('Bài giảng trình chiếu');
    expect(ws.getRow(3).getCell(2).value).toBe('Slide bảng nhân 3');

    // Hôm sau sửa giáo án: file của hôm sau ghi là sửa trong ngày
    await owner.ok('PUT', `/plans/${plan.id}`, { title: 'Bảng nhân 3 (sửa)', lessonId: draft.lessonId, subjectId: draft.subjectId, grade: draft.grade, durationMin: 35, data: draft.data });
    clock.now += DAY;
    expect(await runDailyOrdersExcel(ctx)).toEqual(['DonHang_2026-12-15.xlsx']);
    const wb2 = new ExcelJS.Workbook();
    await wb2.xlsx.readFile(path.join(ordersExcelDir(ctx), 'DonHang_2026-12-15.xlsx'));
    const ws2 = wb2.getWorksheet('Tài liệu soạn')!;
    expect(ws2.rowCount).toBe(2);
    expect(ws2.getRow(2).getCell(2).value).toBe('Bảng nhân 3 (sửa)');
    expect(ws2.getRow(2).getCell(12).value).toBe('Sửa trong ngày');
  });

  it('API liệt kê và tải về; giáo viên thường không có quyền; tên file lạ bị chặn', async () => {
    await prepareDay();
    clock.now += DAY;
    await runDailyOrdersExcel(ctx);
    const list = await owner.ok<any>('GET', '/orders-excel');
    expect(list.keep).toBe(5);
    expect(list.items.map((f: any) => f.name)).toEqual([`DonHang_${D}.xlsx`]);
    const dl = await owner.req('GET', `/orders-excel/DonHang_${D}.xlsx/download`);
    expect(dl.statusCode).toBe(200);
    expect(dl.headers['content-type']).toContain('spreadsheetml');
    expect((await owner.req('GET', '/orders-excel/..%2Fteacher.db/download')).statusCode).toBe(422);
    await owner.ok('POST', '/users', { username: 'giaovien', fullName: 'GV', role: 'member', password: 'giaovien123' });
    const gv = new Client(app);
    await gv.login('giaovien', 'giaovien123');
    expect((await gv.req('GET', '/orders-excel')).statusCode).toBe(403);
    expect((await gv.req('PUT', '/orders-excel', { enabled: false })).statusCode).toBe(403);
    expect((await gv.req('GET', `/orders-excel/DonHang_${D}.xlsx/download`)).statusCode).toBe(403);
  });

  it('giữ 5 bản gần nhất, không xóa file khác', async () => {
    await prepareDay();
    const d = ordersExcelDir(ctx);
    for (let i = 1; i <= 6; i++) fs.writeFileSync(path.join(d, `DonHang_2026-12-0${i}.xlsx`), 'x');
    fs.writeFileSync(path.join(d, 'ghi-chu.txt'), 'không phải file Excel, không được xóa');
    expect(await exportOrdersExcel(ctx, D)).toBe(`DonHang_${D}.xlsx`);
    const kept = fs.readdirSync(d).filter((f) => f.startsWith('DonHang_')).sort();
    expect(kept).toEqual(['DonHang_2026-12-03.xlsx', 'DonHang_2026-12-04.xlsx', 'DonHang_2026-12-05.xlsx', 'DonHang_2026-12-06.xlsx', `DonHang_${D}.xlsx`]);
    expect(fs.existsSync(path.join(d, 'ghi-chu.txt'))).toBe(true);
  });

  it('ngày không có tài liệu không tạo file; tắt tùy chọn thì không xuất', async () => {
    expect(await exportOrdersExcel(ctx, D)).toBeNull();
    await owner.ok('PUT', '/orders-excel', { enabled: false });
    expect((await owner.ok<any>('GET', '/orders-excel')).enabled).toBe(false);
    await prepareDay();
    clock.now += DAY;
    expect(await runDailyOrdersExcel(ctx)).toEqual([]);
    expect(fs.readdirSync(ordersExcelDir(ctx))).toEqual([]);
  });
});
