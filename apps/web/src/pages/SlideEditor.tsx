// SPDX-License-Identifier: GPL-3.0-or-later
// Soạn slide bài giảng: dựng từ giáo án hoặc AI, chọn mẫu giao diện, sửa từng slide, trình chiếu, tải PowerPoint.
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Copy, FileDown, MonitorPlay, NotebookPen, Plus, Save, Sparkles, Trash2 } from 'lucide-react';
import {
  emptySlide,
  letterOf,
  SLIDE_LAYOUTS,
  SLIDE_THEMES,
  SLIDES_MAX,
  type PlanListItemDto,
  type Slide,
  type SlideDeckData,
  type SlideDeckDto,
  type SlideDraftDto,
  type SlideLayout,
  type SlideThemeId,
} from '@teacher/shared';
import { api, download, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { toast } from '../lib/store.ts';
import { lessonInfo, useCatalog } from '../lib/teacher.ts';
import type { AiDone } from '../lib/ai.ts';
import { AiDialog, AiDraftBanner } from '../components/AiDialog.tsx';
import { LessonPicker, type Placement } from '../components/LessonPicker.tsx';
import { SlideShow, SlideView } from '../components/SlideView.tsx';
import { Badge, Button, Card, Field, Input, Loading, Modal, PageHeader, Select, Textarea, cx } from '../components/ui.tsx';

interface Form {
  title: string;
  place: Placement;
  planId: string | null;
  theme: SlideThemeId;
  data: SlideDeckData;
  source: 'manual' | 'plan' | 'ai';
}

export default function SlideEditorRoute() {
  const { id } = useParams();
  return <SlideEditor key={id} />;
}

const BODY_LABEL: Record<SlideLayout, string> = {
  title: 'Dòng dưới tiêu đề (môn, lớp, tên giáo viên)',
  section: 'Lời dẫn ngắn',
  bullets: 'Nội dung, mỗi dòng một ý',
  two_col: 'Cột trái, mỗi dòng một ý',
  question: '',
  end: 'Dặn dò',
};

function SlideEditor() {
  const { id } = useParams();
  const isNew = id === 'new';
  const [sp] = useSearchParams();
  const cat = useCatalog().data;
  const nav = useNavigate();
  const qc = useQueryClient();
  const planParam = sp.get('planId');
  const lessonParam = sp.get('lessonId');
  const existing = useQuery({ queryKey: ['slides-deck', id], queryFn: () => api.get<SlideDeckDto>(`/slides/${id}`), enabled: !isNew });
  const draft = useQuery({
    queryKey: ['slides-draft', planParam, lessonParam],
    queryFn: () => api.get<SlideDraftDto>(`/slides/draft?${new URLSearchParams({ ...(planParam ? { planId: planParam, questions: '1' } : {}), ...(lessonParam ? { lessonId: lessonParam } : {}) })}`),
    enabled: isNew,
  });
  const [f, setF] = useState<Form | null>(null);
  const [sel, setSel] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [aiOpen, setAiOpen] = useState(isNew && sp.get('ai') === '1');
  const [aiInfo, setAiInfo] = useState('');
  const [planOpen, setPlanOpen] = useState(false);
  const [show, setShow] = useState<number | null>(null);
  const [reveal, setReveal] = useState(false);

  useEffect(() => {
    if (f || !cat) return;
    if (!isNew && existing.data) {
      const d = existing.data;
      const li = lessonInfo(cat, d.lessonId);
      setF({ title: d.title, place: { subjectId: d.subjectId, grade: d.grade, unitId: li?.unit.id ?? null, lessonId: d.lessonId }, planId: d.planId, theme: d.theme, data: d.data, source: d.source });
    } else if (isNew && draft.data) {
      const d = draft.data;
      const li = lessonInfo(cat, d.lessonId);
      const theme = SLIDE_THEMES.find((x) => x.id === sp.get('theme'))?.id ?? 'classic';
      setF({
        title: d.title,
        place: { subjectId: d.subjectId ?? cat.subjects[0]?.id ?? '', grade: d.grade ?? 3, unitId: li?.unit.id ?? null, lessonId: d.lessonId },
        planId: d.planId,
        theme,
        data: d.data,
        source: d.planId ? 'plan' : 'manual',
      });
    }
  }, [f, cat, isNew, existing.data, draft.data, sp]);

  if (existing.error) return <div className="text-sm text-red-700">{errMsg(existing.error)}</div>;
  if (!f || !cat) return <Loading />;
  const slides = f.data.slides;
  const cur = slides[Math.min(sel, slides.length - 1)];
  const upd = (patch: Partial<Form>) => {
    setF({ ...f, ...patch });
    setDirty(true);
  };
  const setSlides = (next: Slide[], select?: number) => {
    upd({ data: { slides: next } });
    if (select !== undefined) setSel(Math.max(0, Math.min(select, next.length - 1)));
  };
  const setCur = (patch: Partial<Slide>) => setSlides(slides.map((s, k) => (k === sel ? { ...s, ...patch } : s)));
  const move = (d: number) => {
    const j = sel + d;
    if (j < 0 || j >= slides.length) return;
    const s = [...slides];
    [s[sel], s[j]] = [s[j]!, s[sel]!];
    setSlides(s, j);
  };
  const insert = (sl: Slide) => {
    if (slides.length >= SLIDES_MAX) return toast(t('Một bộ tối đa {n} slide', { n: SLIDES_MAX }), 'info');
    setSlides([...slides.slice(0, sel + 1), sl, ...slides.slice(sel + 1)], sel + 1);
  };
  const changeLayout = (layout: SlideLayout) => {
    if (!cur) return;
    const base = emptySlide(layout);
    setCur({ layout, options: layout === 'question' ? (cur.options.length ? cur.options : base.options) : [], answer: layout === 'question' ? cur.answer || 'A' : '' });
  };

  const save = async (): Promise<string | null> => {
    setBusy(true);
    try {
      const body = { title: f.title, lessonId: f.place.lessonId, planId: f.planId, subjectId: f.place.subjectId, grade: f.place.grade, theme: f.theme, data: f.data, source: f.source };
      const d = isNew ? await api.post<SlideDeckDto>('/slides', body) : await api.put<SlideDeckDto>(`/slides/${id}`, body);
      qc.setQueryData(['slides-deck', d.id], d);
      await qc.invalidateQueries({ queryKey: ['slides'] });
      setDirty(false);
      setAiInfo('');
      toast(t('Đã lưu bộ slide'));
      if (isNew) nav(`/slides/${d.id}`, { replace: true });
      return d.id;
    } catch (e) {
      toast(errMsg(e), 'error');
      return null;
    } finally {
      setBusy(false);
    }
  };
  const ensureSaved = async () => (dirty || isNew ? await save() : id!);
  const remove = async () => {
    if (!confirm(t('Xóa bộ slide này?'))) return;
    await api.del(`/slides/${id}`);
    await qc.invalidateQueries({ queryKey: ['slides'] });
    nav('/slides');
  };
  const onAi = (r: AiDone<SlideDeckData>) => {
    if (!r.result.slides.length) return toast(t('AI chưa trả về slide nào, hãy thử lại'), 'error');
    setF({ ...f, data: r.result, source: 'ai' });
    setSel(0);
    setDirty(true);
    setAiInfo(`${r.provider} · ${r.model}`);
  };
  const fromPlan = (d: SlideDraftDto) => {
    const li = lessonInfo(cat, d.lessonId);
    setF({
      ...f,
      title: f.title || d.title,
      place: d.subjectId && d.grade ? { subjectId: d.subjectId, grade: d.grade, unitId: li?.unit.id ?? null, lessonId: d.lessonId } : f.place,
      planId: d.planId,
      data: d.data,
      source: 'plan',
    });
    setSel(0);
    setDirty(true);
    setAiInfo('');
  };

  return (
    <div>
      <PageHeader
        back={
          <Link to="/slides" className="text-brand-700">
            ← {t('Slide bài giảng')}
          </Link>
        }
        title={isNew ? t('Tạo slide bài giảng') : f.title}
        actions={
          <>
            <Button variant="outline" onClick={() => setPlanOpen(true)}>
              <NotebookPen size={16} /> {t('Dựng từ giáo án')}
            </Button>
            <Button variant="ai" onClick={() => setAiOpen(true)}>
              <Sparkles size={16} /> {t('AI tạo slide')}
            </Button>
            <Button variant="outline" onClick={() => setShow(sel)} disabled={!slides.length}>
              <MonitorPlay size={16} /> {t('Trình chiếu')}
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                void ensureSaved().then((did) => {
                  if (did) void download(`/slides/${did}/export`, 'slide.pptx').catch((e) => toast(errMsg(e), 'error'));
                })
              }
            >
              <FileDown size={16} /> PowerPoint
            </Button>
            <Button loading={busy} onClick={() => void save()}>
              <Save size={16} /> {t('Lưu')}
            </Button>
          </>
        }
      />
      {aiInfo && <AiDraftBanner info={aiInfo} />}
      <Card className="mb-4">
        <Field label={t('Tên bộ slide')}>
          <Input value={f.title} onChange={(e) => upd({ title: e.target.value })} />
        </Field>
        <LessonPicker className="mt-3" value={f.place} onChange={(place) => upd({ place })} />
        <div className="mt-3">
          <div className="mb-1.5 text-sm font-medium text-slate-700">{t('Mẫu giao diện')}</div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {SLIDE_THEMES.map((th) => (
              <button
                key={th.id}
                type="button"
                title={t(th.hint)}
                onClick={() => upd({ theme: th.id })}
                className={cx('w-32 shrink-0 rounded-lg border-2 p-1 text-left', f.theme === th.id ? 'border-brand-600' : 'border-transparent hover:border-slate-300')}
              >
                <SlideView slide={slides[0] ?? emptySlide('title', f.title)} theme={th.id} className="rounded" />
                <div className="mt-1 truncate px-0.5 text-xs font-medium">{t(th.label)}</div>
              </button>
            ))}
          </div>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
        <div className="space-y-2 lg:max-h-[calc(100vh-8rem)] lg:overflow-y-auto lg:pr-1">
          {slides.map((s, k) => (
            <button key={k} type="button" onClick={() => setSel(k)} className={cx('flex w-full gap-2 rounded-lg border-2 p-1 text-left', k === sel ? 'border-brand-600 bg-brand-50/50' : 'border-transparent hover:border-slate-300')}>
              <span className="w-5 pt-1 text-right text-xs text-slate-500">{k + 1}</span>
              <SlideView slide={s} theme={f.theme} className="flex-1 rounded shadow-sm" />
            </button>
          ))}
          <Select
            value=""
            onChange={(e) => {
              if (e.target.value) insert(emptySlide(e.target.value as SlideLayout));
            }}
          >
            <option value="">{t('+ Thêm slide…')}</option>
            {SLIDE_LAYOUTS.map((l) => (
              <option key={l.id} value={l.id}>
                {t(l.label)}
              </option>
            ))}
          </Select>
        </div>

        {cur ? (
          <div className="min-w-0 space-y-4">
            <Card
              title={
                <span className="flex items-center gap-2">
                  <Badge color="brand">{t('Slide {n}/{total}', { n: sel + 1, total: slides.length })}</Badge>
                  {t(SLIDE_LAYOUTS.find((l) => l.id === cur.layout)?.label ?? '')}
                </span>
              }
              actions={
                <>
                  {cur.layout === 'question' && (
                    <Button size="xs" variant="ghost" onClick={() => setReveal((v) => !v)}>
                      {reveal ? t('Ẩn đáp án') : t('Xem đáp án')}
                    </Button>
                  )}
                  <Button size="xs" variant="ghost" title={t('Lên')} onClick={() => move(-1)}>
                    <ArrowUp size={14} />
                  </Button>
                  <Button size="xs" variant="ghost" title={t('Xuống')} onClick={() => move(1)}>
                    <ArrowDown size={14} />
                  </Button>
                  <Button size="xs" variant="ghost" title={t('Nhân bản')} onClick={() => insert({ ...cur, options: [...cur.options] })}>
                    <Copy size={14} />
                  </Button>
                  <Button size="xs" variant="ghost" className="text-red-600" title={t('Xóa slide')} disabled={slides.length <= 1} onClick={() => setSlides(slides.filter((_, k) => k !== sel), sel - 1)}>
                    <Trash2 size={14} />
                  </Button>
                </>
              }
            >
              <SlideView slide={cur} theme={f.theme} reveal={reveal} number={sel + 1} className="rounded-md border border-slate-200 shadow-sm" />
              <p className="mt-2 text-xs text-slate-500">{t(SLIDE_LAYOUTS.find((l) => l.id === cur.layout)?.hint ?? '')}</p>
            </Card>
            <Card>
              <div className="grid gap-3 md:grid-cols-[1fr_220px]">
                <Field label={cur.layout === 'question' ? t('Câu hỏi') : t('Tiêu đề')}>
                  {cur.layout === 'question' ? <Textarea rows={2} value={cur.title} onChange={(e) => setCur({ title: e.target.value })} /> : <Input value={cur.title} onChange={(e) => setCur({ title: e.target.value })} />}
                </Field>
                <Field label={t('Bố cục')}>
                  <Select value={cur.layout} onChange={(e) => changeLayout(e.target.value as SlideLayout)}>
                    {SLIDE_LAYOUTS.map((l) => (
                      <option key={l.id} value={l.id}>
                        {t(l.label)}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              {cur.layout === 'question' ? (
                <Field label={t('Các lựa chọn (chọn đáp án đúng)')} className="mt-3">
                  <div className="grid gap-2 sm:grid-cols-2">
                    {cur.options.map((o, k) => (
                      <label key={k} className="flex items-center gap-1.5 text-sm">
                        <input type="radio" checked={cur.answer === letterOf(k)} onChange={() => setCur({ answer: letterOf(k) })} />
                        {letterOf(k)}.
                        <Input
                          className="h-9"
                          value={o}
                          onChange={(e) => {
                            const opts = [...cur.options];
                            opts[k] = e.target.value;
                            setCur({ options: opts });
                          }}
                        />
                        <Button
                          size="xs"
                          variant="ghost"
                          disabled={cur.options.length <= 2}
                          onClick={() => {
                            const opts = cur.options.filter((_, j) => j !== k);
                            const a = cur.answer.charCodeAt(0) - 65;
                            setCur({ options: opts, answer: a === k ? 'A' : a > k ? letterOf(a - 1) : cur.answer });
                          }}
                        >
                          ✕
                        </Button>
                      </label>
                    ))}
                  </div>
                  {cur.options.length < 6 && (
                    <Button className="mt-2" size="xs" variant="outline" onClick={() => setCur({ options: [...cur.options, ''] })}>
                      <Plus size={12} /> {t('Thêm lựa chọn')}
                    </Button>
                  )}
                </Field>
              ) : (
                <div className={cx('mt-3 grid gap-3', cur.layout === 'two_col' && 'md:grid-cols-2')}>
                  <Field label={t(BODY_LABEL[cur.layout])}>
                    <Textarea rows={cur.layout === 'bullets' || cur.layout === 'two_col' ? 7 : 3} value={cur.body} onChange={(e) => setCur({ body: e.target.value })} />
                  </Field>
                  {cur.layout === 'two_col' && (
                    <Field label={t('Cột phải, mỗi dòng một ý')}>
                      <Textarea rows={7} value={cur.right} onChange={(e) => setCur({ right: e.target.value })} />
                    </Field>
                  )}
                </div>
              )}
              <Field label={t('Ghi chú cho giáo viên (không hiện cho học sinh)')} hint={t('Lời giảng, câu hỏi gợi mở, cách tổ chức. Nằm trong phần Notes của PowerPoint.')} className="mt-3">
                <Textarea rows={4} value={cur.notes} onChange={(e) => setCur({ notes: e.target.value })} />
              </Field>
            </Card>
          </div>
        ) : (
          <Card>{t('Bộ slide trống. Thêm slide ở cột bên trái.')}</Card>
        )}
      </div>

      <div className="mt-4 flex justify-between">
        {!isNew ? (
          <Button variant="ghost" className="text-red-600" onClick={() => void remove()}>
            <Trash2 size={16} /> {t('Xóa')}
          </Button>
        ) : (
          <span />
        )}
        <Button loading={busy} onClick={() => void save()}>
          <Save size={16} /> {t('Lưu')}
        </Button>
      </div>

      <AiDialog<SlideDeckData>
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        title={t('AI tạo slide bài giảng')}
        base={{ task: 'slides', lessonId: f.place.lessonId, subjectId: f.place.subjectId, grade: f.place.grade, title: f.title, planId: f.planId, count: 12 }}
        onResult={onAi}
      />
      {planOpen && <FromPlanDialog lessonId={f.place.lessonId} planId={f.planId} replace={slides.length > 0 && (dirty || !isNew)} onClose={() => setPlanOpen(false)} onDraft={fromPlan} />}
      {show !== null && <SlideShow slides={slides} theme={f.theme} start={show} onClose={() => setShow(null)} />}
    </div>
  );
}

/** Chọn giáo án (của bài đang chọn, hoặc mọi giáo án của mình) để dựng slide; tùy chọn chèn câu trắc nghiệm của bài. */
function FromPlanDialog({ lessonId, planId, replace, onClose, onDraft }: { lessonId: string | null; planId: string | null; replace: boolean; onClose: () => void; onDraft: (d: SlideDraftDto) => void }) {
  const [onlyLesson, setOnlyLesson] = useState(!!lessonId);
  const plans = useQuery({
    queryKey: ['plans', 'for-slides', onlyLesson ? lessonId : null],
    queryFn: () => api.get<PlanListItemDto[]>(`/plans${onlyLesson && lessonId ? `?lessonId=${lessonId}` : ''}`),
  });
  const [pick, setPick] = useState(planId ?? '');
  const [withQ, setWithQ] = useState(true);
  const [busy, setBusy] = useState(false);
  const chosen = pick || plans.data?.[0]?.id || '';
  const go = async () => {
    if (!chosen) return;
    if (replace && !confirm(t('Thay toàn bộ slide hiện tại bằng slide dựng từ giáo án?'))) return;
    setBusy(true);
    try {
      onDraft(await api.get<SlideDraftDto>(`/slides/draft?planId=${encodeURIComponent(chosen)}${withQ ? '&questions=1' : ''}`));
      toast(t('Đã dựng slide từ giáo án'));
      onClose();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={t('Dựng slide từ giáo án')}
      footer={
        <Button loading={busy} disabled={!chosen} onClick={() => void go()}>
          {t('Dựng slide')}
        </Button>
      }
    >
      <p className="mb-3 text-sm text-slate-600">
        {t('Mỗi hoạt động của giáo án thành một slide mở đầu và một slide nội dung. Việc của học sinh hiện trên slide, việc của giáo viên vào ghi chú. Không cần AI.')}
      </p>
      {lessonId && (
        <label className="mb-2 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={onlyLesson} onChange={(e) => setOnlyLesson(e.target.checked)} />
          {t('Chỉ giáo án của bài đang chọn')}
        </label>
      )}
      {!plans.data ? (
        <Loading />
      ) : plans.data.length === 0 ? (
        <div className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          {t('Chưa có giáo án phù hợp.')}{' '}
          <Link className="font-semibold underline" to={`/plans/new${lessonId ? `?lessonId=${lessonId}` : ''}`}>
            {t('Soạn giáo án')}
          </Link>
        </div>
      ) : (
        <Field label={t('Giáo án')}>
          <Select value={chosen} onChange={(e) => setPick(e.target.value)}>
            {plans.data.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} · {p.subjectName} {p.grade}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <label className="mt-3 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={withQ} onChange={(e) => setWithQ(e.target.checked)} />
        {t('Chèn tối đa 5 câu trắc nghiệm của bài từ ngân hàng câu hỏi vào phần Luyện tập')}
      </label>
    </Modal>
  );
}
