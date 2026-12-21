// SPDX-License-Identifier: GPL-3.0-or-later
// API nghiệp vụ HOLO Teacher.
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  BookInput,
  ClassInput,
  ExamGenerateInput,
  ExamInput,
  LessonInput,
  LibraryMetaInput,
  LibraryUploadInput,
  parseQuestionRows,
  parseQuestionsText,
  PlanInput,
  PlanTemplateInput,
  QUESTION_SHEET_COLUMNS,
  QuestionInput,
  SlideDeckInput,
  StudentInput,
  SubjectInput,
  UnitInput,
  WorksheetInput,
  type Level,
} from '@teacher/shared';
import type { Actor, AppContext } from '../core/context.ts';
import { badRequest, unauthorized } from '../core/errors.ts';
import * as catalog from '../teacher/catalog.ts';
import * as plans from '../teacher/plans.ts';
import * as questions from '../teacher/questions.ts';
import * as exams from '../teacher/exams.ts';
import * as worksheets from '../teacher/worksheets.ts';
import * as slides from '../teacher/slides.ts';
import * as library from '../teacher/library.ts';
import * as classes from '../teacher/classes.ts';
import * as ai from '../teacher/ai.ts';
import { dashboard, lessonOverview } from '../teacher/overview.ts';
import { docxText, readSheet, sheetTemplate } from '../teacher/files.ts';
import { answerKeyDocx, examDocx, planDocx, specDocx, worksheetDocx } from '../export/docx.ts';
import { deckPptx } from '../export/pptx.ts';
import { fileName } from './routes.ts';

const actorOf = (req: FastifyRequest): Actor => {
  if (!req.actor) throw unauthorized();
  return req.actor;
};
const Id = z.object({ id: z.string().min(1).max(64) });
const optNum = z.coerce.number().int().min(1).max(12).optional();
const bool = z.enum(['0', '1', 'true', 'false']).optional().transform((v) => v === '1' || v === 'true');
const ListQ = z.object({ q: z.string().max(200).optional(), subjectId: z.string().max(64).optional(), grade: optNum, lessonId: z.string().max(64).optional() });

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const sendFile = (reply: FastifyReply, mime: string, name: string, ext: string, buf: Buffer) => reply.type(mime).header('Content-Disposition', fileName(name, ext)).send(buf);

const ImportDefaults = z.object({
  subjectId: z.string().max(64).nullish().transform((v) => v || null),
  grade: z.number().int().min(1).max(12).nullish().transform((v) => v ?? null),
  unitId: z.string().max(64).nullish().transform((v) => v || null),
  lessonId: z.string().max(64).nullish().transform((v) => v || null),
  level: z.number().int().min(1).max(3).default(1),
  points: z.number().min(0).max(100).default(1),
});
const QuestionImportInput = z.object({
  format: z.enum(['text', 'docx', 'xlsx']),
  text: z.string().max(500_000).optional(),
  dataBase64: z.string().max(14_000_000).optional(),
  defaults: ImportDefaults,
  commit: z.boolean().default(false),
});

