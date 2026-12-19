// SPDX-License-Identifier: GPL-3.0-or-later
// Ngân hàng câu hỏi: lọc, thêm/sửa, nhập Excel/Word/văn bản, AI tạo câu hỏi (giáo viên chọn câu giữ lại).
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileQuestion, Sparkles, Trash2, Upload } from 'lucide-react';
import { LEVELS, QTYPES, TF_OPTIONS, letterOf, type Level, type QType, type QuestionData, type QuestionDto } from '@teacher/shared';
import { api, download, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { toast } from '../lib/store.ts';
import { fileToBase64, fmtPts, lessonInfo, useCatalog } from '../lib/teacher.ts';
import type { AiDone } from '../lib/ai.ts';
import { AiDialog } from '../components/AiDialog.tsx';
import { LessonPicker, type Placement } from '../components/LessonPicker.tsx';
import { Badge, Button, Card, Empty, Field, Input, Loading, Modal, PageHeader, Select, Tabs, Textarea, cx } from '../components/ui.tsx';
import { SOURCE_LABEL } from './Plans.tsx';

const typeShort = (ty: QType) => QTYPES.find((x) => x.id === ty)!.short;
const levelShort = (l: number) => LEVELS.find((x) => x.id === l)?.short ?? '';

export default function Questions() {
  const cat = useCatalog().data;
  const qc = useQueryClient();
  const [sp, setSp] = useSearchParams();
  const lessonParam = sp.get('lessonId');
  const init = useMemo<Placement>(() => {
    const li = lessonInfo(cat, lessonParam);
    return li
      ? {
          subjectId: li.unit.subjectId,
          grade: li.unit.grade,
          unitId: li.unit.id,
          lessonId: li.lesson.id,
        }
      : { subjectId: '', grade: 3, unitId: null, lessonId: null };
  }, [cat, lessonParam]);
  const [place, setPlace] = useState<Placement | null>(null);
  const pl = place ?? init;
  const [level, setLevel] = useState('');
  const [type, setType] = useState('');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [edit, setEdit] = useState<QuestionDto | 'new' | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(sp.get('ai') === '1');
  const [aiResult, setAiResult] = useState<AiDone<{
    questions: (QuestionData & { level: Level })[];
  }> | null>(null);

  const params = new URLSearchParams();
  if (pl.subjectId) {
    params.set('subjectId', pl.subjectId);
    params.set('grade', String(pl.grade));
  }
  if (pl.lessonId) params.set('lessonId', pl.lessonId);
  else if (pl.unitId) params.set('unitId', pl.unitId);
  if (level) params.set('level', level);
  if (type) params.set('type', type);
  if (q) params.set('q', q);
  const list = useQuery({
    queryKey: ['questions', params.toString()],
    queryFn: () => api.get<QuestionDto[]>(`/questions?${params}`),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['questions'] });
  const lessonTitle = (id: string | null) => cat?.lessons.find((l) => l.id === id)?.title ?? '';

  const delSel = async () => {
    if (
      !confirm(
        t('Xóa {n} câu hỏi đã chọn? Đề đã sinh vẫn giữ nguyên nội dung.', {
          n: sel.size,
        }),
      )
    )
      return;
    try {
      await api.post('/questions/delete', { ids: [...sel] });
      setSel(new Set());
      await refresh();
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  if (!cat) return <Loading />;
  const canAi = !!pl.lessonId;

  return (
    <div>
      <PageHeader
        title={t('Ngân hàng câu hỏi')}
        actions={
          <>
            <Button data-tour="questions-import" variant="outline" onClick={() => setImportOpen(true)}>
              <Upload size={16} /> {t('Nhập Excel / Word')}
            </Button>
            <Button data-tour="questions-ai" variant="ai" onClick={() => (canAi ? setAiOpen(true) : toast(t('Chọn một bài học ở bộ lọc để AI tạo câu hỏi theo bài'), 'info'))}>
              <Sparkles size={16} /> {t('AI tạo câu hỏi')}
            </Button>
            <Button data-tour="questions-add" onClick={() => setEdit('new')}>{t('+ Thêm câu hỏi')}</Button>
          </>
        }
      />
      <Card tour="questions-filter" className="mb-4">
        <LessonPicker
          value={pl}
          allowAll
          onChange={(v) => {
            setPlace(v);
            if (lessonParam) setSp({}, { replace: true });
          }}
        />
        <div className="mt-3 flex flex-wrap gap-3">
          <Select className="w-52" value={level} onChange={(e) => setLevel(e.target.value)}>
            <option value="">{t('Mọi mức độ')}</option>
            {LEVELS.map((l) => (
              <option key={l.id} value={l.id}>
                {t(l.label)}
              </option>
            ))}
          </Select>
          <Select className="w-60" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">{t('Mọi dạng câu')}</option>
            {QTYPES.map((x) => (
              <option key={x.id} value={x.id}>
                {t(x.label)}
              </option>
            ))}
          </Select>
          <Input className="max-w-xs" placeholder={t('Tìm nội dung…')} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </Card>
      {!list.data ? (
        <Loading />
      ) : list.data.length === 0 ? (
        <Empty icon={<FileQuestion size={32} />} title={t('Chưa có câu hỏi')}>
          {t('Thêm từng câu, nhập từ file Excel/Word, hoặc để AI tạo theo bài học.')}
        </Empty>
      ) : (
        <Card
          title={t('{n} câu hỏi', { n: list.data.length })}
          actions={
            sel.size > 0 && (
              <Button size="sm" variant="danger" onClick={() => void delSel()}>
                <Trash2 size={14} /> {t('Xóa {n} câu', { n: sel.size })}
              </Button>
            )
          }
        >
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="w-8 py-2">
                  <input type="checkbox" checked={sel.size === list.data.length} onChange={(e) => setSel(e.target.checked ? new Set(list.data!.map((x) => x.id)) : new Set())} />
                </th>
                <th>{t('Câu hỏi')}</th>
                <th>{t('Dạng')}</th>
                <th>{t('Mức')}</th>
                <th>{t('Đáp án')}</th>
                <th className="hidden lg:table-cell">{t('Bài')}</th>
                <th className="hidden lg:table-cell">{t('Nguồn')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.data.map((x) => (
                <tr key={x.id} className="cursor-pointer hover:bg-slate-50" onClick={() => setEdit(x)}>
                  <td className="py-2" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={sel.has(x.id)}
                      onChange={(e) => {
                        const s = new Set(sel);
                        if (e.target.checked) s.add(x.id);
                        else s.delete(x.id);
                        setSel(s);
                      }}
                    />
                  </td>
                  <td className="max-w-xl py-2">
                    <div className="line-clamp-2 whitespace-pre-line">{x.stem}</div>
                    {x.options.length > 0 && x.type === 'mcq' && <div className="truncate text-xs text-slate-500">{x.options.map((o, i) => `${letterOf(i)}. ${o}`).join('   ')}</div>}
                  </td>
                  <td>
                    <Badge>{t(typeShort(x.type))}</Badge>
                  </td>
                  <td>
                    <Badge color="teal">{levelShort(x.level)}</Badge>
                  </td>
                  <td className="max-w-40 truncate">{x.type === 'tf' ? t(TF_OPTIONS[x.answer === 'A' ? 0 : 1]!) : x.answer}</td>
                  <td className="hidden max-w-48 truncate text-slate-500 lg:table-cell">{lessonTitle(x.lessonId)}</td>
                  <td className="hidden lg:table-cell">
                    <Badge color={x.source === 'ai' ? 'violet' : 'slate'}>{t(SOURCE_LABEL[x.source] ?? x.source)}</Badge>
                    {x.usedCount > 0 && <span className="ml-1 text-xs text-slate-500">{t('dùng {n} lần', { n: x.usedCount })}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {edit && <QuestionDialog q={edit === 'new' ? null : edit} place={pl} onClose={() => setEdit(null)} onSaved={() => void refresh()} />}
      {importOpen && <ImportDialog place={pl} onClose={() => setImportOpen(false)} onDone={() => void refresh()} />}
      <AiDialog
        open={aiOpen && canAi}
        onClose={() => setAiOpen(false)}
        title={t('AI tạo câu hỏi')}
        base={{
          task: 'questions',
          lessonId: pl.lessonId,
          count: 10,
          types: ['mcq', 'tf', 'fill'],
        }}
        onResult={(r) => setAiResult(r)}
      />
      {aiResult && <AiReview result={aiResult} place={pl} onClose={() => setAiResult(null)} onSaved={() => void refresh()} />}
    </div>
  );
}

function QuestionDialog({ q, place, onClose, onSaved }: { q: QuestionDto | null; place: Placement; onClose: () => void; onSaved: () => void }) {
  const cat = useCatalog().data;
  const li = lessonInfo(cat, q?.lessonId);
  const [pl, setPl] = useState<Placement>(
    q
      ? {
          subjectId: q.subjectId,
          grade: q.grade,
          unitId: q.unitId ?? li?.unit.id ?? null,
          lessonId: q.lessonId,
        }
      : { ...place, subjectId: place.subjectId || cat?.subjects[0]?.id || '' },
  );
  const [f, setF] = useState({
    type: q?.type ?? ('mcq' as QType),
    level: q?.level ?? 1,
    stem: q?.stem ?? '',
    options: q?.options.length ? q.options : ['', '', '', ''],
    answer: q?.answer ?? 'A',
    explanation: q?.explanation ?? '',
    points: q?.points ?? 1,
  });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const body = {
        ...f,
        options: f.type === 'mcq' ? f.options : [],
        subjectId: pl.subjectId,
        grade: pl.grade,
        unitId: pl.unitId,
        lessonId: pl.lessonId,
      };
      if (q) await api.put(`/questions/${q.id}`, body);
      else await api.post('/questions', body);
      toast(t('Đã lưu câu hỏi'));
      onSaved();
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
      title={q ? t('Sửa câu hỏi') : t('Thêm câu hỏi')}
      wide
      footer={
        <>
          {q && (
            <Button
              variant="ghost"
              className="mr-auto text-red-600"
              onClick={() =>
                void api.del(`/questions/${q.id}`).then(() => {
                  onSaved();
                  onClose();
                })
              }
            >
              <Trash2 size={16} /> {t('Xóa')}
            </Button>
          )}
          <Button loading={busy} onClick={() => void save()}>
            {t('Lưu')}
          </Button>
        </>
      }
    >
      <LessonPicker value={pl} onChange={setPl} />
      <div className="mt-3 flex flex-wrap gap-3">
        <Field label={t('Dạng câu')} className="w-64">
          <Select
            value={f.type}
            onChange={(e) =>
              setF({
                ...f,
                type: e.target.value as QType,
                answer: e.target.value === 'fill' || e.target.value === 'essay' ? '' : 'A',
              })
            }
          >
            {QTYPES.map((x) => (
              <option key={x.id} value={x.id}>
                {t(x.label)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('Mức độ')} className="w-56">
          <Select value={f.level} onChange={(e) => setF({ ...f, level: Number(e.target.value) as Level })}>
            {LEVELS.map((l) => (
              <option key={l.id} value={l.id}>
                {t(l.label)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('Điểm')} className="w-24">
          <Input type="number" step={0.25} min={0} value={f.points} onChange={(e) => setF({ ...f, points: Number(e.target.value) || 0 })} />
        </Field>
      </div>
      <Field label={t('Nội dung câu hỏi')} className="mt-3">
        <Textarea rows={3} value={f.stem} onChange={(e) => setF({ ...f, stem: e.target.value })} />
      </Field>
      {f.type === 'mcq' && (
        <div className="mt-3 space-y-2">
          {f.options.map((o, i) => (
            <div key={i} className="flex items-center gap-2">
              <label className="flex w-12 items-center gap-1 text-sm font-semibold" title={t('Đáp án đúng')}>
                <input type="radio" checked={f.answer === letterOf(i)} onChange={() => setF({ ...f, answer: letterOf(i) })} /> {letterOf(i)}
              </label>
              <Input
                value={o}
                onChange={(e) =>
                  setF({
                    ...f,
                    options: f.options.map((x, k) => (k === i ? e.target.value : x)),
                  })
                }
              />
              {f.options.length > 2 && (
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() =>
                    setF({
                      ...f,
                      options: f.options.filter((_, k) => k !== i),
                      answer: 'A',
                    })
                  }
                >
                  ✕
                </Button>
              )}
            </div>
          ))}
          {f.options.length < 6 && (
            <Button size="xs" variant="outline" onClick={() => setF({ ...f, options: [...f.options, ''] })}>
              {t('+ Lựa chọn')}
            </Button>
          )}
        </div>
      )}
      {f.type === 'tf' && (
        <div className="mt-3 flex gap-4 text-sm">
          {TF_OPTIONS.map((o, i) => (
            <label key={o} className="flex items-center gap-1">
              <input type="radio" checked={f.answer === letterOf(i)} onChange={() => setF({ ...f, answer: letterOf(i) })} /> {t(o)}
            </label>
          ))}
        </div>
      )}
      {(f.type === 'fill' || f.type === 'essay') && (
        <Field label={f.type === 'fill' ? t('Đáp án') : t('Hướng dẫn chấm / đáp án gợi ý')} className="mt-3">
          <Textarea rows={f.type === 'essay' ? 3 : 1} value={f.answer} onChange={(e) => setF({ ...f, answer: e.target.value })} />
        </Field>
      )}
      <Field label={t('Lời giải (không bắt buộc)')} className="mt-3">
        <Textarea rows={2} value={f.explanation} onChange={(e) => setF({ ...f, explanation: e.target.value })} />
      </Field>
    </Modal>
  );
}

interface Preview {
  ok: number;
  duplicates: number;
  created: number;
  errors: { ref: string; message: string }[];
  warnings: { ref: string; message: string }[];
  questions: (QuestionData & {
    ref: string;
    level: number;
    duplicate: boolean;
    points: number;
  })[];
}

const SAMPLE_TEXT = `Câu 1 (M1, 0,5đ): 3 × 7 = ?
A. 18
*B. 21
C. 24
D. 27
Câu 2 (M2): 3 × 5 = 15
A. Đúng
B. Sai
Đáp án: Đúng
Câu 3: 3 × 9 = ...
Đáp án: 27
Câu 4 (M3, 1đ, TL): Mỗi bàn có 3 bạn. 6 bàn có bao nhiêu bạn?
Đáp án: 3 × 6 = 18 (bạn)`;

function ImportDialog({ place, onClose, onDone }: { place: Placement; onClose: () => void; onDone: () => void }) {
  const cat = useCatalog().data;
  const [tab, setTab] = useState<'xlsx' | 'docx' | 'text'>('xlsx');
  const [pl, setPl] = useState<Placement>({
    ...place,
    subjectId: place.subjectId || cat?.subjects[0]?.id || '',
  });
  const [level, setLevel] = useState(1);
  const [points, setPoints] = useState(1);
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [pv, setPv] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (commit: boolean) => {
    setBusy(true);
    try {
      const body = {
        format: tab,
        text: tab === 'text' ? text : undefined,
        dataBase64: tab !== 'text' && file ? await fileToBase64(file) : undefined,
        defaults: {
          subjectId: pl.subjectId,
          grade: pl.grade,
          unitId: pl.unitId,
          lessonId: pl.lessonId,
          level,
          points,
        },
        commit,
      };
      const r = await api.post<Preview>('/questions/import', body);
      setPv(r);
      if (commit) {
        toast(t('Đã nhập {n} câu hỏi', { n: r.created }));
        onDone();
        onClose();
      }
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
      title={t('Nhập câu hỏi')}
      wide="xl"
      footer={
        <>
          <Button variant="outline" loading={busy} onClick={() => void run(false)} disabled={tab === 'text' ? !text.trim() : !file}>
            {t('Xem trước')}
          </Button>
          <Button loading={busy} onClick={() => void run(true)} disabled={!pv || pv.ok === 0}>
            {t('Nhập {n} câu', { n: pv?.ok ?? 0 })}
          </Button>
        </>
      }
    >
      <Tabs
        value={tab}
        onChange={(v) => {
          setTab(v);
          setPv(null);
          setFile(null);
        }}
        items={[
          { id: 'xlsx', label: t('File Excel') },
          { id: 'docx', label: t('File Word') },
          { id: 'text', label: t('Dán văn bản') },
        ]}
      />
      {tab === 'xlsx' && (
        <p className="mb-3 text-sm text-slate-600">
          {t('Mỗi dòng một câu; cột Môn, Lớp, Chương, Bài được tra theo tên trong danh mục. Thiếu cột Chương/Bài thì dùng bài chọn bên dưới.')}{' '}
          <button className="text-brand-700 underline" onClick={() => void download('/questions-template.xlsx', 'mau-ngan-hang-cau-hoi.xlsx')}>
            {t('Tải file mẫu')}
          </button>
        </p>
      )}
      {tab !== 'xlsx' && (
        <details className="mb-3 text-sm text-slate-600">
          <summary className="cursor-pointer">{t('Cách viết câu hỏi (mỗi câu bắt đầu bằng "Câu 1:", lựa chọn A. B. C. D., đánh dấu * hoặc dòng "Đáp án:"; câu tự luận ghi TL trong ngoặc)')}</summary>
          <pre className="mt-2 whitespace-pre-wrap rounded bg-slate-100 p-2 text-xs">{SAMPLE_TEXT}</pre>
        </details>
      )}
      {tab === 'text' ? (
        <Textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={SAMPLE_TEXT} />
      ) : (
        <input type="file" accept={tab === 'xlsx' ? '.xlsx' : '.docx'} onChange={(e) => (setFile(e.target.files?.[0] ?? null), setPv(null))} />
      )}
      <div className="mt-4 rounded-lg border border-slate-200 p-3">
        <div className="mb-2 text-sm font-semibold">{t('Giá trị mặc định khi câu không ghi rõ')}</div>
        <LessonPicker value={pl} onChange={setPl} />
        <div className="mt-2 flex gap-3">
          <Select className="w-56" value={level} onChange={(e) => setLevel(Number(e.target.value))}>
            {LEVELS.map((l) => (
              <option key={l.id} value={l.id}>
                {t(l.label)}
              </option>
            ))}
          </Select>
          <label className="flex items-center gap-2 text-sm">
            {t('Điểm')}
            <Input type="number" className="w-24" step={0.25} value={points} onChange={(e) => setPoints(Number(e.target.value) || 1)} />
          </label>
        </div>
      </div>
      {pv && (
        <div className="mt-4 space-y-2 text-sm">
          <div className="flex flex-wrap gap-2">
            <Badge color="emerald">{t('{n} câu hợp lệ', { n: pv.ok })}</Badge>
            {pv.duplicates > 0 && <Badge color="amber">{t('{n} câu trùng (bỏ qua)', { n: pv.duplicates })}</Badge>}
            {pv.errors.length > 0 && <Badge color="red">{t('{n} lỗi', { n: pv.errors.length })}</Badge>}
          </div>
          {[...pv.errors.map((e) => ({ ...e, err: true })), ...pv.warnings.map((e) => ({ ...e, err: false }))].map((e, i) => (
            <div key={i} className={cx('rounded px-2 py-1', e.err ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800')}>
              {e.ref}: {e.message}
            </div>
          ))}
          <div className="max-h-72 overflow-y-auto rounded border border-slate-200">
            <table className="w-full text-xs">
              <tbody className="divide-y divide-slate-100">
                {pv.questions.map((x, i) => (
                  <tr key={i} className={x.duplicate ? 'text-slate-400 line-through' : ''}>
                    <td className="p-1.5">{x.ref}</td>
                    <td className="p-1.5">{t(typeShort(x.type))}</td>
                    <td className="p-1.5">{levelShort(x.level)}</td>
                    <td className="p-1.5">{x.stem}</td>
                    <td className="p-1.5">{x.answer}</td>
                    <td className="p-1.5">{fmtPts(x.points)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Modal>
  );
}

function AiReview({ result, place, onClose, onSaved }: { result: AiDone<{ questions: (QuestionData & { level: Level })[] }>; place: Placement; onClose: () => void; onSaved: () => void }) {
  const qs = result.result.questions;
  const [keep, setKeep] = useState<Set<number>>(new Set(qs.map((_, i) => i)));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const body = qs
        .filter((_, i) => keep.has(i))
        .map((q) => ({
          ...q,
          subjectId: place.subjectId,
          grade: place.grade,
          unitId: place.unitId,
          lessonId: place.lessonId,
          points: 1,
          source: 'ai',
        }));
      const r = await api.post<{ created: number; skipped: number }>('/questions/bulk', body);
      toast(t('Đã lưu {n} câu vào ngân hàng', { n: r.created }) + (r.skipped ? ` · ${t('{n} câu trùng (bỏ qua)', { n: r.skipped })}` : ''));
      onSaved();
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
      title={t('Duyệt câu hỏi AI đề xuất')}
      wide="xl"
      footer={
        <Button loading={busy} disabled={!keep.size} onClick={() => void save()}>
          {t('Lưu {n} câu đã chọn', { n: keep.size })}
        </Button>
      }
    >
      <p className="mb-3 text-sm text-slate-600">
        {t('Bỏ chọn câu sai kiến thức hoặc chưa phù hợp. Câu đã lưu có thể sửa tiếp trong ngân hàng.')} ({result.provider} · {result.model})
      </p>
      {qs.length === 0 && <div className="text-sm text-red-600">{t('AI không trả về câu hỏi hợp lệ, hãy thử lại.')}</div>}
      <div className="space-y-2">
        {qs.map((q, i) => (
          <label key={i} className={cx('flex gap-3 rounded-lg border p-3 text-sm', keep.has(i) ? 'border-brand-300 bg-brand-50/30' : 'border-slate-200 opacity-60')}>
            <input
              type="checkbox"
              checked={keep.has(i)}
              onChange={(e) => {
                const s = new Set(keep);
                if (e.target.checked) s.add(i);
                else s.delete(i);
                setKeep(s);
              }}
            />
            <div className="flex-1">
              <div className="mb-1 flex gap-1">
                <Badge>{t(typeShort(q.type))}</Badge>
                <Badge color="teal">{levelShort(q.level)}</Badge>
              </div>
              <div className="whitespace-pre-line font-medium">{q.stem}</div>
              {q.type === 'mcq' && (
                <div className="mt-1 grid gap-x-4 sm:grid-cols-2">
                  {q.options.map((o, k) => (
                    <div key={k} className={q.answer === letterOf(k) ? 'font-semibold text-emerald-700' : ''}>
                      {letterOf(k)}. {o}
                    </div>
                  ))}
                </div>
              )}
              {q.type !== 'mcq' && (
                <div className="mt-1 text-emerald-700">
                  {t('Đáp án')}: {q.type === 'tf' ? t(TF_OPTIONS[q.answer === 'A' ? 0 : 1]!) : q.answer}
                </div>
              )}
              {q.explanation && <div className="mt-1 text-xs text-slate-500">{q.explanation}</div>}
            </div>
          </label>
        ))}
      </div>
    </Modal>
  );
}
