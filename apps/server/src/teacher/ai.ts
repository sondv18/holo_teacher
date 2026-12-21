// SPDX-License-Identifier: GPL-3.0-or-later
// AI hỗ trợ giáo viên: soạn giáo án, tạo câu hỏi, tạo phiếu bài tập, tạo slide bài giảng (BR-60..BR-65, BR-75).
// Kết quả AI chỉ là bản nháp trả về trình duyệt; giáo viên xem, sửa rồi mới lưu. Không bao giờ gửi dữ liệu học sinh.
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ACTIVITY_KINDS, AI_MODES, LEVELS, normalizeAiQuestions, normalizeDeck, normalizePlan, normalizeWorksheet, QTYPES, TeacherAiInput, WS_KINDS, WS_LEVELS, type AiMode, type PlanDto, type UsageRowDto } from '@teacher/shared';
import type { Actor, AppContext } from '../core/context.ts';
import type { Row } from '../db/database.ts';
import { AppError, badRequest } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { requireAdmin } from '../app/access.ts';
import { chat, extractJson, type ChatRequest, type ChatResult } from '../ai/clients.ts';
import { allowedModels, isLocalUrl, resolveProvider, type ResolvedProvider } from '../ai/providers.ts';
import { getCliSettings, requireDesktop } from '../ai/cli/index.ts';
import { cliChat, engineLabel } from '../ai/cli/engines.ts';
import { lessonRef, requireSubject } from './catalog.ts';
import { fileText } from './library.ts';
import { getPlan } from './plans.ts';

type AiIn = ReturnType<typeof TeacherAiInput.parse>;

/** Không nhận thêm chữ nào từ AI trong khoảng này thì dừng và báo lỗi (không để giáo viên chờ mãi). Test được đổi. */
export const AI_LIMITS = { idleMs: 90_000, /** Claude/Codex qua CLI: khởi động chậm hơn, Codex chỉ trả chữ khi viết xong */ cliIdleMs: 300_000 };

// ---------- chế độ AI
export function getAiMode(ctx: AppContext): AiMode {
  const m = ctx.getSetting<AiMode>('ai_mode', 'off');
  return AI_MODES.some((x) => x.id === m) ? m : 'off';
}
export function setAiMode(ctx: AppContext, actor: Actor, mode: AiMode): AiMode {
  requireAdmin(actor);
  if (mode === 'subscription') requireDesktop(ctx);
  ctx.setSetting('ai_mode', mode);
  ctx.audit(actor, 'ai.mode', 'setting', 'ai_mode', { mode });
  return mode;
}

/** BR-60: không AI → từ chối; offline → chỉ AI địa chỉ nội bộ (Ollama); online → chỉ AI qua Internet. */
export function resolveForMode(ctx: AppContext, providerId: string | null): ResolvedProvider {
  const mode = getAiMode(ctx);
  if (mode === 'off') throw new AppError(409, 'AI_OFF', 'Đang ở chế độ không dùng AI. Quản trị bật AI trong Cài đặt → AI');
  if (mode === 'subscription') throw new AppError(409, 'AI_MODE_MISMATCH', 'Đang ở chế độ AI thuê bao (Claude, Codex): không dùng nhà cung cấp API key');
  const local = (r: Row) => r.kind === 'openai_compatible' && isLocalUrl(r.base_url);
  return mode === 'offline'
    ? resolveProvider(ctx, providerId, local, 'Chế độ AI offline chỉ dùng AI chạy trên máy (Ollama). Kiểm tra cấu hình Ollama trong Cài đặt → AI')
    : resolveProvider(ctx, providerId, (r) => !local(r), 'Chế độ AI online cần một AI có API key. Vào Cài đặt → AI để nhập key');
}

