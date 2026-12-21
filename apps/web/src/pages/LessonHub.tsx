// SPDX-License-Identifier: GPL-3.0-or-later
// "Từ một bài học": chọn bài một lần, tạo giáo án → slide → phiếu bài tập → câu hỏi → đề kiểm tra (đề xuất sản phẩm mục 04).
import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ClipboardList, FileQuestion, FileText, FolderOpen, NotebookPen, Presentation, Sparkles } from 'lucide-react';
import { LEVELS, QTYPES, type LessonOverviewDto } from '@teacher/shared';
import { api, download, errMsg } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { toast } from '../lib/store.ts';
import { lessonInfo, lessonsOf, useCatalog } from '../lib/teacher.ts';
import { LessonPicker, type Placement } from '../components/LessonPicker.tsx';
import { Badge, Button, Card, Empty, Loading, PageHeader } from '../components/ui.tsx';

export default function LessonHub() {
  const { id } = useParams();
  return id ? <Hub id={id} /> : <Choose />;
}

function Choose() {
  const cat = useCatalog().data;
  const nav = useNavigate();
  const [pl, setPl] = useState<Placement | null>(null);
  if (!cat) return <Loading />;
  const v = pl ?? {
    subjectId: cat.subjects[0]?.id ?? '',
    grade: 3,
    unitId: null,
    lessonId: null,
  };
  const units = cat.units.filter((u) => u.subjectId === v.subjectId && u.grade === v.grade && (!v.unitId || u.id === v.unitId));
  return (
    <div>
      <PageHeader title={t('Từ một bài học')} subtitle={t('Chọn bài học một lần, dùng lại cho giáo án, phiếu bài tập, câu hỏi và đề kiểm tra.')} />
      <Card tour="lesson-picker">
        <LessonPicker value={v} onChange={(x) => (x.lessonId ? nav(`/lesson/${x.lessonId}`) : setPl(x))} />
      </Card>
      <div className="mt-4 space-y-4">
        {units.length === 0 && (
          <Empty title={t('Chưa có bài học cho môn, lớp này')}>
            <Link className="text-brand-700 underline" to="/catalog">
              {t('Thêm chương, bài trong mục Chương trình')}
            </Link>
          </Empty>
        )}
        {units.map((u) => (
          <Card key={u.id} title={u.name}>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {lessonsOf(cat, u.id).map((l) => (
                <Link key={l.id} to={`/lesson/${l.id}`} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 hover:border-brand-400 hover:bg-brand-50/40">
                  <span className="font-medium">{l.title}</span>
                  <ArrowRight size={16} className="text-slate-400" />
                </Link>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

function Step({ n, icon, title, actions, children }: { n: number; icon: ReactNode; title: string; actions: ReactNode; children: ReactNode }) {
  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-xs text-white">{n}</span>
          {icon} {title}
        </span>
      }
      actions={actions}
    >
      {children}
    </Card>
  );
}

function Hub({ id }: { id: string }) {
  const cat = useCatalog().data;
  const q = useQuery({
    queryKey: ['lesson-overview', id],
    queryFn: () => api.get<LessonOverviewDto>(`/lessons/${id}/overview`),
  });
  if (!q.data) return <Loading />;
  const { lesson, plans, slides, worksheets, exams, questionCount, questionByLevel, library } = q.data;
  const info = lessonInfo(cat, id);
  const totalQ = Object.values(questionCount).reduce((a, b) => a + b, 0);
  const dl = (url: string, name: string) => download(url, name).catch((e) => toast(errMsg(e), 'error'));
  return (
    <div>
      <PageHeader
        back={
          <Link to="/lesson" className="text-brand-700">
            ← {t('Chọn bài khác')}
          </Link>
        }
        title={lesson.title}
        subtitle={`${lesson.subjectName} · ${t('Lớp {n}', { n: lesson.grade })} · ${lesson.unitName}${lesson.bookName ? ` · ${lesson.bookName}` : ''} · ${t('{n} tiết', { n: lesson.periods })}`}
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title={t('Yêu cầu cần đạt')} className="lg:col-span-1">
          {lesson.objectives ? (
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {lesson.objectives
                .split('\n')
                .filter(Boolean)
                .map((o, i) => (
                  <li key={i}>{o.replace(/^[-•]\s*/, '')}</li>
                ))}
            </ul>
          ) : (
            <div className="text-sm text-slate-500">{t('Chưa nhập')}</div>
          )}
          {lesson.content && (
            <>
              <div className="mt-4 text-sm font-semibold">{t('Nội dung trọng tâm')}</div>
              <p className="mt-1 whitespace-pre-line text-sm text-slate-600">{lesson.content}</p>
            </>
          )}
          <Link to={`/catalog?unit=${info?.unit.id ?? ''}`} className="mt-3 inline-block text-sm text-brand-700 underline">
            {t('Sửa bài học')}
          </Link>
        </Card>
        <div className="space-y-4 lg:col-span-2">
          <Step
            n={1}
            icon={<NotebookPen size={18} />}
            title={t('Giáo án')}
            actions={
              <>
                <Link to={`/plans/new?lessonId=${id}`}>
                  <Button size="sm" variant="outline">
                    {t('Soạn từ mẫu')}
                  </Button>
                </Link>
                <Link to={`/plans/new?lessonId=${id}&ai=1`}>
                  <Button size="sm" variant="ai">
                    <Sparkles size={14} /> {t('AI soạn')}
                  </Button>
                </Link>
              </>
            }
          >
            <ItemList
              empty={t('Chưa có giáo án cho bài này')}
              items={plans.map((p) => ({
                to: `/plans/${p.id}`,
                title: p.title,
                onFile: () => dl(`/plans/${p.id}/export`, 'giao-an.docx'),
              }))}
            />
          </Step>
          <Step
            n={2}
            icon={<Presentation size={18} />}
            title={t('Slide bài giảng')}
            actions={
              <>
                <Link to={plans[0] ? `/slides/new?planId=${plans[0].id}` : `/slides/new?lessonId=${id}`}>
                  <Button size="sm" variant="outline">
                    {plans[0] ? t('Dựng từ giáo án') : t('Tạo slide')}
                  </Button>
                </Link>
                <Link to={`/slides/new?lessonId=${id}&ai=1`}>
                  <Button size="sm" variant="ai">
                    <Sparkles size={14} /> {t('AI tạo slide')}
                  </Button>
                </Link>
              </>
            }
          >
            <ItemList
              empty={t('Chưa có slide cho bài này')}
              items={slides.map((d) => ({
                to: `/slides/${d.id}`,
                title: d.title,
                onFile: () => dl(`/slides/${d.id}/export`, 'slide.pptx'),
                fileLabel: 'PowerPoint',
              }))}
            />
          </Step>
          <Step
            n={3}
            icon={<FileText size={18} />}
            title={t('Phiếu bài tập')}
            actions={
              <>
                <Link to={`/worksheets/new?lessonId=${id}`}>
                  <Button size="sm" variant="outline">
                    {t('Tạo phiếu')}
                  </Button>
                </Link>
                <Link to={`/worksheets/new?lessonId=${id}&ai=1`}>
                  <Button size="sm" variant="ai">
                    <Sparkles size={14} /> {t('AI tạo phiếu')}
                  </Button>
                </Link>
              </>
            }
          >
            <ItemList
              empty={t('Chưa có phiếu bài tập')}
              items={worksheets.map((w) => ({
                to: `/worksheets/${w.id}`,
                title: w.title,
                onFile: () => dl(`/worksheets/${w.id}/export`, 'phieu.docx'),
              }))}
            />
          </Step>
          <Step
            n={4}
            icon={<FileQuestion size={18} />}
            title={t('Câu hỏi trong ngân hàng')}
            actions={
              <>
                <Link to={`/questions?lessonId=${id}`}>
                  <Button size="sm" variant="outline">
                    {t('Xem, thêm, nhập')}
                  </Button>
                </Link>
                <Link to={`/questions?lessonId=${id}&ai=1`}>
                  <Button size="sm" variant="ai">
                    <Sparkles size={14} /> {t('AI tạo câu hỏi')}
                  </Button>
                </Link>
              </>
            }
          >
            <div className="flex flex-wrap gap-2 text-sm">
              <Badge color="brand">{t('{n} câu', { n: totalQ })}</Badge>
              {QTYPES.map((x) => (questionCount[x.id] ? <Badge key={x.id}>{`${t(x.short)}: ${questionCount[x.id]}`}</Badge> : null))}
              {LEVELS.map((l) => (questionByLevel[l.id] ? <Badge key={l.id} color="teal">{`${l.short}: ${questionByLevel[l.id]}`}</Badge> : null))}
            </div>
          </Step>
          <Step
            n={5}
            icon={<ClipboardList size={18} />}
            title={t('Đề kiểm tra')}
            actions={
              <Link to={`/exams/new?lessonId=${id}`}>
                <Button size="sm" variant="outline" disabled={!totalQ}>
                  {t('Tạo đề từ câu hỏi của bài')}
                </Button>
              </Link>
            }
          >
            <ItemList
              empty={totalQ ? t('Chưa có đề nào dùng bài này') : t('Cần có câu hỏi trong ngân hàng trước khi tạo đề')}
              items={exams.map((e) => ({
                to: `/exams/${e.id}`,
                title: e.title,
              }))}
            />
          </Step>
          {library.length > 0 && (
            <Card
              title={
                <span className="flex items-center gap-2">
                  <FolderOpen size={18} /> {t('Tài liệu liên quan trong kho')}
                </span>
              }
            >
              <ul className="space-y-1 text-sm">
                {library.map((f) => (
                  <li key={f.id}>
                    <button className="text-brand-700 hover:underline" onClick={() => void dl(`/library/${f.id}/download`, f.name)}>
                      {f.name}
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function ItemList({ items, empty }: { items: { to: string; title: string; onFile?: () => void; fileLabel?: string }[]; empty: string }) {
  if (!items.length) return <div className="text-sm text-slate-500">{empty}</div>;
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((i) => (
        <li key={i.to} className="flex items-center justify-between gap-2 py-1.5">
          <Link to={i.to} className="truncate font-medium hover:text-brand-700">
            {i.title}
          </Link>
          {i.onFile && (
            <Button size="xs" variant="ghost" onClick={i.onFile}>
              {i.fileLabel ?? 'Word'}
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}
