// SPDX-License-Identifier: GPL-3.0-or-later
// Giáo án: soạn tay, từ mẫu trống, từ mẫu đã lưu, hoặc từ bản nháp AI đã được giáo viên duyệt (BR-10..BR-15).
import type { z } from 'zod';
import { blankPlan, normalizeSearch, PlanDataSchema, type PlanData, type PlanDto, type PlanInput, type PlanListItemDto } from '@teacher/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { badRequest } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { ownerSql, requireOwned } from '../app/access.ts';
import { checkPlacement, lessonRef } from './catalog.ts';

const SELECT = `SELECT p.*, s.name AS subject_name, l.title AS lesson_title, u.full_name AS owner_name
  FROM lesson_plans p JOIN subjects s ON s.id = p.subject_id LEFT JOIN lessons l ON l.id = p.lesson_id JOIN users u ON u.id = p.owner_id`;

function listDto(r: Row): PlanListItemDto {
  return {
    id: r.id,
    title: r.title,
    lessonId: r.lesson_id,
    lessonTitle: r.lesson_title,
    subjectId: r.subject_id,
    subjectName: r.subject_name,
    grade: r.grade,
    durationMin: r.duration_min,
    source: r.source,
    isTemplate: !!r.is_template,
    templateName: r.template_name,
    ownerName: r.owner_name,
    updatedAt: r.updated_at,
  };
}
const dto = (r: Row): PlanDto => ({
  ...listDto(r),
  data: PlanDataSchema.parse(JSON.parse(r.data_json)) as PlanData,
  aiModel: r.ai_model,
});

