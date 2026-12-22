// SPDX-License-Identifier: GPL-3.0-or-later
// Bản dịch tiếng Anh của module Hướng dẫn. Khóa = câu tiếng Việt gốc (như packages/shared/src/i18n/en).
// Để riêng trong module để chép sang app HOLO khác chỉ cần chép cả thư mục onboarding/.
const en: Record<string, string> = {
  // Giao diện chung
  'Hướng dẫn': 'Guide',
  'Hướng dẫn màn này': 'Guide for this screen',
  'Tiếp': 'Next',
  'Trước': 'Back',
  'Xong': 'Done',
  'Đóng': 'Close',
  'Bước {current}/{total}': 'Step {current}/{total}',
  'Xem': 'Start',
  'Xem lại': 'Replay',
  'Đã xem': 'Viewed',
  'Có cập nhật': 'Updated',
  'Mới': 'New',
  'Tất cả hướng dẫn': 'All guides',
  'Hướng dẫn từng bước': 'Step-by-step guides',
  'Bấm "Xem" để được chỉ từng bước ngay trên màn hình. Chỉ liệt kê các màn tài khoản của bạn được dùng.':
    'Click "Start" for an on-screen walkthrough. Only screens your account can use are listed.',
  'Hiện lại hướng dẫn cho người mới': 'Show beginner guides again',
  'Đã bật lại hướng dẫn cho người mới.': 'Beginner guides are back on.',
  'Bật hướng dẫn và mẹo trên màn hình': 'Show on-screen guides and tips',
  'Tắt thì không tự hiện hướng dẫn, ẩn nút ❓ và danh sách việc cần làm. Lưu riêng trên máy này cho tài khoản của bạn.':
    'When off, guides no longer start on their own and the ❓ button and to-do list are hidden. Saved on this device for your account.',
  'Hướng dẫn đang tắt. Bật lại để dùng nút ❓ và danh sách việc cần làm.': 'Guides are turned off. Turn them on to use the ❓ button and the to-do list.',
  'Hướng dẫn đã bị tắt khi đóng gói phần mềm.': 'Guides were disabled when this build was made.',
  'Hướng dẫn nhanh (văn bản)': 'Quick guide (text)',
  'Bản hướng dẫn dạng chữ hiện có bằng tiếng Việt.': 'The text guide is currently available in Vietnamese only.',
  'Không mở được hướng dẫn trên màn này.': 'Could not open the guide on this screen.',
  'Màn này chưa có hướng dẫn từng bước. Xem tất cả hướng dẫn?': 'This screen has no walkthrough yet. See all guides?',
  // Checklist
  'Việc cần làm để bắt đầu': 'Getting started',
  'Bấm một việc để được hướng dẫn từng bước.': 'Click a task for a step-by-step walkthrough.',
  '{done}/{total} việc': '{done}/{total} tasks',
  'Thu gọn': 'Collapse',
  'Mở rộng': 'Expand',
  'Ẩn': 'Hide',
  'Hiện danh sách việc cần làm': 'Show the to-do list',
  'Đã ẩn danh sách việc cần làm. Mở lại ở trang Hướng dẫn.': 'To-do list hidden. Reopen it from the Guide page.',
  'Tuyệt vời! Bạn đã hoàn thành các bước bắt đầu.': 'Great! You have finished getting started.',
  'Tải tài liệu đầu tiên lên kho': 'Upload your first file to the library',
  'Soạn giáo án đầu tiên': 'Write your first lesson plan',
  'Thêm câu hỏi vào ngân hàng': 'Add questions to the bank',
  'Tạo đề kiểm tra': 'Create a test',
  'Tạo phiếu bài tập': 'Create a worksheet',
  'Mở bản in A4 (In / PDF)': 'Open an A4 print view (Print / PDF)',
  // Tour: Chào mừng
  'Chào mừng đến HOLO Teacher': 'Welcome to HOLO Teacher',
  'Làm quen menu, lối tắt soạn bài và danh sách việc cần làm.': 'Get to know the menu, the lesson shortcuts and the to-do list.',
  'Hướng dẫn sẽ đi lần lượt qua các màn chính, theo thứ tự công việc của giáo viên. Bấm "Tiếp" để xem, "Bỏ qua" để dừng; mở lại và tiếp tục bất cứ lúc nào ở mục Hướng dẫn.':
    'The guide walks you through the main screens in the order a teacher works. Click "Next" to continue or "Skip" to stop; reopen it and continue any time from the Guide page.',
  'Menu chính': 'Main menu',
  'Từ một bài học, Giáo án, Ngân hàng câu hỏi, Đề kiểm tra, Phiếu bài tập, Kho học liệu, Lớp học, Chương trình và Cài đặt. Học liệu bạn tạo chỉ bạn (và quản trị) xem được.':
    'From a lesson, Lesson plans, Question bank, Tests, Worksheets, Library, Classes, Curriculum and Settings. Materials you create are visible only to you (and administrators).',
  'Việc cần làm và lối tắt': 'To-do list and shortcuts',
  'Danh sách 6 việc tự đánh dấu khi bạn làm xong (tính từ học liệu đã có); bấm một việc để được hướng dẫn. Bên dưới là lối tắt: chọn một bài học, soạn giáo án, tạo đề kiểm tra hoặc phiếu bài tập.':
    'Six tasks that tick themselves off as you complete them (based on the materials you have); click one for a walkthrough. Below are shortcuts: pick a lesson, write a lesson plan, create a test or a worksheet.',
  'Cần trợ giúp?': 'Need help?',
  'Nút ❓ ở góc màn hình mở hướng dẫn từ màn đang xem đến hết, hoặc chỉ màn đó. Trang Hướng dẫn trong menu cho xem lại toàn bộ hoặc tiếp tục từ chỗ dừng.':
    'The ❓ button in the corner runs the guide from the current screen to the end, or for that screen only. The Guide page in the menu lets you replay everything or continue where you left off.',
  // Tour: Cài đặt AI
  'Cài đặt AI': 'AI settings',
  'Chọn không dùng AI, AI online hoặc AI offline (Ollama); thêm API key.': 'Choose no AI, online AI or offline AI (Ollama); add API keys.',
  'Chế độ AI': 'AI mode',
  'Mặc định không dùng AI: mọi chức năng chính vẫn chạy, không cần mạng. AI online gửi tên bài và yêu cầu tới nhà cung cấp; AI offline chạy Ollama trên máy, dữ liệu không rời máy.':
    'AI is off by default: every main feature still works without a network. Online AI sends the lesson name and your request to the provider; offline AI runs Ollama on this computer and data never leaves it.',
  'Nhà cung cấp AI': 'AI providers',
  'Thêm API key (ChatGPT, Gemini…) hoặc Ollama. Key được mã hóa trên máy chủ, giáo viên dùng AI mà không thấy key.':
    'Add an API key (ChatGPT, Gemini…) or Ollama. Keys are encrypted on the server; teachers use AI without seeing them.',
  'Người dùng và chi phí AI': 'Users and AI cost',
  'Tab Người dùng để tạo tài khoản cho giáo viên; tab Chi phí AI xem lượng dùng theo tháng. Không nhập tên, điểm của học sinh vào ô yêu cầu AI.':
    "The Users tab creates teacher accounts; the AI cost tab shows monthly usage. Never type students' names or marks into an AI request.",
  // Tour: Chương trình
  'Chương trình': 'Curriculum',
  'Môn, chương / chủ đề, bài học và yêu cầu cần đạt dùng chung.': 'Shared subjects, units, lessons and learning outcomes.',
  'Chọn môn và lớp': 'Pick a subject and grade',
  'Danh mục bài học dùng chung cho cả trường. Chọn môn, lớp để xem các chương và bài.': 'The lesson catalog is shared by the whole school. Pick a subject and grade to see its units and lessons.',
  'Thêm chương, bài của bộ sách bạn dạy': 'Add the units and lessons of your textbook',
  'Thêm chương / chủ đề rồi thêm bài, tự nhập yêu cầu cần đạt. Yêu cầu cần đạt được đưa vào giáo án, đề và phiếu bài tập.':
    'Add a unit, then its lessons, and type in the learning outcomes yourself. Outcomes flow into lesson plans, tests and worksheets.',
  // Tour: Kho học liệu
  'Kho học liệu': 'Library',
  'Tải lên, phân loại và tìm lại tài liệu của riêng bạn.': 'Upload, classify and find your own files.',
  'Tải tài liệu lên': 'Upload files',
  'Lưu file Word, PDF, ảnh… (tối đa 20 MB) kèm môn, lớp, thẻ và ghi chú. Chỉ bạn (và quản trị) xem được.':
    'Store Word, PDF, image files… (up to 20 MB) with subject, grade, tags and notes. Only you (and administrators) can see them.',
  'Tìm lại tài liệu': 'Find files again',
  'Tìm theo tên, thẻ, ghi chú hoặc lọc theo loại, môn, lớp.': 'Search by name, tag or note, or filter by type, subject and grade.',
  // Tour: Giáo án
  'Soạn giáo án': 'Lesson plans',
  'Giáo án': 'Lesson plans',
  'Mẫu 4 hoạt động, AI soạn nháp, lưu mẫu, xuất Word / PDF.': 'Four-activity template, AI drafts, saved templates, Word / PDF export.',
  'Soạn từ mẫu trống': 'Start from a blank template',
  'Giáo án theo 4 hoạt động: Mở đầu, Hình thành kiến thức, Luyện tập, Vận dụng.': 'Plans follow four activities: Warm-up, New knowledge, Practice, Application.',
  'AI soạn giáo án': 'AI lesson plan',
  'Khi quản trị đã bật AI (Cài đặt > AI & API key): chọn bài, AI soạn bản nháp để bạn đọc và sửa trước khi lưu.':
    'Once an administrator has turned AI on (Settings > AI & API key): pick a lesson and AI writes a draft for you to read and edit before saving.',
  'Mẫu đã lưu': 'Saved templates',
  'Giáo án tốt có thể "Lưu làm mẫu" để dùng lại cấu trúc cho bài khác.': 'Use "Save as template" on a good plan to reuse its structure for other lessons.',
  'Các hoạt động dạy học': 'Teaching activities',
  'Nhập mục tiêu, cách tổ chức, sản phẩm và thời lượng từng hoạt động; tổng thời lượng được kiểm tra với tiết học.':
    'Enter the goal, organisation, output and duration of each activity; the total is checked against the lesson length.',
  'Xuất Word, in hoặc lưu PDF': 'Export to Word, print or save as PDF',
  'Lưu rồi tải Word, hoặc mở bản in A4 và chọn "Lưu thành PDF" trong hộp thoại in.': 'Save, then download Word, or open the A4 print view and choose "Save as PDF" in the print dialog.',
  // Tour: Slide bài giảng
  'Slide bài giảng': 'Lesson slides',
  'Dựng slide từ giáo án, chọn mẫu giao diện, trình chiếu ngay hoặc tải PowerPoint.':
    'Build slides from a lesson plan, pick a design, present straight away or download PowerPoint.',
  'Tạo bộ slide': 'Create a slide deck',
  'Tạo bộ slide cho một bài học. Trong trang soạn, bấm Dựng từ giáo án: mỗi hoạt động của giáo án thành slide, việc của học sinh hiện trên slide, việc của giáo viên vào ghi chú. Không cần AI. Ở trang giáo án cũng có nút Tạo slide từ giáo án.':
    'Create a deck for a lesson. In the editor, click Build from lesson plan: each activity of the plan becomes slides, student tasks go on the slide and teacher tasks into the notes. No AI needed. The lesson plan page also has a Create slides from lesson plan button.',
  'AI tạo slide': 'AI slides',
  'Khi đã bật AI: AI soạn bản nháp bộ slide theo bài học để bạn duyệt và sửa trước khi dùng.':
    'With AI turned on: AI drafts a deck for the lesson for you to review and edit before use.',
  'Slide mẫu': 'Slide designs',
  'Bấm một mẫu giao diện để bắt đầu bộ slide có sẵn khung 4 hoạt động. Đổi mẫu bất cứ lúc nào khi soạn.':
    'Click a design to start a deck with a ready-made 4-activity outline. You can change the design at any time while editing.',
  'Tìm bộ slide': 'Find a deck',
  'Gõ tên bộ slide để tìm lại bộ đã soạn.': 'Type a deck name to find one you made.',
  'Bộ slide đã soạn': 'Your decks',
  'Mỗi dòng ghi môn, lớp, số slide, mẫu và nguồn (soạn tay, từ giáo án, AI). Bấm tên để mở: thêm, sửa slide, chèn câu trắc nghiệm từ ngân hàng, ghi chú cho giáo viên, rồi Trình chiếu hoặc tải PowerPoint.':
    'Each row shows subject, grade, number of slides, design and source (manual, from a lesson plan, AI). Click the name to open it: add or edit slides, insert multiple-choice questions from the bank, add teacher notes, then Present or download PowerPoint.',
  // Tour: Ngân hàng câu hỏi
  'Ngân hàng câu hỏi': 'Question bank',
  'Thêm câu, nhập từ Excel / Word, AI gợi ý câu theo bài.': 'Add questions, import from Excel / Word, get AI suggestions per lesson.',
  'Lọc theo bài, mức độ, dạng câu': 'Filter by lesson, level and type',
  'Câu hỏi gắn với bài học, mức độ (Nhận biết, Thông hiểu, Vận dụng) và dạng câu. Đề kiểm tra lấy câu theo các thông tin này.':
    'Each question is tied to a lesson, a level (Recall, Understanding, Application) and a type. Tests pick questions by these fields.',
  'Nhập từ Excel / Word': 'Import from Excel / Word',
  'Tải file mẫu, điền câu hỏi, xem trước rồi nhập một lần. Câu trùng được bỏ qua.': 'Download the template, fill in questions, preview and import in one go. Duplicates are skipped.',
  'AI tạo câu hỏi': 'AI questions',
  'Chọn một bài ở bộ lọc rồi để AI gợi ý câu hỏi; bạn duyệt từng câu trước khi lưu vào ngân hàng.': 'Pick a lesson in the filter and let AI suggest questions; you review each one before it goes into the bank.',
  'Thêm từng câu': 'Add questions one by one',
  'Trắc nghiệm, đúng/sai, điền khuyết, tự luận; ghi đáp án và số điểm.': 'Multiple choice, true/false, fill-in and essay; with the answer and points.',
  // Tour: Đề kiểm tra
  'Đề kiểm tra': 'Tests',
  'Ma trận, đặc tả, sinh nhiều mã đề có đảo câu và đáp án.': 'Blueprint, specification, several test codes with shuffled questions and answers.',
  'Tạo đề': 'Create a test',
  'Cần có câu hỏi trong ngân hàng trước, rồi tạo đề và lập ma trận.': 'Add questions to the bank first, then create a test and build its blueprint.',
  'Thông tin đề': 'Test details',
  'Tên đề, thời gian, số mã đề và cách đảo: đảo câu, đảo đáp án trắc nghiệm.': 'Title, duration, number of test codes and shuffling: question order and multiple-choice options.',
  'Ma trận đề': 'Test blueprint',
  'Mỗi dòng: bài / chương, mức độ, dạng câu, số câu và điểm. Bên cạnh hiện số câu có sẵn trong ngân hàng; tổng điểm nên bằng 10.':
    'Each row: lesson / unit, level, type, number of questions and points. The number available in the bank is shown beside it; the total should be 10 points.',
  'Sinh đề': 'Generate',
  'Sinh các mã đề 101, 102… có đáp án riêng từng mã. Sau đó tải Word từng mã, đáp án, bản đặc tả, hoặc In / PDF.':
    'Generates test codes 101, 102… each with its own answer key. Then download Word for each code, the answer keys and the specification, or Print / PDF.',
  // Tour: Phiếu bài tập
  'Phiếu bài tập': 'Worksheets',
  'Phiếu A4: điền, nối, trắc nghiệm, tự luận; in kèm đáp án.': 'A4 worksheets: fill-in, matching, multiple choice, essay; print with answers.',
  'Tạo phiếu': 'Create a worksheet',
  'Tạo phiếu bài tập A4 cho một bài học, phân hóa theo mức độ.': 'Create an A4 worksheet for a lesson, differentiated by level.',
  'AI tạo phiếu': 'AI worksheet',
  'Khi đã bật AI: AI soạn bản nháp các phần của phiếu để bạn sửa.': 'With AI turned on, AI drafts the worksheet sections for you to edit.',
  'Thêm phần': 'Add sections',
  'Thêm phần điền từ, nối, trắc nghiệm hoặc tự luận; đổi thứ tự, sửa từng câu.': 'Add fill-in, matching, multiple-choice or essay sections; reorder them and edit each item.',
  'Lấy từ ngân hàng': 'Take from the bank',
  'Lấy nhanh câu hỏi đã có của bài vào phiếu.': "Quickly pull the lesson's existing questions into the worksheet.",
  'In phiếu': 'Print the worksheet',
  'Mở bản in A4 (có thể kèm đáp án) hoặc tải Word.': 'Open the A4 print view (optionally with answers) or download Word.',
  // Tour: Từ một bài học
  'Từ một bài học': 'From a lesson',
  'Chọn bài một lần, làm giáo án, phiếu, câu hỏi và đề cho bài đó.': 'Pick a lesson once, then make its plan, worksheet, questions and test.',
  'Chọn một bài học': 'Pick a lesson',
  'Chọn môn, lớp, chương rồi bài. Trang của bài gom giáo án, phiếu bài tập, câu hỏi và đề kiểm tra của bài đó, kèm nút tạo mới.':
    "Pick a subject, grade, unit and lesson. The lesson page gathers that lesson's plans, worksheets, questions and tests, with buttons to create new ones.",
  // Tour: Lớp học
  'Lớp học': 'Classes',
  'Lớp theo năm học, danh sách học sinh nhập từ Excel.': 'Classes by school year, student lists imported from Excel.',
  'Thêm lớp': 'Add a class',
  'Tạo lớp theo năm học, rồi mở lớp để thêm học sinh hoặc nhập danh sách từ Excel.': 'Create a class for the school year, then open it to add students or import the list from Excel.',
  'Hoàn tất': 'All done',
  'Bạn đã đi hết các màn chính. Mở lại hướng dẫn bất cứ lúc nào ở mục Hướng dẫn trong menu, hoặc nút ❓ ở góc màn hình.':
    'You have seen all the main screens. Reopen the guide any time from Guide in the menu or the ❓ button in the corner.',
  // Hành trình
  'Đi lần lượt qua các màn chính, từ cài đặt AI, chương trình, giáo án tới câu hỏi, đề kiểm tra và phiếu bài tập.':
    'Goes through the main screens in order, from AI settings, curriculum and lesson plans to questions, tests and worksheets.',
  'Hướng dẫn đầy đủ': 'Complete walkthrough',
  'Tổng quan': 'Overview',
  'Có gì mới': "What's new",
  'Tiếp: {screen} →': 'Next: {screen} →',
  'Màn {screen}/{screens} · Bước {current}/{total}': 'Screen {screen}/{screens} · Step {current}/{total}',
  'Bỏ qua': 'Skip',
  'Dừng hướng dẫn': 'Stop the guide',
  'Xem toàn bộ từ đầu': 'Start from the beginning',
  'Tiếp tục từ chỗ dừng': 'Continue where you left off',
  'Đang dừng ở: {screen}': 'Stopped at: {screen}',
  'Từ màn này đến hết': 'From this screen to the end',
  'Chỉ màn này': 'This screen only',
  'Hướng dẫn theo từng màn': 'Guides by screen',
  'Xem lại một màn riêng lẻ.': 'Replay a single screen.',
  'Chạy liền mạch qua {n} màn; màn tài khoản của bạn không dùng sẽ tự bỏ qua.': 'Runs through {n} screens in one go; screens your account cannot use are skipped.',
};

export default en;
