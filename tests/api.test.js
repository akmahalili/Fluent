'use strict';
const test = require('node:test');
const assert = require('node:assert');

function call(route, { method = 'POST', headers = {}, body } = {}) {
  delete require.cache[require.resolve('../api/[route].js')];
  const router = require('../api/[route].js');
  return new Promise(resolve => {
    const res = { statusCode: 200, headers: {}, headersSent: false, writableEnded: false, setHeader(k, v) { this.headers[k] = v; }, write() {}, on() {}, end(b) { this.writableEnded = true; resolve({ status: this.statusCode, body: JSON.parse(b || '{}') }); } };
    router({ method, url: '/api/' + route, headers: { host: 'fluent.test', ...headers }, body: body === undefined ? undefined : JSON.stringify(body), socket: {} }, res);
  });
}
const CODE = 'test-access-code-123';

test('status reports "not set up" without keys', async () => {
  delete process.env.GEMINI_API_KEY; delete process.env.FLUENT_AI_ACCESS_CODE;
  const r = await call('status', { method: 'GET' });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.body.configured, false);
  assert.strictEqual(r.body.aiEnabled, false);
});

test('a wrong access code is refused and the right one is accepted', async () => {
  process.env.GEMINI_API_KEY = 'fake'; process.env.FLUENT_AI_ACCESS_CODE = CODE;
  assert.strictEqual((await call('check', { headers: { 'x-fluent-access': 'wrong-code-0000' }, body: { text: 'x' } })).status, 401);
  const ok = await call('status', { method: 'GET', headers: { 'x-fluent-access': CODE } });
  assert.strictEqual(ok.body.aiEnabled, true);
  assert.strictEqual(ok.body.defaultProvider, 'gemini');
});

test('check returns the issues from Gemini, and other origins are refused', async () => {
  process.env.GEMINI_API_KEY = 'fake'; process.env.FLUENT_AI_ACCESS_CODE = CODE;
  const realFetch = global.fetch;
  let sent;
  global.fetch = async (url, opt) => { sent = { url, body: JSON.parse(opt.body) }; return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '{"language":"ms","issues":[{"original":"kualitas","before":"","suggestion":"kualiti","category":"spelling","severity":"must","explanation":"Ejaan baku."}]}' } }] }) }; };
  try {
    const r = await call('check', { headers: { 'x-fluent-access': CODE }, body: { text: 'Menilai kualitas produk.', lang: 'ms', mode: 'academic', exl: 'bm' } });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.issues[0].suggestion, 'kualiti');
    assert.match(sent.url, /generativelanguage/);
    assert.deepStrictEqual(sent.body.response_format, { type: 'json_object' });
    const bad = await call('check', { headers: { 'x-fluent-access': CODE, origin: 'https://evil.example' }, body: { text: 'x' } });
    assert.strictEqual(bad.status, 403);
  } finally { global.fetch = realFetch; }
});

test('translate splits the key terms; a Gemini limit falls back to Groq', async () => {
  process.env.GEMINI_API_KEY = 'fake'; process.env.GROQ_API_KEY = 'fake2'; process.env.FLUENT_AI_ACCESS_CODE = CODE;
  const realFetch = global.fetch;
  const hosts = [];
  global.fetch = async url => {
    hosts.push(new URL(url).host);
    if (/googleapis/.test(url)) return { ok: false, status: 429, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'Images matter.\n===TERMS===\nimej => image' } }] }) };
  };
  try {
    const r = await call('translate', { headers: { 'x-fluent-access': CODE }, body: { text: 'Imej penting.', dir: 'ms-en' } });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.text, 'Images matter.');
    assert.deepStrictEqual(r.body.terms, [['imej', 'image']]);
    assert.ok(hosts.includes('api.groq.com'));
  } finally { global.fetch = realFetch; delete process.env.GROQ_API_KEY; }
});
