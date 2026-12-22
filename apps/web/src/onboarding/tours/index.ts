// SPDX-License-Identifier: GPL-3.0-or-later
// Nội dung các tour của HOLO Teacher. Chỉ là dữ liệu: câu tiếng Việt gốc (dịch ở ../i18n.ts) + tên data-tour.
// Thêm tour mới: viết một TourDef, thêm vào TOURS, gắn data-tour="..." vào JSX của màn tương ứng,
// thêm bản dịch tiếng Anh vào ../i18n.en.ts. onboarding.test.ts tự kiểm tra selector có trong mã nguồn.
import type { ChecklistItemDef, JourneyDef, TourDef } from '../types.ts';

/**
 * HOLO Teacher không có bảng quyền chi tiết: quyền suy từ vai trò (packages/shared/src/roles.ts).
 * - content.use: soạn học liệu (mọi giáo viên).
 * - ai.manage: Cài đặt > AI & API key, người dùng (chủ hệ thống, quản trị — isSystemAdmin).
 */
export const ROLE_PERMISSIONS: Record<string, readonly string[]> = {
  owner: ['content.use', 'ai.manage'],
  admin: ['content.use', 'ai.manage'],
  member: ['content.use'],
};
export const permissionsForRole = (role: string): readonly string[] => ROLE_PERMISSIONS[role] ?? ['content.use'];

const welcome: TourDef = {
  id: 'welcome',
  title: 'Chào mừng đến HOLO Teacher',
  screen: 'Tổng quan',
  summary: 'Làm quen menu, lối tắt soạn bài và danh sách việc cần làm.',
  routes: ['/'],
  steps: [
    {
      route: '/',
      title: 'Chào mừng đến HOLO Teacher',
      body: 'Hướng dẫn sẽ đi lần lượt qua các màn chính, theo thứ tự công việc của giáo viên. Bấm "Tiếp" để xem, "Bỏ qua" để dừng; mở lại và tiếp tục bất cứ lúc nào ở mục Hướng dẫn.',
    },
    {
      target: ['nav-main', 'nav-mobile-menu'],
      title: 'Menu chính',
      body: 'Từ một bài học, Giáo án, Ngân hàng câu hỏi, Đề kiểm tra, Phiếu bài tập, Kho học liệu, Lớp học, Chương trình và Cài đặt. Học liệu bạn tạo chỉ bạn (và quản trị) xem được.',
      side: 'right',
    },
    {
      // Khung luôn có từ lúc vào màn (không chờ dữ liệu): bấm ❓ khi đang tải tổng bước vẫn đúng
      target: 'dash-start',
      title: 'Việc cần làm và lối tắt',
      body: 'Danh sách 6 việc tự đánh dấu khi bạn làm xong (tính từ học liệu đã có); bấm một việc để được hướng dẫn. Bên dưới là lối tắt: chọn một bài học, soạn giáo án, tạo đề kiểm tra hoặc phiếu bài tập.',
      side: 'bottom',
    },
    {
      target: 'onb-help',
      title: 'Cần trợ giúp?',
      body: 'Nút ❓ ở góc màn hình mở hướng dẫn từ màn đang xem đến hết, hoặc chỉ màn đó. Trang Hướng dẫn trong menu cho xem lại toàn bộ hoặc tiếp tục từ chỗ dừng.',
      side: 'left',
    },
  ],
};

const aiSetup: TourDef = {
  id: 'ai-setup',
  title: 'Cài đặt AI',
  screen: 'Cài đặt AI',
  summary: 'Chọn không dùng AI, AI online hoặc AI offline (Ollama); thêm API key.',
  routes: ['/settings'],
  perms: ['ai.manage'],
  steps: [
    {
      target: 'settings-ai-mode',
      route: '/settings',
      title: 'Chế độ AI',
      body: 'Mặc định không dùng AI: mọi chức năng chính vẫn chạy, không cần mạng. AI online gửi tên bài và yêu cầu tới nhà cung cấp; AI offline chạy Ollama trên máy, dữ liệu không rời máy.',
      side: 'bottom',
    },
    {
      target: 'settings-ai-providers',
      title: 'Nhà cung cấp AI',
      body: 'Thêm API key (ChatGPT, Gemini…) hoặc Ollama. Key được mã hóa trên máy chủ, giáo viên dùng AI mà không thấy key.',
      side: 'top',
    },
    {
      target: 'settings-tabs',
      title: 'Người dùng và chi phí AI',
      body: 'Tab Người dùng để tạo tài khoản cho giáo viên; tab Chi phí AI xem lượng dùng theo tháng. Không nhập tên, điểm của học sinh vào ô yêu cầu AI.',
      side: 'bottom',
    },
  ],
};

