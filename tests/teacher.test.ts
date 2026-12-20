// SPDX-License-Identifier: GPL-3.0-or-later
// Nghiệp vụ HOLO Teacher qua API (fastify inject). Tên test theo mã quy tắc BR-xx trong docs/02-dac-ta.md.
// AI dùng máy chủ giả lập trên máy, không gọi API thật.
import ExcelJS from 'exceljs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { indexOfLetter, variantQuestions, type CatalogDto, type ExamDto } from '@teacher/shared';
import { seedCatalog } from '../apps/server/src/teacher/catalog.ts';
import { docxText } from '../apps/server/src/teacher/files.ts';
import { Client, fakeOpenAI, makeApp, setupOwner, sseEvents, type TestApp } from './helpers.ts';

let t: TestApp;
let owner: Client;
let cat: CatalogDto;
const lessonId = (title: string) => cat.lessons.find((l) => l.title === title)!.id;
const toan = () => cat.subjects.find((s) => s.code === 'TOAN')!.id;

beforeEach(async () => {
  t = await makeApp();
  seedCatalog(t.ctx);
  owner = await setupOwner(t.app);
  cat = await owner.ok('GET', '/catalog');
});
afterEach(async () => {
  await t.app.close();
});

async function teacher(username: string): Promise<Client> {
  await owner.ok('POST', '/users', { username, fullName: `GV ${username}`, role: 'member', password: 'giaovien123' });
  const c = new Client(t.app);
  await c.login(username, 'giaovien123');
  return c;
}

/** Thêm n câu trắc nghiệm vào bài: đáp án đúng là "đúng-i", 3 phương án nhiễu. */
async function addMcq(c: Client, lesson: string, level: number, n: number, tag = '') {
  for (let i = 0; i < n; i++) {
    const correct = (i + level) % 4;
    const options = [0, 1, 2, 3].map((k) => (k === correct ? `đúng-${tag}${level}-${i}` : `sai-${tag}${level}-${i}-${k}`));
    await c.ok('POST', '/questions', { subjectId: toan(), grade: 3, lessonId: lessonId(lesson), level, type: 'mcq', stem: `Câu ${tag}${level}-${i}?`, options, answer: 'ABCD'[correct], points: 0.5 });
  }
}

async function xlsx(rows: (string | number)[][]): Promise<string> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('S');
  for (const r of rows) ws.addRow(r);
  return Buffer.from(await wb.xlsx.writeBuffer()).toString('base64');
}

describe('danh mục chương trình', () => {
  it('BR-03 dữ liệu mẫu tiểu học Toán, Tiếng Việt, Tiếng Anh; chỉ thêm một lần', async () => {
    expect(cat.subjects.map((s) => s.name)).toEqual(['Toán', 'Tiếng Việt', 'Tiếng Anh']);
    expect(cat.lessons.length).toBeGreaterThan(8);
    expect(seedCatalog(t.ctx)).toBe(false);
    const l = await owner.ok('GET', `/lessons/${lessonId('Bảng nhân 3')}`);
    expect(l).toMatchObject({ subjectName: 'Toán', grade: 3 });
    expect(l.objectives).toContain('bảng nhân 3');
  });

  it('BR-05 chỉ quản trị xóa danh mục, và chỉ khi chưa dùng tới', async () => {
    const gv = await teacher('gv1');
    const unit = cat.units.find((u) => u.subjectId === toan() && u.grade === 3)!;
    expect((await gv.req('DELETE', `/catalog/units/${unit.id}`)).statusCode).toBe(403);
    expect((await owner.req('DELETE', `/catalog/units/${unit.id}`)).json().code).toBe('IN_USE');
    const s = await gv.ok('POST', '/catalog/subjects', { name: 'Đạo đức', code: 'DD' });
    expect((await owner.req('DELETE', `/catalog/subjects/${s.id}`)).statusCode).toBe(200);
  });

  it('BR-06 học liệu gắn bài phải cùng môn, cùng lớp', async () => {
    const tv = cat.subjects.find((s) => s.code === 'TV')!.id;
    const r = await owner.req('POST', '/questions', { subjectId: tv, grade: 3, lessonId: lessonId('Bảng nhân 3'), level: 1, type: 'fill', stem: 'x', answer: 'y' });
    expect(r.json().code).toBe('LESSON_MISMATCH');
  });
});

