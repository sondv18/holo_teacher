// SPDX-License-Identifier: GPL-3.0-or-later
// Cài đặt AI thuê bao: Claude hoặc Codex cài trên máy này, đăng nhập bằng thuê bao người dùng (Claude Pro/Max, ChatGPT).
// Hiện đã cài / đã đăng nhập / đang dùng thuê bao; nút cài và đăng nhập một chạm. Không nhập key, không lưu token.
import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, CheckCircle2, Copy, Download, ExternalLink, LogIn, RefreshCw, ShieldCheck, Terminal, XCircle } from 'lucide-react';
import { AI_CLI_ENGINES, type AiCliEngine, type AiCliEngineStatusDto, type AiCliStatusDto } from '@teacher/shared';
import { api, errMsg } from '../lib/api.ts';
import { t, tMsg } from '../lib/i18n.ts';
import { toast } from '../lib/store.ts';
import { Badge, Button, Card, Input, Loading } from './ui.tsx';

/** Lệnh cài thủ công chính thức của hãng (PowerShell), dự phòng khi nút cài tự động không chạy được. */
const MANUAL: Record<AiCliEngine, string> = {
  claude: 'irm https://claude.ai/install.ps1 | iex',
  codex: 'powershell -ExecutionPolicy ByPass -c "irm https://chatgpt.com/codex/install.ps1 | iex"',
};

interface Connecting {
  url: string | null;
  code: string | null;
  message: string;
  mode: 'browser' | 'device';
}
interface InstallState {
  running: boolean;
  done: boolean;
  failed: boolean;
  installed: boolean;
  message: string;
}

export const useAiCli = (poll = false) =>
  useQuery({ queryKey: ['ai-cli'], queryFn: () => api.get<AiCliStatusDto>('/ai/cli'), staleTime: 15_000, refetchInterval: poll ? 2500 : false });

