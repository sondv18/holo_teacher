// SPDX-License-Identifier: GPL-3.0-or-later
// Phiếu bài tập A4: điền từ, nối, trắc nghiệm, tự luận; phân hóa cơ bản/chuẩn/nâng cao (BR-30..BR-33).
import type { z } from 'zod';
import {
  emptyWsItem,
  normalizeSearch,
  WorksheetDataSchema,
  type Level,
  type WorksheetData,
  type WorksheetDto,
  type WorksheetInput,
  type WorksheetListItemDto,
  type WsLevel,
  type WsSection,
} from '@teacher/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { badRequest, conflict } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { ownerSql, requireOwned } from '../app/access.ts';
import { checkPlacement, lessonRef } from './catalog.ts';
import { listQuestions } from './questions.ts';

const SELECT = `SELECT w.*, s.name AS subject_name, l.title AS lesson_title, u.full_name AS owner_name
  FROM worksheets w JOIN subjects s ON s.id = w.subject_id LEFT JOIN lessons l ON l.id = w.lesson_id JOIN users u ON u.id = w.owner_id`;

function listDto(r: Row): WorksheetListItemDto {
  const data = JSON.parse(r.data_json) as WorksheetData;
  return {
    id: r.id,
    title: r.title,
    lessonId: r.lesson_id,
    lessonTitle: r.lesson_title,
    subjectId: r.subject_id,
    subjectName: r.subject_name,
    grade: r.grade,
    level: r.level,
    source: r.source,
    itemCount: data.sections.reduce((a, b) => a + b.items.length, 0),
    ownerName: r.owner_name,
    updatedAt: r.updated_at,
  };
}

export function listWorksheets(ctx: AppContext, actor: Actor, f: { q?: string; subjectId?: string; grade?: number; lessonId?: string; limit?: number }): WorksheetListItemDto[] {
  const o = ownerSql(actor, 'w');
  const where = [o.where];
  const params: (string | number)[] = [...o.params];
  if (f.subjectId) {
    where.push('w.subject_id = ?');
    params.push(f.subjectId);
  }
  if (f.grade) {
    where.push('w.grade = ?');
    params.push(f.grade);
  }
  if (f.lessonId) {
    where.push('w.lesson_id = ?');
    params.push(f.lessonId);
  }
  if (f.q?.trim()) {
    where.push('w.search_text LIKE ?');
    params.push(`%${normalizeSearch(f.q)}%`);
  }
  return ctx.db.all<Row>(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY w.updated_at DESC LIMIT ?`, ...params, Math.min(f.limit ?? 500, 1000)).map(listDto);
}

export function getWorksheet(ctx: AppContext, actor: Actor, id: string): WorksheetDto {
  requireOwned(ctx, actor, 'worksheets', id, 'Phiếu bài tập');
  const r = ctx.db.get<Row>(`${SELECT} WHERE w.id = ?`, id)!;
  return { ...listDto(r), instructions: r.instructions, data: WorksheetDataSchema.parse(JSON.parse(r.data_json)) as WorksheetData };
}

/** BR-31: câu điền phải có chỗ trống [..]; câu trắc nghiệm có đáp án trong các lựa chọn; câu nối đủ hai vế. */
export function checkWorksheet(data: WorksheetData): void {
  data.sections.forEach((s, si) =>
    s.items.forEach((it, ii) => {
      const where = `Phần ${si + 1}, câu ${ii + 1}`;
      if (!it.text.trim()) throw badRequest(`${where}: chưa có nội dung`);
      if (s.kind === 'fill' && !/\[[^\]]+\]/.test(it.text)) throw badRequest(`${where}: câu điền cần đáp án trong ngoặc vuông, ví dụ [12]`);
      if (s.kind === 'match' && !it.right.trim()) throw badRequest(`${where}: thiếu vế cột phải`);
      if (s.kind === 'mcq') {
        const i = it.answer.trim().toUpperCase().charCodeAt(0) - 65;
        if (it.options.length < 2 || it.options.some((o) => !o.trim()) || i < 0 || i >= it.options.length) throw badRequest(`${where}: câu trắc nghiệm cần ít nhất 2 lựa chọn và đáp án đúng`);
      }
    }),
  );
}

export function saveWorksheet(ctx: AppContext, actor: Actor, id: string | null, i: z.infer<typeof WorksheetInput>): WorksheetDto {
  const place = checkPlacement(ctx, i.subjectId, i.grade, null, i.lessonId);
  checkWorksheet(i.data);
  const now = ctx.now();
  const wid = id ?? uuidv7();
  const lessonTitle = place.lessonId ? lessonRef(ctx, place.lessonId).title : '';
  const st = normalizeSearch(`${i.title} ${lessonTitle}`);
  ctx.db.tx(() => {
    if (id) {
      requireOwned(ctx, actor, 'worksheets', id, 'Phiếu bài tập');
      ctx.db.run(
        'UPDATE worksheets SET lesson_id = ?, subject_id = ?, grade = ?, title = ?, level = ?, instructions = ?, data_json = ?, search_text = ?, updated_at = ? WHERE id = ?',
        place.lessonId,
        i.subjectId,
        i.grade,
        i.title,
        i.level,
        i.instructions,
        JSON.stringify(i.data),
        st,
        now,
        id,
      );
    } else
      ctx.db.run(
        `INSERT INTO worksheets(id, owner_id, lesson_id, subject_id, grade, title, level, instructions, data_json, source, search_text, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        wid,
        actor.userId,
        place.lessonId,
        i.subjectId,
        i.grade,
        i.title,
        i.level,
        i.instructions,
        JSON.stringify(i.data),
        i.source,
        st,
        now,
        now,
      );
    ctx.audit(actor, id ? 'worksheet.update' : 'worksheet.create', 'worksheet', wid, id ? undefined : { source: i.source });
  });
  return getWorksheet(ctx, actor, wid);
}