describe('giáo án', () => {
  it('BR-10 chế độ không AI: soạn từ mẫu trống 4 hoạt động, không cần mạng', async () => {
    expect((await owner.ok('GET', '/ai/mode')).mode).toBe('off');
    const d = await owner.ok('GET', `/plans/draft?lessonId=${lessonId('Bảng nhân 3')}&durationMin=35`);
    expect(d.title).toBe('Bảng nhân 3');
    expect(d.data.activities.map((a: any) => a.kind)).toEqual(['warmup', 'explore', 'practice', 'apply']);
    expect(d.data.activities.reduce((a: number, b: any) => a + b.minutes, 0)).toBe(35);
    expect(d.data.objectives).toContain('Lập được bảng nhân 3');
    // Bấm AI khi đang tắt AI: báo rõ, không gọi ra ngoài
    const r = await owner.req('POST', '/ai/run', { task: 'lesson_plan', lessonId: lessonId('Bảng nhân 3') });
    expect(r.statusCode).toBe(409);
    expect(r.json().code).toBe('AI_OFF');
    const p = await owner.ok('POST', '/plans', { title: d.title, lessonId: lessonId('Bảng nhân 3'), subjectId: d.subjectId, grade: d.grade, durationMin: 35, data: d.data, source: 'template' });
    expect(p.lessonTitle).toBe('Bảng nhân 3');
  });

  it('BR-11 tổng phút các hoạt động phải bằng thời lượng', async () => {
    const d = await owner.ok('GET', `/plans/draft?lessonId=${lessonId('Bảng nhân 4')}`);
    d.data.activities[0].minutes += 5;
    const r = await owner.req('POST', '/plans', { title: 'x', lessonId: lessonId('Bảng nhân 4'), subjectId: toan(), grade: 3, durationMin: 35, data: d.data });
    expect(r.statusCode).toBe(422);
    expect(r.json().message).toContain('40 phút');
  });

  it('BR-13 BR-14 lưu mẫu, tạo giáo án mới từ mẫu cho bài khác; xuất Word', async () => {
    const d = await owner.ok('GET', `/plans/draft?lessonId=${lessonId('Bảng nhân 3')}`);
    d.data.activities[0].teacher = 'Trò chơi "Truyền điện" ôn bảng nhân';
    const p = await owner.ok('POST', '/plans', { title: d.title, lessonId: lessonId('Bảng nhân 3'), subjectId: toan(), grade: 3, durationMin: 35, data: d.data });
    const tpl = await owner.ok('POST', `/plans/${p.id}/template`, { name: 'Mẫu tiết bảng nhân' });
    expect(tpl.isTemplate).toBe(true);
    expect((await owner.ok('GET', '/plans?templates=1')).map((x: any) => x.templateName)).toEqual(['Mẫu tiết bảng nhân']);
    expect(await owner.ok('GET', '/plans')).toHaveLength(1);
    const copy = await owner.ok('POST', `/plans/${tpl.id}/copy`, { lessonId: lessonId('Bảng nhân 4') });
    expect(copy.title).toBe('Bảng nhân 4');
    expect(copy.data.activities[0].teacher).toContain('Truyền điện');
    expect(copy.data.objectives).toContain('bảng nhân 4');

    const r = await owner.req('GET', `/plans/${p.id}/export`);
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-type']).toContain('wordprocessingml');
    const text = await docxText(r.rawPayload);
    expect(text).toContain('KẾ HOẠCH BÀI DẠY');
    expect(text).toContain('KHỞI ĐỘNG');
    expect(text).toContain('Truyền điện');
  });

  it('BR-02 giáo viên chỉ thấy học liệu của mình; quản trị thấy tất cả', async () => {
    const a = await teacher('gva');
    const b = await teacher('gvb');
    const d = await a.ok('GET', `/plans/draft?lessonId=${lessonId('Bảng nhân 3')}`);
    const p = await a.ok('POST', '/plans', { title: 'Của A', subjectId: toan(), grade: 3, durationMin: 35, data: d.data });
    expect(await b.ok('GET', '/plans')).toHaveLength(0);
    expect((await b.req('GET', `/plans/${p.id}`)).statusCode).toBe(404);
    expect((await b.req('DELETE', `/plans/${p.id}`)).statusCode).toBe(404);
    expect((await owner.ok('GET', '/plans')).map((x: any) => x.ownerName)).toEqual(['GV gva']);
  });
});

