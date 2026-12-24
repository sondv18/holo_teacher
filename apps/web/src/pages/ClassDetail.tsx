// SPDX-License-Identifier: GPL-3.0-or-later
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Dices, Pencil, Trash2, Upload } from 'lucide-react';
import { classAvatars, type ClassDto, type StudentDto } from '@teacher/shared';
import { Avatar, AvatarPicker } from '../components/Avatar.tsx';
import { api, download, errMsg } from '../lib/api.ts';
import { t, viDates } from '../lib/i18n.ts';
import { toast } from '../lib/store.ts';
import { fileToBase64 } from '../lib/teacher.ts';
import { Badge, Button, Card, Field, Input, Loading, Modal, PageHeader, Select, cx } from '../components/ui.tsx';
import { ClassDialog } from './Classes.tsx';

type ClassFull = ClassDto & { students: StudentDto[] };
const GENDER: Record<string, string> = { M: 'Nam', F: 'Nữ', '': '' };

export default function ClassDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const c = useQuery({
    queryKey: ['class', id],
    queryFn: () => api.get<ClassFull>(`/classes/${id}`),
  });
  const [edit, setEdit] = useState(false);
  const [student, setStudent] = useState<StudentDto | 'new' | null>(null);
  const [imp, setImp] = useState(false);
  const avatars = useMemo(() => classAvatars(c.data?.students ?? []), [c.data?.students]);
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ['class', id] }), qc.invalidateQueries({ queryKey: ['classes'] })]);
  if (!c.data) return <Loading />;
  const cls = c.data;
  const remove = async () => {
    if (!confirm(t('Xóa lớp {name} và toàn bộ danh sách học sinh?', { name: cls.name }))) return;
    try {
      await api.del(`/classes/${cls.id}`);
      await qc.invalidateQueries({ queryKey: ['classes'] });
      nav('/classes');
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  return (
    <div>
      <PageHeader
        back={
          <Link to="/classes" className="text-brand-700">
            ← {t('Lớp học')}
          </Link>
        }
        title={t('Lớp {name}', { name: cls.name })}
        subtitle={`${t('Khối {n}', { n: cls.grade })} · ${cls.schoolYear}${cls.note ? ` · ${cls.note}` : ''}`}
        actions={
          <>
            <Button variant="ghost" className="text-red-600" onClick={() => void remove()}>
              <Trash2 size={16} />
            </Button>
            <Button variant="outline" onClick={() => setEdit(true)}>
              <Pencil size={16} /> {t('Sửa lớp')}
            </Button>
            <Button variant="outline" onClick={() => setImp(true)}>
              <Upload size={16} /> {t('Nhập từ Excel')}
            </Button>
            <Button onClick={() => setStudent('new')}>{t('+ Thêm học sinh')}</Button>
            <Link to={`/classes/${cls.id}/call`}>
              <Button variant="ai" disabled={!cls.students.length}>
                <Dices size={16} /> {t('Gọi lên bảng')}
              </Button>
            </Link>
          </>
        }
      />
      <Card title={t('{n} học sinh', { n: cls.students.length })}>
        {cls.students.length === 0 ? (
          <p className="text-sm text-slate-500">{t('Chưa có học sinh. Thêm từng em hoặc nhập danh sách từ file Excel.')}</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2">{t('Mã')}</th>
                <th>{t('Họ và tên')}</th>
                <th>{t('Giới tính')}</th>
                <th>{t('Ngày sinh')}</th>
                <th className="hidden md:table-cell">{t('Phụ huynh')}</th>
                <th className="hidden md:table-cell">{t('Điện thoại')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cls.students.map((s) => (
                <tr key={s.id} className="cursor-pointer hover:bg-slate-50" onClick={() => setStudent(s)}>
                  <td className="py-2 text-slate-500">{s.code}</td>
                  <td className="font-medium">
                    <span className="flex items-center gap-2">
                      <Avatar v={avatars.get(s.id) ?? ''} size={26} />
                      {s.fullName}
                    </span>
                  </td>
                  <td>{t(GENDER[s.gender] ?? '')}</td>
                  <td>{s.birthDate ? s.birthDate.split('-').reverse().join('/') : ''}</td>
                  <td className="hidden md:table-cell">{s.parentName}</td>
                  <td className="hidden md:table-cell">{s.parentPhone}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      <p className="mt-3 text-xs text-slate-500">{t('Thông tin học sinh là dữ liệu cá nhân: chỉ nhập những gì cần cho việc dạy học. HOLO Teacher không gửi danh sách học sinh cho AI.')}</p>
      {edit && <ClassDialog cls={cls} onClose={() => setEdit(false)} />}
      {student && <StudentDialog classId={cls.id} s={student === 'new' ? null : student} auto={student === 'new' ? '🐣' : (avatars.get(student.id) ?? '')} onClose={() => setStudent(null)} onDone={() => void refresh()} />}
      {imp && <ImportStudents classId={cls.id} onClose={() => setImp(false)} onDone={() => void refresh()} />}
    </div>
  );
}

function StudentDialog({ classId, s, auto, onClose, onDone }: { classId: string; s: StudentDto | null; auto: string; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({
    fullName: s?.fullName ?? '',
    gender: s?.gender ?? '',
    birthDate: s?.birthDate ?? '',
    parentName: s?.parentName ?? '',
    parentPhone: s?.parentPhone ?? '',
    note: s?.note ?? '',
    avatar: s?.avatar ?? '',
  });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      if (s) await api.put(`/classes/${classId}/students/${s.id}`, f);
      else await api.post(`/classes/${classId}/students`, f);
      onDone();
      onClose();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  const del = async () => {
    if (!s || !confirm(t('Xóa học sinh {name} khỏi lớp?', { name: s.fullName }))) return;
    await api.del(`/classes/${classId}/students/${s.id}`);
    onDone();
    onClose();
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={s ? t('Sửa học sinh') : t('Thêm học sinh')}
      footer={
        <>
          {s && (
            <Button variant="ghost" className="mr-auto text-red-600" onClick={() => void del()}>
              <Trash2 size={16} /> {t('Xóa')}
            </Button>
          )}
          <Button loading={busy} onClick={() => void save()}>
            {t('Lưu')}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('Họ và tên')} className="sm:col-span-2">
          <Input value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} />
        </Field>
        <Field label={t('Giới tính')}>
          <Select value={f.gender} onChange={(e) => setF({ ...f, gender: e.target.value as '' | 'M' | 'F' })}>
            <option value="">—</option>
            <option value="M">{t('Nam')}</option>
            <option value="F">{t('Nữ')}</option>
          </Select>
        </Field>
        <Field label={t('Ngày sinh')}>
          <Input type="date" value={f.birthDate} onChange={(e) => setF({ ...f, birthDate: e.target.value })} />
        </Field>
        <Field label={t('Phụ huynh')}>
          <Input value={f.parentName} onChange={(e) => setF({ ...f, parentName: e.target.value })} />
        </Field>
        <Field label={t('Điện thoại')}>
          <Input value={f.parentPhone} onChange={(e) => setF({ ...f, parentPhone: e.target.value })} />
        </Field>
        <Field label={t('Ghi chú')} className="sm:col-span-2">
          <Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
        </Field>
        <Field label={t('Ảnh đại diện (dùng trong trò chơi gọi lên bảng)')} className="sm:col-span-2">
          <AvatarPicker value={f.avatar} auto={auto} onChange={(v) => setF({ ...f, avatar: v })} />
        </Field>
      </div>
    </Modal>
  );
}

interface ImportResult {
  created: number;
  skipped: number;
  errors: { ref: string; message: string }[];
  students: {
    ref: string;
    fullName: string;
    gender: string;
    birthDate: string;
    parentName: string;
    parentPhone: string;
    duplicate: boolean;
  }[];
}

function ImportStudents({ classId, onClose, onDone }: { classId: string; onClose: () => void; onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [pv, setPv] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (commit: boolean) => {
    if (!file) return;
    setBusy(true);
    try {
      const r = await api.post<ImportResult>(`/classes/${classId}/import`, {
        dataBase64: await fileToBase64(file),
        commit,
      });
      setPv(r);
      if (commit) {
        toast(t('Đã thêm {n} học sinh', { n: r.created }));
        onDone();
        onClose();
      }
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  const fresh = pv ? pv.students.filter((s) => !s.duplicate).length : 0;
  return (
    <Modal
      open
      onClose={onClose}
      title={t('Nhập học sinh từ Excel')}
      wide
      footer={
        <>
          <Button variant="outline" loading={busy} disabled={!file} onClick={() => void run(false)}>
            {t('Xem trước')}
          </Button>
          <Button loading={busy} disabled={!fresh} onClick={() => void run(true)}>
            {t('Thêm {n} học sinh', { n: fresh })}
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-slate-600">
        {t('Dòng 1 là tiêu đề cột: Họ và tên, Giới tính, Ngày sinh, Phụ huynh, Điện thoại, Ghi chú. Học sinh trùng họ tên và ngày sinh sẽ được bỏ qua.')}{' '}
        <button className="text-brand-700 underline" onClick={() => void download('/students-template.xlsx', 'mau-danh-sach-hoc-sinh.xlsx')}>
          {t('Tải file mẫu')}
        </button>
      </p>
      <input type="file" accept=".xlsx" onChange={(e) => (setFile(e.target.files?.[0] ?? null), setPv(null))} />
      {pv && (
        <div className="mt-4 space-y-2 text-sm">
          {pv.errors.map((e, i) => (
            <div key={i} className="rounded bg-red-50 px-2 py-1 text-red-700">
              {e.ref}: {e.message}
            </div>
          ))}
          <table className="w-full text-xs">
            <tbody className="divide-y divide-slate-100">
              {pv.students.map((s, i) => (
                <tr key={i} className={cx(s.duplicate && 'text-slate-400 line-through')}>
                  <td className="p-1.5">{s.ref}</td>
                  <td className="p-1.5 font-medium">{s.fullName}</td>
                  <td className="p-1.5">{t(GENDER[s.gender] ?? '')}</td>
                  <td className="p-1.5">{viDates(s.birthDate)}</td>
                  <td className="p-1.5">{s.parentName}</td>
                  <td className="p-1.5">{s.parentPhone}</td>
                  <td className="p-1.5">{s.duplicate && <Badge color="amber">{t('Đã có')}</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
