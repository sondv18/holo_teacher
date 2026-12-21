// SPDX-License-Identifier: GPL-3.0-or-later
// Nghiệp vụ HOLO Teacher: danh mục chương trình, giáo án, ngân hàng câu hỏi, đề thi, phiếu bài tập, kho học liệu, lớp học.
// Mọi quy tắc có mã BR-xx: docs/02-dac-ta.md.
import { z } from 'zod';
import type { SlideDeckListItemDto } from './slides.ts';
import { AVATAR_PHOTO_MAX, isAvatar } from './picker.ts';

const str = (max: number) => z.string().trim().max(max);
const optStr = (max: number) => z.string().trim().max(max).nullish().transform((v) => (v ? v : null));
const optId = z.string().trim().max(64).nullish().transform((v) => (v ? v : null));

// ---------- hằng số
export const GRADES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
export const gradeLabel = (g: number) => `Lớp ${g}`;

/** Mức độ nhận thức (3 mức đánh giá ở tiểu học). */
export type Level = 1 | 2 | 3;
export const LEVELS: { id: Level; label: string; short: string }[] = [
  { id: 1, label: 'Mức 1 – Nhận biết', short: 'M1' },
  { id: 2, label: 'Mức 2 – Kết nối', short: 'M2' },
  { id: 3, label: 'Mức 3 – Vận dụng', short: 'M3' },
];

export type QType = 'mcq' | 'tf' | 'fill' | 'essay';
export const QTYPES: { id: QType; label: string; short: string; objective: boolean }[] = [
  { id: 'mcq', label: 'Trắc nghiệm nhiều lựa chọn', short: 'TN', objective: true },
  { id: 'tf', label: 'Đúng / Sai', short: 'ĐS', objective: true },
  { id: 'fill', label: 'Điền khuyết / trả lời ngắn', short: 'ĐIỀN', objective: false },
  { id: 'essay', label: 'Tự luận', short: 'TL', objective: false },
];
export const isObjective = (t: QType) => t === 'mcq' || t === 'tf';
export const TF_OPTIONS = ['Đúng', 'Sai'];
export const letterOf = (i: number) => String.fromCharCode(65 + i);
export const indexOfLetter = (l: string) => {
  const c = l.trim().toUpperCase().charCodeAt(0) - 65;
  return c >= 0 && c < 26 ? c : -1;
};

export type ActivityKind = 'warmup' | 'explore' | 'practice' | 'apply';
export const ACTIVITY_KINDS: { id: ActivityKind; label: string; share: number }[] = [
  { id: 'warmup', label: 'Khởi động', share: 0.15 },
  { id: 'explore', label: 'Khám phá', share: 0.35 },
  { id: 'practice', label: 'Luyện tập', share: 0.35 },
  { id: 'apply', label: 'Vận dụng', share: 0.15 },
];

export type WsKind = 'fill' | 'match' | 'mcq' | 'essay';
export const WS_KINDS: { id: WsKind; label: string; hint: string }[] = [
  { id: 'fill', label: 'Điền vào chỗ trống', hint: 'Đặt đáp án trong ngoặc vuông, ví dụ: 3 × 4 = [12]' },
  { id: 'match', label: 'Nối cột', hint: 'Mỗi dòng một cặp: cột trái – cột phải (khi in sẽ đảo cột phải)' },
  { id: 'mcq', label: 'Khoanh vào đáp án đúng', hint: 'Câu hỏi, các lựa chọn và đáp án đúng' },
  { id: 'essay', label: 'Tự luận', hint: 'Đề bài và số dòng kẻ để học sinh làm' },
];
export type WsLevel = 'basic' | 'standard' | 'advanced';
export const WS_LEVELS: { id: WsLevel; label: string }[] = [
  { id: 'basic', label: 'Cơ bản' },
  { id: 'standard', label: 'Chuẩn' },
  { id: 'advanced', label: 'Nâng cao' },
];

