// SPDX-License-Identifier: GPL-3.0-or-later
// Vẽ slide trên trình duyệt từ cùng bố cục với file PowerPoint (slideParts), và chế độ trình chiếu toàn màn hình.
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { ChevronLeft, ChevronRight, StickyNote, X } from 'lucide-react';
import { showSteps, slideParts, SLIDE_H, SLIDE_W, slideTheme, type Slide, type SlideThemeId } from '@teacher/shared';
import { t } from '../lib/i18n.ts';
import { cx } from './ui.tsx';

/** inch → % chiều rộng/cao slide; cỡ chữ pt → đơn vị cqw (theo bề rộng khung) để thu nhỏ đúng tỉ lệ. */
const px = (v: number) => `${(v / SLIDE_W) * 100}%`;
const py = (v: number) => `${(v / SLIDE_H) * 100}%`;
const pt = (v: number) => `${(v / (SLIDE_W * 72)) * 100}cqw`;

export function SlideView({ slide, theme, reveal, number, className }: { slide: Slide; theme: SlideThemeId; reveal?: boolean; number?: number; className?: string }) {
  const th = slideTheme(theme);
  const { bg, parts } = slideParts(slide, th, { reveal, number });
  return (
    <div className={cx('relative aspect-video w-full overflow-hidden select-none', className)} style={{ background: `#${bg}`, containerType: 'inline-size', fontFamily: `${th.font}, Helvetica, sans-serif` }}>
      {parts.map((p, i) => {
        const box: CSSProperties = { position: 'absolute', left: px(p.x), top: py(p.y), width: px(p.w), height: py(p.h) };
        if (p.kind === 'rect') return <div key={i} style={{ ...box, background: `#${p.fill}`, borderRadius: p.radius ? pt(p.radius * 72) : undefined }} />;
        return (
          <div
            key={i}
            style={{
              ...box,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: p.valign === 'top' ? 'flex-start' : p.valign === 'middle' ? 'center' : 'flex-end',
              textAlign: p.align,
              color: `#${p.color}`,
              fontSize: pt(p.size),
              fontWeight: p.bold ? 700 : 400,
              lineHeight: 1.15,
              overflow: 'hidden',
              overflowWrap: 'anywhere',
            }}
          >
            {p.lines.map((l, k) => (
              <div key={k} style={{ marginBottom: k < p.lines.length - 1 ? pt(p.size * 0.3) : 0, paddingLeft: p.bullets ? pt(p.size * 0.9) : 0, textIndent: p.bullets ? `-${pt(p.size * 0.9)}` : 0 }}>
                {p.bullets && <span style={{ display: 'inline-block', width: pt(p.size * 0.9), textIndent: 0 }}>•</span>}
                {l}
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

/** Trình chiếu toàn màn hình: ← → / Space / bấm chuột để chuyển, N bật ghi chú, Esc thoát. Câu hỏi có thêm bước hiện đáp án. */
export function SlideShow({ slides, theme, start = 0, onClose }: { slides: Slide[]; theme: SlideThemeId; start?: number; onClose: () => void }) {
  const steps = showSteps(slides);
  const [i, setI] = useState(() => Math.max(0, steps.findIndex((s) => s.index === start)));
  const [notes, setNotes] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  // Giữ hàm đóng mới nhất mà không chạy lại hiệu ứng toàn màn hình
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);
  const go = useCallback((d: number) => setI((x) => Math.max(0, Math.min(steps.length - 1, x + d))), [steps.length]);
  useEffect(() => {
    const el = ref.current;
    void el?.requestFullscreen?.().catch(() => undefined);
    const onKey = (e: KeyboardEvent) => {
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) go(1);
      else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) go(-1);
      else if (e.key === 'Home') setI(0);
      else if (e.key === 'End') setI(steps.length - 1);
      else if (e.key.toLowerCase() === 'n') setNotes((v) => !v);
      else if (e.key === 'Escape') closeRef.current();
      else return;
      e.preventDefault();
    };
    const onFs = () => {
      if (!document.fullscreenElement) closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFs);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, [go, steps.length]);
  const step = steps[i];
  if (!step) return null;
  return (
    <div ref={ref} className="fixed inset-0 z-[100] flex flex-col bg-black">
      <div className="flex min-h-0 flex-1 items-center justify-center" onClick={() => go(1)}>
        <div className="w-full" style={{ maxWidth: `calc((100vh - ${notes ? 10 : 3}rem) * 16 / 9)` }}>
          <SlideView slide={step.slide} theme={theme} reveal={step.reveal} number={step.index + 1} />
        </div>
      </div>
      {notes && <div className="h-28 overflow-auto whitespace-pre-line border-t border-white/20 bg-slate-900 px-4 py-2 text-sm text-slate-100">{step.slide.notes || t('Slide này không có ghi chú.')}</div>}
      <div className="flex h-10 items-center justify-between gap-2 px-3 text-sm text-white/70">
        <span>
          {step.index + 1}/{slides.length}
          {step.reveal ? ` · ${t('Đáp án')}` : ''}
        </span>
        <div className="flex items-center gap-1">
          <button className="rounded p-1.5 hover:bg-white/10" title={t('Ghi chú cho giáo viên (N)')} onClick={() => setNotes((v) => !v)}>
            <StickyNote size={18} />
          </button>
          <button className="rounded p-1.5 hover:bg-white/10" title={t('Slide trước')} onClick={() => go(-1)}>
            <ChevronLeft size={18} />
          </button>
          <button className="rounded p-1.5 hover:bg-white/10" title={t('Slide sau')} onClick={() => go(1)}>
            <ChevronRight size={18} />
          </button>
          <button className="rounded p-1.5 hover:bg-white/10" title={t('Thoát (Esc)')} onClick={onClose}>
            <X size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
