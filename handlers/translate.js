'use strict';
const { json, protect, getBody, str, oneOf, fail, askAI, pick } = require('../lib/ai');
const P = require('../public/prompts');
const { splitTranslation } = require('../public/core');

/* POST {text, dir, mode} -> {text, terms: [[source, target]]}. The app sends one chunk at a time. */
module.exports = async function translate(req, res) {
  if (!protect(req, res)) return;
  try {
    const d = getBody(req, 20000);
    const text = str(d.text, 8000);
    if (!text.trim()) return json(res, 400, { error: 'There is no text to translate.' });
    const prompt = P.translate({ text, dir: oneOf(d.dir, ['ms-en', 'en-ms'], 'ms-en'), mode: oneOf(d.mode, ['academic', 'student', 'general'], 'academic') });
    return json(res, 200, splitTranslation(await askAI(P.SYSTEM, prompt, 3000, { provider: pick(req) })));
  } catch (e) { return fail(res, e); }
};