export function deleteWorksheet(ctx: AppContext, actor: Actor, id: string): void {
  requireOwned(ctx, actor, 'worksheets', id, 'Phiếu bài tập');
  ctx.db.tx(() => {
    ctx.db.run('DELETE FROM worksheets WHERE id = ?', id);
    ctx.audit(actor, 'worksheet.delete', 'worksheet', id);
  });
}

/** Mức phân hóa → mức độ câu hỏi lấy từ ngân hàng (BR-32). */
const LEVELS_FOR: Record<WsLevel, Level[]> = { basic: [1], standard: [1, 2], advanced: [2, 3] };

/**
 * Tạo bản nháp phiếu từ ngân hàng câu hỏi của bài (không cần AI, BR-33): câu trắc nghiệm → phần khoanh,
 * câu điền → phần điền (đáp án đặt trong ngoặc vuông), câu tự luận → phần tự luận.
 */
export function draftFromBank(ctx: AppContext, actor: Actor, lessonId: string, level: WsLevel, max = 10): { title: string; subjectId: string; grade: number; data: WorksheetData } {
  const l = lessonRef(ctx, lessonId);
  const levels = LEVELS_FOR[level];
  const qs = listQuestions(ctx, actor, { lessonId }).filter((q) => levels.includes(q.level));
  if (!qs.length) throw conflict('NO_QUESTIONS', 'Bài này chưa có câu hỏi phù hợp mức phân hóa trong ngân hàng');
  const pick = qs.slice(0, max);
  const sections: WsSection[] = [];
  const mcq = pick.filter((q) => q.type === 'mcq' || q.type === 'tf');
  const fill = pick.filter((q) => q.type === 'fill');
  const essay = pick.filter((q) => q.type === 'essay');
  if (mcq.length) {
    sections.push({ kind: 'mcq', title: 'Khoanh vào chữ đặt trước câu trả lời đúng', items: mcq.map((q) => ({ ...emptyWsItem(), text: q.stem, options: q.options, answer: q.answer })) });
  }
  if (fill.length)
    sections.push({
      kind: 'fill',
      title: 'Điền vào chỗ chấm',
      items: fill.map((q) => ({ ...emptyWsItem(), text: q.stem.includes('[') ? q.stem : `${q.stem.replace(/\s*(\.{3,}|…+|_{2,})\s*$/, '')} [${q.answer}]` })),
    });
  if (essay.length) {
    sections.push({ kind: 'essay', title: 'Bài tập tự luận', items: essay.map((q) => ({ ...emptyWsItem(), text: q.stem, answer: q.answer, lines: 4 })) });
  }
  return { title: `Phiếu bài tập: ${l.title}`, subjectId: l.subjectId, grade: l.grade, data: { sections } };
}