describe('ngân hàng câu hỏi', () => {
  it('BR-20 kiểm tra câu hỏi đủ dữ liệu', async () => {
    const base = { subjectId: toan(), grade: 3, level: 1 };
    expect((await owner.req('POST', '/questions', { ...base, type: 'mcq', stem: 'a', options: ['1', '2'], answer: 'C' })).statusCode).toBe(422);
    expect((await owner.req('POST', '/questions', { ...base, type: 'fill', stem: 'a' })).statusCode).toBe(422);
    const tf = await owner.ok('POST', '/questions', { ...base, type: 'tf', stem: '2 × 3 = 6', answer: 'a', options: ['x'] });
    expect(tf).toMatchObject({ options: ['Đúng', 'Sai'], answer: 'A' });
  });

  it('BR-21 nhập từ văn bản/Word: xem trước, ghi, bỏ câu trùng', async () => {
    const text = `Câu 1 (M1, 0,5đ): 3 × 7 = ?
A. 18
*B. 21
C. 24
D. 27
Câu 2: Mỗi bàn có 3 bạn ngồi. 4 bàn có bao nhiêu bạn?
A. 7
B. 12
C. 9
Đáp án: B
Lời giải: 3 × 4 = 12
Câu 3 (M2): 3 × 5 = 15
A. Đúng
B. Sai
Đáp án: Đúng
Câu 4: 3 × 9 = ...
Đáp án: 27
Câu 5 (M3): Lan có 3 túi kẹo, mỗi túi 8 cái. Lan cho bạn 5 cái. Hỏi Lan còn bao nhiêu cái kẹo?
Câu 6: Thiếu đáp án
A. x
B. y`;
    const defaults = { subjectId: toan(), grade: 3, lessonId: lessonId('Bảng nhân 3'), level: 1, points: 1 };
    const pv = await owner.ok('POST', '/questions/import', { format: 'text', text, defaults });
    expect(pv.ok).toBe(5);
    expect(pv.created).toBe(0);
    expect(pv.errors).toEqual([{ ref: 'Câu 6', message: 'Đáp án đúng phải là một chữ cái trong các lựa chọn' }]);
    expect(pv.questions.map((q: any) => [q.type, q.answer, q.level, q.points])).toEqual([
      ['mcq', 'B', 1, 0.5],
      ['mcq', 'B', 1, 1],
      ['tf', 'A', 2, 1],
      ['fill', '27', 1, 1],
      ['essay', '', 3, 1],
    ]);
    expect(await owner.ok('GET', '/questions')).toHaveLength(0);
    const done = await owner.ok('POST', '/questions/import', { format: 'text', text, defaults, commit: true });
    expect(done.created).toBe(5);
    const qs = await owner.ok('GET', `/questions?lessonId=${lessonId('Bảng nhân 3')}`);
    expect(qs).toHaveLength(5);
    expect(qs.every((q: any) => q.source === 'import' && q.unitId)).toBe(true);
    // Nhập lại: không tạo trùng
    const again = await owner.ok('POST', '/questions/import', { format: 'text', text, defaults, commit: true });
    expect([again.created, again.duplicates]).toEqual([0, 5]);
  });

  it('BR-21 nhập từ Excel theo mẫu: tra môn/chương/bài theo tên', async () => {
    const tpl = await owner.req('GET', '/questions-template.xlsx');
    expect(tpl.statusCode).toBe(200);
    const dataBase64 = tpl.rawPayload.toString('base64');
    const pv = await owner.ok('POST', '/questions/import', { format: 'xlsx', dataBase64, defaults: {}, commit: true });
    expect(pv.errors).toEqual([]);
    expect(pv.created).toBe(4);
    const qs = await owner.ok('GET', '/questions');
    const byStem = Object.fromEntries(qs.map((q: any) => [q.stem, q]));
    expect(byStem['3 × 6 = ?']).toMatchObject({ type: 'mcq', answer: 'B', level: 1, points: 0.5, lessonId: lessonId('Bảng nhân 3') });
    expect(byStem['27 : 3 = ...']).toMatchObject({ type: 'fill', answer: '9', lessonId: lessonId('Bảng chia 3') });
    expect(byStem['Mỗi hộp có 3 cái bút, 5 hộp có 15 cái bút.']).toMatchObject({ type: 'tf', answer: 'A', level: 2 });

    const bad = await xlsx([
      ['Môn', 'Lớp', 'Bài', 'Câu hỏi', 'A', 'B', 'Đáp án'],
      ['Hóa học', 3, '', 'x?', '1', '2', 'A'],
      ['Toán', 3, 'Bài không có', 'y?', '1', '2', 'B'],
    ]);
    const r = await owner.ok('POST', '/questions/import', { format: 'xlsx', dataBase64: bad, defaults: {} });
    expect(r.errors).toEqual([{ ref: 'Dòng 2', message: 'Không có môn "Hóa học" trong danh mục' }]);
    expect(r.warnings[0].message).toContain('Bài không có');
    expect(r.ok).toBe(1);
  });

  it('BR-21 nhập từ file Word .docx', async () => {
    const { Document, Packer, Paragraph } = await import('docx');
    const lines = ['Câu 1: 4 × 6 = ?', 'A. 20', 'B. 24', 'C. 28', 'Đáp án: B', 'Câu 2: 4 × 7 = ...', 'Đáp án: 28'];
    const buf = await Packer.toBuffer(new Document({ sections: [{ children: lines.map((l) => new Paragraph(l)) }] }));
    const r = await owner.ok('POST', '/questions/import', { format: 'docx', dataBase64: buf.toString('base64'), defaults: { subjectId: toan(), grade: 3, lessonId: lessonId('Bảng nhân 4') }, commit: true });
    expect(r.created).toBe(2);
    expect((await owner.ok('GET', '/questions?type=fill'))[0]).toMatchObject({ stem: '4 × 7 = ...', answer: '28' });
  });
});