export type LibraryKind = 'textbook' | 'plan' | 'exam' | 'worksheet' | 'image' | 'video' | 'other';
export const LIBRARY_KINDS: { id: LibraryKind; label: string }[] = [
  { id: 'textbook', label: 'Sách, tài liệu tham khảo' },
  { id: 'plan', label: 'Giáo án' },
  { id: 'exam', label: 'Đề kiểm tra' },
  { id: 'worksheet', label: 'Phiếu bài tập' },
  { id: 'image', label: 'Hình ảnh' },
  { id: 'video', label: 'Video, âm thanh' },
  { id: 'other', label: 'Khác' },
];
/** BR-40: giới hạn một file tải lên kho học liệu. */
export const LIBRARY_MAX_BYTES = 20 * 1024 * 1024;

/** Năm học hiện tại theo ngày (năm học bắt đầu tháng 8). */
export function schoolYearOf(d: Date = new Date()): string {
  const y = d.getFullYear();
  return d.getMonth() >= 7 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
}

// ---------- danh mục chương trình
export const SubjectInput = z.object({ name: str(100).min(1, 'Nhập tên môn'), code: str(20).default(''), sort: z.number().int().min(0).max(999).default(0) });
export const BookInput = z.object({ name: str(150).min(1, 'Nhập tên bộ sách'), note: optStr(500) });
export const UnitInput = z.object({
  subjectId: z.string().min(1),
  bookId: optId,
  grade: z.number().int().min(1).max(12),
  ord: z.number().int().min(0).max(999).default(0),
  name: str(200).min(1, 'Nhập tên chương / chủ đề'),
});
export const LessonInput = z.object({
  unitId: z.string().min(1),
  ord: z.number().int().min(0).max(999).default(0),
  title: str(200).min(1, 'Nhập tên bài học'),
  periods: z.number().int().min(1).max(20).default(1),
  /** Yêu cầu cần đạt, mỗi dòng một yêu cầu */
  objectives: str(4000).default(''),
  /** Nội dung trọng tâm / tài liệu nguồn giáo viên tự nhập (dùng cho AI) */
  content: str(20000).default(''),
});

export interface SubjectDto {
  id: string;
  name: string;
  code: string;
  sort: number;
}
export interface BookDto {
  id: string;
  name: string;
  note: string | null;
}
export interface UnitDto {
  id: string;
  subjectId: string;
  bookId: string | null;
  grade: number;
  ord: number;
  name: string;
}
export interface LessonDto {
  id: string;
  unitId: string;
  ord: number;
  title: string;
  periods: number;
  objectives: string;
  content: string;
}
export interface CatalogDto {
  subjects: SubjectDto[];
  books: BookDto[];
  units: UnitDto[];
  lessons: LessonDto[];
}

/** Bài học kèm đường dẫn đầy đủ (môn, lớp, bộ sách, chương). */
export interface LessonRefDto extends LessonDto {
  unitName: string;
  subjectId: string;
  subjectName: string;
  grade: number;
  bookId: string | null;
  bookName: string | null;
}

// ---------- giáo án
export interface PlanActivity {
  kind: ActivityKind;
  title: string;
  minutes: number;
  /** Mục tiêu của hoạt động */
  goal: string;
  /** Hoạt động của giáo viên */
  teacher: string;
  /** Hoạt động của học sinh */
  students: string;
}
export interface PlanData {
  /** I. Yêu cầu cần đạt: kiến thức, kĩ năng */
  objectives: string;
  /** Năng lực */
  competencies: string;
  /** Phẩm chất */
  qualities: string;
  /** II. Đồ dùng dạy học */
  teacherMaterials: string;
  studentMaterials: string;
  /** III. Các hoạt động dạy học chủ yếu */
  activities: PlanActivity[];
  /** IV. Điều chỉnh sau bài dạy */
  adjustment: string;
}

const PlanActivitySchema = z.object({
  kind: z.enum(['warmup', 'explore', 'practice', 'apply']),
  title: str(300).default(''),
  minutes: z.number().int().min(0).max(300).default(0),
  goal: str(4000).default(''),
  teacher: str(20000).default(''),
  students: str(20000).default(''),
});
export const PlanDataSchema = z.object({
  objectives: str(8000).default(''),
  competencies: str(4000).default(''),
  qualities: str(4000).default(''),
  teacherMaterials: str(4000).default(''),
  studentMaterials: str(4000).default(''),
  activities: z.array(PlanActivitySchema).max(30).default([]),
  adjustment: str(4000).default(''),
});

