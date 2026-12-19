// SPDX-License-Identifier: GPL-3.0-or-later
// Trang in A4 (không có khung ứng dụng): giáo án, đề theo mã, đáp án, phiếu bài tập. "Lưu thành PDF" bằng hộp thoại in của trình duyệt.
import { useEffect, type ReactNode } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ACTIVITY_KINDS, letterOf, matchOrder, splitBlanks, totalPoints, variantQuestions, type ExamDto, type PlanDto, type VariantQuestion, type WorksheetDto } from '@teacher/shared';
import { api } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { fmtPts } from '../lib/teacher.ts';
import { Button, Loading } from '../components/ui.tsx';

export default function Print() {
  const { kind, id } = useParams();
  const [sp] = useSearchParams();
  const url = kind === 'plan' ? `/plans/${id}` : kind === 'exam' ? `/exams/${id}` : `/worksheets/${id}`;
  const q = useQuery({
    queryKey: ['print', kind, id],
    queryFn: () => api.get<any>(url),
  });
  useEffect(() => {
    if (q.data) document.title = q.data.title;
  }, [q.data]);
  if (q.error) return <div className="p-8 text-red-600">{String((q.error as Error).message)}</div>;
  if (!q.data) return <Loading />;
  return (
    <div className="min-h-screen bg-slate-200 py-6 print:bg-white print:py-0">
      <div className="no-print mx-auto mb-4 flex max-w-[210mm] items-center justify-between gap-3">
        <span className="text-sm text-slate-600">{t('Chọn máy in hoặc "Lưu thành PDF", khổ A4.')}</span>
        <Button onClick={() => window.print()}>{t('In / Lưu PDF')}</Button>
      </div>
      {kind === 'plan' && <PlanSheet p={q.data as PlanDto} />}
      {kind === 'exam' && (sp.get('answers') ? <AnswerSheet e={q.data as ExamDto} /> : <ExamSheet e={q.data as ExamDto} code={sp.get('code')} />)}
      {kind === 'worksheet' && <WorksheetSheet w={q.data as WorksheetDto} answers={!!sp.get('answers')} />}
    </div>
  );
}

const Lines = ({ text }: { text: string }) => <div className="whitespace-pre-line">{text}</div>;