describe('đề thi', () => {
  async function matrixExam(variantCount = 4) {
    await addMcq(owner, 'Bảng nhân 3', 1, 6, 'a');
    await addMcq(owner, 'Bảng nhân 3', 2, 4, 'b');
    await addMcq(owner, 'Bảng chia 3', 1, 3, 'c');
    for (let i = 0; i < 3; i++)
      await owner.ok('POST', '/questions', { subjectId: toan(), grade: 3, lessonId: lessonId('Bảng chia 3'), level: 3, type: 'essay', stem: `Bài toán ${i}`, answer: `Lời giải ${i}`, points: 2 });
    const unit = cat.units.find((u) => u.grade === 3 && u.name.startsWith('Chủ đề 1'))!;
    return owner.ok('POST', '/exams', {
      title: 'Kiểm tra giữa kì I',
      subjectId: toan(),
      grade: 3,
      durationMin: 40,
      schoolName: 'Trường Tiểu học Mẫu',
      term: 'giữa học kì I',
      schoolYear: '2026-2027',
      variantCount,
      matrix: [
        { lessonId: lessonId('Bảng nhân 3'), unitId: null, level: 1, type: 'mcq', count: 4, points: 0.5 },
        { lessonId: lessonId('Bảng nhân 3'), unitId: null, level: 2, type: 'mcq', count: 2, points: 1 },
        { lessonId: null, unitId: unit.id, level: 1, type: 'mcq', count: 2, points: 0.5 },
        { lessonId: lessonId('Bảng chia 3'), unitId: null, level: 3, type: 'essay', count: 2, points: 2.5 },
      ],
    });
  }

  it('BR-24 BR-26 BR-27 ma trận → đề gốc → nhiều mã đề, mỗi mã đủ câu, trắc nghiệm trước tự luận', async () => {
    const draft = await matrixExam(4);
    expect(draft.status).toBe('draft');
    const e: ExamDto = await owner.ok('POST', `/exams/${draft.id}/generate`, { seed: 12345 });
    expect(e.status).toBe('generated');
    expect(e.items).toHaveLength(10);
    expect(e.variants.map((v) => v.code)).toEqual(['101', '102', '103', '104']);
    // Không câu nào lặp; dòng chương (rộng) không lấy mất câu của dòng bài
    expect(new Set(e.items.map((i) => i.questionId)).size).toBe(10);
    const pts = e.items.reduce((a, b) => a + b.points, 0);
    expect(pts).toBe(10);
    for (const v of e.variants) {
      const qs = variantQuestions(e.items, v);
      expect(qs.map((q) => q.no)).toEqual([...Array(10).keys()].map((i) => i + 1));
      expect(qs.slice(0, 8).every((q) => q.type === 'mcq')).toBe(true);
      expect(qs.slice(8).every((q) => q.type === 'essay')).toBe(true);
      expect(new Set(qs.map((q) => q.questionId)).size).toBe(10);
    }
    // Các mã đề khác thứ tự nhau
    const orders = new Set(e.variants.map((v) => v.order.join(',')));
    expect(orders.size).toBeGreaterThan(1);
    // Cùng hạt giống sinh lại ra đúng đề cũ
    const again: ExamDto = await owner.ok('POST', `/exams/${draft.id}/generate`, { seed: 12345 });
    expect(again.variants).toEqual(e.variants);
    // Bản đặc tả: vị trí câu trong mã đầu tiên
    expect(e.spec.map((s) => s.numbers.length)).toEqual([4, 2, 2, 2]);
    expect(e.spec[0]!.objectives).toContain('bảng nhân 3');
  });

  it('BR-28 đảo đáp án: chữ cái đáp án mới luôn trỏ đúng phương án đúng', async () => {
    const draft = await matrixExam(6);
    const e: ExamDto = await owner.ok('POST', `/exams/${draft.id}/generate`, { seed: 777 });
    let moved = 0;
    for (const v of e.variants) {
      for (const q of variantQuestions(e.items, v)) {
        if (q.type !== 'mcq') continue;
        const correctText = q.options[indexOfLetter(q.answer)]!;
        expect(correctText.startsWith('đúng-')).toBe(true);
        const base = e.items[q.baseIndex]!;
        expect(base.options[indexOfLetter(base.answer)]).toBe(correctText);
        if (q.answer !== base.answer) moved++;
        expect([...q.options].sort()).toEqual([...base.options].sort());
      }
    }
    expect(moved).toBeGreaterThan(0);
    // Không đảo: giữ nguyên đáp án gốc
    await owner.ok('PUT', `/exams/${draft.id}`, { ...draft, shuffleOptions: false, shuffleQuestions: false });
    const plain: ExamDto = await owner.ok('POST', `/exams/${draft.id}/generate`, { seed: 5 });
    for (const v of plain.variants) expect(variantQuestions(plain.items, v).map((q) => q.answer)).toEqual(plain.items.map((i) => i.answer));
  });

  it('BR-25 thiếu câu: báo dòng nào thiếu bao nhiêu, không sinh đề dở dang', async () => {
    await addMcq(owner, 'Bảng nhân 3', 1, 2);
    const ex = await owner.ok('POST', '/exams', {
      title: 'Thiếu',
      subjectId: toan(),
      grade: 3,
      matrix: [{ lessonId: lessonId('Bảng nhân 3'), unitId: null, level: 1, type: 'mcq', count: 5, points: 1 }],
    });
    const r = await owner.req('POST', `/exams/${ex.id}/generate`, {});
    expect(r.statusCode).toBe(409);
    expect(r.json().message).toContain('dòng 1 cần 5 câu, có 2');
    expect((await owner.ok('GET', `/exams/${ex.id}`)).status).toBe('draft');
  });

  it('BR-26 sửa ma trận sau khi sinh: đề về nháp; đề đã sinh giữ bản chụp khi ngân hàng đổi (BR-23)', async () => {
    const draft = await matrixExam(2);
    const e: ExamDto = await owner.ok('POST', `/exams/${draft.id}/generate`, { seed: 9 });
    const qid = e.items[0]!.questionId;
    await owner.ok('DELETE', `/questions/${qid}`);
    expect((await owner.ok('GET', `/exams/${draft.id}`)).items[0].questionId).toBe(qid);
    const renamed = await owner.ok('PUT', `/exams/${draft.id}`, { ...draft, title: 'Đổi tên' });
    expect(renamed.status).toBe('generated');
    const changed = await owner.ok('PUT', `/exams/${draft.id}`, { ...draft, variantCount: 3 });
    expect(changed.status).toBe('draft');
    expect(changed.items).toEqual([]);
  });

  it('BR-28 xuất Word: đề từng mã, đáp án + thang điểm, ma trận + đặc tả', async () => {
    const draft = await matrixExam(2);
    const e: ExamDto = await owner.ok('POST', `/exams/${draft.id}/generate`, { seed: 31 });
    const v = await owner.req('GET', `/exams/${e.id}/export?kind=variant&code=102`);
    expect(v.statusCode).toBe(200);
    const vt = await docxText(v.rawPayload);
    expect(vt).toContain('TRƯỜNG TIỂU HỌC MẪU');
    expect(vt).toContain('Mã đề: 102');
    expect(vt).toContain('PHẦN I. TRẮC NGHIỆM (5 điểm)');
    expect(vt).toContain('TỰ LUẬN (5 điểm)');
    const q102 = variantQuestions(e.items, e.variants[1]!);
    expect(vt).toContain(q102[0]!.stem);
    const ans = await docxText((await owner.req('GET', `/exams/${e.id}/export?kind=answers`)).rawPayload);
    expect(ans).toContain('MÃ ĐỀ 101');
    expect(ans).toContain('MÃ ĐỀ 102');
    expect(ans).toContain('Lời giải');
    const spec = await docxText((await owner.req('GET', `/exams/${e.id}/export?kind=spec`)).rawPayload);
    expect(spec).toContain('BẢN ĐẶC TẢ');
    expect(spec).toContain('Lập được bảng nhân 3');
    expect((await owner.req('GET', `/exams/${e.id}/export?kind=variant&code=999`)).statusCode).toBe(404);
  });
});

