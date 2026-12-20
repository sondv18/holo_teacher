// SPDX-License-Identifier: GPL-3.0-or-later
// Đề thi: ma trận, bản đặc tả, sinh đề gốc từ ngân hàng, nhiều mã đề, đảo câu/đáp án (BR-24..BR-29).
import type { z } from 'zod';
import {
  buildVariants,
  normalizeSearch,
  pickQuestions,
  rng,
  totalPoints,
  variantQuestions,
  type ExamDto,
  type ExamInput,
  type ExamItem,
  type ExamListItemDto,
  type ExamVariant,
  type MatrixRow,
  type SpecRow,
} from '@teacher/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { AppError, conflict, notFound } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { ownerSql, requireOwned } from '../app/access.ts';
import { checkPlacement } from './catalog.ts';
import { questionPool } from './questions.ts';

const SELECT = `SELECT e.*, s.name AS subject_name, u.full_name AS owner_name FROM exams e JOIN subjects s ON s.id = e.subject_id JOIN users u ON u.id = e.owner_id`;

function listDto(r: Row): ExamListItemDto {
  const items = JSON.parse(r.items_json) as ExamItem[];
  const matrix = JSON.parse(r.matrix_json) as MatrixRow[];
  return {
    id: r.id,
    title: r.title,
    subjectId: r.subject_id,
    subjectName: r.subject_name,
    grade: r.grade,
    durationMin: r.duration_min,
    term: r.term,
    status: r.status,
    variantCount: r.variant_count,
    questionCount: items.length || matrix.reduce((a, b) => a + b.count, 0),
    totalPoints: items.length ? totalPoints(items) : totalPoints(matrix.map((m) => ({ points: m.points * m.count }))),
    ownerName: r.owner_name,
    updatedAt: r.updated_at,
  };
}

function spec(ctx: AppContext, matrix: MatrixRow[], items: ExamItem[], variants: ExamVariant[]): SpecRow[] {
  const first = variants[0] ? variantQuestions(items, variants[0]) : [];
  return matrix.map((m, i) => {
    let topic = 'Toàn bộ nội dung';
    let objectives = '';
    if (m.lessonId) {
      const l = ctx.db.get<Row>('SELECT l.title, l.objectives, u.name AS unit FROM lessons l JOIN units u ON u.id = l.unit_id WHERE l.id = ?', m.lessonId);
      topic = l ? `${l.unit} – ${l.title}` : '(bài đã xóa)';
      objectives = l?.objectives ?? '';
    } else if (m.unitId) {
      const u = ctx.db.get<Row>('SELECT name FROM units WHERE id = ?', m.unitId);
      topic = u?.name ?? '(chương đã xóa)';
      objectives = ctx.db
        .all<Row>('SELECT objectives FROM lessons WHERE unit_id = ? ORDER BY ord', m.unitId)
        .map((r) => r.objectives)
        .filter(Boolean)
        .join('\n');
    }
    return {
      rowIndex: i,
      topic,
      objectives,
      level: m.level,
      type: m.type,
      count: m.count,
      points: m.points,
      numbers: first.filter((q) => q.rowIndex === i).map((q) => q.no),
    };
  });
}

function dto(ctx: AppContext, r: Row): ExamDto {
  const items = JSON.parse(r.items_json) as ExamItem[];
  const variants = JSON.parse(r.variants_json) as ExamVariant[];
  const matrix = JSON.parse(r.matrix_json) as MatrixRow[];
  return {
    id: r.id,
    title: r.title,
    subjectId: r.subject_id,
    subjectName: r.subject_name,
    grade: r.grade,
    durationMin: r.duration_min,
    schoolName: r.school_name,
    term: r.term,
    schoolYear: r.school_year,
    matrix,
    variantCount: r.variant_count,
    shuffleQuestions: !!r.shuffle_questions,
    shuffleOptions: !!r.shuffle_options,
    status: r.status,
    seed: r.seed,
    items,
    variants,
    generatedAt: r.generated_at,
    spec: spec(ctx, matrix, items, variants),
    ownerName: r.owner_name,
    updatedAt: r.updated_at,
  };
}

