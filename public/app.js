/* Fluent dashboard app. Runs on its own (Vercel: AI through /api with an access code)
   or inside a Claude artifact (AI through Claude, no setup). */
(() => {
'use strict';
const C = window.FluentCore, PR = window.FluentPrompts;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const txt = $('#txt'), hl = $('#hl'), ed = $('#ed'), list = $('#list'), pop = $('#pop'), go = $('#go'), out = $('#out');
const narrow = matchMedia('(max-width: 1180px)'), mobile = matchMedia('(max-width: 900px)'), rmo = matchMedia('(prefers-reduced-motion: reduce)');
const KEY = 'fluent.v1', OLD_KEY = 'lancar.v1', CODE_KEY = 'fluent.code';
const inClaude = () => !!(window.claude && typeof window.claude.use === 'function');

const ICON = {
  check: '<path d="M4 6h10M4 11h7M4 16h5"/><path d="M13 16l3 3 6-7"/>',
  rephrase: '<path d="M4 20l4-1 10-10-3-3L5 16z"/><path d="M13 8l3 3"/><path d="M19 2v4M17 4h4"/>',
  translate: '<path d="M4 5h8M8 3v2M6 5c0 4 2.5 7 6 8"/><path d="M11 5c-1 3.5-3.5 6.5-7 8"/><path d="M13 21l4-9 4 9M14.5 18h5"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>'
};
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
const VIEW = {
  check: { hash: 'check', title: 'Check grammar', sub: 'Spelling, grammar, punctuation and style for Bahasa Melayu and English, with a fix for every issue.', go: 'Check' },
  rephrase: { hash: 'phrasing', title: 'Academic phrasing', sub: 'Click a sentence to get four academic versions, written in a natural human voice, and starter phrases for each thesis section.', go: 'Suggest' },
  translate: { hash: 'translate', title: 'Translate', sub: 'Bahasa Melayu ↔ English in an academic or everyday register. Citations stay as they are, and key terms are listed.', go: 'Translate' },
  settings: { hash: 'app-settings', title: 'Settings', sub: 'Connect the AI, choose the theme and manage what is saved in this browser.' }
};
const PROV = { gemini: ['Gemini', 'free'], groq: ['Groq', 'free'], claude: ['Claude', 'paid API'], openai: ['ChatGPT', 'paid API'] };

/* ---------- state ---------- */
const noTr = () => ({ text: '', terms: [], dir: '', src: '' });
const noRp = () => ({ s: 0, e: 0, text: '', sugs: [], used: -1 });
const S = { text: '', lang: 'auto', mode: 'academic', exl: 'en', issues: [], ign: [], checked: false, sample: false, fb: null, fbLang: 'en', docs: [], cur: -1, tool: 'check', dir: 'ms-en', tr: noTr(), sec: 'any', pbl: '', rp: noRp(), style: { on: false, sample: '' }, theme: 'system', ai: '' };
let view = 'check', active = null, filter = 'all', undo = [], busy = null, batch = false, saveT = 0, pre = '', caret = 0;

const SAMPLE = 'Imej produk memainkan peranan yang penting dalam platform e-dagang di Malaysia. Kajian ini nak meneliti bagaimana pengguna menilai kualitas produk berdasarkan gambar yang dipaparkan. Banyak pengguna-pengguna lebih mempercayai gambar sebenar berbanding gambar yang telah disunting. Di mana gambar yang jelas dapat mengurangkan keraguan pembeli.\n\nDapatan awal menunjukkan bahawa pencahayaan dan latar belakang adalah faktor yang penting dalam keputusan pembelian (Rahman, 2023). Oleh itu, penjual perlu mengambil berat tentang kualiti imej di platform mereka.';
const SAMPLE_I = [
  ['peranan yang penting', 'memainkan', 'peranan penting', 'clarity', 'suggest', 'Kata "yang" tidak perlu di sini; frasa menjadi lebih ringkas dan padat.', '"Yang" is unnecessary here; the phrase reads tighter without it.'],
  ['nak', 'Kajian ini', 'hendak', 'style', 'must', '"Nak" ialah bahasa basahan. Gunakan "hendak" atau "ingin" dalam penulisan akademik.', '"Nak" is colloquial; use "hendak" or "ingin" in academic writing.'],
  ['kualitas', 'pengguna menilai', 'kualiti', 'spelling', 'must', '"Kualitas" ialah ejaan Indonesia. Ejaan baku BM ialah "kualiti".', '"Kualitas" is the Indonesian spelling; standard Malay is "kualiti".'],
  ['pengguna-pengguna', 'Banyak', 'pengguna', 'grammar', 'must', '"Banyak" sudah menunjukkan jamak, jadi kata ganda tidak diperlukan.', '"Banyak" already marks the plural, so the reduplicated noun is redundant.'],
  ['Di mana gambar', 'disunting.', 'Hal ini kerana gambar', 'grammar', 'must', '"Di mana" bukan kata hubung dalam BM dan menjadikan ayat ini tergantung.', '"Di mana" is not a Malay connector; it leaves this sentence hanging.'],
  ['adalah faktor yang penting', 'latar belakang', 'merupakan faktor penting', 'grammar', 'must', '"Adalah" tidak digunakan di hadapan frasa nama; gunakan "merupakan" atau "ialah".', '"Adalah" does not go before a noun phrase; use "merupakan" or "ialah".']
];
const PB = {
  intro: { en: ['Over the past decade, …', 'Recent studies have increasingly focused on …', 'Despite growing interest in …, little is known about …', 'This study examines …', 'The aim of this study is to …', 'This thesis is organised as follows: …'], ms: ['Sejak sedekad yang lalu, …', 'Kajian lepas semakin memberikan tumpuan kepada …', 'Walaupun minat terhadap … semakin meningkat, kajian tentang … masih terhad.', 'Kajian ini meneliti …', 'Objektif kajian ini adalah untuk …', 'Tesis ini disusun seperti yang berikut: …'] },
  lit: { en: ['Previous research has shown that …', 'According to … (Author, Year), …', 'Several scholars have argued that …', 'In contrast, … found that …', 'A recurring theme in the literature is …', 'However, these studies have largely overlooked …'], ms: ['Kajian terdahulu menunjukkan bahawa …', 'Menurut … (Penulis, Tahun), …', 'Beberapa sarjana berpendapat bahawa …', 'Sebaliknya, … mendapati bahawa …', 'Tema yang kerap dibincangkan dalam literatur ialah …', 'Namun begitu, kajian-kajian ini kurang memberikan perhatian kepada …'] },
  method: { en: ['This study adopted a … approach.', 'Data were collected through …', 'Participants were selected using …', 'The data were analysed using …', 'To ensure the validity of the findings, …', 'This approach was chosen because …'], ms: ['Kajian ini menggunakan pendekatan …', 'Data dikumpulkan melalui …', 'Responden dipilih menggunakan kaedah …', 'Data dianalisis menggunakan …', 'Bagi memastikan kesahan dapatan, …', 'Pendekatan ini dipilih kerana …'] },
  findings: { en: ['The results indicate that …', 'As shown in Table …, …', 'A significant difference was found between … and …', 'The majority of respondents …', 'Interestingly, …', 'No significant relationship was found between … and …'], ms: ['Dapatan kajian menunjukkan bahawa …', 'Seperti yang ditunjukkan dalam Jadual …, …', 'Terdapat perbezaan yang signifikan antara … dengan …', 'Majoriti responden …', 'Menariknya, …', 'Tiada hubungan yang signifikan antara … dengan …'] },
  discussion: { en: ['These findings are consistent with …', 'This result may be explained by …', 'Contrary to expectations, …', 'One possible interpretation is that …', 'These findings suggest that …', 'This study extends previous work by …'], ms: ['Dapatan ini selari dengan …', 'Keputusan ini mungkin disebabkan oleh …', 'Berbeza daripada jangkaan, …', 'Satu tafsiran yang mungkin ialah …', 'Dapatan ini menunjukkan bahawa …', 'Kajian ini melanjutkan kajian lepas dengan …'] },
  conclusion: { en: ['In conclusion, this study has shown that …', 'These findings have important implications for …', 'This study has several limitations. …', 'Future research should explore …', 'Overall, …', 'This thesis contributes to … by …'], ms: ['Kesimpulannya, kajian ini telah menunjukkan bahawa …', 'Dapatan ini memberikan implikasi penting kepada …', 'Kajian ini mempunyai beberapa batasan. …', 'Kajian akan datang wajar meneliti …', 'Secara keseluruhannya, …', 'Tesis ini menyumbang kepada … dengan …'] }
};

/* ---------- AI: Claude (inside a Claude artifact) or the Vercel gateway ---------- */
const AI = { kind: '', status: 'checking', providers: {}, def: '', sample: null, code: '' };
try { AI.code = localStorage.getItem(CODE_KEY) || ''; } catch (e) { /* storage blocked */ }
async function aiInit() {
  AI.status = 'checking'; renderAI();
  if (inClaude()) {
    const s = await window.claude.use('sample').catch(() => null);
    if (s) { AI.kind = 'claude'; AI.sample = s; AI.status = 'ready'; renderAI(); return; }
  }
  try {
    const r = await fetch('/api/status', { headers: { 'X-Fluent-Access': AI.code }, cache: 'no-store' });
    if (!r.ok) throw new Error('status ' + r.status);
    const d = await r.json();
    AI.kind = 'server'; AI.providers = d.providers || {}; AI.def = d.defaultProvider || '';
    AI.status = d.aiEnabled ? 'ready' : d.configured ? (AI.code ? 'badcode' : 'needcode') : 'notset';
    if (S.ai && !AI.providers[S.ai]) S.ai = '';
  } catch (e) { AI.kind = ''; AI.status = 'offline'; }
  renderAI();
}
const aiReady = () => AI.status === 'ready';
const curProv = () => S.ai || AI.def;
function badgeInfo() {
  if (AI.status === 'checking') return ['Connecting…', ''];
  if (AI.status === 'ready') return [AI.kind === 'claude' ? 'Claude connected' : 'AI connected · ' + (PROV[curProv()] || ['AI'])[0], 'ok'];
  return { needcode: ['Enter access code', 'warn'], badcode: ['Access code not valid', 'warn'], notset: ['AI not set up', 'warn'], offline: ['Quick check only', ''] }[AI.status] || ['Quick check only', ''];
}
function renderAI() {
  const [t, cls] = badgeInfo();
  for (const b of [$('#aiBadge'), $('#aiBadgeM'), $('#aiBadgeS')]) { b.textContent = t; b.className = 'badge' + (cls ? ' ' + cls : ''); }
  $('#aiNote').textContent = aiReady() ? '' : AI.status === 'checking' ? 'Connecting to the AI…' : 'The AI is not connected, so only the quick grammar check and the phrase bank work. Open Settings to connect.';
  const claude = AI.kind === 'claude';
  $('#codeForm').hidden = claude;
  $('#aiExplain').textContent = claude ? 'Fluent is running inside Claude, so Claude does the checking, suggestions and translation. Nothing to set up.' : AI.status === 'notset' ? 'The AI has not been set up on this site yet. The app owner needs to add an AI key and an access code in Vercel (see the README on GitHub). The quick grammar check and the phrase bank work without it.' : 'Enter the access code to use the AI for the full grammar check, sentence suggestions and translation. The quick grammar check and the phrase bank work without it.';
  const ps = Object.keys(PROV).filter(p => AI.providers[p]);
  $('#provBox').hidden = !(AI.kind === 'server' && aiReady() && ps.length > 1);
  $('#prov').innerHTML = ps.map(p => `<label><input type="radio" name="prov" value="${p}" ${p === curProv() ? 'checked' : ''}> ${PROV[p][0]} <small>${PROV[p][1]}</small></label>`).join('');
  $('#themeBox').hidden = inClaude();
}
async function aiRun(task, payload, signal) {
  if (!aiReady()) throw { code: 'not_connected' };
  if (AI.kind === 'claude') {
    const prompt = PR[task](payload), opts = { modelTier: 'default', signal };
    if (task === 'translate') return C.splitTranslation((await AI.sample(prompt, opts)).text);
    if (typeof AI.sample.json === 'function') {
      try { const v = await AI.sample.json(prompt, opts); return normAI(v); }
      catch (e) { if (e && (e.code === 'not_granted' || e.code === 'rate_limited' || e.name === 'AbortError')) throw e; }
    }
    return normAI((await AI.sample(prompt, opts)).text);
  }
  const r = await fetch('/api/' + (task === 'phrase' ? 'phrase' : task), { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Fluent-Access': AI.code, 'X-Fluent-AI': curProv(), 'X-Fluent-Wait': '1' }, body: JSON.stringify(payload), signal });
  let d = {};
  try { d = JSON.parse((await r.text()) || '{}'); } catch (e) { d = {}; }
  const st = d._status || r.status;
  if (st >= 400) throw { code: st === 429 ? 'rate_limited' : st === 401 ? 'bad_code' : 'server', message: d.error || 'The AI service returned an error (' + st + ').' };
  return d;
}
function normAI(v) {
  if (typeof v === 'string') return C.parseJSON(v);
  if (v && typeof v === 'object' && !v.issues && !v.suggestions && !v.strengths) {
    if (typeof v.text === 'string') return C.parseJSON(v.text);
    if (v.value !== undefined) return normAI(v.value);
  }
  return v;
}
function aiError(e, stopped) {
  if (stopped || (e && e.name === 'AbortError')) return 'Stopped. What was finished is kept.';
  if (e && e.code === 'not_connected') return 'The AI is not connected. Open Settings to connect it; the quick check still ran.';
  if (e && e.code === 'not_granted') return 'Permission for Claude was not given, so only the quick check ran.';
  if (e && e.code === 'bad_code') { AI.status = 'badcode'; renderAI(); return 'The AI access code is not valid. Enter it again in Settings.'; }
  if (e && e.message) return e.message;
  return 'Something went wrong. Please try again.';
}

/* ---------- theme ---------- */
const sysDark = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  if (inClaude()) return;
  document.documentElement.dataset.theme = S.theme === 'system' ? (sysDark.matches ? 'dark' : 'light') : S.theme;
}
sysDark.addEventListener('change', applyTheme);

/* ---------- views ---------- */
function hashView() {
  const h = location.hash.slice(1);
  return Object.keys(VIEW).find(k => VIEW[k].hash === h) || S.tool || 'check';
}
function setView(v) {
  if (busy || batch) { location.hash = VIEW[view].hash; return; }
  view = v;
  if (v !== 'settings') S.tool = v;
  if (v === 'translate' && !S.tr.text) S.dir = C.detect(S.text) === 'en' ? 'en-ms' : 'ms-en';
  else if (v === 'translate' && S.tr.dir) S.dir = S.tr.dir;
  closeMenu(); hidePop(); active = null;
  renderView(); save();
}
function renderView() {
  const v = VIEW[view], tool = view !== 'settings';
  $('#title').textContent = v.title; $('#sub').textContent = v.sub;
  document.title = view === 'settings' ? 'Settings · Fluent' : v.title + ' · Fluent';
  for (const a of $$('[data-view]')) { if (a.dataset.view === view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
  $('#toolView').hidden = !tool; $('#setView').hidden = tool;
  if (!tool) { renderAI(); return; }
  for (const el of $$('[data-show]')) el.hidden = !el.dataset.show.split(' ').includes(view);
  $('#pCheck').hidden = view !== 'check'; $('#pPhrase').hidden = view !== 'rephrase'; $('#pTrans').hidden = view !== 'translate';
  $('#work').classList.toggle('split', view === 'translate');
  hl.hidden = view === 'translate';
  setGo(); syncSeg(); render();
}
function setGo() {
  go.classList.toggle('busy', !!busy);
  $('#goIc').innerHTML = ic(busy ? 'stop' : view === 'settings' ? 'check' : view);
  $('#goTx').textContent = busy ? 'Stop' : (VIEW[view].go || 'Check');
}
function syncSeg() {
  for (const seg of $$('.seg[data-k]')) for (const b of seg.querySelectorAll('button')) b.setAttribute('aria-pressed', String(S[seg.dataset.k] === b.dataset.v));
  $('#sec').value = S.sec;
}
function openMenu() { $('#side').classList.add('open'); $('#scrim').hidden = false; $('#menu').setAttribute('aria-expanded', 'true'); }
function closeMenu() { $('#side').classList.remove('open'); $('#scrim').hidden = true; $('#menu').setAttribute('aria-expanded', 'false'); }

/* ---------- rendering ---------- */
const vis = () => (filter === 'all' ? S.issues : S.issues.filter(x => C.CAT[x.cat][1] === filter));
const vv = s => (s === '' ? '<span class="ph">delete</span>' : !s.trim() ? `<span class="ph">${s.length} space${s.length > 1 ? 's' : ''}</span>` : esc(s));
const expOf = x => (x.exp && typeof x.exp === 'object' ? x.exp[S.exl] || x.exp.bm || '' : String(x.exp || ''));
function card(x, inPop) {
  const [lab, g] = C.CAT[x.cat], e = expOf(x);
  return `<article class="icard ${g}${x.id === active ? ' on' : ''}" data-i="${x.id}"><div class="cat">${esc(lab)} · ${x.sev === 'must' ? 'Must fix' : 'Suggestion'}</div><p class="chg"><del>${vv(x.orig)}</del> <span aria-hidden="true">→</span> <ins>${vv(x.sug)}</ins></p>${e ? `<p class="exp">${esc(e)}</p>` : ''}<div class="row"><button class="btn acc" data-a="acc">Accept</button><button class="btn" data-a="dis">Dismiss</button>${inPop ? '<button class="btn" data-a="close">Close</button>' : ''}</div></article>`;
}
function autosize() {
  const y = scrollY;
  txt.style.height = 'auto'; txt.style.height = txt.scrollHeight + 'px';
  if (view === 'translate') { out.style.height = 'auto'; out.style.height = out.scrollHeight + 'px'; }
  scrollTo(scrollX, y);
}
function renderHL() {
  const t = S.text;
  const tail = !t || t.endsWith('\n') ? ' ' : '';
  if (view === 'rephrase') {
    const r = rpOk() ? S.rp : null;
    hl.innerHTML = r ? esc(t.slice(0, r.s)) + `<mark class="sel on">${esc(t.slice(r.s, r.e))}</mark>` + esc(t.slice(r.e)) + tail : esc(t) + tail;
    return;
  }
  let h = '', p = 0;
  if (view === 'check') for (const x of vis()) { if (x.s < p) continue; h += esc(t.slice(p, x.s)) + `<mark class="${C.CAT[x.cat][1]}${x.id === active ? ' on' : ''}" data-i="${x.id}">${esc(t.slice(x.s, x.e))}</mark>`; p = x.e; }
  hl.innerHTML = h + esc(t.slice(p)) + tail;
}
function renderKPIs() {
  const st = C.stats(S.text);
  const k = [['Words', st.words, st.words ? `about ${Math.max(1, Math.round(st.words / 200))} min to read` : 'no text yet'], ['Sentences', st.sentences, `${st.paragraphs} paragraph${st.paragraphs === 1 ? '' : 's'}`], ['Avg sentence', st.avg, 'words per sentence; aim for 15–25']];
  if (view === 'check') { const n = S.issues.length; k.push(['Issues', S.checked ? n : '—', S.checked ? (n ? 'click a card or an underline' : 'looks clean') : 'press Check', S.checked && n > 0]); }
  else if (view === 'rephrase') k.push(['Long sentences', st.long, 'over 30 words; good ones to rephrase', st.long > 0]);
  else k.push(['Key terms', S.tr.terms.length, S.tr.text ? 'listed under the translation' : 'appear after translating']);
  $('#kpis').innerHTML = k.map(([l, v, s, hot]) => `<div class="kpi${hot ? ' hot' : ''}"><span>${l}</span><b>${v}</b><small>${s}</small></div>`).join('');
}
function renderIssues() {
  const all = S.issues, c = { ok: 0, cl: 0, st: 0 };
  for (const x of all) c[C.CAT[x.cat][1]]++;
  $('#n').textContent = S.checked ? all.length : '—';
  $('#nl').textContent = !S.checked ? 'not checked yet' : all.length === 1 ? 'issue found' : all.length ? 'issues found' : 'issues: looks clean';
  const mx = Math.max(1, c.ok, c.cl, c.st);
  $('#bars').innerHTML = ['ok', 'cl', 'st'].map(g => `<div class="br ${g}"><span>${C.GROUP[g]}</span><i><b style="width:${c[g] / mx * 100}%"></b></i><em>${c[g]}</em></div>`).join('');
  $('#chips').innerHTML = [['all', 'All', all.length], ['ok', 'Correctness', c.ok], ['cl', 'Clarity', c.cl], ['st', 'Style', c.st]].map(([k, l, n]) => `<button class="chip" data-f="${k}" aria-pressed="${filter === k}">${l} ${n}</button>`).join('');
  const ab = $('#all'); ab.hidden = c.ok < 2; ab.textContent = `Accept all ${c.ok} correctness fixes`;
  const vs = vis();
  list.innerHTML = vs.length ? vs.map(x => card(x)).join('') : S.checked
    ? `<div class="empty"><b>${all.length ? 'No issues in this category' : 'No issues found'}</b>${all.length ? 'Choose "All" to see the other issues.' : 'Your text looks clean. Check again after you write more.'}</div>`
    : '<div class="empty"><b>Ready to check</b>Paste text or upload a file, choose the mode, then press Check.</div>';
  $('#fb').hidden = S.mode !== 'student';
  renderFb();
}
function renderFb() {
  const o = $('#fbOut'), f = S.fb;
  o.textContent = ''; $('#copyFb').hidden = !f;
  const gb = $('#genFb'); if (!gb.disabled) gb.textContent = f ? 'Rewrite feedback' : 'Write feedback';
  if (!f) return;
  const en = S.fbLang !== 'bm', T = en ? ['Strengths', 'Recurring errors', 'Next steps'] : ['Kekuatan', 'Kesalahan yang berulang', 'Langkah seterusnya'];
  const sec = (h, items, fn) => {
    if (!items || !items.length) return;
    const h3 = document.createElement('h3'); h3.textContent = h;
    const ul = document.createElement('ul');
    for (const it of items) { const li = document.createElement('li'); li.textContent = fn(it); ul.append(li); }
    o.append(h3, ul);
  };
  sec(T[0], f.strengths, String);
  sec(T[1], f.patterns, p => (typeof p === 'string' ? p : `${p.pattern || ''}${p.example ? ` (${en ? 'e.g.' : 'cth:'} "${p.example}")` : ''}${p.fix ? ` → ${p.fix}` : ''}`));
  sec(T[2], f.next_steps, String);
}
const fbText = () => [...$('#fbOut').children].map(el => (el.tagName === 'H3' ? el.textContent : [...el.children].map(li => '• ' + li.textContent).join('\n'))).join('\n\n');
function renderDocs() {
  const box = $('#docs');
  const cnt = (d, i) => { const c = i === S.cur ? S.checked : d.checked, n = i === S.cur ? S.issues.length : (d.issues || []).length; return c ? `${n} issue${n === 1 ? '' : 's'}` : 'not checked'; };
  box.innerHTML = S.docs.map((d, i) => `<button class="doc" data-d="${i}" ${i === S.cur ? 'aria-current="true"' : ''}><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg><span>${esc(d.name)}</span><small>${cnt(d, i)}</small></button>`).join('');
  $('#noDocs').hidden = S.docs.length > 0;
  $('#chkAll').hidden = !(S.docs.length > 1 && view === 'check');
  $('#rmDoc').hidden = S.cur < 0;
  $('#docName').textContent = S.cur >= 0 && S.docs[S.cur] ? S.docs[S.cur].name : S.sample ? 'Sample text' : 'Untitled text';
}
function render() {
  autosize(); renderHL(); renderKPIs(); renderDocs();
  if (view === 'check') renderIssues();
  if (view === 'rephrase') { renderRp(); renderPB(); renderSty(); }
  if (view === 'translate') renderTr();
  $('#samp').hidden = !S.sample;
  $('#undo').disabled = !undo.length;
}
function status(m) { $('#status').textContent = pre + m; }
function flush() { clearTimeout(saveT); snap(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* full or blocked */ } }
function save() { clearTimeout(saveT); saveT = setTimeout(flush, 400); }
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });

/* ---------- editing and fixes ---------- */
function pushUndo() { undo.push({ text: S.text, issues: S.issues.map(x => ({ ...x })) }); if (undo.length > 50) undo.shift(); }
function applyOne(x) {
  const d = x.sug.length - (x.e - x.s);
  S.text = S.text.slice(0, x.s) + x.sug + S.text.slice(x.e);
  S.issues = S.issues.filter(y => y !== x && (y.e <= x.s || y.s >= x.e)).map(y => (y.s >= x.e ? { ...y, s: y.s + d, e: y.e + d } : y));
  S.sample = false;
}
function apply(id) {
  const x = S.issues.find(y => y.id === id); if (!x) return;
  pushUndo(); applyOne(x); active = null; hidePop(); txt.value = S.text; render(); save();
  status(`Fixed: "${x.orig.trim() || 'space'}" → "${x.sug.trim() || (x.sug ? 'space' : 'deleted')}".`);
}
function dismiss(id) {
  const x = S.issues.find(y => y.id === id); if (!x) return;
  S.ign.push(C.keyOf(x)); if (S.ign.length > 300) S.ign.shift();
  S.issues = S.issues.filter(y => y !== x); active = null; hidePop(); render(); save();
}
function acceptAll() {
  const ok = S.issues.filter(x => C.CAT[x.cat][1] === 'ok').sort((a, b) => b.s - a.s); if (!ok.length) return;
  pushUndo();
  for (const x of ok) { const cur = S.issues.find(y => y.id === x.id); if (cur) applyOne(cur); }
  active = null; hidePop(); txt.value = S.text; render(); save(); status(`${ok.length} correctness fixes accepted.`);
}
function setActive(id, from) {
  active = id;
  for (const m of hl.querySelectorAll('mark')) m.classList.toggle('on', m.dataset.i === id);
  for (const c of list.querySelectorAll('.icard')) c.classList.toggle('on', c.dataset.i === id);
  if (from === 'text') {
    if (narrow.matches) showPop(id);
    else { const c = list.querySelector(`[data-i="${id}"]`); if (c) c.scrollIntoView({ block: 'nearest' }); }
  } else { const m = hl.querySelector(`mark[data-i="${id}"]`); if (m) m.scrollIntoView({ block: 'center', behavior: rmo.matches ? 'auto' : 'smooth' }); }
}
function showPop(id) { const x = S.issues.find(y => y.id === id); if (!x) return hidePop(); pop.innerHTML = card(x, true); pop.hidden = false; }
function hidePop() { pop.hidden = true; pop.innerHTML = ''; }
function onCard(e) {
  const c = e.target.closest('.icard'); if (!c) return;
  const a = e.target.closest('[data-a]'), id = c.dataset.i;
  if (a && a.dataset.a === 'acc') apply(id); else if (a && a.dataset.a === 'dis') dismiss(id); else if (a && a.dataset.a === 'close') hidePop(); else setActive(id, 'card');
}
function onEdit() {
  const nt = txt.value, ot = S.text; if (nt === ot) return;
  const ml = Math.min(nt.length, ot.length);
  let p = 0; while (p < ml && nt[p] === ot[p]) p++;
  let q = 0; while (q < ml - p && nt[nt.length - 1 - q] === ot[ot.length - 1 - q]) q++;
  const oe = ot.length - q, d = nt.length - ot.length;
  S.issues = S.issues.filter(y => y.e < p || (y.e === p && !C.isL(nt.charAt(p))) || y.s > oe || (y.s === oe && !C.isL(nt.charAt(oe + d - 1)))).map(y => (y.s >= oe && y.e > p ? { ...y, s: y.s + d, e: y.e + d } : y));
  const r = S.rp;
  if (r.text) { if (r.e <= p) { /* before the edit */ } else if (r.s >= oe) { r.s += d; r.e += d; } else S.rp = noRp(); }
  S.text = nt; S.sample = false;
  if (active && !S.issues.some(y => y.id === active)) { active = null; hidePop(); }
  render(); save();
}
function setBusy(b) { busy = b; txt.readOnly = !!b; out.readOnly = !!b; setGo(); }

/* ---------- check grammar ---------- */
async function check() {
  if (busy) { busy.abort(); return 'stop'; }
  const text = S.text;
  if (!text.trim()) { status('Paste or type some text first.'); if (!batch) txt.focus(); return 'done'; }
  const lang = S.lang === 'auto' ? C.detect(text) : S.lang;
  const ru = C.rules(text, lang, S.mode);
  S.checked = true; S.sample = false; active = null; hidePop(); S.issues = C.merge([], ru, S.ign); render();
  if (!aiReady()) { status(`Quick check done: ${S.issues.length} issues. ${AI.status === 'checking' ? 'The AI is still connecting; press Check again in a moment for the full check.' : 'Connect the AI in Settings for the full check.'}`); save(); return 'done'; }
  const ctl = new AbortController(); setBusy(ctl);
  const cs = C.chunks(text);
  let ai = [], msg = '', stop = false;
  for (let k = 0; k < cs.length; k++) {
    status(cs.length > 1 ? `Checking part ${k + 1} of ${cs.length}…` : 'Checking your text…');
    try {
      const r = await aiRun('check', { text: cs[k].t, lang, mode: S.mode, exl: S.exl }, ctl.signal);
      ai = ai.concat(C.place(cs[k].t, r && r.issues, cs[k].s));
      S.issues = C.merge(ai, ru, S.ign); render();
    } catch (e) {
      const hard = ctl.signal.aborted || (e && (e.name === 'AbortError' || ['not_granted', 'rate_limited', 'bad_code', 'not_connected'].includes(e.code)));
      msg = aiError(e, ctl.signal.aborted);
      if (hard) { stop = true; break; }
    }
  }
  setBusy(null);
  status(msg || `Done. ${S.issues.length ? S.issues.length + (S.issues.length === 1 ? ' issue' : ' issues') + ' found. Click an underline or a card to see the fix.' : 'No issues found.'}`);
  save(); renderDocs();
  return stop ? 'stop' : 'done';
}
async function genFb() {
  if (!S.text.trim()) { status("Paste the student's work first."); return; }
  if (!aiReady()) { status('Feedback needs the AI. Connect it in Settings.'); return; }
  const b = $('#genFb'); b.disabled = true; b.textContent = 'Writing…';
  try {
    const r = await aiRun('feedback', { text: S.text, issues: S.issues.slice(0, 40).map(x => ({ cat: x.cat, orig: x.orig, sug: x.sug })), exl: S.exl });
    S.fb = { strengths: [].concat(r.strengths || []), patterns: [].concat(r.patterns || []), next_steps: [].concat(r.next_steps || []) };
    S.fbLang = S.exl; renderFb(); save(); status('Feedback ready. Read and adjust it before giving it to the student.');
  } catch (e) { status(aiError(e)); }
  b.disabled = false; b.textContent = S.fb ? 'Rewrite feedback' : 'Write feedback';
}

/* ---------- academic phrasing ---------- */
function rpOk() { const r = S.rp; return !!(r && r.text && r.e <= S.text.length && S.text.slice(r.s, r.e) === r.text); }
function setTarget(s, e) {
  if (e <= s || !S.text.slice(s, e).trim()) S.rp = noRp();
  else if (!(S.rp.s === s && S.rp.e === e && rpOk())) S.rp = { s, e, text: S.text.slice(s, e), sugs: [], used: -1 };
  renderHL(); renderRp(); save();
}
function updateTarget() {
  if (view !== 'rephrase' || busy) return;
  const a = txt.selectionStart, b = txt.selectionEnd; caret = b;
  if (b - a > 1) { let s = a, e = b; while (s < e && /\s/.test(S.text[s])) s++; while (e > s && /\s/.test(S.text[e - 1])) e--; setTarget(s, e); }
  else { const [s, e] = C.sentenceAt(S.text, a); setTarget(s, e); }
}
function renderRp() {
  if (S.rp.text && !rpOk()) S.rp = noRp();
  const r = S.rp, tg = $('#tgt');
  tg.className = r.text ? '' : 'hint';
  tg.textContent = r.text || 'Click a sentence in your text, or select any words, then press Suggest.';
  $('#para').disabled = !r.text || !!busy;
  const box = $('#sugs'); box.textContent = '';
  r.sugs.forEach((x, i) => {
    const a = document.createElement('article'); a.className = 'sug' + (i === r.used ? ' used' : '');
    const h = document.createElement('h3'); h.textContent = x.label + (i === r.used ? ' · in use' : '');
    const p = document.createElement('p'); p.className = 'tx'; p.textContent = x.text;
    a.append(h, p);
    if (x.note) { const n = document.createElement('p'); n.className = 'exp'; n.textContent = x.note; a.append(n); }
    const row = document.createElement('div'); row.className = 'row';
    const u = document.createElement('button'); u.className = 'btn pri'; u.textContent = 'Use this'; u.dataset.u = i;
    const c = document.createElement('button'); c.className = 'btn'; c.textContent = 'Copy'; c.dataset.c = i;
    row.append(u, c); a.append(row); box.append(a);
  });
}
function renderPB() {
  if (!S.pbl) S.pbl = C.detect(S.text || 'the') === 'ms' ? 'ms' : 'en';
  for (const b of $('#pbl').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.v === S.pbl));
  const keys = S.sec === 'any' ? Object.keys(PB) : [S.sec];
  $('#pbList').innerHTML = keys.map(k => `<div class="pbg">${keys.length > 1 ? `<h4>${PR.SECTIONS[k]}</h4>` : ''}${PB[k][S.pbl].map(x => `<button class="ph2" data-p="${esc(x)}">${esc(x)}</button>`).join('')}</div>`).join('');
}
const styleReady = () => S.style.on && S.style.sample.trim().length > 0;
function renderSty() {
  const st = S.style, w = (st.sample.match(/\S+/g) || []).length, ta = $('#styTxt');
  $('#styOn').checked = st.on;
  if (document.activeElement !== ta && ta.value !== st.sample) ta.value = st.sample;
  const lab = $('#styState'); lab.textContent = st.on ? (w ? 'on' : 'on · add a sample') : 'off'; lab.classList.toggle('on', st.on && !!w);
  $('#styNote').textContent = w ? `${w} words saved in this browser only.${w < 60 ? ' A longer sample (100 to 600 words) gives a closer match.' : w > 800 ? ' Only the first 4,000 characters are used.' : ''}` : 'No sample yet. Paste your own writing, or open one of your chapters and press "Use the current text as my sample".';
}
async function rephrase() {
  if (busy) { busy.abort(); return; }
  if (!rpOk()) { status('Click a sentence in your text, or select some words, first.'); txt.focus(); return; }
  if (!aiReady()) { status('Sentence suggestions need the AI. Connect it in Settings; the phrase bank works without it.'); return; }
  const r = S.rp, [ps, pe] = C.paragraphAt(S.text, r.s), para = S.text.slice(Math.min(ps, r.s), Math.max(pe, r.e));
  const ctl = new AbortController(); setBusy(ctl); renderRp(); status('Writing suggestions…');
  try {
    const res = await aiRun('phrase', { target: r.text, para, lang: C.detect(r.text), sec: S.sec, mode: S.mode, exl: S.exl, style: styleReady() ? S.style.sample.slice(0, 4000) : '' }, ctl.signal);
    const sugs = C.cleanSuggestions(res && res.suggestions);
    if (rpOk() && S.rp === r) { r.sugs = sugs; r.used = -1; }
    status(sugs.length ? `Suggestions ready${styleReady() ? ', written in your style' : ''}. Press "Use this" to put one into your text; Undo brings back the original.${S.style.on && !styleReady() ? ' Add a writing sample to match your style.' : ''}` : 'No suggestions came back. Try again, or select a longer passage.');
  } catch (e) { status(aiError(e, ctl.signal.aborted)); }
  setBusy(null); renderRp(); save();
}
function useSug(i) {
  const r = S.rp, x = r.sugs[i]; if (!x || busy) return;
  if (!rpOk()) { status('The selected text has changed. Click the sentence again.'); return; }
  pushUndo(); const s = r.s, sugs = r.sugs;
  txt.value = S.text.slice(0, s) + x.text + S.text.slice(r.e); onEdit();
  S.rp = { s, e: s + x.text.length, text: x.text, sugs, used: i };
  renderHL(); renderRp(); save(); status(`The "${x.label}" version is now in your text. Press Undo to go back.`);
}
function insertPhrase(ph) {
  if (busy) return;
  const t = S.text, p = Math.min(caret, t.length);
  const before = p > 0 && !/\s/.test(t[p - 1]) ? ' ' : '', after = p < t.length && !/\s/.test(t[p]) ? ' ' : '';
  pushUndo(); txt.value = t.slice(0, p) + before + ph + after + t.slice(p); onEdit();
  const k = ph.indexOf('…'), q = p + before.length + ph.length; caret = q;
  try { txt.focus({ preventScroll: true }); txt.setSelectionRange(k > -1 ? p + before.length + k : q, k > -1 ? p + before.length + k + 1 : q); } catch (e) { /* ignore */ }
  status('Phrase inserted. Replace the … with your own words.');
}

/* ---------- translate ---------- */
const LN = { ms: 'Bahasa Melayu', en: 'English' };
function renderTr() {
  const tr = S.tr, dir = tr.text && tr.dir ? tr.dir : S.dir;
  $('#trTitle').textContent = 'Translation · ' + LN[dir.split('-')[1]];
  if (!busy && out.value !== (tr.text || '')) out.value = tr.text || '';
  out.readOnly = !!busy; autosize();
  $('#trCopy').disabled = $('#trCheck').disabled = !tr.text || !!busy;
  $('#stale').hidden = !(tr.text && tr.src && tr.src !== S.text) || !!busy;
  const box = $('#terms'); box.textContent = '';
  if (tr.terms && tr.terms.length) {
    const h = document.createElement('h3'); h.className = 'sec-h'; h.style.margin = '6px 0 8px'; h.textContent = 'Key terms';
    const ul = document.createElement('ul');
    for (const [x, y] of tr.terms) { const li = document.createElement('li'); const bx = document.createElement('b'); bx.textContent = x; const ar = document.createElement('span'); ar.textContent = '→'; const by = document.createElement('b'); by.textContent = y; li.append(bx, ar, by); ul.append(li); }
    box.append(h, ul);
  }
}
async function translate() {
  if (busy) { busy.abort(); return; }
  const text = S.text;
  if (!text.trim()) { status('Paste text or upload a file to translate.'); txt.focus(); return; }
  if (!aiReady()) { status('Translation needs the AI. Connect it in Settings.'); return; }
  const dir = S.dir, ctl = new AbortController(); setBusy(ctl);
  const cs = C.chunks(text);
  let done = '', terms = [], msg = '';
  S.tr = { text: '', terms: [], dir, src: text }; out.value = ''; renderTr();
  for (let k = 0; k < cs.length; k++) {
    status(cs.length > 1 ? `Translating part ${k + 1} of ${cs.length}…` : 'Translating…');
    const sep = k ? (cs[k - 1].t.match(/\n+$/) || ['\n\n'])[0] : '';
    try {
      const r = await aiRun('translate', { text: cs[k].t, dir, mode: S.mode }, ctl.signal);
      done = done ? done + sep + r.text : r.text; terms = terms.concat(r.terms || []);
      S.tr.text = done; out.value = done; autosize();
    } catch (e) { msg = aiError(e, ctl.signal.aborted); break; }
  }
  const seen = new Set();
  S.tr = { text: done, terms: terms.filter(([x]) => { const k = String(x).toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 15), dir, src: text };
  setBusy(null); render(); save();
  status(msg || 'Translation done. You can edit it directly, or press "Check grammar" above it.');
}

/* ---------- files (.docx / .txt) ---------- */
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
function xmlText(xml) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('xml');
  const outp = [];
  const inFallback = n => { for (let a = n.parentNode; a && a.nodeType === 1; a = a.parentNode) if (a.localName === 'Fallback') return true; return false; };
  for (const p of doc.getElementsByTagNameNS(W, 'p')) {
    if (inFallback(p)) continue;
    let s = '';
    const walk = n => {
      for (const c of n.childNodes) {
        if (c.nodeType !== 1) continue;
        const l = c.localName;
        if (l === 'Fallback' || l === 'pPr' || l === 'rPr') continue;
        if (c.namespaceURI === W) {
          if (l === 'p' || l === 'delText' || l === 'instrText') continue;
          if (l === 't') { s += c.textContent; continue; }
          if (l === 'tab') { s += '\t'; continue; }
          if (l === 'br' || l === 'cr') { s += '\n'; continue; }
        }
        walk(c);
      }
    };
    walk(p); outp.push(s);
  }
  return outp.join('\n\n');
}
async function inflate(data) {
  const ds = new DecompressionStream('deflate-raw');
  return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(ds)).arrayBuffer());
}
async function docxText(buf) {
  const u = new Uint8Array(buf), dv = new DataView(buf), td = new TextDecoder();
  let e = -1;
  for (let i = u.length - 22; i >= Math.max(0, u.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('zip');
  const n = dv.getUint16(e + 10, true);
  let p = dv.getUint32(e + 16, true);
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const m = dv.getUint16(p + 10, true), cs = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    if (td.decode(u.subarray(p + 46, p + 46 + nl)) === 'word/document.xml') {
      const st = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true), data = u.subarray(st, st + cs);
      if (m === 0) return xmlText(td.decode(data));
      if (m === 8) return xmlText(td.decode(await inflate(data)));
      throw new Error('method');
    }
    p += 46 + nl + xl + cl;
  }
  throw new Error('nodoc');
}
const tidy = t => t.replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
async function readFile(f) {
  const n = f.name.toLowerCase();
  if (f.size > 20e6) throw { msg: `${f.name} is too large (limit 20 MB).` };
  if (n.endsWith('.docx')) { try { return tidy(await docxText(await f.arrayBuffer())); } catch (e) { throw { msg: `${f.name} could not be read. Make sure it is a valid Word .docx file.` }; } }
  if (n.endsWith('.txt')) return tidy(await f.text());
  if (n.endsWith('.doc')) throw { msg: `${f.name} is the old Word format (.doc). Save it again as .docx, then upload it.` };
  if (n.endsWith('.pdf')) throw { msg: `${f.name}: PDF is not supported yet. Copy the text from the PDF and paste it here.` };
  throw { msg: `${f.name}: only .docx and .txt files are supported.` };
}
function snap() { if (S.cur >= 0 && S.docs[S.cur]) Object.assign(S.docs[S.cur], { text: S.text, issues: S.issues, checked: S.checked, fb: S.fb, fbLang: S.fbLang, tr: S.tr }); }
function openDoc(i) {
  if (busy || !S.docs[i]) return;
  snap(); const d = S.docs[i]; S.cur = i;
  S.text = d.text; S.checked = !!d.checked; S.fb = d.fb || null; S.fbLang = d.fbLang || 'en'; S.sample = false;
  S.tr = d.tr && typeof d.tr.text === 'string' ? d.tr : noTr(); if (S.tr.dir) S.dir = S.tr.dir; S.rp = noRp();
  S.issues = (d.issues || []).filter(x => x && Number.isInteger(x.s) && S.text.slice(x.s, x.e) === x.orig && C.CAT[x.cat]).map(x => ({ ...x, id: C.newId() }));
  undo = []; active = null; hidePop(); txt.value = S.text; closeMenu(); syncSeg(); render(); save();
}
function keepFree() { if (S.cur < 0 && S.text.trim() && !S.sample) S.docs.push({ name: 'Pasted text', text: S.text, issues: S.issues, checked: S.checked, fb: S.fb, fbLang: S.fbLang, tr: S.tr }); }
function addDoc(name, text) { keepFree(); snap(); S.docs.push({ name, text, issues: [], checked: false, fb: null, tr: noTr() }); S.cur = -1; openDoc(S.docs.length - 1); }
async function loadFiles(files) {
  files = [...files]; if (!files.length || busy) return;
  keepFree();
  const first = S.docs.length, errs = [];
  status(`Reading ${files.length} file${files.length > 1 ? 's' : ''}…`);
  for (const f of files) {
    try { const t = await readFile(f); if (!t.trim()) throw { msg: `${f.name} has no text.` }; S.docs.push({ name: f.name.replace(/\.(docx|txt)$/i, ''), text: t, issues: [], checked: false, fb: null, tr: noTr() }); }
    catch (e) { errs.push(e && e.msg ? e.msg : `${f.name} could not be read.`); }
  }
  const added = S.docs.length - first;
  if (added) { S.cur = -1; openDoc(first); } else renderDocs();
  const tip = view === 'translate' ? ' Press Translate to translate the open file.' : added > 1 && view === 'check' ? ' Press "Check all files" to check them all.' : ' Press ' + (VIEW[view].go || 'Check') + ' to start.';
  status([added ? `${added} file${added > 1 ? 's' : ''} loaded. Only the text is read; formatting such as bold and table layout is not kept.${tip}` : '', ...errs].filter(Boolean).join(' '));
}
function removeDoc() {
  if (busy || S.cur < 0) return;
  const i = S.cur, name = S.docs[i].name; S.docs.splice(i, 1); S.cur = -1;
  if (S.docs.length) openDoc(Math.min(i, S.docs.length - 1));
  else { S.text = ''; S.issues = []; S.checked = false; S.fb = null; S.tr = noTr(); undo = []; txt.value = ''; active = null; hidePop(); render(); save(); }
  status(`"${name}" was closed.`);
}
async function checkAll() {
  if (busy || batch) return;
  batch = true; snap();
  const todo = S.docs.map((d, i) => i).filter(i => !S.docs[i].checked);
  if (!todo.length) { batch = false; status('All files have already been checked.'); return; }
  let k = 0, r = 'done';
  for (const i of todo) { k++; openDoc(i); pre = `File ${k} of ${todo.length} (${S.docs[i].name}): `; r = await check(); if (r === 'stop') break; }
  pre = ''; batch = false; renderDocs();
  if (r !== 'stop') { const tot = S.docs.reduce((a, d, i) => a + (i === S.cur ? S.issues.length : (d.issues || []).length), 0); status(`Done. ${todo.length} files checked, ${tot} issues in total. Click a file name to see its issues.`); }
}
function loadSample() {
  S.text = SAMPLE; S.mode = 'academic'; S.fb = null; S.checked = true; S.sample = true; S.tr = noTr(); S.rp = noRp();
  S.issues = C.place(SAMPLE, SAMPLE_I.map(a => ({ original: a[0], before: a[1], suggestion: a[2], category: a[3], severity: a[4], explanation: { bm: a[5], en: a[6] } })), 0);
}
function copyText(t, ok) {
  navigator.clipboard.writeText(t).then(() => status(ok)).catch(() => { if (t === S.text) { txt.focus(); txt.select(); } status('Automatic copy is blocked. Press Ctrl+C (or Cmd+C) to copy.'); });
}

