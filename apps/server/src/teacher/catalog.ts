// SPDX-License-Identifier: GPL-3.0-or-later
// Danh mục chương trình dùng chung: môn, bộ sách, chương/chủ đề, bài học, yêu cầu cần đạt (BR-03..BR-06).
import type { z } from 'zod';
import type { BookDto, BookInput, CatalogDto, LessonDto, LessonInput, LessonRefDto, SubjectDto, SubjectInput, UnitDto, UnitInput } from '@teacher/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { conflict, notFound } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { requireAdmin } from '../app/access.ts';

const subjectDto = (r: Row): SubjectDto => ({
  id: r.id,
  name: r.name,
  code: r.code,
  sort: r.sort,
});
const bookDto = (r: Row): BookDto => ({ id: r.id, name: r.name, note: r.note });
const unitDto = (r: Row): UnitDto => ({
  id: r.id,
  subjectId: r.subject_id,
  bookId: r.book_id,
  grade: r.grade,
  ord: r.ord,
  name: r.name,
});
const lessonDto = (r: Row): LessonDto => ({
  id: r.id,
  unitId: r.unit_id,
  ord: r.ord,
  title: r.title,
  periods: r.periods,
  objectives: r.objectives,
  content: r.content,
});

export function getCatalog(ctx: AppContext): CatalogDto {
  return {
    subjects: ctx.db.all<Row>('SELECT * FROM subjects ORDER BY sort, name COLLATE NOCASE').map(subjectDto),
    books: ctx.db.all<Row>('SELECT * FROM books ORDER BY name COLLATE NOCASE').map(bookDto),
    units: ctx.db.all<Row>('SELECT * FROM units ORDER BY grade, ord, name COLLATE NOCASE').map(unitDto),
    lessons: ctx.db.all<Row>('SELECT * FROM lessons ORDER BY ord, title COLLATE NOCASE').map(lessonDto),
  };
}

export function requireSubject(ctx: AppContext, id: string): Row {
  const r = ctx.db.get<Row>('SELECT * FROM subjects WHERE id = ?', id);
  if (!r) throw notFound('Môn học');
  return r;
}

export function lessonRef(ctx: AppContext, id: string): LessonRefDto {
  const r = ctx.db.get<Row>(
    `SELECT l.*, u.name AS unit_name, u.subject_id, u.grade, u.book_id, s.name AS subject_name, b.name AS book_name
     FROM lessons l JOIN units u ON u.id = l.unit_id JOIN subjects s ON s.id = u.subject_id LEFT JOIN books b ON b.id = u.book_id WHERE l.id = ?`,
    id,
  );
  if (!r) throw notFound('Bài học');
  return {
    ...lessonDto(r),
    unitName: r.unit_name,
    subjectId: r.subject_id,
    subjectName: r.subject_name,
    grade: r.grade,
    bookId: r.book_id,
    bookName: r.book_name,
  };
}

/** Bài học / chương phải cùng môn, cùng lớp với học liệu gắn vào (BR-06). */
export function checkPlacement(ctx: AppContext, subjectId: string, grade: number, unitId: string | null, lessonId: string | null): { unitId: string | null; lessonId: string | null } {
  requireSubject(ctx, subjectId);
  if (lessonId) {
    const l = lessonRef(ctx, lessonId);
    if (l.subjectId !== subjectId || l.grade !== grade) throw conflict('LESSON_MISMATCH', 'Bài học không thuộc môn và lớp đã chọn');
    return { unitId: l.unitId, lessonId };
  }
  if (unitId) {
    const u = ctx.db.get<Row>('SELECT * FROM units WHERE id = ?', unitId);
    if (!u) throw notFound('Chương');
    if (u.subject_id !== subjectId || u.grade !== grade) throw conflict('UNIT_MISMATCH', 'Chương không thuộc môn và lớp đã chọn');
  }
  return { unitId, lessonId: null };
}

