// SPDX-License-Identifier: GPL-3.0-or-later
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ClipboardList, FileQuestion, FileText, FolderOpen, NotebookPen, Presentation, Sparkles, Users, Workflow } from 'lucide-react';
import { AI_MODES, type DashboardDto } from '@teacher/shared';
import { api } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtAgo } from '../lib/format.ts';
import { useApp } from '../lib/store.ts';
import { Badge, Card, Loading, PageHeader } from '../components/ui.tsx';
import { OnboardingChecklist } from '../onboarding/index.ts';

function Stat({ to, icon, label, value }: { to: string; icon: ReactNode; label: string; value: number }) {
  return (
    <Link to={to} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-brand-300">
      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-700">{icon}</div>
      <div>
        <div className="text-2xl font-bold text-slate-900">{value}</div>
        <div className="text-sm text-slate-500">{label}</div>
      </div>
    </Link>
  );
}

function Quick({ to, icon, title, desc }: { to: string; icon: ReactNode; title: string; desc: string }) {
  return (
    <Link to={to} className="flex gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-brand-400 hover:bg-brand-50/40">
      <div className="text-brand-600">{icon}</div>
      <div>
        <div className="font-semibold text-slate-900">{title}</div>
        <div className="text-sm text-slate-500">{desc}</div>
      </div>
    </Link>
  );
}

export default function Dashboard() {
  const me = useApp((s) => s.me)!;
  const q = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.get<DashboardDto>('/dashboard'),
  });
  const d = q.data;
  const mode = d ? AI_MODES.find((m) => m.id === d.aiMode)! : null;
  // Việc cần làm + lối tắt không cần dữ liệu: vẽ ngay từ lúc vào màn (bấm ❓ khi đang tải vẫn chỉ đúng chỗ)
  const start = (
    <div data-tour="dash-start">
      <OnboardingChecklist />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Quick to="/lesson" icon={<Workflow size={22} />} title={t('Từ một bài học')} desc={t('Chọn bài → giáo án, phiếu, câu hỏi, đề')} />
        <Quick to="/plans/new" icon={<NotebookPen size={22} />} title={t('Soạn giáo án')} desc={t('Mẫu 4 hoạt động, xuất Word / PDF')} />
        <Quick to="/exams/new" icon={<ClipboardList size={22} />} title={t('Tạo đề kiểm tra')} desc={t('Ma trận, đặc tả, nhiều mã đề')} />
        <Quick to="/worksheets/new" icon={<FileText size={22} />} title={t('Tạo phiếu bài tập')} desc={t('Điền, nối, trắc nghiệm, tự luận; in A4')} />
      </div>
    </div>
  );
  if (!d || !mode)
    return (
      <div>
        <PageHeader title={t('Chào thầy cô {name}!', { name: me.fullName })} />
        {start}
        <Loading />
      </div>
    );
  return (
    <div>
      <PageHeader
        title={t('Chào thầy cô {name}!', { name: me.fullName })}
        subtitle={
          <span className="inline-flex items-center gap-2">
            <Sparkles size={14} /> {t(mode.label)} <Badge color={d.aiMode === 'off' ? 'slate' : 'violet'}>{t(mode.hint)}</Badge>
          </span>
        }
      />
      {start}
      <div data-tour="dash-stats" className="mb-6 grid gap-3 sm:grid-cols-4 lg:grid-cols-7">
        <Stat to="/plans" icon={<NotebookPen size={20} />} label={t('Giáo án')} value={d.counts.plans} />
        <Stat to="/slides" icon={<Presentation size={20} />} label={t('Slide')} value={d.counts.slides} />
        <Stat to="/questions" icon={<FileQuestion size={20} />} label={t('Câu hỏi')} value={d.counts.questions} />
        <Stat to="/exams" icon={<ClipboardList size={20} />} label={t('Đề kiểm tra')} value={d.counts.exams} />
        <Stat to="/worksheets" icon={<FileText size={20} />} label={t('Phiếu bài tập')} value={d.counts.worksheets} />
        <Stat to="/library" icon={<FolderOpen size={20} />} label={t('Tài liệu')} value={d.counts.library} />
        <Stat to="/classes" icon={<Users size={20} />} label={t('Học sinh')} value={d.counts.students} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Recent
          title={t('Giáo án gần đây')}
          items={d.recentPlans.map((p) => ({
            to: `/plans/${p.id}`,
            title: p.title,
            sub: `${p.subjectName} ${p.grade}`,
            at: p.updatedAt,
          }))}
        />
        <Recent
          title={t('Đề kiểm tra gần đây')}
          items={d.recentExams.map((e) => ({
            to: `/exams/${e.id}`,
            title: e.title,
            sub: `${e.subjectName} ${e.grade}`,
            at: e.updatedAt,
          }))}
        />
        <Recent
          title={t('Phiếu bài tập gần đây')}
          items={d.recentWorksheets.map((w) => ({
            to: `/worksheets/${w.id}`,
            title: w.title,
            sub: `${w.subjectName} ${w.grade}`,
            at: w.updatedAt,
          }))}
        />
      </div>
    </div>
  );
}

function Recent({ title, items }: { title: string; items: { to: string; title: string; sub: string; at: number }[] }) {
  return (
    <Card title={title}>
      {items.length === 0 ? (
        <div className="text-sm text-slate-500">{t('Chưa có')}</div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((i) => (
            <li key={i.to}>
              <Link to={i.to} className="block py-2 hover:text-brand-700">
                <div className="truncate font-medium">{i.title}</div>
                <div className="text-xs text-slate-500">
                  {i.sub} · {fmtAgo(i.at)}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
