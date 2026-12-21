// SPDX-License-Identifier: GPL-3.0-or-later
// Gọi lên bảng (BR-54..BR-56): chọn ngẫu nhiên không lặp, bỏ bạn vắng, ghép cặp, chia nhóm, nhãn vòng quay.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AVATAR_EMOJIS, classAvatars, isAvatar, makeGroups, pickStudents, remainingPool, rng, shortNames, shuffle, wheelTarget, withDecoys } from '@teacher/shared';
import { makeApp, setupOwner, type TestApp } from './helpers.ts';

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

describe('ảnh đại diện và trò chơi', () => {
  it('BR-58 con vật tự động không trùng trong lớp, giữ con vật/ảnh đã chọn, cùng danh sách cùng kết quả', () => {
    const list = Array.from({ length: 30 }, (_, i) => ({ id: `s${i}`, avatar: i === 3 ? '🐼' : '' }));
    const m = classAvatars(list);
    expect(m.get('s3')).toBe('🐼');
    expect(new Set(m.values()).size).toBe(30);
    expect([...m.values()].every((v) => (AVATAR_EMOJIS as readonly string[]).includes(v))).toBe(true);
    expect([...classAvatars(list).entries()]).toEqual([...m.entries()]);
    // Lớp đông hơn số con vật: vẫn có ảnh cho mọi bạn
    expect(classAvatars(Array.from({ length: 60 }, (_, i) => ({ id: `x${i}` }))).size).toBe(60);
    expect(isAvatar('')).toBe(true);
    expect(isAvatar('🦊')).toBe(true);
    expect(isAvatar('data:image/jpeg;base64,/9j/4AAQSkZJRg==')).toBe(true);
    expect(isAvatar('🍺')).toBe(false);
    expect(isAvatar('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
    expect(isAvatar('https://example.com/a.jpg')).toBe(false);
  });

  it('BR-59 đua thú / bóng bay: luôn có bạn được chọn, không trùng, ưu tiên bạn chưa gọi', () => {
    const present = ids.filter((x) => x !== 'hs10');
    const pool = ['hs1', 'hs2', 'hs3'];
    const d = withDecoys('hs2', pool, present, 6, rng(5));
    expect(d).toHaveLength(6);
    expect(d).toContain('hs2');
    expect(new Set(d).size).toBe(6);
    expect(d).toEqual(expect.arrayContaining(pool));
    expect(d).not.toContain('hs10');
    expect(withDecoys('hs1', ['hs1'], ['hs1'], 12)).toEqual(['hs1']);
  });
});

describe('ảnh đại diện học sinh qua API', () => {
  let t: TestApp;
  beforeEach(async () => {
    t = await makeApp();
  });
  afterEach(async () => {
    await t.app.close();
  });

  it('BR-58 lưu con vật hoặc ảnh; sửa không gửi ảnh thì giữ ảnh cũ; ảnh không hợp lệ bị từ chối', async () => {
    const c = await setupOwner(t.app);
    const cls = await c.ok('POST', '/classes', { name: '4A', grade: 4, schoolYear: '2026-2027' });
    const a = await c.ok('POST', `/classes/${cls.id}/students`, { fullName: 'Nguyễn Văn An', avatar: '🦊' });
    expect(a.avatar).toBe('🦊');
    const b = await c.ok('POST', `/classes/${cls.id}/students`, { fullName: 'Trần Bình' });
    expect(b.avatar).toBe('');
    const photo = 'data:image/jpeg;base64,' + 'A'.repeat(4000);
    expect((await c.ok('PUT', `/classes/${cls.id}/students/${b.id}`, { fullName: 'Trần Bình', avatar: photo })).avatar).toBe(photo);
    // Sửa tên (không kèm ảnh): giữ ảnh
    expect((await c.ok('PUT', `/classes/${cls.id}/students/${b.id}`, { fullName: 'Trần Văn Bình' })).avatar).toBe(photo);
    // Về tự động
    expect((await c.ok('PUT', `/classes/${cls.id}/students/${a.id}`, { fullName: 'Nguyễn Văn An', avatar: '' })).avatar).toBe('');
    for (const bad of ['🍺', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/jpeg;base64,' + 'A'.repeat(70_000)])
      expect((await c.req('PUT', `/classes/${cls.id}/students/${a.id}`, { fullName: 'An', avatar: bad })).statusCode).toBe(422);
    const full = await c.ok('GET', `/classes/${cls.id}`);
    expect(full.students.map((x: { avatar: string }) => x.avatar)).toEqual(['', photo]);
  });
});