// ---------- prompt
const SYSTEM = [
  'Bạn là trợ lý chuyên môn cho giáo viên phổ thông Việt Nam, am hiểu Chương trình giáo dục phổ thông 2018 và cách soạn bài theo hướng phát triển phẩm chất, năng lực.',
  'Viết tiếng Việt chuẩn, phù hợp lứa tuổi học sinh, ngắn gọn, dễ dùng trên lớp. Với môn Tiếng Anh, nội dung học sinh dùng viết bằng tiếng Anh, hướng dẫn cho giáo viên viết tiếng Việt.',
  'Không bịa số liệu, trích dẫn hay tên sách; không chép nguyên văn sách giáo khoa. Kiến thức phải chính xác; với Toán, tự kiểm tra lại mọi phép tính và đáp án.',
  'Chỉ trả về đúng một đối tượng JSON theo cấu trúc được yêu cầu, không thêm lời giải thích.',
].join('\n');

interface LessonCtx {
  subject: string;
  grade: number;
  title: string;
  unit: string;
  objectives: string;
  content: string;
}

function lessonCtx(ctx: AppContext, actor: Actor, i: AiIn): { l: LessonCtx; subjectId: string } {
  let l: LessonCtx;
  let subjectId: string;
  if (i.lessonId) {
    const r = lessonRef(ctx, i.lessonId);
    l = {
      subject: r.subjectName,
      grade: r.grade,
      title: r.title,
      unit: r.unitName,
      objectives: r.objectives,
      content: r.content,
    };
    subjectId = r.subjectId;
  } else {
    if (!i.subjectId || !i.grade || !i.title.trim()) throw badRequest('Chọn bài học, hoặc nhập môn, lớp và tên bài');
    l = {
      subject: requireSubject(ctx, i.subjectId).name,
      grade: i.grade,
      title: i.title.trim(),
      unit: '',
      objectives: '',
      content: '',
    };
    subjectId = i.subjectId;
  }
  const extra = [i.sourceText.trim(), i.libraryFileId ? fileText(ctx, actor, i.libraryFileId).slice(0, 20000) : ''].filter(Boolean).join('\n\n');
  if (extra) l.content = [l.content, extra].filter(Boolean).join('\n\n');
  return { l, subjectId };
}

function lessonBlock(l: LessonCtx): string {
  return [
    `Môn: ${l.subject} – Lớp ${l.grade}`,
    l.unit && `Chủ đề/chương: ${l.unit}`,
    `Bài: ${l.title}`,
    l.objectives && `Yêu cầu cần đạt:\n${l.objectives}`,
    l.content && `Nội dung trọng tâm / tài liệu nguồn của giáo viên:\n${l.content.slice(0, 20000)}`,
  ]
    .filter(Boolean)
    .join('\n');
}

/** Giáo án gửi kèm khi tạo slide: nội dung giáo viên đã soạn (không có thông tin học sinh). */
function planBlock(p: PlanDto): string {
  const acts = p.data.activities
    .map((a, i) => {
      const label = ACTIVITY_KINDS.find((k) => k.id === a.kind)?.label ?? a.kind;
      return [`${i + 1}. ${label}: ${a.title} (${a.minutes} phút)`, a.goal && `Mục tiêu: ${a.goal}`, a.teacher && `Giáo viên:\n${a.teacher}`, a.students && `Học sinh:\n${a.students}`].filter(Boolean).join('\n');
    })
    .join('\n\n');
  return [`Giáo án của giáo viên (bám sát nội dung này, giữ đúng trình tự hoạt động): ${p.title}, ${p.durationMin} phút`, p.data.objectives && `Yêu cầu cần đạt:\n${p.data.objectives}`, acts]
    .filter(Boolean)
    .join('\n\n')
    .slice(0, 15000);
}

