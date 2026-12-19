// SPDX-License-Identifier: GPL-3.0-or-later
// Kho học liệu cá nhân: tải file lên, phân loại môn/lớp/năm học, tìm theo tên, nhãn và nội dung (BR-40..BR-42).
// File lưu trong cơ sở dữ liệu để đi cùng bản sao lưu.
import type { z } from 'zod';
import { LIBRARY_MAX_BYTES, normalizeSearch, type LibraryFileDto, type LibraryMetaInput, type LibraryUploadInput } from '@teacher/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { badRequest, conflict } from '../core/errors.ts';
import { sha256, uuidv7 } from '../core/ids.ts';
import { ownerSql, requireOwned } from '../app/access.ts';
import { requireSubject } from './catalog.ts';
import { extractText } from './files.ts';

const COLS = `f.id, f.owner_id, f.name, f.mime, f.size, f.kind, f.subject_id, f.grade, f.school_year, f.tags, f.note, f.created_at, length(f.text_content) > 0 AS has_text, u.full_name AS owner_name`;
const FROM = `FROM library_files f JOIN users u ON u.id = f.owner_id`;

const dto = (r: Row): LibraryFileDto => ({
  id: r.id,
  name: r.name,
  mime: r.mime,
  size: r.size,
  kind: r.kind,
  subjectId: r.subject_id,
  grade: r.grade,
  schoolYear: r.school_year,
  tags: r.tags,
  note: r.note,
  hasText: !!r.has_text,
  ownerName: r.owner_name,
  createdAt: r.created_at,
});

const searchOf = (m: { name: string; tags: string; note: string }, text: string) => normalizeSearch(`${m.name} ${m.tags} ${m.note} ${text}`);

export function listFiles(
  ctx: AppContext,
  actor: Actor,
  f: {
    q?: string;
    kind?: string;
    subjectId?: string;
    grade?: number;
    schoolYear?: string;
    limit?: number;
  },
): LibraryFileDto[] {
  const o = ownerSql(actor, 'f');
  const where = [o.where];
  const params: (string | number)[] = [...o.params];
  if (f.kind) {
    where.push('f.kind = ?');
    params.push(f.kind);
  }
  if (f.subjectId) {
    where.push('f.subject_id = ?');
    params.push(f.subjectId);
  }
  if (f.grade) {
    where.push('f.grade = ?');
    params.push(f.grade);
  }
  if (f.schoolYear) {
    where.push('f.school_year = ?');
    params.push(f.schoolYear);
  }
  // Tìm nhiều từ: mọi từ đều phải có
  for (const w of normalizeSearch(f.q ?? '').split(' ').filter(Boolean).slice(0, 8)) {
    where.push('f.search_text LIKE ?');
    params.push(`%${w}%`);
  }
  return ctx.db.all<Row>(`SELECT ${COLS} ${FROM} WHERE ${where.join(' AND ')} ORDER BY f.created_at DESC LIMIT ?`, ...params, Math.min(f.limit ?? 500, 2000)).map(dto);
}

export async function uploadFile(ctx: AppContext, actor: Actor, i: z.infer<typeof LibraryUploadInput>): Promise<LibraryFileDto> {
  const buf = Buffer.from(i.dataBase64, 'base64');
  if (!buf.length) throw badRequest('File rỗng');
  if (buf.length > LIBRARY_MAX_BYTES) throw badRequest(`File quá lớn (tối đa ${LIBRARY_MAX_BYTES / 1024 / 1024} MB)`);
  if (i.subjectId) requireSubject(ctx, i.subjectId);
  const hash = sha256(buf);
  // BR-42: cùng một file đã có trong kho của giáo viên thì không lưu hai lần
  const dup = ctx.db.get<Row>('SELECT name FROM library_files WHERE owner_id = ? AND sha256 = ?', actor.userId, hash);
  if (dup) throw conflict('DUPLICATE_FILE', `File này đã có trong kho (tên "${dup.name}")`);
  const text = await extractText(i.name, i.mime, buf);
  const id = uuidv7();
  const now = ctx.now();
  ctx.db.tx(() => {
    ctx.db.run(
      `INSERT INTO library_files(id, owner_id, name, mime, size, sha256, data, kind, subject_id, grade, school_year, tags, note, text_content, search_text, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id,
      actor.userId,
      i.name,
      i.mime || 'application/octet-stream',
      buf.length,
      hash,
      buf,
      i.kind,
      i.subjectId,
      i.grade,
      i.schoolYear,
      i.tags,
      i.note,
      text,
      searchOf(i, text),
      now,
      now,
    );
    ctx.audit(actor, 'library.upload', 'library_file', id, {
      name: i.name,
      size: buf.length,
    });
  });
  return dto(ctx.db.get<Row>(`SELECT ${COLS} ${FROM} WHERE f.id = ?`, id)!);
}

export function updateFile(ctx: AppContext, actor: Actor, id: string, i: z.infer<typeof LibraryMetaInput>): LibraryFileDto {
  const cur = requireOwned(ctx, actor, 'library_files', id, 'Tài liệu');
  if (i.subjectId) requireSubject(ctx, i.subjectId);
  ctx.db.tx(() => {
    ctx.db.run(
      'UPDATE library_files SET name = ?, kind = ?, subject_id = ?, grade = ?, school_year = ?, tags = ?, note = ?, search_text = ?, updated_at = ? WHERE id = ?',
      i.name,
      i.kind,
      i.subjectId,
      i.grade,
      i.schoolYear,
      i.tags,
      i.note,
      searchOf(i, cur.text_content),
      ctx.now(),
      id,
    );
    ctx.audit(actor, 'library.update', 'library_file', id);
  });
  return dto(ctx.db.get<Row>(`SELECT ${COLS} ${FROM} WHERE f.id = ?`, id)!);
}

export function fileContent(ctx: AppContext, actor: Actor, id: string): { name: string; mime: string; data: Buffer } {
  const r = requireOwned(ctx, actor, 'library_files', id, 'Tài liệu');
  return {
    name: r.name,
    mime: r.mime,
    data: Buffer.from(r.data as Uint8Array),
  };
}

/** Chữ đã đọc từ tài liệu (dùng làm nội dung nguồn cho AI ở màn "Từ một bài học"). */
export function fileText(ctx: AppContext, actor: Actor, id: string): string {
  return requireOwned(ctx, actor, 'library_files', id, 'Tài liệu').text_content;
}

export function deleteFile(ctx: AppContext, actor: Actor, id: string): void {
  requireOwned(ctx, actor, 'library_files', id, 'Tài liệu');
  ctx.db.tx(() => {
    ctx.db.run('DELETE FROM library_files WHERE id = ?', id);
    ctx.audit(actor, 'library.delete', 'library_file', id);
  });
}
