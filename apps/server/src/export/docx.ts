// SPDX-License-Identifier: GPL-3.0-or-later
// Xuất Word (.docx): giáo án, đề thi theo mã đề, đáp án + thang điểm, ma trận + bản đặc tả, phiếu bài tập (BR-15, BR-28, BR-34).
import { AlignmentType, BorderStyle, Document, Packer, PageOrientation, Paragraph, Table, TableCell, TableRow, TextRun, WidthType, VerticalAlign } from 'docx';
import {
  ACTIVITY_KINDS,
  LEVELS,
  letterOf,
  matrixSummary,
  QTYPES,
  matchOrder,
  splitBlanks,
  totalPoints,
  variantQuestions,
  WS_LEVELS,
  type ExamDto,
  type PlanDto,
  type WorksheetDto,
} from '@teacher/shared';

const FONT = 'Times New Roman';
const SIZE = 26; // 13pt, cỡ chữ quen dùng trong văn bản nhà trường
type Child = Paragraph | Table;

const fmtPts = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');

function runsOf(text: string, o: { bold?: boolean; italics?: boolean; size?: number } = {}): TextRun[] {
  return text.split('\n').map((line, i) => new TextRun({ text: line, break: i ? 1 : 0, bold: o.bold, italics: o.italics, size: o.size }));
}
function p(text: string, o: { bold?: boolean; italics?: boolean; center?: boolean; after?: number; size?: number; indent?: number } = {}): Paragraph {
  return new Paragraph({ children: runsOf(text, o), alignment: o.center ? AlignmentType.CENTER : undefined, spacing: { after: o.after ?? 80 }, indent: o.indent ? { left: o.indent } : undefined });
}
function rich(parts: { text: string; bold?: boolean; italics?: boolean }[], o: { after?: number; indent?: number } = {}): Paragraph {
  return new Paragraph({ children: parts.flatMap((x) => runsOf(x.text, x)), spacing: { after: o.after ?? 80 }, indent: o.indent ? { left: o.indent } : undefined });
}
function cell(content: string | Paragraph[], o: { bold?: boolean; width?: number; center?: boolean; shade?: boolean } = {}): TableCell {
  const children = typeof content === 'string' ? content.split('\n').map((l) => p(l, { bold: o.bold, center: o.center, after: 40 })) : content;
  return new TableCell({
    children: children.length ? children : [p('')],
    width: o.width ? { size: o.width, type: WidthType.PERCENTAGE } : undefined,
    verticalAlign: VerticalAlign.TOP,
    shading: o.shade ? { fill: 'E2E8F0' } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
  });
}
function table(head: string[], rows: string[][], widths: number[]): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({ tableHeader: true, children: head.map((h, i) => cell(h, { bold: true, center: true, width: widths[i], shade: true })) }),
      ...rows.map((r) => new TableRow({ children: r.map((c, i) => cell(c, { width: widths[i] })) })),
    ],
  });
}
const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
/** Bảng hai cột không viền cho phần đầu đề/giáo án. */
function headerTable(left: Paragraph[], right: Paragraph[]): Table {
  const b = { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER, insideHorizontal: NO_BORDER, insideVertical: NO_BORDER };
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: b,
    rows: [new TableRow({ children: [new TableCell({ children: left, width: { size: 40, type: WidthType.PERCENTAGE }, borders: b }), new TableCell({ children: right, width: { size: 60, type: WidthType.PERCENTAGE }, borders: b })] })],
  });
}

function pack(title: string, children: Child[], landscape = false): Promise<Buffer> {
  const d = new Document({
    creator: 'HOLO Teacher',
    title,
    styles: { default: { document: { run: { font: FONT, size: SIZE } } } },
    sections: [
      {
        properties: {
          page: {
            size: landscape ? { orientation: PageOrientation.LANDSCAPE, width: 16838, height: 11906 } : { width: 11906, height: 16838 },
            margin: { top: 1134, bottom: 1134, left: 1418, right: 1134 },
          },
        },
        children,
      },
    ],
  });
  return Packer.toBuffer(d);
}

