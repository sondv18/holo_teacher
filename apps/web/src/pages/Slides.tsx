// SPDX-License-Identifier: GPL-3.0-or-later
// Slide bài giảng: danh sách bộ slide và các mẫu giao diện (slide mẫu) để bắt đầu nhanh.
import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Presentation, Sparkles } from 'lucide-react';
import { emptySlide, SLIDE_THEMES, slideTheme, type SlideDeckListItemDto } from '@teacher/shared';
import { api } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtAgo } from '../lib/format.ts';
import { SlideView } from '../components/SlideView.tsx';
import { Badge, Button, Card, Empty, Input, Loading, PageHeader } from '../components/ui.tsx';

const SOURCE: Record<string, string> = { manual: 'Soạn tay', plan: 'Từ giáo án', ai: 'AI + giáo viên duyệt' };

export default function Slides() {
  const [q, setQ] = useState('');
  const list = useQuery({
    queryKey: ['slides', q],
    queryFn: () => api.get<SlideDeckListItemDto[]>(`/slides?q=${encodeURIComponent(q)}`),
  });
  const sample = { ...emptySlide('title', t('Bài 5: Phép cộng trong phạm vi 10')), body: t('Toán – Lớp 1') };
  return (
    <div>
      <PageHeader
        title={t('Slide bài giảng')}
        subtitle={t('Dựng slide từ giáo án, chọn mẫu giao diện, trình chiếu ngay hoặc tải PowerPoint.')}
        actions={
          <>
            <Link to="/slides/new">
              <Button data-tour="slides-new" variant="outline">{t('+ Tạo slide')}</Button>
            </Link>
            <Link to="/slides/new?ai=1">
              <Button data-tour="slides-ai" variant="ai">
                <Sparkles size={16} /> {t('AI tạo slide')}
              </Button>
            </Link>
          </>
        }
      />
      <Card title={t('Slide mẫu')} className="mb-4" tour="slides-themes">
        <p className="mb-3 text-sm text-slate-500">{t('Chọn một mẫu để bắt đầu. Bộ slide mới có sẵn khung 4 hoạt động; đổi mẫu bất cứ lúc nào khi soạn.')}</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
          {SLIDE_THEMES.map((th) => (
            <Link key={th.id} to={`/slides/new?theme=${th.id}`} className="group rounded-lg border border-slate-200 p-1.5 hover:border-brand-400 hover:shadow-sm">
              <SlideView slide={sample} theme={th.id} className="rounded" />
              <div className="mt-1.5 px-0.5 text-sm font-medium group-hover:text-brand-700">{t(th.label)}</div>
              <div className="px-0.5 text-xs text-slate-500">{t(th.hint)}</div>
            </Link>
          ))}
        </div>
      </Card>
      <Input data-tour="slides-search" className="mb-4 max-w-sm" placeholder={t('Tìm theo tên bộ slide…')} value={q} onChange={(e) => setQ(e.target.value)} />
      {!list.data ? (
        <Loading />
      ) : list.data.length === 0 ? (
        <Empty icon={<Presentation size={32} />} title={t('Chưa có bộ slide nào')}>
          {t('Mở một giáo án đã soạn rồi bấm "Tạo slide từ giáo án", hoặc chọn một slide mẫu ở trên.')}
        </Empty>
      ) : (
        <Card tour="slides-list">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2">{t('Bộ slide')}</th>
                <th>{t('Môn – lớp')}</th>
                <th>{t('Số slide')}</th>
                <th className="hidden md:table-cell">{t('Mẫu')}</th>
                <th className="hidden md:table-cell">{t('Nguồn')}</th>
                <th className="hidden md:table-cell">{t('Cập nhật')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.data.map((d) => (
                <tr key={d.id}>
                  <td className="py-2">
                    <Link to={`/slides/${d.id}`} className="font-medium hover:text-brand-700">
                      {d.title}
                    </Link>
                  </td>
                  <td>
                    {d.subjectName} {d.grade}
                  </td>
                  <td>{d.slideCount}</td>
                  <td className="hidden md:table-cell">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded-full" style={{ background: `#${slideTheme(d.theme).coverBg}` }} />
                      {t(slideTheme(d.theme).label)}
                    </span>
                  </td>
                  <td className="hidden md:table-cell">
                    <Badge color={d.source === 'ai' ? 'violet' : 'slate'}>{t(SOURCE[d.source] ?? d.source)}</Badge>
                  </td>
                  <td className="hidden text-slate-500 md:table-cell">{fmtAgo(d.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
