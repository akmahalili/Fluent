'use strict';
const { json, protect, getBody, str, oneOf, fail, askAI, pick } = require('../lib/ai');
const P = require('../public/prompts');
const { parseJSON } = require('../public/core');

/* POST {text, lang, mode, exl} -> {language, issues}. The app sends one ~350-word chunk at a time. */
module.exports = async function check(req, res) {
  if (!protect(req, res)) return;
  try {
    const d = getBody(req, 20000);
    const text = str(d.text, 8000);
    if (!text.trim()) return json(res, 400, { error: 'There is no text to check.' });
    const prompt = P.check({ text, lang: oneOf(d.lang, ['auto', 'ms', 'en'], 'auto'), mode: oneOf(d.mode, ['academic', 'student', 'general'], 'academic'), exl: oneOf(d.exl, ['bm', 'en'], 'en') });
    const out = parseJSON(await askAI(P.SYSTEM, prompt, 2500, { provider: pick(req), json: true }));
    const issues = (Array.isArray(out.issues) ? out.issues : []).slice(0, 40).filter(x => x && typeof x.original === 'string')
      .map(x => ({ original: str(x.original, 400), before: str(x.before, 200), suggestion: str(x.suggestion, 600), category: str(x.category, 20), severity: str(x.severity, 10), explanation: str(x.explanation, 400) }));
    return json(res, 200, { language: str(out.language, 10), issues });
  } catch (e) { return fail(res, e); }
};