// ---------- giáo án
export function planDocx(plan: PlanDto): Promise<Buffer> {
  const d = plan.data;
  const c: Child[] = [
    p(`KẾ HOẠCH BÀI DẠY`, { bold: true, center: true, size: 30 }),
    p(`Môn: ${plan.subjectName} – Lớp ${plan.grade}`, { center: true }),
    p(`Bài: ${plan.title}`, { bold: true, center: true }),
    p(`Thời lượng: ${plan.durationMin} phút`, { italics: true, center: true, after: 240 }),
    p('I. YÊU CẦU CẦN ĐẠT', { bold: true }),
  ];
  if (d.objectives) c.push(rich([{ text: '1. Kiến thức, kĩ năng:', bold: true }]), p(d.objectives, { indent: 284 }));
  if (d.competencies) c.push(rich([{ text: '2. Năng lực:', bold: true }]), p(d.competencies, { indent: 284 }));
  if (d.qualities) c.push(rich([{ text: '3. Phẩm chất:', bold: true }]), p(d.qualities, { indent: 284 }));
  c.push(p('II. ĐỒ DÙNG DẠY HỌC', { bold: true }));
  c.push(rich([{ text: '1. Giáo viên: ', bold: true }, { text: d.teacherMaterials || '…' }]));
  c.push(rich([{ text: '2. Học sinh: ', bold: true }, { text: d.studentMaterials || '…' }], { after: 160 }));
  c.push(p('III. CÁC HOẠT ĐỘNG DẠY HỌC CHỦ YẾU', { bold: true }));
  const rows: TableRow[] = [
    new TableRow({ tableHeader: true, children: [cell('Hoạt động của giáo viên', { bold: true, center: true, width: 55, shade: true }), cell('Hoạt động của học sinh', { bold: true, center: true, width: 45, shade: true })] }),
  ];
  d.activities.forEach((a, i) => {
    const kind = ACTIVITY_KINDS.find((k) => k.id === a.kind)?.label ?? '';
    const head = `${i + 1}. ${kind.toUpperCase()}${a.title && a.title !== kind ? `: ${a.title}` : ''} (${a.minutes} phút)`;
    rows.push(new TableRow({ children: [new TableCell({ columnSpan: 2, children: [p(head, { bold: true, after: 20 }), ...(a.goal ? [p(`Mục tiêu: ${a.goal}`, { italics: true, after: 20 })] : [])], shading: { fill: 'F1F5F9' }, margins: { top: 60, bottom: 60, left: 100, right: 100 } })] }));
    rows.push(new TableRow({ children: [cell(a.teacher || ' '), cell(a.students || ' ')] }));
  });
  c.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows }));
  c.push(p('', { after: 120 }), p('IV. ĐIỀU CHỈNH SAU BÀI DẠY', { bold: true }), p(d.adjustment || '……………………………………………………………………………………………………\n……………………………………………………………………………………………………'));
  return pack(plan.title, c);
}

// ---------- đề thi
function examHeader(e: ExamDto, code: string | null): Child[] {
  const left = [p(e.schoolName ? e.schoolName.toUpperCase() : 'TRƯỜNG ……………………', { bold: true, center: true, after: 40 }), ...(code ? [p(`Mã đề: ${code}`, { bold: true, center: true })] : [])];
  const right = [
    p(e.term ? `ĐỀ KIỂM TRA ${e.term.toUpperCase()}` : e.title.toUpperCase(), { bold: true, center: true, after: 40 }),
    ...(e.schoolYear ? [p(`Năm học ${e.schoolYear}`, { center: true, after: 40 })] : []),
    p(`Môn: ${e.subjectName} – Lớp ${e.grade}`, { bold: true, center: true, after: 40 }),
    p(`Thời gian làm bài: ${e.durationMin} phút`, { italics: true, center: true }),
  ];
  return [headerTable(left, right), p(''), p('Họ và tên: ……………………………………………… Lớp: ……… ', { after: 200 })];
}

