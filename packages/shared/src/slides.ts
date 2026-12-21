// SPDX-License-Identifier: GPL-3.0-or-later
// Slide bài giảng: dữ liệu slide, mẫu giao diện, dựng slide từ giáo án (BR-70..BR-75).
// Dùng chung cho xem trước trên trình duyệt và xuất PowerPoint ở máy chủ, để hai bên ra cùng một kết quả.
import { z } from 'zod';
import { ACTIVITY_KINDS, letterOf, indexOfLetter, type PlanData } from './teacher.ts';

const str = (max: number) => z.string().trim().max(max);
const optId = z.string().trim().max(64).nullish().transform((v) => (v ? v : null));

// ---------- bố cục slide
export type SlideLayout = 'title' | 'section' | 'bullets' | 'two_col' | 'question' | 'end';
export const SLIDE_LAYOUTS: { id: SlideLayout; label: string; hint: string }[] = [
  { id: 'title', label: 'Trang bìa', hint: 'Tên bài ở tiêu đề; môn, lớp, tên giáo viên ở dòng dưới' },
  { id: 'section', label: 'Mở đầu hoạt động', hint: 'Tên hoạt động và một dòng dẫn ngắn' },
  { id: 'bullets', label: 'Nội dung', hint: 'Mỗi dòng một ý, nên tối đa 6 dòng' },
  { id: 'two_col', label: 'Hai cột', hint: 'So sánh, ví dụ – bài tập, hình – chữ' },
  { id: 'question', label: 'Câu hỏi trắc nghiệm', hint: 'Khi trình chiếu, đáp án đúng hiện ở bước kế tiếp' },
  { id: 'end', label: 'Kết thúc, dặn dò', hint: 'Lời chào, việc về nhà' },
];

export interface Slide {
  layout: SlideLayout;
  title: string;
  /** Nội dung chính, mỗi dòng một ý (two_col: cột trái) */
  body: string;
  /** two_col: cột phải */
  right: string;
  /** question: 2–6 lựa chọn */
  options: string[];
  /** question: chữ cái đáp án đúng */
  answer: string;
  /** Ghi chú cho giáo viên (lời giảng, cách tổ chức), không hiện cho học sinh */
  notes: string;
}
export interface SlideDeckData {
  slides: Slide[];
}

export const emptySlide = (layout: SlideLayout = 'bullets', title = ''): Slide => ({ layout, title, body: '', right: '', options: layout === 'question' ? ['', '', '', ''] : [], answer: layout === 'question' ? 'A' : '', notes: '' });

const SlideSchema = z.object({
  layout: z.enum(['title', 'section', 'bullets', 'two_col', 'question', 'end']),
  title: str(300).default(''),
  body: str(4000).default(''),
  right: str(4000).default(''),
  options: z.array(str(500)).max(6).default([]),
  answer: str(10).default(''),
  notes: str(8000).default(''),
});
/** BR-71: một bộ tối đa 80 slide. */
export const SLIDES_MAX = 80;
export const SlideDeckDataSchema = z.object({ slides: z.array(SlideSchema).max(SLIDES_MAX).default([]) });

