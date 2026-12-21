// SPDX-License-Identifier: GPL-3.0-or-later
// Gọi lên bảng theo danh sách lớp (BR-54..BR-59): vòng quay, chạy tên, hộp quà bí mật, đua thú, bóng bay; gọi 1 bạn, theo cặp,
// chia nhóm, kèm câu hỏi của bài; hiện ảnh đại diện (con vật hoặc ảnh) của học sinh.
// Chạy hoàn toàn trên trình duyệt: danh sách lớp không gửi đi đâu, không dùng AI. Lượt đã gọi, bạn vắng lưu trên máy này.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Expand, RotateCcw, Shuffle, Undo2, Volume2, VolumeX } from 'lucide-react';
import { classAvatars, letterOf, makeGroups, pickStudents, remainingPool, shortNames, shuffle, TF_OPTIONS, wheelTarget, withDecoys, type ClassDto, type QuestionDto, type StudentDto } from '@teacher/shared';
import { Avatar } from '../components/Avatar.tsx';
import { Balloons, beep, ding, GAME_CSS, GAME_MS, GiftBoxes, Race } from '../components/CallGames.tsx';
import { api } from '../lib/api.ts';
import { t } from '../lib/i18n.ts';
import { toast } from '../lib/store.ts';
import { useCatalog } from '../lib/teacher.ts';
import { LessonPicker, type Placement } from '../components/LessonPicker.tsx';
import { Badge, Button, Card, Input, Loading, PageHeader, cx } from '../components/ui.tsx';

type ClassFull = ClassDto & { students: StudentDto[] };
type Mode = 'one' | 'pair' | 'groups';
type Style = 'wheel' | 'slot' | 'gift' | 'race' | 'balloon';
const STYLES: Style[] = ['wheel', 'slot', 'gift', 'race', 'balloon'];
/** Trận đua / chùm bóng có tối đa bấy nhiêu bạn cho dễ nhìn trên máy chiếu. */
const RACE_MAX = 12;
const BALLOON_MAX = 15;
interface Game {
  ids: string[];
  target: string | null;
  runKey: number;
  auto: boolean;
}

// ---------- lưu trên máy (chỉ mã học sinh, không lưu tên)
interface Saved {
  called: string[];
  absent: string[];
  absentDay: string;
  sound: boolean;
  style: Style;
}
const today = () => new Date().toLocaleDateString('sv');
function load(classId: string): Saved {
  const def: Saved = { called: [], absent: [], absentDay: today(), sound: true, style: 'wheel' };
  try {
    const s = { ...def, ...(JSON.parse(localStorage.getItem(`holo-call:${classId}`) ?? '{}') as Partial<Saved>) };
    if (!STYLES.includes(s.style)) s.style = 'wheel';
    // BR-54: danh sách vắng chỉ dùng trong ngày
    return s.absentDay === today() ? s : { ...s, absent: [], absentDay: today() };
  } catch {
    return def;
  }
}

const COLORS = ['#2563eb', '#f59e0b', '#16a34a', '#db2777', '#7c3aed', '#0891b2', '#ea580c', '#65a30d'];
const SPIN_MS = 4500;

export default function CallBoard() {
  const { id = '' } = useParams();
  const c = useQuery({ queryKey: ['class', id], queryFn: () => api.get<ClassFull>(`/classes/${id}`) });
  if (c.error) return <div className="text-sm text-red-700">{t('Không mở được lớp này')}</div>;
  if (!c.data) return <Loading />;
  return <Board cls={c.data} />;
}

