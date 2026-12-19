// SPDX-License-Identifier: GPL-3.0-or-later
// Nhập câu hỏi từ văn bản (dán, file Word) và từ bảng (file Excel) — BR-21.
import { cleanQuestion, letterOf, TF_OPTIONS, validateQuestion, type Level, type QType, type QuestionData } from './teacher.ts';

export interface ParsedQuestion extends QuestionData {
  level: Level | null;
  points: number | null;
  /** Bảng Excel: tên môn / chương / bài để máy chủ tra danh mục */
  subject?: string;
  grade?: number | null;
  unit?: string;
  lesson?: string;
  /** Dòng (Excel) hoặc số câu (văn bản) để báo lỗi */
  ref: string;
}
export interface ParseResult {
  questions: ParsedQuestion[];
  errors: { ref: string; message: string }[];
}

const QUESTION_HEAD = /^\s*(?:câu|cau|question|bài|bai)\s*(\d+)\s*(?:\(([^)]*)\))?\s*[:.)-]?\s*(.*)$/i;
const OPTION = /^\s*(\*?)\s*([A-Fa-f])\s*[.)]\s*(\*?)\s*(.*)$/;
const ANSWER = /^\s*(?:đáp án|dap an|đ\/a|answer)\s*[:.-]\s*(.*)$/i;
const EXPLAIN = /^\s*(?:lời giải|loi giai|hướng dẫn|huong dan|giải thích|explanation)\s*[:.-]\s*(.*)$/i;
const LEVEL = /^\s*(?:mức(?: độ)?|muc(?: do)?|level)\s*[:.-]?\s*(\d)\s*$/i;

const TYPE_TAGS: Record<string, QType> = { tn: 'mcq', 'trắc nghiệm': 'mcq', đs: 'tf', 'đúng sai': 'tf', 'đúng/sai': 'tf', điền: 'fill', 'điền khuyết': 'fill', tl: 'essay', 'tự luận': 'essay' };

/** "M2", "mức 3", "2" → mức độ; "1đ", "0,5 điểm" → điểm; "TL", "tự luận", "ĐIỀN", "TN", "ĐS" → dạng câu. */
function parseTag(tag: string): { level: Level | null; points: number | null; type: QType | null } {
  let level: Level | null = null;
  let points: number | null = null;
  let type: QType | null = null;
  for (const part of tag.split(/;|,(?!\d)/)) {
    const p = part.trim().toLowerCase();
    const lm = /^(?:m|mức|muc|level)\s*([123])$/.exec(p) ?? /^([123])$/.exec(p);
    if (lm) level = Number(lm[1]) as Level;
    const pm = /^(\d+(?:[.,]\d+)?)\s*(?:đ|d|điểm|diem)$/.exec(p);
    if (pm) points = Number(pm[1]!.replace(',', '.'));
    if (TYPE_TAGS[p]) type = TYPE_TAGS[p]!;
  }
  return { level, points, type };
}

/** Đoán dạng câu từ lựa chọn và đáp án. */
function inferType(options: string[], answer: string): QType {
  if (options.length === 2 && options.every((o, i) => o.trim().toLowerCase() === TF_OPTIONS[i]!.toLowerCase())) return 'tf';
  if (options.length >= 2) return 'mcq';
  return answer.trim() ? 'fill' : 'essay';
}

/**
 * Văn bản dạng:
 *   Câu 1 (M2, 0,5đ): Nội dung câu hỏi
 *   A. lựa chọn   B. lựa chọn   (mỗi lựa chọn một dòng; đánh dấu * trước chữ cái = đáp án đúng)
 *   Đáp án: B
 *   Lời giải: …
 * Không có lựa chọn: có "Đáp án" là câu điền khuyết, không có là câu tự luận.
 * Ghi dạng trong ngoặc để chọn rõ: (M3, 1đ, TL) tự luận, ĐIỀN, TN, ĐS.
 */
