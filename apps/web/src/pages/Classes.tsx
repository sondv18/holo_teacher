// SPDX-License-Identifier: GPL-3.0-or-later
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Users } from 'lucide-react';
import { GRADES, schoolYearOf, type ClassDto } from '@teacher/shared';
import { api, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { toast } from '../lib/store.ts';
import { Badge, Button, Card, Empty, Field, Input, Loading, Modal, PageHeader, Select } from '../components/ui.tsx';

export default function Classes() {
  const [archived, setArchived] = useState(false);
  const [open, setOpen] = useState(false);
  const list = useQuery({
    queryKey: ['classes', archived],
    queryFn: () => api.get<ClassDto[]>(`/classes?archived=${archived ? 1 : 0}`),
  });
  return (
    <div>
      <PageHeader
        title={t('Lớp học')}
        subtitle={t('Danh sách lớp và học sinh theo năm học. Điểm danh, nhận xét, sổ điểm sẽ có ở bản sau.')}
        actions={<Button data-tour="classes-add" onClick={() => setOpen(true)}>{t('+ Thêm lớp')}</Button>}
      />
      <label className="mb-4 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} /> {t('Hiện lớp đã lưu trữ')}
      </label>
      {!list.data ? (
        <Loading />
      ) : list.data.length === 0 ? (
        <Empty icon={<Users size={32} />} title={t('Chưa có lớp')} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.data.map((c) => (
            <Link key={c.id} to={`/classes/${c.id}`}>
              <Card className="h-full transition-shadow hover:shadow-md">
                <div className="flex items-center justify-between">
                  <div className="text-lg font-bold">{c.name}</div>
                  {c.archived && <Badge>{t('Lưu trữ')}</Badge>}
                </div>
                <div className="text-sm text-slate-500">
                  {t('Khối {n}', { n: c.grade })} · {c.schoolYear}
                </div>
                <div className="mt-2 text-sm">{t('{n} học sinh', { n: c.studentCount })}</div>
              </Card>
            </Link>
          ))}
        </div>
      )}
      {open && <ClassDialog onClose={() => setOpen(false)} />}
    </div>
  );
}

export function ClassDialog({ cls, onClose }: { cls?: ClassDto; onClose: () => void }) {
  const qc = useQueryClient();
  const nav = useNavigate();
  const [f, setF] = useState({
    name: cls?.name ?? '',
    grade: cls?.grade ?? 3,
    schoolYear: cls?.schoolYear ?? schoolYearOf(),
    note: cls?.note ?? '',
    archived: cls?.archived ?? false,
  });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const r = cls ? await api.put<ClassDto>(`/classes/${cls.id}`, f) : await api.post<ClassDto>('/classes', f);
      await qc.invalidateQueries({ queryKey: ['classes'] });
      await qc.invalidateQueries({ queryKey: ['class', r.id] });
      onClose();
      if (!cls) nav(`/classes/${r.id}`);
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
      title={cls ? t('Sửa lớp') : t('Thêm lớp')}
      footer={
        <Button loading={busy} onClick={() => void save()}>
          {t('Lưu')}
        </Button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t('Tên lớp')}>
          <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="3A" />
        </Field>
        <Field label={t('Khối')}>
          <Select value={f.grade} onChange={(e) => setF({ ...f, grade: Number(e.target.value) })}>
            {GRADES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('Năm học')}>
          <Input value={f.schoolYear} onChange={(e) => setF({ ...f, schoolYear: e.target.value })} />
        </Field>
        <Field label={t('Ghi chú')} className="sm:col-span-3">
          <Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
        </Field>
      </div>
      {cls && (
        <label className="mt-3 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={f.archived} onChange={(e) => setF({ ...f, archived: e.target.checked })} /> {t('Lưu trữ lớp (năm học đã kết thúc)')}
        </label>
      )}
    </Modal>
  );
}