// ---------- mẫu giao diện (slide mẫu)
export type SlideThemeId = 'classic' | 'sunny' | 'nature' | 'chalk' | 'ocean' | 'candy' | 'minimal';
export interface SlideTheme {
  id: SlideThemeId;
  label: string;
  hint: string;
  /** Màu dạng RRGGBB */
  bg: string;
  text: string;
  title: string;
  accent: string;
  /** Nền ô phụ (cột, lựa chọn) */
  soft: string;
  /** Trang bìa, mở đầu hoạt động, kết thúc */
  coverBg: string;
  coverText: string;
  font: string;
}
export const SLIDE_THEMES: SlideTheme[] = [
  { id: 'classic', label: 'Xanh cổ điển', hint: 'Trang trọng, hợp mọi môn', bg: 'FFFFFF', text: '1F2937', title: '1E3A8A', accent: '2563EB', soft: 'DBEAFE', coverBg: '1E3A8A', coverText: 'FFFFFF', font: 'Arial' },
  { id: 'sunny', label: 'Tươi sáng', hint: 'Vui tươi cho học sinh tiểu học', bg: 'FFFBEB', text: '422006', title: 'C2410C', accent: 'F59E0B', soft: 'FEF3C7', coverBg: 'C2410C', coverText: 'FFFFFF', font: 'Arial' },
  { id: 'nature', label: 'Thiên nhiên', hint: 'Tự nhiên và xã hội, Khoa học', bg: 'F0FDF4', text: '14532D', title: '15803D', accent: '22C55E', soft: 'DCFCE7', coverBg: '166534', coverText: 'FFFFFF', font: 'Arial' },
  { id: 'chalk', label: 'Bảng xanh', hint: 'Như viết phấn trên bảng lớp', bg: '1F3B2D', text: 'F1F5F9', title: 'FDE68A', accent: 'FBBF24', soft: '2F5141', coverBg: '173024', coverText: 'FDE68A', font: 'Arial' },
  { id: 'ocean', label: 'Biển xanh', hint: 'Mát mắt, dễ đọc trên máy chiếu', bg: 'F0F9FF', text: '0C4A6E', title: '0369A1', accent: '06B6D4', soft: 'E0F2FE', coverBg: '0E7490', coverText: 'FFFFFF', font: 'Arial' },
  { id: 'candy', label: 'Kẹo ngọt', hint: 'Màu hồng tím cho lớp nhỏ', bg: 'FDF4FF', text: '4A044E', title: 'A21CAF', accent: 'EC4899', soft: 'FAE8FF', coverBg: '86198F', coverText: 'FFFFFF', font: 'Arial' },
  { id: 'minimal', label: 'Tối giản', hint: 'Trắng xám, in ra vẫn rõ', bg: 'FFFFFF', text: '334155', title: '0F172A', accent: '64748B', soft: 'F1F5F9', coverBg: 'F8FAFC', coverText: '0F172A', font: 'Arial' },
];
export const slideTheme = (id: string): SlideTheme => SLIDE_THEMES.find((t) => t.id === id) ?? SLIDE_THEMES[0]!;
export const isCover = (l: SlideLayout) => l === 'title' || l === 'section' || l === 'end';

// ---------- khung hình và cỡ chữ (dùng chung cho xem trước và PowerPoint)
/** Khổ 16:9 của PowerPoint, đơn vị inch. */
export const SLIDE_W = 13.333;
export const SLIDE_H = 7.5;

/** Tách nội dung thành các dòng, bỏ dòng trống và dấu gạch đầu dòng giáo viên gõ tay. */
export function slideLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^[-+•*–]\s+/, ''))
    .filter(Boolean);
}

/**
 * Cỡ chữ (pt) để các dòng vừa khung rộng w, cao h inch: giảm dần từ max tới min (BR-72).
 * Ước lượng: một ký tự rộng ~0,5 cỡ chữ, dòng cao ~1,5 cỡ chữ (kể cả khoảng cách đoạn).
 */
export function fitFont(lines: string[], w: number, h: number, max: number, min = 14): number {
  if (!lines.length) return max;
  for (let pt = max; pt > min; pt -= 1) {
    const perLine = Math.max(1, Math.floor((w * 72) / (pt * 0.5)));
    const rows = lines.reduce((a, l) => a + Math.max(1, Math.ceil(l.length / perLine)), 0);
    if (rows * pt * 1.5 <= h * 72) return pt;
  }
  return min;
}

/** Hình vẽ trên slide, đơn vị inch; trình duyệt và PowerPoint vẽ cùng một danh sách. */
export type SlidePart =
  | { kind: 'rect'; x: number; y: number; w: number; h: number; fill: string; radius?: number }
  | { kind: 'text'; x: number; y: number; w: number; h: number; lines: string[]; size: number; color: string; bold?: boolean; align: 'left' | 'center'; valign: 'top' | 'middle' | 'bottom'; bullets?: boolean };

/** Màu chữ trên ô đáp án đúng khi hiện đáp án. */
const CORRECT = '16A34A';