describe('phiếu bài tập', () => {
  it('BR-31 kiểm tra phiếu; BR-33 tạo từ ngân hàng theo mức phân hóa; xuất Word có/không đáp án', async () => {
    await addMcq(owner, 'Bảng nhân 3', 1, 3);
    await addMcq(owner, 'Bảng nhân 3', 3, 2, 'k');
    await owner.ok('POST', '/questions', { subjectId: toan(), grade: 3, lessonId: lessonId('Bảng nhân 3'), level: 1, type: 'fill', stem: '3 × 8 = ...', answer: '24' });
    const basic = await owner.ok('GET', `/worksheets/draft-from-bank?lessonId=${lessonId('Bảng nhân 3')}&level=basic`);
    expect(basic.data.sections.map((s: any) => [s.kind, s.items.length])).toEqual([
      ['mcq', 3],
      ['fill', 1],
    ]);
    expect(basic.data.sections[1].items[0].text).toBe('3 × 8 = [24]');
    const bad = { ...basic, lessonId: lessonId('Bảng nhân 3'), data: { sections: [{ kind: 'fill', title: 'x', items: [{ text: 'không có chỗ trống' }] }] } };
    expect((await owner.req('POST', '/worksheets', bad)).json().message).toContain('ngoặc vuông');
    const w = await owner.ok('POST', '/worksheets', {
      ...basic,
      lessonId: lessonId('Bảng nhân 3'),
      level: 'basic',
      source: 'bank',
      data: { sections: [...basic.data.sections, { kind: 'match', title: 'Nối', items: [{ text: '3 × 2', right: '6' }, { text: '3 × 3', right: '9' }] }] },
    });
    expect(w.itemCount).toBe(6);
    const plain = await docxText((await owner.req('GET', `/worksheets/${w.id}/export`)).rawPayload);
    expect(plain).toContain('3 × 8 = …………');
    expect(plain).not.toContain('Đáp án');
    const key = await docxText((await owner.req('GET', `/worksheets/${w.id}/export?answers=1`)).rawPayload);
    expect(key).toContain('3 × 8 = 24');
    expect(key).toContain('BẢN CÓ ĐÁP ÁN');
  });
});

