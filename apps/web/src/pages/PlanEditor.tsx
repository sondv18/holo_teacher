// SPDX-License-Identifier: GPL-3.0-or-later
// Soạn giáo án theo mẫu 4 hoạt động (khởi động, khám phá, luyện tập, vận dụng).
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileDown, Printer, Save, Sparkles, Trash2 } from 'lucide-react';
import { ACTIVITY_KINDS, type PlanData, type PlanDto } from '@teacher/shared';
import { api, download, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { toast } from '../lib/store.ts';
import { lessonInfo, openPrint, useCatalog } from '../lib/teacher.ts';
import type { AiDone } from '../lib/ai.ts';
import { AiDialog, AiDraftBanner } from '../components/AiDialog.tsx';
import { LessonPicker, type Placement } from '../components/LessonPicker.tsx';
import { Badge, Button, Card, Field, Input, Loading, Modal, PageHeader, Textarea, cx } from '../components/ui.tsx';

interface Form {
  title: string;
  place: Placement;
  durationMin: number;
  data: PlanData;
  source: 'manual' | 'template' | 'ai';
  aiModel: string | null;
}

export default function PlanEditorRoute() {
  const { id } = useParams();
  return <PlanEditor key={id} />;
}

function PlanEditor() {
  const { id } = useParams();
  const isNew = id === 'new';
  const [sp] = useSearchParams();
  const cat = useCatalog().data;
  const nav = useNavigate();
  const qc = useQueryClient();
  const lessonParam = sp.get('lessonId');
  const existing = useQuery({
    queryKey: ['plan', id],
    queryFn: () => api.get<PlanDto>(`/plans/${id}`),
    enabled: !isNew,
  });
  const draft = useQuery({
    queryKey: ['plan-draft', lessonParam],
    queryFn: () =>
      api.get<{
        title: string;
        data: PlanData;
        subjectId?: string;
        grade?: number;
      }>(`/plans/draft${lessonParam ? `?lessonId=${lessonParam}` : ''}`),
    enabled: isNew,
  });
  const [f, setF] = useState<Form | null>(null);
  const [dirty, setDirty] = useState(false);
  const [aiOpen, setAiOpen] = useState(isNew && sp.get('ai') === '1');
  const [aiInfo, setAiInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [tplOpen, setTplOpen] = useState(false);

  useEffect(() => {
    if (f) return;
    if (!isNew && existing.data) {
      const p = existing.data;
      const li = lessonInfo(cat, p.lessonId);
      setF({
        title: p.title,
        place: {
          subjectId: p.subjectId,
          grade: p.grade,
          unitId: li?.unit.id ?? null,
          lessonId: p.lessonId,
        },
        durationMin: p.durationMin,
        data: p.data,
        source: p.source,
        aiModel: p.aiModel,
      });
    }
    if (isNew && draft.data && cat) {
      const d = draft.data;
      const li = lessonInfo(cat, lessonParam);
      setF({
        title: d.title,
        place: {
          subjectId: d.subjectId ?? cat.subjects[0]?.id ?? '',
          grade: d.grade ?? 3,
          unitId: li?.unit.id ?? null,
          lessonId: lessonParam,
        },
        durationMin: 35,
        data: d.data,
        source: 'template',
        aiModel: null,
      });
    }
  }, [f, isNew, existing.data, draft.data, cat, lessonParam]);

  if (!f || !cat) return <Loading />;
  const upd = (patch: Partial<Form>) => {
    setF({ ...f, ...patch });
    setDirty(true);
  };
  const updData = (patch: Partial<PlanData>) => upd({ data: { ...f.data, ...patch } });
  const sum = f.data.activities.reduce((a, b) => a + b.minutes, 0);
  const setPlace = (place: Placement) => {
    const li = lessonInfo(cat, place.lessonId);
    // Chọn bài mới: lấy tên bài, điền yêu cầu cần đạt nếu đang trống
    upd({
      place,
      title: li && (!f.title || f.title === lessonInfo(cat, f.place.lessonId)?.lesson.title) ? li.lesson.title : f.title,
      data: li && !f.data.objectives ? { ...f.data, objectives: li.lesson.objectives } : f.data,
    });
  };

  const save = async (): Promise<string | null> => {
    setBusy(true);
    try {
      const body = {
        title: f.title,
        lessonId: f.place.lessonId,
        subjectId: f.place.subjectId,
        grade: f.place.grade,
        durationMin: f.durationMin,
        data: f.data,
        source: f.source,
        aiModel: f.aiModel,
      };
      const p = isNew ? await api.post<PlanDto>('/plans', body) : await api.put<PlanDto>(`/plans/${id}`, body);
      await qc.invalidateQueries({ queryKey: ['plans'] });
      qc.setQueryData(['plan', p.id], p);
      setDirty(false);
      setAiInfo('');
      toast(t('Đã lưu giáo án'));
      if (isNew) nav(`/plans/${p.id}`, { replace: true });
      return p.id;
    } catch (e) {
      toast(errMsg(e), 'error');
      return null;
    } finally {
      setBusy(false);
    }
  };
  const ensureSaved = async () => (dirty || isNew ? await save() : id!);
  const onAi = (r: AiDone<PlanData>) => {
    setF({
      ...f,
      data: {
        ...r.result,
        objectives: r.result.objectives || f.data.objectives,
      },
      source: 'ai',
      aiModel: r.model,
    });
    setDirty(true);
    setAiInfo(`${r.provider} · ${r.model}`);
  };
  const remove = async () => {
    if (!confirm(t('Xóa giáo án này?'))) return;
    await api.del(`/plans/${id}`);
    await qc.invalidateQueries({ queryKey: ['plans'] });
    nav('/plans');
  };
  const isTemplate = existing.data?.isTemplate;

  return (
    <div>
      <PageHeader
        back={
          <Link to="/plans" className="text-brand-700">
            ← {t('Giáo án')}
          </Link>
        }
        title={isNew ? t('Soạn giáo án') : isTemplate ? t('Mẫu: {name}', { name: existing.data?.templateName ?? '' }) : f.title || t('Giáo án')}
        actions={
          <>
            <Button data-tour="plan-ai" variant="ai" onClick={() => setAiOpen(true)}>
              <Sparkles size={16} /> {t('AI soạn')}
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                void ensureSaved().then((pid) => {
                  if (pid) void download(`/plans/${pid}/export`, 'giao-an.docx').catch((e) => toast(errMsg(e), 'error'));
                })
              }
            >
              <FileDown size={16} /> Word
            </Button>
            <Button data-tour="plan-print" variant="outline" onClick={() => void ensureSaved().then((pid) => pid && openPrint(`/print/plan/${pid}`))}>
              <Printer size={16} /> {t('In / PDF')}
            </Button>
            {!isNew && !isTemplate && (
              <Button variant="outline" onClick={() => setTplOpen(true)}>
                {t('Lưu làm mẫu')}
              </Button>
            )}
            <Button loading={busy} onClick={() => void save()}>
              <Save size={16} /> {t('Lưu')}
            </Button>
          </>
        }
      />
      {aiInfo && <AiDraftBanner info={aiInfo} />}
      <Card className="mb-4">
        <div className="grid gap-3 md:grid-cols-[1fr_160px]">
          <Field label={t('Tên bài dạy')}>
            <Input value={f.title} onChange={(e) => upd({ title: e.target.value })} />
          </Field>
          <Field label={t('Thời lượng (phút)')}>
            <Input type="number" min={5} max={300} value={f.durationMin} onChange={(e) => upd({ durationMin: Number(e.target.value) || 35 })} />
          </Field>
        </div>
        <LessonPicker className="mt-3" value={f.place} onChange={setPlace} />
      </Card>
      <Card title={t('I. Yêu cầu cần đạt')} className="mb-4">
        <div className="grid gap-3 lg:grid-cols-3">
          <Field label={t('Kiến thức, kĩ năng')}>
            <Textarea rows={5} value={f.data.objectives} onChange={(e) => updData({ objectives: e.target.value })} />
          </Field>
          <Field label={t('Năng lực')}>
            <Textarea rows={5} value={f.data.competencies} onChange={(e) => updData({ competencies: e.target.value })} />
          </Field>
          <Field label={t('Phẩm chất')}>
            <Textarea rows={5} value={f.data.qualities} onChange={(e) => updData({ qualities: e.target.value })} />
          </Field>
        </div>
      </Card>
      <Card title={t('II. Đồ dùng dạy học')} className="mb-4">
        <div className="grid gap-3 md:grid-cols-2">
          <Field label={t('Giáo viên')}>
            <Textarea rows={2} value={f.data.teacherMaterials} onChange={(e) => updData({ teacherMaterials: e.target.value })} />
          </Field>
          <Field label={t('Học sinh')}>
            <Textarea rows={2} value={f.data.studentMaterials} onChange={(e) => updData({ studentMaterials: e.target.value })} />
          </Field>
        </div>
      </Card>
      <Card
        tour="plan-activities"
        title={t('III. Các hoạt động dạy học chủ yếu')}
        className="mb-4"
        actions={<Badge color={sum === f.durationMin ? 'emerald' : 'red'}>{t('Tổng {a}/{b} phút', { a: sum, b: f.durationMin })}</Badge>}
      >
        <div className="space-y-4">
          {f.data.activities.map((a, i) => {
            const setA = (patch: Partial<typeof a>) =>
              updData({
                activities: f.data.activities.map((x, k) => (k === i ? { ...x, ...patch } : x)),
              });
            return (
              <div key={i} className="rounded-lg border border-slate-200 p-3">
                <div className="mb-2 flex flex-wrap items-end gap-3">
                  <Badge color="brand">{`${i + 1}. ${t(ACTIVITY_KINDS.find((k) => k.id === a.kind)?.label ?? '')}`}</Badge>
                  <Input className="max-w-md flex-1" value={a.title} onChange={(e) => setA({ title: e.target.value })} placeholder={t('Tên hoạt động')} />
                  <label className="flex items-center gap-1 text-sm">
                    <Input
                      type="number"
                      className="w-20"
                      min={0}
                      value={a.minutes}
                      onChange={(e) =>
                        setA({
                          minutes: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                    />{' '}
                    {t('phút')}
                  </label>
                </div>
                <Input className="mb-2" value={a.goal} onChange={(e) => setA({ goal: e.target.value })} placeholder={t('Mục tiêu của hoạt động')} />
                <div className="grid gap-2 md:grid-cols-2">
                  <Field label={t('Hoạt động của giáo viên')}>
                    <Textarea rows={6} value={a.teacher} onChange={(e) => setA({ teacher: e.target.value })} />
                  </Field>
                  <Field label={t('Hoạt động của học sinh')}>
                    <Textarea rows={6} value={a.students} onChange={(e) => setA({ students: e.target.value })} />
                  </Field>
                </div>
              </div>
            );
          })}
        </div>
      </Card>
      <Card title={t('IV. Điều chỉnh sau bài dạy')} className="mb-4">
        <Textarea rows={3} value={f.data.adjustment} onChange={(e) => updData({ adjustment: e.target.value })} />
      </Card>
      <div className={cx('flex flex-wrap justify-between gap-2')}>
        {!isNew ? (
          <Button variant="ghost" className="text-red-600" onClick={() => void remove()}>
            <Trash2 size={16} /> {t('Xóa')}
          </Button>
        ) : (
          <span />
        )}
        <div className="flex flex-wrap gap-2">
          {!isNew && !isTemplate && (
            <Link to={`/slides/new?planId=${id}`}>
              <Button variant="outline">{t('Tạo slide từ giáo án →')}</Button>
            </Link>
          )}
          {f.place.lessonId && (
            <Link to={`/worksheets/new?lessonId=${f.place.lessonId}`}>
              <Button variant="outline">{t('Tiếp: tạo phiếu bài tập →')}</Button>
            </Link>
          )}
          <Button loading={busy} onClick={() => void save()}>
            <Save size={16} /> {t('Lưu')}
          </Button>
        </div>
      </div>
      <AiDialog<PlanData>
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        title={t('AI soạn giáo án')}
        base={{
          task: 'lesson_plan',
          lessonId: f.place.lessonId,
          subjectId: f.place.subjectId,
          grade: f.place.grade,
          title: f.title,
          durationMin: f.durationMin,
        }}
        onResult={onAi}
      />
      {tplOpen && <TemplateDialog planId={id!} defaultName={f.title} onClose={() => setTplOpen(false)} />}
    </div>
  );
}

function TemplateDialog({ planId, defaultName, onClose }: { planId: string; defaultName: string; onClose: () => void }) {
  const [name, setName] = useState(defaultName);
  const qc = useQueryClient();
  const go = async () => {
    try {
      await api.post(`/plans/${planId}/template`, { name });
      await qc.invalidateQueries({ queryKey: ['plans'] });
      toast(t('Đã lưu mẫu. Xem ở tab "Mẫu đã lưu".'));
      onClose();
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  return (
    <Modal open onClose={onClose} title={t('Lưu làm mẫu')} footer={<Button onClick={() => void go()}>{t('Lưu mẫu')}</Button>}>
      <Field label={t('Tên mẫu')} hint={t('Mẫu là bản sao riêng; sửa mẫu không ảnh hưởng giáo án này.')}>
        <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </Field>
    </Modal>
  );
}
