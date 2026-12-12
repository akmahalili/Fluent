'use strict';
const test = require('node:test');
const assert = require('node:assert');
const C = require('../public/core');
const P = require('../public/prompts');

test('quick rules catch BM spelling, colloquial words and spacing', () => {
  const t = 'Kajian ini nak  melihat aktivitas pelajar dimana mereka belajar , dan dan berbincang.';
  const found = C.rules(t, 'ms', 'academic').map(x => `${x.orig}→${x.sug}`);
  for (const want of ['nak→hendak', '  → ', 'aktivitas→aktiviti', 'dimana→di mana', ' →', 'dan dan→dan']) assert.ok(found.includes(want), want + ' missing: ' + found);
});

test('quick rules: English contractions only outside General mode', () => {
  const t = "This study doesn't delve into it.";
  assert.ok(C.rules(t, 'en', 'academic').some(x => x.sug === 'does not'));
  assert.ok(C.rules(t, 'en', 'academic').some(x => x.sug === 'examine'));
  assert.ok(!C.rules(t, 'en', 'general').some(x => x.sug === 'does not'));
});

test('place() finds the right occurrence using the words before it', () => {
  const t = 'Gambar baik. Gambar yang kabur tidak baik.';
  const [x] = C.place(t, [{ original: 'Gambar', before: 'baik.', suggestion: 'Imej', category: 'clarity' }], 10);
  assert.strictEqual(x.s, 10 + t.indexOf('Gambar yang'));
  assert.strictEqual(x.cat, 'clarity');
});

test('place() drops issues whose text is not in the chunk', () => {
  assert.deepStrictEqual(C.place('abc', [{ original: 'xyz', suggestion: 'q' }], 0), []);
});

test('sentenceAt() keeps "et al." inside one sentence', () => {
  const t = 'Kajian oleh Ali et al. (2020) menunjukkan hasil yang baik. Ayat kedua.';
  const [s, e] = C.sentenceAt(t, 3);
  assert.strictEqual(t.slice(s, e), 'Kajian oleh Ali et al. (2020) menunjukkan hasil yang baik.');
});

test('chunks() keeps offsets that map back to the text', () => {
  const para = Array(120).fill('perkataan').join(' ');
  const t = [para, para, para, para].join('\n\n');
  const cs = C.chunks(t);
  assert.ok(cs.length >= 2);
  for (const c of cs) assert.strictEqual(t.slice(c.s, c.e), c.t);
});

test('splitTranslation() separates the key terms', () => {
  const r = C.splitTranslation('Product images matter.\n===TERMS===\nimej produk => product image\n- e-dagang => e-commerce');
  assert.strictEqual(r.text, 'Product images matter.');
  assert.deepStrictEqual(r.terms, [['imej produk', 'product image'], ['e-dagang', 'e-commerce']]);
});

test('parseJSON() reads fenced JSON', () => {
  assert.deepStrictEqual(C.parseJSON('```json\n{"issues":[]}\n```'), { issues: [] });
});

test('prompts include the human-voice rules and the writing sample only when given', () => {
  const p = P.phrase({ target: 'A.', para: 'A.', lang: 'en', sec: 'findings', mode: 'academic', exl: 'en', style: '' });
  assert.match(p, /Write like an experienced human academic/);
  assert.match(p, /Thesis section: Findings/);
  assert.doesNotMatch(p, /WRITING SAMPLE/);
  assert.match(P.phrase({ target: 'A.', para: 'A.', lang: 'en', style: 'My own words.' }), /WRITING SAMPLE:\n<<<\nMy own words\./);
  assert.match(P.check({ text: 'x', mode: 'academic', exl: 'en' }), /stock phrases typical of AI-generated text/);
  assert.doesNotMatch(P.check({ text: 'x', mode: 'general', exl: 'en' }), /stock phrases typical of AI-generated text/);
});
