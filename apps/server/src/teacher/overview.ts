// SPDX-License-Identifier: GPL-3.0-or-later
// Màn "Từ một bài học" (liên thông giáo án → phiếu → câu hỏi → đề) và trang tổng quan.
import type { DashboardDto, LessonOverviewDto, QType } from '@teacher/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { ownerSql } from '../app/access.ts';
import { lessonRef } from './catalog.ts';
import { getAiMode } from './ai.ts';
import { listExams } from './exams.ts';
import { listFiles } from './library.ts';
import { listPlans } from './plans.ts';
import { listWorksheets } from './worksheets.ts';
import { listDecks } from './slides.ts';

export function lessonOverview(ctx: AppContext, actor: Actor, lessonId: string): LessonOverviewDto {
  const lesson = lessonRef(ctx, lessonId);
  const o = ownerSql(actor);
  const questionCount: Record<QType, number> = {
    mcq: 0,
    tf: 0,
    fill: 0,
    essay: 0,
  };
  const questionByLevel: Record<string, number> = { 1: 0, 2: 0, 3: 0 };
  for (const r of ctx.db.all<Row>(`SELECT type, level, COUNT(*) AS n FROM questions WHERE ${o.where} AND lesson_id = ? GROUP BY type, level`, ...o.params, lessonId)) {
    questionCount[r.type as QType] += r.n;
    questionByLevel[String(r.level)] = (questionByLevel[String(r.level)] ?? 0) + r.n;
  }
  return {
    lesson,
    plans: listPlans(ctx, actor, { lessonId }),
    worksheets: listWorksheets(ctx, actor, { lessonId }),
    slides: listDecks(ctx, actor, { lessonId }),
    questionCount,
    questionByLevel,
    exams: listExams(ctx, actor, { lessonId }),
    library: listFiles(ctx, actor, { q: lesson.title, limit: 10 }),
  };
}

export function dashboard(ctx: AppContext, actor: Actor): DashboardDto {
  const o = ownerSql(actor);
  const count = (table: string, extra = '') => (ctx.db.get<Row>(`SELECT COUNT(*) AS n FROM ${table} WHERE ${o.where} ${extra}`, ...o.params)?.n as number) ?? 0;
  const students = ctx.db.get<Row>(`SELECT COUNT(*) AS n FROM students s JOIN classes c ON c.id = s.class_id WHERE ${ownerSql(actor, 'c').where} AND c.archived = 0`, ...o.params)!.n as number;
  return {
    aiMode: getAiMode(ctx),
    counts: {
      plans: count('lesson_plans', 'AND is_template = 0'),
      questions: count('questions'),
      exams: count('exams'),
      worksheets: count('worksheets'),
      slides: count('slide_decks'),
      library: count('library_files'),
      classes: count('classes', 'AND archived = 0'),
      students,
      lessons: (ctx.db.get<Row>('SELECT COUNT(*) AS n FROM lessons')!.n as number) ?? 0,
    },
    recentPlans: listPlans(ctx, actor, { limit: 5 }),
    recentExams: listExams(ctx, actor, { limit: 5 }),
    recentWorksheets: listWorksheets(ctx, actor, { limit: 5 }),
  };
}