describe('AI (máy chủ giả lập)', () => {
  it('BR-60..62 online: giáo án, câu hỏi, phiếu trả về bản nháp đã chuẩn hóa; không tự lưu', async () => {
    const fake = await fakeOpenAI((body) => {
      const u: string = body.messages[1].content;
      if (u.includes('kế hoạch bài dạy'))
        return JSON.stringify({ objectives: '- Thuộc bảng nhân 3', activities: [{ kind: 'warmup', title: 'Hát', minutes: 3, teacher: 'GV bắt nhịp', students: 'HS hát' }, { kind: 'explore', minutes: 99 }] });
      if (u.includes('câu hỏi kiểm tra'))
        return '```json\n' + JSON.stringify({ questions: [{ type: 'mcq', level: 1, stem: '3 × 2 = ?', options: ['A. 5', 'B. 6', 'C. 7', 'D. 8'], answer: 'B' }, { type: 'mcq', stem: 'hỏng', options: ['1'] }, { type: 'tf', stem: '3 × 3 = 9', answer: 'Đúng' }] }) + '\n```';
      return JSON.stringify({ sections: [{ kind: 'fill', title: 'Điền', items: [{ text: '3 × 4 = [12]' }, { text: 'không chỗ trống' }] }, { kind: 'match', items: [{ left: '3 × 1', right: '3' }] }] });
    });
    try {
      const prov = await owner.ok('POST', '/ai/providers', { kind: 'openai', name: 'Giả lập', apiKey: 'sk-test-123456', baseUrl: fake.url, defaultModel: 'fake-large', isDefault: true });
      expect(prov.keyHint).not.toContain('123456');
      await owner.ok('PUT', '/ai/mode', { mode: 'online' });

      const run = async (body: unknown) => {
        const r = await owner.req('POST', '/ai/run', body);
        const ev = sseEvents(r.body);
        expect(ev[0].type).toBe('start');
        return ev.at(-1);
      };
      const plan = await run({ task: 'lesson_plan', lessonId: lessonId('Bảng nhân 3'), durationMin: 35 });
      expect(plan.type).toBe('done');
      expect(plan.result.activities.map((a: any) => a.kind)).toEqual(['warmup', 'explore', 'practice', 'apply']);
      expect(plan.result.activities.reduce((a: number, b: any) => a + b.minutes, 0)).toBe(35);
      // Prompt chỉ chứa thông tin bài học, có yêu cầu cần đạt
      expect(fake.calls[0].messages[1].content).toContain('Lập được bảng nhân 3');

      const qs = await run({ task: 'questions', lessonId: lessonId('Bảng nhân 3'), count: 3, types: ['mcq', 'tf'] });
      expect(qs.result.questions.map((q: any) => [q.type, q.answer, q.options])).toEqual([
        ['mcq', 'B', ['5', '6', '7', '8']],
        ['tf', 'A', ['Đúng', 'Sai']],
      ]);
      expect(await owner.ok('GET', '/questions')).toHaveLength(0);
      const saved = await owner.ok(
        'POST',
        '/questions/bulk',
        qs.result.questions.map((q: any) => ({ ...q, subjectId: toan(), grade: 3, lessonId: lessonId('Bảng nhân 3'), source: 'ai' })),
      );
      expect(saved).toEqual({ created: 2, skipped: 0 });

      const ws = await run({ task: 'worksheet', lessonId: lessonId('Bảng nhân 3'), wsKinds: ['fill', 'match'] });
      expect(ws.result.sections.map((s: any) => [s.kind, s.items.length])).toEqual([
        ['fill', 1],
        ['match', 1],
      ]);

      const usage = await owner.ok('GET', `/ai/usage?by=task&from=0&to=${Date.now() + 1000}`);
      expect(usage.map((u: any) => u.key).sort()).toEqual(['lesson_plan', 'questions', 'worksheet']);

      // BR-60 chế độ offline không dùng AI qua Internet
      await owner.ok('PUT', '/ai/mode', { mode: 'offline' });
      const off = await owner.req('POST', '/ai/run', { task: 'lesson_plan', lessonId: lessonId('Bảng nhân 3'), providerId: prov.id });
      expect(off.json().code).toBe('AI_MODE_MISMATCH');
      // Giáo viên không đổi được chế độ AI
      const gv = await teacher('gvai');
      expect((await gv.req('PUT', '/ai/mode', { mode: 'online' })).statusCode).toBe(403);
    } finally {
      await fake.close();
    }
  });

  it('BR-60 offline: dùng AI địa chỉ nội bộ (Ollama), không cần key', async () => {
    const fake = await fakeOpenAI(() => JSON.stringify({ questions: [{ type: 'fill', stem: '3 × 5 = ...', answer: '15' }] }));
    try {
      await owner.ok('POST', '/ai/providers', { kind: 'openai_compatible', name: 'Ollama thử', baseUrl: fake.url, defaultModel: 'llama' });
      await owner.ok('PUT', '/ai/mode', { mode: 'offline' });
      // Máy chủ giả lập kiểm tra key; Ollama thật không cần. Ở đây chỉ kiểm tra AI nội bộ được chọn và gọi tới.
      const r = await owner.req('POST', '/ai/run', { task: 'questions', lessonId: lessonId('Bảng nhân 3') });
      const ev = sseEvents(r.body);
      expect(ev[0]).toMatchObject({ type: 'start', provider: 'Ollama thử' });
    } finally {
      await fake.close();
    }
  });
});

