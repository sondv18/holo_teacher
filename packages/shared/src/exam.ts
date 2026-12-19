// SPDX-License-Identifier: GPL-3.0-or-later
// Sinh đề theo ma trận, nhiều mã đề, đảo câu và đảo đáp án (BR-24..BR-29). Hàm thuần, chạy được cả ở máy chủ và trình duyệt.
import { isObjective, letterOf, indexOfLetter, type Level, type MatrixRow, type QType, type QuestionData } from './teacher.ts';

/** Câu hỏi trong ngân hàng dùng để chọn đề. */
export interface PoolQuestion extends QuestionData {
  id: string;
  subjectId: string;
  grade: number;
  unitId: string | null;
  lessonId: string | null;
  level: Level;
}

/** Một câu trong đề gốc (bản chụp nội dung lúc sinh đề, không đổi khi ngân hàng sửa sau đó). */
export interface ExamItem extends QuestionData {
  questionId: string;
  rowIndex: number;
  level: Level;
  points: number;
}

/** Một mã đề: thứ tự câu (chỉ số trong đề gốc) và thứ tự lựa chọn của từng câu trong đề gốc. */
export interface ExamVariant {
  code: string;
  order: number[];
  optionOrders: number[][];
}

export interface Shortage {
  rowIndex: number;
  need: number;
  have: number;
}

/** Bộ sinh số ngẫu nhiên có hạt giống (mulberry32): cùng hạt giống ra cùng đề, để sinh lại được. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(arr: T[], rand: () => number): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** Câu hỏi khớp một dòng ma trận: đúng môn, lớp, mức độ, dạng câu; đúng bài (nếu chọn bài) hoặc đúng chương (BR-24). */
export function matchesRow(q: PoolQuestion, row: MatrixRow, subjectId: string, grade: number): boolean {
  if (q.subjectId !== subjectId || q.grade !== grade || q.level !== row.level || q.type !== row.type) return false;
  if (row.lessonId) return q.lessonId === row.lessonId;
  if (row.unitId) return q.unitId === row.unitId;
  return true;
}

/** Phần I: câu khách quan (trắc nghiệm, đúng/sai); Phần II: điền, tự luận. */
export const partOf = (t: QType) => (isObjective(t) ? 1 : 2);

/**
 * Chọn câu cho đề gốc theo ma trận. Mỗi câu chỉ dùng một lần trong đề; dòng ma trận cụ thể (theo bài) chọn trước dòng rộng (theo chương, cả môn)
 * để không bị dòng rộng lấy mất câu. Thiếu câu thì trả về danh sách thiếu, không sinh đề dở dang (BR-25).
 */
export function pickQuestions(
  matrix: MatrixRow[],
  pool: PoolQuestion[],
  subjectId: string,
  grade: number,
  rand: () => number,
): { items: ExamItem[]; shortages: Shortage[] } {
  const used = new Set<string>();
  const chosen: ExamItem[][] = matrix.map(() => []);
  const shortages: Shortage[] = [];
  const specificity = (r: MatrixRow) => (r.lessonId ? 0 : r.unitId ? 1 : 2);
  const order = matrix.map((r, i) => i).sort((a, b) => specificity(matrix[a]!) - specificity(matrix[b]!) || a - b);
  for (const i of order) {
    const row = matrix[i]!;
    const cands = pool.filter((q) => !used.has(q.id) && matchesRow(q, row, subjectId, grade));
    if (cands.length < row.count) {
      shortages.push({ rowIndex: i, need: row.count, have: cands.length });
      continue;
    }
    for (const q of shuffle(cands, rand).slice(0, row.count)) {
      used.add(q.id);
      chosen[i]!.push({
        questionId: q.id,
        rowIndex: i,
        level: q.level,
        points: row.points,
        type: q.type,
        stem: q.stem,
        options: q.options.slice(),
        answer: q.answer,
        explanation: q.explanation,
      });
    }
  }
  shortages.sort((a, b) => a.rowIndex - b.rowIndex);
  // Đề gốc: phần I trước phần II; trong mỗi phần theo thứ tự dòng ma trận
  const items = chosen.flat().sort((a, b) => partOf(a.type) - partOf(b.type) || a.rowIndex - b.rowIndex);
  return { items: shortages.length ? [] : items, shortages };
}

/** Mã đề 101, 102… (BR-26). */
export const variantCode = (i: number) => String(101 + i);

