// SPDX-License-Identifier: GPL-3.0-or-later
// Ngân hàng câu hỏi: thêm, sửa, lọc, nhập từ Excel/Word/văn bản, lưu câu AI đề xuất sau khi giáo viên duyệt (BR-20..BR-23).
import { z } from 'zod';
import { cleanQuestion, normalizeSearch, QuestionInput, type Level, type ParsedQuestion, type PoolQuestion, type QType, type QuestionDto } from '@teacher/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { badRequest } from '../core/errors.ts';
import { sha256, uuidv7 } from '../core/ids.ts';
import { ownerSql, requireOwned } from '../app/access.ts';
import { checkPlacement, requireSubject } from './catalog.ts';

type QIn = z.infer<typeof QuestionInput>;

const SELECT = `SELECT q.*, u.full_name AS owner_name FROM questions q JOIN users u ON u.id = q.owner_id`;

export function questionDto(r: Row): QuestionDto {
  return {
    id: r.id,
    subjectId: r.subject_id,
    grade: r.grade,
    unitId: r.unit_id,
    lessonId: r.lesson_id,
    level: r.level as Level,
    type: r.type as QType,
    stem: r.stem,
    options: JSON.parse(r.options_json),
    answer: r.answer,
    explanation: r.explanation,
    points: r.points,
    source: r.source,
    usedCount: r.used_count,
    ownerName: r.owner_name,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/** Dấu vân tay để nhận ra câu trùng khi nhập lại cùng một file (BR-21). */
export function fingerprint(q: { type: QType; stem: string; options: string[] }): string {
  return sha256(`${q.type}|${normalizeSearch(q.stem)}|${q.options.map(normalizeSearch).join('|')}`);
}

export interface QuestionFilter {
  subjectId?: string;
  grade?: number;
  unitId?: string;
  lessonId?: string;
  level?: number;
  type?: string;
  source?: string;
  q?: string;
  limit?: number;
}

export function listQuestions(ctx: AppContext, actor: Actor, f: QuestionFilter): QuestionDto[] {
  const o = ownerSql(actor, 'q');
  const where = [o.where];
  const params: (string | number)[] = [...o.params];
  if (f.subjectId) {
    where.push('q.subject_id = ?');
    params.push(f.subjectId);
  }
  if (f.grade) {
    where.push('q.grade = ?');
    params.push(f.grade);
  }
  if (f.lessonId) {
    where.push('q.lesson_id = ?');
    params.push(f.lessonId);
  } else if (f.unitId) {
    where.push('q.unit_id = ?');
    params.push(f.unitId);
  }
  if (f.level) {
    where.push('q.level = ?');
    params.push(f.level);
  }
  if (f.type) {
    where.push('q.type = ?');
    params.push(f.type);
  }
  if (f.source) {
    where.push('q.source = ?');
    params.push(f.source);
  }
  if (f.q?.trim()) {
    where.push('q.search_text LIKE ?');
    params.push(`%${normalizeSearch(f.q)}%`);
  }
  return ctx.db.all<Row>(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY q.created_at DESC LIMIT ?`, ...params, Math.min(f.limit ?? 1000, 5000)).map(questionDto);
}

/** Câu hỏi của giáo viên dùng để sinh đề (theo môn, lớp). */
export function questionPool(ctx: AppContext, actor: Actor, subjectId: string, grade: number): PoolQuestion[] {
  const o = ownerSql(actor, 'q');
  return ctx.db.all<Row>(`${SELECT} WHERE ${o.where} AND q.subject_id = ? AND q.grade = ? ORDER BY q.created_at`, ...o.params, subjectId, grade).map(questionDto);
}

function insert(ctx: AppContext, actor: Actor, i: QIn, now: number): string {
  const place = checkPlacement(ctx, i.subjectId, i.grade, i.unitId, i.lessonId);
  const q = cleanQuestion(i);
  const id = uuidv7(now);
  ctx.db.run(
    `INSERT INTO questions(id, owner_id, subject_id, grade, unit_id, lesson_id, level, type, stem, options_json, answer, explanation, points, source, fingerprint, search_text, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    id,
    actor.userId,
    q.subjectId,
    q.grade,
    place.unitId,
    place.lessonId,
    q.level,
    q.type,
    q.stem,
    JSON.stringify(q.options),
    q.answer,
    q.explanation,
    q.points,
    q.source,
    fingerprint(q),
    normalizeSearch(`${q.stem} ${q.options.join(' ')}`).slice(0, 3000),
    now,
    now,
  );
  return id;
}

export function getQuestion(ctx: AppContext, actor: Actor, id: string): QuestionDto {
  requireOwned(ctx, actor, 'questions', id, 'Câu hỏi');
  return questionDto(ctx.db.get<Row>(`${SELECT} WHERE q.id = ?`, id)!);
}

export function createQuestion(ctx: AppContext, actor: Actor, i: QIn): QuestionDto {
  const id = ctx.db.tx(() => {
    const nid = insert(ctx, actor, i, ctx.now());
    ctx.audit(actor, 'question.create', 'question', nid, { source: i.source });
    return nid;
  });
  return getQuestion(ctx, actor, id);
}

export function updateQuestion(ctx: AppContext, actor: Actor, id: string, i: QIn): QuestionDto {
  requireOwned(ctx, actor, 'questions', id, 'Câu hỏi');
  const place = checkPlacement(ctx, i.subjectId, i.grade, i.unitId, i.lessonId);
  const q = cleanQuestion(i);
  ctx.db.tx(() => {
    ctx.db.run(
      `UPDATE questions SET subject_id = ?, grade = ?, unit_id = ?, lesson_id = ?, level = ?, type = ?, stem = ?, options_json = ?, answer = ?, explanation = ?, points = ?, fingerprint = ?, search_text = ?, updated_at = ? WHERE id = ?`,
      q.subjectId,
      q.grade,
      place.unitId,
      place.lessonId,
      q.level,
      q.type,
      q.stem,
      JSON.stringify(q.options),
      q.answer,
      q.explanation,
      q.points,
      fingerprint(q),
      normalizeSearch(`${q.stem} ${q.options.join(' ')}`).slice(0, 3000),
      ctx.now(),
      id,
    );
    ctx.audit(actor, 'question.update', 'question', id);
  });
  return getQuestion(ctx, actor, id);
}

/** Xóa câu hỏi: đề đã sinh giữ bản chụp nên không ảnh hưởng (BR-23). */
export function deleteQuestions(ctx: AppContext, actor: Actor, ids: string[]): number {
  let n = 0;
  ctx.db.tx(() => {
    for (const id of ids) {
      requireOwned(ctx, actor, 'questions', id, 'Câu hỏi');
      n += ctx.db.run('DELETE FROM questions WHERE id = ?', id).changes;
    }
    ctx.audit(actor, 'question.delete', 'question', null, { count: n });
  });
  return n;
}

/** Lưu nhiều câu một lần (câu AI đề xuất đã được giáo viên chọn, sửa). Lỗi một câu thì không lưu câu nào. */
export function createMany(ctx: AppContext, actor: Actor, list: QIn[]): { created: number; skipped: number } {
  if (!list.length) throw badRequest('Chưa chọn câu hỏi nào');
  let created = 0;
  let skipped = 0;
  ctx.db.tx(() => {
    const now = ctx.now();
    for (const i of list) {
      if (ctx.db.get('SELECT 1 FROM questions WHERE owner_id = ? AND fingerprint = ?', actor.userId, fingerprint(cleanQuestion(i)))) {
        skipped++;
        continue;
      }
      insert(ctx, actor, i, now);
      created++;
    }
    ctx.audit(actor, 'question.create_many', 'question', null, {
      created,
      skipped,
      source: list[0]!.source,
    });
  });
  return { created, skipped };
}

export interface ImportDefaults {
  subjectId: string | null;
  grade: number | null;
  unitId: string | null;
  lessonId: string | null;
  level: Level;
  points: number;
}

export interface ImportPreview {
  ok: number;
  duplicates: number;
  errors: { ref: string; message: string }[];
  warnings: { ref: string; message: string }[];
  questions: (QIn & { ref: string; duplicate: boolean })[];
}

/** Gắn câu nhập vào danh mục: Excel có cột môn/chương/bài thì tra theo tên; không có thì dùng giá trị mặc định chọn trên màn hình. */
export function resolveImport(ctx: AppContext, actor: Actor, parsed: ParsedQuestion[], parseErrors: { ref: string; message: string }[], d: ImportDefaults): ImportPreview {
  const subjects = ctx.db.all<Row>('SELECT id, name, code FROM subjects');
  const units = ctx.db.all<Row>('SELECT id, subject_id, grade, name FROM units');
  const lessons = ctx.db.all<Row>('SELECT l.id, l.title, l.unit_id, u.subject_id, u.grade FROM lessons l JOIN units u ON u.id = l.unit_id');
  const n = (s: string) => normalizeSearch(s);
  const out: ImportPreview = {
    ok: 0,
    duplicates: 0,
    errors: [...parseErrors],
    warnings: [],
    questions: [],
  };
  const seen = new Set<string>();
  if (d.subjectId) requireSubject(ctx, d.subjectId);
  for (const p of parsed) {
    let subjectId = d.subjectId;
    if (p.subject) {
      const s = subjects.find((x) => n(x.name) === n(p.subject!) || (x.code && n(x.code) === n(p.subject!)));
      if (!s) {
        out.errors.push({
          ref: p.ref,
          message: `Không có môn "${p.subject}" trong danh mục`,
        });
        continue;
      }
      subjectId = s.id;
    }
    const grade = p.grade ?? d.grade;
    if (!subjectId || !grade) {
      out.errors.push({ ref: p.ref, message: 'Chưa chọn môn và lớp' });
      continue;
    }
    let unitId: string | null = null;
    let lessonId: string | null = null;
    if (p.unit || p.lesson) {
      if (p.lesson) {
        const l = lessons.find((x) => x.subject_id === subjectId && x.grade === grade && n(x.title) === n(p.lesson!));
        if (l) {
          lessonId = l.id;
          unitId = l.unit_id;
        } else
          out.warnings.push({
            ref: p.ref,
            message: `Không tìm thấy bài "${p.lesson}", câu hỏi chưa gắn bài`,
          });
      }
      if (!unitId && p.unit) {
        const u = units.find((x) => x.subject_id === subjectId && x.grade === grade && n(x.name) === n(p.unit!));
        if (u) unitId = u.id;
        else
          out.warnings.push({
            ref: p.ref,
            message: `Không tìm thấy chương "${p.unit}"`,
          });
      }
    } else if (subjectId === d.subjectId && grade === d.grade) {
      unitId = d.unitId;
      lessonId = d.lessonId;
    }
    const q: QIn = {
      subjectId,
      grade,
      unitId,
      lessonId,
      level: p.level ?? d.level,
      type: p.type,
      stem: p.stem,
      options: p.options,
      answer: p.answer,
      explanation: p.explanation,
      points: p.points ?? d.points,
      source: 'import',
    };
    const fp = fingerprint(cleanQuestion(q));
    const duplicate = seen.has(fp) || !!ctx.db.get('SELECT 1 FROM questions WHERE owner_id = ? AND fingerprint = ?', actor.userId, fp);
    seen.add(fp);
    if (duplicate) out.duplicates++;
    else out.ok++;
    out.questions.push({ ...q, ref: p.ref, duplicate });
  }
  return out;
}

/** Ghi phần nhập hợp lệ, bỏ câu trùng. */
export function commitImport(ctx: AppContext, actor: Actor, preview: ImportPreview): { created: number; skipped: number } {
  const list = preview.questions.filter((q) => !q.duplicate);
  if (!list.length) return { created: 0, skipped: preview.duplicates };
  let created = 0;
  ctx.db.tx(() => {
    const now = ctx.now();
    for (const q of list) {
      checkPlacement(ctx, q.subjectId, q.grade, q.unitId, q.lessonId);
      insert(ctx, actor, q, now);
      created++;
    }
    ctx.audit(actor, 'question.import', 'question', null, {
      created,
      skipped: preview.duplicates,
      errors: preview.errors.length,
    });
  });
  return { created, skipped: preview.duplicates };
}
