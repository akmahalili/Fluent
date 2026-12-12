'use strict';
const { json, protect, getBody, str, oneOf, fail, askAI, pick } = require('../lib/ai');
const P = require('../public/prompts');
const { parseJSON, cleanSuggestions } = require('../public/core');

/* POST {target, para, lang, sec, mode, exl, style} -> {suggestions: [{label, text, note}]} */
module.exports = async function phrase(req, res) {
  if (!protect(req, res)) return;
  try {
    const d = getBody(req, 20000);
    const target = str(d.target, 3000);
    if (!target.trim()) return json(res, 400, { error: 'Select a sentence first.' });
    const prompt = P.phrase({
      target, para: str(d.para, 6000) || target, lang: oneOf(d.lang, ['ms', 'en'], 'en'),
      sec: oneOf(d.sec, Object.keys(P.SECTIONS), 'any'), mode: oneOf(d.mode, ['academic', 'student', 'general'], 'academic'),
      exl: oneOf(d.exl, ['bm', 'en'], 'en'), style: str(d.style, 4000)
    });
    const out = parseJSON(await askAI(P.SYSTEM, prompt, 1500, { provider: pick(req), json: true }));
    return json(res, 200, { suggestions: cleanSuggestions(out.suggestions) });
  } catch (e) { return fail(res, e); }
};
