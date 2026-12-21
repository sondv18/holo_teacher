// SPDX-License-Identifier: GPL-3.0-or-later
// Slide bài giảng (BR-70..BR-75): dựng từ giáo án, kiểm tra, quyền, xuất PowerPoint, AI giả lập.
import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { blankPlan, checkDeck, deckFromPlan, emptySlide, fitFont, normalizeDeck, showSteps, slideParts, slideTheme, type CatalogDto, type SlideDeckData } from '@teacher/shared';
import { seedCatalog } from '../apps/server/src/teacher/catalog.ts';
import { Client, fakeOpenAI, makeApp, setupOwner, sseEvents, type TestApp } from './helpers.ts';

describe('slide: hàm dùng chung', () => {
  const plan = () => {
    const data = blankPlan(35, '- Lập được bảng nhân 3\n- Vận dụng giải toán');
    data.competencies = 'Giải quyết vấn đề';
    data.activities[0]!.students = '- Hát bài "Một con vịt"\n- Trả lời câu đố';
    data.activities[0]!.teacher = 'GV bắt nhịp, đặt câu đố';
    data.activities[1]!.title = 'Lập bảng nhân 3';
    data.activities[1]!.students = 'Đếm thêm 3\nĐọc bảng nhân';
    data.activities[2]!.teacher = 'GV giao bài 1, 2';
    return { title: 'Bảng nhân 3', subjectName: 'Toán', grade: 3, durationMin: 35, data };
  };

  it('BR-74 dựng từ giáo án: bìa → mục tiêu → mỗi hoạt động mở đầu + nội dung → câu hỏi sau Luyện tập → kết thúc', () => {
    const q = { type: 'mcq', stem: '3 × 4 = ?', options: ['7', '12', '34', '1'], answer: 'b', explanation: '3 + 3 + 3 + 3' };
    const essay = { type: 'essay', stem: 'Giải bài toán', options: [], answer: '', explanation: '' };
    const d = deckFromPlan(plan(), [q, essay]);
    expect(d.slides.map((s) => s.layout)).toEqual(['title', 'bullets', 'section', 'bullets', 'section', 'bullets', 'section', 'bullets', 'question', 'section', 'end']);
    expect(d.slides[0]).toMatchObject({ title: 'Bảng nhân 3', body: 'Toán – Lớp 3' });
    expect(d.slides[1]!.body).toBe('Lập được bảng nhân 3\nVận dụng giải toán');
    expect(d.slides[1]!.notes).toContain('Giải quyết vấn đề');
    // Việc của học sinh lên slide, việc của giáo viên vào ghi chú
    expect(d.slides[3]).toMatchObject({ body: 'Hát bài "Một con vịt"\nTrả lời câu đố' });
    expect(d.slides[3]!.notes).toContain('GV bắt nhịp');
    expect(d.slides[4]).toMatchObject({ title: '2. Khám phá', body: 'Lập bảng nhân 3\n13 phút' });
    // Hoạt động chỉ có việc của giáo viên: slide hiện việc giáo viên (để giáo viên tự sửa)
    expect(d.slides[7]!.body).toBe('GV giao bài 1, 2');
    expect(d.slides[8]).toMatchObject({ layout: 'question', title: '3 × 4 = ?', answer: 'B', notes: 'Lời giải: 3 + 3 + 3 + 3' });
    expect(checkDeck(d)).toBeNull();
  });

  it('BR-71 kiểm tra bộ slide', () => {
    expect(checkDeck({ slides: [] })).toContain('ít nhất một slide');
    expect(checkDeck({ slides: [emptySlide('bullets')] })).toBe('Slide 1: chưa có nội dung');
    const q = { ...emptySlide('question', 'Câu?'), options: ['a', 'b'], answer: 'C' };
    expect(checkDeck({ slides: [q] })).toContain('đáp án đúng');
    expect(checkDeck({ slides: [{ ...q, answer: 'B' }] })).toBeNull();
    expect(checkDeck({ slides: [{ ...q, options: ['a', ''], answer: 'A' }] })).toContain('Slide 1');
  });

  it('BR-75 chuẩn hóa slide AI: bố cục lạ, câu hỏi hỏng thành slide thường, đáp án theo nội dung', () => {
    const d = normalizeDeck({
      slides: [
        { layout: 'TITLE', title: 'Bài học', body: ['Toán', 'Lớp 3'] },
        { layout: 'weird', title: 'Ý chính', body: '- một\n- hai', right: 'bỏ' },
        { layout: 'question', title: '2 + 2?', options: ['A. 3', 'B. 4'], answer: '4' },
        { layout: 'question', title: 'Thiếu đáp án', options: ['x', 'y'], answer: 'Z' },
        { layout: 'two_col', title: 'So sánh', body: 'trái', right: 'phải' },
        { layout: 'bullets' },
      ],
    });
    expect(d.slides.map((s) => s.layout)).toEqual(['title', 'bullets', 'question', 'bullets', 'two_col']);
    expect(d.slides[0]!.body).toBe('Toán\nLớp 3');
    expect(d.slides[1]!.right).toBe('');
    expect(d.slides[2]).toMatchObject({ options: ['3', '4'], answer: 'B' });
    expect(d.slides[3]!.body).toBe('x\ny');
    expect(d.slides[4]!.right).toBe('phải');
  });

  it('BR-72 BR-73 cỡ chữ tự co; trình chiếu thêm bước hiện đáp án, tô ô đúng', () => {
    expect(fitFont(['Ngắn'], 12, 5, 32)).toBe(32);
    const many = Array.from({ length: 12 }, (_, i) => `Dòng thứ ${i + 1} khá dài để thử xem chữ có co lại cho vừa khung không`);
    const small = fitFont(many, 12, 5, 32);
    expect(small).toBeLessThan(32);
    expect(small).toBeGreaterThanOrEqual(14);
    const q = { ...emptySlide('question', 'Câu?'), options: ['a', 'b', 'c'], answer: 'B' };
    const steps = showSteps([emptySlide('title', 'Bìa'), q, emptySlide('end', 'Hết')]);
    expect(steps.map((s) => [s.index, s.reveal])).toEqual([
      [0, false],
      [1, false],
      [1, true],
      [2, false],
    ]);
    const th = slideTheme('sunny');
    const fills = (reveal: boolean) => slideParts(q, th, { reveal }).parts.flatMap((p) => (p.kind === 'rect' && p.radius ? [p.fill] : []));
    expect(fills(false)).toEqual([th.soft, th.soft, th.soft]);
    expect(fills(true)).toEqual([th.soft, '16A34A', th.soft]);
    expect(slideTheme('khong-co').id).toBe('classic');
  });
});

