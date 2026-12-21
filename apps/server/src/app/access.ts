// SPDX-License-Identifier: GPL-3.0-or-later
// Kiểm tra quyền. Mọi API đi qua đây; giao diện ẩn nút chỉ để tiện dùng.
// BR-02: học liệu (giáo án, câu hỏi, đề, phiếu, kho, lớp) thuộc giáo viên tạo ra; chủ/quản trị thấy tất cả.
// Không phải của mình → 404 (không lộ bản ghi tồn tại).
import { isSystemAdmin } from '@teacher/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { forbidden, notFound } from '../core/errors.ts';

export function requireAdmin(actor: Actor): void {
  if (!isSystemAdmin(actor.role)) throw forbidden();
}

export type OwnedTable = 'lesson_plans' | 'questions' | 'exams' | 'worksheets' | 'slide_decks' | 'library_files' | 'classes';

/** Lấy bản ghi thuộc giáo viên (admin: mọi bản ghi). */
export function requireOwned(ctx: AppContext, actor: Actor, table: OwnedTable, id: string, what: string): Row {
  const r = ctx.db.get<Row>(`SELECT * FROM ${table} WHERE id = ?`, id);
  if (!r || (r.owner_id !== actor.userId && !isSystemAdmin(actor.role))) throw notFound(what);
  return r;
}

/** Điều kiện SQL lọc bản ghi actor được thấy (alias bảng tùy chọn). */
export function ownerSql(actor: Actor, alias = ''): { where: string; params: string[] } {
  if (isSystemAdmin(actor.role)) return { where: '1=1', params: [] };
  return { where: `${alias ? alias + '.' : ''}owner_id = ?`, params: [actor.userId] };
}
