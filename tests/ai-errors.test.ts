// SPDX-License-Identifier: GPL-3.0-or-later
// Lỗi khi gọi AI (sai key, hết hạn mức, mất mạng, AI treo) phải báo rõ bằng tiếng Việt, không treo, không lộ API key.
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { CatalogDto } from '@teacher/shared';
import { seedCatalog } from '../apps/server/src/teacher/catalog.ts';
import { aiHttpMessage, aiNetMessage, scrubKey } from '../apps/server/src/ai/clients.ts';
import { AI_LIMITS } from '../apps/server/src/teacher/ai.ts';
import { Client, fakeOpenAI, makeApp, setupOwner, sseEvents, type TestApp } from './helpers.ts';

const KEY = 'sk-test-123456';

describe('câu báo lỗi AI', () => {
  it('sai key / hết hạn mức / không có model / máy chủ AI lỗi', () => {
    expect(aiHttpMessage('ChatGPT', 401, 'Incorrect API key provided')).toContain('API key không đúng');
    expect(aiHttpMessage('Gemini', 400, 'API key not valid. Please pass a valid API key.')).toContain('API key không đúng');
    expect(aiHttpMessage('ChatGPT', 429, 'You exceeded your current quota')).toContain('Hết hạn mức');
    expect(aiHttpMessage('DeepSeek', 402, 'Insufficient Balance')).toContain('Hết hạn mức');
    expect(aiHttpMessage('Gemini', 404, 'models/x is not found')).toContain('Không tìm thấy model');
    expect(aiHttpMessage('Grok', 503, 'overloaded')).toContain('quá tải');
  });
  it('không lộ API key trong câu báo lỗi', () => {
    const m = aiHttpMessage('ChatGPT', 401, `Incorrect API key provided: ${KEY}abcdef`, `${KEY}abcdef`);
    expect(m).not.toContain(KEY);
    expect(scrubKey('key=AIzaSyA1234567890abcdef rồi sk-proj-abcdefgh')).toBe('key=*** rồi ***');
  });
  it('mất mạng / sai địa chỉ / Ollama chưa bật', () => {
    expect(aiNetMessage('ChatGPT', { cause: { code: 'ENOTFOUND' } })).toContain('không có mạng Internet');
    expect(aiNetMessage('Ollama', { cause: { code: 'ECONNREFUSED' } })).toContain('Ollama đã bật');
    expect(aiNetMessage('X', new TypeError('fetch failed'))).toContain('lỗi mạng');
  });
});

describe('POST /ai/run khi AI lỗi', () => {
  let t: TestApp;
  let owner: Client;
  let lessonId: string;
  beforeEach(async () => {
    t = await makeApp();
    seedCatalog(t.ctx);
    owner = await setupOwner(t.app);
    const cat: CatalogDto = await owner.ok('GET', '/catalog');
    lessonId = cat.lessons[0]!.id;
  });
  afterEach(async () => {
    await t.app.close();
  });

  const useProvider = async (baseUrl: string, apiKey = KEY) => {
    await owner.ok('POST', '/ai/providers', { kind: 'openai', name: 'Giả lập', apiKey, baseUrl, defaultModel: 'fake-large', isDefault: true });
    await owner.ok('PUT', '/ai/mode', { mode: 'online' });
  };
  const run = async () => sseEvents((await owner.req('POST', '/ai/run', { task: 'lesson_plan', lessonId })).body).at(-1);
  const lastUsageError = () => t.ctx.db.get<{ error: string }>('SELECT error FROM ai_usage ORDER BY created_at DESC LIMIT 1')!.error;

  it('sai key: báo kiểm tra key, không lộ key trong kết quả và nhật ký dùng AI', async () => {
    const fake = await fakeOpenAI(() => '{}');
    try {
      await useProvider(fake.url, 'sk-sai-key-999999');
      const ev = await run();
      expect(ev).toMatchObject({ type: 'error', code: 'AI_ERROR' });
      expect(ev.message).toContain('API key không đúng');
      expect(ev.message).not.toContain('sk-sai-key-999999');
      expect(lastUsageError()).not.toContain('sk-sai-key-999999');
    } finally {
      await fake.close();
    }
  });

  it('hết hạn mức (429)', async () => {
    const srv = http.createServer((_req, res) => {
      res.writeHead(429, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'You exceeded your current quota' } }));
    });
    await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
    try {
      await useProvider(`http://127.0.0.1:${(srv.address() as AddressInfo).port}/v1`);
      const ev = await run();
      expect(ev.type).toBe('error');
      expect(ev.message).toContain('Hết hạn mức');
    } finally {
      await new Promise((r) => srv.close(r));
    }
  });

  it('không kết nối được máy chủ AI', async () => {
    const srv = http.createServer();
    await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
    const port = (srv.address() as AddressInfo).port;
    await new Promise((r) => srv.close(r)); // cổng đã đóng => ECONNREFUSED
    await useProvider(`http://127.0.0.1:${port}/v1`);
    const ev = await run();
    expect(ev).toMatchObject({ type: 'error', code: 'AI_UNREACHABLE' });
    expect(ev.message).toContain('Không kết nối được Giả lập');
  });

  it('AI không trả chữ nào: dừng sau thời gian chờ và báo rõ, không treo', async () => {
    const socks = new Set<import('node:net').Socket>();
    const srv = http.createServer(() => {
      /* nhận yêu cầu rồi im lặng */
    });
    srv.on('connection', (s) => socks.add(s));
    await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
    const old = AI_LIMITS.idleMs;
    AI_LIMITS.idleMs = 300;
    try {
      await useProvider(`http://127.0.0.1:${(srv.address() as AddressInfo).port}/v1`);
      const t0 = Date.now();
      const ev = await run();
      expect(Date.now() - t0).toBeLessThan(5000);
      expect(ev).toMatchObject({ type: 'error', code: 'AI_TIMEOUT' });
      expect(ev.message).toContain('AI không phản hồi');
    } finally {
      AI_LIMITS.idleMs = old;
      for (const s of socks) s.destroy();
      await new Promise((r) => srv.close(r));
    }
  });
});
