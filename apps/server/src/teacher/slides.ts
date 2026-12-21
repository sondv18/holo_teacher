// SPDX-License-Identifier: GPL-3.0-or-later
// Slide bài giảng: soạn tay, dựng từ giáo án (không cần AI) hoặc từ bản nháp AI; xuất PowerPoint (BR-70..BR-75).
import type { z } from 'zod';
import {
  blankDeck,
  checkDeck,
  deckFromPlan,
  gradeLabel,
  normalizeSearch,
  SlideDeckDataSchema,
  type SlideDeckData,
  type SlideDeckDto,
  type SlideDeckInput,
  type SlideDeckListItemDto,
  type SlideDraftDto,
} from '@teacher/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { badRequest } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { ownerSql, requireOwned } from '../app/access.ts';
import { checkPlacement, lessonRef } from './catalog.ts';
import { getPlan } from './plans.ts';
import { listQuestions } from './questions.ts';

const SELECT = `SELECT d.*, s.name AS subject_name, l.title AS lesson_title, u.full_name AS owner_name
  FROM slide_decks d JOIN subjects s ON s.id = d.subject_id LEFT JOIN lessons l ON l.id = d.lesson_id JOIN users u ON u.id = d.owner_id`;

function listDto(r: Row): SlideDeckListItemDto {
  const data = JSON.parse(r.data_json) as SlideDeckData;
  return {
    id: r.id,
    title: r.title,
    lessonId: r.lesson_id,
    lessonTitle: r.lesson_title,
    planId: r.plan_id,
    subjectId: r.subject_id,
    subjectName: r.subject_name,
    grade: r.grade,
    theme: r.theme,
    source: r.source,
    slideCount: data.slides.length,
    ownerName: r.owner_name,
    updatedAt: r.updated_at,
  };
}

export function listDecks(ctx: AppContext, actor: Actor, f: { q?: string; subjectId?: string; grade?: number; lessonId?: string; limit?: number }): SlideDeckListItemDto[] {
  const o = ownerSql(actor, 'd');
  const where = [o.where];
  const params: (string | number)[] = [...o.params];
  if (f.subjectId) {
    where.push('d.subject_id = ?');
    params.push(f.subjectId);
  }
  if (f.grade) {
    where.push('d.grade = ?');
    params.push(f.grade);
  }
  if (f.lessonId) {
    where.push('d.lesson_id = ?');
    params.push(f.lessonId);
  }
  if (f.q?.trim()) {
    where.push('d.search_text LIKE ?');
    params.push(`%${normalizeSearch(f.q)}%`);
  }
  return ctx.db.all<Row>(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY d.updated_at DESC LIMIT ?`, ...params, Math.min(f.limit ?? 500, 1000)).map(listDto);
}

export function getDeck(ctx: AppContext, actor: Actor, id: string): SlideDeckDto {
  requireOwned(ctx, actor, 'slide_decks', id, 'Bộ slide');
  const r = ctx.db.get<Row>(`${SELECT} WHERE d.id = ?`, id)!;
  return { ...listDto(r), data: SlideDeckDataSchema.parse(JSON.parse(r.data_json)) as SlideDeckData };
}

export function saveDeck(ctx: AppContext, actor: Actor, id: string | null, i: z.infer<typeof SlideDeckInput>): SlideDeckDto {
  const place = checkPlacement(ctx, i.subjectId, i.grade, null, i.lessonId);
  const err = checkDeck(i.data);
  if (err) throw badRequest(err);
  // Giáo án gắn kèm phải là của chính giáo viên (không phải của mình → 404)
  if (i.planId) getPlan(ctx, actor, i.planId);
  const now = ctx.now();
  const did = id ?? uuidv7();
  const lessonTitle = place.lessonId ? lessonRef(ctx, place.lessonId).title : '';
  const st = normalizeSearch(`${i.title} ${lessonTitle}`);
  ctx.db.tx(() => {
    if (id) {
      requireOwned(ctx, actor, 'slide_decks', id, 'Bộ slide');
      ctx.db.run(
        // Nguồn theo nội dung hiện tại: thay bằng bản nháp AI thì nhãn thành AI (BR-62)
        'UPDATE slide_decks SET lesson_id = ?, plan_id = ?, subject_id = ?, grade = ?, title = ?, theme = ?, data_json = ?, source = ?, search_text = ?, updated_at = ? WHERE id = ?',
        place.lessonId,
        i.planId,
        i.subjectId,
        i.grade,
        i.title,
        i.theme,
        JSON.stringify(i.data),
        i.source,
        st,
        now,
        id,
      );
    } else
      ctx.db.run(
        `INSERT INTO slide_decks(id, owner_id, lesson_id, plan_id, subject_id, grade, title, theme, data_json, source, search_text, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        did,
        actor.userId,
        place.lessonId,
        i.planId,
        i.subjectId,
        i.grade,
        i.title,
        i.theme,
        JSON.stringify(i.data),
        i.source,
        st,
        now,
        now,
      );
    ctx.audit(actor, id ? 'slides.update' : 'slides.create', 'slide_deck', did, id ? undefined : { source: i.source });
  });
  return getDeck(ctx, actor, did);
}

export function deleteDeck(ctx: AppContext, actor: Actor, id: string): void {
  requireOwned(ctx, actor, 'slide_decks', id, 'Bộ slide');
  ctx.db.tx(() => {
    ctx.db.run('DELETE FROM slide_decks WHERE id = ?', id);
    ctx.audit(actor, 'slides.delete', 'slide_deck', id);
  });
}

/**
 * Bản nháp bộ slide (không cần AI, BR-74): có giáo án → dựng theo giáo án, kèm câu trắc nghiệm của bài trong ngân hàng
 * nếu chọn; chỉ có bài học → khung 4 hoạt động có sẵn tên bài; không có gì → khung trống.
 */
export function draftDeck(ctx: AppContext, actor: Actor, f: { planId?: string; lessonId?: string; questions?: boolean }): SlideDraftDto {
  if (f.planId) {
    const p = getPlan(ctx, actor, f.planId);
    const qs = f.questions && p.lessonId ? listQuestions(ctx, actor, { lessonId: p.lessonId }) : [];
    return {
      title: p.title,
      subjectId: p.subjectId,
      grade: p.grade,
      lessonId: p.lessonId,
      planId: p.id,
      data: deckFromPlan({ title: p.title, subjectName: p.subjectName, grade: p.grade, durationMin: p.durationMin, data: p.data }, qs),
    };
  }
  if (f.lessonId) {
    const l = lessonRef(ctx, f.lessonId);
    const d = blankDeck(l.title, `${l.subjectName} – ${gradeLabel(l.grade)}`);
    const goals = l.objectives
      .split(/\r?\n/)
      .map((x) => x.trim().replace(/^[-+•*–]\s+/, ''))
      .filter(Boolean)
      .slice(0, 6)
      .join('\n');
    if (goals) d.slides[1]!.body = goals;
    return { title: l.title, subjectId: l.subjectId, grade: l.grade, lessonId: l.id, planId: null, data: d };
  }
  return { title: '', subjectId: null, grade: null, lessonId: null, planId: null, data: blankDeck() };
}