export function saveSubject(ctx: AppContext, actor: Actor, id: string | null, i: z.infer<typeof SubjectInput>): SubjectDto {
  const now = ctx.now();
  const sid = id ?? uuidv7();
  ctx.db.tx(() => {
    if (id) {
      if (!ctx.db.run('UPDATE subjects SET name = ?, code = ?, sort = ? WHERE id = ?', i.name, i.code, i.sort, id).changes) throw notFound('Môn học');
    } else ctx.db.run('INSERT INTO subjects(id, name, code, sort, created_at) VALUES (?,?,?,?,?)', sid, i.name, i.code, i.sort, now);
    ctx.audit(actor, id ? 'subject.update' : 'subject.create', 'subject', sid, {
      name: i.name,
    });
  });
  return subjectDto(ctx.db.get<Row>('SELECT * FROM subjects WHERE id = ?', sid)!);
}

export function saveBook(ctx: AppContext, actor: Actor, id: string | null, i: z.infer<typeof BookInput>): BookDto {
  const bid = id ?? uuidv7();
  ctx.db.tx(() => {
    if (id) {
      if (!ctx.db.run('UPDATE books SET name = ?, note = ? WHERE id = ?', i.name, i.note, id).changes) throw notFound('Bộ sách');
    } else ctx.db.run('INSERT INTO books(id, name, note, created_at) VALUES (?,?,?,?)', bid, i.name, i.note, ctx.now());
    ctx.audit(actor, id ? 'book.update' : 'book.create', 'book', bid, {
      name: i.name,
    });
  });
  return bookDto(ctx.db.get<Row>('SELECT * FROM books WHERE id = ?', bid)!);
}

export function saveUnit(ctx: AppContext, actor: Actor, id: string | null, i: z.infer<typeof UnitInput>): UnitDto {
  requireSubject(ctx, i.subjectId);
  if (i.bookId && !ctx.db.get('SELECT 1 FROM books WHERE id = ?', i.bookId)) throw notFound('Bộ sách');
  const uid = id ?? uuidv7();
  ctx.db.tx(() => {
    if (id) {
      const cur = ctx.db.get<Row>('SELECT * FROM units WHERE id = ?', id);
      if (!cur) throw notFound('Chương');
      // Đổi môn/lớp khi đã có học liệu gắn vào sẽ làm lệch phân loại
      if ((cur.subject_id !== i.subjectId || cur.grade !== i.grade) && ctx.db.get('SELECT 1 FROM questions WHERE unit_id = ? LIMIT 1', id))
        throw conflict('UNIT_IN_USE', 'Chương đã có câu hỏi, không đổi được môn hoặc lớp');
      ctx.db.run('UPDATE units SET subject_id = ?, book_id = ?, grade = ?, ord = ?, name = ? WHERE id = ?', i.subjectId, i.bookId, i.grade, i.ord, i.name, id);
    } else ctx.db.run('INSERT INTO units(id, subject_id, book_id, grade, ord, name, created_at) VALUES (?,?,?,?,?,?,?)', uid, i.subjectId, i.bookId, i.grade, i.ord, i.name, ctx.now());
    ctx.audit(actor, id ? 'unit.update' : 'unit.create', 'unit', uid, {
      name: i.name,
    });
  });
  return unitDto(ctx.db.get<Row>('SELECT * FROM units WHERE id = ?', uid)!);
}

export function saveLesson(ctx: AppContext, actor: Actor, id: string | null, i: z.infer<typeof LessonInput>): LessonDto {
  const unit = ctx.db.get<Row>('SELECT * FROM units WHERE id = ?', i.unitId);
  if (!unit) throw notFound('Chương');
  const now = ctx.now();
  const lid = id ?? uuidv7();
  ctx.db.tx(() => {
    if (id) {
      const cur = ctx.db.get<Row>('SELECT l.*, u.subject_id, u.grade FROM lessons l JOIN units u ON u.id = l.unit_id WHERE l.id = ?', id);
      if (!cur) throw notFound('Bài học');
      if ((cur.subject_id !== unit.subject_id || cur.grade !== unit.grade) && ctx.db.get('SELECT 1 FROM questions WHERE lesson_id = ? LIMIT 1', id))
        throw conflict('LESSON_IN_USE', 'Bài học đã có câu hỏi, chỉ chuyển được sang chương cùng môn và lớp');
      ctx.db.run(
        'UPDATE lessons SET unit_id = ?, ord = ?, title = ?, periods = ?, objectives = ?, content = ?, updated_at = ? WHERE id = ?',
        i.unitId,
        i.ord,
        i.title,
        i.periods,
        i.objectives,
        i.content,
        now,
        id,
      );
      // Câu hỏi đi theo bài: cập nhật chương
      ctx.db.run('UPDATE questions SET unit_id = ? WHERE lesson_id = ?', i.unitId, id);
    } else
      ctx.db.run(
        'INSERT INTO lessons(id, unit_id, ord, title, periods, objectives, content, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)',
        lid,
        i.unitId,
        i.ord,
        i.title,
        i.periods,
        i.objectives,
        i.content,
        now,
        now,
      );
    ctx.audit(actor, id ? 'lesson.update' : 'lesson.create', 'lesson', lid, {
      title: i.title,
    });
  });
  return lessonDto(ctx.db.get<Row>('SELECT * FROM lessons WHERE id = ?', lid)!);
}