function Board({ cls }: { cls: ClassFull }) {
  const cat = useCatalog().data;
  const [s, setS] = useState<Saved>(() => load(cls.id));
  useEffect(() => {
    localStorage.setItem(`holo-call:${cls.id}`, JSON.stringify(s));
  }, [cls.id, s]);
  const ids = useMemo(() => cls.students.map((x) => x.id), [cls.students]);
  const byId = useMemo(() => new Map(cls.students.map((x) => [x.id, x])), [cls.students]);
  const avatars = useMemo(() => classAvatars(cls.students), [cls.students]);
  const labels = useMemo(() => {
    const ls = shortNames(cls.students.map((x) => x.fullName));
    return new Map(cls.students.map((x, i) => [x.id, ls[i]!]));
  }, [cls.students]);
  // Bỏ mã không còn trong lớp (học sinh đã xóa)
  const called = s.called.filter((x) => byId.has(x));
  const absent = s.absent.filter((x) => byId.has(x));
  const pool = remainingPool(ids, called, absent);
  const name = (sid: string) => byId.get(sid)?.fullName ?? '';
  const orderOf = (sid: string) => called.indexOf(sid) + 1;
  const present = ids.length - absent.length;
  const presentIds = ids.filter((x) => !absent.includes(x));
  const presentKey = presentIds.join(',');
  // Hộp quà: mỗi bạn có mặt một hộp, thứ tự trộn (giữ nguyên tới khi danh sách có mặt đổi)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const giftOrder = useMemo(() => shuffle(presentIds, Math.random), [presentKey]);

  const [mode, setMode] = useState<Mode>('one');
  const [picked, setPicked] = useState<string[]>([]);
  const [spinning, setSpinning] = useState(false);
  const [angle, setAngle] = useState(0);
  // Danh sách trên vòng quay đứng yên trong lúc quay
  const [wheelIds, setWheelIds] = useState<string[]>([]);
  const [flash, setFlash] = useState<string[]>([]);
  const [game, setGame] = useState<Game>({ ids: [], target: null, runKey: 0, auto: true });
  const [showCard, setShowCard] = useState(true);
  const [groupSize, setGroupSize] = useState(4);
  const [groups, setGroups] = useState<string[][]>([]);
  const stage = useRef<HTMLDivElement>(null);

  // Câu hỏi kèm theo (BR-57)
  const [withQ, setWithQ] = useState(false);
  const [place, setPlace] = useState<Placement | null>(null);
  const pl = place ?? { subjectId: cat?.subjects[0]?.id ?? '', grade: cls.grade, unitId: null, lessonId: null };
  const qs = useQuery({
    queryKey: ['questions', 'call', pl.lessonId],
    queryFn: () => api.get<QuestionDto[]>(`/questions?lessonId=${pl.lessonId}`),
    enabled: withQ && !!pl.lessonId,
  });
  const [usedQ, setUsedQ] = useState<string[]>([]);
  const [q, setQ] = useState<QuestionDto | null>(null);
  const [showAns, setShowAns] = useState(false);
  const drawQuestion = useCallback(() => {
    const list = qs.data ?? [];
    if (!list.length) return setQ(null);
    let left = list.filter((x) => !usedQ.includes(x.id));
    if (!left.length) {
      left = list;
      setUsedQ([]);
    }
    const next = left[Math.floor(Math.random() * left.length)]!;
    setUsedQ((u) => [...u, next.id]);
    setQ(next);
    setShowAns(false);
  }, [qs.data, usedQ]);

  const finish = useCallback(
    (who: string[]) => {
      setSpinning(false);
      setPicked(who);
      setShowCard(true);
      setS((x) => ({ ...x, called: [...x.called.filter((c) => byId.has(c)), ...who.filter((w) => !x.called.includes(w))] }));
      if (s.sound) ding();
      if (withQ) drawQuestion();
    },
    [byId, s.sound, withQ, drawQuestion],
  );

  const go = useCallback(() => {
    if (spinning) return;
    if (mode === 'groups') {
      const pres = ids.filter((x) => !absent.includes(x));
      if (pres.length < 2) return toast(t('Cần ít nhất 2 bạn có mặt để chia nhóm'), 'info');
      setGroups(makeGroups(pres, groupSize));
      if (s.sound) ding();
      return;
    }
    const n = mode === 'pair' ? 2 : 1;
    const who = pickStudents(ids, called, absent, n);
    if (!who.length) return toast(t('Không còn bạn nào có mặt để gọi'), 'info');
    if (!pool.length) {
      toast(t('Cả lớp đã được gọi. Bắt đầu vòng mới.'), 'info');
      setS((x) => ({ ...x, called: [] }));
    }
    setPicked([]);
    setSpinning(true);
    const target = who[0]!;
    const fresh = pool.length ? pool : presentIds;
    if (mode === 'one' && s.style === 'gift') {
      setGame({ ids: [], target, runKey: Date.now(), auto: true });
      setTimeout(() => finish(who), GAME_MS.giftAuto);
      return;
    }
    if (mode === 'one' && (s.style === 'race' || s.style === 'balloon')) {
      const race = s.style === 'race';
      setGame({ ids: withDecoys(target, fresh, presentIds, race ? RACE_MAX : BALLOON_MAX), target, runKey: Date.now(), auto: true });
      setTimeout(() => finish(who), race ? GAME_MS.race + 200 : GAME_MS.balloon);
      return;
    }
    if (mode === 'one' && s.style === 'wheel') {
      const list = pool.length ? pool : ids.filter((x) => !absent.includes(x));
      setWheelIds(list);
      const idx = list.indexOf(who[0]!);
      setAngle((a) => wheelTarget(a, idx, list.length, 6, Math.random() - 0.5));
      setTimeout(() => finish(who), SPIN_MS + 80);
      // Tiếng tích chậm dần theo vòng quay
      if (s.sound) {
        let tm = 0;
        let gap = 35;
        while (tm < SPIN_MS - 300) {
          const at = tm;
          setTimeout(() => beep(1400, 25, 0.03), at);
          tm += gap;
          gap *= 1.09;
        }
      }
      return;
    }
    // Chạy tên: đổi tên liên tục, chậm dần rồi dừng ở bạn được chọn
    const pres = ids.filter((x) => !absent.includes(x));
    let tm = 0;
    let gap = 50;
    while (tm < 2600) {
      const at = tm;
      setTimeout(() => {
        setFlash(Array.from({ length: n }, () => pres[Math.floor(Math.random() * pres.length)]!));
        if (s.sound) beep(1200, 20, 0.03);
      }, at);
      tm += gap;
      gap *= 1.12;
    }
    setTimeout(() => {
      setFlash([]);
      finish(who);
    }, tm + 100);
  }, [spinning, mode, ids, absent, groupSize, s.sound, s.style, called, pool, presentIds, finish]);

  /** Hộp quà: học sinh tự chọn một hộp chưa mở. */
  const chooseBox = (id: string) => {
    if (spinning || called.includes(id) || absent.includes(id)) return;
    setPicked([]);
    setSpinning(true);
    setGame({ ids: [], target: id, runKey: Date.now(), auto: false });
    setTimeout(() => finish([id]), GAME_MS.giftDirect);
  };
  const gp = { avatars, labels, sound: s.sound };
  const card = !spinning && picked.length > 0 && showCard && (
    <button type="button" className="absolute inset-0 z-20 flex items-center justify-center" title={t('Bấm để ẩn')} onClick={() => setShowCard(false)}>
      <Result picked={picked} name={name} avatar={(x) => avatars.get(x) ?? ''} orderOf={orderOf} total={present} />
    </button>
  );

  // Phím cách / Enter để quay (khi không gõ trong ô nhập)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(tag)) return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        go();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  const setAbsent = (sid: string, v: boolean) => setS((x) => ({ ...x, absent: v ? [...x.absent, sid] : x.absent.filter((a) => a !== sid), absentDay: today() }));
  const undo = () => {
    if (!picked.length) return;
    setS((x) => ({ ...x, called: x.called.filter((c) => !picked.includes(c)) }));
    setPicked([]);
  };
  const markAbsent = () => {
    setS((x) => ({ ...x, called: x.called.filter((c) => !picked.includes(c)), absent: [...x.absent, ...picked], absentDay: today() }));
    setPicked([]);
  };
  const newRound = () => {
    if (called.length && !confirm(t('Bắt đầu vòng mới? Danh sách đã gọi sẽ được xóa.'))) return;
    setS((x) => ({ ...x, called: [] }));
    setPicked([]);
  };
  const fullscreen = () => void stage.current?.requestFullscreen?.().catch(() => undefined);

  if (!cls.students.length)
    return (
      <div>
        <Header cls={cls} />
        <Card>
          {t('Lớp chưa có học sinh.')}{' '}
          <Link className="text-brand-700 underline" to={`/classes/${cls.id}`}>
            {t('Thêm học sinh hoặc nhập từ Excel')}
          </Link>
        </Card>
      </div>
    );

  return (
    <div>
      <Header
        cls={cls}
        actions={
          <>
            <Button variant="outline" title={s.sound ? t('Tắt âm thanh') : t('Bật âm thanh')} onClick={() => setS((x) => ({ ...x, sound: !x.sound }))}>
              {s.sound ? <Volume2 size={16} /> : <VolumeX size={16} />}
            </Button>
            <Button variant="outline" onClick={fullscreen}>
              <Expand size={16} /> {t('Toàn màn hình')}
            </Button>
          </>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <div ref={stage} className="min-w-0 space-y-4 [&:fullscreen]:overflow-auto [&:fullscreen]:bg-white [&:fullscreen]:p-6">
          <style>{GAME_CSS}</style>
          <Card>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <Seg<Mode>
                value={mode}
                onChange={(m) => {
                  setMode(m);
                  setPicked([]);
                }}
                items={[
                  { id: 'one', label: t('Gọi 1 bạn') },
                  { id: 'pair', label: t('Gọi theo cặp') },
                  { id: 'groups', label: t('Chia nhóm') },
                ]}
              />
              {mode === 'one' && (
                <Seg<Style>
                  value={s.style}
                  onChange={(v) => {
                    setS((x) => ({ ...x, style: v }));
                    setPicked([]);
                    setGame({ ids: [], target: null, runKey: 0, auto: true });
                  }}
                  items={[
                    { id: 'wheel', label: t('Vòng quay') },
                    { id: 'slot', label: t('Chạy tên') },
                    { id: 'gift', label: t('Hộp quà bí mật') },
                    { id: 'race', label: t('Đua thú') },
                    { id: 'balloon', label: t('Bóng bay') },
                  ]}
                />
              )}
              {mode === 'groups' && (
                <label className="flex items-center gap-2 text-sm">
                  {t('Khoảng')}
                  <Input type="number" className="h-9 w-16" min={2} max={10} value={groupSize} onChange={(e) => setGroupSize(Math.max(2, Math.min(10, Number(e.target.value) || 2)))} />
                  {t('bạn mỗi nhóm')}
                </label>
              )}
            </div>

            {mode === 'groups' ? (
              <GroupsView groups={groups} name={name} />
            ) : mode === 'one' && s.style === 'wheel' ? (
              <div className="relative">
                <Wheel ids={(spinning || picked.length) && wheelIds.length ? wheelIds : pool} labels={labels} avatars={avatars} angle={angle} spinning={spinning} />
                {card}
              </div>
            ) : mode === 'one' && s.style === 'gift' ? (
              <div className="relative min-h-[22rem]">
                <p className="mb-2 text-center text-sm text-slate-500">{t('Mời một bạn chọn hộp quà, hoặc bấm Quay để máy chọn.')}</p>
                <GiftBoxes {...gp} order={giftOrder} opened={new Set(called)} target={game.target} runKey={game.runKey} auto={game.auto} disabled={spinning} onChoose={chooseBox} />
                {card}
              </div>
            ) : mode === 'one' && (s.style === 'race' || s.style === 'balloon') ? (
              <div className="relative min-h-[22rem]">
                {s.style === 'race' ? (
                  <Race {...gp} ids={game.ids.length ? game.ids : pool.slice(0, RACE_MAX)} target={game.target} runKey={game.ids.length ? game.runKey : 0} />
                ) : (
                  <Balloons {...gp} ids={game.ids.length ? game.ids : pool.slice(0, BALLOON_MAX)} target={game.target} runKey={game.ids.length ? game.runKey : 0} />
                )}
                {card}
              </div>
            ) : (
              <div className="flex min-h-64 flex-col items-center justify-center gap-4">
                {spinning ? (
                  <div className="flex flex-wrap justify-center gap-4">
                    {flash.map((f, i) => (
                      <div key={i} className="flex min-w-64 flex-col items-center gap-2 rounded-2xl bg-slate-100 px-8 py-6 text-center text-4xl font-bold text-slate-500 md:text-5xl">
                        <Avatar v={avatars.get(f) ?? ''} size={72} />
                        {name(f)}
                      </div>
                    ))}
                  </div>
                ) : (
                  <Result picked={picked} name={name} avatar={(x) => avatars.get(x) ?? ''} orderOf={orderOf} total={present} />
                )}
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <Button className="h-12 px-8 text-base" onClick={go} disabled={spinning}>
                <Shuffle size={18} /> {mode === 'groups' ? t('Chia nhóm') : picked.length ? t('Gọi bạn khác') : t('Quay')}
              </Button>
              {mode !== 'groups' && picked.length > 0 && (
                <>
                  <Button variant="outline" onClick={undo} title={t('Bạn này chưa lên bảng, để gọi lại sau')}>
                    <Undo2 size={16} /> {t('Gọi lại sau')}
                  </Button>
                  {picked.length === 1 && (
                    <Button variant="outline" onClick={markAbsent}>
                      {t('Bạn này vắng')}
                    </Button>
                  )}
                </>
              )}
            </div>
            <p className="mt-2 text-center text-xs text-slate-500">
              {mode === 'groups'
                ? t('{n} bạn có mặt', { n: present })
                : t('Còn {left}/{total} bạn chưa được gọi trong vòng này · Phím cách để quay', { left: pool.length, total: present })}
            </p>
          </Card>

          <Card
            title={
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={withQ} onChange={(e) => setWithQ(e.target.checked)} />
                {t('Kèm câu hỏi của bài')}
              </label>
            }
          >
            {!withQ ? (
              <p className="text-sm text-slate-500">{t('Bật để mỗi lần gọi bốc ngẫu nhiên một câu hỏi của bài trong ngân hàng cho bạn được gọi trả lời.')}</p>
            ) : (
              <>
                <LessonPicker value={pl} onChange={setPlace} />
                {pl.lessonId && qs.data && !qs.data.length && <p className="mt-3 text-sm text-amber-700">{t('Bài này chưa có câu hỏi trong ngân hàng.')}</p>}
                {q && <QuestionBox q={q} showAns={showAns} onShow={() => setShowAns(true)} onNext={drawQuestion} />}
                {!q && !!qs.data?.length && (
                  <Button className="mt-3" variant="outline" onClick={drawQuestion}>
                    {t('Bốc một câu hỏi')}
                  </Button>
                )}
              </>
            )}
          </Card>
        </div>

        <Card
          title={t('Có mặt {a}/{b}', { a: present, b: ids.length })}
          actions={
            <Button size="xs" variant="ghost" onClick={newRound} title={t('Xóa danh sách đã gọi, bắt đầu lại từ đầu')}>
              <RotateCcw size={14} /> {t('Vòng mới')}
            </Button>
          }
        >
          <p className="mb-2 text-xs text-slate-500">{t('Tích ô "Vắng" cho bạn nghỉ hôm nay. Danh sách chỉ lưu trên máy này, không gửi đi đâu.')}</p>
          <ul className="max-h-[60vh] divide-y divide-slate-100 overflow-y-auto text-sm">
            {cls.students.map((st) => {
              const isAbsent = absent.includes(st.id);
              const ord = orderOf(st.id);
              return (
                <li key={st.id} className={cx('flex items-center gap-2 py-1.5', isAbsent && 'text-slate-400 line-through')}>
                  <Avatar v={avatars.get(st.id) ?? ''} size={24} className={isAbsent ? 'opacity-40' : ''} />
                  <span className="flex-1 truncate">{st.fullName}</span>
                  {ord > 0 && <Badge color="emerald">{t('Đã gọi #{n}', { n: ord })}</Badge>}
                  <label className="flex shrink-0 items-center gap-1 text-xs no-underline">
                    <input type="checkbox" checked={isAbsent} onChange={(e) => setAbsent(st.id, e.target.checked)} />
                    {t('Vắng')}
                  </label>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </div>
  );
}

/** Nút chọn dạng viên (dễ bấm khi chiếu lên bảng). */
function Seg<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { id: T; label: string }[] }) {
  return (
    <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-1">
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          onClick={(e) => {
            onChange(it.id);
            // nhả tiêu điểm để phím cách vẫn dùng để quay
            e.currentTarget.blur();
          }}
          className={cx('whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-semibold', value === it.id ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600 hover:text-slate-900')}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

function Header({ cls, actions }: { cls: ClassFull; actions?: ReactNode }) {
  return (
    <PageHeader
      back={
        <Link to={`/classes/${cls.id}`} className="text-brand-700">
          ← {t('Lớp {name}', { name: cls.name })}
        </Link>
      }
      title={t('Gọi lên bảng')}
      subtitle={t('Quay ngẫu nhiên theo danh sách lớp, không gọi trùng tới khi cả lớp đã lên bảng.')}
      actions={actions}
    />
  );
}

function Result({ picked, name, avatar, orderOf, total }: { picked: string[]; name: (id: string) => string; avatar: (id: string) => string; orderOf: (id: string) => number; total: number }) {
  if (!picked.length) return <div className="text-center text-lg text-slate-400">{t('Bấm Quay để gọi một bạn')}</div>;
  return (
    <div className="flex flex-wrap justify-center gap-4">
      {picked.map((p) => (
        <div key={p} className="min-w-56 rounded-2xl border-4 border-brand-500 bg-brand-50/95 px-8 py-6 text-center shadow-2xl">
          <Avatar v={avatar(p)} size={96} className="mx-auto mb-2" ring />
          <div className="text-4xl font-extrabold text-brand-800 md:text-6xl">{name(p)}</div>
          <div className="mt-2 text-sm text-slate-500">{t('Lượt {n}/{total}', { n: orderOf(p), total })}</div>
        </div>
      ))}
    </div>
  );
}

function Wheel({ ids, labels, avatars, angle, spinning }: { ids: string[]; labels: Map<string, string>; avatars: Map<string, string>; angle: number; spinning: boolean }) {
  const n = ids.length;
  if (!n) return <div className="flex h-72 w-72 items-center justify-center rounded-full bg-slate-100 text-center text-sm text-slate-500">{t('Cả lớp đã được gọi')}</div>;
  const seg = 360 / n;
  const font = Math.max(4.2, Math.min(9, 160 / n));
  // Ảnh đại diện sát vành, tên vào trong; vòng quá đông thì chỉ để tên
  const av = n <= 30 ? Math.min(13, Math.max(7, seg * 0.9)) : 0;
  const pt = (deg: number, r: number) => [r * Math.sin((deg * Math.PI) / 180), -r * Math.cos((deg * Math.PI) / 180)] as const;
  return (
    <div className="mx-auto w-full max-w-[min(60vh,26rem)]">
      <svg viewBox="-102 -108 204 210" className="w-full">
        <defs>
          <clipPath id="wheel-av">
            <circle r={av / 2 || 6} />
          </clipPath>
        </defs>
        <g style={{ transform: `rotate(${angle}deg)`, transition: spinning ? `transform ${SPIN_MS}ms cubic-bezier(0.15, 0.6, 0.1, 1)` : 'none', transformOrigin: '0 0' }}>
          {ids.map((sid, i) => {
            const a0 = i * seg;
            const a1 = (i + 1) * seg;
            const [x0, y0] = pt(a0, 100);
            const [x1, y1] = pt(a1, 100);
            const mid = a0 + seg / 2;
            const label = (labels.get(sid) ?? '').slice(0, 14);
            return (
              <g key={sid}>
                {n === 1 ? <circle r={100} fill={COLORS[0]} /> : <path d={`M0 0 L${x0} ${y0} A100 100 0 ${seg > 180 ? 1 : 0} 1 ${x1} ${y1} Z`} fill={COLORS[i % COLORS.length]} stroke="#fff" strokeWidth={0.6} />}
                {av > 0 && (
                  <g transform={`rotate(${mid - 90}) translate(${94 - av / 2} 0) rotate(90)`}>
                    {(avatars.get(sid) ?? '').startsWith('data:') ? (
                      <image href={avatars.get(sid)} x={-av / 2} y={-av / 2} width={av} height={av} clipPath="url(#wheel-av)" preserveAspectRatio="xMidYMid slice" />
                    ) : (
                      <text textAnchor="middle" dominantBaseline="central" fontSize={av * 0.8}>
                        {avatars.get(sid)}
                      </text>
                    )}
                  </g>
                )}
                <text transform={`rotate(${mid - 90}) translate(${av ? 92 - av - 1 : 92} 0)`} textAnchor="end" dominantBaseline="middle" fontSize={font} fontWeight={700} fill="#fff" style={{ fontFamily: 'Arial, sans-serif' }}>
                  {label}
                </text>
              </g>
            );
          })}
        </g>
        <circle r={9} fill="#fff" stroke="#0f172a" strokeWidth={1.5} />
        <path d="M-7 -107 L7 -107 L0 -92 Z" fill="#0f172a" />
      </svg>
    </div>
  );
}

function GroupsView({ groups, name }: { groups: string[][]; name: (id: string) => string }) {
  if (!groups.length) return <div className="py-12 text-center text-lg text-slate-400">{t('Bấm Chia nhóm để chia ngẫu nhiên các bạn có mặt')}</div>;
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {groups.map((g, i) => (
        <div key={i} className="rounded-xl border-2 p-3" style={{ borderColor: COLORS[i % COLORS.length] }}>
          <div className="mb-1 font-bold" style={{ color: COLORS[i % COLORS.length] }}>
            {t('Nhóm {n}', { n: i + 1 })}
          </div>
          <ul className="space-y-0.5 text-base">
            {g.map((sid) => (
              <li key={sid}>{name(sid)}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function QuestionBox({ q, showAns, onShow, onNext }: { q: QuestionDto; showAns: boolean; onShow: () => void; onNext: () => void }) {
  const opts = q.type === 'tf' ? TF_OPTIONS : q.options;
  const right = q.answer.trim().toUpperCase().charCodeAt(0) - 65;
  const objective = q.type === 'mcq' || q.type === 'tf';
  return (
    <div className="mt-4 rounded-xl bg-slate-50 p-4">
      <div className="whitespace-pre-line text-xl font-semibold md:text-2xl">{q.stem}</div>
      {objective && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {opts.map((o, i) => (
            <div key={i} className={cx('rounded-lg border px-3 py-2 text-lg', showAns && i === right ? 'border-emerald-600 bg-emerald-600 font-bold text-white' : 'border-slate-200 bg-white')}>
              {letterOf(i)}. {o}
            </div>
          ))}
        </div>
      )}
      {showAns && (!objective || q.explanation) && (
        <div className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-emerald-900">
          {!objective && (
            <div>
              <b>{t('Đáp án')}:</b> {q.answer}
            </div>
          )}
          {q.explanation && <div className="text-sm">{q.explanation}</div>}
        </div>
      )}
      <div className="mt-3 flex gap-2">
        {!showAns && (
          <Button size="sm" onClick={onShow}>
            {t('Hiện đáp án')}
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={onNext}>
          {t('Câu khác')}
        </Button>
      </div>
    </div>
  );
}