/** Bố cục một slide theo mẫu giao diện. reveal: tô đáp án đúng của slide câu hỏi. */
export function slideParts(sl: Slide, th: SlideTheme, o: { reveal?: boolean; number?: number } = {}): { bg: string; parts: SlidePart[] } {
  const W = SLIDE_W;
  const H = SLIDE_H;
  const parts: SlidePart[] = [];
  const lines = slideLines(sl.body);
  if (isCover(sl.layout)) {
    const max = sl.layout === 'title' ? 54 : sl.layout === 'end' ? 48 : 44;
    const tl = sl.title.trim() ? [sl.title.trim()] : [];
    parts.push({ kind: 'rect', x: 0, y: H - 0.3, w: W, h: 0.3, fill: th.accent });
    if (sl.layout === 'section') parts.push({ kind: 'rect', x: 0, y: 0, w: 0.3, h: H, fill: th.accent });
    parts.push({ kind: 'text', x: 0.9, y: 1.6, w: W - 1.8, h: 2.4, lines: tl, size: fitFont(tl, W - 1.8, 2.4, max, 28), color: th.coverText, bold: true, align: 'center', valign: 'bottom' });
    parts.push({ kind: 'rect', x: (W - 2) / 2, y: 4.2, w: 2, h: 0.08, fill: th.accent });
    parts.push({ kind: 'text', x: 0.9, y: 4.5, w: W - 1.8, h: 2.2, lines, size: fitFont(lines, W - 1.8, 2.2, 28, 16), color: th.coverText, align: 'center', valign: 'top' });
    return { bg: th.coverBg, parts };
  }
  const x = 0.6;
  const w = W - 1.2;
  parts.push({ kind: 'rect', x: 0, y: 0, w: W, h: 0.14, fill: th.accent });
  if (o.number) parts.push({ kind: 'text', x: W - 1.3, y: H - 0.55, w: 0.9, h: 0.4, lines: [String(o.number)], size: 12, color: th.accent, align: 'center', valign: 'middle' });
  if (sl.layout === 'question') {
    const tl = sl.title.trim() ? [sl.title.trim()] : [];
    parts.push({ kind: 'text', x, y: 0.4, w, h: 1.9, lines: tl, size: fitFont(tl, w, 1.9, 34, 18), color: th.title, bold: true, align: 'left', valign: 'middle' });
    const n = sl.options.length;
    const cols = n <= 4 && sl.options.every((op) => op.length <= 60) ? 2 : 1;
    const rows = Math.max(1, Math.ceil(n / cols));
    const gap = 0.25;
    const top = 2.55;
    const bw = (w - gap * (cols - 1)) / cols;
    const bh = Math.min(1.5, (H - 0.6 - top - gap * (rows - 1)) / rows);
    const texts = sl.options.map((op, i) => `${letterOf(i)}. ${op}`);
    const size = Math.min(...texts.map((tx) => fitFont([tx], bw - 0.5, bh - 0.2, 28, 14)), 28);
    const right = indexOfLetter(sl.answer);
    texts.forEach((tx, i) => {
      const bx = x + (i % cols) * (bw + gap);
      const by = top + Math.floor(i / cols) * (bh + gap);
      const hit = o.reveal && i === right;
      parts.push({ kind: 'rect', x: bx, y: by, w: bw, h: bh, fill: hit ? CORRECT : th.soft, radius: 0.15 });
      parts.push({ kind: 'text', x: bx + 0.25, y: by + 0.1, w: bw - 0.5, h: bh - 0.2, lines: [hit ? `${tx}  ✓` : tx], size, color: hit ? 'FFFFFF' : th.text, bold: hit, align: 'left', valign: 'middle' });
    });
    return { bg: th.bg, parts };
  }
  const tl = sl.title.trim() ? [sl.title.trim()] : [];
  parts.push({ kind: 'text', x, y: 0.35, w, h: 1.1, lines: tl, size: fitFont(tl, w, 1.1, 36, 22), color: th.title, bold: true, align: 'left', valign: 'middle' });
  parts.push({ kind: 'rect', x, y: 1.5, w: 1.6, h: 0.07, fill: th.accent });
  const top = 1.85;
  const bh = H - 0.7 - top;
  if (sl.layout === 'two_col') {
    const gap = 0.4;
    const bw = (w - gap) / 2;
    const left = lines;
    const rightLines = slideLines(sl.right);
    const size = Math.min(fitFont(left, bw - 0.9, bh - 0.4, 28, 14), fitFont(rightLines, bw - 0.9, bh - 0.4, 28, 14));
    [left, rightLines].forEach((ls, i) => {
      const bx = x + i * (bw + gap);
      parts.push({ kind: 'rect', x: bx, y: top, w: bw, h: bh, fill: th.soft, radius: 0.15 });
      parts.push({ kind: 'text', x: bx + 0.3, y: top + 0.2, w: bw - 0.6, h: bh - 0.4, lines: ls, size, color: th.text, align: 'left', valign: 'top', bullets: ls.length > 1 });
    });
    return { bg: th.bg, parts };
  }
  parts.push({ kind: 'text', x, y: top, w, h: bh, lines, size: fitFont(lines, w - 0.4, bh, 32, 16), color: th.text, align: 'left', valign: 'top', bullets: true });
  return { bg: th.bg, parts };
}

