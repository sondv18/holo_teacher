// SPDX-License-Identifier: GPL-3.0-or-later
// Môi trường cho tiến trình Claude/Codex CLI chạy bằng THUÊ BAO người dùng đã đăng nhập.
// Chỉ sao chép danh sách biến hệ thống được phép (allowlist), rồi xóa phòng hờ mọi biến có thể khiến CLI
// chuyển sang tính tiền API. KHÔNG BAO GIỜ đặt API key ở đây; không đọc hay chuyển token đăng nhập của CLI.

/** Biến hệ thống tối thiểu để CLI chạy được và tìm được thư mục cấu hình / đăng nhập của người dùng. */
const SYSTEM_ENV_KEYS = [
  'PATH', 'Path', 'PATHEXT', 'SystemRoot', 'SYSTEMROOT', 'SystemDrive', 'windir', 'COMSPEC',
  'TEMP', 'TMP', 'TMPDIR', 'HOME', 'HOMEDRIVE', 'HOMEPATH', 'USERPROFILE', 'USERNAME', 'USERDOMAIN',
  'APPDATA', 'LOCALAPPDATA', 'ALLUSERSPROFILE', 'PUBLIC',
  'PROGRAMFILES', 'ProgramFiles', 'ProgramFiles(x86)', 'ProgramData', 'PROGRAMDATA',
  'PROCESSOR_ARCHITECTURE', 'NUMBER_OF_PROCESSORS', 'SESSIONNAME',
  'LANG', 'LC_ALL', 'TZ',
  // Thư mục cấu hình / phiên thuê bao tùy biến (chỉ là đường dẫn, không phải key)
  'CODEX_HOME', 'CLAUDE_CONFIG_DIR', 'XDG_CONFIG_HOME', 'XDG_DATA_HOME',
  // Chứng chỉ, proxy của trường / doanh nghiệp (CLI cần để tới được máy chủ của hãng)
  'NODE_EXTRA_CA_CERTS', 'SSL_CERT_FILE', 'SSL_CERT_DIR',
  'HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'http_proxy', 'https_proxy', 'no_proxy',
];

/** Biến khiến Claude chuyển sang API key / Bedrock / Vertex / Foundry (tính tiền theo lượt): phải vắng mặt. */
const CLAUDE_STRIP = [
  'ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL',
  'ANTHROPIC_PROFILE', 'ANTHROPIC_FEDERATION_RULE_ID', 'ANTHROPIC_ORGANIZATION_ID', 'ANTHROPIC_WORKSPACE_ID',
  'CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX', 'CLAUDE_CODE_USE_FOUNDRY',
  'AWS_BEARER_TOKEN_BEDROCK', 'ANTHROPIC_FOUNDRY_API_KEY', 'ANTHROPIC_FOUNDRY_AUTH_TOKEN', 'ANTHROPIC_AWS_API_KEY',
  'CLAUDE_CODE_OAUTH_TOKEN', 'CLAUDE_CODE_SIMPLE',
];

/** Biến khiến Codex dùng API key thay cho đăng nhập ChatGPT. */
const CODEX_STRIP = ['OPENAI_API_KEY', 'CODEX_API_KEY', 'CODEX_ACCESS_TOKEN', 'OPENAI_BASE_URL', 'OPENAI_ORG_ID', 'OPENAI_PROJECT_ID'];

export type CliKind = 'claude' | 'codex';

function allowlisted(): Record<string, string> {
  const env: Record<string, string> = {};
  for (const k of SYSTEM_ENV_KEYS) {
    const v = process.env[k];
    if (v !== undefined) env[k] = v;
  }
  return env;
}

/** Env cho CLI chạy bằng thuê bao: dựng từ allowlist (không biến tính phí nào lọt vào), xóa phòng hờ nhóm cấm của CẢ HAI hãng. */
export function subscriptionEnv(kind: CliKind): Record<string, string> {
  const env = allowlisted();
  for (const k of [...CLAUDE_STRIP, ...CODEX_STRIP]) delete env[k];
  if (kind === 'claude') {
    env.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC = '1';
    env.DISABLE_TELEMETRY = '1';
    env.DISABLE_ERROR_REPORTING = '1';
    env.DISABLE_AUTOUPDATER = '1';
  }
  return env;
}

/** Env tối thiểu cho tiến trình phụ (trình cài đặt chính thức): chỉ allowlist, không dính biến tính phí. */
export function systemEnv(): Record<string, string> {
  const env = allowlisted();
  for (const k of [...CLAUDE_STRIP, ...CODEX_STRIP]) delete env[k];
  return env;
}

/** Danh sách biến bị loại (để test và hiển thị). */
export function strippedKeys(): string[] {
  return [...CLAUDE_STRIP, ...CODEX_STRIP];
}
