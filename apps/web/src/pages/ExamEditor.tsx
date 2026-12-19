// SPDX-License-Identifier: GPL-3.0-or-later
// Soạn đề: thông tin đề, ma trận (dòng = bài/chương × mức độ × dạng câu), sinh nhiều mã đề, xem/tải đề, đáp án, đặc tả.
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Dices, FileDown, Plus, Printer, Save, Trash2 } from 'lucide-react';
import { LEVELS, QTYPES, letterOf, matchesRow, matrixSummary, schoolYearOf, variantQuestions, type ExamDto, type Level, type MatrixRow, type QType, type QuestionDto } from '@teacher/shared';
import { api, ApiError, download, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { toast } from '../lib/store.ts';
import { fmtPts, lessonInfo, lessonsOf, openPrint, unitsOf, useCatalog } from '../lib/teacher.ts';
import { LessonPicker } from '../components/LessonPicker.tsx';
import { Badge, Button, Card, Field, Input, Loading, PageHeader, Select, Tabs, cx } from '../components/ui.tsx';

interface Form {
  title: string;
  subjectId: string;
  grade: number;
  durationMin: number;
  schoolName: string;
  term: string;
  schoolYear: string;
  matrix: MatrixRow[];
  variantCount: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
}

const SCHOOL_KEY = 'tc.school';

export default function ExamEditorRoute() {
  const { id } = useParams();
  return <ExamEditor key={id} />;
}

function ExamEditor() {
  const { id } = useParams();
  const isNew = id === 'new';
  const [sp] = useSearchParams();
  const cat = useCatalog().data;
  const nav = useNavigate();
  const qc = useQueryClient();
  const exam = useQuery({
    queryKey: ['exam', id],
    queryFn: () => api.get<ExamDto>(`/exams/${id}`),
    enabled: !isNew,
  });
  const [f, setF] = useState<Form | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [shortRows, setShortRows] = useState<number[]>([]);

  useEffect(() => {
    if (f || !cat) return;
    if (!isNew && exam.data) {
      const e = exam.data;
      setF({ ...e });
    } else if (isNew) {
      const li = lessonInfo(cat, sp.get('lessonId'));
      let school = '';
      try {
        school = localStorage.getItem(SCHOOL_KEY) ?? '';
      } catch {
        /* bỏ qua */
      }
      setF({
        title: li ? t('Kiểm tra: {name}', { name: li.lesson.title }) : '',
        subjectId: li?.unit.subjectId ?? cat.subjects[0]?.id ?? '',
        grade: li?.unit.grade ?? 3,
        durationMin: li ? 20 : 40,
        schoolName: school,
        term: '',
        schoolYear: schoolYearOf(),
        matrix: li
          ? [
              {
                lessonId: li.lesson.id,
                unitId: null,
                level: 1,
                type: 'mcq',
                count: 4,
                points: 1,
              },
            ]
          : [],
        variantCount: 2,
        shuffleQuestions: true,
        shuffleOptions: true,
      });
    }
  }, [f, cat, isNew, exam.data, sp]);

  const pool = useQuery({
    queryKey: ['questions', 'pool', f?.subjectId, f?.grade],
    queryFn: () => api.get<QuestionDto[]>(`/questions?subjectId=${f!.subjectId}&grade=${f!.grade}&limit=5000`),
    enabled: !!f?.subjectId,
  });

  if (!f || !cat) return <Loading />;
  const upd = (patch: Partial<Form>) => {
    setF({ ...f, ...patch });
    setDirty(true);
  };
  const setRow = (i: number, patch: Partial<MatrixRow>) => upd({ matrix: f.matrix.map((r, k) => (k === i ? { ...r, ...patch } : r)) });
  const avail = (r: MatrixRow) => (pool.data ?? []).filter((q) => matchesRow(q, r, f.subjectId, f.grade)).length;
  const sum = matrixSummary(f.matrix);
  const e = !isNew ? exam.data : undefined;
  const generated = e?.status === 'generated' && !dirty;

  const save = async (): Promise<string | null> => {
    setBusy(true);
    try {
      try {
        localStorage.setItem(SCHOOL_KEY, f.schoolName);
      } catch {
        /* bỏ qua */
      }
      const r = isNew ? await api.post<ExamDto>('/exams', f) : await api.put<ExamDto>(`/exams/${id}`, f);
      qc.setQueryData(['exam', r.id], r);
      await qc.invalidateQueries({ queryKey: ['exams'] });
      setDirty(false);
      if (isNew) nav(`/exams/${r.id}`, { replace: true });
      else setF({ ...r });
      return r.id;
    } catch (err) {
      toast(errMsg(err), 'error');
      return null;
    } finally {
      setBusy(false);
    }
  };
  const generate = async () => {
    const eid = dirty || isNew ? await save() : id!;
    if (!eid) return;
    setBusy(true);
    setShortRows([]);
    try {
      const r = await api.post<ExamDto>(`/exams/${eid}/generate`, {});
      qc.setQueryData(['exam', eid], r);
      await qc.invalidateQueries({ queryKey: ['exams'] });
      toast(t('Đã sinh {n} mã đề', { n: r.variants.length }));
      if (isNew) nav(`/exams/${eid}`, { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'NOT_ENOUGH_QUESTIONS') setShortRows((err.details?.shortages ?? []).map((s: { rowIndex: number }) => s.rowIndex));
      toast(errMsg(err), 'error');
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!confirm(t('Xóa đề này?'))) return;
    await api.del(`/exams/${id}`);
    await qc.invalidateQueries({ queryKey: ['exams'] });
    nav('/exams');
  };
  const dl = (url: string, name: string) => download(url, name).catch((err) => toast(errMsg(err), 'error'));

  return (
    <div>
      <PageHeader
        back={
          <Link to="/exams" className="text-brand-700">
            ← {t('Đề kiểm tra')}
          </Link>
        }
        title={isNew ? t('Tạo đề kiểm tra') : f.title}
        actions={
          <>
            {!isNew && (
              <Button variant="ghost" className="text-red-600" onClick={() => void remove()}>
                <Trash2 size={16} />
              </Button>
            )}
            <Button variant="outline" loading={busy} onClick={() => void save()}>
              <Save size={16} /> {t('Lưu')}
            </Button>
            <Button data-tour="exam-generate" loading={busy} onClick={() => void generate()} disabled={!f.matrix.length}>
              <Dices size={16} /> {e?.status === 'generated' ? t('Sinh lại đề') : t('Sinh đề')}
            </Button>
          </>
        }
      />
      <Card tour="exam-info" title={t('Thông tin đề')} className="mb-4">
        <div className="grid gap-3 md:grid-cols-3">
          <Field label={t('Tên đề')} className="md:col-span-2">
            <Input value={f.title} onChange={(ev) => upd({ title: ev.target.value })} placeholder={t('Ví dụ: Kiểm tra giữa học kì I')} />
          </Field>
          <Field label={t('Thời gian làm bài (phút)')}>
            <Input type="number" min={5} value={f.durationMin} onChange={(ev) => upd({ durationMin: Number(ev.target.value) || 40 })} />
          </Field>
          <Field label={t('Tên trường')}>
            <Input value={f.schoolName} onChange={(ev) => upd({ schoolName: ev.target.value })} />
          </Field>
          <Field label={t('Kì kiểm tra')}>
            <Input value={f.term} onChange={(ev) => upd({ term: ev.target.value })} placeholder={t('cuối học kì I')} />
          </Field>
          <Field label={t('Năm học')}>
            <Input value={f.schoolYear} onChange={(ev) => upd({ schoolYear: ev.target.value })} />
          </Field>
        </div>
        <LessonPicker
          className="mt-3"
          showUnit={false}
          value={{
            subjectId: f.subjectId,
            grade: f.grade,
            unitId: null,
            lessonId: null,
          }}
          onChange={(v) =>
            upd({
              subjectId: v.subjectId,
              grade: v.grade,
              matrix: v.subjectId === f.subjectId && v.grade === f.grade ? f.matrix : [],
            })
          }
        />
        <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
          <label className="flex items-center gap-2">
            {t('Số mã đề')}
            <Input
              type="number"
              className="w-20"
              min={1}
              max={24}
              value={f.variantCount}
              onChange={(ev) =>
                upd({
                  variantCount: Math.max(1, Math.min(24, Number(ev.target.value) || 1)),
                })
              }
            />
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={f.shuffleQuestions} onChange={(ev) => upd({ shuffleQuestions: ev.target.checked })} /> {t('Đảo thứ tự câu (trong từng phần)')}
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={f.shuffleOptions} onChange={(ev) => upd({ shuffleOptions: ev.target.checked })} /> {t('Đảo thứ tự đáp án trắc nghiệm')}
          </label>
        </div>
      </Card>

      <Card
        tour="exam-matrix"
        title={t('Ma trận đề')}
        className="mb-4"
        actions={
          <>
            <Badge color="brand">{t('{n} câu', { n: sum.questions })}</Badge>
            <Badge color={sum.points === 10 ? 'emerald' : 'amber'}>{t('{n} điểm', { n: fmtPts(sum.points) })}</Badge>
            {LEVELS.map((l) => (
              <Badge key={l.id} color="teal">{`${l.short}: ${sum.points ? Math.round((sum.byLevel[l.id].points / sum.points) * 100) : 0}%`}</Badge>
            ))}
          </>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2">{t('Nội dung (chương / bài)')}</th>
                <th>{t('Mức độ')}</th>
                <th>{t('Dạng câu')}</th>
                <th className="w-20">{t('Số câu')}</th>
                <th className="w-24">{t('Điểm/câu')}</th>
                <th>{t('Có trong ngân hàng')}</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {f.matrix.map((r, i) => {
                const a = avail(r);
                return (
                  <tr key={i} className={cx(shortRows.includes(i) && 'bg-red-50')}>
                    <td className="py-1.5 pr-2">
                      <Select
                        value={r.lessonId ? `l:${r.lessonId}` : r.unitId ? `u:${r.unitId}` : ''}
                        onChange={(ev) => {
                          const v = ev.target.value;
                          setRow(i, {
                            lessonId: v.startsWith('l:') ? v.slice(2) : null,
                            unitId: v.startsWith('u:') ? v.slice(2) : null,
                          });
                        }}
                      >
                        <option value="">{t('Toàn bộ môn – lớp')}</option>
                        {unitsOf(cat, f.subjectId, f.grade).map((u) => (
                          <optgroup key={u.id} label={u.name}>
                            <option value={`u:${u.id}`}>{t('Cả chương: {name}', { name: u.name })}</option>
                            {lessonsOf(cat, u.id).map((l) => (
                              <option key={l.id} value={`l:${l.id}`}>
                                {l.title}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </Select>
                    </td>
                    <td className="pr-2">
                      <Select value={r.level} onChange={(ev) => setRow(i, { level: Number(ev.target.value) as Level })}>
                        {LEVELS.map((l) => (
                          <option key={l.id} value={l.id}>
                            {t(l.label)}
                          </option>
                        ))}
                      </Select>
                    </td>
                    <td className="pr-2">
                      <Select value={r.type} onChange={(ev) => setRow(i, { type: ev.target.value as QType })}>
                        {QTYPES.map((x) => (
                          <option key={x.id} value={x.id}>
                            {t(x.label)}
                          </option>
                        ))}
                      </Select>
                    </td>
                    <td className="pr-2">
                      <Input
                        type="number"
                        min={1}
                        value={r.count}
                        onChange={(ev) =>
                          setRow(i, {
                            count: Math.max(1, Number(ev.target.value) || 1),
                          })
                        }
                      />
                    </td>
                    <td className="pr-2">
                      <Input
                        type="number"
                        min={0}
                        step={0.25}
                        value={r.points}
                        onChange={(ev) =>
                          setRow(i, {
                            points: Math.max(0, Number(ev.target.value) || 0),
                          })
                        }
                      />
                    </td>
                    <td>
                      <Badge color={a >= r.count ? 'emerald' : 'red'}>{t('{n} câu', { n: a })}</Badge>
                    </td>
                    <td className="text-right">
                      <Button size="xs" variant="ghost" onClick={() => upd({ matrix: f.matrix.filter((_, k) => k !== i) })}>
                        ✕
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Button
          className="mt-3"
          size="sm"
          variant="outline"
          onClick={() =>
            upd({
              matrix: [
                ...f.matrix,
                f.matrix.length
                  ? { ...f.matrix[f.matrix.length - 1]!, count: 1 }
                  : {
                      lessonId: null,
                      unitId: null,
                      level: 1,
                      type: 'mcq',
                      count: 4,
                      points: 0.5,
                    },
              ],
            })
          }
        >
          <Plus size={14} /> {t('Thêm dòng ma trận')}
        </Button>
        {sum.points !== 10 && f.matrix.length > 0 && (
          <p className="mt-2 text-sm text-amber-700">
            {t('Tổng điểm đang là {n}, thang điểm thường dùng là 10.', {
              n: fmtPts(sum.points),
            })}
          </p>
        )}
      </Card>

      {!isNew && e && (
        <Card
          title={t('Xuất file')}
          className="mb-4"
          actions={
            <Button size="sm" variant="outline" onClick={() => void dl(`/exams/${e.id}/export?kind=spec`, 'ma-tran-dac-ta.docx')}>
              <FileDown size={14} /> {t('Ma trận + bản đặc tả (Word)')}
            </Button>
          }
        >
          {generated ? (
            <Variants e={e} dl={dl} />
          ) : (
            <p className="text-sm text-slate-500">{dirty ? t('Đề đã thay đổi: lưu và bấm "Sinh đề" để tạo lại các mã đề.') : t('Bấm "Sinh đề" để chọn câu từ ngân hàng theo ma trận.')}</p>
          )}
        </Card>
      )}
    </div>
  );
}

function Variants({ e, dl }: { e: ExamDto; dl: (url: string, name: string) => void }) {
  const [code, setCode] = useState(e.variants[0]!.code);
  const v = e.variants.find((x) => x.code === code) ?? e.variants[0]!;
  const qs = variantQuestions(e.items, v);
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => void dl(`/exams/${e.id}/export?kind=variant&code=${code}`, `de-${code}.docx`)}>
          <FileDown size={14} /> {t('Đề mã {code} (Word)', { code })}
        </Button>
        <Button size="sm" variant="outline" onClick={() => void dl(`/exams/${e.id}/export?kind=answers`, 'dap-an.docx')}>
          <FileDown size={14} /> {t('Đáp án, thang điểm mọi mã (Word)')}
        </Button>
        <Button size="sm" variant="outline" onClick={() => openPrint(`/print/exam/${e.id}?code=${code}`)}>
          <Printer size={14} /> {t('In / PDF mã {code}', { code })}
        </Button>
        <Button size="sm" variant="outline" onClick={() => openPrint(`/print/exam/${e.id}?answers=1`)}>
          <Printer size={14} /> {t('In đáp án')}
        </Button>
      </div>
      <Tabs
        value={code}
        onChange={setCode}
        items={e.variants.map((x) => ({
          id: x.code,
          label: t('Mã {code}', { code: x.code }),
        }))}
      />
      <ol className="space-y-3 text-sm">
        {qs.map((q) => (
          <li key={q.no}>
            <div>
              <b>{t('Câu {n}', { n: q.no })}</b> <span className="text-slate-500">({fmtPts(q.points)}đ)</span> <span className="whitespace-pre-line">{q.stem}</span>
            </div>
            {q.options.length > 0 && (
              <div className="ml-4 grid gap-x-6 sm:grid-cols-2">
                {q.options.map((o, i) => (
                  <div key={i} className={q.answer === letterOf(i) ? 'font-semibold text-emerald-700' : ''}>
                    {letterOf(i)}. {o}
                  </div>
                ))}
              </div>
            )}
            {q.options.length === 0 && q.answer && (
              <div className="ml-4 text-emerald-700">
                {t('Đáp án')}: {q.answer}
              </div>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
