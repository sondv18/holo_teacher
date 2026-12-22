// SPDX-License-Identifier: GPL-3.0-or-later
// Xuất Excel danh sách tài liệu soạn trong ngày, cất cạnh bản sao lưu (tùy chọn trong Cài đặt › Sao lưu, mặc định bật).
// File Excel đọc được bằng Excel/Google Sheets mà không cần phần mềm: phòng khi máy hỏng hoặc cần đối chiếu nhanh.
//
// Theo khuôn chung các app HOLO (tên file DonHang_YYYY-MM-DD.xlsx, giữ 5 bản, chỉ xuất ngày đã kết thúc, bù tối đa
// 5 ngày, nhớ ngày đã xuất trong app_meta.orders_excel_last_day). HOLO Teacher KHÔNG thu tiền (không có học phí,
// hóa đơn) nên chứng từ chính là TÀI LIỆU SOẠN: giáo án, đề kiểm tra, phiếu học tập, bài giảng trình chiếu được tạo
// hoặc sửa trong ngày. App không có cài đặt múi giờ: ngày tính theo giờ của máy chạy phần mềm. App chưa có thư mục
// sao lưu ngoài nên chỉ lưu trong <thư mục sao lưu>/excel.
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import type { AppContext } from '../core/context.ts';
import { backupOptions } from '../core/backup.ts';
import { badRequest, notFound } from '../core/errors.ts';
import type { Row } from '../db/database.ts';

/** Số file Excel giữ lại. */
export const ORDERS_EXCEL_KEEP = 5;
/** Khi máy tắt nhiều ngày, lúc bật lại xuất bù tối đa từng này ngày gần nhất. */
const CATCH_UP_DAYS = ORDERS_EXCEL_KEEP;
const NAME_RE = /^DonHang_\d{4}-\d{2}-\d{2}\.xlsx$/;
const SETTING = 'backupOrdersExcel';

export function ordersExcelEnabled(ctx: AppContext): boolean {
  return ctx.getSetting<boolean>(SETTING, true);
}

export function setOrdersExcelEnabled(ctx: AppContext, on: boolean): void {
  ctx.setSetting(SETTING, on);
}

export function ordersExcelDir(ctx: AppContext): string {
  const d = path.join(backupOptions(ctx.opts.dataDir).dir, 'excel');
  fs.mkdirSync(d, { recursive: true });
  return d;
}

const fileName = (day: string) => `DonHang_${day}.xlsx`;

/** Ngày yyyy-mm-dd theo giờ của máy. */
const dayKey = (ms: number) => new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);
/** Nửa đêm đầu ngày yyyy-mm-dd theo giờ của máy. */
function dayStart(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y!, m! - 1, d!).getTime();
}
function nextDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + 1)).toISOString().slice(0, 10);
}

/** Ngày cách hôm nay `back` ngày (lấy giữa trưa: an toàn với giờ mùa hè). */
function dayBefore(ctx: AppContext, back: number): string {
  return dayKey(dayStart(dayKey(ctx.now())) - back * 86_400_000 + 12 * 3_600_000);
}

/** hh:mm dd/mm/yyyy theo giờ của máy. */
function fmtTime(ms: number | null | undefined): string {
  if (!ms) return '';
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(ms)
      .map((x) => [x.type, x.value]),
  );
  return `${p.hour}:${p.minute} ${p.day}/${p.month}/${p.year}`;
}

interface Col {
  header: string;
  width?: number;
}
interface Sheet {
  title: string;
  columns: Col[];
  rows: (string | number)[][];
}

const KIND: Record<string, string> = { plan: 'Giáo án', exam: 'Đề kiểm tra', worksheet: 'Phiếu học tập', slides: 'Bài giảng trình chiếu' };
const SOURCE: Record<string, string> = { manual: 'Tự soạn', ai: 'AI soạn', template: 'Từ mẫu', import: 'Nhập từ file' };
const EXAM_STATUS: Record<string, string> = { draft: 'Bản nháp', generated: 'Đã tạo đề' };

