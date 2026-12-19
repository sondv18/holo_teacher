// SPDX-License-Identifier: GPL-3.0-or-later
// Dữ kiện cho checklist người mới, đọc từ API có sẵn (chỉ GET, không sửa server).
// Mỗi dữ kiện đọc riêng: lỗi/thiếu quyền => undefined (coi như chưa biết, việc đó chưa đánh dấu).
import { apiGet } from './adapter.ts';
import type { Facts, Viewer } from './types.ts';

async function safe<T>(fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn();
  } catch {
    return undefined;
  }
}

export async function loadFacts(_v: Viewer): Promise<Facts> {
  // Tổng quan (GET /dashboard) đã có số lượng học liệu của tài khoản => một lần gọi đủ cho checklist.
  const d = await safe(() =>
    apiGet<{ counts: { plans: number; questions: number; exams: number; worksheets: number; library: number; classes: number } }>('/dashboard'),
  );
  const c = d?.counts;
  return {
    hasLibrary: c ? c.library > 0 : undefined,
    hasPlan: c ? c.plans > 0 : undefined,
    hasQuestion: c ? c.questions > 0 : undefined,
    hasExam: c ? c.exams > 0 : undefined,
    hasWorksheet: c ? c.worksheets > 0 : undefined,
    hasClass: c ? c.classes > 0 : undefined,
  };
}