const catalog: TourDef = {
  id: 'catalog',
  title: 'Chương trình',
  screen: 'Chương trình',
  summary: 'Môn, chương / chủ đề, bài học và yêu cầu cần đạt dùng chung.',
  routes: ['/catalog'],
  perms: ['content.use'],
  steps: [
    {
      target: 'catalog-filter',
      route: '/catalog',
      title: 'Chọn môn và lớp',
      body: 'Danh mục bài học dùng chung cho cả trường. Chọn môn, lớp để xem các chương và bài.',
      side: 'bottom',
    },
    {
      target: 'catalog-add-unit',
      title: 'Thêm chương, bài của bộ sách bạn dạy',
      body: 'Thêm chương / chủ đề rồi thêm bài, tự nhập yêu cầu cần đạt. Yêu cầu cần đạt được đưa vào giáo án, đề và phiếu bài tập.',
      side: 'bottom',
    },
  ],
};

const library: TourDef = {
  id: 'library',
  title: 'Kho học liệu',
  screen: 'Kho học liệu',
  summary: 'Tải lên, phân loại và tìm lại tài liệu của riêng bạn.',
  routes: ['/library'],
  perms: ['content.use'],
  steps: [
    {
      target: 'library-upload',
      route: '/library',
      title: 'Tải tài liệu lên',
      body: 'Lưu file Word, PDF, ảnh… (tối đa 20 MB) kèm môn, lớp, thẻ và ghi chú. Chỉ bạn (và quản trị) xem được.',
      side: 'bottom',
    },
    {
      target: 'library-filter',
      title: 'Tìm lại tài liệu',
      body: 'Tìm theo tên, thẻ, ghi chú hoặc lọc theo loại, môn, lớp.',
      side: 'bottom',
    },
  ],
};

const plans: TourDef = {
  id: 'plans',
  title: 'Soạn giáo án',
  screen: 'Giáo án',
  summary: 'Mẫu 4 hoạt động, AI soạn nháp, lưu mẫu, xuất Word / PDF.',
  routes: ['/plans'],
  perms: ['content.use'],
  steps: [
    {
      target: 'plans-new',
      route: '/plans',
      title: 'Soạn từ mẫu trống',
      body: 'Giáo án theo 4 hoạt động: Mở đầu, Hình thành kiến thức, Luyện tập, Vận dụng.',
      side: 'bottom',
    },
    {
      target: 'plans-ai',
      title: 'AI soạn giáo án',
      body: 'Khi quản trị đã bật AI (Cài đặt > AI & API key): chọn bài, AI soạn bản nháp để bạn đọc và sửa trước khi lưu.',
      side: 'bottom',
    },
    {
      target: 'plans-tabs',
      title: 'Mẫu đã lưu',
      body: 'Giáo án tốt có thể "Lưu làm mẫu" để dùng lại cấu trúc cho bài khác.',
      side: 'bottom',
    },
    {
      target: 'plan-activities',
      route: '/plans/new',
      title: 'Các hoạt động dạy học',
      body: 'Nhập mục tiêu, cách tổ chức, sản phẩm và thời lượng từng hoạt động; tổng thời lượng được kiểm tra với tiết học.',
      side: 'top',
    },
    {
      target: 'plan-print',
      title: 'Xuất Word, in hoặc lưu PDF',
      body: 'Lưu rồi tải Word, hoặc mở bản in A4 và chọn "Lưu thành PDF" trong hộp thoại in.',
      side: 'bottom',
    },
  ],
};

const slides: TourDef = {
  id: 'slides',
  title: 'Slide bài giảng',
  screen: 'Slide bài giảng',
  summary: 'Dựng slide từ giáo án, chọn mẫu giao diện, trình chiếu ngay hoặc tải PowerPoint.',
  routes: ['/slides'],
  perms: ['content.use'],
  steps: [
    {
      target: 'slides-new',
      route: '/slides',
      title: 'Tạo bộ slide',
      body: 'Tạo bộ slide cho một bài học. Trong trang soạn, bấm Dựng từ giáo án: mỗi hoạt động của giáo án thành slide, việc của học sinh hiện trên slide, việc của giáo viên vào ghi chú. Không cần AI. Ở trang giáo án cũng có nút Tạo slide từ giáo án.',
      side: 'bottom',
    },
    {
      target: 'slides-ai',
      title: 'AI tạo slide',
      body: 'Khi đã bật AI: AI soạn bản nháp bộ slide theo bài học để bạn duyệt và sửa trước khi dùng.',
      side: 'bottom',
    },
    {
      target: 'slides-themes',
      title: 'Slide mẫu',
      body: 'Bấm một mẫu giao diện để bắt đầu bộ slide có sẵn khung 4 hoạt động. Đổi mẫu bất cứ lúc nào khi soạn.',
      side: 'top',
    },
    {
      target: 'slides-search',
      title: 'Tìm bộ slide',
      body: 'Gõ tên bộ slide để tìm lại bộ đã soạn.',
      side: 'bottom',
    },
    {
      target: 'slides-list',
      optional: true, // chỉ có khi đã có bộ slide
      title: 'Bộ slide đã soạn',
      body: 'Mỗi dòng ghi môn, lớp, số slide, mẫu và nguồn (soạn tay, từ giáo án, AI). Bấm tên để mở: thêm, sửa slide, chèn câu trắc nghiệm từ ngân hàng, ghi chú cho giáo viên, rồi Trình chiếu hoặc tải PowerPoint.',
      side: 'top',
    },
  ],
};