/** Xóa danh mục: chỉ quản trị, và chỉ khi chưa có gì dùng tới (BR-05). */
export function deleteCatalogItem(ctx: AppContext, actor: Actor, kind: 'subject' | 'book' | 'unit' | 'lesson', id: string): void {
  requireAdmin(actor);
  const uses: Record<typeof kind, [string, string][]> = {
    subject: [
      ['SELECT 1 FROM units WHERE subject_id = ? LIMIT 1', 'Môn đã có chương'],
      ['SELECT 1 FROM questions WHERE subject_id = ? LIMIT 1', 'Môn đã có câu hỏi'],
      ['SELECT 1 FROM lesson_plans WHERE subject_id = ? LIMIT 1', 'Môn đã có giáo án'],
      ['SELECT 1 FROM exams WHERE subject_id = ? LIMIT 1', 'Môn đã có đề'],
      ['SELECT 1 FROM worksheets WHERE subject_id = ? LIMIT 1', 'Môn đã có phiếu bài tập'],
      ['SELECT 1 FROM slide_decks WHERE subject_id = ? LIMIT 1', 'Môn đã có slide bài giảng'],
    ],
    book: [['SELECT 1 FROM units WHERE book_id = ? LIMIT 1', 'Bộ sách đã có chương']],
    unit: [
      ['SELECT 1 FROM lessons WHERE unit_id = ? LIMIT 1', 'Chương đã có bài học'],
      ['SELECT 1 FROM questions WHERE unit_id = ? LIMIT 1', 'Chương đã có câu hỏi'],
    ],
    lesson: [],
  };
  const table = {
    subject: 'subjects',
    book: 'books',
    unit: 'units',
    lesson: 'lessons',
  }[kind];
  ctx.db.tx(() => {
    for (const [sql, msg] of uses[kind]) if (ctx.db.get(sql, id)) throw conflict('IN_USE', `${msg}, không xóa được`);
    if (!ctx.db.run(`DELETE FROM ${table} WHERE id = ?`, id).changes) throw notFound();
    ctx.audit(actor, `${kind}.delete`, kind, id);
  });
}

// ---------- dữ liệu mẫu (tự viết, không chép sách giáo khoa)
interface SeedLesson {
  title: string;
  periods?: number;
  objectives: string[];
  content: string;
}
interface SeedUnit {
  subject: string;
  grade: number;
  name: string;
  lessons: SeedLesson[];
}

const SEED_SUBJECTS = [
  { code: 'TOAN', name: 'Toán', sort: 1 },
  { code: 'TV', name: 'Tiếng Việt', sort: 2 },
  { code: 'TA', name: 'Tiếng Anh', sort: 3 },
];