export const PlanInput = z.object({
  title: str(200).min(1, 'Nhập tên bài dạy'),
  lessonId: optId,
  subjectId: z.string().min(1, 'Chọn môn'),
  grade: z.number().int().min(1).max(12),
  durationMin: z.number().int().min(5).max(300).default(35),
  data: PlanDataSchema,
  /** Nguồn: soạn tay / từ mẫu / AI (giáo viên đã duyệt khi lưu) */
  source: z.enum(['manual', 'template', 'ai']).default('manual'),
  aiModel: optStr(200),
});
export const PlanTemplateInput = z.object({ name: str(150).min(1, 'Nhập tên mẫu') });

export interface PlanListItemDto {
  id: string;
  title: string;
  lessonId: string | null;
  lessonTitle: string | null;
  subjectId: string;
  subjectName: string;
  grade: number;
  durationMin: number;
  source: 'manual' | 'template' | 'ai';
  isTemplate: boolean;
  templateName: string | null;
  ownerName: string;
  updatedAt: number;
}
export interface PlanDto extends PlanListItemDto {
  data: PlanData;
  aiModel: string | null;
}

/** Chia thời lượng tiết cho 4 hoạt động theo tỉ lệ, tổng đúng bằng thời lượng (BR-11). */
export function splitMinutes(total: number): number[] {
  const raw = ACTIVITY_KINDS.map((k) => Math.floor(total * k.share));
  let rest = total - raw.reduce((a, b) => a + b, 0);
  for (const i of [1, 2, 0, 3]) {
    if (rest <= 0) break;
    raw[i]!++;
    rest--;
  }
  return raw;
}

/** Giáo án trống theo mẫu 4 hoạt động; điền sẵn yêu cầu cần đạt từ bài học nếu có (chế độ không AI, BR-10). */
export function blankPlan(durationMin = 35, objectives = ''): PlanData {
  const mins = splitMinutes(durationMin);
  return {
    objectives,
    competencies: '',
    qualities: '',
    teacherMaterials: '',
    studentMaterials: '',
    activities: ACTIVITY_KINDS.map((k, i) => ({ kind: k.id, title: k.label, minutes: mins[i]!, goal: '', teacher: '', students: '' })),
    adjustment: '',
  };
}

const s = (v: unknown, n = 4000) => (typeof v === 'string' ? v.trim().slice(0, n) : Array.isArray(v) ? v.filter((x) => typeof x === 'string').join('\n').trim().slice(0, n) : '');

/** Chuẩn hóa giáo án AI trả về: thiếu hoạt động thì bổ sung, sai thời lượng thì chia lại (BR-12). */
export function normalizePlan(json: unknown, durationMin: number): PlanData {
  const o = (json && typeof json === 'object' ? json : {}) as Record<string, any>;
  const base = blankPlan(durationMin);
  const acts: any[] = Array.isArray(o.activities) ? o.activities : [];
  const kindOf = (x: any, i: number): ActivityKind => {
    const k = String(x?.kind ?? '').toLowerCase();
    const hit = ACTIVITY_KINDS.find((a) => a.id === k || a.label.toLowerCase() === k || k.includes(a.label.toLowerCase()));
    return hit?.id ?? ACTIVITY_KINDS[Math.min(i, 3)]!.id;
  };
  const activities = base.activities.map((b) => {
    const found = acts.find((x, i) => kindOf(x, i) === b.kind);
    if (!found) return b;
    return {
      kind: b.kind,
      title: s(found.title, 300) || b.title,
      minutes: Math.max(0, Math.round(Number(found.minutes) || 0)),
      goal: s(found.goal),
      teacher: s(found.teacher, 20000),
      students: s(found.students, 20000),
    };
  });
  const sum = activities.reduce((a, b) => a + b.minutes, 0);
  if (sum !== durationMin) {
    const mins = splitMinutes(durationMin);
    activities.forEach((a, i) => (a.minutes = mins[i]!));
  }
  return {
    objectives: s(o.objectives, 8000),
    competencies: s(o.competencies),
    qualities: s(o.qualities),
    teacherMaterials: s(o.teacherMaterials),
    studentMaterials: s(o.studentMaterials),
    activities,
    adjustment: '',
  };
}

