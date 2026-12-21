// SPDX-License-Identifier: GPL-3.0-or-later
// Hộp thoại tạo bằng AI: cảnh báo dữ liệu, chọn tham số, chạy, trả kết quả nháp cho màn gọi để giáo viên duyệt.
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ShieldAlert, Sparkles } from 'lucide-react';
import { AI_MODES, LEVELS, QTYPES, WS_KINDS, WS_LEVELS, type LibraryFileDto, type TeacherAiParams } from '@teacher/shared';
import { api, errMsg } from '../lib/api.ts';
import { runAi, useAiMode, type AiDone } from '../lib/ai.ts';
import { t } from '../lib/i18n.ts';
import { useApp } from '../lib/store.ts';
import { Button, Field, Input, Modal, Select, Textarea } from './ui.tsx';

export function AiDialog<T = any>({
  open,
  onClose,
  base,
  onResult,
  title,
}: {
  open: boolean;
  onClose: () => void;
  base: TeacherAiParams;
  onResult: (r: AiDone<T>) => void;
  title: string;
}) {
  const mode = useAiMode().data?.mode;
  const isAdmin = useApp((s) => s.isAdmin)();
  const [p, setP] = useState<TeacherAiParams>(base);
  const [busy, setBusy] = useState(false);
  const [chars, setChars] = useState(0);
  const [who, setWho] = useState('');
  const [err, setErr] = useState('');
  const [preview, setPreview] = useState<string | null>(null);
  const ac = useRef<AbortController | null>(null);
  const files = useQuery({ queryKey: ['library', 'ai-src'], queryFn: () => api.get<LibraryFileDto[]>('/library'), enabled: open });
  const set = (patch: Partial<TeacherAiParams>) => setP((x) => ({ ...x, ...patch }));
  const params = (): TeacherAiParams => ({ ...p, ...base, durationMin: p.durationMin, count: p.count, level: p.level, types: p.types, wsLevel: p.wsLevel, wsKinds: p.wsKinds });

  const go = async () => {
    setBusy(true);
    setErr('');
    setChars(0);
    ac.current = new AbortController();
    try {
      const r = await runAi<T>(params(), setChars, ac.current.signal, (i) => setWho(`${i.provider} · ${i.model}`));
      onResult(r);
      onClose();
    } catch (e: any) {
      if (e?.name !== 'AbortError') setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const showPrompt = async () => {
    try {
      const r = await api.post<{ system: string; user: string }>('/ai/preview', params());
      setPreview(`${r.system}\n\n---\n\n${r.user}`);
    } catch (e) {
      setErr(errMsg(e));
    }
  };
  const toggle = <K extends string>(list: K[] | undefined, v: K) => (list?.includes(v) ? list.filter((x) => x !== v) : [...(list ?? []), v]);

  return (
    <Modal
      open={open}
      onClose={() => {
        ac.current?.abort();
        onClose();
      }}
      title={title}
      wide
      footer={
        <>
          <Button variant="ghost" onClick={() => void showPrompt()} disabled={busy || mode === 'off'}>
            {t('Xem nội dung gửi AI')}
          </Button>
          {busy ? (
            <Button variant="secondary" onClick={() => ac.current?.abort()}>
              {t('Dừng')}
            </Button>
          ) : (
            <Button variant="ai" onClick={() => void go()} disabled={!mode || mode === 'off'}>
              <Sparkles size={16} /> {t('Tạo bằng AI')}
            </Button>
          )}
        </>
      }
    >
      {mode === 'off' ? (
        <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          {t('Đang ở chế độ không dùng AI. Bạn vẫn soạn được từ mẫu trống hoặc từ ngân hàng câu hỏi.')}{' '}
          {isAdmin ? (
            <Link className="font-semibold underline" to="/settings?tab=ai">
              {t('Bật AI trong Cài đặt')}
            </Link>
          ) : (
            t('Nhờ quản trị bật AI trong Cài đặt.')
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex gap-2 rounded-lg bg-sky-50 p-3 text-sm text-sky-900">
            <ShieldAlert size={18} className="mt-0.5 shrink-0" />
            <div>
              <div className="font-semibold">{t(AI_MODES.find((m) => m.id === mode)?.label ?? '')}</div>
              {t('Chỉ thông tin bài học và tài liệu bạn chọn được gửi cho AI. Không dán họ tên, điểm số hay thông tin cá nhân của học sinh. Kết quả AI là bản nháp: hãy kiểm tra kiến thức, đáp án trước khi lưu và sử dụng.')}
            </div>
          </div>
          {base.task === 'lesson_plan' && (
            <Field label={t('Thời lượng (phút)')} className="w-48">
              <Input type="number" min={5} max={300} value={p.durationMin ?? 35} onChange={(e) => set({ durationMin: Number(e.target.value) || 35 })} />
            </Field>
          )}
          {base.task === 'questions' && (
            <div className="flex flex-wrap gap-4">
              <Field label={t('Số câu')} className="w-28">
                <Input type="number" min={1} max={30} value={p.count ?? 10} onChange={(e) => set({ count: Math.max(1, Math.min(30, Number(e.target.value) || 1)) })} />
              </Field>
              <Field label={t('Mức độ')} className="w-56">
                <Select value={p.level ?? ''} onChange={(e) => set({ level: e.target.value ? Number(e.target.value) : null })}>
                  <option value="">{t('Trộn cả 3 mức')}</option>
                  {LEVELS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {t(l.label)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t('Dạng câu')}>
                <div className="flex flex-wrap gap-3 pt-2">
                  {QTYPES.map((q) => (
                    <label key={q.id} className="flex items-center gap-1.5 text-sm">
                      <input type="checkbox" checked={!!p.types?.includes(q.id)} onChange={() => set({ types: toggle(p.types, q.id) })} />
                      {t(q.label)}
                    </label>
                  ))}
                </div>
              </Field>
            </div>
          )}
          {base.task === 'slides' && (
            <div className="flex flex-wrap items-end gap-4">
              <Field label={t('Số slide')} className="w-28">
                <Input type="number" min={5} max={30} value={p.count ?? 12} onChange={(e) => set({ count: Math.max(5, Math.min(30, Number(e.target.value) || 5)) })} />
              </Field>
              <div className="pb-2 text-sm text-slate-600">
                {base.planId ? t('AI soạn theo giáo án đã gắn với bộ slide này.') : t('Chưa gắn giáo án: AI soạn theo bài học. Bấm "Dựng từ giáo án" trước nếu muốn AI bám theo giáo án của bạn.')}
              </div>
            </div>
          )}
          {base.task === 'worksheet' && (
            <div className="flex flex-wrap gap-4">
              <Field label={t('Mức phân hóa')} className="w-40">
                <Select value={p.wsLevel ?? 'standard'} onChange={(e) => set({ wsLevel: e.target.value as 'basic' })}>
                  {WS_LEVELS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {t(l.label)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t('Số câu mỗi phần')} className="w-36">
                <Input type="number" min={1} max={10} value={p.count ?? 5} onChange={(e) => set({ count: Math.max(1, Math.min(10, Number(e.target.value) || 1)) })} />
              </Field>
              <Field label={t('Các phần')}>
                <div className="flex flex-wrap gap-3 pt-2">
                  {WS_KINDS.map((k) => (
                    <label key={k.id} className="flex items-center gap-1.5 text-sm">
                      <input type="checkbox" checked={!!p.wsKinds?.includes(k.id)} onChange={() => set({ wsKinds: toggle(p.wsKinds, k.id) })} />
                      {t(k.label)}
                    </label>
                  ))}
                </div>
              </Field>
            </div>
          )}
          <Field label={t('Tài liệu nguồn trong kho học liệu (không bắt buộc)')} hint={t('Chữ trong file Word, txt được đọc và gửi kèm cho AI')}>
            <Select value={p.libraryFileId ?? ''} onChange={(e) => set({ libraryFileId: e.target.value || null })}>
              <option value="">{t('— Không dùng —')}</option>
              {files.data
                ?.filter((f) => f.hasText)
                .map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
            </Select>
          </Field>
          <Field label={t('Nội dung nguồn dán thêm (không bắt buộc)')}>
            <Textarea rows={3} value={p.sourceText ?? ''} onChange={(e) => set({ sourceText: e.target.value })} placeholder={t('Ví dụ: đoạn bài đọc, ví dụ minh họa, bài tập mẫu của giáo viên…')} />
          </Field>
          <Field label={t('Yêu cầu thêm (không bắt buộc)')}>
            <Input value={p.instruction ?? ''} onChange={(e) => set({ instruction: e.target.value })} placeholder={t('Ví dụ: có trò chơi khởi động, dùng tình huống gần gũi ở nông thôn…')} />
          </Field>
          {busy && (
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand-600 border-t-transparent" />
              {who || t('Đang kết nối AI…')} · {t('đã nhận {n} ký tự', { n: chars })}
            </div>
          )}
          {err && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}
          {preview && <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-md bg-slate-100 p-3 text-xs text-slate-700">{preview}</pre>}
        </div>
      )}
    </Modal>
  );
}

/** Dải báo "bản nháp AI, cần duyệt" đặt trên nội dung AI vừa tạo. */
export function AiDraftBanner({ info }: { info: string }) {
  return (
    <div className="mb-4 flex items-center gap-2 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-sm text-violet-900">
      <Sparkles size={16} />
      <span>
        <b>{t('Bản nháp do AI tạo')}</b> ({info}). {t('Kiểm tra, sửa lại cho phù hợp lớp mình rồi bấm Lưu. Giáo viên chịu trách nhiệm nội dung cuối cùng.')}
      </span>
    </div>
  );
}
