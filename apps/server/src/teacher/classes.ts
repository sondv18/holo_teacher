// SPDX-License-Identifier: GPL-3.0-or-later
// Lớp học tối thiểu cho V2: lớp, năm học, danh sách học sinh, nhập Excel (BR-50..BR-53).
// Dữ liệu học sinh không bao giờ được gửi cho AI trong bản 0.1.
import type { z } from 'zod';
import type { ClassDto, ClassInput, StudentDto, StudentInput } from '@teacher/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { conflict, notFound } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { ownerSql, requireOwned } from '../app/access.ts';

const classDto = (r: Row): ClassDto => ({
  id: r.id,
  name: r.name,
  grade: r.grade,
  schoolYear: r.school_year,
  note: r.note,
  archived: !!r.archived,
  studentCount: r.student_count ?? 0,
  ownerName: r.owner_name,
});
const studentDto = (r: Row): StudentDto => ({
  id: r.id,
  classId: r.class_id,
  ord: r.ord,
  code: r.code,
  fullName: r.full_name,
  gender: r.gender,
  birthDate: r.birth_date,
  parentName: r.parent_name,
  parentPhone: r.parent_phone,
  note: r.note,
  avatar: r.avatar ?? '',
});

const SELECT = `SELECT c.*, u.full_name AS owner_name, (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id) AS student_count FROM classes c JOIN users u ON u.id = c.owner_id`;