export function listExams(
  ctx: AppContext,
  actor: Actor,
  f: {
    q?: string;
    subjectId?: string;
    grade?: number;
    lessonId?: string;
    limit?: number;
  },
): ExamListItemDto[] {
  const o = ownerSql(actor, 'e');
  const where = [o.where];
  const params: (string | number)[] = [...o.params];
  if (f.subjectId) {
    where.push('e.subject_id = ?');
    params.push(f.subjectId);
  }
  if (f.grade) {
    where.push('e.grade = ?');
    params.push(f.grade);
  }
  if (f.lessonId) {
    where.push('e.matrix_json LIKE ?');
    params.push(`%"lessonId":"${f.lessonId.replace(/[%_"]/g, '')}"%`);
  }
  if (f.q?.trim()) {
    where.push('e.search_text LIKE ?');
    params.push(`%${normalizeSearch(f.q)}%`);
  }
  return ctx.db.all<Row>(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY e.updated_at DESC LIMIT ?`, ...params, Math.min(f.limit ?? 500, 1000)).map(listDto);
}

export function getExam(ctx: AppContext, actor: Actor, id: string): ExamDto {
  requireOwned(ctx, actor, 'exams', id, 'Đề thi');
  return dto(ctx, ctx.db.get<Row>(`${SELECT} WHERE e.id = ?`, id)!);
}

function checkMatrix(ctx: AppContext, i: z.infer<typeof ExamInput>): void {
  for (const m of i.matrix) checkPlacement(ctx, i.subjectId, i.grade, m.unitId, m.lessonId);
}

export function saveExam(ctx: AppContext, actor: Actor, id: string | null, i: z.infer<typeof ExamInput>): ExamDto {
  checkMatrix(ctx, i);
  const now = ctx.now();
  const eid = id ?? uuidv7();
  const matrix = i.matrix.map((m) => ({
    ...m,
    unitId: m.lessonId ? null : m.unitId,
  }));
  const st = normalizeSearch(`${i.title} ${i.term} ${i.schoolYear}`);
  ctx.db.tx(() => {
    if (id) {
      const cur = requireOwned(ctx, actor, 'exams', id, 'Đề thi');
      // BR-26: đổi ma trận, môn/lớp, số mã đề hay cách đảo thì đề đã sinh không còn đúng → về nháp, phải sinh lại
      const structural =
        cur.subject_id !== i.subjectId ||
        cur.grade !== i.grade ||
        cur.matrix_json !== JSON.stringify(matrix) ||
        cur.variant_count !== i.variantCount ||
        !!cur.shuffle_questions !== i.shuffleQuestions ||
        !!cur.shuffle_options !== i.shuffleOptions;
      ctx.db.run(
        `UPDATE exams SET title = ?, subject_id = ?, grade = ?, duration_min = ?, school_name = ?, term = ?, school_year = ?, matrix_json = ?, variant_count = ?, shuffle_questions = ?, shuffle_options = ?, search_text = ?, updated_at = ? WHERE id = ?`,
        i.title,
        i.subjectId,
        i.grade,
        i.durationMin,
        i.schoolName,
        i.term,
        i.schoolYear,
        JSON.stringify(matrix),
        i.variantCount,
        i.shuffleQuestions,
        i.shuffleOptions,
        st,
        now,
        id,
      );
      if (structural && cur.status === 'generated') ctx.db.run(`UPDATE exams SET status = 'draft', items_json = '[]', variants_json = '[]', seed = NULL, generated_at = NULL WHERE id = ?`, id);
    } else {
      ctx.db.run(
        `INSERT INTO exams(id, owner_id, title, subject_id, grade, duration_min, school_name, term, school_year, matrix_json, variant_count, shuffle_questions, shuffle_options, search_text, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        eid,
        actor.userId,
        i.title,
        i.subjectId,
        i.grade,
        i.durationMin,
        i.schoolName,
        i.term,
        i.schoolYear,
        JSON.stringify(matrix),
        i.variantCount,
        i.shuffleQuestions,
        i.shuffleOptions,
        st,
        now,
        now,
      );
    }
    ctx.audit(actor, id ? 'exam.update' : 'exam.create', 'exam', eid);
  });
  return getExam(ctx, actor, eid);
}

