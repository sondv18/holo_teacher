// SPDX-License-Identifier: GPL-3.0-or-later
// Các trò gọi lên bảng (BR-59): hộp quà bí mật, đua thú, bóng bay. Ai được gọi đã chọn trước (không lặp, bỏ bạn vắng);
// trò chơi chỉ là phần hiệu ứng dẫn tới bạn đó. Chạy hoàn toàn trên trình duyệt.
import { useEffect, useMemo, useRef, useState } from 'react';
import { shuffle } from '@teacher/shared';
import { cx } from './ui.tsx';
import { Avatar } from './Avatar.tsx';

// ---------- âm thanh ngắn (Web Audio, không tải file)
let audio: AudioContext | null = null;
export function beep(freq: number, ms: number, vol = 0.05, type: OscillatorType = 'sine') {
  try {
    audio ??= new AudioContext();
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.value = vol;
    g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + ms / 1000);
    o.connect(g).connect(audio.destination);
    o.start();
    o.stop(audio.currentTime + ms / 1000);
  } catch {
    // trình duyệt không hỗ trợ: bỏ qua
  }
}
export const ding = () => {
  beep(880, 180, 0.08);
  setTimeout(() => beep(1320, 320, 0.08), 150);
};

/** Thời lượng hiệu ứng (ms); trang gọi lên bảng chốt kết quả sau đúng khoảng này. */
export const GAME_MS = { giftAuto: 2600, giftDirect: 900, race: 6000, balloon: 4200 } as const;

export const GAME_CSS = `
@keyframes hc-shake { 0%,100% { transform: rotate(0) } 20% { transform: rotate(-10deg) } 40% { transform: rotate(9deg) } 60% { transform: rotate(-7deg) } 80% { transform: rotate(5deg) } }
@keyframes hc-pop { 0% { transform: scale(.3); opacity: 0 } 70% { transform: scale(1.15) } 100% { transform: scale(1); opacity: 1 } }
@keyframes hc-bob { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-12px) } }
@keyframes hc-burst { 0% { transform: scale(1); opacity: 1 } 100% { transform: scale(1.9); opacity: 0 } }
`;

export interface GameProps {
  avatars: Map<string, string>;
  labels: Map<string, string>;
  sound: boolean;
}

