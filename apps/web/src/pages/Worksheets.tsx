// SPDX-License-Identifier: GPL-3.0-or-later
import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { FileText, Sparkles } from 'lucide-react';
import { WS_LEVELS, type WorksheetListItemDto } from '@teacher/shared';
import { api } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtAgo } from '../lib/format.ts';
import { Badge, Button, Card, Empty, Input, Loading, PageHeader } from '../components/ui.tsx';
import { SOURCE_LABEL } from './Plans.tsx';

export default function Worksheets() {
  const [q, setQ] = useState('');
  const list = useQuery({
    queryKey: ['worksheets', q],
    queryFn: () => api.get<WorksheetListItemDto[]>(`/worksheets?q=${encodeURIComponent(q)}`),
  });
  return (
    <div>
      <PageHeader
        title={t('Phiếu bài tập')}
        subtitle={t('Phiếu A4: điền từ, nối, trắc nghiệm, tự luận; phân hóa theo mức; in kèm đáp án.')}
        actions={
          <>
            <Link to="/worksheets/new">
              <Button data-tour="ws-new" variant="outline">{t('+ Tạo phiếu')}</Button>
            </Link>
            <Link to="/worksheets/new?ai=1">
              <Button data-tour="ws-ai" variant="ai">
                <Sparkles size={16} /> {t('AI tạo phiếu')}
              </Button>
            </Link>
          </>
        }
      />
      <Input className="mb-4 max-w-sm" placeholder={t('Tìm theo tên phiếu…')} value={q} onChange={(e) => setQ(e.target.value)} />
      {!list.data ? (
        <Loading />
      ) : list.data.length === 0 ? (
        <Empty icon={<FileText size={32} />} title={t('Chưa có phiếu bài tập')} />
      ) : (
        <Card>
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2">{t('Phiếu')}</th>
                <th>{t('Môn – lớp')}</th>
                <th>{t('Mức')}</th>
                <th>{t('Số câu')}</th>
                <th className="hidden md:table-cell">{t('Nguồn')}</th>
                <th className="hidden md:table-cell">{t('Cập nhật')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.data.map((w) => (
                <tr key={w.id}>
                  <td className="py-2">
                    <Link to={`/worksheets/${w.id}`} className="font-medium hover:text-brand-700">
                      {w.title}
                    </Link>
                  </td>
                  <td>
                    {w.subjectName} {w.grade}
                  </td>
                  <td>{t(WS_LEVELS.find((l) => l.id === w.level)?.label ?? '')}</td>
                  <td>{w.itemCount}</td>
                  <td className="hidden md:table-cell">
                    <Badge color={w.source === 'ai' ? 'violet' : 'slate'}>{t(SOURCE_LABEL[w.source] ?? w.source)}</Badge>
                  </td>
                  <td className="hidden text-slate-500 md:table-cell">{fmtAgo(w.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