export function examDocx(e: ExamDto, code: string): Promise<Buffer> {
  const v = e.variants.find((x) => x.code === code)!;
  const qs = variantQuestions(e.items, v);
  const c: Child[] = examHeader(e, code);
  const parts = [1, 2].filter((n) => qs.some((q) => q.part === n));
  for (const part of parts) {
    const list = qs.filter((q) => q.part === part);
    const pts = totalPoints(list);
    c.push(p(part === 1 ? `PHẦN I. TRẮC NGHIỆM (${fmtPts(pts)} điểm)` : `PHẦN ${parts.length > 1 ? 'II' : 'I'}. TỰ LUẬN (${fmtPts(pts)} điểm)`, { bold: true, after: 120 }));
    if (part === 1) c.push(p('Khoanh vào chữ đặt trước câu trả lời đúng.', { italics: true }));
    for (const q of list) {
      c.push(rich([{ text: `Câu ${q.no} `, bold: true }, { text: `(${fmtPts(q.points)} điểm). `, italics: true }, { text: q.stem }], { after: 60 }));
      if (q.type === 'mcq' || q.type === 'tf') {
        const short = q.options.every((o) => o.length <= 18);
        if (short) c.push(p(q.options.map((o, i) => `${letterOf(i)}. ${o}`).join('\t\t'), { indent: 284, after: 120 }));
        else q.options.forEach((o, i) => c.push(p(`${letterOf(i)}. ${o}`, { indent: 284, after: i === q.options.length - 1 ? 120 : 20 })));
      } else {
        const lines = q.type === 'essay' ? Math.max(3, Math.ceil(q.points * 3)) : 1;
        for (let i = 0; i < lines; i++) c.push(p('…………………………………………………………………………………………………………', { after: 60 }));
      }
    }
  }
  c.push(p('--- HẾT ---', { bold: true, center: true }));
  return pack(`${e.title} – mã ${code}`, c);
}

/** Đáp án và thang điểm của mọi mã đề. */
export function answerKeyDocx(e: ExamDto): Promise<Buffer> {
  const c: Child[] = [
    p(`ĐÁP ÁN VÀ HƯỚNG DẪN CHẤM`, { bold: true, center: true, size: 30 }),
    p(`${e.title} – Môn ${e.subjectName} lớp ${e.grade}`, { center: true }),
    p(`Tổng điểm: ${fmtPts(totalPoints(e.items))}`, { italics: true, center: true, after: 240 }),
  ];
  for (const v of e.variants) {
    const qs = variantQuestions(e.items, v);
    c.push(p(`MÃ ĐỀ ${v.code}`, { bold: true, after: 120 }));
    const obj = qs.filter((q) => q.part === 1);
    if (obj.length) {
      c.push(p('Phần trắc nghiệm:', { bold: true }));
      for (let i = 0; i < obj.length; i += 10) {
        const chunk = obj.slice(i, i + 10);
        c.push(table(['Câu', ...chunk.map((q) => String(q.no))], [['Đáp án', ...chunk.map((q) => q.answer)], ['Điểm', ...chunk.map((q) => fmtPts(q.points))]], [12, ...chunk.map(() => 88 / chunk.length)]));
        c.push(p(''));
      }
    }
    const sub = qs.filter((q) => q.part === 2);
    if (sub.length) {
      c.push(p('Phần tự luận:', { bold: true }));
      c.push(table(['Câu', 'Đáp án / hướng dẫn chấm', 'Điểm'], sub.map((q) => [String(q.no), [q.answer, q.explanation].filter(Boolean).join('\n') || '…', fmtPts(q.points)]), [10, 75, 15]));
    }
    c.push(p('', { after: 240 }));
  }
  return pack(`${e.title} – đáp án`, c);
}

