// SPDX-License-Identifier: GPL-3.0-or-later
// Chữ sót từ khuôn gốc (phần mềm viết nội dung / bài đăng) không được còn trong giao diện và từ điển của HOLO Teacher.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOTS = ['apps/web/src', 'apps/server/src', 'packages/shared/src'];
const BAD = /viết bài|người viết|kế hoạch nội dung|gợi ý tiêu đề|Nghiệm thu|Bước Định hướng|bài đăng|'articles'|\bwriters?\b/i;

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? files(p) : /\.tsx?$/.test(d.name) ? [p] : [];
  });
}

describe('chữ sót từ khuôn', () => {
  it('không còn câu của phần mềm viết nội dung trong mã nguồn và en.ts', () => {
    const hits: string[] = [];
    for (const r of ROOTS)
      for (const f of files(path.resolve(__dirname, '..', r)))
        fs.readFileSync(f, 'utf8')
          .split('\n')
          .forEach((l, i) => BAD.test(l) && hits.push(`${path.relative(process.cwd(), f)}:${i + 1}: ${l.trim().slice(0, 100)}`));
    expect(hits).toEqual([]);
  });
});