// ---------- ngân hàng câu hỏi
export interface QuestionData {
  type: QType;
  stem: string;
  /** mcq: 2–6 lựa chọn; tf: luôn ['Đúng','Sai']; fill/essay: rỗng */
  options: string[];
  /** mcq/tf: chữ cái đáp án đúng (A, B…); fill: đáp án; essay: hướng dẫn chấm / gợi ý đáp án */
  answer: string;
  explanation: string;
}

export const QuestionInput = z
  .object({
    subjectId: z.string().min(1, 'Chọn môn'),
    grade: z.number().int().min(1).max(12),
    unitId: optId,
    lessonId: optId,
    level: z.number().int().min(1).max(3),
    type: z.enum(['mcq', 'tf', 'fill', 'essay']),
    stem: str(6000).min(1, 'Nhập nội dung câu hỏi'),
    options: z.array(str(1000)).max(6).default([]),
    answer: str(4000).default(''),
    explanation: str(6000).default(''),
    points: z.number().min(0).max(100).default(1),
    source: z.enum(['manual', 'import', 'ai']).default('manual'),
  })
  .superRefine((q, c) => {
    const err = validateQuestion(q);
    if (err) c.addIssue({ code: 'custom', message: err, path: ['answer'] });
  });

/** Kiểm tra một câu hỏi đủ dữ liệu (BR-20). Trả về lỗi tiếng Việt hoặc null. */
export function validateQuestion(q: { type: QType; stem: string; options: string[]; answer: string }): string | null {
  if (!q.stem.trim()) return 'Thiếu nội dung câu hỏi';
  if (q.type === 'mcq') {
    const opts = q.options.filter((o) => o.trim());
    if (opts.length < 2 || opts.length !== q.options.length) return 'Câu trắc nghiệm cần 2–6 lựa chọn, không để trống lựa chọn';
    const i = indexOfLetter(q.answer);
    if (q.answer.trim().length !== 1 || i < 0 || i >= opts.length) return 'Đáp án đúng phải là một chữ cái trong các lựa chọn';
  }
  if (q.type === 'tf') {
    const i = indexOfLetter(q.answer);
    if (q.answer.trim().length !== 1 || (i !== 0 && i !== 1)) return 'Câu Đúng/Sai cần đáp án A (Đúng) hoặc B (Sai)';
  }
  if (q.type === 'fill' && !q.answer.trim()) return 'Câu điền khuyết cần đáp án';
  return null;
}

/** Chuẩn hóa dữ liệu câu hỏi trước khi lưu (tf luôn 2 lựa chọn, fill/essay không có lựa chọn). */
export function cleanQuestion<T extends { type: QType; options: string[]; answer: string }>(q: T): T {
  if (q.type === 'tf') return { ...q, options: [...TF_OPTIONS], answer: q.answer.trim().toUpperCase() };
  if (q.type === 'mcq') return { ...q, answer: q.answer.trim().toUpperCase() };
  return { ...q, options: [] };
}

export interface QuestionDto extends QuestionData {
  id: string;
  subjectId: string;
  grade: number;
  unitId: string | null;
  lessonId: string | null;
  level: Level;
  points: number;
  source: 'manual' | 'import' | 'ai';
  usedCount: number;
  ownerName: string;
  createdAt: number;
  updatedAt: number;
}

