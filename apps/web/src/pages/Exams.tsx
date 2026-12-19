// SPDX-License-Identifier: GPL-3.0-or-later
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardList } from 'lucide-react';
import type { ExamListItemDto } from '@teacher/shared';
import { api, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtAgo } from '../lib/format.ts';
import { toast } from '../lib/store.ts';
import { fmtPts } from '../lib/teacher.ts';
import { Badge, Button, Card, Empty, Input, Loading, PageHeader } from '../components/ui.tsx';

export default function Exams() {
  const [q, setQ] = useState('');
  const nav = useNavigate();
  const qc = useQueryClient();
  const list = useQuery({
    queryKey: ['exams', q],
    queryFn: () => api.get<ExamListItemDto[]>(`/exams?q=${encodeURIComponent(q)}`),
  });
  const copy = async (id: string) => {
    try {
      const e = await api.post<{ id: string }>(`/exams/${id}/copy`);
      await qc.invalidateQueries({ queryKey: ['exams'] });
      nav(`/exams/${e.id}`);
    } catch (err) {
      toast(errMsg(err), 'error');
    }
  };
  return (
    <div>
      <PageHeader
        title={t('Đề kiểm tra')}
        subtitle={t('Lập ma trận, lấy câu từ ngân hàng, sinh nhiều mã đề có đảo câu và đáp án.')}
        actions={
          <Link to="/exams/new">
            <Button data-tour="exams-new">{t('+ Tạo đề')}</Button>
          </Link>
        }
      />
      <Input className="mb-4 max-w-sm" placeholder={t('Tìm theo tên đề…')} value={q} onChange={(e) => setQ(e.target.value)} />
      {!list.data ? (
        <Loading />
      ) : list.data.length === 0 ? (
        <Empty icon={<ClipboardList size={32} />} title={t('Chưa có đề kiểm tra')}>
          {t('Cần có câu hỏi trong ngân hàng trước, rồi bấm "Tạo đề" để lập ma trận.')}
        </Empty>
      ) : (
        <Card>
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2">{t('Đề')}</th>
                <th>{t('Môn – lớp')}</th>
                <th>{t('Số câu')}</th>
                <th>{t('Điểm')}</th>
                <th>{t('Trạng thái')}</th>
                <th className="hidden md:table-cell">{t('Cập nhật')}</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.data.map((e) => (
                <tr key={e.id}>
                  <td className="py-2">
                    <Link to={`/exams/${e.id}`} className="font-medium hover:text-brand-700">
                      {e.title}
                    </Link>
                    {e.term && <div className="text-xs text-slate-500">{e.term}</div>}
                  </td>
                  <td>
                    {e.subjectName} {e.grade}
                  </td>
                  <td>{e.questionCount}</td>
                  <td>{fmtPts(e.totalPoints)}</td>
                  <td>{e.status === 'generated' ? <Badge color="emerald">{t('{n} mã đề', { n: e.variantCount })}</Badge> : <Badge>{t('Nháp')}</Badge>}</td>
                  <td className="hidden text-slate-500 md:table-cell">{fmtAgo(e.updatedAt)}</td>
                  <td className="text-right">
                    <Button size="xs" variant="outline" onClick={() => void copy(e.id)}>
                      {t('Nhân bản')}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