/** Bước trình chiếu: slide câu hỏi có thêm một bước hiện đáp án (BR-73). */
export interface ShowStep {
  index: number;
  slide: Slide;
  reveal: boolean;
}
export function showSteps(slides: Slide[]): ShowStep[] {
  const out: ShowStep[] = [];
  slides.forEach((slide, index) => {
    out.push({ index, slide, reveal: false });
    if (slide.layout === 'question' && indexOfLetter(slide.answer) >= 0 && indexOfLetter(slide.answer) < slide.options.length) out.push({ index, slide, reveal: true });
  });
  return out;
}

// ---------- kiểm tra
/** BR-71: slide phải có nội dung; câu hỏi cần ít nhất 2 lựa chọn và đáp án nằm trong các lựa chọn. Trả về lỗi tiếng Việt hoặc null. */
export function checkDeck(d: SlideDeckData): string | null {
  if (!d.slides.length) return 'Bộ slide cần ít nhất một slide';
  for (const [i, s] of d.slides.entries()) {
    const where = `Slide ${i + 1}`;
    if (!s.title.trim() && !s.body.trim() && !s.right.trim()) return `${where}: chưa có nội dung`;
    if (s.layout === 'question') {
      const k = indexOfLetter(s.answer);
      if (!s.title.trim()) return `${where}: chưa có câu hỏi`;
      if (s.options.length < 2 || s.options.some((o) => !o.trim()) || k < 0 || k >= s.options.length) return `${where}: câu hỏi cần ít nhất 2 lựa chọn và đáp án đúng`;
    }
  }
  return null;
}

// ---------- dựng slide
/** Bộ slide khung theo 4 hoạt động khi chưa có giáo án (không cần AI, BR-74). */
export function blankDeck(title = '', subtitle = ''): SlideDeckData {
  return {
    slides: [
      { ...emptySlide('title', title), body: subtitle },
      { ...emptySlide('bullets', 'Mục tiêu bài học') },
      ...ACTIVITY_KINDS.flatMap((k) => [emptySlide('section', k.label), emptySlide('bullets', k.label)]),
      { ...emptySlide('end', 'Cảm ơn các em!'), body: 'Dặn dò: ôn lại bài, chuẩn bị bài sau' },
    ],
  };
}

export interface DeckQuestion {
  type: string;
  stem: string;
  options: string[];
  answer: string;
  explanation: string;
}

const take = (text: string, n: number) => slideLines(text).slice(0, n).join('\n');

/**
 * Dựng bộ slide từ giáo án (không cần AI, BR-74): bìa → mục tiêu → mỗi hoạt động một slide mở đầu
 * và một slide nội dung (việc của học sinh hiện trên slide, việc của giáo viên vào ghi chú) → kết thúc.
 * Câu hỏi trắc nghiệm của bài (nếu có) chèn sau hoạt động Luyện tập.
 */
export function deckFromPlan(p: { title: string; subjectName: string; grade: number; durationMin: number; data: PlanData }, questions: DeckQuestion[] = []): SlideDeckData {
  const slides: Slide[] = [{ ...emptySlide('title', p.title), body: `${p.subjectName} – Lớp ${p.grade}` }];
  if (p.data.objectives.trim()) {
    const notes = [p.data.competencies && `Năng lực:\n${p.data.competencies}`, p.data.qualities && `Phẩm chất:\n${p.data.qualities}`].filter(Boolean).join('\n\n');
    slides.push({ ...emptySlide('bullets', 'Mục tiêu bài học'), body: take(p.data.objectives, 6), notes });
  }
  const qs = questions.filter((q) => (q.type === 'mcq' || q.type === 'tf') && q.options.length >= 2).slice(0, 5);
  p.data.activities.forEach((a, i) => {
    const label = ACTIVITY_KINDS.find((k) => k.id === a.kind)?.label ?? a.title;
    const sub = a.title && a.title !== label ? a.title : '';
    slides.push({ ...emptySlide('section', `${i + 1}. ${label}`), body: [sub, a.minutes ? `${a.minutes} phút` : ''].filter(Boolean).join('\n'), notes: a.goal ? `Mục tiêu: ${a.goal}` : '' });
    if (a.students.trim() || a.teacher.trim()) {
      slides.push({
        ...emptySlide('bullets', sub || label),
        body: take(a.students || a.teacher, 6),
        notes: [a.teacher && `Giáo viên:\n${a.teacher}`, a.students && `Học sinh:\n${a.students}`].filter(Boolean).join('\n\n'),
      });
    }
    if (a.kind === 'practice')
      for (const q of qs)
        slides.push({ ...emptySlide('question', q.stem), options: [...q.options], answer: q.answer.trim().toUpperCase().slice(0, 1), notes: q.explanation ? `Lời giải: ${q.explanation}` : '' });
  });
  slides.push({ ...emptySlide('end', 'Cảm ơn các em!'), body: 'Dặn dò: ôn lại bài, chuẩn bị bài sau' });
  return { slides: slides.slice(0, SLIDES_MAX) };
}