export function buildPrompt(ctx: AppContext, actor: Actor, i: AiIn): { system: string; user: string; subjectId: string; grade: number } {
  const { l, subjectId } = lessonCtx(ctx, actor, i);
  const extra = i.instruction.trim() ? `\n\nYêu cầu thêm của giáo viên: ${i.instruction.trim()}` : '';
  let user: string;
  if (i.task === 'lesson_plan') {
    user = `${lessonBlock(l)}\n\nThời lượng: ${i.durationMin} phút.\n\nNhiệm vụ: Soạn kế hoạch bài dạy theo mẫu 4 hoạt động: Khởi động (warmup), Khám phá (explore), Luyện tập (practice), Vận dụng (apply). Tổng số phút các hoạt động đúng bằng ${i.durationMin}.
Trả về JSON: {"objectives": "yêu cầu cần đạt về kiến thức, kĩ năng (mỗi ý một dòng, bắt đầu bằng -)", "competencies": "năng lực", "qualities": "phẩm chất", "teacherMaterials": "đồ dùng của giáo viên", "studentMaterials": "đồ dùng của học sinh", "activities": [{"kind": "warmup|explore|practice|apply", "title": "tên hoạt động", "minutes": số, "goal": "mục tiêu", "teacher": "các bước hoạt động của giáo viên, mỗi bước một dòng", "students": "hoạt động tương ứng của học sinh, mỗi bước một dòng"}]}${extra}`;
  } else if (i.task === 'questions') {
    const types = i.types.length ? i.types : ['mcq'];
    const typeText = types.map((t) => `${t} (${QTYPES.find((q) => q.id === t)!.label})`).join(', ');
    const levelText = i.level ? LEVELS.find((x) => x.id === i.level)!.label : 'trộn đều Mức 1 (nhận biết), Mức 2 (kết nối), Mức 3 (vận dụng)';
    user = `${lessonBlock(l)}\n\nNhiệm vụ: Tạo ${i.count} câu hỏi kiểm tra bám sát yêu cầu cần đạt. Dạng câu: ${typeText}. Mức độ: ${levelText}.
Quy ước: mcq có đúng 4 lựa chọn, chỉ một đáp án đúng, các phương án nhiễu hợp lý; tf là một nhận định để học sinh chọn Đúng hoặc Sai; fill là câu có chỗ trống "..." và đáp án ngắn; essay là câu tự luận kèm hướng dẫn chấm.
Trả về JSON: {"questions": [{"type": "mcq|tf|fill|essay", "level": 1|2|3, "stem": "nội dung câu hỏi", "options": ["...", "...", "...", "..."] (chỉ với mcq), "answer": "chữ cái đáp án đúng với mcq; A (Đúng) hoặc B (Sai) với tf; đáp án với fill; hướng dẫn chấm với essay", "explanation": "lời giải ngắn"}]}${extra}`;
  } else if (i.task === 'slides') {
    const plan = i.planId ? `\n\n${planBlock(getPlan(ctx, actor, i.planId))}` : '';
    const n = Math.max(5, Math.min(i.count, 30));
    user = `${lessonBlock(l)}${plan}\n\nNhiệm vụ: Soạn khoảng ${n} slide trình chiếu cho tiết dạy, theo trình tự 4 hoạt động: Khởi động, Khám phá, Luyện tập, Vận dụng.
Quy ước:
- Slide là phần học sinh nhìn trên màn hình: chữ ngắn, dễ đọc; mỗi slide tối đa 6 dòng, mỗi dòng không quá 15 từ. Lời giảng, câu dẫn, cách tổ chức và đáp án chi tiết của giáo viên đặt trong "notes".
- layout là một trong: "title" (trang bìa: title là tên bài, body là môn – lớp), "section" (mở đầu một hoạt động: title là tên hoạt động, body là một dòng dẫn ngắn hoặc thời gian), "bullets" (title và body nhiều dòng), "two_col" (title; body là cột trái, right là cột phải), "question" (title là câu hỏi, options là 4 lựa chọn ngắn, answer là chữ cái đáp án đúng), "end" (kết thúc, dặn dò).
- Slide đầu là "title", slide cuối là "end"; mỗi hoạt động mở đầu bằng một slide "section"; phần Luyện tập có 2–4 slide "question".
Trả về JSON: {"slides": [{"layout": "title|section|bullets|two_col|question|end", "title": "...", "body": "các dòng cách nhau bằng \\n", "right": "chỉ với two_col", "options": ["..."] (chỉ với question), "answer": "A" (chỉ với question), "notes": "ghi chú cho giáo viên"}]}${extra}`;
  } else {
    const kinds = (i.wsKinds.length ? i.wsKinds : ['fill', 'mcq']).map((k) => `${k} (${WS_KINDS.find((w) => w.id === k)!.label})`).join(', ');
    user = `${lessonBlock(l)}\n\nNhiệm vụ: Soạn phiếu bài tập in khổ A4 cho học sinh, mức ${WS_LEVELS.find((w) => w.id === i.wsLevel)!.label}, gồm các phần: ${kinds}; mỗi phần khoảng ${Math.min(i.count, 10)} câu.
Quy ước: fill: câu có đáp án đặt trong ngoặc vuông ở chỗ học sinh điền, ví dụ "3 × 4 = [12]"; match: mỗi câu là một cặp {"text": vế trái, "right": vế phải đúng}; mcq: {"text": câu hỏi, "options": [4 lựa chọn], "answer": "A"}; essay: {"text": đề bài, "answer": gợi ý đáp án, "lines": số dòng kẻ}.
Trả về JSON: {"sections": [{"kind": "fill|match|mcq|essay", "title": "lệnh đề cho học sinh", "items": [...]}]}${extra}`;
  }
  return { system: SYSTEM, user, subjectId, grade: l.grade };
}