describe('kho học liệu', () => {
  it('BR-40..42 tải lên, tìm theo nội dung, chặn file trùng, tải về dạng đính kèm', async () => {
    const { Document, Packer, Paragraph } = await import('docx');
    const buf = await Packer.toBuffer(new Document({ sections: [{ children: [new Paragraph('Trò chơi ô chữ bảng nhân dành cho lớp 3')] }] }));
    const f = await owner.ok('POST', '/library', { name: 'Trò chơi.docx', kind: 'worksheet', subjectId: toan(), grade: 3, schoolYear: '2026-2027', tags: 'ôn tập', dataBase64: buf.toString('base64') });
    expect(f.hasText).toBe(true);
    await owner.ok('POST', '/library', { name: 'ghi-chu.txt', mime: 'text/plain', dataBase64: Buffer.from('Họp tổ chuyên môn').toString('base64') });
    expect((await owner.ok('GET', '/library?q=o chu bang nhan')).map((x: any) => x.name)).toEqual(['Trò chơi.docx']);
    expect((await owner.ok('GET', '/library?grade=3&kind=worksheet')).length).toBe(1);
    const dup = await owner.req('POST', '/library', { name: 'copy.docx', dataBase64: buf.toString('base64') });
    expect(dup.json().code).toBe('DUPLICATE_FILE');
    const dl = await owner.req('GET', `/library/${f.id}/download`);
    expect(dl.headers['content-type']).toBe('application/octet-stream');
    expect(String(dl.headers['content-disposition'])).toContain('attachment');
    expect(dl.rawPayload.equals(buf)).toBe(true);
    const gv = await teacher('gvlib');
    expect(await gv.ok('GET', '/library')).toEqual([]);
  });
});