export function listPlans(
  ctx: AppContext,
  actor: Actor,
  f: {
    q?: string;
    subjectId?: string;
    grade?: number;
    lessonId?: string;
    templates?: boolean;
    limit?: number;
  },
): PlanListItemDto[] {
  const o = ownerSql(actor, 'p');
  const where = [o.where, 'p.is_template = ?'];
  const params: (string | number)[] = [...o.params, f.templates ? 1 : 0];
  if (f.subjectId) {
    where.push('p.subject_id = ?');
    params.push(f.subjectId);
  }
  if (f.grade) {
    where.push('p.grade = ?');
    params.push(f.grade);
  }
  if (f.lessonId) {
    where.push('p.lesson_id = ?');
    params.push(f.lessonId);
  }
  if (f.q?.trim()) {
    where.push('p.search_text LIKE ?');
    params.push(`%${normalizeSearch(f.q)}%`);
  }
  return ctx.db.all<Row>(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY p.updated_at DESC LIMIT ?`, ...params, Math.min(f.limit ?? 500, 1000)).map(listDto);
}

export function getPlan(ctx: AppContext, actor: Actor, id: string): PlanDto {
  requireOwned(ctx, actor, 'lesson_plans', id, 'Giáo án');
  return dto(ctx.db.get<Row>(`${SELECT} WHERE p.id = ?`, id)!);
}

/** Bản nháp giáo án trống theo mẫu 4 hoạt động, điền sẵn yêu cầu cần đạt của bài (không cần AI, BR-10). */
export function draftFromLesson(ctx: AppContext, lessonId: string | null, durationMin: number): { title: string; data: PlanData; subjectId?: string; grade?: number } {
  if (!lessonId) return { title: '', data: blankPlan(durationMin) };
  const l = lessonRef(ctx, lessonId);
  return {
    title: l.title,
    subjectId: l.subjectId,
    grade: l.grade,
    data: blankPlan(durationMin, l.objectives),
  };
}

/** BR-11: tổng thời lượng các hoạt động phải bằng thời lượng tiết dạy. */
function checkMinutes(i: z.infer<typeof PlanInput>): void {
  if (!i.data.activities.length) return;
  const sum = i.data.activities.reduce((a, b) => a + b.minutes, 0);
  if (sum !== i.durationMin) throw badRequest(`Tổng thời gian các hoạt động (${sum} phút) khác thời lượng tiết dạy (${i.durationMin} phút)`);
}

function searchText(i: z.infer<typeof PlanInput>, lessonTitle: string | null, templateName: string | null): string {
  return normalizeSearch([i.title, lessonTitle, templateName, i.data.objectives].filter(Boolean).join(' ')).slice(0, 2000);
}

export function savePlan(ctx: AppContext, actor: Actor, id: string | null, i: z.infer<typeof PlanInput>): PlanDto {
  const place = checkPlacement(ctx, i.subjectId, i.grade, null, i.lessonId);
  checkMinutes(i);
  const now = ctx.now();
  const lessonTitle = place.lessonId ? lessonRef(ctx, place.lessonId).title : null;
  const pid = id ?? uuidv7();
  ctx.db.tx(() => {
    if (id) {
      const cur = requireOwned(ctx, actor, 'lesson_plans', id, 'Giáo án');
      ctx.db.run(
        `UPDATE lesson_plans SET lesson_id = ?, subject_id = ?, grade = ?, title = ?, duration_min = ?, data_json = ?, search_text = ?, updated_at = ? WHERE id = ?`,
        place.lessonId,
        i.subjectId,
        i.grade,
        i.title,
        i.durationMin,
        JSON.stringify(i.data),
        searchText(i, lessonTitle, cur.template_name),
        now,
        id,
      );
    } else {
      ctx.db.run(
        `INSERT INTO lesson_plans(id, owner_id, lesson_id, subject_id, grade, title, duration_min, data_json, source, ai_model, is_template, template_name, search_text, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,0,NULL,?,?,?)`,
        pid,
        actor.userId,
        place.lessonId,
        i.subjectId,
        i.grade,
        i.title,
        i.durationMin,
        JSON.stringify(i.data),
        i.source,
        i.source === 'ai' ? i.aiModel : null,
        searchText(i, lessonTitle, null),
        now,
        now,
      );
    }
    ctx.audit(actor, id ? 'plan.update' : 'plan.create', 'lesson_plan', pid, id ? undefined : { source: i.source });
  });
  return getPlan(ctx, actor, pid);
}

/** Lưu giáo án thành mẫu của giáo viên để tái sử dụng (BR-13): bản sao riêng, sửa mẫu không ảnh hưởng giáo án gốc. */
export function saveAsTemplate(ctx: AppContext, actor: Actor, id: string, name: string): PlanDto {
  const src = requireOwned(ctx, actor, 'lesson_plans', id, 'Giáo án');
  const nid = uuidv7();
  const now = ctx.now();
  ctx.db.tx(() => {
    ctx.db.run(
      `INSERT INTO lesson_plans(id, owner_id, lesson_id, subject_id, grade, title, duration_min, data_json, source, ai_model, is_template, template_name, search_text, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,NULL,1,?,?,?,?)`,
      nid,
      actor.userId,
      src.lesson_id,
      src.subject_id,
      src.grade,
      src.title,
      src.duration_min,
      src.data_json,
      'template',
      name,
      normalizeSearch(`${name} ${src.title}`),
      now,
      now,
    );
    ctx.audit(actor, 'plan.save_template', 'lesson_plan', nid, { from: id });
  });
  return getPlan(ctx, actor, nid);
}

/** Tạo giáo án mới từ một mẫu hoặc giáo án cũ (BR-14): giữ cấu trúc hoạt động, gắn bài mới nếu chọn. */
export function copyPlan(ctx: AppContext, actor: Actor, id: string, lessonId: string | null): PlanDto {
  const src = getPlan(ctx, actor, id);
  let title = src.isTemplate ? src.title : `${src.title} (bản sao)`;
  let subjectId = src.subjectId;
  let grade = src.grade;
  const data = structuredClone(src.data);
  if (lessonId) {
    const l = lessonRef(ctx, lessonId);
    title = l.title;
    subjectId = l.subjectId;
    grade = l.grade;
    data.objectives = l.objectives;
  }
  return savePlan(ctx, actor, null, {
    title,
    lessonId: lessonId ?? src.lessonId,
    subjectId,
    grade,
    durationMin: src.durationMin,
    data,
    source: 'template',
    aiModel: null,
  });
}

export function deletePlan(ctx: AppContext, actor: Actor, id: string): void {
  requireOwned(ctx, actor, 'lesson_plans', id, 'Giáo án');
  ctx.db.tx(() => {
    ctx.db.run('DELETE FROM lesson_plans WHERE id = ?', id);
    ctx.audit(actor, 'plan.delete', 'lesson_plan', id);
  });
}