/** Trang tính của một ngày (yyyy-mm-dd): tài liệu được tạo hoặc sửa trong ngày. */
export function dailyOrderSheets(ctx: AppContext, day: string): Sheet[] {
  const from = dayStart(day);
  const to = dayStart(nextDay(day));
  const pick = (kind: string, table: string, extra: string) =>
    `SELECT '${kind}' AS kind, d.title, d.grade, d.created_at, d.updated_at, s.name AS subject, u.full_name AS owner, ${extra}
     FROM ${table} d LEFT JOIN subjects s ON s.id = d.subject_id LEFT JOIN users u ON u.id = d.owner_id
     WHERE (d.created_at >= ? AND d.created_at < ?) OR (d.updated_at >= ? AND d.updated_at < ?)`;
  const lesson = (alias = 'd') => `(SELECT l.title FROM lessons l WHERE l.id = ${alias}.lesson_id)`;
  const docs = ctx.db.all<Row>(
    `SELECT * FROM (
       ${pick('plan', 'lesson_plans', `${lesson()} AS lesson, d.source, d.duration_min AS minutes, NULL AS status, d.is_template, d.template_name`)}
       UNION ALL ${pick('exam', 'exams', `NULL AS lesson, 'manual' AS source, d.duration_min AS minutes, d.status, 0 AS is_template, NULL AS template_name`)}
       UNION ALL ${pick('worksheet', 'worksheets', `${lesson()} AS lesson, d.source, NULL AS minutes, NULL AS status, 0 AS is_template, NULL AS template_name`)}
       UNION ALL ${pick('slides', 'slide_decks', `${lesson()} AS lesson, d.source, NULL AS minutes, NULL AS status, 0 AS is_template, NULL AS template_name`)}
     ) ORDER BY updated_at, kind, title`,
    ...Array.from({ length: 4 }, () => [from, to, from, to]).flat(),
  );
  return [
    {
      title: 'Tài liệu soạn',
      columns: [
        { header: 'Loại', width: 20 },
        { header: 'Tên tài liệu', width: 36 },
        { header: 'Môn', width: 16 },
        { header: 'Lớp' },
        { header: 'Bài học', width: 28 },
        { header: 'Thời lượng (phút)' },
        { header: 'Nguồn' },
        { header: 'Trạng thái' },
        { header: 'Soạn lúc', width: 18 },
        { header: 'Sửa lần cuối', width: 18 },
        { header: 'Giáo viên', width: 18 },
        { header: 'Ghi chú', width: 24 },
      ],
      rows: docs.map((d) => [
        KIND[d.kind] ?? d.kind,
        d.title,
        d.subject ?? '',
        d.grade,
        d.lesson ?? '',
        d.minutes ?? '',
        SOURCE[d.source] ?? d.source ?? '',
        d.status ? (EXAM_STATUS[d.status] ?? d.status) : '',
        fmtTime(d.created_at),
        fmtTime(d.updated_at),
        d.owner ?? '',
        [d.created_at >= from && d.created_at < to ? 'Soạn mới trong ngày' : 'Sửa trong ngày', d.is_template ? `Mẫu: ${d.template_name ?? ''}` : '']
          .filter(Boolean)
          .join(' · '),
      ]),
    },
  ];
}

async function toXlsx(sheets: Sheet[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'HOLO Teacher';
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.title.slice(0, 31));
    ws.addRow(s.columns.map((c) => c.header)).font = { bold: true };
    for (const r of s.rows) ws.addRow(r);
    s.columns.forEach((c, i) => {
      ws.getColumn(i + 1).width = c.width ?? Math.max(12, c.header.length + 2);
    });
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

function prune(dir: string): void {
  const files = fs
    .readdirSync(dir)
    .filter((f) => NAME_RE.test(f))
    .sort()
    .reverse();
  for (const f of files.slice(ORDERS_EXCEL_KEEP)) fs.rmSync(path.join(dir, f), { force: true });
}

/** Ghi file Excel của một ngày (yyyy-mm-dd, ghi đè nếu đã có). Ngày không có tài liệu thì không tạo file. Trả tên file hoặc null. */
export async function exportOrdersExcel(ctx: AppContext, day: string): Promise<string | null> {
  const sheets = dailyOrderSheets(ctx, day);
  if (sheets.every((s) => s.rows.length === 0)) return null;
  const name = fileName(day);
  const dir = ordersExcelDir(ctx);
  fs.writeFileSync(path.join(dir, name), await toXlsx(sheets));
  prune(dir);
  return name;
}

/** Xuất các ngày đã kết thúc chưa xuất, tối đa CATCH_UP_DAYS ngày gần nhất. Ngày hôm nay chưa xuất vì còn đang làm. */
export async function runDailyOrdersExcel(ctx: AppContext): Promise<string[]> {
  if (!ordersExcelEnabled(ctx)) return [];
  const yesterday = dayBefore(ctx, 1);
  const last = ctx.getMeta('orders_excel_last_day') ?? '';
  if (last >= yesterday) return [];
  const done: string[] = [];
  for (let back = CATCH_UP_DAYS; back >= 1; back--) {
    const day = dayBefore(ctx, back);
    if (day <= last) continue;
    const name = await exportOrdersExcel(ctx, day);
    if (name) done.push(name);
  }
  ctx.setMeta('orders_excel_last_day', yesterday);
  return done;
}

/** Kiểm tra mỗi giờ (cùng nhịp sao lưu hằng ngày). */
export function scheduleDailyOrdersExcel(ctx: AppContext, log: (msg: string, err?: unknown) => void): NodeJS.Timeout {
  const tick = () => {
    runDailyOrdersExcel(ctx).then(
      (files) => files.length && log(`orders excel: ${files.join(', ')}`),
      (e) => log('orders excel failed', e),
    );
  };
  setTimeout(tick, 90_000).unref();
  const t = setInterval(tick, 3600_000);
  t.unref();
  return t;
}

export function listOrdersExcel(ctx: AppContext): { name: string; size: number; createdAt: number }[] {
  const dir = ordersExcelDir(ctx);
  return fs
    .readdirSync(dir)
    .filter((f) => NAME_RE.test(f))
    .sort()
    .reverse()
    .map((f) => {
      const st = fs.statSync(path.join(dir, f));
      return { name: f, size: st.size, createdAt: st.mtimeMs };
    });
}

export function readOrdersExcel(ctx: AppContext, name: string): Buffer {
  if (!NAME_RE.test(name)) throw badRequest('Tên file không hợp lệ');
  const f = path.join(ordersExcelDir(ctx), name);
  if (!fs.existsSync(f)) throw notFound('File');
  return fs.readFileSync(f);
}
