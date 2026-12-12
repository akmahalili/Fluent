'use strict';
const { json, protect, getBody, str, oneOf, fail, askAI, pick } = require('../lib/ai');
const P = require('../public/prompts');
const { parseJSON } = require('../public/core');

const list = (v, n) => (Array.isArray(v) ? v : []).slice(0, n);

/* POST {text, issues, exl} -> {strengths, patterns, next_steps} */
module.exports = async function feedback(req, res) {
  if (!protect(req, res)) return;
  try {
    const d = getBody(req, 40000);
    const text = str(d.text, 12000);
    if (!text.trim()) return json(res, 400, { error: 'Paste the student\'s work first.' });
    const issues = list(d.issues, 40).map(x => ({ cat: str(x && x.cat, 20), orig: str(x && x.orig, 200), sug: str(x && x.sug, 200) }));
    const out = parseJSON(await askAI(P.SYSTEM, P.feedback({ text, issues, exl: oneOf(d.exl, ['bm', 'en'], 'en') }), 1200, { provider: pick(req), json: true }));
    return json(res, 200, {
      strengths: list(out.strengths, 3).map(x => str(String(x), 400)),
      patterns: list(out.patterns, 3).map(p => (typeof p === 'string' ? { pattern: str(p, 300) } : { pattern: str(p && p.pattern, 300), example: str(p && p.example, 300), fix: str(p && p.fix, 300) })),
      next_steps: list(out.next_steps, 3).map(x => str(String(x), 400))
    });
  } catch (e) { return fail(res, e); }
};
