'use strict';
/* Fluent AI gateway (adapted from Talkademic).
   Each AI provider is switched on by its own key in Vercel → Project → Settings → Environment Variables:
     gemini -> GEMINI_API_KEY    (Google, free tier; the default)
     groq   -> GROQ_API_KEY      (Groq, free tier, no card; also the backup when Gemini's free limit is used up)
     claude -> ANTHROPIC_API_KEY (Anthropic Claude, paid API credits)
     openai -> OPENAI_API_KEY    (ChatGPT models, paid API credits)
   FLUENT_AI_ACCESS_CODE (at least 12 characters, NOT an API key) must be entered in the app before AI works,
   so strangers who find the site cannot use your quota. */
const crypto = require('node:crypto');

const PROVIDERS = ['gemini', 'groq', 'claude', 'openai'];
const KEY_ENV = { gemini: 'GEMINI_API_KEY', groq: 'GROQ_API_KEY', claude: 'ANTHROPIC_API_KEY', openai: 'OPENAI_API_KEY' };
const normalise = v => { const x = String(v || '').toLowerCase().trim(); return x === 'anthropic' ? 'claude' : x === 'chatgpt' ? 'openai' : x; };
const disabled = () => String(process.env.AI_DISABLED || '').toLowerCase().split(/[\s,]+/).map(normalise).filter(Boolean);
const hasKey = p => !!process.env[KEY_ENV[p]] && !disabled().includes(p);
const available = () => Object.fromEntries(PROVIDERS.map(p => [p, hasKey(p)]));
function provider(requested) {
  for (const p of [normalise(requested), normalise(process.env.AI_PROVIDER), 'gemini', 'groq', 'openai', 'claude']) if (PROVIDERS.includes(p) && hasKey(p)) return p;
  return 'gemini';
}
const pick = req => provider(req && req.headers && req.headers['x-fluent-ai']);
const uniq = list => list.filter((m, i, a) => m && a.indexOf(m) === i);
const geminiModels = () => uniq([process.env.GEMINI_MODEL, 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']);
const groqModels = () => uniq([process.env.GROQ_MODEL, 'openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b']);
const claudeModels = () => uniq([process.env.CLAUDE_MODEL, 'claude-sonnet-5-5', 'claude-haiku-5-5']);
const openaiModels = () => uniq([process.env.OPENAI_MODEL, 'gpt-5.6-terra', 'gpt-5.4-mini', 'gpt-4.1-mini']);
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
const GROQ_BASE = 'https://api.groq.com/openai/v1/chat/completions';
const GEMINI_LIMIT_MSG = "Free AI limit reached (Gemini free tier). Wait a minute and try again; if it keeps happening, today's limit is used up and it resets at 4 p.m. Malaysia time.";
const GROQ_LIMIT_MSG = 'Free AI limit reached (Groq free tier). Wait a minute and try again; the daily limit resets every 24 hours.';

/* ---------- HTTP helpers and protection ---------- */
function json(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(body));
}
const accessCode = () => process.env.FLUENT_AI_ACCESS_CODE || '';
const configured = () => PROVIDERS.some(hasKey) && accessCode().length >= 12;
function originOk(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try { const o = new URL(origin); return (o.protocol === 'https:' || o.hostname === '127.0.0.1' || o.hostname === 'localhost') && o.host === req.headers.host; } catch { return false; }
}
function validCode(req) {
  const requested = String(req.headers['x-fluent-access'] || '');
  if (!configured() || !requested || requested.length > 300) return false;
  const a = crypto.createHash('sha256').update(requested).digest(), b = crypto.createHash('sha256').update(accessCode()).digest();
  return crypto.timingSafeEqual(a, b);
}
const windows = new Map();
function rateOk(req) {
  const ip = String(req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || 'anonymous').split(',')[0].trim();
  const now = Date.now();
  let v = windows.get(ip);
  if (!v || now - v.at > 60000) v = { at: now, count: 0 };
  v.count++;
  windows.set(ip, v);
  return v.count <= 30;
}
function protect(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed.' }), false;
  if (!originOk(req)) return json(res, 403, { error: 'Cross-origin requests are not allowed.' }), false;
  if (!configured()) return json(res, 503, { error: 'AI is not set up by the app owner yet.' }), false;
  if (!validCode(req)) return json(res, 401, { error: 'The AI access code is not valid. Enter it again in Settings.' }), false;
  if (!rateOk(req)) return json(res, 429, { error: 'Too many requests. Try again in a minute.' }), false;
  return true;
}
function getBody(req, maxChars) {
  maxChars = maxChars || 40000;
  const body = req.body;
  if (typeof body === 'string') {
    if (body.length > maxChars) throw Object.assign(new Error('The text is too long for one request.'), { status: 413 });
    return JSON.parse(body || '{}');
  }
  if (body && typeof body === 'object' && !Buffer.isBuffer(body)) {
    if (JSON.stringify(body).length > maxChars) throw Object.assign(new Error('The text is too long for one request.'), { status: 413 });
    return body;
  }
  throw Object.assign(new Error('Expected a JSON request body.'), { status: 415 });
}
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const oneOf = (v, list, d) => (list.includes(v) ? v : d);
const fail = (res, e) => json(res, e.status || 500, {
  error: e.name === 'AbortError' ? 'The AI took too long to answer. Please try again.' : e instanceof SyntaxError ? 'The AI answer could not be read. Please try again.' : e.status ? e.message : 'AI service temporarily unavailable.'
});

/* ---------- providers ---------- */
function toMessages(instructions, input) {
  return [{ role: 'system', content: String(instructions || '') }, { role: 'user', content: String(input || '') }];
}
async function readError(r) { try { const d = await r.json(); return String((d && d.error && (d.error.message || d.error.type)) || ''); } catch { return ''; } }

async function askOpenAICompatible(name, base, keyEnv, models, limitMsg, instructions, input, maxTokens, opt) {
  let lastStatus = 0, saw429 = false;
  const until = opt.until || Infinity;
  for (const model of models) {
    if (Date.now() > until - 5000) break;
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), Math.max(5000, Math.min(45000, until - Date.now())));
    try {
      const body = { model, messages: toMessages(instructions, input) };
      if (name === 'gemini') { body.max_tokens = Math.max(2048, maxTokens * 3); body.reasoning_effort = 'low'; }
      else { body.max_completion_tokens = Math.min(16000, Math.max(2048, maxTokens * 3)); if (/gpt-oss/.test(model)) body.reasoning_effort = 'low'; }
      if (opt.json) body.response_format = { type: 'json_object' };
      const r = await fetch(base, { method: 'POST', headers: { Authorization: `Bearer ${process.env[keyEnv]}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: controller.signal });
      lastStatus = r.status;
      if (r.status === 429 || (name === 'groq' && r.status === 413)) { saw429 = true; continue; }
      if (r.status === 404 || r.status >= 500 || (name === 'groq' && r.status === 400)) continue;
      if (!r.ok) {
        if (r.status === 401 || r.status === 403) throw Object.assign(new Error(`The ${name === 'gemini' ? 'Gemini' : 'Groq'} API key was rejected. The app owner needs to add a new key in Vercel.`), { status: 502, keyRejected: true });
        throw Object.assign(new Error('AI provider request failed (' + r.status + ').'), { status: 502 });
      }
      const data = await r.json();
      const c = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
      const t = (Array.isArray(c) ? c.map(x => (x && x.text) || '').join('') : String(c || '')).replace(/<think>[\s\S]*?<\/think>/g, '').trim();
      if (!t) throw Object.assign(new Error('The AI returned an empty answer.'), { status: 502 });
      return t;
    } finally { clearTimeout(timer); }
  }
  if (saw429) throw Object.assign(new Error(limitMsg), { status: 429 });
  if (Date.now() > until - 5000) throw Object.assign(new Error('The AI took too long to answer. Please try again.'), { status: 504 });
  throw Object.assign(new Error(`${name === 'gemini' ? 'Gemini' : 'Groq'} is busy right now (${lastStatus}). Please try again in a minute.`), { status: 503 });
}

async function askClaude(instructions, input, maxTokens, opt) {
  const system = String(instructions || '') + (opt.json ? '\nReply with one valid JSON object only, with no text before or after it.' : '');
  let lastStatus = 0;
  for (const model of claudeModels()) {
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 50000);
    try {
      const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify({ model, system, max_tokens: Math.max(1024, Math.round(maxTokens * 1.5)), messages: [{ role: 'user', content: String(input || '') }] }), signal: controller.signal });
      lastStatus = r.status;
      if (!r.ok) {
        const msg = await readError(r);
        if (r.status === 404 || r.status >= 500) continue;
        if (/credit balance/i.test(msg)) throw Object.assign(new Error('Claude API credits are used up. Add credits at platform.claude.com, or switch to Gemini (free) in Settings.'), { status: 402 });
        if (r.status === 429) throw Object.assign(new Error('Claude is rate-limited right now. Wait a minute or switch to Gemini.'), { status: 429 });
        if (r.status === 401 || r.status === 403) throw Object.assign(new Error('The Claude (Anthropic) API key is invalid.'), { status: 502 });
        throw Object.assign(new Error('Claude request failed (' + r.status + ').'), { status: 502 });
      }
      const data = await r.json();
      const t = (data.content || []).filter(b => b && b.type === 'text').map(b => b.text || '').join('').trim();
      if (!t) throw Object.assign(new Error('Claude returned an empty answer.'), { status: 502 });
      return t;
    } finally { clearTimeout(timer); }
  }
  throw Object.assign(new Error(lastStatus === 404 ? 'No Claude model is available on this API account. Set CLAUDE_MODEL to a current model ID.' : 'Claude is busy right now (' + lastStatus + '). Please try again in a minute.'), { status: lastStatus === 404 ? 502 : 503 });
}

async function askOpenAI(instructions, input, maxTokens, opt) {
  let lastStatus = 0;
  for (const model of openaiModels()) {
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 50000);
    try {
      const reasoning = /^(gpt-5|o\d)/.test(model);
      const body = { model, instructions, input: String(input || ''), max_output_tokens: reasoning ? Math.max(2048, maxTokens * 3) : maxTokens, store: false };
      if (reasoning) body.reasoning = { effort: 'low' };
      if (opt.json) body.text = { format: { type: 'json_object' } };
      const r = await fetch('https://api.openai.com/v1/responses', { method: 'POST', headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: controller.signal });
      lastStatus = r.status;
      if (!r.ok) {
        const msg = await readError(r);
        if (r.status === 404 || r.status >= 500 || (r.status === 400 && /model/i.test(msg))) continue;
        if (r.status === 429) throw Object.assign(new Error(/quota|billing|credit/i.test(msg) ? 'ChatGPT API credits are used up. Add credits at platform.openai.com, or switch to Gemini (free) in Settings.' : 'ChatGPT is rate-limited right now. Wait a minute or switch to Gemini.'), { status: 429 });
        if (r.status === 401 || r.status === 403) throw Object.assign(new Error('The ChatGPT (OpenAI) API key is invalid.'), { status: 502 });
        throw Object.assign(new Error('ChatGPT request failed (' + r.status + ').'), { status: 502 });
      }
      const d = await r.json();
      const t = (typeof d.output_text === 'string' ? d.output_text : (d.output || []).flatMap(x => x.content || []).filter(x => x.type === 'output_text').map(x => x.text || '').join('\n')).trim();
      if (!t) throw Object.assign(new Error('ChatGPT returned an empty answer.'), { status: 502 });
      return t;
    } finally { clearTimeout(timer); }
  }
  throw Object.assign(new Error('ChatGPT is busy right now (' + lastStatus + '). Please try again in a minute.'), { status: 503 });
}

/* opt: {provider, json} */
async function askAI(instructions, input, maxTokens, opt) {
  opt = opt || {};
  const p = provider(opt.provider);
  if (p === 'claude') return askClaude(instructions, input, maxTokens, opt);
  if (p === 'openai') return askOpenAI(instructions, input, maxTokens, opt);
  // Finish before Vercel's 60-second limit so the app gets a clear message instead of a cut connection.
  const until = Date.now() + 52000;
  const gemini = () => askOpenAICompatible('gemini', GEMINI_BASE, 'GEMINI_API_KEY', geminiModels(), GEMINI_LIMIT_MSG, instructions, input, maxTokens, { ...opt, until });
  const groq = () => askOpenAICompatible('groq', GROQ_BASE, 'GROQ_API_KEY', groqModels(), GROQ_LIMIT_MSG, instructions, input, maxTokens, { ...opt, until });
  if (p === 'groq') return groq();
  try { return await gemini(); }
  catch (e) {
    // Gemini's free limit used up, Gemini down or its key rejected: use the other free AI if it is set up and there is time.
    if (hasKey('groq') && (e.status === 429 || e.status === 503 || e.keyRejected) && Date.now() < until - 8000) return groq();
    throw e;
  }
}

module.exports = { PROVIDERS, available, provider, pick, json, configured, validCode, protect, getBody, str, oneOf, fail, askAI };
