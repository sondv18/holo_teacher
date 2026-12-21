// SPDX-License-Identifier: GPL-3.0-or-later
// Xuất bộ slide ra PowerPoint (.pptx, khổ 16:9). Bố cục lấy từ slideParts() dùng chung với bản xem trước,
// nên file tải về giống những gì giáo viên thấy trên màn hình (BR-73).
import PptxGenJS from 'pptxgenjs';
import { showSteps, slideParts, slideTheme, type SlideDeckDto } from '@teacher/shared';

export async function deckPptx(d: SlideDeckDto): Promise<Buffer> {
  const pres = new PptxGenJS();
  pres.layout = 'LAYOUT_WIDE';
  pres.title = d.title;
  pres.subject = `${d.subjectName} – Lớp ${d.grade}`;
  pres.company = 'HOLO Teacher';
  pres.author = 'HOLO Teacher';
  const th = slideTheme(d.theme);
  pres.theme = { headFontFace: th.font, bodyFontFace: th.font };
  // Slide câu hỏi: thêm một slide hiện đáp án ngay sau (bấm sang là thấy đáp án)
  for (const step of showSteps(d.data.slides)) {
    const { bg, parts } = slideParts(step.slide, th, { reveal: step.reveal, number: step.index + 1 });
    const s = pres.addSlide();
    s.background = { color: bg };
    for (const p of parts) {
      if (p.kind === 'rect') {
        s.addShape(p.radius ? pres.ShapeType.roundRect : pres.ShapeType.rect, {
          x: p.x,
          y: p.y,
          w: p.w,
          h: p.h,
          fill: { color: p.fill },
          line: { color: p.fill, width: 0 },
          ...(p.radius ? { rectRadius: p.radius } : {}),
        });
        continue;
      }
      if (!p.lines.length) continue;
      const runs = p.lines.map((text, i) => ({
        text,
        options: {
          ...(p.bullets ? { bullet: { indent: Math.round(p.size * 0.9) } } : {}),
          breakLine: i < p.lines.length - 1,
        },
      }));
      s.addText(runs, {
        x: p.x,
        y: p.y,
        w: p.w,
        h: p.h,
        margin: 0,
        fontFace: th.font,
        fontSize: p.size,
        color: p.color,
        bold: !!p.bold,
        align: p.align,
        valign: p.valign,
        paraSpaceAfter: Math.round(p.size * 0.3),
        lineSpacingMultiple: 1.05,
        fit: 'none',
      });
    }
    if (step.slide.notes.trim()) s.addNotes(step.slide.notes.trim());
  }
  return (await pres.write({ outputType: 'nodebuffer' })) as Buffer;
}