/** Chuẩn hóa danh sách câu hỏi AI trả về, bỏ câu thiếu dữ liệu (BR-22). */
export function normalizeAiQuestions(json: unknown, fallbackLevel: Level = 1): (QuestionData & { level: Level })[] {
  const o = json as any;
  const raw: any[] = Array.isArray(o?.questions) ? o.questions : Array.isArray(o) ? o : [];
  const out: (QuestionData & { level: Level })[] = [];
  for (const x of raw) {
    const t = String(x?.type ?? '').toLowerCase();
    const type: QType = (['mcq', 'tf', 'fill', 'essay'] as QType[]).includes(t as QType) ? (t as QType) : Array.isArray(x?.options) && x.options.length ? 'mcq' : 'essay';
    let answer = s(x?.answer, 4000);
    const options = Array.isArray(x?.options) ? x.options.map((v: unknown) => s(v, 1000).replace(/^[A-F][.)]\s*/, '')).filter(Boolean).slice(0, 6) : [];
    if (type === 'mcq' || type === 'tf') {
      const m = /^[A-Fa-f]\b/.exec(answer);
      if (m) answer = m[0].toUpperCase();
      else if (type === 'tf') answer = /^(đúng|true|d)/i.test(answer) ? 'A' : 'B';
      else {
        const i = options.findIndex((op: string) => op.toLowerCase() === answer.toLowerCase());
        answer = i >= 0 ? letterOf(i) : '';
      }
    }
    const lv = Number(x?.level);
    const q = cleanQuestion({ type, stem: s(x?.stem ?? x?.question, 6000), options, answer, explanation: s(x?.explanation, 6000), level: (lv >= 1 && lv <= 3 ? lv : fallbackLevel) as Level });
    if (!validateQuestion(q)) out.push(q);
  }
  return out;
}

// ---------- đề thi
export interface MatrixRow {
  /** Chọn theo bài học (ưu tiên) hoặc cả chương; cả hai trống = toàn môn-lớp */
  lessonId: string | null;
  unitId: string | null;
  level: Level;
  type: QType;
  count: number;
  /** Điểm mỗi câu */
  points: number;
}
export const MatrixRowSchema = z.object({
  lessonId: optId,
  unitId: optId,
  level: z.number().int().min(1).max(3).transform((v) => v as Level),
  type: z.enum(['mcq', 'tf', 'fill', 'essay']),
  count: z.number().int().min(1).max(100),
  points: z.number().min(0).max(100),
});
export const ExamInput = z.object({
  title: str(200).min(1, 'Nhập tên đề'),
  subjectId: z.string().min(1, 'Chọn môn'),
  grade: z.number().int().min(1).max(12),
  durationMin: z.number().int().min(5).max(300).default(40),
  schoolName: str(200).default(''),
  term: str(100).default(''),
  schoolYear: str(20).default(''),
  matrix: z.array(MatrixRowSchema).max(60).default([]),
  variantCount: z.number().int().min(1).max(24).default(2),
  shuffleQuestions: z.boolean().default(true),
  shuffleOptions: z.boolean().default(true),
});
export const ExamGenerateInput = z.object({ seed: z.number().int().min(1).max(2 ** 31 - 1).optional() });

export interface ExamListItemDto {
  id: string;
  title: string;
  subjectId: string;
  subjectName: string;
  grade: number;
  durationMin: number;
  term: string;
  status: 'draft' | 'generated';
  variantCount: number;
  questionCount: number;
  totalPoints: number;
  ownerName: string;
  updatedAt: number;
}

// ---------- phiếu bài tập
export interface WsItem {
  /** fill: câu có [đáp án]; match: cột trái; mcq: câu hỏi; essay: đề bài */
  text: string;
  /** match: cột phải */
  right: string;
  /** mcq */
  options: string[];
  /** mcq: chữ cái; essay: gợi ý đáp án */
  answer: string;
  /** essay: số dòng kẻ */
  lines: number;
}
export interface WsSection {
  kind: WsKind;
  title: string;
  items: WsItem[];
}
export interface WorksheetData {
  sections: WsSection[];
}
const WsItemSchema = z.object({
  text: str(4000).default(''),
  right: str(1000).default(''),
  options: z.array(str(1000)).max(6).default([]),
  answer: str(4000).default(''),
  lines: z.number().int().min(0).max(30).default(3),
});
export const WorksheetDataSchema = z.object({
  sections: z.array(z.object({ kind: z.enum(['fill', 'match', 'mcq', 'essay']), title: str(300).default(''), items: z.array(WsItemSchema).max(60).default([]) })).max(20).default([]),
});
export const WorksheetInput = z.object({
  title: str(200).min(1, 'Nhập tên phiếu'),
  lessonId: optId,
  subjectId: z.string().min(1, 'Chọn môn'),
  grade: z.number().int().min(1).max(12),
  level: z.enum(['basic', 'standard', 'advanced']).default('standard'),
  instructions: str(2000).default(''),
  data: WorksheetDataSchema,
  source: z.enum(['manual', 'bank', 'ai']).default('manual'),
});
export interface WorksheetListItemDto {
  id: string;
  title: string;
  lessonId: string | null;
  lessonTitle: string | null;
  subjectId: string;
  subjectName: string;
  grade: number;
  level: WsLevel;
  source: 'manual' | 'bank' | 'ai';
  itemCount: number;
  ownerName: string;
  updatedAt: number;
}
export interface WorksheetDto extends WorksheetListItemDto {
  instructions: string;
  data: WorksheetData;
}