export function listClasses(ctx: AppContext, actor: Actor, f: { schoolYear?: string; archived?: boolean }): ClassDto[] {
  const o = ownerSql(actor, 'c');
  const where = [o.where, 'c.archived = ?'];
  const params: (string | number)[] = [...o.params, f.archived ? 1 : 0];
  if (f.schoolYear) {
    where.push('c.school_year = ?');
    params.push(f.schoolYear);
  }
  return ctx.db.all<Row>(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY c.school_year DESC, c.grade, c.name COLLATE NOCASE`, ...params).map(classDto);
}

export function getClass(ctx: AppContext, actor: Actor, id: string): ClassDto & { students: StudentDto[] } {
  requireOwned(ctx, actor, 'classes', id, 'Lớp');
  return {
    ...classDto(ctx.db.get<Row>(`${SELECT} WHERE c.id = ?`, id)!),
    students: ctx.db.all<Row>('SELECT * FROM students WHERE class_id = ? ORDER BY ord', id).map(studentDto),
  };
}

export function saveClass(ctx: AppContext, actor: Actor, id: string | null, i: z.infer<typeof ClassInput>): ClassDto {
  const cid = id ?? uuidv7();
  const now = ctx.now();
  // BR-50: một giáo viên không có hai lớp trùng tên trong cùng năm học
  const dup = ctx.db.get('SELECT 1 FROM classes WHERE owner_id = ? AND school_year = ? AND name = ? COLLATE NOCASE AND id <> ?', actor.userId, i.schoolYear, i.name, cid);
  if (dup) throw conflict('CLASS_EXISTS', `Lớp ${i.name} năm học ${i.schoolYear} đã có`);
  ctx.db.tx(() => {
    if (id) {
      requireOwned(ctx, actor, 'classes', id, 'Lớp');
      ctx.db.run('UPDATE classes SET name = ?, grade = ?, school_year = ?, note = ?, archived = ?, updated_at = ? WHERE id = ?', i.name, i.grade, i.schoolYear, i.note, i.archived, now, id);
    } else
      ctx.db.run(
        'INSERT INTO classes(id, owner_id, name, grade, school_year, note, archived, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)',
        cid,
        actor.userId,
        i.name,
        i.grade,
        i.schoolYear,
        i.note,
        i.archived,
        now,
        now,
      );
    ctx.audit(actor, id ? 'class.update' : 'class.create', 'class', cid, {
      name: i.name,
    });
  });
  return classDto(ctx.db.get<Row>(`${SELECT} WHERE c.id = ?`, cid)!);
}

export function deleteClass(ctx: AppContext, actor: Actor, id: string): void {
  requireOwned(ctx, actor, 'classes', id, 'Lớp');
  ctx.db.tx(() => {
    ctx.db.run('DELETE FROM classes WHERE id = ?', id);
    ctx.audit(actor, 'class.delete', 'class', id);
  });
}

/** Mã học sinh trong lớp: HS001, HS002… theo thứ tự thêm (BR-51). */
function nextCode(ctx: AppContext, classId: string): { ord: number; code: string } {
  const r = ctx.db.get<Row>('SELECT COALESCE(MAX(ord), 0) AS m FROM students WHERE class_id = ?', classId)!;
  const ord = r.m + 1;
  return { ord, code: `HS${String(ord).padStart(3, '0')}` };
}

function insertStudent(ctx: AppContext, classId: string, i: z.infer<typeof StudentInput>, now: number): string {
  const { ord, code } = nextCode(ctx, classId);
  const id = uuidv7(now);
  ctx.db.run(
    'INSERT INTO students(id, class_id, ord, code, full_name, gender, birth_date, parent_name, parent_phone, note, avatar, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
    id,
    classId,
    ord,
    code,
    i.fullName,
    i.gender,
    i.birthDate,
    i.parentName,
    i.parentPhone,
    i.note,
    i.avatar ?? '',
    now,
    now,
  );
  return id;
}

export function saveStudent(ctx: AppContext, actor: Actor, classId: string, id: string | null, i: z.infer<typeof StudentInput>): StudentDto {
  requireOwned(ctx, actor, 'classes', classId, 'Lớp');
  const now = ctx.now();
  const sid = ctx.db.tx(() => {
    if (id) {
      if (
        !ctx.db.run(
          'UPDATE students SET full_name = ?, gender = ?, birth_date = ?, parent_name = ?, parent_phone = ?, note = ?, avatar = COALESCE(?, avatar), updated_at = ? WHERE id = ? AND class_id = ?',
          i.fullName,
          i.gender,
          i.birthDate,
          i.parentName,
          i.parentPhone,
          i.note,
          i.avatar ?? null,
          now,
          id,
          classId,
        ).changes
      )
        throw notFound('Học sinh');
      ctx.audit(actor, 'student.update', 'student', id);
      return id;
    }
    const nid = insertStudent(ctx, classId, i, now);
    ctx.audit(actor, 'student.create', 'student', nid);
    return nid;
  });
  return studentDto(ctx.db.get<Row>('SELECT * FROM students WHERE id = ?', sid)!);
}

export function deleteStudent(ctx: AppContext, actor: Actor, classId: string, id: string): void {
  requireOwned(ctx, actor, 'classes', classId, 'Lớp');
  ctx.db.tx(() => {
    if (!ctx.db.run('DELETE FROM students WHERE id = ? AND class_id = ?', id, classId).changes) throw notFound('Học sinh');
    ctx.audit(actor, 'student.delete', 'student', id);
  });
}

export const STUDENT_SHEET_COLUMNS = ['STT', 'Họ và tên', 'Giới tính', 'Ngày sinh', 'Họ tên phụ huynh', 'Điện thoại', 'Ghi chú'];

/** "12/09/2018", "2018-09-12" → yyyy-mm-dd. */
export function parseBirthDate(s: string): string | null {
  const t = s.trim();
  if (!t) return '';
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t);
  if (m) return `${m[1]}-${m[2]!.padStart(2, '0')}-${m[3]!.padStart(2, '0')}`;
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t);
  if (m) return `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`;
  return null;
}

export interface StudentImportResult {
  created: number;
  skipped: number;
  errors: { ref: string; message: string }[];
  students: (z.infer<typeof StudentInput> & {
    ref: string;
    duplicate: boolean;
  })[];
}

/**
 * Nhập danh sách học sinh từ bảng (dòng 1 là tiêu đề). BR-52: bỏ qua học sinh đã có trong lớp (trùng họ tên và ngày sinh);
 * BR-53: xem trước, chỉ ghi khi commit, lỗi dòng nào báo dòng đó.
 */
export function importStudents(ctx: AppContext, actor: Actor, classId: string, rows: string[][], commit: boolean): StudentImportResult {
  requireOwned(ctx, actor, 'classes', classId, 'Lớp');
  const res: StudentImportResult = {
    created: 0,
    skipped: 0,
    errors: [],
    students: [],
  };
  const head = (rows[0] ?? []).map((h) => h.trim().toLowerCase());
  const col = (n: string) => head.indexOf(n.toLowerCase());
  if (col('Họ và tên') < 0) {
    res.errors.push({ ref: 'Dòng 1', message: 'Thiếu cột "Họ và tên"' });
    return res;
  }
  const existing = new Set(ctx.db.all<Row>('SELECT full_name, birth_date FROM students WHERE class_id = ?', classId).map((r) => `${r.full_name.toLowerCase()}|${r.birth_date}`));
  for (let n = 1; n < rows.length; n++) {
    const r = rows[n]!;
    const get = (name: string) => (col(name) >= 0 ? (r[col(name)] ?? '').trim() : '');
    const fullName = get('Họ và tên').replace(/\s+/g, ' ');
    if (!fullName) continue;
    const ref = `Dòng ${n + 1}`;
    const birth = parseBirthDate(get('Ngày sinh'));
    if (birth === null) {
      res.errors.push({
        ref,
        message: `Ngày sinh "${get('Ngày sinh')}" không đúng dạng ngày/tháng/năm`,
      });
      continue;
    }
    const g = get('Giới tính').toLowerCase();
    const gender: '' | 'M' | 'F' = /^(nam|m|male)$/.test(g) ? 'M' : /^(nữ|nu|f|female)$/.test(g) ? 'F' : '';
    const key = `${fullName.toLowerCase()}|${birth}`;
    const duplicate = existing.has(key);
    existing.add(key);
    res.students.push({
      fullName,
      gender,
      birthDate: birth,
      parentName: get('Họ tên phụ huynh'),
      parentPhone: get('Điện thoại'),
      note: get('Ghi chú'),
      ref,
      duplicate,
    });
  }
  if (commit) {
    ctx.db.tx(() => {
      const now = ctx.now();
      for (const s of res.students) {
        if (s.duplicate) continue;
        insertStudent(ctx, classId, s, now);
        res.created++;
      }
      ctx.audit(actor, 'student.import', 'class', classId, {
        created: res.created,
      });
    });
  }
  res.skipped = res.students.filter((s) => s.duplicate).length;
  return res;
}
