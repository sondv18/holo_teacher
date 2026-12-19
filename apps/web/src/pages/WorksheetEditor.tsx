// SPDX-License-Identifier: GPL-3.0-or-later
// Soạn phiếu bài tập: các phần (điền, nối, trắc nghiệm, tự luận), tạo từ ngân hàng câu hỏi hoặc AI, in A4.
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Database, FileDown, Plus, Printer, Save, Sparkles, Trash2 } from 'lucide-react';
import { emptyWsItem, letterOf, WS_KINDS, WS_LEVELS, type WorksheetData, type WorksheetDto, type WsItem, type WsKind, type WsLevel, type WsSection } from '@teacher/shared';
import { api, download, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { toast } from '../lib/store.ts';
import { lessonInfo, openPrint, useCatalog } from '../lib/teacher.ts';
import type { AiDone } from '../lib/ai.ts';
import { AiDialog, AiDraftBanner } from '../components/AiDialog.tsx';
import { LessonPicker, type Placement } from '../components/LessonPicker.tsx';
import { Badge, Button, Card, Field, Input, Loading, PageHeader, Select, Textarea } from '../components/ui.tsx';

interface Form {
  title: string;
  place: Placement;
  level: WsLevel;
  instructions: string;
  data: WorksheetData;
  source: 'manual' | 'bank' | 'ai';
}

export default function WorksheetEditorRoute() {
  const { id } = useParams();
  return <WorksheetEditor key={id} />;
}

function WorksheetEditor() {
  const { id } = useParams();
  const isNew = id === 'new';
  const [sp] = useSearchParams();
  const cat = useCatalog().data;
  const nav = useNavigate();
  const qc = useQueryClient();
  const existing = useQuery({
    queryKey: ['worksheet', id],
    queryFn: () => api.get<WorksheetDto>(`/worksheets/${id}`),
    enabled: !isNew,
  });
  const [f, setF] = useState<Form | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [aiOpen, setAiOpen] = useState(isNew && sp.get('ai') === '1');
  const [aiInfo, setAiInfo] = useState('');

  useEffect(() => {
    if (f || !cat) return;
    if (!isNew && existing.data) {
      const w = existing.data;
      const li = lessonInfo(cat, w.lessonId);
      setF({
        title: w.title,
        place: {
          subjectId: w.subjectId,
          grade: w.grade,
          unitId: li?.unit.id ?? null,
          lessonId: w.lessonId,
        },
        level: w.level,
        instructions: w.instructions,
        data: w.data,
        source: w.source,
      });
    } else if (isNew) {
      const li = lessonInfo(cat, sp.get('lessonId'));
      setF({
        title: li ? t('Phiếu bài tập: {name}', { name: li.lesson.title }) : '',
        place: li
          ? {
              subjectId: li.unit.subjectId,
              grade: li.unit.grade,
              unitId: li.unit.id,
              lessonId: li.lesson.id,
            }
          : {
              subjectId: cat.subjects[0]?.id ?? '',
              grade: 3,
              unitId: null,
              lessonId: null,
            },
        level: 'standard',
        instructions: '',
        data: {
          sections: [
            {
              kind: 'fill',
              title: t('Điền vào chỗ chấm'),
              items: [emptyWsItem()],
            },
          ],
        },
        source: 'manual',
      });
    }
  }, [f, cat, isNew, existing.data, sp]);

  if (!f || !cat) return <Loading />;
  const upd = (patch: Partial<Form>) => {
    setF({ ...f, ...patch });
    setDirty(true);
  };
  const setSections = (sections: WsSection[]) => upd({ data: { sections } });
  const setSec = (si: number, patch: Partial<WsSection>) => setSections(f.data.sections.map((s, k) => (k === si ? { ...s, ...patch } : s)));
  const setItem = (si: number, ii: number, patch: Partial<WsItem>) =>
    setSec(si, {
      items: f.data.sections[si]!.items.map((it, k) => (k === ii ? { ...it, ...patch } : it)),
    });
  const move = (si: number, d: number) => {
    const s = [...f.data.sections];
    const j = si + d;
    if (j < 0 || j >= s.length) return;
    [s[si], s[j]] = [s[j]!, s[si]!];
    setSections(s);
  };

  const save = async (): Promise<string | null> => {
    setBusy(true);
    try {
      const body = {
        title: f.title,
        lessonId: f.place.lessonId,
        subjectId: f.place.subjectId,
        grade: f.place.grade,
        level: f.level,
        instructions: f.instructions,
        data: f.data,
        source: f.source,
      };
      const w = isNew ? await api.post<WorksheetDto>('/worksheets', body) : await api.put<WorksheetDto>(`/worksheets/${id}`, body);
      qc.setQueryData(['worksheet', w.id], w);
      await qc.invalidateQueries({ queryKey: ['worksheets'] });
      setDirty(false);
      setAiInfo('');
      toast(t('Đã lưu phiếu'));
      if (isNew) nav(`/worksheets/${w.id}`, { replace: true });
      return w.id;
    } catch (e) {
      toast(errMsg(e), 'error');
      return null;
    } finally {
      setBusy(false);
    }
  };
  const ensureSaved = async () => (dirty || isNew ? await save() : id!);
  const fromBank = async () => {
    if (!f.place.lessonId) return toast(t('Chọn bài học trước'), 'info');
    try {
      const d = await api.get<{ title: string; data: WorksheetData }>(`/worksheets/draft-from-bank?lessonId=${f.place.lessonId}&level=${f.level}`);
      upd({ data: d.data, title: f.title || d.title, source: 'bank' });
      toast(t('Đã lấy câu hỏi từ ngân hàng'));
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  const onAi = (r: AiDone<WorksheetData>) => {
    setF({ ...f, data: r.result, source: 'ai' });
    setDirty(true);
    setAiInfo(`${r.provider} · ${r.model}`);
  };
  const remove = async () => {
    if (!confirm(t('Xóa phiếu này?'))) return;
    await api.del(`/worksheets/${id}`);
    await qc.invalidateQueries({ queryKey: ['worksheets'] });
    nav('/worksheets');
  };
  const kindInfo = (k: WsKind) => WS_KINDS.find((x) => x.id === k)!;

  return (
    <div>
      <PageHeader
        back={
          <Link to="/worksheets" className="text-brand-700">
            ← {t('Phiếu bài tập')}
          </Link>
        }
        title={isNew ? t('Tạo phiếu bài tập') : f.title}
        actions={
          <>
            <Button data-tour="ws-from-bank" variant="outline" onClick={() => void fromBank()}>
              <Database size={16} /> {t('Lấy từ ngân hàng')}
            </Button>
            <Button variant="ai" onClick={() => setAiOpen(true)}>
              <Sparkles size={16} /> {t('AI tạo phiếu')}
            </Button>
            <Button data-tour="ws-print" variant="outline" onClick={() => void ensureSaved().then((wid) => wid && openPrint(`/print/worksheet/${wid}`))}>
              <Printer size={16} /> {t('In / PDF')}
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                void ensureSaved().then((wid) => {
                  if (wid) void download(`/worksheets/${wid}/export?answers=1`, 'phieu-dap-an.docx').catch((e) => toast(errMsg(e), 'error'));
                })
              }
            >
              <FileDown size={16} /> {t('Word có đáp án')}
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                void ensureSaved().then((wid) => {
                  if (wid) void download(`/worksheets/${wid}/export`, 'phieu.docx').catch((e) => toast(errMsg(e), 'error'));
                })
              }
            >
              <FileDown size={16} /> Word
            </Button>
            <Button loading={busy} onClick={() => void save()}>
              <Save size={16} /> {t('Lưu')}
            </Button>
          </>
        }
      />
      {aiInfo && <AiDraftBanner info={aiInfo} />}
      <Card className="mb-4">
        <div className="grid gap-3 md:grid-cols-[1fr_180px]">
          <Field label={t('Tên phiếu')}>
            <Input value={f.title} onChange={(e) => upd({ title: e.target.value })} />
          </Field>
          <Field label={t('Mức phân hóa')}>
            <Select value={f.level} onChange={(e) => upd({ level: e.target.value as WsLevel })}>
              {WS_LEVELS.map((l) => (
                <option key={l.id} value={l.id}>
                  {t(l.label)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <LessonPicker className="mt-3" value={f.place} onChange={(place) => upd({ place })} />
        <Field label={t('Lời dặn cho học sinh (không bắt buộc)')} className="mt-3">
          <Input value={f.instructions} onChange={(e) => upd({ instructions: e.target.value })} />
        </Field>
      </Card>

      {f.data.sections.map((s, si) => (
        <Card
          key={si}
          className="mb-4"
          title={
            <span className="flex items-center gap-2">
              <Badge color="brand">{t('Bài {n}', { n: si + 1 })}</Badge> {t(kindInfo(s.kind).label)}
            </span>
          }
          actions={
            <>
              <Button size="xs" variant="ghost" onClick={() => move(si, -1)}>
                <ArrowUp size={14} />
              </Button>
              <Button size="xs" variant="ghost" onClick={() => move(si, 1)}>
                <ArrowDown size={14} />
              </Button>
              <Button size="xs" variant="ghost" className="text-red-600" onClick={() => setSections(f.data.sections.filter((_, k) => k !== si))}>
                <Trash2 size={14} />
              </Button>
            </>
          }
        >
          <Input className="mb-1" value={s.title} onChange={(e) => setSec(si, { title: e.target.value })} placeholder={t('Lệnh đề cho học sinh')} />
          <p className="mb-3 text-xs text-slate-500">{t(kindInfo(s.kind).hint)}</p>
          <div className="space-y-2">
            {s.items.map((it, ii) => (
              <div key={ii} className="flex items-start gap-2">
                <span className="mt-2 w-6 text-right text-sm text-slate-500">{ii + 1})</span>
                <div className="flex-1">
                  {s.kind === 'fill' && <Input value={it.text} onChange={(e) => setItem(si, ii, { text: e.target.value })} placeholder="3 × 4 = [12]" />}
                  {s.kind === 'match' && (
                    <div className="grid grid-cols-2 gap-2">
                      <Input value={it.text} onChange={(e) => setItem(si, ii, { text: e.target.value })} placeholder={t('Cột trái')} />
                      <Input value={it.right} onChange={(e) => setItem(si, ii, { right: e.target.value })} placeholder={t('Cột phải (đáp án đúng)')} />
                    </div>
                  )}
                  {s.kind === 'mcq' && (
                    <div className="space-y-1">
                      <Input value={it.text} onChange={(e) => setItem(si, ii, { text: e.target.value })} placeholder={t('Câu hỏi')} />
                      <div className="grid gap-1 sm:grid-cols-2">
                        {(it.options.length ? it.options : ['', '', '', '']).map((o, k) => (
                          <label key={k} className="flex items-center gap-1 text-sm">
                            <input
                              type="radio"
                              checked={it.answer === letterOf(k)}
                              onChange={() =>
                                setItem(si, ii, {
                                  answer: letterOf(k),
                                  options: it.options.length ? it.options : ['', '', '', ''],
                                })
                              }
                            />
                            {letterOf(k)}.
                            <Input
                              className="h-8"
                              value={o}
                              onChange={(e) => {
                                const opts = it.options.length ? [...it.options] : ['', '', '', ''];
                                opts[k] = e.target.value;
                                setItem(si, ii, { options: opts });
                              }}
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                  )}
                  {s.kind === 'essay' && (
                    <div className="grid gap-2 md:grid-cols-[1fr_1fr_90px]">
                      <Textarea rows={2} value={it.text} onChange={(e) => setItem(si, ii, { text: e.target.value })} placeholder={t('Đề bài')} />
                      <Textarea rows={2} value={it.answer} onChange={(e) => setItem(si, ii, { answer: e.target.value })} placeholder={t('Gợi ý đáp án (chỉ in ở bản đáp án)')} />
                      <label className="text-xs text-slate-500">
                        {t('Số dòng kẻ')}
                        <Input
                          type="number"
                          min={0}
                          max={30}
                          value={it.lines}
                          onChange={(e) =>
                            setItem(si, ii, {
                              lines: Number(e.target.value) || 0,
                            })
                          }
                        />
                      </label>
                    </div>
                  )}
                </div>
                <Button size="xs" variant="ghost" className="mt-1" onClick={() => setSec(si, { items: s.items.filter((_, k) => k !== ii) })}>
                  ✕
                </Button>
              </div>
            ))}
          </div>
          <Button className="mt-2" size="xs" variant="outline" onClick={() => setSec(si, { items: [...s.items, emptyWsItem()] })}>
            <Plus size={12} /> {t('Thêm câu')}
          </Button>
        </Card>
      ))}
      <div data-tour="ws-sections" className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-sm text-slate-500">{t('Thêm phần:')}</span>
        {WS_KINDS.map((k) => (
          <Button key={k.id} size="sm" variant="outline" onClick={() => setSections([...f.data.sections, { kind: k.id, title: t(k.label), items: [emptyWsItem()] }])}>
            <Plus size={14} /> {t(k.label)}
          </Button>
        ))}
      </div>
      <div className="flex justify-between">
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
      <AiDialog<WorksheetData>
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        title={t('AI tạo phiếu bài tập')}
        base={{
          task: 'worksheet',
          lessonId: f.place.lessonId,
          subjectId: f.place.subjectId,
          grade: f.place.grade,
          title: f.title,
          wsLevel: f.level,
          count: 5,
          wsKinds: ['fill', 'match', 'mcq'],
        }}
        onResult={onAi}
      />
    </div>
  );
}