const questions: TourDef = {
  id: 'questions',
  title: 'Ngân hàng câu hỏi',
  screen: 'Ngân hàng câu hỏi',
  summary: 'Thêm câu, nhập từ Excel / Word, AI gợi ý câu theo bài.',
  routes: ['/questions'],
  perms: ['content.use'],
  steps: [
    {
      target: 'questions-filter',
      route: '/questions',
      title: 'Lọc theo bài, mức độ, dạng câu',
      body: 'Câu hỏi gắn với bài học, mức độ (Nhận biết, Thông hiểu, Vận dụng) và dạng câu. Đề kiểm tra lấy câu theo các thông tin này.',
      side: 'bottom',
    },
    {
      target: 'questions-import',
      title: 'Nhập từ Excel / Word',
      body: 'Tải file mẫu, điền câu hỏi, xem trước rồi nhập một lần. Câu trùng được bỏ qua.',
      side: 'bottom',
    },
    {
      target: 'questions-ai',
      title: 'AI tạo câu hỏi',
      body: 'Chọn một bài ở bộ lọc rồi để AI gợi ý câu hỏi; bạn duyệt từng câu trước khi lưu vào ngân hàng.',
      side: 'bottom',
    },
    {
      target: 'questions-add',
      title: 'Thêm từng câu',
      body: 'Trắc nghiệm, đúng/sai, điền khuyết, tự luận; ghi đáp án và số điểm.',
      side: 'left',
    },
  ],
};

const exams: TourDef = {
  id: 'exams',
  title: 'Đề kiểm tra',
  screen: 'Đề kiểm tra',
  summary: 'Ma trận, đặc tả, sinh nhiều mã đề có đảo câu và đáp án.',
  routes: ['/exams'],
  perms: ['content.use'],
  steps: [
    {
      target: 'exams-new',
      route: '/exams',
      title: 'Tạo đề',
      body: 'Cần có câu hỏi trong ngân hàng trước, rồi tạo đề và lập ma trận.',
      side: 'bottom',
    },
    {
      target: 'exam-info',
      route: '/exams/new',
      title: 'Thông tin đề',
      body: 'Tên đề, thời gian, số mã đề và cách đảo: đảo câu, đảo đáp án trắc nghiệm.',
      side: 'bottom',
    },
    {
      target: 'exam-matrix',
      title: 'Ma trận đề',
      body: 'Mỗi dòng: bài / chương, mức độ, dạng câu, số câu và điểm. Bên cạnh hiện số câu có sẵn trong ngân hàng; tổng điểm nên bằng 10.',
      side: 'top',
    },
    {
      target: 'exam-generate',
      title: 'Sinh đề',
      body: 'Sinh các mã đề 101, 102… có đáp án riêng từng mã. Sau đó tải Word từng mã, đáp án, bản đặc tả, hoặc In / PDF.',
      side: 'bottom',
    },
  ],
};

const worksheets: TourDef = {
  id: 'worksheets',
  title: 'Phiếu bài tập',
  screen: 'Phiếu bài tập',
  summary: 'Phiếu A4: điền, nối, trắc nghiệm, tự luận; in kèm đáp án.',
  routes: ['/worksheets'],
  perms: ['content.use'],
  steps: [
    {
      target: 'ws-new',
      route: '/worksheets',
      title: 'Tạo phiếu',
      body: 'Tạo phiếu bài tập A4 cho một bài học, phân hóa theo mức độ.',
      side: 'bottom',
    },
    {
      target: 'ws-ai',
      title: 'AI tạo phiếu',
      body: 'Khi đã bật AI: AI soạn bản nháp các phần của phiếu để bạn sửa.',
      side: 'bottom',
    },
    {
      target: 'ws-sections',
      route: '/worksheets/new',
      title: 'Thêm phần',
      body: 'Thêm phần điền từ, nối, trắc nghiệm hoặc tự luận; đổi thứ tự, sửa từng câu.',
      side: 'top',
    },
    {
      target: 'ws-from-bank',
      title: 'Lấy từ ngân hàng',
      body: 'Lấy nhanh câu hỏi đã có của bài vào phiếu.',
      side: 'bottom',
    },
    {
      target: 'ws-print',
      title: 'In phiếu',
      body: 'Mở bản in A4 (có thể kèm đáp án) hoặc tải Word.',
      side: 'bottom',
    },
  ],
};

