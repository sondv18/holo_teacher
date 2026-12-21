// SPDX-License-Identifier: GPL-3.0-or-later
// Gọi lên bảng (BR-54..BR-56): chọn ngẫu nhiên không lặp, bỏ bạn vắng, ghép cặp, chia nhóm, nhãn vòng quay.
import { describe, expect, it } from 'vitest';
import { makeGroups, pickStudents, remainingPool, rng, shortNames, shuffle, wheelTarget } from '@teacher/shared';

const ids = Array.from({ length: 10 }, (_, i) => `hs${i + 1}`);

describe('gọi lên bảng', () => {
  it('BR-54 cả lớp lần lượt được gọi, không ai bị gọi hai lần trong một vòng, bỏ bạn vắng', () => {
    const r = rng(7);
    const absent = ['hs3', 'hs8'];
    const called: string[] = [];
    for (let k = 0; k < 8; k++) {
      const [id] = pickStudents(ids, called, absent, 1, r);
      expect(id).toBeDefined();
      expect(called).not.toContain(id);
      expect(absent).not.toContain(id);
      called.push(id!);
    }
    expect(remainingPool(ids, called, absent)).toEqual([]);
    expect(new Set(called).size).toBe(8);
  });

  it('BR-55 ghép cặp: ưu tiên bạn chưa gọi; còn 1 bạn thì ghép với một bạn có mặt khác; cả lớp vắng thì rỗng', () => {
    const r = rng(3);
    const called = ids.filter((id) => id !== 'hs5');
    const pair = pickStudents(ids, called, ['hs1'], 2, r);
    expect(pair[0]).toBe('hs5');
    expect(pair).toHaveLength(2);
    expect(pair[1]).not.toBe('hs5');
    expect(pair[1]).not.toBe('hs1');
    expect(pickStudents(ids, [], ids, 1, r)).toEqual([]);
    expect(pickStudents(['a'], [], [], 2, r)).toEqual(['a']);
  });

  it('BR-56 chia nhóm: mỗi bạn đúng một nhóm, các nhóm chênh nhau không quá 1', () => {
    for (const [n, size, groups] of [
      [10, 4, 3],
      [35, 4, 9],
      [7, 2, 4],
      [3, 5, 1],
    ] as const) {
      const list = Array.from({ length: n }, (_, i) => `x${i}`);
      const g = makeGroups(list, size, rng(n));
      expect(g).toHaveLength(groups);
      expect(g.flat().sort()).toEqual([...list].sort());
      const sizes = g.map((x) => x.length);
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    }
    expect(makeGroups([], 4)).toEqual([]);
  });

  it('trộn không làm mất hay lặp phần tử; nhãn vòng quay gọi bằng tên, trùng tên thì thêm chữ đệm', () => {
    expect(shuffle(ids, rng(1)).sort()).toEqual([...ids].sort());
    expect(shortNames(['Nguyễn Văn An', 'Lê Thị Mai', 'Trần Ngọc Mai', 'Phạm Bình', 'Võ Bình', 'Hoa'])).toEqual(['An', 'Thị Mai', 'Ngọc Mai', 'Phạm Bình', 'Võ Bình', 'Hoa']);
  });

  it('vòng quay dừng đúng ô đã chọn, luôn quay thêm ít nhất số vòng đặt ra', () => {
    for (const n of [2, 7, 35]) {
      for (let i = 0; i < n; i++) {
        for (const cur of [0, 123, 4000]) {
          const t = wheelTarget(cur, i, n, 5, 0.3);
          expect(t - cur).toBeGreaterThanOrEqual(5 * 360);
          // Góc của tâm ô sau khi quay phải nằm dưới kim (0°), sai lệch nhỏ hơn nửa ô
          const seg = 360 / n;
          const at = ((((i + 0.5) * seg + t) % 360) + 360) % 360;
          const off = Math.min(at, 360 - at);
          expect(off).toBeLessThan(seg / 2);
        }
      }
    }
  });
});
