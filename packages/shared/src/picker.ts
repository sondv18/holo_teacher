// SPDX-License-Identifier: GPL-3.0-or-later
// Gọi học sinh lên bảng (BR-54..BR-56): chọn ngẫu nhiên không lặp, bỏ bạn vắng, ghép cặp, chia nhóm.
// Hàm thuần, nhận hàm ngẫu nhiên để test được; chạy hoàn toàn trên trình duyệt, không gửi danh sách lớp đi đâu.

import { shuffle } from './exam.ts';

export type Rand = () => number;

/** BR-54: bạn được gọi là bạn có mặt và chưa được gọi trong vòng này. */
export function remainingPool(ids: readonly string[], called: readonly string[], absent: readonly string[]): string[] {
  const c = new Set(called);
  const a = new Set(absent);
  return ids.filter((id) => !c.has(id) && !a.has(id));
}

/**
 * Chọn n bạn khác nhau, ưu tiên bạn chưa được gọi; vòng còn ít hơn n bạn thì lấy thêm bạn có mặt khác
 * (vd. ghép cặp khi chỉ còn 1 bạn chưa gọi). Trả về rỗng nếu không còn ai có mặt.
 */
export function pickStudents(ids: readonly string[], called: readonly string[], absent: readonly string[], n: number, rand: Rand = Math.random): string[] {
  const pool = remainingPool(ids, called, absent);
  const first = shuffle(pool, rand).slice(0, n);
  if (first.length >= n) return first;
  const taken = new Set(first);
  const present = remainingPool(ids, [], absent).filter((id) => !taken.has(id));
  return [...first, ...shuffle(present, rand).slice(0, n - first.length)];
}

/** BR-56: chia nhóm ngẫu nhiên khoảng size bạn; các nhóm chênh nhau không quá 1 bạn. */
export function makeGroups(ids: readonly string[], size: number, rand: Rand = Math.random): string[][] {
  if (!ids.length) return [];
  const k = Math.max(1, Math.round(ids.length / Math.max(1, size)));
  const groups: string[][] = Array.from({ length: k }, () => []);
  shuffle([...ids], rand).forEach((id, i) => groups[i % k]!.push(id));
  return groups;
}

/**
 * Nhãn ngắn trên vòng quay: gọi bằng tên (chữ cuối); trùng tên thì thêm chữ đệm, vẫn trùng thì để họ tên đầy đủ.
 * "Nguyễn Văn An" → "An"; hai bạn "Lê Thị Mai", "Trần Ngọc Mai" → "Thị Mai", "Ngọc Mai".
 */
export function shortNames(names: readonly string[]): string[] {
  const words = names.map((n) => n.trim().split(/\s+/).filter(Boolean));
  const tail = (w: string[], k: number) => w.slice(-k).join(' ');
  const count = (k: number) => {
    const m = new Map<string, number>();
    for (const w of words) m.set(tail(w, k).toLowerCase(), (m.get(tail(w, k).toLowerCase()) ?? 0) + 1);
    return m;
  };
  const c1 = count(1);
  const c2 = count(2);
  return words.map((w, i) => {
    if (!w.length) return names[i] ?? '';
    if (c1.get(tail(w, 1).toLowerCase()) === 1) return tail(w, 1);
    if (w.length > 2 && c2.get(tail(w, 2).toLowerCase()) === 1) return tail(w, 2);
    return w.join(' ');
  });
}

/** Góc quay (độ, theo chiều kim đồng hồ) để ô thứ index của vòng n ô dừng dưới kim ở đỉnh, quay thêm vài vòng. */
export function wheelTarget(current: number, index: number, n: number, turns = 6, jitter = 0): number {
  const seg = 360 / n;
  // Ô i nằm từ i·seg tới (i+1)·seg tính từ đỉnh theo chiều kim đồng hồ; đưa tâm ô (cộng độ lệch nhỏ) về 0°
  const want = (360 - (index + 0.5 + jitter * 0.8) * seg) % 360;
  const base = current - (((current % 360) + 360) % 360);
  let target = base + turns * 360 + ((want + 360) % 360);
  if (target - current < turns * 360) target += 360;
  return target;
}

// ---------- ảnh đại diện học sinh (BR-58)
/** Con vật dùng làm ảnh đại diện: một ký tự emoji, không cần ký tự biến thể, có từ Emoji 12 trở về trước để Windows 10 hiện được. */
export const AVATAR_EMOJIS = [
  '🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🐔',
  '🐧', '🐦', '🐤', '🦆', '🦉', '🦄', '🐴', '🐝', '🐞', '🦋', '🐢', '🦖', '🦕', '🐙', '🦀', '🐠',
  '🐬', '🐳', '🦈', '🐊', '🦒', '🦘', '🦔', '🦥', '🦦', '🦩', '🦚', '🐘', '🦛', '🐌', '🦓', '🐑',
] as const;
/** Ảnh tải lên: JPEG/PNG/WebP đã thu nhỏ trên trình duyệt, tối đa ~45 KB. */
export const AVATAR_PHOTO_MAX = 60_000;
const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;
export const isAvatarPhoto = (v: string) => v.length <= AVATAR_PHOTO_MAX && PHOTO_RE.test(v);
/** '' = tự động; một con vật trong danh sách; hoặc ảnh. */
export const isAvatar = (v: string) => v === '' || (AVATAR_EMOJIS as readonly string[]).includes(v) || isAvatarPhoto(v);

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
/**
 * Ảnh đại diện hiển thị cho cả lớp: bạn đã chọn giữ nguyên; bạn "tự động" được gán một con vật theo mã,
 * tránh trùng con vật của bạn khác trong lớp (hết con vật thì mới trùng). Cùng danh sách → cùng kết quả.
 */
export function classAvatars(students: readonly { id: string; avatar?: string }[]): Map<string, string> {
  const out = new Map<string, string>();
  const used = new Set<string>();
  for (const s of students) {
    if (!s.avatar) continue;
    out.set(s.id, s.avatar);
    used.add(s.avatar);
  }
  const n = AVATAR_EMOJIS.length;
  for (const s of students) {
    if (s.avatar) continue;
    const start = hash(s.id) % n;
    let pick: string = AVATAR_EMOJIS[start]!;
    for (let k = 0; k < n; k++) {
      const e = AVATAR_EMOJIS[(start + k) % n]!;
      if (!used.has(e)) {
        pick = e;
        break;
      }
    }
    used.add(pick);
    out.set(s.id, pick);
  }
  return out;
}
/** Màu nền dịu cho ô ảnh đại diện con vật. */
export function avatarColor(v: string): string {
  const C = ['#dbeafe', '#fef3c7', '#dcfce7', '#fce7f3', '#ede9fe', '#cffafe', '#ffedd5', '#ecfccb'];
  return C[hash(v) % C.length]!;
}

/**
 * Các bạn cùng xuất hiện trong trò chơi (đua thú, bóng bay): bạn được chọn + tối đa max-1 bạn khác,
 * ưu tiên bạn chưa được gọi; thứ tự trộn để không lộ ai được chọn.
 */
export function withDecoys(target: string, pool: readonly string[], present: readonly string[], max: number, rand: Rand = Math.random): string[] {
  const others = [...shuffle(pool.filter((x) => x !== target), rand), ...shuffle(present.filter((x) => x !== target && !pool.includes(x)), rand)];
  return shuffle([target, ...others.slice(0, Math.max(0, max - 1))], rand);
}