// ---------- Hộp quà bí mật: mỗi bạn có mặt một hộp (thứ tự trộn); bấm một hộp hoặc để máy chọn
export function GiftBoxes({
  order,
  opened,
  target,
  runKey,
  auto,
  disabled,
  onChoose,
  avatars,
  labels,
  sound,
}: GameProps & { order: string[]; opened: Set<string>; target: string | null; runKey: number; auto: boolean; disabled: boolean; onChoose: (id: string) => void }) {
  const [hop, setHop] = useState<string | null>(null);
  const [phase, setPhase] = useState<'idle' | 'hop' | 'shake' | 'open'>('idle');
  useEffect(() => {
    if (!runKey || !target) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const openAt = auto ? GAME_MS.giftAuto - GAME_MS.giftDirect : 0;
    if (auto) {
      // Nhảy qua các hộp chưa mở, chậm dần, dừng ở hộp của bạn được chọn
      const closed = order.filter((x) => !opened.has(x));
      setPhase('hop');
      let tm = 0;
      let gap = 70;
      const steps: number[] = [];
      while (tm + gap < openAt - 120) {
        steps.push(tm);
        tm += gap;
        gap *= 1.13;
      }
      steps.forEach((at, i) =>
        timers.push(
          setTimeout(() => {
            setHop(i === steps.length - 1 ? target : closed[Math.floor(Math.random() * closed.length)]!);
            if (sound) beep(900, 30, 0.03, 'triangle');
          }, at),
        ),
      );
    }
    timers.push(
      setTimeout(() => {
        setHop(target);
        setPhase('shake');
      }, openAt),
    );
    timers.push(setTimeout(() => setPhase('open'), openAt + GAME_MS.giftDirect - 150));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey]);
  const cols = order.length > 30 ? 'grid-cols-6 sm:grid-cols-8' : order.length > 16 ? 'grid-cols-5 sm:grid-cols-7' : 'grid-cols-4 sm:grid-cols-6';
  return (
    <div className={cx('grid gap-2', cols)}>
      {order.map((id, i) => {
        const isOpen = opened.has(id) || (id === target && phase === 'open');
        const active = hop === id && !isOpen;
        return (
          <button
            key={id}
            type="button"
            disabled={disabled || isOpen}
            onClick={() => onChoose(id)}
            className={cx(
              'relative flex aspect-square flex-col items-center justify-center rounded-xl border-2 transition-transform',
              isOpen ? 'border-slate-200 bg-slate-50' : 'border-amber-300 bg-amber-50 hover:scale-105',
              active && 'z-10 scale-110 border-brand-600 bg-brand-50 shadow-lg',
              id === target && phase === 'open' && 'border-brand-600 bg-brand-50',
            )}
            style={active && phase === 'shake' ? { animation: 'hc-shake .6s ease-in-out' } : undefined}
          >
            {isOpen ? (
              <span className="flex flex-col items-center gap-0.5" style={id === target ? { animation: 'hc-pop .5s ease-out' } : { opacity: 0.55 }}>
                <Avatar v={avatars.get(id) ?? ''} size={36} />
                <span className="max-w-full truncate px-1 text-xs font-semibold">{labels.get(id)}</span>
              </span>
            ) : (
              <>
                <span className="text-3xl leading-none md:text-4xl">🎁</span>
                <span className="mt-1 text-xs font-bold text-amber-700">{i + 1}</span>
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}

// ---------- Đua thú: mỗi bạn một làn, bạn được chọn về đích trước (thường bứt lên ở cuối)
export function Race({ ids, target, runKey, avatars, labels, sound }: GameProps & { ids: string[]; target: string | null; runKey: number }) {
  const [u, setU] = useState(0);
  const plan = useMemo(
    () =>
      new Map(
        ids.map((id) => {
          const win = id === target;
          return [
            id,
            {
              final: win ? 1 : 0.7 + Math.random() * 0.24,
              // bạn thắng thường bị bỏ lại giữa đường rồi bứt lên; các bạn khác có lúc dẫn đầu
              surge: win ? -(0.04 + Math.random() * 0.1) : Math.random() * 0.16,
              wob: 0.015 + Math.random() * 0.03,
              freq: 3 + Math.random() * 5,
              phi: Math.random() * Math.PI * 2,
            },
          ];
        }),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [runKey, ids.join(',')],
  );
  const raf = useRef(0);
  useEffect(() => {
    if (!runKey) return setU(0);
    const t0 = performance.now();
    let lastBeat = 0;
    const tick = (now: number) => {
      const x = Math.min(1, (now - t0) / GAME_MS.race);
      setU(x);
      if (sound && now - lastBeat > 160 && x < 1) {
        lastBeat = now;
        beep(180 + Math.random() * 60, 40, 0.04, 'square');
      }
      if (x < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey]);
  const pos = (id: string) => {
    const p = plan.get(id);
    if (!p || !u) return 0;
    const e = 1 - Math.pow(1 - u, 1.6);
    const v = p.final * e + p.surge * Math.sin(u * Math.PI) + p.wob * Math.sin(u * Math.PI * p.freq + p.phi) * (1 - u);
    return Math.max(0, Math.min(p.final, v));
  };
  const lane = ids.length > 12 ? 30 : 40;
  return (
    <div className="relative overflow-hidden rounded-xl border border-emerald-200 bg-emerald-50 py-1 pl-1 pr-8">
      <div
        className="absolute inset-y-0 right-3 w-4"
        style={{ backgroundImage: 'repeating-conic-gradient(#0f172a 0 25%, #fff 0 50%)', backgroundSize: '8px 8px' }}
        aria-hidden
      />
      {ids.map((id, i) => (
        <div key={id} className={cx('relative', i % 2 ? 'bg-emerald-100/60' : '')} style={{ height: lane }}>
          <div
            className="absolute top-0 flex h-full items-center gap-1.5 whitespace-nowrap"
            style={{ left: `calc(${pos(id) * 100}% - ${pos(id) * 7}rem)`, transition: 'none' }}
          >
            <Avatar v={avatars.get(id) ?? ''} size={lane - 6} className={(avatars.get(id) ?? '').startsWith('data:') ? '' : '-scale-x-100'} />
            <span className={cx('text-sm font-semibold', u >= 1 && id === target ? 'text-brand-700' : 'text-slate-700')}>{labels.get(id)}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------- Bóng bay: bóng lần lượt nổ, còn lại bạn được chọn
const BALLOON = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#06b6d4', '#f97316'];
export function Balloons({ ids, target, runKey, avatars, labels, sound }: GameProps & { ids: string[]; target: string | null; runKey: number }) {
  const [popped, setPopped] = useState<Set<string>>(new Set());
  const [done, setDone] = useState(false);
  const look = useMemo(() => new Map(ids.map((id, i) => [id, { color: BALLOON[i % BALLOON.length]!, delay: Math.random() * 2, dy: Math.random() * 24 }])), [ids]);
  useEffect(() => {
    setPopped(new Set());
    setDone(false);
    if (!runKey || !target) return;
    const order = shuffle(
      ids.filter((x) => x !== target),
      Math.random,
    );
    const timers: ReturnType<typeof setTimeout>[] = [];
    const span = GAME_MS.balloon - 700;
    order.forEach((id, k) => {
      // nổ nhanh lúc đầu, chậm dần khi còn ít bóng cho hồi hộp
      const at = span * Math.pow((k + 1) / order.length, 1.7);
      timers.push(
        setTimeout(() => {
          setPopped((p) => new Set(p).add(id));
          if (sound) beep(140 + Math.random() * 80, 70, 0.07, 'sawtooth');
        }, at),
      );
    });
    timers.push(setTimeout(() => setDone(true), span + 150));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey]);
  const size = ids.length > 12 ? 68 : 86;
  return (
    <div className="flex min-h-72 flex-wrap items-center justify-center gap-x-3 gap-y-6 py-4">
      {ids.map((id) => {
        const l = look.get(id)!;
        const gone = popped.has(id);
        const win = done && id === target;
        return (
          <div
            key={id}
            className="flex flex-col items-center transition-transform duration-500"
            style={{ marginTop: l.dy, transform: win ? 'scale(1.5)' : undefined, zIndex: win ? 10 : undefined }}
          >
            <div style={gone ? { animation: 'hc-burst .35s ease-out forwards' } : { animation: `hc-bob 2.4s ease-in-out ${l.delay}s infinite` }}>
              <div
                className="relative flex items-center justify-center shadow-md"
                style={{ width: size, height: size * 1.18, borderRadius: '50% 50% 48% 48% / 55% 55% 45% 45%', background: `radial-gradient(circle at 32% 28%, #ffffffaa 0 12%, ${l.color} 40%)` }}
              >
                <Avatar v={avatars.get(id) ?? ''} size={size * 0.56} ring />
                <span className="absolute -bottom-1.5 h-2.5 w-3 rounded-sm" style={{ background: l.color }} />
              </div>
              <div className="mx-auto h-6 w-px bg-slate-400" />
            </div>
            <span className={cx('-mt-1 max-w-24 truncate text-sm font-semibold', gone ? 'invisible' : 'text-slate-700')}>{labels.get(id)}</span>
          </div>
        );
      })}
    </div>
  );
}