export function AiCliCard() {
  const qc = useQueryClient();
  const [connecting, setConnecting] = useState<Partial<Record<AiCliEngine, Connecting>>>({});
  const [installing, setInstalling] = useState<Partial<Record<AiCliEngine, boolean>>>({});
  const q = useAiCli(Object.keys(connecting).length > 0 || Object.keys(installing).length > 0);

  // Đăng nhập xong (CLI báo dùng thuê bao) / cài xong thì thôi chờ
  useEffect(() => {
    const ready = q.data?.engines.filter((e) => e.ready).map((e) => e.id) ?? [];
    if (ready.some((id) => connecting[id])) setConnecting((c) => Object.fromEntries(Object.entries(c).filter(([k]) => !ready.includes(k as AiCliEngine))));
    const installed = q.data?.engines.filter((e) => e.installed).map((e) => e.id) ?? [];
    if (installed.some((id) => installing[id])) setInstalling((c) => Object.fromEntries(Object.entries(c).filter(([k]) => !installed.includes(k as AiCliEngine))));
  }, [q.data, connecting, installing]);

  if (q.isLoading) return <Loading />;
  if (!q.data || !q.data.available) return null;
  const st = q.data;

  const save = async (engine: AiCliEngine, models = st.models) => {
    try {
      await api.put('/ai/cli', { engine, models });
      await qc.invalidateQueries({ queryKey: ['ai-cli'] });
      toast(t('Đã lưu'));
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  const login = async (id: AiCliEngine, mode: 'browser' | 'device' = 'browser') => {
    setConnecting((c) => ({ ...c, [id]: { url: null, code: null, message: t('Đang mở trình duyệt để đăng nhập…'), mode } }));
    try {
      const r = await api.post<{ url: string | null; code: string | null; message: string }>(`/ai/cli/${id}/login`, { mode });
      setConnecting((c) => ({ ...c, [id]: { ...r, mode } }));
    } catch (e) {
      setConnecting((c) => Object.fromEntries(Object.entries(c).filter(([k]) => k !== id)));
      toast(errMsg(e), 'error');
    }
  };
  const install = async (id: AiCliEngine) => {
    setInstalling((s) => ({ ...s, [id]: true }));
    try {
      await api.post(`/ai/cli/${id}/install`);
    } catch (e) {
      setInstalling((s) => Object.fromEntries(Object.entries(s).filter(([k]) => k !== id)));
      toast(errMsg(e), 'error');
    }
  };

  return (
    <Card
      tour="settings-ai-cli"
      title={t('AI thuê bao: Claude, Codex')}
      actions={
        <Button variant="outline" size="sm" loading={q.isFetching} onClick={() => void q.refetch()}>
          <RefreshCw size={14} /> {t('Kiểm tra lại')}
        </Button>
      }
    >
      <div className="mb-3 flex gap-2 rounded-lg bg-sky-50 p-3 text-sm text-sky-900">
        <ShieldCheck size={18} className="mt-0.5 shrink-0" />
        <p>
          {t(
            'HOLO Teacher gọi Claude hoặc Codex cài trên máy này, đăng nhập bằng thuê bao của bạn (Claude Pro/Max, ChatGPT). Không cần API key, không tính phí theo lượt, không lưu token đăng nhập. Nội dung bài học gửi AI được chuyển tới máy chủ của Anthropic hoặc OpenAI.',
          )}
        </p>
      </div>
      <div className="space-y-3">
        {st.engines.map((e) => (
          <EngineRow
            key={e.id}
            e={e}
            selected={st.engine === e.id}
            model={st.models[e.id]}
            connecting={connecting[e.id]}
            installing={!!installing[e.id]}
            onSelect={() => void save(e.id)}
            onModel={(m) => void save(st.engine, { ...st.models, [e.id]: m })}
            onLogin={(mode) => void login(e.id, mode)}
            onInstall={() => void install(e.id)}
            onInstallDone={(s) => {
              setInstalling((x) => Object.fromEntries(Object.entries(x).filter(([k]) => k !== e.id)));
              toast(tMsg(s.message), s.failed ? 'error' : 'ok');
              void q.refetch();
            }}
          />
        ))}
      </div>
    </Card>
  );
}

function statusText(e: AiCliEngineStatusDto): string {
  const meta = AI_CLI_ENGINES.find((x) => x.id === e.id)!;
  const p = { name: meta.label, plan: meta.plan };
  if (!e.installed) return t('Chưa cài {name} trên máy này.', p);
  if (!e.authenticated) return t('{name} chưa đăng nhập. Bấm "Đăng nhập bằng thuê bao" và đăng nhập tài khoản {plan} trong trình duyệt.', p);
  if (e.method === 'api') return t('{name} đang đăng nhập bằng API key (tính phí theo lượt). HOLO Teacher chỉ dùng thuê bao: hãy đăng nhập lại bằng tài khoản {plan}.', p);
  if (e.method !== 'subscription') return t('Không xác nhận được {name} đang dùng thuê bao, nên HOLO Teacher không dùng. Hãy đăng nhập lại bằng tài khoản {plan}.', p);
  return t('Sẵn sàng: {name} đăng nhập bằng thuê bao {plan}. Không dùng API key, không tính phí theo lượt.', p);
}

function EngineRow({
  e,
  selected,
  model,
  connecting,
  installing,
  onSelect,
  onModel,
  onLogin,
  onInstall,
  onInstallDone,
}: {
  e: AiCliEngineStatusDto;
  selected: boolean;
  model: string;
  connecting?: Connecting;
  installing: boolean;
  onSelect: () => void;
  onModel: (m: string) => void;
  onLogin: (mode?: 'browser' | 'device') => void;
  onInstall: () => void;
  onInstallDone: (s: InstallState) => void;
}) {
  const meta = AI_CLI_ENGINES.find((x) => x.id === e.id)!;
  const [m, setM] = useState(model);
  useEffect(() => setM(model), [model]);
  const commit = () => {
    if (m.trim() !== model) onModel(m.trim());
  };
  return (
    <div className={`rounded-lg border p-3 ${selected ? 'border-brand-500 bg-brand-50/40' : 'border-slate-200'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex cursor-pointer items-center gap-2 font-semibold">
          <input type="radio" checked={selected} onChange={onSelect} /> {meta.label}
          <span className="text-xs font-normal text-slate-500">({t('thuê bao {plan}', { plan: meta.plan })})</span>
        </label>
        {e.ready ? <Badge color="emerald">{t('Sẵn sàng (thuê bao)')}</Badge> : <Badge color="amber">{t('Chưa sẵn sàng')}</Badge>}
      </div>
      <div className="mt-2 flex flex-wrap gap-4 text-sm">
        <StatusItem ok={e.installed} label={e.installed ? t('Đã cài') : t('Chưa cài')} />
        <StatusItem ok={e.authenticated} label={e.authenticated ? t('Đã đăng nhập') : t('Chưa đăng nhập')} />
        <StatusItem ok={e.method === 'subscription'} label={e.method === 'subscription' ? t('Đang dùng thuê bao') : e.method === 'api' ? t('Đang dùng API key') : t('Chưa rõ cách tính phí')} />
        {e.version && (
          <span className="text-slate-500">
            {t('Phiên bản')}: {e.version}
          </span>
        )}
      </div>
      <p className="mt-2 text-sm text-slate-600">{statusText(e)}</p>

      {connecting && (
        <div className="mt-2 space-y-2 rounded-md border border-brand-200 bg-brand-50 p-3 text-sm text-brand-900">
          <div className="flex items-center gap-2 font-medium">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
            {connecting.mode === 'device' ? t('Đăng nhập bằng mã') : t('Đang chờ bạn đăng nhập trong trình duyệt…')}
          </div>
          <p>{tMsg(connecting.message)}</p>
          {connecting.code && (
            <div className="flex items-center gap-2">
              {t('Mã đăng nhập:')} <code className="rounded bg-white px-2 py-1 font-mono text-base font-bold tracking-widest">{connecting.code}</code>
              <CopyButton text={connecting.code} />
            </div>
          )}
          {connecting.url && (
            <a href={connecting.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold underline">
              <ExternalLink size={14} /> {connecting.mode === 'device' ? t('Mở trang nhập mã') : t('Mở trang đăng nhập')}
            </a>
          )}
          {e.id === 'codex' && connecting.mode !== 'device' && (
            <button type="button" className="block text-left underline" onClick={() => onLogin('device')}>
              {t('Trình duyệt không mở? Lấy mã đăng nhập')}
            </button>
          )}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-end gap-3">
        {e.installed && !connecting && (
          <Button variant={e.ready ? 'ghost' : 'primary'} size="sm" onClick={() => (e.ready && !window.confirm(t('Đăng nhập lại có thể tạm đăng xuất phiên hiện tại cho tới khi bạn đăng nhập xong. Tiếp tục?')) ? undefined : onLogin())}>
            <LogIn size={14} /> {e.ready ? t('Đăng nhập lại') : e.method === 'api' ? t('Đăng nhập lại bằng thuê bao') : t('Đăng nhập bằng thuê bao')}
          </Button>
        )}
        {!e.installed && !installing && (
          <Button size="sm" onClick={onInstall}>
            <Download size={14} /> {t('Cài đặt tự động')}
          </Button>
        )}
        {e.installed && (
          <label className="text-sm">
            <span className="mb-1 block text-slate-600">{t('Model (để trống = mặc định)')}</span>
            <Input
              className="h-8 w-48"
              value={m}
              list={`cli-models-${e.id}`}
              placeholder={t('mặc định')}
              onChange={(ev) => setM(ev.target.value)}
              onBlur={commit}
              onKeyDown={(ev) => ev.key === 'Enter' && commit()}
            />
            <datalist id={`cli-models-${e.id}`}>
              {meta.models.map((x) => (
                <option key={x} value={x} />
              ))}
            </datalist>
          </label>
        )}
      </div>

      {!e.installed && installing && <InstallProgress id={e.id} onDone={onInstallDone} />}
      {!e.installed && !installing && (
        <div className="mt-3 space-y-2 rounded-md border border-slate-200 p-3 text-sm">
          <div className="flex items-center gap-2 font-medium text-slate-700">
            <Terminal size={15} /> {t('Hoặc cài thủ công (dán vào PowerShell):')}
          </div>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 overflow-x-auto rounded bg-slate-100 px-2 py-1.5 font-mono text-xs">{MANUAL[e.id]}</code>
            <CopyButton text={MANUAL[e.id]} />
          </div>
          <p className="text-slate-500">{t('Cài xong, bấm "Kiểm tra lại" rồi bấm Đăng nhập.')}</p>
        </div>
      )}
    </div>
  );
}

function InstallProgress({ id, onDone }: { id: AiCliEngine; onDone: (s: InstallState) => void }) {
  const q = useQuery({ queryKey: ['ai-cli-install', id], queryFn: () => api.get<InstallState>(`/ai/cli/${id}/install-state`), refetchInterval: 2000 });
  const fired = useRef(false);
  useEffect(() => {
    if (!fired.current && q.data && (q.data.done || q.data.installed)) {
      fired.current = true;
      onDone(q.data);
    }
  }, [q.data, onDone]);
  return (
    <div className="mt-3 flex items-center gap-2 rounded-md border border-brand-200 bg-brand-50 p-3 text-sm text-brand-900">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
      {q.data?.message ? tMsg(q.data.message) : t('Đang tải và chạy trình cài đặt chính thức. Việc này có thể mất 1–2 phút.')}
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="outline"
      size="xs"
      onClick={() =>
        void navigator.clipboard.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        })
      }
    >
      {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? t('Đã sao chép') : t('Sao chép')}
    </Button>
  );
}

function StatusItem({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className={`flex items-center gap-1.5 ${ok ? 'text-emerald-700' : 'text-slate-500'}`}>
      {ok ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
      {label}
    </span>
  );
}