function normalize(i: AiIn, json: unknown): unknown {
  if (i.task === 'lesson_plan') return normalizePlan(json, i.durationMin);
  if (i.task === 'questions') return { questions: normalizeAiQuestions(json, i.level ?? 1) };
  if (i.task === 'slides') return normalizeDeck(json);
  return normalizeWorksheet(json);
}

function pickModel(prov: ResolvedProvider, wanted: string | null): string {
  if (!wanted) return prov.row.default_model;
  if (!allowedModels(prov.row).includes(wanted)) throw badRequest('Model này chưa được quản trị cho phép');
  return wanted;
}

/** Cách gọi AI cho một lượt: nhà cung cấp API key / Ollama, hoặc Claude/Codex qua CLI thuê bao. */
interface AiRunner {
  providerId: string | null;
  kind: string;
  name: string;
  model: string;
  priceIn: number;
  priceOut: number;
  idleMs: number;
  chat(r: Omit<ChatRequest, 'model'> & { onAlive?: () => void }): Promise<ChatResult>;
}

function resolveRunner(ctx: AppContext, i: AiIn, ip: string): AiRunner {
  if (getAiMode(ctx) === 'subscription') {
    // Thuê bao: không nhận nhà cung cấp/model từ trình duyệt, dùng CLI và model quản trị đã chọn
    requireDesktop(ctx);
    // Thuê bao là của người dùng máy này: máy khác trong mạng LAN không dùng chung được
    if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(ip))
      throw new AppError(409, 'AI_CLI_LOCAL_ONLY', 'AI thuê bao (Claude, Codex) chỉ dùng trên chính máy cài HOLO Teacher. Máy khác trong mạng LAN hãy nhờ quản trị dùng AI online bằng API key.');
    const s = getCliSettings(ctx);
    const model = s.models[s.engine];
    return {
      providerId: null,
      kind: `${s.engine}_cli`,
      name: engineLabel(s.engine),
      model: model || 'mặc định',
      priceIn: 0,
      priceOut: 0,
      idleMs: AI_LIMITS.cliIdleMs,
      chat: (r) => cliChat(s.engine, { ...r, model }),
    };
  }
  const prov = resolveForMode(ctx, i.providerId);
  const model = pickModel(prov, i.model);
  return {
    providerId: prov.row.id,
    kind: prov.row.kind,
    name: prov.row.name,
    model,
    priceIn: prov.row.price_in,
    priceOut: prov.row.price_out,
    idleMs: AI_LIMITS.idleMs,
    chat: (r) => chat(prov.conn, { ...r, model }),
  };
}

/** Xem trước nội dung sẽ gửi AI (minh bạch: giáo viên biết dữ liệu nào rời khỏi máy). */
export function previewPrompt(ctx: AppContext, actor: Actor, body: unknown): { system: string; user: string } {
  const p = buildPrompt(ctx, actor, TeacherAiInput.parse(body));
  return { system: p.system, user: p.user };
}