describe('lớp học', () => {
  it('BR-50..53 lớp theo năm học, nhập danh sách học sinh Excel có xem trước, bỏ trùng', async () => {
    const c = await owner.ok('POST', '/classes', { name: '3A1', grade: 3, schoolYear: '2026-2027' });
    expect((await owner.req('POST', '/classes', { name: '3a1', grade: 3, schoolYear: '2026-2027' })).json().code).toBe('CLASS_EXISTS');
    const tpl = (await owner.req('GET', '/students-template.xlsx')).rawPayload.toString('base64');
    const pv = await owner.ok('POST', `/classes/${c.id}/import`, { dataBase64: tpl });
    expect(pv.students.map((s: any) => [s.fullName, s.gender, s.birthDate])).toEqual([
      ['Nguyễn Văn An (mẫu)', 'M', '2018-09-12'],
      ['Trần Thị Bích (mẫu)', 'F', '2018-02-03'],
    ]);
    expect((await owner.ok('GET', `/classes/${c.id}`)).students).toHaveLength(0);
    expect((await owner.ok('POST', `/classes/${c.id}/import`, { dataBase64: tpl, commit: true })).created).toBe(2);
    const again = await owner.ok('POST', `/classes/${c.id}/import`, { dataBase64: tpl, commit: true });
    expect([again.created, again.skipped]).toEqual([0, 2]);
    const bad = await xlsx([
      ['Họ và tên', 'Ngày sinh'],
      ['Lê C', '31-31-2018x'],
    ]);
    expect((await owner.ok('POST', `/classes/${c.id}/import`, { dataBase64: bad })).errors[0].ref).toBe('Dòng 2');
    const s = await owner.ok('POST', `/classes/${c.id}/students`, { fullName: 'Phạm D' });
    expect(s.code).toBe('HS003');
    const list = await owner.ok('GET', '/classes');
    expect(list[0].studentCount).toBe(3);
    const gv = await teacher('gvclass');
    expect((await gv.req('GET', `/classes/${c.id}`)).statusCode).toBe(404);
  });
});

describe('liên thông', () => {
  it('Từ một bài học: giáo án, phiếu, câu hỏi, đề của bài', async () => {
    const lid = lessonId('Bảng nhân 3');
    const d = await owner.ok('GET', `/plans/draft?lessonId=${lid}`);
    await owner.ok('POST', '/plans', { title: d.title, lessonId: lid, subjectId: toan(), grade: 3, durationMin: 35, data: d.data });
    await addMcq(owner, 'Bảng nhân 3', 1, 2);
    await owner.ok('POST', '/exams', { title: 'Đề bài 3', subjectId: toan(), grade: 3, matrix: [{ lessonId: lid, unitId: null, level: 1, type: 'mcq', count: 2, points: 5 }] });
    const ov = await owner.ok('GET', `/lessons/${lid}/overview`);
    expect(ov.plans).toHaveLength(1);
    expect(ov.questionCount.mcq).toBe(2);
    expect(ov.questionByLevel['1']).toBe(2);
    expect(ov.exams.map((e: any) => e.title)).toEqual(['Đề bài 3']);
    const dash = await owner.ok('GET', '/dashboard');
    expect(dash.counts).toMatchObject({ plans: 1, questions: 2, exams: 1 });
    expect(dash.aiMode).toBe('off');
  });
});

describe('sinh đề lấy câu từ ngân hàng của chủ đề (BR-25)', () => {
  it('quản trị sinh lại đề của giáo viên: chỉ dùng câu của giáo viên đó, không trộn câu người khác; thiếu thì báo thiếu', async () => {
    const a = await teacher('gv.an');
    const b = await teacher('gv.binh');
    await addMcq(a, 'Bảng nhân 3', 1, 2, 'a');
    await addMcq(b, 'Bảng nhân 3', 1, 8, 'b');
    const mine = new Set(((await a.ok('GET', '/questions')) as { id: string }[]).map((q) => q.id));
    const ex: ExamDto = await a.ok('POST', '/exams', { title: 'Đề của An', subjectId: toan(), grade: 3, matrix: [{ lessonId: lessonId('Bảng nhân 3'), unitId: null, level: 1, type: 'mcq', count: 2, points: 5 }] });
    for (const seed of [1, 2, 3, 4, 5]) {
      const g: ExamDto = await owner.ok('POST', `/exams/${ex.id}/generate`, { seed });
      expect(g.items.every((it) => mine.has(it.questionId))).toBe(true);
    }
    // cần 3 câu mà An chỉ có 2: không mượn câu của Bình
    await a.ok('PUT', `/exams/${ex.id}`, { title: 'Đề của An', subjectId: toan(), grade: 3, matrix: [{ lessonId: lessonId('Bảng nhân 3'), unitId: null, level: 1, type: 'mcq', count: 3, points: 2 }] });
    const r = await owner.req('POST', `/exams/${ex.id}/generate`, {});
    expect(r.statusCode).toBe(409);
    expect(r.json().code).toBe('NOT_ENOUGH_QUESTIONS');
  });
});