/**
 * Sinh các mã đề từ đề gốc (BR-27). Đảo câu chỉ trong cùng một phần (phần I trắc nghiệm luôn đứng trước phần II).
 * Đảo lựa chọn chỉ với câu trắc nghiệm nhiều lựa chọn; câu Đúng/Sai giữ nguyên thứ tự Đúng – Sai.
 */
export function buildVariants(items: ExamItem[], count: number, opts: { shuffleQuestions: boolean; shuffleOptions: boolean }, rand: () => number): ExamVariant[] {
  const out: ExamVariant[] = [];
  const idx = items.map((_, i) => i);
  const p1 = idx.filter((i) => partOf(items[i]!.type) === 1);
  const p2 = idx.filter((i) => partOf(items[i]!.type) === 2);
  for (let v = 0; v < count; v++) {
    const order = opts.shuffleQuestions ? [...shuffle(p1, rand), ...shuffle(p2, rand)] : [...p1, ...p2];
    const optionOrders = items.map((it) => {
      const ids = it.options.map((_, j) => j);
      return opts.shuffleOptions && it.type === 'mcq' ? shuffle(ids, rand) : ids;
    });
    out.push({ code: variantCode(v), order, optionOrders });
  }
  return out;
}

/** Câu hỏi đã sắp theo một mã đề: số câu, lựa chọn đã đảo, đáp án theo chữ cái mới (BR-28). */
export interface VariantQuestion extends ExamItem {
  no: number;
  part: 1 | 2;
  /** Chỉ số câu trong đề gốc */
  baseIndex: number;
}

export function variantQuestions(items: ExamItem[], v: ExamVariant): VariantQuestion[] {
  return v.order.map((bi, k) => {
    const it = items[bi]!;
    const perm = v.optionOrders[bi] ?? it.options.map((_, j) => j);
    const options = perm.map((j) => it.options[j]!);
    let answer = it.answer;
    if (isObjective(it.type)) {
      const orig = indexOfLetter(it.answer);
      answer = letterOf(perm.indexOf(orig));
    }
    return { ...it, options, answer, no: k + 1, part: partOf(it.type) as 1 | 2, baseIndex: bi };
  });
}

export const totalPoints = (items: { points: number }[]) => Math.round(items.reduce((a, b) => a + b.points, 0) * 100) / 100;

/** Tổng hợp ma trận: số câu và điểm theo mức độ, để giáo viên kiểm tra tỉ lệ (BR-29). */
export function matrixSummary(matrix: MatrixRow[]): { questions: number; points: number; byLevel: Record<Level, { questions: number; points: number }> } {
  const byLevel = { 1: { questions: 0, points: 0 }, 2: { questions: 0, points: 0 }, 3: { questions: 0, points: 0 } } as Record<Level, { questions: number; points: number }>;
  let questions = 0;
  let points = 0;
  for (const r of matrix) {
    questions += r.count;
    points += r.count * r.points;
    byLevel[r.level].questions += r.count;
    byLevel[r.level].points += r.count * r.points;
  }
  const round = (n: number) => Math.round(n * 100) / 100;
  for (const l of [1, 2, 3] as Level[]) byLevel[l].points = round(byLevel[l].points);
  return { questions, points: round(points), byLevel };
}

/** Một dòng bản đặc tả: nội dung, yêu cầu cần đạt, mức độ, dạng câu, số câu và vị trí câu trong mã đề đầu tiên. */
export interface SpecRow {
  rowIndex: number;
  topic: string;
  objectives: string;
  level: Level;
  type: QType;
  count: number;
  points: number;
  numbers: number[];
}

export interface ExamDto {
  id: string;
  title: string;
  subjectId: string;
  subjectName: string;
  grade: number;
  durationMin: number;
  schoolName: string;
  term: string;
  schoolYear: string;
  matrix: MatrixRow[];
  variantCount: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  status: 'draft' | 'generated';
  seed: number | null;
  items: ExamItem[];
  variants: ExamVariant[];
  generatedAt: number | null;
  spec: SpecRow[];
  ownerName: string;
  updatedAt: number;
}

/** Thứ tự đảo cột phải của bài nối (cố định theo phiếu, để bản in và bản Word giống nhau). */
export function matchOrder(worksheetId: string, sectionIndex: number, n: number): number[] {
  const seed = worksheetId.split('').reduce((a, ch) => a + ch.charCodeAt(0), sectionIndex + 1);
  return shuffle(
    Array.from({ length: n }, (_, i) => i),
    rng(seed),
  );
}
