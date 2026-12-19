// SPDX-License-Identifier: GPL-3.0-or-later
// Kho học liệu cá nhân: tải lên, phân loại theo môn/lớp/năm học/loại, tìm kiếm, tải về.
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FolderOpen, Trash2, Upload } from 'lucide-react';
import { GRADES, LIBRARY_KINDS, LIBRARY_MAX_BYTES, schoolYearOf, type LibraryFileDto, type LibraryKind } from '@teacher/shared';
import { api, download, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtDateTime } from '../lib/format.ts';
import { toast } from '../lib/store.ts';
import { fileToBase64, fmtSize, subjectName, useCatalog } from '../lib/teacher.ts';
import { Badge, Button, Card, Empty, Field, Input, Loading, Modal, PageHeader, Select, Textarea } from '../components/ui.tsx';

interface Meta {
  name: string;
  kind: LibraryKind;
  subjectId: string | null;
  grade: number | null;
  schoolYear: string;
  tags: string;
  note: string;
}

function guessKind(f: File): LibraryKind {
  if (f.type.startsWith('image/')) return 'image';
  if (f.type.startsWith('video/') || f.type.startsWith('audio/')) return 'video';
  return 'other';
}

export default function LibraryPage() {
  const cat = useCatalog().data;
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [grade, setGrade] = useState('');
  const [edit, setEdit] = useState<LibraryFileDto | 'new' | null>(null);
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (kind) params.set('kind', kind);
  if (subjectId) params.set('subjectId', subjectId);
  if (grade) params.set('grade', grade);
  const list = useQuery({
    queryKey: ['library', params.toString()],
    queryFn: () => api.get<LibraryFileDto[]>(`/library?${params}`),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['library'] });

  return (
    <div>
      <PageHeader
        title={t('Kho học liệu')}
        subtitle={t('Lưu tài liệu của riêng bạn trên máy chủ HOLO Teacher; chỉ bạn (và quản trị) xem được.')}
        actions={
          <Button data-tour="library-upload" onClick={() => setEdit('new')}>
            <Upload size={16} /> {t('Tải lên')}
          </Button>
        }
      />
      <Card tour="library-filter" className="mb-4">
        <div className="flex flex-wrap gap-3">
          <Input className="max-w-xs" placeholder={t('Tìm theo tên, thẻ, ghi chú, nội dung…')} value={q} onChange={(e) => setQ(e.target.value)} />
          <Select className="w-52" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">{t('Mọi loại')}</option>
            {LIBRARY_KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {t(k.label)}
              </option>
            ))}
          </Select>
          <Select className="w-40" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
            <option value="">{t('Mọi môn')}</option>
            {cat?.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
          <Select className="w-32" value={grade} onChange={(e) => setGrade(e.target.value)}>
            <option value="">{t('Mọi lớp')}</option>
            {GRADES.map((g) => (
              <option key={g} value={g}>
                {t('Lớp {n}', { n: g })}
              </option>
            ))}
          </Select>
        </div>
      </Card>
      {!list.data ? (
        <Loading />
      ) : list.data.length === 0 ? (
        <Empty icon={<FolderOpen size={32} />} title={t('Chưa có tài liệu')}>
          {t('Tải lên giáo án cũ, đề cũ, hình ảnh… (tối đa 20 MB mỗi file). File Word/Excel/văn bản được đọc nội dung để tìm kiếm.')}
        </Empty>
      ) : (
        <Card>
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2">{t('Tên')}</th>
                <th>{t('Loại')}</th>
                <th>{t('Môn – lớp')}</th>
                <th className="hidden md:table-cell">{t('Năm học')}</th>
                <th>{t('Dung lượng')}</th>
                <th className="hidden lg:table-cell">{t('Tải lên')}</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.data.map((f) => (
                <tr key={f.id}>
                  <td className="py-2">
                    <button className="text-left font-medium hover:text-brand-700" onClick={() => setEdit(f)}>
                      {f.name}
                    </button>
                    {f.tags && (
                      <div className="mt-0.5 flex flex-wrap gap-1">
                        {f.tags
                          .split(/[,;]/)
                          .map((x) => x.trim())
                          .filter(Boolean)
                          .map((x) => (
                            <Badge key={x}>{x}</Badge>
                          ))}
                      </div>
                    )}
                  </td>
                  <td>{t(LIBRARY_KINDS.find((k) => k.id === f.kind)?.label ?? '')}</td>
                  <td>
                    {subjectName(cat, f.subjectId)} {f.grade ?? ''}
                  </td>
                  <td className="hidden md:table-cell">{f.schoolYear}</td>
                  <td>{fmtSize(f.size)}</td>
                  <td className="hidden text-slate-500 lg:table-cell">{fmtDateTime(f.createdAt)}</td>
                  <td className="text-right">
                    <Button size="xs" variant="outline" onClick={() => void download(`/library/${f.id}/download`, f.name).catch((e) => toast(errMsg(e), 'error'))}>
                      <Download size={14} />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {edit && <FileDialog file={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onDone={() => void refresh()} />}
    </div>
  );
}

function FileDialog({ file, onClose, onDone }: { file: LibraryFileDto | null; onClose: () => void; onDone: () => void }) {
  const cat = useCatalog().data;
  const [blob, setBlob] = useState<File | null>(null);
  const [m, setM] = useState<Meta>(
    file
      ? {
          name: file.name,
          kind: file.kind,
          subjectId: file.subjectId,
          grade: file.grade,
          schoolYear: file.schoolYear,
          tags: file.tags,
          note: file.note,
        }
      : {
          name: '',
          kind: 'other',
          subjectId: null,
          grade: null,
          schoolYear: schoolYearOf(),
          tags: '',
          note: '',
        },
  );
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      if (file) await api.put(`/library/${file.id}`, m);
      else {
        if (!blob) return toast(t('Chọn file'), 'info');
        if (blob.size > LIBRARY_MAX_BYTES) return toast(t('File vượt quá 20 MB'), 'error');
        await api.post('/library', {
          ...m,
          mime: blob.type || 'application/octet-stream',
          dataBase64: await fileToBase64(blob),
        });
      }
      toast(t('Đã lưu'));
      onDone();
      onClose();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  const del = async () => {
    if (!file || !confirm(t('Xóa tài liệu "{name}"?', { name: file.name }))) return;
    await api.del(`/library/${file.id}`);
    onDone();
    onClose();
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={file ? t('Thông tin tài liệu') : t('Tải lên tài liệu')}
      footer={
        <>
          {file && (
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
      {!file && (
        <input
          type="file"
          className="mb-3"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            setBlob(f);
            if (f)
              setM({
                ...m,
                name: m.name || f.name,
                kind: m.kind === 'other' ? guessKind(f) : m.kind,
              });
          }}
        />
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('Tên')} className="sm:col-span-2">
          <Input value={m.name} onChange={(e) => setM({ ...m, name: e.target.value })} />
        </Field>
        <Field label={t('Loại')}>
          <Select value={m.kind} onChange={(e) => setM({ ...m, kind: e.target.value as LibraryKind })}>
            {LIBRARY_KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {t(k.label)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('Năm học')}>
          <Input value={m.schoolYear} onChange={(e) => setM({ ...m, schoolYear: e.target.value })} />
        </Field>
        <Field label={t('Môn')}>
          <Select value={m.subjectId ?? ''} onChange={(e) => setM({ ...m, subjectId: e.target.value || null })}>
            <option value="">—</option>
            {cat?.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('Lớp')}>
          <Select
            value={m.grade ?? ''}
            onChange={(e) =>
              setM({
                ...m,
                grade: e.target.value ? Number(e.target.value) : null,
              })
            }
          >
            <option value="">—</option>
            {GRADES.map((g) => (
              <option key={g} value={g}>
                {t('Lớp {n}', { n: g })}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('Thẻ (cách nhau bởi dấu phẩy)')} className="sm:col-span-2">
          <Input value={m.tags} onChange={(e) => setM({ ...m, tags: e.target.value })} />
        </Field>
        <Field label={t('Ghi chú')} className="sm:col-span-2">
          <Textarea rows={2} value={m.note} onChange={(e) => setM({ ...m, note: e.target.value })} />
        </Field>
      </div>
      {file && (
        <p className="mt-3 text-xs text-slate-500">
          {fmtSize(file.size)} · {file.ownerName} · {file.hasText ? t('đã đọc nội dung để tìm kiếm') : t('không đọc được nội dung')}
        </p>
      )}
    </Modal>
  );
}