export const emptyWsItem = (): WsItem => ({ text: '', right: '', options: [], answer: '', lines: 3 });

/** Tách câu điền khuyết: "3 × 4 = [12]" → phần chữ và đáp án (BR-31). */
export function splitBlanks(text: string): { parts: string[]; answers: string[] } {
  const parts: string[] = [];
  const answers: string[] = [];
  let last = 0;
  for (const m of text.matchAll(/\[([^\]]*)\]/g)) {
    parts.push(text.slice(last, m.index));
    answers.push(m[1]!.trim());
    last = m.index! + m[0].length;
  }
  parts.push(text.slice(last));
  return { parts, answers };
}

/** Chuẩn hóa phiếu AI trả về. */
export function normalizeWorksheet(json: unknown): WorksheetData {
  const o = json as any;
  const raw: any[] = Array.isArray(o?.sections) ? o.sections : [];
  const sections: WsSection[] = [];
  for (const sec of raw.slice(0, 20)) {
    const kind = (['fill', 'match', 'mcq', 'essay'] as WsKind[]).find((k) => k === String(sec?.kind ?? '').toLowerCase());
    if (!kind) continue;
    const items: WsItem[] = [];
    for (const it of Array.isArray(sec?.items) ? sec.items.slice(0, 60) : []) {
      const item = { ...emptyWsItem(), text: s(it?.text ?? it?.left ?? it?.stem ?? it?.prompt, 4000), right: s(it?.right, 1000) };
      if (kind === 'mcq') {
        item.options = Array.isArray(it?.options) ? it.options.map((v: unknown) => s(v, 1000).replace(/^[A-F][.)]\s*/, '')).filter(Boolean).slice(0, 6) : [];
        const a = s(it?.answer, 10).toUpperCase();
        item.answer = /^[A-F]/.test(a) ? a[0]! : '';
        if (item.options.length < 2) continue;
      } else if (kind === 'essay') {
        item.answer = s(it?.answer, 4000);
        item.lines = Math.max(1, Math.min(30, Math.round(Number(it?.lines) || 4)));
      } else if (kind === 'fill') {
        if (!/\[[^\]]*\]/.test(item.text)) continue;
      } else if (kind === 'match' && !item.right) continue;
      if (item.text) items.push(item);
    }
    if (items.length) sections.push({ kind, title: s(sec?.title, 300) || WS_KINDS.find((k) => k.id === kind)!.label, items });
  }
  return { sections };
}

// ---------- kho học liệu
export const LibraryMetaInput = z.object({
  name: str(255).min(1),
  kind: z.enum(['textbook', 'plan', 'exam', 'worksheet', 'image', 'video', 'other']).default('other'),
  subjectId: optId,
  grade: z.number().int().min(1).max(12).nullish().transform((v) => v ?? null),
  schoolYear: str(20).default(''),
  tags: str(500).default(''),
  note: str(2000).default(''),
});
export const LibraryUploadInput = LibraryMetaInput.extend({ mime: str(200).default('application/octet-stream'), dataBase64: z.string().min(1) });
export interface LibraryFileDto {
  id: string;
  name: string;
  mime: string;
  size: number;
  kind: LibraryKind;
  subjectId: string | null;
  grade: number | null;
  schoolYear: string;
  tags: string;
  note: string;
  hasText: boolean;
  ownerName: string;
  createdAt: number;
}