function PlanSheet({ p }: { p: PlanDto }) {
  const d = p.data;
  const sec = (title: string, body: ReactNode) => (
    <div className="mb-3">
      <div className="font-bold">{title}</div>
      {body}
    </div>
  );
  return (
    <div className="sheet">
      <h1 className="text-center text-lg font-bold uppercase">{t('Kế hoạch bài dạy')}</h1>
      <div className="mb-1 text-center">
        {p.subjectName} {p.grade} — {p.title}
      </div>
      <div className="mb-4 text-center text-sm">{t('Thời lượng: {n} phút', { n: p.durationMin })}</div>
      {sec(
        t('I. YÊU CẦU CẦN ĐẠT'),
        <>
          <Lines text={d.objectives} />
          {d.competencies && (
            <div className="mt-1">
              <i>{t('Năng lực')}:</i> <Lines text={d.competencies} />
            </div>
          )}
          {d.qualities && (
            <div className="mt-1">
              <i>{t('Phẩm chất')}:</i> <Lines text={d.qualities} />
            </div>
          )}
        </>,
      )}
      {sec(
        t('II. ĐỒ DÙNG DẠY HỌC'),
        <>
          <div>
            <i>{t('Giáo viên')}:</i> {d.teacherMaterials}
          </div>
          <div>
            <i>{t('Học sinh')}:</i> {d.studentMaterials}
          </div>
        </>,
      )}
      <div className="mb-1 font-bold">{t('III. CÁC HOẠT ĐỘNG DẠY HỌC CHỦ YẾU')}</div>
      <table className="mb-3 w-full border-collapse text-[11pt]">
        <thead>
          <tr>
            <th className="w-1/2 border border-black p-1">{t('Hoạt động của giáo viên')}</th>
            <th className="border border-black p-1">{t('Hoạt động của học sinh')}</th>
          </tr>
        </thead>
        <tbody>
          {d.activities.map((a, i) => (
            <tr key={i} className="align-top">
              <td className="border border-black p-1">
                <div className="font-bold">
                  {i + 1}. {a.title || t(ACTIVITY_KINDS.find((k) => k.id === a.kind)?.label ?? '')} ({t('{n} phút', { n: a.minutes })})
                </div>
                {a.goal && (
                  <div className="italic">
                    {t('Mục tiêu')}: {a.goal}
                  </div>
                )}
                <Lines text={a.teacher} />
              </td>
              <td className="border border-black p-1">
                <Lines text={a.students} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {sec(t('IV. ĐIỀU CHỈNH SAU BÀI DẠY'), <Lines text={d.adjustment || '……………………………………………………………………………………'} />)}
    </div>
  );
}

function ExamHead({ e, code }: { e: ExamDto; code?: string | null }) {
  return (
    <>
      <div className="mb-3 grid grid-cols-[2fr_3fr] gap-2 text-center">
        <div>
          <div className="font-bold uppercase">{e.schoolName || 'TRƯỜNG ……………………'}</div>
          {code && <div className="font-bold">{t('Mã đề: {code}', { code })}</div>}
        </div>
        <div>
          <div className="font-bold uppercase">
            {t('Bài kiểm tra')} {e.term}
          </div>
          <div>
            {t('Môn')}: {e.subjectName} – {t('Lớp {n}', { n: e.grade })}
            {e.schoolYear ? ` – ${t('Năm học')} ${e.schoolYear}` : ''}
          </div>
          <div className="italic">{t('Thời gian làm bài: {n} phút', { n: e.durationMin })}</div>
        </div>
      </div>
      <div className="mb-3">{t('Họ và tên: ……………………………………………… Lớp: ………')}</div>
    </>
  );
}

function ExamSheet({ e, code }: { e: ExamDto; code: string | null }) {
  if (!e.variants.length) return <div className="sheet">{t('Đề chưa được sinh.')}</div>;
  const v = e.variants.find((x) => x.code === code) ?? e.variants[0]!;
  const qs = variantQuestions(e.items, v);
  const parts = [1, 2].map((p) => qs.filter((q) => q.part === p)).filter((x) => x.length);
  return (
    <div className="sheet">
      <ExamHead e={e} code={v.code} />
      {parts.map((list, pi) => (
        <div key={pi} className="mb-3">
          <div className="mb-1 font-bold">
            {list[0]!.part === 1
              ? t('PHẦN I. TRẮC NGHIỆM ({n} điểm)', {
                  n: fmtPts(totalPoints(list)),
                })
              : t('PHẦN {p}. TỰ LUẬN ({n} điểm)', {
                  p: parts.length > 1 ? 'II' : 'I',
                  n: fmtPts(totalPoints(list)),
                })}
          </div>
          {list.map((q) => (
            <ExamQ key={q.no} q={q} />
          ))}
        </div>
      ))}
      <div className="mt-4 text-center italic">{t('— Hết —')}</div>
    </div>
  );
}

function ExamQ({ q }: { q: VariantQuestion }) {
  return (
    <div className="mb-2 break-inside-avoid">
      <div>
        <b>{t('Câu {n}', { n: q.no })}</b> ({fmtPts(q.points)} {t('điểm')}). <span className="whitespace-pre-line">{q.stem}</span>
      </div>
      {q.options.length > 0 && (
        <div className={q.options.every((o) => o.length < 18) ? 'ml-4 grid grid-cols-4' : 'ml-4 grid grid-cols-2'}>
          {q.options.map((o, i) => (
            <div key={i}>
              {letterOf(i)}. {o}
            </div>
          ))}
        </div>
      )}
      {q.type === 'fill' && <div className="ml-4">……………………………………</div>}
      {q.type === 'essay' && (
        <div className="ml-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-7 border-b border-dotted border-black" />
          ))}
        </div>
      )}
    </div>
  );
}

