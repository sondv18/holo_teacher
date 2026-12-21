// SPDX-License-Identifier: GPL-3.0-or-later
// CLI giả lập Claude/Codex cho test (không gọi AI thật). Đọc cấu hình ở fake-cli.json cạnh file này
// (env của tiến trình con đã bị lọc nên không truyền cấu hình qua env được), ghi lại lần gọi vào fake-cli-calls.jsonl.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const cfg = JSON.parse(fs.readFileSync(path.join(dir, 'fake-cli.json'), 'utf8'));
const argv = process.argv.slice(2);
const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');

function record(stdin) {
  fs.appendFileSync(path.join(dir, 'fake-cli-calls.jsonl'), JSON.stringify({ argv, env: process.env, stdin, cwd: process.cwd(), cwdEntries: fs.readdirSync(process.cwd()) }) + '\n');
}
function readStdin() {
  return new Promise((resolve) => {
    let s = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (c) => (s += c));
    process.stdin.on('end', () => resolve(s));
  });
}

if (argv[0] === '--version') {
  console.log(cfg.kind === 'claude' ? '2.1.999 (Claude Code)' : 'codex-cli 0.199.0');
  process.exit(0);
}

if (cfg.kind === 'claude') {
  if (argv[0] === 'auth' && argv[1] === 'status') {
    const a =
      cfg.auth === 'subscription'
        ? { loggedIn: true, authMethod: 'claude.ai', apiProvider: 'firstParty', email: 'nguoi.dung@example.com' }
        : cfg.auth === 'api'
          ? { loggedIn: true, authMethod: 'api_key', apiProvider: 'firstParty' }
          : cfg.auth === 'bedrock'
            ? { loggedIn: true, authMethod: 'claude.ai', apiProvider: 'bedrock' }
            : { loggedIn: false };
    console.log(JSON.stringify(a));
    process.exit(a.loggedIn ? 0 : 1);
  }
  if (argv[0] === '-p') {
    const stdin = await readStdin();
    record(stdin);
    out({ type: 'system', subtype: 'init', session_id: 's1', tools: [], mcp_servers: [] });
    if (cfg.overage) {
      out({ type: 'rate_limit_event', rate_limit_info: { status: 'allowed_warning', isUsingOverage: true } });
      await new Promise((r) => setTimeout(r, 15_000));
      process.exit(0);
    }
    if (cfg.error) {
      out({ type: 'result', subtype: 'success', is_error: true, result: cfg.error, usage: {} });
      process.exit(1);
    }
    for (const ch of cfg.reply.match(/[\s\S]{1,9}/g) ?? []) out({ type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: ch } } });
    out({ type: 'assistant', message: { content: [{ type: 'text', text: cfg.reply }] } });
    out({ type: 'result', subtype: 'success', is_error: false, result: cfg.reply, usage: { input_tokens: 5, cache_creation_input_tokens: 100, cache_read_input_tokens: 20, output_tokens: 40 } });
    process.exit(0);
  }
}

if (cfg.kind === 'codex') {
  if (argv[0] === 'login' && argv[1] === 'status') {
    if (cfg.auth === 'subscription') console.log('Logged in using ChatGPT');
    else if (cfg.auth === 'api') console.log('Logged in using an API key - sk-proj-***ABCD');
    else {
      console.log('Not logged in');
      process.exit(1);
    }
    process.exit(0);
  }
  if (argv[0] === 'features' && argv[1] === 'list') {
    for (const f of ['apps', 'shell_tool', 'unified_exec', 'plugins', 'web_search_request']) console.log(`${f.padEnd(40)} stable             true`);
    process.exit(0);
  }
  if (argv[0] === 'exec') {
    const stdin = await readStdin();
    record(stdin);
    out({ type: 'thread.started', thread_id: 't1' });
    out({ type: 'turn.started' });
    if (cfg.error) {
      out({ type: 'turn.failed', error: { message: cfg.error } });
      process.exit(1);
    }
    out({ type: 'item.completed', item: { id: 'i0', type: 'agent_message', text: 'Mình sẽ soạn câu hỏi.', phase: 'commentary' } });
    out({ type: 'item.completed', item: { id: 'i1', type: 'agent_message', text: cfg.reply, phase: 'final_answer' } });
    out({ type: 'turn.completed', usage: { input_tokens: 300, cached_input_tokens: 100, output_tokens: 50, reasoning_output_tokens: 10 } });
    process.exit(0);
  }
}

console.error(`error: unexpected argument '${argv[0]}' found`);
process.exit(2);