/** Sinh đề gốc + các mã đề. Thiếu câu trong ngân hàng thì báo từng dòng ma trận thiếu bao nhiêu câu (BR-25). */
export function generateExam(ctx: AppContext, actor: Actor, id: string, seed?: number): ExamDto {
  const e = getExam(ctx, actor, id);
  if (!e.matrix.length) throw conflict('EMPTY_MATRIX', 'Ma trận đề chưa có dòng nào');
  const s = seed ?? Math.floor(Math.random() * 2 ** 31 - 2) + 1;
  const rand = rng(s);
  // Câu lấy từ ngân hàng của CHỦ đề, không theo người bấm: quản trị sinh lại đề của giáo viên không được trộn câu
  // của giáo viên khác vào (đề của quản trị vẫn dùng ngân hàng chung như màn ma trận hiển thị).
  const own = ctx.db.get<Row>('SELECT u.id, u.role FROM exams e JOIN users u ON u.id = e.owner_id WHERE e.id = ?', id)!;
  const pool = questionPool(ctx, { ...actor, userId: own.id as string, role: own.role as Actor['role'] }, e.subjectId, e.grade);
  const { items, shortages } = pickQuestions(e.matrix, pool, e.subjectId, e.grade, rand);
  if (shortages.length)
    throw new AppError(409, 'NOT_ENOUGH_QUESTIONS', `Ngân hàng chưa đủ câu hỏi: ${shortages.map((x) => `dòng ${x.rowIndex + 1} cần ${x.need} câu, có ${x.have}`).join('; ')}`, { shortages });
  const variants = buildVariants(items, e.variantCount, { shuffleQuestions: e.shuffleQuestions, shuffleOptions: e.shuffleOptions }, rand);
  ctx.db.tx(() => {
    ctx.db.run(
      `UPDATE exams SET status = 'generated', seed = ?, items_json = ?, variants_json = ?, generated_at = ?, updated_at = ? WHERE id = ?`,
      s,
      JSON.stringify(items),
      JSON.stringify(variants),
      ctx.now(),
      ctx.now(),
      id,
    );
    for (const it of items) ctx.db.run('UPDATE questions SET used_count = used_count + 1 WHERE id = ?', it.questionId);
    ctx.audit(actor, 'exam.generate', 'exam', id, {
      seed: s,
      questions: items.length,
      variants: variants.length,
    });
  });
  return getExam(ctx, actor, id);
}

export function copyExam(ctx: AppContext, actor: Actor, id: string): ExamDto {
  const e = getExam(ctx, actor, id);
  return saveExam(ctx, actor, null, {
    title: `${e.title} (bản sao)`,
    subjectId: e.subjectId,
    grade: e.grade,
    durationMin: e.durationMin,
    schoolName: e.schoolName,
    term: e.term,
    schoolYear: e.schoolYear,
    matrix: e.matrix,
    variantCount: e.variantCount,
    shuffleQuestions: e.shuffleQuestions,
    shuffleOptions: e.shuffleOptions,
  });
}

export function deleteExam(ctx: AppContext, actor: Actor, id: string): void {
  requireOwned(ctx, actor, 'exams', id, 'Đề thi');
  ctx.db.tx(() => {
    ctx.db.run('DELETE FROM exams WHERE id = ?', id);
    ctx.audit(actor, 'exam.delete', 'exam', id);
  });
}

export function requireVariant(e: ExamDto, code: string): ExamVariant {
  if (e.status !== 'generated') throw conflict('NOT_GENERATED', 'Đề chưa được sinh');
  const v = e.variants.find((x) => x.code === code);
  if (!v) throw notFound('Mã đề');
  return v;
}