function AnswerSheet({ e }: { e: ExamDto }) {
  return (
    <div className="sheet">
      <h1 className="mb-1 text-center font-bold uppercase">{t('Đáp án và hướng dẫn chấm')}</h1>
      <div className="mb-4 text-center">{e.title}</div>
      {e.variants.map((v) => {
        const qs = variantQuestions(e.items, v);
        return (
          <div key={v.code} className="mb-4 break-inside-avoid">
            <div className="mb-1 font-bold">{t('Mã đề {code}', { code: v.code })}</div>
            <table className="w-full border-collapse text-[11pt]">
              <tbody>
                {qs.map((q) => (
                  <tr key={q.no}>
                    <td className="w-16 border border-black p-1 text-center">{t('Câu {n}', { n: q.no })}</td>
                    <td className="border border-black p-1 whitespace-pre-line">{q.type === 'tf' ? `${q.answer} (${q.options[q.answer === 'A' ? 0 : 1]})` : q.answer}</td>
                    <td className="w-16 border border-black p-1 text-center">{fmtPts(q.points)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}

function WorksheetSheet({ w, answers }: { w: WorksheetDto; answers: boolean }) {
  return (
    <div className="sheet">
      <div className="mb-2 flex justify-between text-sm">
        <span>{t('Họ và tên: ………………………………………')}</span>
        <span>{t('Lớp: ………')}</span>
      </div>
      <h1 className="mb-1 text-center text-lg font-bold uppercase">{w.title}</h1>
      {w.instructions && <div className="mb-3 text-center italic">{w.instructions}</div>}
      {answers && <div className="mb-2 text-center font-bold text-red-700">{t('(Bản có đáp án dành cho giáo viên)')}</div>}
      {w.data.sections.map((s, si) => {
        const order = s.kind === 'match' ? matchOrder(w.id, si, s.items.length) : [];
        return (
          <div key={si} className="mb-4 break-inside-avoid">
            <div className="mb-1 font-bold">
              {t('Bài {n}.', { n: si + 1 })} {s.title}
            </div>
            {s.kind === 'fill' &&
              s.items.map((it, i) => {
                const { parts, answers: ans } = splitBlanks(it.text);
                return (
                  <div key={i} className="mb-1">
                    {i + 1}){' '}
                    {parts.map((p, k) => (
                      <span key={k}>
                        {p}
                        {k < ans.length && (answers ? <u className="font-bold">{ans[k]}</u> : '……………')}
                      </span>
                    ))}
                  </div>
                );
              })}
            {s.kind === 'match' && (
              <table className="w-full">
                <tbody>
                  {s.items.map((it, i) => {
                    const r = s.items[order[i]!]!;
                    return (
                      <tr key={i}>
                        <td className="w-1/2 py-1">
                          {i + 1}) {it.text} {answers && <b>→ {letterOf(order.indexOf(i))}</b>}
                        </td>
                        <td className="py-1">
                          {letterOf(i)}. {r.right}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            {s.kind === 'mcq' &&
              s.items.map((it, i) => (
                <div key={i} className="mb-1">
                  <div>
                    {i + 1}) {it.text}
                  </div>
                  <div className="ml-4 grid grid-cols-2">
                    {it.options.map((o, k) => (
                      <div key={k} className={answers && it.answer === letterOf(k) ? 'font-bold underline' : ''}>
                        {letterOf(k)}. {o}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            {s.kind === 'essay' &&
              s.items.map((it, i) => (
                <div key={i} className="mb-2">
                  <div className="whitespace-pre-line">
                    {i + 1}) {it.text}
                  </div>
                  {answers ? (
                    <div className="ml-4 whitespace-pre-line font-bold">{it.answer}</div>
                  ) : (
                    Array.from({ length: it.lines }, (_, k) => <div key={k} className="h-7 border-b border-dotted border-black" />)
                  )}
                </div>
              ))}
          </div>
        );
      })}
    </div>
  );
}