/* ---------- wiring ---------- */
txt.addEventListener('input', () => { caret = txt.selectionEnd; onEdit(); });
for (const ev of ['mouseup', 'keyup', 'select']) txt.addEventListener(ev, updateTarget);
txt.addEventListener('click', () => {
  if (view !== 'check') return;
  const p = txt.selectionStart, x = vis().find(y => p >= y.s && p <= y.e);
  if (x) setActive(x.id, 'text');
  else if (active) { active = null; hidePop(); for (const m of hl.querySelectorAll('mark.on')) m.classList.remove('on'); for (const c of list.querySelectorAll('.icard.on')) c.classList.remove('on'); }
});
list.addEventListener('click', onCard); pop.addEventListener('click', onCard);
$('#chips').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; filter = b.dataset.f; renderHL(); renderIssues(); });
$('#all').addEventListener('click', acceptAll);
go.addEventListener('click', () => { if (batch && !busy) return; if (view === 'translate') translate(); else if (view === 'rephrase') rephrase(); else check(); });
$('#undo').addEventListener('click', () => { const u = undo.pop(); if (!u) return; S.text = u.text; S.issues = u.issues; txt.value = S.text; active = null; hidePop(); render(); save(); status('Last change undone.'); });
$('#copy').addEventListener('click', () => copyText(S.text, 'Text copied.'));
$('#clear').addEventListener('click', () => { if (busy || batch) return; pushUndo(); S.text = ''; S.issues = []; S.checked = false; S.sample = false; S.fb = null; S.tr = noTr(); S.rp = noRp(); txt.value = ''; active = null; hidePop(); render(); save(); txt.focus(); status('Text cleared. Press Undo to bring it back.'); });
$('#demo').addEventListener('click', () => { if (busy || batch) return; snap(); S.cur = -1; pushUndo(); loadSample(); txt.value = S.text; syncSeg(); active = null; hidePop(); render(); save(); status('Sample text loaded.'); });
$('#rmDoc').addEventListener('click', removeDoc);
const fileIn = $('#file');
for (const b of [$('#upl'), $('#upl2')]) b.addEventListener('click', () => fileIn.click());
fileIn.addEventListener('change', () => { loadFiles(fileIn.files).finally(() => { fileIn.value = ''; }); });
ed.addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); ed.classList.add('drop'); } });
ed.addEventListener('dragleave', () => ed.classList.remove('drop'));
ed.addEventListener('drop', e => { if (!e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); ed.classList.remove('drop'); loadFiles(e.dataTransfer.files); });
$('#docs').addEventListener('click', e => { const d = e.target.closest('[data-d]'); if (d) openDoc(+d.dataset.d); });
$('#chkAll').addEventListener('click', () => { closeMenu(); checkAll(); });
$('#genFb').addEventListener('click', genFb);
$('#copyFb').addEventListener('click', () => copyText(fbText(), 'Feedback copied.'));
for (const seg of $$('.seg[data-k]')) seg.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const k = seg.dataset.k, was = S[k];
  if (k === 'dir' && (busy || batch)) return;
  S[k] = b.dataset.v; syncSeg();
  if (k === 'theme') applyTheme();
  else render();
  save();
  if (k === 'exl' && was !== S[k] && S.issues.some(x => x.src === 'ai' && typeof x.exp === 'string')) status('New explanations will use this language from the next check.');
});
$('#sec').addEventListener('change', e => { S.sec = e.target.value; renderPB(); save(); });
$('#pbl').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.pbl = b.dataset.v; renderPB(); save(); });
$('#pbList').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b) insertPhrase(b.dataset.p); });
$('#para').addEventListener('click', () => { if (!rpOk() || busy) return; const [s, e] = C.paragraphAt(S.text, S.rp.s); setTarget(s, e); });
$('#sugs').addEventListener('click', e => { const u = e.target.closest('[data-u]'), c = e.target.closest('[data-c]'); if (u) useSug(+u.dataset.u); else if (c) { const x = S.rp.sugs[+c.dataset.c]; if (x) copyText(x.text, 'Suggestion copied.'); } });
$('#styOn').addEventListener('change', e => { S.style.on = e.target.checked; renderSty(); save(); });
$('#styTxt').addEventListener('input', e => { S.style.sample = e.target.value; renderSty(); save(); });
$('#styUse').addEventListener('click', () => { if (S.sample || !S.text.trim()) { status('Open or paste your own writing first; the built-in sample text is not yours.'); return; } S.style.sample = S.text.slice(0, 4000); S.style.on = true; $('#styTxt').value = S.style.sample; renderSty(); save(); status('Your current text is now your writing sample, and style matching is on.'); });
$('#styClr').addEventListener('click', () => { S.style.sample = ''; S.style.on = false; $('#styTxt').value = ''; renderSty(); save(); status('Writing sample cleared.'); });
out.addEventListener('input', () => { if (busy) return; S.tr.text = out.value; autosize(); $('#trCopy').disabled = $('#trCheck').disabled = !out.value.trim(); save(); });
$('#trCopy').addEventListener('click', () => copyText(S.tr.text, 'Translation copied.'));
$('#trCheck').addEventListener('click', () => {
  if (busy || batch || !S.tr.text.trim()) return;
  const base = S.cur >= 0 && S.docs[S.cur] ? S.docs[S.cur].name : 'Text', tg = (S.tr.dir || S.dir).split('-')[1];
  addDoc(`${base} (${tg === 'en' ? 'EN' : 'BM'})`, S.tr.text);
  history.pushState(null, '', '#check'); setView('check'); check();
});
$('#codeForm').addEventListener('submit', e => { e.preventDefault(); AI.code = $('#code').value.trim(); try { localStorage.setItem(CODE_KEY, AI.code); } catch (er) { /* ignore */ } aiInit(); });
$('#showCode').addEventListener('click', () => { const i = $('#code'); i.type = i.type === 'password' ? 'text' : 'password'; $('#showCode').textContent = i.type === 'password' ? 'Show code' : 'Hide code'; });
$('#forget').addEventListener('click', () => { AI.code = ''; $('#code').value = ''; try { localStorage.removeItem(CODE_KEY); } catch (e) { /* ignore */ } aiInit(); });
$('#prov').addEventListener('change', e => { if (e.target.name === 'prov') { S.ai = e.target.value; renderAI(); save(); } });
let wipeArmed = false;
$('#wipe').addEventListener('click', () => {
  if (!wipeArmed) { wipeArmed = true; $('#wipe').textContent = 'Press again to delete everything'; $('#wipeNote').textContent = 'This removes your texts, files, writing sample and access code from this browser.'; return; }
  try { localStorage.removeItem(KEY); localStorage.removeItem(OLD_KEY); localStorage.removeItem(CODE_KEY); } catch (e) { /* ignore */ }
  location.hash = 'check'; location.reload();
});
$('#menu').addEventListener('click', openMenu); $('#tabFiles').addEventListener('click', openMenu); $('#scrim').addEventListener('click', closeMenu);
addEventListener('keydown', e => { if (e.key === 'Escape') { hidePop(); closeMenu(); } });
addEventListener('hashchange', () => setView(hashView()));
const edRO = new ResizeObserver(() => autosize()); edRO.observe(ed);