// ---------- lớp học (khung tối thiểu cho V2)
export const ClassInput = z.object({
  name: str(50).min(1, 'Nhập tên lớp'),
  grade: z.number().int().min(1).max(12),
  schoolYear: str(20).min(4, 'Nhập năm học'),
  note: str(1000).default(''),
  archived: z.boolean().default(false),
});
export const StudentInput = z.object({
  fullName: str(120).min(1, 'Nhập họ tên học sinh'),
  gender: z.enum(['', 'M', 'F']).default(''),
  birthDate: z
    .string()
    .trim()
    .regex(/^(\d{4}-\d{2}-\d{2})?$/, 'Ngày sinh dạng yyyy-mm-dd')
    .default(''),
  parentName: str(120).default(''),
  parentPhone: str(30).default(''),
  note: str(1000).default(''),
  /** BR-58: bỏ trống khi sửa = giữ ảnh cũ; '' = tự động; con vật; hoặc ảnh đã thu nhỏ. */
  avatar: z.string().max(AVATAR_PHOTO_MAX).refine(isAvatar, 'Ảnh đại diện không hợp lệ').optional(),
});
export interface ClassDto {
  id: string;
  name: string;
  grade: number;
  schoolYear: string;
  note: string;
  archived: boolean;
  studentCount: number;
  ownerName: string;
}
export interface StudentDto {
  id: string;
  classId: string;
  ord: number;
  code: string;
  fullName: string;
  gender: '' | 'M' | 'F';
  birthDate: string;
  parentName: string;
  parentPhone: string;
  note: string;
  avatar: string;
}

// ---------- từ một bài học (liên thông)
export interface LessonOverviewDto {
  lesson: LessonRefDto;
  plans: PlanListItemDto[];
  worksheets: WorksheetListItemDto[];
  slides: SlideDeckListItemDto[];
  questionCount: Record<QType, number>;
  questionByLevel: Record<string, number>;
  exams: ExamListItemDto[];
  library: LibraryFileDto[];
}

export interface DashboardDto {
  aiMode: 'off' | 'subscription' | 'online' | 'offline';
  counts: { plans: number; questions: number; exams: number; worksheets: number; slides: number; library: number; classes: number; students: number; lessons: number };
  recentPlans: PlanListItemDto[];
  recentExams: ExamListItemDto[];
  recentWorksheets: WorksheetListItemDto[];
}

// ---------- AI hỗ trợ giáo viên
export const TeacherAiInput = z.object({
  task: z.enum(['lesson_plan', 'questions', 'worksheet', 'slides']),
  /** slides: dựng theo giáo án đã soạn (giáo án của chính giáo viên) */
  planId: optId,
  lessonId: optId,
  subjectId: optId,
  grade: z.number().int().min(1).max(12).nullish().transform((v) => v ?? null),
  /** Tên bài khi không chọn bài trong danh mục */
  title: str(200).default(''),
  durationMin: z.number().int().min(5).max(300).default(35),
  /** questions: số câu; worksheet: số câu mỗi phần; slides: số slide */
  count: z.number().int().min(1).max(30).default(10),
  /** questions: mức độ (trống = trộn 3 mức) */
  level: z.number().int().min(1).max(3).nullish().transform((v) => (v ?? null) as Level | null),
  types: z.array(z.enum(['mcq', 'tf', 'fill', 'essay'])).max(4).default(['mcq']),
  wsLevel: z.enum(['basic', 'standard', 'advanced']).default('standard'),
  wsKinds: z.array(z.enum(['fill', 'match', 'mcq', 'essay'])).max(4).default(['fill', 'mcq']),
  /** Tài liệu nguồn giáo viên dán thêm hoặc lấy từ kho học liệu (không đưa thông tin học sinh) */
  sourceText: str(20000).default(''),
  libraryFileId: optId,
  instruction: str(2000).default(''),
  providerId: optId,
  model: optStr(200),
});
export type TeacherAiParams = z.input<typeof TeacherAiInput>;