export async function registerTeacherRoutes(app: FastifyInstance, ctx: AppContext): Promise<void> {
  const P = '/api/v1';

  app.get(`${P}/dashboard`, async (req) => dashboard(ctx, actorOf(req)));

  // ---------- danh mục chương trình
  app.get(`${P}/catalog`, async (req) => {
    actorOf(req);
    return catalog.getCatalog(ctx);
  });
  for (const [seg, kind, schema, save] of [
    ['subjects', 'subject', SubjectInput, catalog.saveSubject],
    ['books', 'book', BookInput, catalog.saveBook],
    ['units', 'unit', UnitInput, catalog.saveUnit],
    ['lessons', 'lesson', LessonInput, catalog.saveLesson],
  ] as const) {
    app.post(`${P}/catalog/${seg}`, async (req) => (save as any)(ctx, actorOf(req), null, schema.parse(req.body)));
    app.put(`${P}/catalog/${seg}/:id`, async (req) => (save as any)(ctx, actorOf(req), Id.parse(req.params).id, schema.parse(req.body)));
    app.delete(`${P}/catalog/${seg}/:id`, async (req) => {
      catalog.deleteCatalogItem(ctx, actorOf(req), kind, Id.parse(req.params).id);
      return { ok: true };
    });
  }
  app.get(`${P}/lessons/:id`, async (req) => {
    actorOf(req);
    return catalog.lessonRef(ctx, Id.parse(req.params).id);
  });
  app.get(`${P}/lessons/:id/overview`, async (req) => lessonOverview(ctx, actorOf(req), Id.parse(req.params).id));

  // ---------- giáo án
  app.get(`${P}/plans`, async (req) => plans.listPlans(ctx, actorOf(req), ListQ.extend({ templates: bool }).parse(req.query)));
  app.get(`${P}/plans/draft`, async (req) => {
    actorOf(req);
    const q = z.object({ lessonId: z.string().max(64).optional(), durationMin: z.coerce.number().int().min(5).max(300).default(35) }).parse(req.query);
    return plans.draftFromLesson(ctx, q.lessonId ?? null, q.durationMin);
  });
  app.post(`${P}/plans`, async (req) => plans.savePlan(ctx, actorOf(req), null, PlanInput.parse(req.body)));
  app.get(`${P}/plans/:id`, async (req) => plans.getPlan(ctx, actorOf(req), Id.parse(req.params).id));
  app.put(`${P}/plans/:id`, async (req) => plans.savePlan(ctx, actorOf(req), Id.parse(req.params).id, PlanInput.parse(req.body)));
  app.delete(`${P}/plans/:id`, async (req) => {
    plans.deletePlan(ctx, actorOf(req), Id.parse(req.params).id);
    return { ok: true };
  });
  app.post(`${P}/plans/:id/template`, async (req) => plans.saveAsTemplate(ctx, actorOf(req), Id.parse(req.params).id, PlanTemplateInput.parse(req.body).name));
  app.post(`${P}/plans/:id/copy`, async (req) =>
    plans.copyPlan(ctx, actorOf(req), Id.parse(req.params).id, z.object({ lessonId: z.string().max(64).nullish() }).parse(req.body ?? {}).lessonId ?? null),
  );
  app.get(`${P}/plans/:id/export`, async (req, reply) => {
    const pl = plans.getPlan(ctx, actorOf(req), Id.parse(req.params).id);
    return sendFile(reply, DOCX, `Giao an - ${pl.title}`, 'docx', await planDocx(pl));
  });

  // ---------- ngân hàng câu hỏi
  const QFilter = ListQ.extend({
    unitId: z.string().max(64).optional(),
    level: z.coerce.number().int().min(1).max(3).optional(),
    type: z.enum(['mcq', 'tf', 'fill', 'essay']).optional(),
    source: z.enum(['manual', 'import', 'ai']).optional(),
    limit: z.coerce.number().int().min(1).max(5000).optional(),
  });
  app.get(`${P}/questions`, async (req) => questions.listQuestions(ctx, actorOf(req), QFilter.parse(req.query)));
  app.post(`${P}/questions`, async (req) => questions.createQuestion(ctx, actorOf(req), QuestionInput.parse(req.body)));
  app.post(`${P}/questions/bulk`, async (req) => questions.createMany(ctx, actorOf(req), z.array(QuestionInput).min(1).max(200).parse(req.body)));
  app.post(`${P}/questions/delete`, async (req) => ({ deleted: questions.deleteQuestions(ctx, actorOf(req), z.object({ ids: z.array(z.string().max(64)).min(1).max(1000) }).parse(req.body).ids) }));
  app.get(`${P}/questions/:id`, async (req) => questions.getQuestion(ctx, actorOf(req), Id.parse(req.params).id));
  app.put(`${P}/questions/:id`, async (req) => questions.updateQuestion(ctx, actorOf(req), Id.parse(req.params).id, QuestionInput.parse(req.body)));
  app.delete(`${P}/questions/:id`, async (req) => {
    questions.deleteQuestions(ctx, actorOf(req), [Id.parse(req.params).id]);
    return { ok: true };
  });
  /** Nhập câu hỏi: commit=false chỉ xem trước; commit=true ghi các câu hợp lệ, bỏ câu trùng (BR-21). */
  app.post(`${P}/questions/import`, { bodyLimit: 15 * 1024 * 1024 }, async (req) => {
    const actor = actorOf(req);
    const i = QuestionImportInput.parse(req.body);
    let parsed;
    if (i.format === 'text') parsed = parseQuestionsText(i.text ?? '');
    else {
      if (!i.dataBase64) throw badRequest('Chưa chọn file');
      const buf = Buffer.from(i.dataBase64, 'base64');
      parsed = i.format === 'docx' ? parseQuestionsText(await docxText(buf)) : parseQuestionRows(await readSheet(buf));
    }
    const preview = questions.resolveImport(ctx, actor, parsed.questions, parsed.errors, { ...i.defaults, level: i.defaults.level as Level });
    if (!i.commit) return { ...preview, created: 0 };
    const r = questions.commitImport(ctx, actor, preview);
    return { ...preview, created: r.created };
  });
  app.get(`${P}/questions-template.xlsx`, async (req, reply) => {
    actorOf(req);
    const buf = await sheetTemplate(
      'Câu hỏi',
      QUESTION_SHEET_COLUMNS,
      [
        ['Toán', 3, 'Chủ đề 1: Bảng nhân, bảng chia', 'Bảng nhân 3', 1, 'TN', '3 × 6 = ?', '15', '18', '21', '24', '', '', 'B', '3 × 6 = 18', 0.5],
        ['Toán', 3, 'Chủ đề 1: Bảng nhân, bảng chia', 'Bảng nhân 3', 2, 'ĐS', 'Mỗi hộp có 3 cái bút, 5 hộp có 15 cái bút.', 'Đúng', 'Sai', '', '', '', '', 'A', '3 × 5 = 15', 0.5],
        ['Toán', 3, 'Chủ đề 1: Bảng nhân, bảng chia', 'Bảng chia 3', 1, 'ĐIỀN', '27 : 3 = ...', '', '', '', '', '', '', '9', '', 0.5],
        ['Toán', 3, 'Chủ đề 1: Bảng nhân, bảng chia', 'Bảng nhân 4', 3, 'TL', 'Mỗi xe đạp có 2 bánh, mỗi xe ô tô có 4 bánh. Hỏi 3 xe ô tô có bao nhiêu bánh xe?', '', '', '', '', '', '', '4 × 3 = 12 (bánh xe)', '', 1],
      ],
      [10, 6, 26, 20, 8, 8, 50, 12, 12, 12, 12, 8, 8, 18, 30, 7],
    );
    return sendFile(reply, XLSX, 'mau-ngan-hang-cau-hoi', 'xlsx', buf);
  });

  // ---------- đề thi
  app.get(`${P}/exams`, async (req) => exams.listExams(ctx, actorOf(req), ListQ.parse(req.query)));
  app.post(`${P}/exams`, async (req) => exams.saveExam(ctx, actorOf(req), null, ExamInput.parse(req.body)));
  app.get(`${P}/exams/:id`, async (req) => exams.getExam(ctx, actorOf(req), Id.parse(req.params).id));
  app.put(`${P}/exams/:id`, async (req) => exams.saveExam(ctx, actorOf(req), Id.parse(req.params).id, ExamInput.parse(req.body)));
  app.delete(`${P}/exams/:id`, async (req) => {
    exams.deleteExam(ctx, actorOf(req), Id.parse(req.params).id);
    return { ok: true };
  });
  app.post(`${P}/exams/:id/generate`, async (req) => exams.generateExam(ctx, actorOf(req), Id.parse(req.params).id, ExamGenerateInput.parse(req.body ?? {}).seed));
  app.post(`${P}/exams/:id/copy`, async (req) => exams.copyExam(ctx, actorOf(req), Id.parse(req.params).id));
  app.get(`${P}/exams/:id/export`, async (req, reply) => {
    const e = exams.getExam(ctx, actorOf(req), Id.parse(req.params).id);
    const q = z.object({ kind: z.enum(['variant', 'answers', 'spec']), code: z.string().max(10).optional() }).parse(req.query);
    if (q.kind === 'spec') return sendFile(reply, DOCX, `${e.title} - ma tran dac ta`, 'docx', await specDocx(e));
    if (e.status !== 'generated') throw badRequest('Đề chưa được sinh');
    if (q.kind === 'answers') return sendFile(reply, DOCX, `${e.title} - dap an`, 'docx', await answerKeyDocx(e));
    const code = exams.requireVariant(e, q.code ?? e.variants[0]!.code).code;
    return sendFile(reply, DOCX, `${e.title} - ma ${code}`, 'docx', await examDocx(e, code));
  });

  // ---------- phiếu bài tập
  app.get(`${P}/worksheets`, async (req) => worksheets.listWorksheets(ctx, actorOf(req), ListQ.parse(req.query)));
  app.get(`${P}/worksheets/draft-from-bank`, async (req) => {
    const q = z.object({ lessonId: z.string().min(1).max(64), level: z.enum(['basic', 'standard', 'advanced']).default('standard') }).parse(req.query);
    return worksheets.draftFromBank(ctx, actorOf(req), q.lessonId, q.level);
  });
  app.post(`${P}/worksheets`, async (req) => worksheets.saveWorksheet(ctx, actorOf(req), null, WorksheetInput.parse(req.body)));
  app.get(`${P}/worksheets/:id`, async (req) => worksheets.getWorksheet(ctx, actorOf(req), Id.parse(req.params).id));
  app.put(`${P}/worksheets/:id`, async (req) => worksheets.saveWorksheet(ctx, actorOf(req), Id.parse(req.params).id, WorksheetInput.parse(req.body)));
  app.delete(`${P}/worksheets/:id`, async (req) => {
    worksheets.deleteWorksheet(ctx, actorOf(req), Id.parse(req.params).id);
    return { ok: true };
  });
  app.get(`${P}/worksheets/:id/export`, async (req, reply) => {
    const w = worksheets.getWorksheet(ctx, actorOf(req), Id.parse(req.params).id);
    const q = z.object({ answers: bool }).parse(req.query);
    return sendFile(reply, DOCX, `${w.title}${q.answers ? ' - dap an' : ''}`, 'docx', await worksheetDocx(w, q.answers));
  });

  // ---------- slide bài giảng
  app.get(`${P}/slides`, async (req) => slides.listDecks(ctx, actorOf(req), ListQ.parse(req.query)));
  app.get(`${P}/slides/draft`, async (req) => {
    const q = z.object({ planId: z.string().max(64).optional(), lessonId: z.string().max(64).optional(), questions: bool }).parse(req.query);
    return slides.draftDeck(ctx, actorOf(req), q);
  });
  app.post(`${P}/slides`, async (req) => slides.saveDeck(ctx, actorOf(req), null, SlideDeckInput.parse(req.body)));
  app.get(`${P}/slides/:id`, async (req) => slides.getDeck(ctx, actorOf(req), Id.parse(req.params).id));
  app.put(`${P}/slides/:id`, async (req) => slides.saveDeck(ctx, actorOf(req), Id.parse(req.params).id, SlideDeckInput.parse(req.body)));
  app.delete(`${P}/slides/:id`, async (req) => {
    slides.deleteDeck(ctx, actorOf(req), Id.parse(req.params).id);
    return { ok: true };
  });
  app.get(`${P}/slides/:id/export`, async (req, reply) => {
    const d = slides.getDeck(ctx, actorOf(req), Id.parse(req.params).id);
    return sendFile(reply, PPTX, d.title, 'pptx', await deckPptx(d));
  });

  // ---------- kho học liệu
  app.get(`${P}/library`, async (req) =>
    library.listFiles(
      ctx,
      actorOf(req),
      z.object({ q: z.string().max(200).optional(), kind: z.string().max(20).optional(), subjectId: z.string().max(64).optional(), grade: optNum, schoolYear: z.string().max(20).optional() }).parse(req.query),
    ),
  );
  app.post(`${P}/library`, { bodyLimit: 30 * 1024 * 1024 }, async (req) => library.uploadFile(ctx, actorOf(req), LibraryUploadInput.parse(req.body)));
  app.put(`${P}/library/:id`, async (req) => library.updateFile(ctx, actorOf(req), Id.parse(req.params).id, LibraryMetaInput.parse(req.body)));
  app.delete(`${P}/library/:id`, async (req) => {
    library.deleteFile(ctx, actorOf(req), Id.parse(req.params).id);
    return { ok: true };
  });
  app.get(`${P}/library/:id/download`, async (req, reply) => {
    const f = library.fileContent(ctx, actorOf(req), Id.parse(req.params).id);
    const dot = f.name.lastIndexOf('.');
    // Luôn tải về (attachment), không hiển thị trong trang: tránh file HTML/SVG tải lên chạy mã trong ứng dụng
    return sendFile(reply, 'application/octet-stream', dot > 0 ? f.name.slice(0, dot) : f.name, dot > 0 ? f.name.slice(dot + 1) : 'bin', f.data);
  });

  // ---------- lớp học
  app.get(`${P}/classes`, async (req) => classes.listClasses(ctx, actorOf(req), z.object({ schoolYear: z.string().max(20).optional(), archived: bool }).parse(req.query)));
  app.post(`${P}/classes`, async (req) => classes.saveClass(ctx, actorOf(req), null, ClassInput.parse(req.body)));
  app.get(`${P}/classes/:id`, async (req) => classes.getClass(ctx, actorOf(req), Id.parse(req.params).id));
  app.put(`${P}/classes/:id`, async (req) => classes.saveClass(ctx, actorOf(req), Id.parse(req.params).id, ClassInput.parse(req.body)));
  app.delete(`${P}/classes/:id`, async (req) => {
    classes.deleteClass(ctx, actorOf(req), Id.parse(req.params).id);
    return { ok: true };
  });
  app.post(`${P}/classes/:id/students`, async (req) => classes.saveStudent(ctx, actorOf(req), Id.parse(req.params).id, null, StudentInput.parse(req.body)));
  app.put(`${P}/classes/:id/students/:sid`, async (req) => {
    const p = Id.extend({ sid: z.string().max(64) }).parse(req.params);
    return classes.saveStudent(ctx, actorOf(req), p.id, p.sid, StudentInput.parse(req.body));
  });
  app.delete(`${P}/classes/:id/students/:sid`, async (req) => {
    const p = Id.extend({ sid: z.string().max(64) }).parse(req.params);
    classes.deleteStudent(ctx, actorOf(req), p.id, p.sid);
    return { ok: true };
  });
  app.post(`${P}/classes/:id/import`, { bodyLimit: 15 * 1024 * 1024 }, async (req) => {
    const b = z.object({ dataBase64: z.string().min(1).max(14_000_000), commit: z.boolean().default(false) }).parse(req.body);
    return classes.importStudents(ctx, actorOf(req), Id.parse(req.params).id, await readSheet(Buffer.from(b.dataBase64, 'base64')), b.commit);
  });
  app.get(`${P}/students-template.xlsx`, async (req, reply) => {
    actorOf(req);
    const buf = await sheetTemplate(
      'Học sinh',
      classes.STUDENT_SHEET_COLUMNS,
      [
        [1, 'Nguyễn Văn An (mẫu)', 'Nam', '12/09/2018', 'Nguyễn Văn Bình', '0900 000 001', ''],
        [2, 'Trần Thị Bích (mẫu)', 'Nữ', '03/02/2018', 'Trần Văn Cường', '0900 000 002', ''],
      ],
      [6, 28, 10, 14, 26, 16, 24],
    );
    return sendFile(reply, XLSX, 'mau-danh-sach-hoc-sinh', 'xlsx', buf);
  });

  // ---------- AI
  app.get(`${P}/ai/mode`, async (req) => {
    actorOf(req);
    return { mode: ai.getAiMode(ctx) };
  });
  app.put(`${P}/ai/mode`, async (req) => ({ mode: ai.setAiMode(ctx, actorOf(req), z.object({ mode: z.enum(['off', 'subscription', 'online', 'offline']) }).parse(req.body).mode) }));
  app.post(`${P}/ai/run`, async (req, reply) => ai.runTeacherAi(ctx, actorOf(req), req, reply));
  app.post(`${P}/ai/preview`, async (req) => ai.previewPrompt(ctx, actorOf(req), req.body));
  app.get(`${P}/ai/usage`, async (req) => {
    const q = z.object({ by: z.enum(['user', 'model', 'task']).default('task'), from: z.coerce.number(), to: z.coerce.number() }).parse(req.query);
    return ai.usageReport(ctx, actorOf(req), q.by, q.from, q.to);
  });
}