/* ---------- start ---------- */
function start(d) {
  let sv = d && typeof d.text === 'string' ? d : null;
  if (!sv) { try { sv = JSON.parse(localStorage.getItem(KEY) || localStorage.getItem(OLD_KEY) || 'null'); } catch (e) { sv = null; } }
  if (sv && typeof sv.text === 'string') {
    for (const k of ['text', 'lang', 'mode', 'exl', 'checked', 'sample', 'fb', 'fbLang', 'theme', 'ai', 'pbl']) if (sv[k] !== undefined) S[k] = sv[k];
    if (['check', 'rephrase', 'translate'].includes(sv.tool)) S.tool = sv.tool;
    if (sv.dir === 'en-ms') S.dir = 'en-ms';
    if (PR.SECTIONS[sv.sec] !== undefined) S.sec = sv.sec;
    S.ign = Array.isArray(sv.ign) ? sv.ign : [];
    S.docs = Array.isArray(sv.docs) ? sv.docs.filter(x => x && typeof x.text === 'string' && typeof x.name === 'string') : [];
    S.cur = Number.isInteger(sv.cur) && S.docs[sv.cur] ? sv.cur : -1;
    if (sv.tr && typeof sv.tr.text === 'string') S.tr = { text: sv.tr.text, terms: Array.isArray(sv.tr.terms) ? sv.tr.terms.filter(p => Array.isArray(p) && p.length === 2) : [], dir: sv.tr.dir || '', src: String(sv.tr.src || '') };
    if (sv.rp && typeof sv.rp.text === 'string' && Number.isInteger(sv.rp.s)) S.rp = { s: sv.rp.s, e: sv.rp.e, text: sv.rp.text, sugs: Array.isArray(sv.rp.sugs) ? sv.rp.sugs.filter(x => x && typeof x.text === 'string') : [], used: Number.isInteger(sv.rp.used) ? sv.rp.used : -1 };
    if (sv.style && typeof sv.style.sample === 'string') S.style = { on: !!sv.style.on, sample: sv.style.sample };
    S.issues = (Array.isArray(sv.issues) ? sv.issues : []).filter(x => x && Number.isInteger(x.s) && x.e <= S.text.length && S.text.slice(x.s, x.e) === x.orig && C.CAT[x.cat]).map(x => ({ ...x, id: C.newId() }));
  } else loadSample();
  $('#code').value = AI.code;
  txt.value = S.text; applyTheme();
  view = location.hash ? hashView() : S.tool;
  if (VIEW[view].hash !== location.hash.slice(1)) history.replaceState(null, '', '#' + VIEW[view].hash);
  renderView(); renderAI();
  setTimeout(aiInit, 300);
}
if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => JSON.parse(JSON.stringify(S)));
if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(start); else start(window.claude && window.claude.hot ? window.claude.hot.data : {});
})();
