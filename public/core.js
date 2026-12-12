/* Fluent core: pure text logic shared by the browser app and the Node tests.
   No DOM access here. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FluentCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* category -> [label, group]; groups: ok = correctness, cl = clarity, st = style & tone */
  const CAT = {
    spelling: ['Spelling', 'ok'],
    grammar: ['Grammar', 'ok'],
    punctuation: ['Punctuation', 'ok'],
    clarity: ['Clarity', 'cl'],
    style: ['Style & tone', 'st']
  };
  const GROUP = { ok: 'Correctness', cl: 'Clarity', st: 'Style & tone' };

  const isL = c => /[\p{L}\p{N}]/u.test(c || '');
  const cap = (o, s) => (o && o[0] !== o[0].toLowerCase() ? s.charAt(0).toUpperCase() + s.slice(1) : s);

  let uid = 1;
  const newId = () => 'i' + (uid++);
  function mk(s, e, orig, sug, cat, sev, exp, src) {
    return { id: newId(), s, e, orig, sug, cat: CAT[cat] ? cat : 'grammar', sev: sev === 'suggest' ? 'suggest' : 'must', exp: exp || '', src };
  }

  /* ---------- placing AI issues in the text ---------- */
  function bnd(t, k, n) {
    return !(isL(t[k]) && isL(t[k - 1])) && !(isL(t[k + n - 1]) && isL(t[k + n]));
  }
  function locate(t, o, before, used) {
    let idx = [], i = t.indexOf(o);
    while (i > -1) { idx.push(i); i = t.indexOf(o, i + 1); }
    if (!idx.length) {
      const lt = t.toLowerCase(), lo = o.toLowerCase();
      i = lt.indexOf(lo);
      while (i > -1) { idx.push(i); i = lt.indexOf(lo, i + 1); }
    }
    idx = idx.filter(k => !used.some(u => k < u[1] && k + o.length > u[0]));
    if (!idx.length) return -1;
    const bb = String(before || '').trim();
    if (bb) {
      const m = idx.find(k => t.slice(Math.max(0, k - bb.length - 4), k).trim().endsWith(bb));
      if (m !== undefined) return m;
    }
    const w = idx.find(k => bnd(t, k, o.length));
    return w !== undefined ? w : idx[0];
  }
  /* items: [{original, before, suggestion, category, severity, explanation}] from the AI */
  function place(t, items, base) {
    const out = [];
    base = base || 0;
    for (const it of items || []) {
      if (!it) continue;
      const o = String(it.original ?? ''), sug = String(it.suggestion ?? '');
      if (!o || o === sug) continue;
      const k = locate(t, o, it.before, out.map(x => [x.s - base, x.e - base]));
      if (k < 0) continue;
      const exp = typeof it.explanation === 'object' && it.explanation ? it.explanation : String(it.explanation ?? '');
      out.push(mk(base + k, base + k + o.length, t.slice(k, k + o.length), sug, it.category, it.severity, exp, 'ai'));
    }
    return out;
  }

  /* ---------- quick rules: run instantly, no AI needed ---------- */
  const SP = { dimana: 'di mana', disini: 'di sini', disitu: 'di situ', disana: 'di sana', kemana: 'ke mana', kesini: 'ke sini', kesana: 'ke sana', dibawah: 'di bawah', diatas: 'di atas', didalam: 'di dalam', kedalam: 'ke dalam', diluar: 'di luar', dihadapan: 'di hadapan', kualitas: 'kualiti', kwaliti: 'kualiti', aktivitas: 'aktiviti', aktifiti: 'aktiviti', analisa: 'analisis', resiko: 'risiko', fasilitas: 'fasiliti', kreativitas: 'kreativiti', identitas: 'identiti', komunitas: 'komuniti', universitas: 'universiti', efektivitas: 'keberkesanan', sistim: 'sistem', 'walau pun': 'walaupun', 'mahu pun': 'mahupun', 'meski pun': 'meskipun', 'sungguh pun': 'sungguhpun' };
  const INF = { nak: 'hendak', tak: 'tidak', dah: 'sudah', kat: 'di', je: 'sahaja', takde: 'tiada', xde: 'tiada', pastu: 'selepas itu', camni: 'begini', camtu: 'begitu', utk: 'untuk', dgn: 'dengan', yg: 'yang', sbb: 'kerana', tu: 'itu', ni: 'ini' };
  const CON = { "can't": 'cannot', "won't": 'will not', "don't": 'do not', "doesn't": 'does not', "didn't": 'did not', "isn't": 'is not', "aren't": 'are not', "wasn't": 'was not', "weren't": 'were not', "haven't": 'have not', "hasn't": 'has not', "shouldn't": 'should not', "couldn't": 'could not', "wouldn't": 'would not', "it's": 'it is', "that's": 'that is', "there's": 'there is', "they're": 'they are', "we're": 'we are', "i'm": 'I am', "let's": 'let us' };
  const AIW = { 'delve into': 'examine', 'delves into': 'examines', 'delving into': 'examining', pivotal: 'key', 'ever-evolving': 'changing', 'a testament to': 'evidence of', 'secara holistik': 'secara menyeluruh', menyelami: 'meneliti', tuntasnya: 'kesimpulannya' };
  const wordRe = keys => new RegExp('(?<![\\p{L}])(' + keys.sort((a, b) => b.length - a.length).map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')(?![\\p{L}])', 'giu');
  const reSP = wordRe(Object.keys(SP)), reINF = wordRe(Object.keys(INF)), reAIW = wordRe(Object.keys(AIW));
  const AI_EXP = { bm: 'Frasa ini kerap dikaitkan dengan tulisan AI; perkataan yang lebih mudah kedengaran lebih semula jadi.', en: 'This phrase is often associated with AI-generated text; a plainer word sounds more natural.' };

  function rules(t, lang, mode) {
    const out = [];
    const add = (re, fn) => {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(t))) {
        const r = fn(m);
        if (r && !out.some(x => m.index < x.e && m.index + r.o.length > x.s)) out.push(mk(m.index, m.index + r.o.length, r.o, r.sug, r.cat, r.sev, r.exp, 'rule'));
        if (!m[0].length) re.lastIndex++;
      }
    };
    add(/(?<=\S) {2,}(?=\S)/g, m => ({ o: m[0], sug: ' ', cat: 'punctuation', sev: 'must', exp: { bm: 'Terdapat jarak berganda antara perkataan.', en: 'There is a double space between words.' } }));
    add(/(?<=\S) +(?=[,.;:!?](?:\s|$))/g, m => ({ o: m[0], sug: '', cat: 'punctuation', sev: 'must', exp: { bm: 'Tiada jarak sebelum tanda baca.', en: 'No space goes before a punctuation mark.' } }));
    add(/[,;](?=\p{L})/gu, m => ({ o: m[0], sug: m[0] + ' ', cat: 'punctuation', sev: 'must', exp: { bm: 'Letakkan satu jarak selepas koma atau koma bertitik.', en: 'Put one space after a comma or semicolon.' } }));
    add(/(?<![\p{L}])(\p{L}{2,})\s+\1(?![\p{L}])/giu, m => ({ o: m[0], sug: m[1], cat: 'grammar', sev: 'must', exp: { bm: 'Perkataan yang sama ditulis dua kali.', en: 'The same word is written twice.' } }));
    if (lang === 'en') {
      add(/(?<![\p{L}.'’])i(?=\s|['’])/gu, () => ({ o: 'i', sug: 'I', cat: 'grammar', sev: 'must', exp: { bm: 'Kata ganti "I" sentiasa ditulis dengan huruf besar.', en: 'The pronoun "I" is always a capital letter.' } }));
      if (mode !== 'general') add(/(?<![\p{L}])\p{L}+['’](?:t|s|re|m)(?![\p{L}])/giu, m => {
        const k = m[0].replace('’', "'").toLowerCase();
        return CON[k] ? { o: m[0], sug: cap(m[0], CON[k]), cat: 'style', sev: 'must', exp: { bm: 'Elakkan bentuk ringkas (contraction) dalam penulisan akademik.', en: 'Avoid contractions in academic writing.' } } : null;
      });
    }
    if (lang === 'ms') {
      add(reSP, m => {
        const o = m[0], k = o.toLowerCase(), sug = cap(o, SP[k]);
        const exp = /pun$/.test(k)
          ? { bm: '"Pun" dalam kata hubung ini ditulis serangkai.', en: '"Pun" is joined to this conjunction.' }
          : /^(di|ke)/.test(k) && sug.includes(' ')
            ? { bm: '"Di" dan "ke" sebagai kata sendi nama ditulis terpisah.', en: '"Di" and "ke" as prepositions are written apart from the next word.' }
            : { bm: `"${o}" ialah bentuk Indonesia atau tidak baku; bentuk baku BM ialah "${sug}".`, en: `"${o}" is an Indonesian or non-standard form; standard Malay uses "${sug}".` };
        return { o, sug, cat: 'spelling', sev: 'must', exp };
      });
      if (mode !== 'general') add(reINF, m => {
        const o = m[0], sug = cap(o, INF[o.toLowerCase()]);
        return { o, sug, cat: 'style', sev: 'must', exp: { bm: `"${o}" ialah bahasa basahan atau singkatan; gunakan "${sug}" dalam penulisan formal.`, en: `"${o}" is colloquial or a shorthand; use "${sug}" in formal writing.` } };
      });
    }
    if (mode !== 'general') add(reAIW, m => ({ o: m[0], sug: cap(m[0], AIW[m[0].toLowerCase()]), cat: 'style', sev: 'suggest', exp: AI_EXP }));
    return out;
  }

  function detect(t) {
    const w = String(t || '').toLowerCase().match(/\p{L}+/gu) || [];
    const BM = new Set('yang dan untuk dengan ini itu dalam tidak adalah kepada bagi akan pada ialah oleh dari daripada telah boleh juga kajian serta tersebut merupakan'.split(' '));
    const EN = new Set('the and of to is in that for with are was this be on as by it an not from have which'.split(' '));
    let b = 0, e = 0;
    for (const x of w) { if (BM.has(x)) b++; if (EN.has(x)) e++; }
    return b >= e ? 'ms' : 'en';
  }

  const keyOf = x => x.orig + '→' + x.sug;
  function merge(ai, ru, ignored) {
    const ig = new Set(ignored || []);
    return ai.concat(ru.filter(r => !ai.some(a => r.s < a.e && r.e > a.s))).filter(x => !ig.has(keyOf(x))).sort((a, b) => a.s - b.s);
  }

  /* split text into ~350-word chunks on line boundaries, keeping offsets */
  function chunks(t, size) {
    size = size || 350;
    const parts = [];
    let i = 0;
    while (i < t.length) { let j = t.indexOf('\n', i); j = j < 0 ? t.length : j + 1; parts.push([i, j]); i = j; }
    const out = [];
    let s = null, e = 0, wc = 0;
    for (const [a, b] of parts) {
      if (s === null) s = a;
      e = b;
      wc += (t.slice(a, b).match(/\S+/g) || []).length;
      if (wc >= size) { out.push({ s, e, t: t.slice(s, e) }); s = null; wc = 0; }
    }
    if (s !== null && t.slice(s, e).trim()) out.push({ s, e, t: t.slice(s, e) });
    return out.filter(c => c.t.trim());
  }

  /* ---------- sentences and paragraphs ---------- */
  function isEnd(t, i) {
    if (t[i] !== '.') return true;
    const w = t.slice(Math.max(0, i - 6), i).split(/\s/).pop();
    return !/^(al|e\.g|i\.e|etc|dr|prof|cth|dll|vs|cf|fig|no)$/i.test(w) && !/^\p{L}$/u.test(w);
  }
  function sentenceAt(t, p) {
    if (p > 0 && /[.!?]/.test(t[p - 1]) && (p >= t.length || /\s/.test(t[p]))) p--;
    let s = p;
    while (s > 0) { const c = t[s - 1]; if (c === '\n') break; if (/[.!?]/.test(c) && /\s/.test(t[s] || ' ') && isEnd(t, s - 1)) break; s--; }
    while (s < t.length && /[ \t]/.test(t[s])) s++;
    let e = Math.max(p, s);
    while (e < t.length) { const c = t[e]; if (c === '\n') break; if (/[.!?]/.test(c) && (e + 1 >= t.length || /\s/.test(t[e + 1])) && isEnd(t, e)) { e++; break; } e++; }
    while (e > s && /\s/.test(t[e - 1])) e--;
    return [s, e];
  }
  function paragraphAt(t, p) {
    let s = t.lastIndexOf('\n', Math.max(0, p - 1));
    s = s < 0 ? 0 : s + 1;
    if (p < s) s = p;
    let e = t.indexOf('\n', p);
    e = e < 0 ? t.length : e;
    while (s < e && /\s/.test(t[s])) s++;
    while (e > s && /\s/.test(t[e - 1])) e--;
    return [s, e];
  }
  function stats(t) {
    const words = (t.match(/\S+/g) || []).length;
    const sents = t.match(/[^.!?\n]+[.!?]+/g) || [];
    const sentences = sents.length || (words ? 1 : 0);
    const long = sents.filter(x => (x.match(/\S+/g) || []).length > 30).length;
    const paragraphs = t.split(/\n\s*\n/).filter(x => x.trim()).length;
    return { words, sentences, avg: words && sentences ? Math.round(words / sentences) : 0, long, paragraphs };
  }

  /* ---------- parsing AI answers ---------- */
  function parseJSON(t) {
    if (t && typeof t === 'object') return t;
    t = String(t || '').replace(/```(?:json)?/g, '');
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a < 0 || b < a) throw Object.assign(new Error('The AI answer was not valid JSON.'), { code: 'parse' });
    return JSON.parse(t.slice(a, b + 1));
  }
  function parseTerms(s) {
    return String(s || '').split('\n').map(l => l.split('=>')).filter(p => p.length === 2 && p[0].trim() && p[1].trim())
      .map(p => [p[0].replace(/^[-•*\d.\s]+/, '').trim(), p[1].trim()]).slice(0, 15);
  }
  function splitTranslation(raw) {
    const [text, terms] = String(raw || '').split('===TERMS===');
    return { text: String(text || '').trim(), terms: parseTerms(terms) };
  }
  function cleanSuggestions(list) {
    return [].concat(list || []).filter(x => x && typeof x.text === 'string' && x.text.trim()).slice(0, 6)
      .map(x => ({ label: String(x.label || 'Suggestion'), text: x.text.trim(), note: String(x.note || '') }));
  }

  return { CAT, GROUP, isL, cap, mk, newId, locate, place, rules, detect, keyOf, merge, chunks, isEnd, sentenceAt, paragraphAt, stats, parseJSON, parseTerms, splitTranslation, cleanSuggestions };
});