describe('slide: API', () => {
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

  async function makePlan(c: Client) {
    const lid = lessonId('Bảng nhân 3');
    const d = await c.ok('GET', `/plans/draft?lessonId=${lid}`);
    d.data.activities[0].students = 'Chơi trò "Truyền điện"';
    d.data.activities[0].teacher = 'GV phổ biến luật chơi';
    return c.ok('POST', '/plans', { title: d.title, lessonId: lid, subjectId: d.subjectId, grade: d.grade, durationMin: 35, data: d.data });
  }

  it('BR-70 BR-74 dựng từ giáo án kèm câu hỏi ngân hàng, lưu, sửa, liên thông bài học', async () => {
    const lid = lessonId('Bảng nhân 3');
    // Chỉ có bài học: khung 4 hoạt động, mục tiêu lấy từ yêu cầu cần đạt
    const sk = await owner.ok('GET', `/slides/draft?lessonId=${lid}`);
    expect(sk.title).toBe('Bảng nhân 3');
    expect(sk.data.slides).toHaveLength(11);
    expect(sk.data.slides[1].body).toContain('bảng nhân 3');

    const p = await makePlan(owner);
    await owner.ok('POST', '/questions', { subjectId: toan(), grade: 3, lessonId: lid, level: 1, type: 'mcq', stem: '3 × 5 = ?', options: ['8', '15', '35', '53'], answer: 'B' });
    await owner.ok('POST', '/questions', { subjectId: toan(), grade: 3, lessonId: lid, level: 2, type: 'essay', stem: 'Giải bài toán', answer: 'gợi ý' });
    const noQ = await owner.ok('GET', `/slides/draft?planId=${p.id}`);
    expect(noQ.data.slides.some((s: any) => s.layout === 'question')).toBe(false);
    const d = await owner.ok('GET', `/slides/draft?planId=${p.id}&questions=1`);
    expect(d).toMatchObject({ planId: p.id, lessonId: lid, subjectId: toan(), grade: 3 });
    expect(d.data.slides.filter((s: any) => s.layout === 'question').map((s: any) => [s.title, s.answer])).toEqual([['3 × 5 = ?', 'B']]);

    const deck = await owner.ok('POST', '/slides', { title: 'Slide bảng nhân 3', lessonId: lid, planId: p.id, subjectId: toan(), grade: 3, theme: 'sunny', data: d.data, source: 'plan' });
    expect(deck).toMatchObject({ theme: 'sunny', source: 'plan', planId: p.id, lessonTitle: 'Bảng nhân 3', slideCount: d.data.slides.length });
    const upd = await owner.ok('PUT', `/slides/${deck.id}`, { ...deck, theme: 'chalk', source: 'ai', data: { slides: deck.data.slides.slice(0, 3) } });
    expect(upd).toMatchObject({ theme: 'chalk', slideCount: 3, source: 'ai' });
    expect((await owner.ok('GET', '/slides?q=bang nhan')).map((x: any) => x.id)).toEqual([deck.id]);
    expect((await owner.ok('GET', `/lessons/${lid}/overview`)).slides.map((x: any) => x.id)).toEqual([deck.id]);
    expect((await owner.ok('GET', '/dashboard')).counts.slides).toBe(1);

    // BR-71 bộ slide hỏng không lưu được
    const bad = await owner.req('POST', '/slides', { ...deck, data: { slides: [{ ...emptySlide('question', 'Câu?'), options: ['a', 'b'], answer: '' }] } });
    expect(bad.statusCode).toBe(422);
    expect(bad.json().message).toContain('đáp án đúng');
    // Môn đã có slide thì không xóa được
    const del = await owner.req('DELETE', `/catalog/subjects/${toan()}`);
    expect(del.statusCode).toBeGreaterThanOrEqual(400);

    // Xóa giáo án: bộ slide vẫn còn, bỏ liên kết
    await owner.ok('DELETE', `/plans/${p.id}`);
    expect((await owner.ok('GET', `/slides/${deck.id}`)).planId).toBeNull();
    await owner.ok('DELETE', `/slides/${deck.id}`);
    expect((await owner.req('GET', `/slides/${deck.id}`)).statusCode).toBe(404);
  });

  it('BR-02 giáo viên chỉ thấy slide của mình, không gắn được giáo án của người khác', async () => {
    const gv1 = await teacher('gv1');
    const gv2 = await teacher('gv2');
    const p1 = await makePlan(gv1);
    const d = await gv1.ok('GET', `/slides/draft?planId=${p1.id}`);
    const deck = await gv1.ok('POST', '/slides', { title: 'Của gv1', lessonId: d.lessonId, planId: p1.id, subjectId: d.subjectId, grade: d.grade, data: d.data });
    expect((await gv2.req('GET', `/slides/${deck.id}`)).statusCode).toBe(404);
    expect((await gv2.req('GET', `/slides/${deck.id}/export`)).statusCode).toBe(404);
    expect((await gv2.req('DELETE', `/slides/${deck.id}`)).statusCode).toBe(404);
    expect((await gv2.req('GET', `/slides/draft?planId=${p1.id}`)).statusCode).toBe(404);
    expect((await gv2.req('POST', '/slides', { title: 'Mượn', planId: p1.id, subjectId: d.subjectId, grade: d.grade, data: d.data })).statusCode).toBe(404);
    expect(await gv2.ok('GET', '/slides')).toHaveLength(0);
    expect((await owner.ok('GET', '/slides')).map((x: any) => x.id)).toEqual([deck.id]);
  });

  it('BR-73 xuất PowerPoint: đủ slide (câu hỏi thêm slide đáp án), chữ tiếng Việt, ghi chú giáo viên', async () => {
    const data: SlideDeckData = {
      slides: [
        { ...emptySlide('title', 'Bảng nhân 3'), body: 'Toán – Lớp 3' },
        { ...emptySlide('bullets', 'Khởi động'), body: 'Hát tập thể\nĐố vui', notes: 'GV bắt nhịp bài hát' },
        { ...emptySlide('two_col', 'So sánh'), body: '3 × 2', right: '2 × 3' },
        { ...emptySlide('question', '3 × 4 = ?'), options: ['7', '12', '34', '1'], answer: 'B', notes: 'Lời giải: đếm thêm 3' },
        { ...emptySlide('end', 'Cảm ơn các em!') },
      ],
    };
    const deck = await owner.ok('POST', '/slides', { title: 'Xuất thử', subjectId: toan(), grade: 3, theme: 'ocean', data });
    const r = await owner.req('GET', `/slides/${deck.id}/export`);
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-type']).toContain('presentationml.presentation');
    expect(String(r.headers['content-disposition'])).toContain('.pptx');
    const zip = await JSZip.loadAsync(r.rawPayload);
    const slideFiles = Object.keys(zip.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f));
    expect(slideFiles).toHaveLength(6);
    const xml = async (f: string) => (await zip.file(f)!.async('string')).normalize('NFC');
    const all = (await Promise.all(slideFiles.map(xml))).join('\n');
    for (const s of ['Bảng nhân 3', 'Toán – Lớp 3', 'Hát tập thể', '2 × 3', 'B. 12', 'Cảm ơn các em!']) expect(all).toContain(s);
    // Slide đáp án tô màu xanh ô đúng; mẫu "Biển xanh" dùng nền của mẫu
    expect(all).toContain('16A34A');
    expect(all).toContain(slideTheme('ocean').coverBg);
    const notes = (await Promise.all(Object.keys(zip.files).filter((f) => /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(f)).map(xml))).join('\n');
    expect(notes).toContain('GV bắt nhịp bài hát');
    expect(notes).toContain('Lời giải: đếm thêm 3');
    // Không ghi tên người dùng vào thông tin file
    expect(await xml('docProps/core.xml')).not.toContain('Chủ');
  });

  it('BR-75 AI tạo slide (máy chủ giả lập): gửi kèm giáo án, trả bản nháp đã chuẩn hóa, không tự lưu', async () => {
    const fake = await fakeOpenAI(() =>
      JSON.stringify({
        slides: [
          { layout: 'title', title: 'Bảng nhân 3', body: 'Toán – Lớp 3' },
          { layout: 'question', title: '3 × 3 = ?', options: ['6', '9', '12', '33'], answer: 'B', notes: 'Đếm thêm 3' },
          { layout: 'end', title: 'Cảm ơn!' },
        ],
      }),
    );
    try {
      await owner.ok('POST', '/ai/providers', { kind: 'openai', name: 'Giả lập', apiKey: 'sk-test-123456', baseUrl: fake.url, defaultModel: 'fake-large', isDefault: true });
      await owner.ok('PUT', '/ai/mode', { mode: 'online' });
      const p = await makePlan(owner);
      const r = await owner.req('POST', '/ai/run', { task: 'slides', lessonId: lessonId('Bảng nhân 3'), planId: p.id, count: 10 });
      const done = sseEvents(r.body).at(-1);
      expect(done.type).toBe('done');
      expect(done.result.slides.map((s: any) => [s.layout, s.answer])).toEqual([
        ['title', ''],
        ['question', 'B'],
        ['end', ''],
      ]);
      const prompt: string = fake.calls[0].messages[1].content;
      expect(prompt).toContain('khoảng 10 slide');
      expect(prompt).toContain('Giáo án của giáo viên');
      expect(prompt).toContain('Chơi trò "Truyền điện"');
      expect(await owner.ok('GET', '/slides')).toHaveLength(0);
      const usage = await owner.ok('GET', `/ai/usage?by=task&from=0&to=${Date.now() + 1000}`);
      expect(usage.map((u: any) => u.key)).toEqual(['slides']);
      // Giáo án của người khác: 404, không gửi gì cho AI
      const gv = await teacher('gvx');
      const r2 = await gv.req('POST', '/ai/run', { task: 'slides', lessonId: lessonId('Bảng nhân 3'), planId: p.id });
      expect(r2.statusCode).toBe(404);
      expect(fake.calls).toHaveLength(1);
    } finally {
      await fake.close();
    }
  });
});
