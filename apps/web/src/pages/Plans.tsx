// SPDX-License-Identifier: GPL-3.0-or-later
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { NotebookPen, Sparkles } from 'lucide-react';
import type { PlanListItemDto } from '@teacher/shared';
import { api, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtAgo } from '../lib/format.ts';
import { toast } from '../lib/store.ts';
import { LessonPicker, type Placement } from '../components/LessonPicker.tsx';
import { Badge, Button, Card, Empty, Input, Loading, Modal, PageHeader, Tabs } from '../components/ui.tsx';

export const SOURCE_LABEL: Record<string, string> = {
  manual: 'Soạn tay',
  template: 'Từ mẫu',
  ai: 'AI + giáo viên duyệt',
  import: 'Nhập file',
  bank: 'Từ ngân hàng',
};

export default function Plans() {
  const [tab, setTab] = useState<'plans' | 'templates'>('plans');
  const [q, setQ] = useState('');
  const [use, setUse] = useState<PlanListItemDto | null>(null);
  const list = useQuery({
    queryKey: ['plans', tab, q],
    queryFn: () => api.get<PlanListItemDto[]>(`/plans?templates=${tab === 'templates' ? 1 : 0}&q=${encodeURIComponent(q)}`),
  });
  return (
    <div>
      <PageHeader
        title={t('Giáo án')}
        actions={
          <>
            <Link to="/plans/new">
              <Button data-tour="plans-new" variant="outline">{t('+ Soạn từ mẫu trống')}</Button>
            </Link>
            <Link to="/plans/new?ai=1">
              <Button data-tour="plans-ai" variant="ai">
                <Sparkles size={16} /> {t('AI soạn giáo án')}
              </Button>
            </Link>
          </>
        }
      />
      <Tabs
        tour="plans-tabs"
        value={tab}
        onChange={setTab}
        items={[
          { id: 'plans', label: t('Giáo án của tôi') },
          { id: 'templates', label: t('Mẫu đã lưu') },
        ]}
      />
      <Input className="mb-4 max-w-sm" placeholder={t('Tìm theo tên bài…')} value={q} onChange={(e) => setQ(e.target.value)} />
      {!list.data ? (
        <Loading />
      ) : list.data.length === 0 ? (
        <Empty icon={<NotebookPen size={32} />} title={tab === 'plans' ? t('Chưa có giáo án') : t('Chưa có mẫu')}>
          {tab === 'plans' ? t('Bấm "Soạn từ mẫu trống" hoặc vào "Từ một bài học" để bắt đầu.') : t('Mở một giáo án và bấm "Lưu làm mẫu" để tái sử dụng cấu trúc cho bài khác.')}
        </Empty>
      ) : (
        <Card>
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2">{tab === 'templates' ? t('Mẫu') : t('Bài dạy')}</th>
                <th>{t('Môn – lớp')}</th>
                <th className="hidden md:table-cell">{t('Nguồn')}</th>
                <th className="hidden md:table-cell">{t('Cập nhật')}</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.data.map((p) => (
                <tr key={p.id}>
                  <td className="py-2">
                    <Link to={`/plans/${p.id}`} className="font-medium text-slate-900 hover:text-brand-700">
                      {p.templateName ?? p.title}
                    </Link>
                    {p.lessonTitle && p.lessonTitle !== p.title && <div className="text-xs text-slate-500">{p.lessonTitle}</div>}
                  </td>
                  <td>
                    {p.subjectName} {p.grade}
                  </td>
                  <td className="hidden md:table-cell">
                    <Badge color={p.source === 'ai' ? 'violet' : 'slate'}>{t(SOURCE_LABEL[p.source] ?? p.source)}</Badge>
                  </td>
                  <td className="hidden text-slate-500 md:table-cell">{fmtAgo(p.updatedAt)}</td>
                  <td className="text-right">
                    <Button size="xs" variant="outline" onClick={() => setUse(p)}>
                      {tab === 'templates' ? t('Dùng mẫu') : t('Nhân bản')}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {use && <CopyDialog src={use} onClose={() => setUse(null)} />}
    </div>
  );
}

function CopyDialog({ src, onClose }: { src: PlanListItemDto; onClose: () => void }) {
  const nav = useNavigate();
  const qc = useQueryClient();
  const [pl, setPl] = useState<Placement>({
    subjectId: src.subjectId,
    grade: src.grade,
    unitId: null,
    lessonId: null,
  });
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const p = await api.post<{ id: string }>(`/plans/${src.id}/copy`, {
        lessonId: pl.lessonId,
      });
      await qc.invalidateQueries({ queryKey: ['plans'] });
      nav(`/plans/${p.id}`);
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
      title={t('Tạo giáo án mới từ "{name}"', {
        name: src.templateName ?? src.title,
      })}
      wide
      footer={
        <Button loading={busy} onClick={() => void go()}>
          {t('Tạo giáo án')}
        </Button>
      }
    >
      <p className="mb-3 text-sm text-slate-600">{t('Giữ cấu trúc các hoạt động; chọn bài học mới để thay tên bài và yêu cầu cần đạt (để trống = giữ bài cũ).')}</p>
      <LessonPicker value={pl} onChange={setPl} />
    </Modal>
  );
}