const s = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : Array.isArray(v) ? v.filter((x) => typeof x === 'string').join('\n').trim().slice(0, n) : '');

/** Chuẩn hóa bộ slide AI trả về: bỏ slide trống, sửa bố cục lạ, câu hỏi thiếu đáp án thành slide nội dung (BR-75). */
export function normalizeDeck(json: unknown): SlideDeckData {
  const o = json as any;
  const raw: any[] = Array.isArray(o?.slides) ? o.slides : Array.isArray(o) ? o : [];
  const ids = SLIDE_LAYOUTS.map((l) => l.id);
  const slides: Slide[] = [];
  for (const x of raw.slice(0, SLIDES_MAX)) {
    let layout = String(x?.layout ?? '').toLowerCase() as SlideLayout;
    if (!ids.includes(layout)) layout = Array.isArray(x?.options) && x.options.length ? 'question' : 'bullets';
    const sl: Slide = { ...emptySlide(layout), title: s(x?.title, 300), body: s(x?.body ?? x?.content ?? x?.bullets, 4000), right: s(x?.right, 4000), notes: s(x?.notes, 8000) };
    if (layout === 'question') {
      sl.options = Array.isArray(x?.options) ? x.options.map((v: unknown) => s(v, 500).replace(/^[A-F][.)]\s*/, '')).filter(Boolean).slice(0, 6) : [];
      let a = s(x?.answer, 200);
      const m = /^[A-Fa-f]\b/.exec(a);
      if (m) a = m[0].toUpperCase();
      else {
        const k = sl.options.findIndex((op) => op.toLowerCase() === a.toLowerCase());
        a = k >= 0 ? letterOf(k) : '';
      }
      sl.answer = a;
      const k = indexOfLetter(a);
      if (sl.options.length < 2 || k < 0 || k >= sl.options.length || !sl.title) {
        // Câu hỏi hỏng: giữ nội dung dạng slide thường để giáo viên tự sửa
        sl.layout = 'bullets';
        sl.body = [sl.body, ...sl.options].filter(Boolean).join('\n');
        sl.options = [];
        sl.answer = '';
      }
    }
    if (sl.layout !== 'two_col') sl.right = '';
    if (sl.title || sl.body || sl.right) slides.push(sl);
  }
  return { slides };
}

// ---------- API
export const SlideDeckInput = z.object({
  title: str(200).min(1, 'Nhập tên bộ slide'),
  lessonId: optId,
  planId: optId,
  subjectId: z.string().min(1, 'Chọn môn'),
  grade: z.number().int().min(1).max(12),
  theme: z.enum(['classic', 'sunny', 'nature', 'chalk', 'ocean', 'candy', 'minimal']).default('classic'),
  data: SlideDeckDataSchema,
  source: z.enum(['manual', 'plan', 'ai']).default('manual'),
});
export interface SlideDeckListItemDto {
  id: string;
  title: string;
  lessonId: string | null;
  lessonTitle: string | null;
  planId: string | null;
  subjectId: string;
  subjectName: string;
  grade: number;
  theme: SlideThemeId;
  source: 'manual' | 'plan' | 'ai';
  slideCount: number;
  ownerName: string;
  updatedAt: number;
}
export interface SlideDeckDto extends SlideDeckListItemDto {
  data: SlideDeckData;
}
export interface SlideDraftDto {
  title: string;
  subjectId: string | null;
  grade: number | null;
  lessonId: string | null;
  planId: string | null;
  data: SlideDeckData;
}