const SEED_UNITS: SeedUnit[] = [
  {
    subject: 'TOAN',
    grade: 3,
    name: 'Chủ đề 1: Bảng nhân, bảng chia',
    lessons: [
      {
        title: 'Bảng nhân 3',
        objectives: ['Lập được bảng nhân 3 từ phép cộng các số hạng bằng nhau.', 'Thuộc bảng nhân 3, vận dụng tính nhẩm.', 'Giải được bài toán thực tế có một bước tính với phép nhân 3.'],
        content:
          'Phép nhân là cách viết gọn của phép cộng các số hạng bằng nhau: 3 + 3 + 3 + 3 = 3 × 4 = 12. Bảng nhân 3: 3 × 1 = 3, 3 × 2 = 6, … 3 × 10 = 30. Mỗi kết quả liền sau hơn kết quả liền trước 3 đơn vị.',
      },
      {
        title: 'Bảng nhân 4',
        objectives: ['Lập được bảng nhân 4.', 'Thuộc bảng nhân 4, vận dụng tính nhẩm và giải toán.'],
        content: 'Bảng nhân 4: 4 × 1 = 4 đến 4 × 10 = 40. Ví dụ thực tế: mỗi xe ô tô có 4 bánh, 5 xe có 4 × 5 = 20 bánh.',
      },
      {
        title: 'Bảng chia 3',
        objectives: ['Lập được bảng chia 3 từ bảng nhân 3.', 'Vận dụng bảng chia 3 để chia đều thành 3 phần.'],
        content: 'Từ 3 × 4 = 12 suy ra 12 : 3 = 4. Bảng chia 3: 3 : 3 = 1 đến 30 : 3 = 10. Chia đều 15 cái kẹo cho 3 bạn, mỗi bạn được 15 : 3 = 5 cái.',
      },
      {
        title: 'Một phần mấy',
        objectives: ['Nhận biết được 1/2, 1/3, 1/4, 1/5 của một hình, một nhóm đồ vật.', 'Tìm được một phần mấy của một số trong trường hợp đơn giản.'],
        content: 'Chia một hình thành 3 phần bằng nhau, tô màu 1 phần là đã tô 1/3 hình. 1/3 của 12 quả cam là 12 : 3 = 4 quả.',
      },
    ],
  },
  {
    subject: 'TOAN',
    grade: 3,
    name: 'Chủ đề 2: Hình học và đo lường',
    lessons: [
      {
        title: 'Hình tròn, tâm, bán kính, đường kính',
        objectives: ['Nhận biết được hình tròn, tâm, bán kính, đường kính.', 'Vẽ được hình tròn bằng compa.'],
        content: 'Trong một hình tròn, đường kính dài gấp 2 lần bán kính. Mọi bán kính của một hình tròn đều bằng nhau.',
      },
      {
        title: 'Chu vi hình chữ nhật',
        objectives: ['Biết cách tính chu vi hình chữ nhật.', 'Giải được bài toán thực tế liên quan đến chu vi hình chữ nhật.'],
        content: 'Chu vi hình chữ nhật bằng chiều dài cộng chiều rộng rồi nhân với 2 (cùng đơn vị đo). Ví dụ: dài 6 cm, rộng 4 cm, chu vi là (6 + 4) × 2 = 20 cm.',
      },
    ],
  },
  {
    subject: 'TOAN',
    grade: 2,
    name: 'Chủ đề 1: Phép cộng, phép trừ trong phạm vi 100',
    lessons: [
      {
        title: 'Phép cộng có nhớ trong phạm vi 100',
        periods: 2,
        objectives: ['Thực hiện được phép cộng có nhớ số có hai chữ số với số có một, hai chữ số.', 'Đặt tính đúng, tính đúng, giải bài toán có lời văn một bước.'],
        content: 'Đặt tính thẳng cột: hàng đơn vị thẳng hàng đơn vị. Cộng từ phải sang trái; hàng đơn vị được 10 trở lên thì viết chữ số hàng đơn vị, nhớ 1 sang hàng chục. Ví dụ 38 + 25 = 63.',
      },
    ],
  },
  {
    subject: 'TV',
    grade: 3,
    name: 'Chủ điểm: Những trải nghiệm thú vị',
    lessons: [
      {
        title: 'Đọc: Chuyến đi thăm vườn (bài đọc mẫu)',
        periods: 2,
        objectives: [
          'Đọc đúng, rõ ràng bài đọc; ngắt nghỉ hơi đúng ở dấu câu.',
          'Hiểu nội dung: niềm vui khi được trải nghiệm, khám phá thiên nhiên.',
          'Biết chia sẻ một trải nghiệm đáng nhớ của bản thân.',
        ],
        content:
          'Bài đọc mẫu (tự soạn): Sáng chủ nhật, Lan theo bố về thăm vườn của ông. Hàng bưởi trĩu quả, đàn ong bay rộn ràng quanh những khóm hoa. Ông dạy Lan cách tưới cây vào buổi sáng sớm để cây không bị héo. Lan thích nhất là được tự tay hái quả bưởi đầu tiên tặng bà.',
      },
      {
        title: 'Luyện từ và câu: Từ chỉ sự vật, hoạt động',
        objectives: ['Tìm được từ chỉ sự vật, từ chỉ hoạt động trong câu, đoạn văn.', 'Đặt được câu có từ chỉ sự vật và từ chỉ hoạt động.'],
        content: 'Từ chỉ sự vật: người, con vật, đồ vật, cây cối (ông, Lan, ong, bưởi). Từ chỉ hoạt động: tưới, hái, bay, dạy.',
      },
      {
        title: 'Viết: Đoạn văn kể về một trải nghiệm',
        objectives: ['Viết được đoạn văn 4–5 câu kể về một trải nghiệm của em.', 'Câu văn đúng ngữ pháp, có cảm xúc.'],
        content: 'Gợi ý: Em đã trải nghiệm điều gì? Ở đâu, với ai? Em đã làm những gì? Cảm xúc của em ra sao?',
      },
    ],
  },
  {
    subject: 'TA',
    grade: 3,
    name: 'Unit 1: Greetings',
    lessons: [
      {
        title: 'Lesson 1: Hello and goodbye',
        objectives: ['Chào hỏi, tạm biệt bằng tiếng Anh: Hello, Hi, Goodbye, Bye.', 'Giới thiệu tên: My name is …'],
        content: 'Vocabulary: hello, hi, goodbye, bye, name. Sentence patterns: Hello. I am Nam. / Hi, Nam. My name is Mai. / Goodbye. – Bye.',
      },
      {
        title: 'Lesson 2: How are you?',
        objectives: ['Hỏi thăm sức khỏe và trả lời: How are you? – I am fine, thank you.'],
        content: 'Sentence patterns: How are you? – I am fine, thank you. And you? – I am fine, too.',
      },
    ],
  },
  {
    subject: 'TA',
    grade: 3,
    name: 'Unit 2: My family',
    lessons: [
      {
        title: 'Lesson 1: Family members',
        objectives: ['Nhận biết và gọi tên thành viên gia đình: father, mother, brother, sister.', 'Giới thiệu thành viên gia đình: This is my …'],
        content: 'Vocabulary: father, mother, brother, sister, grandfather, grandmother. Sentence pattern: This is my mother. / Who is this? – It is my brother.',
      },
    ],
  },
];

