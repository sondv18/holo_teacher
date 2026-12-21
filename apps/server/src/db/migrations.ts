// SPDX-License-Identifier: GPL-3.0-or-later
// Migration chỉ THÊM MỚI, không sửa migration đã phát hành. Thời gian lưu mili-giây UTC.

export interface Migration {
  name: string;
  sql: string;
}

export const MIGRATIONS: Migration[] = [
  {
    name: '0001_init',
    sql: `
CREATE TABLE app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE settings (key TEXT PRIMARY KEY, value_json TEXT NOT NULL, updated_at INTEGER NOT NULL);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner','admin','member')),
  active INTEGER NOT NULL DEFAULT 1,
  last_login_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf TEXT NOT NULL,
  ip TEXT,
  user_agent TEXT,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE ai_providers (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('openai','gemini','openai_compatible')),
  name TEXT NOT NULL,
  key_enc TEXT,
  key_hint TEXT,
  base_url TEXT,
  default_model TEXT NOT NULL,
  fast_model TEXT,
  models_json TEXT NOT NULL DEFAULT '[]',
  enabled INTEGER NOT NULL DEFAULT 1,
  is_default INTEGER NOT NULL DEFAULT 0,
  price_in REAL NOT NULL DEFAULT 0,
  price_out REAL NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE ai_usage (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  provider_id TEXT,
  provider_kind TEXT,
  model TEXT,
  task TEXT NOT NULL,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  cost REAL NOT NULL DEFAULT 0,
  ok INTEGER NOT NULL DEFAULT 1,
  error TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_ai_usage_time ON ai_usage(created_at);

CREATE TABLE audit_log (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  meta_json TEXT,
  ip TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_audit_time ON audit_log(created_at);
`,
  },
  {
    // HOLO Teacher: danh mục chương trình, giáo án, ngân hàng câu hỏi, đề thi, phiếu bài tập, kho học liệu, lớp học.
    name: '0002_teacher',
    sql: `
CREATE TABLE subjects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE books (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  note TEXT,
  created_at INTEGER NOT NULL
);
CREATE TABLE units (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL REFERENCES subjects(id),
  book_id TEXT REFERENCES books(id),
  grade INTEGER NOT NULL,
  ord INTEGER NOT NULL DEFAULT 0,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_units_subject ON units(subject_id, grade, ord);
CREATE TABLE lessons (
  id TEXT PRIMARY KEY,
  unit_id TEXT NOT NULL REFERENCES units(id),
  ord INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL,
  periods INTEGER NOT NULL DEFAULT 1,
  objectives TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_lessons_unit ON lessons(unit_id, ord);

CREATE TABLE lesson_plans (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  lesson_id TEXT REFERENCES lessons(id) ON DELETE SET NULL,
  subject_id TEXT NOT NULL REFERENCES subjects(id),
  grade INTEGER NOT NULL,
  title TEXT NOT NULL,
  duration_min INTEGER NOT NULL DEFAULT 35,
  data_json TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'manual',
  ai_model TEXT,
  is_template INTEGER NOT NULL DEFAULT 0,
  template_name TEXT,
  search_text TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_plans_owner ON lesson_plans(owner_id, updated_at);
CREATE INDEX idx_plans_lesson ON lesson_plans(lesson_id);

CREATE TABLE questions (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  subject_id TEXT NOT NULL REFERENCES subjects(id),
  grade INTEGER NOT NULL,
  unit_id TEXT REFERENCES units(id) ON DELETE SET NULL,
  lesson_id TEXT REFERENCES lessons(id) ON DELETE SET NULL,
  level INTEGER NOT NULL CHECK (level BETWEEN 1 AND 3),
  type TEXT NOT NULL CHECK (type IN ('mcq','tf','fill','essay')),
  stem TEXT NOT NULL,
  options_json TEXT NOT NULL DEFAULT '[]',
  answer TEXT NOT NULL DEFAULT '',
  explanation TEXT NOT NULL DEFAULT '',
  points REAL NOT NULL DEFAULT 1,
  source TEXT NOT NULL DEFAULT 'manual',
  fingerprint TEXT NOT NULL,
  used_count INTEGER NOT NULL DEFAULT 0,
  search_text TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_questions_owner ON questions(owner_id, subject_id, grade);
CREATE INDEX idx_questions_lesson ON questions(lesson_id);
CREATE INDEX idx_questions_fp ON questions(owner_id, fingerprint);

CREATE TABLE exams (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  subject_id TEXT NOT NULL REFERENCES subjects(id),
  grade INTEGER NOT NULL,
  duration_min INTEGER NOT NULL DEFAULT 40,
  school_name TEXT NOT NULL DEFAULT '',
  term TEXT NOT NULL DEFAULT '',
  school_year TEXT NOT NULL DEFAULT '',
  matrix_json TEXT NOT NULL DEFAULT '[]',
  variant_count INTEGER NOT NULL DEFAULT 2,
  shuffle_questions INTEGER NOT NULL DEFAULT 1,
  shuffle_options INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'draft',
  seed INTEGER,
  items_json TEXT NOT NULL DEFAULT '[]',
  variants_json TEXT NOT NULL DEFAULT '[]',
  generated_at INTEGER,
  search_text TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_exams_owner ON exams(owner_id, updated_at);

CREATE TABLE worksheets (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  lesson_id TEXT REFERENCES lessons(id) ON DELETE SET NULL,
  subject_id TEXT NOT NULL REFERENCES subjects(id),
  grade INTEGER NOT NULL,
  title TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT 'standard',
  instructions TEXT NOT NULL DEFAULT '',
  data_json TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'manual',
  search_text TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_worksheets_owner ON worksheets(owner_id, updated_at);

CREATE TABLE library_files (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  data BLOB NOT NULL,
  kind TEXT NOT NULL DEFAULT 'other',
  subject_id TEXT REFERENCES subjects(id) ON DELETE SET NULL,
  grade INTEGER,
  school_year TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  text_content TEXT NOT NULL DEFAULT '',
  search_text TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_library_owner ON library_files(owner_id, created_at);

CREATE TABLE classes (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  grade INTEGER NOT NULL,
  school_year TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  archived INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_classes_owner ON classes(owner_id, school_year);
CREATE TABLE students (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  ord INTEGER NOT NULL,
  code TEXT NOT NULL,
  full_name TEXT NOT NULL,
  gender TEXT NOT NULL DEFAULT '',
  birth_date TEXT NOT NULL DEFAULT '',
  parent_name TEXT NOT NULL DEFAULT '',
  parent_phone TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_students_class ON students(class_id, ord);
`,
  },
  {
    // Slide bài giảng (BR-70..BR-75): soạn tay, dựng từ giáo án hoặc AI; xuất PowerPoint.
    name: '0003_slides',
    sql: `
CREATE TABLE slide_decks (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  lesson_id TEXT REFERENCES lessons(id) ON DELETE SET NULL,
  plan_id TEXT REFERENCES lesson_plans(id) ON DELETE SET NULL,
  subject_id TEXT NOT NULL REFERENCES subjects(id),
  grade INTEGER NOT NULL,
  title TEXT NOT NULL,
  theme TEXT NOT NULL DEFAULT 'classic',
  data_json TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'manual',
  search_text TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_slide_decks_owner ON slide_decks(owner_id, updated_at);
CREATE INDEX idx_slide_decks_lesson ON slide_decks(lesson_id);
`,
  },
  {
    // Ảnh đại diện học sinh cho trò chơi gọi lên bảng (BR-58): '' = tự động, con vật emoji, hoặc ảnh nhỏ (data URL).
    name: '0004_student_avatar',
    sql: `ALTER TABLE students ADD COLUMN avatar TEXT NOT NULL DEFAULT '';`,
  },
];
