// SPDX-License-Identifier: GPL-3.0-or-later
// Phân quyền: chủ hệ thống / quản trị / giáo viên (xem docs/02-dac-ta.md mục 2).

export type SystemRole = 'owner' | 'admin' | 'member';

export const SYSTEM_ROLES: SystemRole[] = ['owner', 'admin', 'member'];

export const ROLE_LABELS: Record<SystemRole, string> = {
  owner: 'Chủ hệ thống',
  admin: 'Quản trị',
  member: 'Giáo viên',
};

/** Chủ và quản trị: cấu hình AI, người dùng, xóa danh mục; thấy dữ liệu của mọi giáo viên. */
export const isSystemAdmin = (r: SystemRole) => r === 'owner' || r === 'admin';