/** Thêm danh mục mẫu một lần cho mỗi cơ sở dữ liệu (giáo viên sửa, xóa, bổ sung tự do). */
export function seedCatalog(ctx: AppContext): boolean {
  if (ctx.getMeta('catalog_seeded') || ctx.db.get('SELECT 1 FROM subjects LIMIT 1')) return false;
  const now = ctx.now();
  ctx.db.tx(() => {
    const sid: Record<string, string> = {};
    for (const s of SEED_SUBJECTS) {
      sid[s.code] = uuidv7();
      ctx.db.run('INSERT INTO subjects(id, name, code, sort, created_at) VALUES (?,?,?,?,?)', sid[s.code]!, s.name, s.code, s.sort, now);
    }
    const book = uuidv7();
    ctx.db.run('INSERT INTO books(id, name, note, created_at) VALUES (?,?,?,?)', book, 'Bộ sách mẫu', 'Dữ liệu mẫu tự soạn để thử phần mềm; đổi thành bộ sách trường đang dùng.', now);
    SEED_UNITS.forEach((u, ui) => {
      const uid = uuidv7();
      ctx.db.run('INSERT INTO units(id, subject_id, book_id, grade, ord, name, created_at) VALUES (?,?,?,?,?,?,?)', uid, sid[u.subject]!, book, u.grade, ui + 1, u.name, now);
      u.lessons.forEach((l, li) =>
        ctx.db.run(
          'INSERT INTO lessons(id, unit_id, ord, title, periods, objectives, content, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)',
          uuidv7(),
          uid,
          li + 1,
          l.title,
          l.periods ?? 1,
          l.objectives.join('\n'),
          l.content,
          now,
          now,
        ),
      );
    });
    ctx.setMeta('catalog_seeded', String(now));
  });
  return true;
}