/** Ma trận đề và bản đặc tả (trang ngang). */
export function specDocx(e: ExamDto): Promise<Buffer> {
  const sum = matrixSummary(e.matrix);
  const lv = (l: number) => LEVELS.find((x) => x.id === l)!.short;
  const ty = (t: string) => QTYPES.find((x) => x.id === t)!.short;
  const c: Child[] = [
    p('MA TRẬN VÀ BẢN ĐẶC TẢ ĐỀ KIỂM TRA', { bold: true, center: true, size: 30 }),
    p(`${e.title} – Môn ${e.subjectName} lớp ${e.grade} – ${e.durationMin} phút`, { center: true, after: 240 }),
    p('1. Ma trận', { bold: true }),
    table(
      ['TT', 'Nội dung', 'Mức độ', 'Dạng câu', 'Số câu', 'Điểm/câu', 'Tổng điểm'],
      [
        ...e.spec.map((s, i) => [String(i + 1), s.topic, lv(s.level), ty(s.type), String(s.count), fmtPts(s.points), fmtPts(s.points * s.count)]),
        ['', 'Tổng', '', '', String(sum.questions), '', fmtPts(sum.points)],
        ...LEVELS.map((l) => ['', `Tỉ lệ ${l.label}`, '', '', String(sum.byLevel[l.id].questions), '', sum.points ? `${Math.round((sum.byLevel[l.id].points / sum.points) * 100)}%` : '0%']),
      ],
      [5, 39, 9, 11, 9, 12, 15],
    ),
    p('', { after: 200 }),
    p('2. Bản đặc tả', { bold: true }),
    table(
      ['TT', 'Nội dung', 'Yêu cầu cần đạt', 'Mức độ', 'Số câu', `Câu số (mã ${e.variants[0]?.code ?? '…'})`],
      e.spec.map((s, i) => [String(i + 1), s.topic, s.objectives || '…', lv(s.level), `${s.count} ${ty(s.type)}`, s.numbers.join(', ') || '…']),
      [5, 22, 43, 9, 9, 12],
    ),
  ];
  return pack(`${e.title} – ma trận, đặc tả`, c, true);
}

// ---------- phiếu bài tập
export function worksheetDocx(w: WorksheetDto, withAnswers: boolean): Promise<Buffer> {
  const c: Child[] = [
    p(`PHIẾU BÀI TẬP – ${w.subjectName.toUpperCase()} LỚP ${w.grade}`, { bold: true, center: true, size: 28 }),
    p(w.title, { bold: true, center: true }),
    p(`Mức: ${WS_LEVELS.find((x) => x.id === w.level)?.label ?? ''}${withAnswers ? ' – BẢN CÓ ĐÁP ÁN' : ''}`, { italics: true, center: true }),
    p('Họ và tên: ……………………………………………… Lớp: ……… ', { after: 200 }),
  ];
  if (w.instructions) c.push(p(w.instructions, { italics: true, after: 160 }));
  w.data.sections.forEach((s, si) => {
    c.push(p(`Bài ${si + 1}. ${s.title}`, { bold: true, after: 100 }));
    if (s.kind === 'fill')
      s.items.forEach((it, i) => {
        const { parts, answers } = splitBlanks(it.text);
        const out: { text: string; bold?: boolean }[] = [{ text: `${i + 1}) ` }];
        parts.forEach((pt, k) => {
          out.push({ text: pt });
          if (k < answers.length) out.push(withAnswers ? { text: answers[k]!, bold: true } : { text: '…………' });
        });
        c.push(rich(out, { indent: 284 }));
      });
    if (s.kind === 'match') {
      const order = matchOrder(w.id, si, s.items.length);
      const rows = s.items.map((it, i) => [`${i + 1}. ${it.text}`, '', `${letterOf(i)}. ${s.items[order[i]!]!.right}`]);
      c.push(table(['Cột A', '', 'Cột B'], rows, [45, 10, 45]));
      if (withAnswers) c.push(p(`Đáp án: ${s.items.map((_, i) => `${i + 1} – ${letterOf(order.indexOf(i))}`).join('; ')}`, { bold: true }));
    }
    if (s.kind === 'mcq')
      s.items.forEach((it, i) => {
        c.push(p(`${i + 1}) ${it.text}`, { indent: 284, after: 40 }));
        c.push(p(it.options.map((o, k) => `${letterOf(k)}. ${o}`).join('\t\t'), { indent: 568 }));
        if (withAnswers) c.push(p(`Đáp án: ${it.answer}`, { bold: true, indent: 568 }));
      });
    if (s.kind === 'essay')
      s.items.forEach((it, i) => {
        c.push(p(`${i + 1}) ${it.text}`, { indent: 284 }));
        if (withAnswers && it.answer) c.push(p(`Gợi ý: ${it.answer}`, { bold: true, indent: 568 }));
        else for (let k = 0; k < it.lines; k++) c.push(p('…………………………………………………………………………………………………………', { after: 60 }));
      });
    c.push(p('', { after: 120 }));
  });
  return pack(w.title, c);
}
