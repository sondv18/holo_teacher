// SPDX-License-Identifier: GPL-3.0-or-later
// Dữ liệu mẫu để thử phần mềm, tạo qua API như người dùng thật (không ghi thẳng vào DB).
//   node scripts/seed-demo.mjs http://127.0.0.1:48430 [tệp-tài-khoản]
// Máy chủ chưa thiết lập: script tạo tài khoản chủ với mật khẩu ngẫu nhiên.
// Đã thiết lập: đặt TC_SEED_USER và TC_SEED_PASS là tài khoản chủ.
// Mật khẩu các tài khoản mẫu chỉ ghi vào tệp (mặc định .devdata/tai-khoan-mau.txt), không in ra màn hình.
// Tên trường, giáo viên, học sinh đều là tên giả; nội dung câu hỏi do dự án tự soạn.
// CHỈ DÙNG ĐỂ THỬ: đừng chạy trên dữ liệu thật của trường.
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const base = (process.argv[2] || 'http://127.0.0.1:48430').replace(/\/$/, '');
const outFile = resolve(process.argv[3] || '.devdata/tai-khoan-mau.txt');
const API = `${base}/api/v1`;
const pw = () => randomBytes(9).toString('base64url');

let cookie = '';
let csrf = '';
async function call(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: { 'content-type': 'application/json', cookie, 'x-csrf-token': csrf, origin: base },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text}`);
  const sc = res.headers.get('set-cookie');
  if (sc) cookie = sc.split(';')[0];
  return data;
}
const get = (p) => call('GET', p);
const post = (p, b) => call('POST', p, b ?? {});
async function login(username, password) {
  cookie = '';
  csrf = '';
  csrf = (await post('/auth/login', { username, password })).csrfToken;
}

const accounts = [];
function saveAccounts() {
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(
    outFile,
    `Tài khoản mẫu HOLO Teacher (${base}) — CHỈ ĐỂ THỬ, xóa tệp này sau khi dùng.\n\n` + accounts.map(([n, u, p]) => `${n}\n  tên đăng nhập: ${u}\n  mật khẩu: ${p}\n`).join('\n'),
    { mode: 0o600 },
  );
}
const status = await get('/setup/status');
let ownerUser = process.env.TC_SEED_USER;
let ownerPass = process.env.TC_SEED_PASS;
if (!status.setup) {
  ownerUser = 'quantri';
  ownerPass = pw();
  await post('/setup', { fullName: 'Quản trị (mẫu)', username: ownerUser, password: ownerPass, setupToken: process.env.TC_SETUP_TOKEN });
  accounts.push(['Quản trị', ownerUser, ownerPass]);
  saveAccounts();
} else if (!ownerUser || !ownerPass) {
  console.error('Máy chủ đã thiết lập: đặt TC_SEED_USER và TC_SEED_PASS (tài khoản chủ) rồi chạy lại.');
  process.exit(1);
}
await login(ownerUser, ownerPass);

// ---------- tài khoản giáo viên
const teachers = [];
for (const [username, fullName] of [
  ['co.an', 'Nguyễn Thị An (mẫu)'],
  ['thay.binh', 'Trần Văn Bình (mẫu)'],
]) {
  const password = pw();
  await post('/users', { username, fullName, role: 'member', password, active: true });
  accounts.push([fullName, username, password]);
  teachers.push([username, password]);
}
saveAccounts();

// ---------- dữ liệu của cô An (giáo viên lớp 3)
await login(...teachers[0]);
const cat = await get('/catalog');
const toan = cat.subjects.find((s) => s.code === 'TOAN');
const lesson = (title) => {
  const l = cat.lessons.find((x) => x.title === title);
  if (!l) throw new Error(`Không thấy bài mẫu "${title}" trong danh mục`);
  return { lesson: l, unit: cat.units.find((u) => u.id === l.unitId) };
};
const b3 = lesson('Bảng nhân 3');
const b4 = lesson('Bảng nhân 4');

// Giáo án soạn từ mẫu 4 hoạt động
const draft = await get(`/plans/draft?lessonId=${b3.lesson.id}&durationMin=35`);
const fill = {
  warmup: ['Trò chơi "Đếm thêm 3": cả lớp đếm 3, 6, 9… theo nhịp vỗ tay.', 'Học sinh đếm, vỗ tay theo nhóm.'],
  explore: ['Dùng các tấm bìa 3 chấm tròn, lập phép nhân 3 × 1, 3 × 2… Hướng dẫn nhận xét: thêm một tấm bìa thì tích thêm 3.', 'Học sinh thao tác với tấm bìa, nêu phép nhân, đọc bảng nhân 3.'],
  practice: ['Bài 1: tính nhẩm. Bài 2: số? (điền tích còn thiếu). Theo dõi, sửa lỗi cho học sinh.', 'Học sinh làm vào vở, đổi vở kiểm tra chéo.'],
  apply: ['Bài toán: mỗi bàn có 3 bạn, 5 bàn có bao nhiêu bạn? Liên hệ thực tế lớp học.', 'Học sinh giải, trình bày; đọc thuộc bảng nhân 3.'],
};
await post('/plans', {
  title: draft.title,
  lessonId: b3.lesson.id,
  subjectId: draft.subjectId,
  grade: draft.grade,
  durationMin: 35,
  source: 'template',
  data: {
    ...draft.data,
    competencies: 'Tư duy và lập luận toán học; giao tiếp toán học.',
    qualities: 'Chăm chỉ, hợp tác khi làm việc nhóm.',
    teacherMaterials: 'Các tấm bìa, mỗi tấm 3 chấm tròn; bảng phụ.',
    studentMaterials: 'Bộ đồ dùng học Toán, vở ô li.',
    activities: draft.data.activities.map((a) => ({ ...a, goal: '', teacher: fill[a.kind][0], students: fill[a.kind][1] })),
  },
});

// Ngân hàng câu hỏi: nhập dạng văn bản (cùng định dạng màn hình "Dán văn bản")
const mcq = (no, lv, a, b, ok, wrong) => {
  const opts = [ok, ...wrong].map(String);
  const k = (a + b) % 4;
  [opts[0], opts[k]] = [opts[k], opts[0]];
  return `Câu ${no} (M${lv}, 0,5đ): ${a} × ${b} = ?\n${opts.map((o, i) => `${o === String(ok) ? '*' : ''}${'ABCD'[i]}. ${o}`).join('\n')}`;
};
const bank = (n) => {
  const out = [];
  let no = 1;
  for (let b = 1; b <= 10; b++) out.push(mcq(no++, b <= 5 ? 1 : 2, n, b, n * b, [n * b + 1, n * b - 1 || n * b + 2, n * (b + 1)]));
  for (let b = 2; b <= 9; b += 2) out.push(`Câu ${no++} (M1): ${n} × ${b} = ${n * b + (b % 4 === 0 ? 1 : 0)}\nA. Đúng\nB. Sai\nĐáp án: ${b % 4 === 0 ? 'Sai' : 'Đúng'}`);
  for (let b = 3; b <= 9; b += 3) out.push(`Câu ${no++} (M2): ${n} × ${b} = ...\nĐáp án: ${n * b}`);
  out.push(`Câu ${no++} (M3, 1đ, TL): Mỗi hộp có ${n} cái bánh. Hỏi 7 hộp như thế có bao nhiêu cái bánh?\nĐáp án: ${n} × 7 = ${n * 7} (cái bánh)`);
  out.push(`Câu ${no++} (M3, 1đ, TL): Có ${n * 6} quả cam xếp đều vào các đĩa, mỗi đĩa ${n} quả. Hỏi xếp được mấy đĩa?\nĐáp án: ${n * 6} : ${n} = 6 (đĩa)`);
  return out.join('\n');
};
for (const [l, n] of [
  [b3, 3],
  [b4, 4],
]) {
  const r = await post('/questions/import', {
    format: 'text',
    text: bank(n),
    defaults: { subjectId: toan.id, grade: 3, unitId: l.unit.id, lessonId: l.lesson.id, level: 1, points: 0.5 },
    commit: true,
  });
  if (r.errors.length) console.warn(`Câu hỏi mẫu lỗi (${l.lesson.title}):`, r.errors.map((e) => `${e.ref}: ${e.message}`).join('; '));
}

// Đề kiểm tra 2 mã đề theo ma trận
const exam = await post('/exams', {
  title: 'Kiểm tra 20 phút: Bảng nhân 3, bảng nhân 4',
  subjectId: toan.id,
  grade: 3,
  durationMin: 20,
  schoolName: 'Trường Tiểu học Mẫu',
  term: 'thường xuyên',
  schoolYear: '',
  variantCount: 2,
  matrix: [
    { lessonId: b3.lesson.id, unitId: null, level: 1, type: 'mcq', count: 4, points: 0.5 },
    { lessonId: b4.lesson.id, unitId: null, level: 1, type: 'mcq', count: 4, points: 0.5 },
    { lessonId: b3.lesson.id, unitId: null, level: 1, type: 'tf', count: 2, points: 0.5 },
    { lessonId: b4.lesson.id, unitId: null, level: 2, type: 'fill', count: 2, points: 1 },
    { lessonId: b3.lesson.id, unitId: null, level: 3, type: 'essay', count: 1, points: 2 },
    { lessonId: b4.lesson.id, unitId: null, level: 3, type: 'essay', count: 1, points: 1 },
  ],
});
await post(`/exams/${exam.id}/generate`, { seed: 2026 });

// Phiếu bài tập lấy từ ngân hàng
const ws = await get(`/worksheets/draft-from-bank?lessonId=${b3.lesson.id}&level=standard`);
await post('/worksheets', { title: ws.title, lessonId: b3.lesson.id, subjectId: toan.id, grade: 3, level: 'standard', instructions: 'Em làm bài cẩn thận, viết số rõ ràng.', data: ws.data, source: 'bank' });

// Lớp 3A với học sinh tên giả
const cls = await post('/classes', { name: '3A', grade: 3, schoolYear: '2026-2027', note: 'Lớp mẫu', archived: false });
const names = ['Lê Minh Anh', 'Phạm Gia Bảo', 'Hoàng Khánh Chi', 'Vũ Đức Duy', 'Đặng Thu Hà', 'Bùi Quốc Huy', 'Đỗ Ngọc Lan', 'Ngô Bảo Long', 'Dương Thảo My', 'Lý Hoàng Nam'];
for (const [i, fullName] of names.entries())
  await post(`/classes/${cls.id}/students`, { fullName: `${fullName} (mẫu)`, gender: i % 2 ? 'M' : 'F', birthDate: `2018-0${(i % 9) + 1}-1${i % 9}`, parentName: '', parentPhone: '', note: '' });

console.log('Đã tạo dữ liệu mẫu: 2 giáo viên, 1 giáo án, 38 câu hỏi, 1 đề 2 mã, 1 phiếu bài tập, lớp 3A với 10 học sinh.');
console.log(`Tài khoản và mật khẩu ghi ở: ${outFile}`);