/** Chạy AI, truyền chữ về trình duyệt bằng SSE; sự kiện cuối "done" kèm kết quả đã chuẩn hóa. */
export async function runTeacherAi(ctx: AppContext, actor: Actor, req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const i = TeacherAiInput.parse(req.body);
  const p = buildPrompt(ctx, actor, i);
  const run = resolveRunner(ctx, i, req.ip);
  const model = run.model;

  const ac = new AbortController();
  reply.hijack();
  const res = reply.raw;
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Accel-Buffering': 'no',
    'X-Content-Type-Options': 'nosniff',
    Connection: 'keep-alive',
  });
  res.on('close', () => {
    if (!res.writableFinished) ac.abort();
  });
  const send = (o: unknown) => {
    if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`);
  };
  send({ type: 'start', provider: run.name, model });
  const ping = setInterval(() => res.writableEnded || res.write(': ping\n\n'), 15_000);
  let ok = true;
  let error: string | null = null;
  let usage = { inputTokens: 0, outputTokens: 0 };
  let timedOut = false;
  let idle: ReturnType<typeof setTimeout> | undefined;
  const kick = () => {
    clearTimeout(idle);
    idle = setTimeout(() => {
      timedOut = true;
      ac.abort();
    }, run.idleMs);
  };
  kick();
  try {
    const r = await run.chat({
      system: p.system,
      user: p.user,
      json: true,
      signal: ac.signal,
      onAlive: kick,
      onDelta: (d) => {
        kick();
        send({ type: 'delta', text: d });
      },
    });
    usage = r.usage;
    if (!usage.inputTokens) usage.inputTokens = Math.ceil((p.system.length + p.user.length) / 4);
    if (!usage.outputTokens) usage.outputTokens = Math.ceil(r.text.length / 4);
    const json = extractJson(r.text);
    if (json === null) throw new AppError(502, 'AI_BAD_JSON', 'AI trả về không đúng định dạng, hãy thử lại');
    send({
      type: 'done',
      result: normalize(i, json),
      usage,
      model,
      provider: run.name,
    });
  } catch (e: any) {
    ok = false;
    const aborted = e?.name === 'AbortError' || e?.name === 'TimeoutError';
    error = timedOut
      ? `AI không phản hồi sau ${Math.round(run.idleMs / 1000)} giây (mạng chậm hoặc máy chủ AI quá tải). Hãy thử lại.`
      : aborted
        ? 'Đã dừng'
        : String(e?.message ?? e);
    send({ type: 'error', code: timedOut ? 'AI_TIMEOUT' : (e?.code ?? 'AI_ERROR'), message: error });
  } finally {
    clearTimeout(idle);
    clearInterval(ping);
    res.end();
    const cost = (usage.inputTokens * run.priceIn + usage.outputTokens * run.priceOut) / 1_000_000;
    ctx.db.run(
      `INSERT INTO ai_usage(id, user_id, provider_id, provider_kind, model, task, input_tokens, output_tokens, cost, ok, error, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      uuidv7(),
      actor.userId,
      run.providerId,
      run.kind,
      model,
      i.task,
      usage.inputTokens,
      usage.outputTokens,
      cost,
      ok,
      error?.slice(0, 500) ?? null,
      ctx.now(),
    );
  }
}

/** Thống kê dùng AI: giáo viên xem của mình, quản trị xem tất cả. */
export function usageReport(ctx: AppContext, actor: Actor, by: 'user' | 'model' | 'task', from: number, to: number): UsageRowDto[] {
  const admin = actor.role === 'owner' || actor.role === 'admin';
  const key = by === 'user' ? 'a.user_id' : by === 'model' ? "a.provider_kind || ' / ' || a.model" : 'a.task';
  const label = by === 'user' ? "COALESCE(u.full_name, '?')" : key;
  return ctx.db
    .all<Row>(
      `SELECT ${key} AS k, ${label} AS label, COUNT(*) AS calls, SUM(a.input_tokens) AS inp, SUM(a.output_tokens) AS outp, SUM(a.cost) AS cost
       FROM ai_usage a LEFT JOIN users u ON u.id = a.user_id WHERE a.created_at >= ? AND a.created_at < ? ${admin ? '' : 'AND a.user_id = ?'} GROUP BY k ORDER BY cost DESC, calls DESC`,
      from,
      to,
      ...(admin ? [] : [actor.userId]),
    )
    .map((r) => ({
      key: String(r.k),
      label: String(r.label),
      calls: r.calls,
      inputTokens: r.inp ?? 0,
      outputTokens: r.outp ?? 0,
      cost: r.cost ?? 0,
    }));
}