const lessonHub: TourDef = {
  id: 'lesson-hub',
  title: 'Từ một bài học',
  screen: 'Từ một bài học',
  summary: 'Chọn bài một lần, làm giáo án, phiếu, câu hỏi và đề cho bài đó.',
  routes: ['/lesson'],
  perms: ['content.use'],
  steps: [
    {
      target: 'lesson-picker',
      route: '/lesson',
      title: 'Chọn một bài học',
      body: 'Chọn môn, lớp, chương rồi bài. Trang của bài gom giáo án, phiếu bài tập, câu hỏi và đề kiểm tra của bài đó, kèm nút tạo mới.',
      side: 'bottom',
    },
  ],
};

const classes: TourDef = {
  id: 'classes',
  title: 'Lớp học',
  screen: 'Lớp học',
  summary: 'Lớp theo năm học, danh sách học sinh nhập từ Excel.',
  routes: ['/classes'],
  perms: ['content.use'],
  steps: [
    {
      target: 'classes-add',
      route: '/classes',
      title: 'Thêm lớp',
      body: 'Tạo lớp theo năm học, rồi mở lớp để thêm học sinh hoặc nhập danh sách từ Excel.',
      side: 'bottom',
    },
    {
      title: 'Hoàn tất',
      body: 'Bạn đã đi hết các màn chính. Mở lại hướng dẫn bất cứ lúc nào ở mục Hướng dẫn trong menu, hoặc nút ❓ ở góc màn hình.',
    },
  ],
};

// Bản 0.1.0 là bản đầu tiên: chưa có tour "Có gì mới" (thêm TourDef có whatsNewVersion khi phát hành bản sau).
export const TOURS: TourDef[] = [welcome, aiSetup, catalog, library, plans, slides, questions, exams, worksheets, lessonHub, classes];

/**
 * Hành trình đầy đủ theo thứ tự công việc của giáo viên: cài đặt AI → chương trình → học liệu sẵn có → giáo án →
 * slide bài giảng → câu hỏi → đề → phiếu → làm tất cả từ một bài → lớp học. Giáo viên (member) không có màn Cài đặt AI.
 */
export const FULL_JOURNEY: JourneyDef = {
  id: 'journey-full',
  title: 'Hướng dẫn đầy đủ',
  summary: 'Đi lần lượt qua các màn chính, từ cài đặt AI, chương trình, giáo án tới câu hỏi, đề kiểm tra và phiếu bài tập.',
  tourIds: ['welcome', 'ai-setup', 'catalog', 'library', 'plans', 'slides', 'questions', 'exams', 'worksheets', 'lesson-hub', 'classes'],
  // Mỗi giáo viên tự soạn học liệu của mình => tự hiện lần đầu cho mọi vai trò.
  autoStartRoles: ['owner', 'admin', 'member'],
};
export const JOURNEYS: JourneyDef[] = [FULL_JOURNEY];

/** Checklist người mới (mọi giáo viên, xem CHECKLIST_PERM). Dữ kiện từ GET /dashboard (facts.ts). */
export const CHECKLIST: ChecklistItemDef[] = [
  { id: 'library', title: 'Tải tài liệu đầu tiên lên kho', tourId: 'library', fact: 'hasLibrary' },
  { id: 'plan', title: 'Soạn giáo án đầu tiên', tourId: 'plans', fact: 'hasPlan' },
  { id: 'question', title: 'Thêm câu hỏi vào ngân hàng', tourId: 'questions', fact: 'hasQuestion' },
  { id: 'exam', title: 'Tạo đề kiểm tra', tourId: 'exams', fact: 'hasExam' },
  { id: 'worksheet', title: 'Tạo phiếu bài tập', tourId: 'worksheets', fact: 'hasWorksheet' },
  { id: 'print', title: 'Mở bản in A4 (In / PDF)', tourId: 'exams', events: ['print:exam', 'print:plan', 'print:worksheet'] },
];

/** Quyền cần có để thấy checklist người mới: mọi giáo viên. */
export const CHECKLIST_PERM = 'content.use';