export function parseQuestionsText(text: string): ParseResult {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const blocks: { no: string; tag: string; lines: string[] }[] = [];
  for (const line of lines) {
    const h = QUESTION_HEAD.exec(line);
    if (h) blocks.push({ no: h[1]!, tag: h[2] ?? '', lines: [h[3] ?? ''] });
    else if (blocks.length) blocks[blocks.length - 1]!.lines.push(line);
  }
  const res: ParseResult = { questions: [], errors: [] };
  for (const b of blocks) {
    const ref = `Câu ${b.no}`;
    const stem: string[] = [];
    const options: string[] = [];
    let star = -1;
    let answer = '';
    let explanation: string[] | null = null;
    const tag = parseTag(b.tag);
    const points = tag.points;
    let level = tag.level;
    let mode: 'stem' | 'opt' | 'answer' | 'explain' = 'stem';
    for (const raw of b.lines) {
      const line = raw.trimEnd();
      let m: RegExpExecArray | null;
      if ((m = ANSWER.exec(line))) {
        answer = m[1]!.trim();
        mode = 'answer';
      } else if ((m = EXPLAIN.exec(line))) {
        explanation = [m[1]!.trim()];
        mode = 'explain';
      } else if ((m = LEVEL.exec(line)) && mode !== 'explain') {
        level = Number(m[1]) as Level;
      } else if (mode !== 'explain' && (m = OPTION.exec(line)) && m[2]!.toUpperCase() === letterOf(options.length)) {
        if (m[1] || m[3]) star = options.length;
        options.push(m[4]!.trim());
        mode = 'opt';
      } else if (mode === 'explain') explanation!.push(line);
      else if (mode === 'answer') answer = `${answer}\n${line}`.trim();
      else if (mode === 'opt' && line.trim()) options[options.length - 1] += ` ${line.trim()}`;
      else if (mode === 'stem') stem.push(line);
    }
    const type = tag.type ?? inferType(options, answer);
    if ((type === 'mcq' || type === 'tf') && star >= 0 && !answer) answer = letterOf(star);
    if (type === 'tf' && answer && !/^[ABab]$/.test(answer)) answer = /^(đúng|dung|đ|d|true)/i.test(answer) ? 'A' : 'B';
    if (type === 'mcq') answer = answer.trim().slice(0, 1).toUpperCase();
    const q = cleanQuestion({ type, stem: stem.join('\n').trim(), options, answer, explanation: (explanation ?? []).join('\n').trim(), level, points, ref });
    const err = validateQuestion(q);
    if (err) res.errors.push({ ref, message: err });
    else res.questions.push(q);
  }
  if (!blocks.length) res.errors.push({ ref: '', message: 'Không tìm thấy câu hỏi nào (mỗi câu bắt đầu bằng "Câu 1:", "Câu 2:"…)' });
  return res;
}

/** Cột của mẫu Excel ngân hàng câu hỏi (dòng 1 là tiêu đề). */
export const QUESTION_SHEET_COLUMNS = ['Môn', 'Lớp', 'Chương', 'Bài', 'Mức độ', 'Dạng', 'Câu hỏi', 'A', 'B', 'C', 'D', 'E', 'F', 'Đáp án', 'Lời giải', 'Điểm'];

const TYPE_ALIASES: Record<string, QType> = {
  tn: 'mcq',
  mcq: 'mcq',
  'trắc nghiệm': 'mcq',
  'trac nghiem': 'mcq',
  đs: 'tf',
  ds: 'tf',
  tf: 'tf',
  'đúng/sai': 'tf',
  'đúng sai': 'tf',
  điền: 'fill',
  dien: 'fill',
  fill: 'fill',
  'điền khuyết': 'fill',
  tl: 'essay',
  essay: 'essay',
  'tự luận': 'essay',
  'tu luan': 'essay',
};

/** Đọc các dòng bảng (đã chuyển thành chuỗi). Dòng đầu là tiêu đề; nhận diện cột theo tên, không theo vị trí. */
export function parseQuestionRows(rows: string[][]): ParseResult {
  const res: ParseResult = { questions: [], errors: [] };
  if (!rows.length) return { questions: [], errors: [{ ref: '', message: 'File không có dữ liệu' }] };
  const norm = (s: string) => s.trim().toLowerCase();
  const head = rows[0]!.map(norm);
  const col = (name: string) => head.indexOf(norm(name));
  const need = ['Môn', 'Câu hỏi'];
  for (const n of need) if (col(n) < 0) res.errors.push({ ref: 'Dòng 1', message: `Thiếu cột "${n}"` });
  if (res.errors.length) return res;
  const get = (r: string[], name: string) => {
    const i = col(name);
    return i >= 0 ? (r[i] ?? '').trim() : '';
  };
  for (let n = 1; n < rows.length; n++) {
    const r = rows[n]!;
    if (r.every((c) => !c?.trim())) continue;
    const ref = `Dòng ${n + 1}`;
    const options = ['A', 'B', 'C', 'D', 'E', 'F'].map((l) => get(r, l));
    while (options.length && !options[options.length - 1]) options.pop();
    let answer = get(r, 'Đáp án');
    const typeRaw = norm(get(r, 'Dạng'));
    const type: QType = TYPE_ALIASES[typeRaw] ?? inferType(options, answer);
    if (type === 'tf' && !/^[ABab]$/.test(answer)) answer = /^(đúng|dung|đ|d|true)/i.test(answer) ? 'A' : 'B';
    const lv = parseTag(get(r, 'Mức độ')).level;
    const pts = Number(get(r, 'Điểm').replace(',', '.'));
    const grade = Number(get(r, 'Lớp'));
    const q = cleanQuestion({
      type,
      stem: get(r, 'Câu hỏi'),
      options,
      answer,
      explanation: get(r, 'Lời giải'),
      level: lv,
      points: Number.isFinite(pts) && pts > 0 ? pts : null,
      subject: get(r, 'Môn'),
      grade: grade >= 1 && grade <= 12 ? grade : null,
      unit: get(r, 'Chương'),
      lesson: get(r, 'Bài'),
      ref,
    });
    const err = !q.subject ? 'Thiếu môn' : validateQuestion(q);
    if (err) res.errors.push({ ref, message: err });
    else res.questions.push(q);
  }
  return res;
}
