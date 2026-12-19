// SPDX-License-Identifier: GPL-3.0-or-later
// Danh mục chương trình dùng chung: môn, bộ sách, chương/chủ đề, bài học (yêu cầu cần đạt, nội dung trọng tâm).
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import { GRADES, type LessonDto, type SubjectDto, type UnitDto } from '@teacher/shared';
import { api, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { toast, useApp } from '../lib/store.ts';
import { lessonsOf, unitsOf, useCatalog } from '../lib/teacher.ts';
import { Button, Card, Field, Input, Loading, Modal, PageHeader, Select, Textarea } from '../components/ui.tsx';

export default function Catalog() {
  const cat = useCatalog().data;
  const [sp] = useSearchParams();
  const focusUnit = cat?.units.find((u) => u.id === sp.get('unit'));
  const [subjectId, setSubjectId] = useState<string | null>(null);
  const [grade, setGrade] = useState<number | null>(null);
  const [unit, setUnit] = useState<UnitDto | 'new' | null>(null);
  const [lesson, setLesson] = useState<{
    l: LessonDto | null;
    unitId: string;
  } | null>(null);
  const [subject, setSubject] = useState<SubjectDto | 'new' | null>(null);
  const sid = subjectId ?? focusUnit?.subjectId ?? cat?.subjects[0]?.id ?? '';
  const g = grade ?? focusUnit?.grade ?? 3;
  const units = useMemo(() => unitsOf(cat, sid, g), [cat, sid, g]);
  if (!cat) return <Loading />;
  const book = (id: string | null) => cat.books.find((b) => b.id === id)?.name;

  return (
    <div>
      <PageHeader
        title={t('Chương trình')}
        subtitle={t('Danh mục môn, chương/chủ đề và bài học dùng chung cho cả trường. Yêu cầu cần đạt của bài được đưa vào giáo án, đề, phiếu.')}
        actions={
          <>
            <Button variant="outline" onClick={() => setSubject('new')}>
              {t('+ Thêm môn')}
            </Button>
            <Button data-tour="catalog-add-unit" onClick={() => setUnit('new')}>{t('+ Thêm chương / chủ đề')}</Button>
          </>
        }
      />
      <Card tour="catalog-filter" className="mb-4">
        <div className="flex flex-wrap items-end gap-3">
          <Field label={t('Môn')} className="w-56">
            <Select value={sid} onChange={(e) => setSubjectId(e.target.value)}>
              {cat.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('Lớp')} className="w-32">
            <Select value={g} onChange={(e) => setGrade(Number(e.target.value))}>
              {GRADES.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </Select>
          </Field>
          {sid && (
            <Button variant="ghost" size="sm" onClick={() => setSubject(cat.subjects.find((s) => s.id === sid) ?? null)}>
              <Pencil size={14} /> {t('Sửa môn')}
            </Button>
          )}
        </div>
      </Card>
      {units.length === 0 && <p className="text-sm text-slate-500">{t('Chưa có chương / chủ đề cho môn và lớp này.')}</p>}
      {units.map((u) => (
        <Card
          key={u.id}
          className={focusUnit?.id === u.id ? 'mb-4 ring-2 ring-brand-400' : 'mb-4'}
          title={
            <span>
              {u.name} {book(u.bookId) && <span className="text-xs font-normal text-slate-500">· {book(u.bookId)}</span>}
            </span>
          }
          actions={
            <>
              <Button size="xs" variant="ghost" onClick={() => setUnit(u)}>
                <Pencil size={14} />
              </Button>
              <Button size="xs" variant="outline" onClick={() => setLesson({ l: null, unitId: u.id })}>
                <Plus size={14} /> {t('Bài học')}
              </Button>
            </>
          }
        >
          {lessonsOf(cat, u.id).length === 0 ? (
            <p className="text-sm text-slate-500">{t('Chưa có bài học.')}</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {lessonsOf(cat, u.id).map((l) => (
                <li key={l.id} className="flex items-start justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <Link to={`/lesson?lessonId=${l.id}`} className="font-medium hover:text-brand-700">
                      {l.title}
                    </Link>
                    <span className="ml-2 text-xs text-slate-500">{t('{n} tiết', { n: l.periods })}</span>
                    {l.objectives && <div className="line-clamp-2 whitespace-pre-line text-xs text-slate-500">{l.objectives}</div>}
                  </div>
                  <Button size="xs" variant="ghost" onClick={() => setLesson({ l, unitId: u.id })}>
                    <Pencil size={14} />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ))}
      {subject && <SubjectDialog s={subject === 'new' ? null : subject} onClose={() => setSubject(null)} />}
      {unit && <UnitDialog u={unit === 'new' ? null : unit} subjectId={sid} grade={g} onClose={() => setUnit(null)} />}
      {lesson && <LessonDialog l={lesson.l} unitId={lesson.unitId} onClose={() => setLesson(null)} />}
    </div>
  );
}

function useSaver(onClose: () => void) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      await qc.invalidateQueries({ queryKey: ['catalog'] });
      onClose();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

function DeleteBtn({ onClick }: { onClick: () => void }) {
  const isAdmin = useApp((s) => s.isAdmin());
  if (!isAdmin) return null;
  return (
    <Button variant="ghost" className="mr-auto text-red-600" onClick={onClick}>
      {t('Xóa')}
    </Button>
  );
}

function SubjectDialog({ s, onClose }: { s: SubjectDto | null; onClose: () => void }) {
  const [f, setF] = useState({
    name: s?.name ?? '',
    code: s?.code ?? '',
    sort: s?.sort ?? 0,
  });
  const { busy, run } = useSaver(onClose);
  return (
    <Modal
      open
      onClose={onClose}
      title={s ? t('Sửa môn') : t('Thêm môn')}
      footer={
        <>
          {s && <DeleteBtn onClick={() => confirm(t('Xóa môn {name}?', { name: s.name })) && void run(() => api.del(`/catalog/subjects/${s.id}`))} />}
          <Button loading={busy} onClick={() => void run(() => (s ? api.put(`/catalog/subjects/${s.id}`, f) : api.post('/catalog/subjects', f)))}>
            {t('Lưu')}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t('Tên môn')} className="sm:col-span-2">
          <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label={t('Mã')}>
          <Input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}

function UnitDialog({ u, subjectId, grade, onClose }: { u: UnitDto | null; subjectId: string; grade: number; onClose: () => void }) {
  const cat = useCatalog().data;
  const [f, setF] = useState({
    subjectId: u?.subjectId ?? subjectId,
    grade: u?.grade ?? grade,
    bookId: u?.bookId ?? cat?.books[0]?.id ?? null,
    ord: u?.ord ?? unitsOf(cat, subjectId, grade).length + 1,
    name: u?.name ?? '',
  });
  const { busy, run } = useSaver(onClose);
  return (
    <Modal
      open
      onClose={onClose}
      title={u ? t('Sửa chương / chủ đề') : t('Thêm chương / chủ đề')}
      footer={
        <>
          {u && <DeleteBtn onClick={() => confirm(t('Xóa "{name}"?', { name: u.name })) && void run(() => api.del(`/catalog/units/${u.id}`))} />}
          <Button loading={busy} onClick={() => void run(() => (u ? api.put(`/catalog/units/${u.id}`, f) : api.post('/catalog/units', f)))}>
            {t('Lưu')}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t('Môn')}>
          <Select value={f.subjectId} onChange={(e) => setF({ ...f, subjectId: e.target.value })}>
            {cat?.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('Lớp')}>
          <Select value={f.grade} onChange={(e) => setF({ ...f, grade: Number(e.target.value) })}>
            {GRADES.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('Thứ tự')}>
          <Input type="number" min={0} value={f.ord} onChange={(e) => setF({ ...f, ord: Number(e.target.value) || 0 })} />
        </Field>
        <Field label={t('Bộ sách')} className="sm:col-span-3">
          <Select value={f.bookId ?? ''} onChange={(e) => setF({ ...f, bookId: e.target.value || null })}>
            <option value="">—</option>
            {cat?.books.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('Tên chương / chủ đề')} className="sm:col-span-3">
          <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}

function LessonDialog({ l, unitId, onClose }: { l: LessonDto | null; unitId: string; onClose: () => void }) {
  const cat = useCatalog().data;
  const [f, setF] = useState({
    unitId,
    ord: l?.ord ?? lessonsOf(cat, unitId).length + 1,
    title: l?.title ?? '',
    periods: l?.periods ?? 1,
    objectives: l?.objectives ?? '',
    content: l?.content ?? '',
  });
  const { busy, run } = useSaver(onClose);
  return (
    <Modal
      open
      onClose={onClose}
      wide
      title={l ? t('Sửa bài học') : t('Thêm bài học')}
      footer={
        <>
          {l && <DeleteBtn onClick={() => confirm(t('Xóa bài "{name}"?', { name: l.title })) && void run(() => api.del(`/catalog/lessons/${l.id}`))} />}
          <Button loading={busy} onClick={() => void run(() => (l ? api.put(`/catalog/lessons/${l.id}`, f) : api.post('/catalog/lessons', f)))}>
            {t('Lưu')}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-[1fr_100px_100px]">
        <Field label={t('Tên bài')}>
          <Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        </Field>
        <Field label={t('Thứ tự')}>
          <Input type="number" min={0} value={f.ord} onChange={(e) => setF({ ...f, ord: Number(e.target.value) || 0 })} />
        </Field>
        <Field label={t('Số tiết')}>
          <Input type="number" min={1} value={f.periods} onChange={(e) => setF({ ...f, periods: Number(e.target.value) || 1 })} />
        </Field>
      </div>
      <Field label={t('Yêu cầu cần đạt (mỗi dòng một ý)')} className="mt-3">
        <Textarea rows={4} value={f.objectives} onChange={(e) => setF({ ...f, objectives: e.target.value })} />
      </Field>
      <Field label={t('Nội dung trọng tâm / ghi chú nguồn (AI dùng khi soạn)')} hint={t('Tự viết tóm tắt, không dán nguyên văn sách giáo khoa.')} className="mt-3">
        <Textarea rows={5} value={f.content} onChange={(e) => setF({ ...f, content: e.target.value })} />
      </Field>
    </Modal>
  );
}
