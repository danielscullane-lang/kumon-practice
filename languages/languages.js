/* Learning Languages with Poppy an Ulchabhán. Reading and writing courses, CEFR A1 and A2.
   Content lives in languages/<course>/*.json and languages/manifest.json (built by languages_tool.py).
   This file only draws the screens, so lessons never contain HTML or code. */
(function () {
'use strict';
var RELEASE = Date.UTC(2027, 0, 1);
var BASE = 'languages/';
var STATE_KEY = 'lang_state_v1';
var LANGS = {
  french:  { name: 'French',  flag: '🇫🇷', keys: 'éèêëàâçîïôùûœ', cs: false, fold: false, color: ['#3b82f6', '#ef4444'] },
  irish:   { name: 'Irish',   flag: '🇮🇪', keys: 'áéíóú',        cs: false, fold: false, color: ['#16a34a', '#f59e0b'], native: 'Gaeilge' },
  german:  { name: 'German',  flag: '🇩🇪', keys: 'äöüß',         cs: true,  fold: false, color: ['#f59e0b', '#111827'] },
  spanish: { name: 'Spanish', flag: '🇪🇸', keys: 'áéíóúñü¿¡',    cs: false, fold: false, color: ['#ef4444', '#f59e0b'] },
  latin:   { name: 'Latin',   flag: '🏛️', keys: '',              cs: false, fold: true,  color: ['#8b5cf6', '#b45309'] }
};
var CHEER = ['Super!', 'Brilliant!', 'Well done!', 'Spot on!', 'Great work!', 'Excellent!', 'You are flying!'];
var TRY = ['Not quite. Have a look at the answer.', 'Nearly there. Check the answer.', 'Good try. Here is the answer.'];

var pendingCharms = [], manifest = null, S = loadState(), root = null, remoteDone = false, playing = false;

/* ---------- small helpers ---------- */
function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function md(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>'); }
function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
function btn(label, cls, fn) { var b = el('button', 'lg-btn ' + (cls || ''), label); b.type = 'button'; if (fn) b.onclick = fn; return b; }
function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
function released() { return Date.now() >= RELEASE || /[?&#]langpreview/.test(location.href) || localStorage.getItem('lang_preview') === '1'; }
function getJSON(path) { return fetch(BASE + path, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('missing'); return r.json(); }); }
function pct(a, b) { return b ? Math.round(a / b * 100) : 0; }

/* ---------- text marking ---------- */
function fold(s) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/œ/g, 'oe').replace(/æ/g, 'ae'); }
function clean(s) { return String(s).normalize('NFC').replace(/[’‘`´]/g, "'").replace(/[.!?¿¡,;:"“”()]/g, '').replace(/-/g, ' ').replace(/\s+/g, ' ').trim(); }
function markText(a, list, L) {
  var c = clean(a); if (!c) return { m: 0 };
  var near = false;
  for (var i = 0; i < list.length; i++) {
    var k = clean(list[i]);
    if (c === k) return { m: 1 };
    if (!L.cs && c.toLowerCase() === k.toLowerCase()) return { m: 1 };
    if (fold(c).toLowerCase() === fold(k).toLowerCase()) { if (L.fold) return { m: 1 }; near = true; }
  }
  return near ? { m: 0.5, near: true } : { m: 0 };
}

/* ---------- saved state (device copy; also posted to the Google Sheet so it survives a cleared browser and syncs devices) ---------- */
function loadState() { try { var s = JSON.parse(localStorage.getItem(STATE_KEY) || '{}'); s.lessons = s.lessons || {}; s.exams = s.exams || {}; s.partial = s.partial || {}; return s; } catch (e) { return { lessons: {}, exams: {}, partial: {} }; } }
function saveState() { try { localStorage.setItem(STATE_KEY, JSON.stringify(S)); } catch (e) {} }
function post(rec) { try { if (window.saveToSheet) window.saveToSheet(rec); } catch (e) {} }
function stamp() { var n = new Date(); return { date: n.toISOString().slice(0, 10), time: n.toTimeString().slice(0, 8) }; }
function recordLesson(id, stars, ok, wr) {
  var old = S.lessons[id], ts = Date.now();
  S.lessons[id] = { stars: Math.max(stars, old ? old.stars : 0), ts: old ? old.ts : ts };
  saveState();
  var d = stamp();
  post({ date: d.date, time: d.time, mode: 'Language Lesson', correct: ok, wrong: wr, score: pct(ok, ok + wr), badges: stars, questions: ok + wr, rating: 'L|' + id + '|' + stars + '|' + ts });
}
function recordPartial(id, ok, wr) {
  var ts = Date.now(); S.partial[id] = { ok: ok, wr: wr, ts: ts }; saveState();
  var d = stamp();
  post({ date: d.date, time: d.time, mode: 'Language Lesson', correct: ok, wrong: wr, score: pct(ok, ok + wr), badges: 0, questions: ok + wr, rating: 'P|' + id + '|' + ok + '|' + wr + '|' + ts });
}
function recordExam(rec) {
  var l = S.exams[rec.cid] = S.exams[rec.cid] || [];
  l.push(rec); saveState();
  var d = stamp();
  post({ date: d.date, time: d.time, mode: 'Language Exam', correct: Math.round(rec.score), wrong: Math.round(rec.max - rec.score), score: pct(rec.score, rec.max), badges: 0, questions: rec.marks.length,
    rating: 'X|' + rec.cid + '|' + rec.ts + '|' + rec.secs + '|' + rec.ver + '|' + rec.marks.map(function (m) { return Math.round(m * 2); }).join('-') + '|' + rec.answers.map(function (a) { return encodeURIComponent(JSON.stringify(a)); }).join('~') });
}
function mergeRemote() {
  if (remoteDone || typeof RESULTS_CSV_URL === 'undefined' || !RESULTS_CSV_URL || typeof parseCSV !== 'function') return Promise.resolve();
  remoteDone = true;
  return fetch(RESULTS_CSV_URL + '&t=' + Date.now()).then(function (r) { return r.ok ? r.text() : ''; }).then(function (txt) {
    var rows = parseCSV(txt), changed = false;
    for (var i = 1; i < rows.length; i++) {
      var row = rows[i], p = (row[8] || '').split('|');
      if (row[2] === 'Language Lesson' && p[0] === 'L') {
        var o = S.lessons[p[1]], st = parseInt(p[2], 10) || 1;
        if (!o) { S.lessons[p[1]] = { stars: st, ts: parseInt(p[3], 10) || 0 }; changed = true; }
        else if (st > o.stars) { o.stars = st; changed = true; }
      } else if (row[2] === 'Language Lesson' && p[0] === 'P' && p.length >= 5) {
        var pt = parseInt(p[4], 10) || 0, po = S.partial[p[1]];
        if (!po || pt > po.ts) { S.partial[p[1]] = { ok: parseInt(p[2], 10) || 0, wr: parseInt(p[3], 10) || 0, ts: pt }; changed = true; }
      } else if (row[2] === 'Language Exam' && p[0] === 'X' && p.length >= 7) {
        var ts = parseInt(p[2], 10), l = S.exams[p[1]] = S.exams[p[1]] || [];
        if (l.some(function (x) { return x.ts === ts; })) continue;
        try {
          var marks = p[5].split('-').map(function (v) { return parseInt(v, 10) / 2; });
          var answers = p.slice(6).join('|').split('~').map(function (a) { return JSON.parse(decodeURIComponent(a)); });
          l.push({ cid: p[1], ts: ts, secs: parseInt(p[3], 10) || 0, ver: p[4], marks: marks, answers: answers, score: marks.reduce(function (a, b) { return a + b; }, 0), max: marks.length });
          changed = true;
        } catch (e) {}
      }
    }
    for (var pid in S.partial) { if (S.lessons[pid] && S.partial[pid].ts <= S.lessons[pid].ts) { delete S.partial[pid]; changed = true; } }
    if (changed) { saveState(); if (!playing) render(); }
  }).catch(function () {});
}


/* ---------- owl charms (worked out from saved lessons and tests, so they follow her across devices) ---------- */
var SLOT = [
  ['🪶', 'Finish your first lesson'], ['⭐', 'Earn 3 stars in a lesson'], ['🌱', 'Finish 5 A1 lessons'], ['🌿', 'Finish 10 A1 lessons'],
  ['🌳', 'Finish 20 A1 lessons'], ['🏅', 'Finish all 30 A1 lessons'], ['📝', 'Take the A1 test'], ['✅', 'Pass the A1 test'],
  ['🏆', 'Get a Distinction in the A1 test'], ['💎', 'Earn 3 stars in every A1 lesson'], ['🚀', 'Start A2'], ['🧭', 'Finish 10 A2 lessons'],
  ['🎓', 'Finish all 30 A2 lessons'], ['🥇', 'Pass the A2 test'], ['👑', 'Get a Distinction in the A2 test'], ['🌟', 'Earn 3 stars in every A2 lesson']
];
var CNAMES = {
  french: ['Bonjour Owl', 'Croissant Owl', 'Beret Owl', 'Baguette Owl', 'Eiffel Owl', 'Paris Scholar Owl', 'Café Owl', 'Riviera Owl', 'Versailles Owl', 'Diamond Beret Owl', 'Tour de France Owl', 'Seine Owl', 'Provence Owl', 'Lavender Owl', 'Château Owl', 'Grand Master Owl'],
  irish: ['Shamrock Owl', 'Claddagh Owl', 'Harp Owl', 'Emerald Owl', 'Cliffs of Moher Owl', 'Giant\'s Causeway Owl', 'Celtic Knot Owl', 'Tara Owl', 'Wild Atlantic Owl', 'Gold Torc Owl', 'Connemara Owl', 'Liffey Owl', 'Kerry Owl', 'Newgrange Owl', 'Rainbow Owl', 'Grand Master Owl'],
  german: ['Hallo Owl', 'Pretzel Owl', 'Black Forest Owl', 'Castle Owl', 'Rhine Owl', 'Alpine Owl', 'Berlin Owl', 'Bavarian Owl', 'Brandenburg Owl', 'Gold Pretzel Owl', 'Autobahn Owl', 'Edelweiss Owl', 'Cuckoo Clock Owl', 'Neuschwanstein Owl', 'Fairytale Owl', 'Grand Master Owl'],
  spanish: ['Hola Owl', 'Sunny Owl', 'Paella Owl', 'Flamenco Owl', 'Fiesta Owl', 'Alhambra Owl', 'Madrid Owl', 'Barcelona Owl', 'Seville Owl', 'Gold Castanet Owl', 'Orange Blossom Owl', 'Siesta Owl', 'Pyrenees Owl', 'Camino Owl', 'Sagrada Owl', 'Grand Master Owl'],
  latin: ['Ave Owl', 'Laurel Owl', 'Colosseum Owl', 'Forum Owl', 'Aqueduct Owl', 'Pantheon Owl', 'Roman Road Owl', 'Senate Owl', 'Pompeii Owl', 'Gold Laurel Owl', 'Legion Owl', 'Tiber Owl', 'Mosaic Owl', 'Capitoline Owl', 'Hadrian\'s Wall Owl', 'Grand Master Owl']
};
var GLOBAL_CHARMS = [
  ['two', '🌍', 'Two-Language Owl', 'Start lessons in 2 languages'],
  ['five', '🌈', 'Five-Language Owl', 'Start lessons in all 5 languages'],
  ['poly', '👑', 'Poppy\'s Polyglot', 'Pass the A1 test in all 5 languages']
];
function levelStats(c) {
  var n = 0, three = 0;
  c.lessons.forEach(function (l) { var d = S.lessons[l.id]; if (d) { n++; if (d.stars >= 3) three++; } });
  var ex = S.exams[c.id] || [], best = 0;
  ex.forEach(function (e) { best = Math.max(best, pct(e.score, e.max)); });
  return { n: n, three: three, total: c.lessons.length, taken: ex.length > 0, best: best, pass: (c.exam && c.exam.pass) || 50 };
}
function langCharms(lang) {
  var cs = coursesFor(lang), a1 = cs[0] && levelStats(cs[0]), a2 = cs[1] && levelStats(cs[1]);
  a1 = a1 || { n: 0, three: 0, total: 30, taken: false, best: 0, pass: 50 }; a2 = a2 || { n: 0, three: 0, total: 30, taken: false, best: 0, pass: 50 };
  var anyThree = a1.three + a2.three > 0;
  var ok = [a1.n + a2.n >= 1, anyThree, a1.n >= 5, a1.n >= 10, a1.n >= 20, a1.n >= a1.total, a1.taken, a1.taken && a1.best >= a1.pass, a1.best >= 85,
    a1.three >= a1.total, a2.n >= 1, a2.n >= 10, a2.n >= a2.total, a2.taken && a2.best >= a2.pass, a2.best >= 85, a2.three >= a2.total];
  return SLOT.map(function (sl, i) { return { id: lang + ':' + i, icon: sl[0], name: CNAMES[lang][i], hint: sl[1], earned: !!ok[i] }; });
}
function globalCharms() {
  var started = 0, polys = 0;
  Object.keys(LANGS).forEach(function (k) {
    var cs = coursesFor(k), st = cs.some(function (c) { return doneCount(c) > 0; });
    if (st) started++;
    if (cs[0]) { var l = levelStats(cs[0]); if (l.taken && l.best >= l.pass) polys++; }
  });
  var ok = { two: started >= 2, five: started >= 5, poly: polys >= 5 };
  return GLOBAL_CHARMS.map(function (g) { return { id: 'g:' + g[0], icon: g[1], name: g[2], hint: g[3], earned: !!ok[g[0]] }; });
}
function allCharms() { var out = globalCharms(); Object.keys(LANGS).forEach(function (k) { out = out.concat(langCharms(k)); }); return out; }
function earnedIds() { var o = {}; allCharms().forEach(function (c) { if (c.earned) o[c.id] = c; }); return o; }
function newCharms(before) { var now = earnedIds(), out = []; for (var k in now) if (!before[k]) out.push(now[k]); return out; }
function charmTile(c) {
  return '<div class="lg-charm' + (c.earned ? ' got' : '') + '" title="' + esc(c.hint) + '"><span class="ic">' + (c.earned ? c.icon : '🔒') + '</span><span class="nm">' + esc(c.earned ? c.name : '???') + '</span><span class="ht">' + esc(c.hint) + '</span></div>';
}
function shelf(list, title) {
  var got = list.filter(function (c) { return c.earned; }).length;
  var card = el('div', 'lg-card', '<h3>🦉 ' + esc(title) + ' <span class="lg-pill">' + got + ' of ' + list.length + '</span></h3><div class="lg-shelf">' + list.map(charmTile).join('') + '</div>');
  return card;
}
function newCharmBox(list) {
  if (!list.length) return null;
  var d = el('div', 'lg-newcharm', '<b>🎉 New owl charm' + (list.length > 1 ? 's' : '') + '!</b>' + list.map(function (c) { return '<div class="lg-nc"><span style="font-size:2rem">' + c.icon + '</span> <b>' + esc(c.name) + '</b><br><small>' + esc(c.hint) + '</small></div>'; }).join(''));
  return d;
}
var toastEl = null, toastT = 0;
function toast(msg, icon) {
  if (!toastEl) { toastEl = el('div', 'lg-toast'); document.body.appendChild(toastEl); }
  toastEl.innerHTML = '<span class="o">' + (icon || '🦉') + '</span><span>' + esc(msg) + '</span>';
  toastEl.className = 'lg-toast show'; clearTimeout(toastT);
  toastT = setTimeout(function () { toastEl.className = 'lg-toast'; }, 3400);
}
var NUDGE = {
  3: ['Three in a row! 🦉', 'Hat-trick! Three right in a row.'],
  5: ['Five in a row. Poppy is proud!', 'Five in a row. Lovely work!'],
  8: ['Eight in a row! Wise owl.', 'Eight in a row. You are flying!'],
  12: ['Twelve in a row! Hoo-ray!', 'Twelve in a row. Incredible!']
};
var NUDGE_WRONG = ['Mistakes are how owls learn. This one comes round again.', 'No problem. Look at it closely and you will get it next time.', 'Good try. You will see this again at the end.'];
var NUDGE_RETRY = ['Got it this time. That is how it sticks!', 'Second time lucky. Well done!', 'Fixed it. That is real learning.'];

/* ---------- styles ---------- */
var CSS = '.lang-library{display:none;max-width:720px;margin:0 auto;padding:0 14px 40px;font-family:"Nunito","Segoe UI",Arial,sans-serif}.lang-library.active{display:block}' +
'.banner-lang{background:linear-gradient(135deg,#0d9488,#6366f1)!important;box-shadow:0 4px 16px rgba(13,148,136,.3)}' +
'.lg *{box-sizing:border-box}.lg h2{margin:0 0 6px;font-size:1.5rem;font-weight:800;color:#4c1d95;text-align:center}.lg h3{margin:0 0 8px;font-size:1.15rem;font-weight:800;color:#312e81}' +
'.lg-back{background:none;border:none;color:#6b7280;font-weight:800;font-size:1rem;cursor:pointer;padding:8px 0;font-family:inherit}' +
'.lg-poppy{display:flex;gap:10px;align-items:flex-start;margin:10px 0}.lg-owl{flex:0 0 auto;width:52px;height:52px;border-radius:50%;background:linear-gradient(135deg,#fde68a,#fb923c);display:flex;align-items:center;justify-content:center;font-size:30px;box-shadow:0 2px 8px rgba(0,0,0,.15)}' +
'.lg-bubble{background:#fff;border:2px solid #c7d2fe;border-radius:16px 16px 16px 4px;padding:10px 14px;font-weight:700;color:#312e81;flex:1}' +
'.lg-card{background:#fff;border-radius:16px;padding:18px;box-shadow:0 2px 10px rgba(0,0,0,.08);margin:12px 0}' +
'.lg-btn{display:inline-block;border:none;border-radius:999px;padding:12px 24px;font-family:inherit;font-size:1.05rem;font-weight:800;color:#fff;background:linear-gradient(135deg,var(--lg-a,#6366f1),var(--lg-b,#8b5cf6));cursor:pointer;margin:6px 6px 0 0}' +
'.lg-btn:disabled{opacity:.4;cursor:default}.lg-btn.ghost{background:#fff;color:var(--lg-a,#6366f1);border:2px solid var(--lg-a,#6366f1)}.lg-btn.small{padding:7px 14px;font-size:.9rem}' +
'.lg-langs{display:grid;grid-template-columns:1fr 1fr;gap:10px}@media(max-width:480px){.lg-langs{grid-template-columns:1fr}}' +
'.lg-lang{border:none;border-radius:16px;padding:16px;text-align:left;color:#fff;cursor:pointer;font-family:inherit;background:linear-gradient(135deg,var(--lg-a),var(--lg-b));box-shadow:0 3px 10px rgba(0,0,0,.18)}' +
'.lg-lang b{display:block;font-size:1.25rem}.lg-lang small{display:block;opacity:.95;font-weight:700;margin-top:4px}.lg-flag{font-size:2rem}' +
'.lg-bar{height:10px;background:#e5e7eb;border-radius:99px;overflow:hidden;margin:6px 0}.lg-bar i{display:block;height:100%;background:linear-gradient(90deg,#34d399,#10b981);border-radius:99px;transition:width .3s}' +
'.lg-lang .lg-bar{background:rgba(255,255,255,.35)}.lg-lang .lg-bar i{background:#fff}' +
'.lg-row{display:flex;align-items:center;gap:10px;width:100%;text-align:left;background:#fff;border:2px solid #e5e7eb;border-radius:14px;padding:12px;margin:8px 0;font-family:inherit;font-size:1rem;font-weight:700;color:#1e1b4b;cursor:pointer}' +
'.lg-row.done{border-color:#86efac;background:#f0fdf4}.lg-row.locked{opacity:.55;cursor:default}.lg-row .n{flex:0 0 34px;height:34px;border-radius:50%;background:var(--lg-a,#6366f1);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800}' +
'.lg-row .t{flex:1}.lg-row .s{color:#f59e0b;white-space:nowrap}.lg-pill{display:inline-block;border-radius:99px;padding:2px 10px;font-size:.8rem;font-weight:800;background:#ede9fe;color:#5b21b6}' +
'.lg-prog{height:12px;background:#e5e7eb;border-radius:99px;overflow:hidden;margin:8px 0 14px}.lg-prog i{display:block;height:100%;background:linear-gradient(90deg,var(--lg-a),var(--lg-b));transition:width .3s}' +
'.lg-table{border-collapse:collapse;width:100%;margin:8px 0}.lg-table th,.lg-table td{border:1px solid #e5e7eb;padding:6px 10px;text-align:left;font-weight:700}.lg-table th{background:#eef2ff;color:#3730a3}' +
'.lg-flash{min-height:130px;border-radius:16px;border:3px solid var(--lg-a);background:#fff;display:flex;align-items:center;justify-content:center;font-size:1.7rem;font-weight:800;text-align:center;padding:16px;cursor:pointer;color:#1e1b4b;margin:10px 0}.lg-flash.back{background:#eef2ff;font-size:1.4rem}' +
'.lg-q{font-size:1.15rem;font-weight:800;margin:0 0 12px;color:#1e1b4b;line-height:1.4}.lg-pass{background:#fffbeb;border-left:5px solid #f59e0b;border-radius:10px;padding:10px 14px;margin:0 0 12px;font-weight:600;line-height:1.5}' +
'.lg-opt{display:block;width:100%;text-align:left;border:2px solid #c7d2fe;background:#fff;border-radius:12px;padding:12px 14px;margin:8px 0;font-family:inherit;font-size:1.05rem;font-weight:700;color:#1e1b4b;cursor:pointer}' +
'.lg-opt.sel{border-color:var(--lg-a);background:#eef2ff}.lg-opt.right{border-color:#22c55e;background:#dcfce7}.lg-opt.wrong{border-color:#ef4444;background:#fee2e2}' +
'.lg-input{width:100%;border:2px solid #c7d2fe;border-radius:12px;padding:12px;font-family:inherit;font-size:1.1rem;font-weight:700;color:#1e1b4b}.lg-input:focus{outline:none;border-color:var(--lg-a)}' +
'.lg-keys{margin:6px 0}.lg-key{border:2px solid #c7d2fe;background:#fff;border-radius:8px;min-width:38px;height:38px;font-size:1.1rem;font-weight:800;margin:3px 3px 0 0;cursor:pointer;font-family:inherit;color:#3730a3}' +
'.lg-chips{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0;min-height:46px}.lg-chip{border:2px solid #c7d2fe;background:#fff;border-radius:10px;padding:8px 12px;font-family:inherit;font-size:1.05rem;font-weight:800;cursor:pointer;color:#1e1b4b}.lg-chip.used{opacity:.25}' +
'.lg-line{min-height:54px;border-bottom:3px solid #c7d2fe;background:#f8fafc;border-radius:10px 10px 0 0;padding:6px}.lg-line .lg-chip{background:#eef2ff}' +
'.lg-match{display:grid;grid-template-columns:1fr 1fr;gap:10px}.lg-m{border:2px solid #c7d2fe;background:#fff;border-radius:12px;padding:10px;font-family:inherit;font-size:1rem;font-weight:800;cursor:pointer;color:#1e1b4b;position:relative;text-align:center}' +
'.lg-m.sel{border-color:var(--lg-a);background:#eef2ff}.lg-m.p0{background:#dbeafe;border-color:#3b82f6}.lg-m.p1{background:#fce7f3;border-color:#ec4899}.lg-m.p2{background:#dcfce7;border-color:#22c55e}.lg-m.p3{background:#fef3c7;border-color:#f59e0b}.lg-m.p4{background:#ede9fe;border-color:#8b5cf6}.lg-m.p5{background:#ccfbf1;border-color:#14b8a6}.lg-m.p6{background:#ffedd5;border-color:#f97316}.lg-m.p7{background:#e0f2fe;border-color:#0ea5e9}' +
'.lg-m.ok{outline:3px solid #22c55e}.lg-m.bad{outline:3px solid #ef4444}' +
'.lg-sortrow{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:8px 0;padding:8px;border-radius:12px;background:#f8fafc}.lg-sortrow b{flex:1 1 120px;font-size:1.1rem}.lg-sortrow .lg-opt{width:auto;display:inline-block;margin:0;padding:8px 14px}' +
'.lg-fb{border-radius:12px;padding:12px 14px;margin:12px 0;font-weight:700;line-height:1.45}.lg-fb.good{background:#dcfce7;color:#14532d}.lg-fb.near{background:#fef3c7;color:#78350f}.lg-fb.bad{background:#fee2e2;color:#7f1d1d}' +
'.lg-shelf{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px;margin-top:8px}.lg-charm{border-radius:14px;background:#f1f5f9;border:2px dashed #cbd5e1;padding:10px 6px;text-align:center;color:#94a3b8}.lg-charm.got{background:linear-gradient(135deg,#fef3c7,#fde68a);border:2px solid #f59e0b;color:#78350f}' +
'.lg-charm .ic{display:block;font-size:2rem}.lg-charm .nm{display:block;font-weight:800;font-size:.9rem;margin-top:2px}.lg-charm .ht{display:block;font-size:.72rem;font-weight:600;margin-top:2px;opacity:.85}' +
'.lg-newcharm{background:#fffbeb;border:3px solid #f59e0b;border-radius:16px;padding:12px;margin:12px 0;text-align:center;color:#78350f;animation:lgpop .5s ease}.lg-nc{margin-top:8px}@keyframes lgpop{0%{transform:scale(.8);opacity:0}100%{transform:scale(1);opacity:1}}' +
'.lg-toast{position:fixed;top:12px;left:50%;transform:translate(-50%,-140%);transition:transform .35s;z-index:99999;background:#fff;border:3px solid #c7d2fe;border-radius:16px;box-shadow:0 6px 20px rgba(0,0,0,.2);padding:8px 14px;display:flex;align-items:center;gap:10px;max-width:92vw;font-family:"Nunito","Segoe UI",Arial,sans-serif;font-weight:800;color:#312e81;pointer-events:none}.lg-toast.show{transform:translate(-50%,0)}.lg-toast .o{font-size:1.8rem}' +
'.lg-stars{font-size:2.4rem;text-align:center;letter-spacing:6px}.lg-big{font-size:2.6rem;font-weight:800;text-align:center;color:#4c1d95}' +
'.lg-rev{border-left:6px solid #e5e7eb;padding:8px 12px;margin:10px 0;background:#fff;border-radius:8px}.lg-rev.good{border-color:#22c55e}.lg-rev.near{border-color:#f59e0b}.lg-rev.bad{border-color:#ef4444}.lg-rev small{display:block;color:#6b7280;font-weight:700}' +
'.lg-tag{display:inline-block;border-radius:99px;padding:1px 9px;font-size:.78rem;font-weight:800;margin-left:4px}.lg-tag.good{background:#dcfce7;color:#166534}.lg-tag.near{background:#fef3c7;color:#92400e}.lg-tag.bad{background:#fee2e2;color:#991b1b}' +
'.lg-tw{width:100%;border-collapse:collapse}.lg-tw td{padding:6px 4px;border-bottom:1px solid #eef2ff;font-weight:700;vertical-align:middle}.lg-tw .bw{width:34%}' +
'@media print{body *{visibility:hidden}.lg-report,.lg-report *{visibility:visible}.lg-report{position:absolute;left:0;top:0;width:100%}.lg-noprint{display:none!important}}';

/* ---------- activities ---------- */
function typeSkill(a) { return a.skill || (a.type === 'type' || a.type === 'order' ? 'Writing' : 'Reading'); }

function buildActivity(a, L, mode, host) {
  var api = { ready: function () { return false; }, answer: function () { return null; }, lock: function () {} };
  var t = a.type;
  if (a.passage) host.appendChild(el('div', 'lg-pass', md(a.passage)));
  if (t === 'choice') {
    host.appendChild(el('div', 'lg-q', md(a.q)));
    var opts = shuffle(a.opts), chosen = null, bs = [];
    opts.forEach(function (o) {
      var b = el('button', 'lg-opt', md(o)); b.type = 'button'; b.setAttribute('data-v', o);
      b.onclick = function () { if (api.locked) return; chosen = o; bs.forEach(function (x) { x.classList.remove('sel'); }); b.classList.add('sel'); api.onChange(); };
      bs.push(b); host.appendChild(b);
    });
    api.ready = function () { return chosen !== null; };
    api.answer = function () { return chosen; };
    api.mark = function (ans) { return { m: ans === a.opts[a.a] ? 1 : 0 }; };
    api.reveal = function (ans) { bs.forEach(function (b) { var v = b.getAttribute('data-v'); if (v === a.opts[a.a]) b.classList.add('right'); else if (v === ans) b.classList.add('wrong'); }); };
  } else if (t === 'type') {
    host.appendChild(el('div', 'lg-q', md(a.q)));
    if (a.hint) host.appendChild(el('div', 'lg-fb near', '💡 ' + md(a.hint)));
    var inp = el('input', 'lg-input'); inp.type = 'text'; inp.autocomplete = 'off'; inp.autocapitalize = 'off'; inp.spellcheck = false; inp.setAttribute('autocorrect', 'off');
    host.appendChild(inp);
    if (L.keys) { var kd = el('div', 'lg-keys'); L.keys.split('').forEach(function (ch) { var k = el('button', 'lg-key', ch); k.type = 'button'; k.onclick = function () { var s = inp.selectionStart || inp.value.length, e = inp.selectionEnd || s; inp.value = inp.value.slice(0, s) + ch + inp.value.slice(e); inp.focus(); inp.setSelectionRange(s + 1, s + 1); api.onChange(); }; kd.appendChild(k); }); host.appendChild(kd); }
    inp.oninput = function () { api.onChange(); };
    inp.onkeydown = function (e) { if (e.key === 'Enter' && api.ready()) { e.preventDefault(); api.onEnter && api.onEnter(); } };
    api.ready = function () { return inp.value.trim().length > 0; };
    api.answer = function () { return inp.value.trim(); };
    api.mark = function (ans) { return markText(ans, a.a, L); };
    api.lock = function () { inp.disabled = true; };
    api.reveal = function () {};
  } else if (t === 'order') {
    host.appendChild(el('div', 'lg-q', md(a.q)));
    var line = el('div', 'lg-line'), bank = el('div', 'lg-chips'), words = shuffle(a.words.concat(a.extra || [])), placed = [], chips = [];
    host.appendChild(line); host.appendChild(bank);
    var draw = function () {
      clear(line);
      placed.forEach(function (i, pos) { var c = el('button', 'lg-chip', esc(words[i])); c.type = 'button'; c.onclick = function () { if (api.locked) return; placed.splice(pos, 1); draw(); api.onChange(); }; line.appendChild(c); });
      chips.forEach(function (c, i) { c.classList.toggle('used', placed.indexOf(i) >= 0); });
    };
    words.forEach(function (w, i) { var c = el('button', 'lg-chip', esc(w)); c.type = 'button'; c.onclick = function () { if (api.locked || placed.indexOf(i) >= 0) return; placed.push(i); draw(); api.onChange(); }; chips.push(c); bank.appendChild(c); });
    api.ready = function () { return placed.length > 0; };
    api.answer = function () { return placed.map(function (i) { return words[i]; }).join(' '); };
    api.mark = function (ans) { var list = [a.words.join(' ')]; (a.alt || []).forEach(function (x) { list.push(x.join(' ')); }); var r = markText(ans, list, { cs: false, fold: L.fold }); return r; };
    api.reveal = function () {};
  } else if (t === 'match') {
    host.appendChild(el('div', 'lg-q', md(a.q)));
    var lefts = a.pairs.map(function (p) { return p[0]; }), rights = shuffle(a.pairs.map(function (p) { return p[1]; }));
    var pairOf = {}, selL = null, grid = el('div', 'lg-match'), colL = el('div'), colR = el('div'), lb = [], rb = [];
    lefts.forEach(function (x, i) { var b = el('button', 'lg-m', esc(x)); b.type = 'button'; b.style.display = 'block'; b.style.width = '100%'; b.style.marginBottom = '8px'; b.onclick = function () { if (api.locked) return; if (pairOf[i] !== undefined) { delete pairOf[i]; selL = null; } else selL = i; paint(); api.onChange(); }; lb.push(b); colL.appendChild(b); });
    rights.forEach(function (x, j) { var b = el('button', 'lg-m', esc(x)); b.type = 'button'; b.style.display = 'block'; b.style.width = '100%'; b.style.marginBottom = '8px'; b.onclick = function () { if (api.locked) return; var owner = null; for (var k in pairOf) if (pairOf[k] === j) owner = k; if (owner !== null) { delete pairOf[owner]; paint(); api.onChange(); return; } if (selL === null) return; pairOf[selL] = j; selL = null; paint(); api.onChange(); }; rb.push(b); colR.appendChild(b); });
    var paint = function () {
      lb.forEach(function (b, i) { b.className = 'lg-m' + (selL === i ? ' sel' : '') + (pairOf[i] !== undefined ? ' p' + (i % 8) : ''); });
      rb.forEach(function (b, j) { b.className = 'lg-m'; for (var k in pairOf) if (pairOf[k] === j) b.className = 'lg-m p' + (k % 8); });
    };
    grid.appendChild(colL); grid.appendChild(colR); host.appendChild(grid);
    host.appendChild(el('div', 'lg-fb near', 'Tap a word on the left, then its partner on the right. Tap a pair again to undo it.'));
    api.ready = function () { return Object.keys(pairOf).length === lefts.length; };
    api.answer = function () { return lefts.map(function (x, i) { return rights[pairOf[i]]; }); };
    api.mark = function (ans) { var c = 0; a.pairs.forEach(function (p, i) { if (ans && ans[i] === p[1]) c++; }); return { m: c / a.pairs.length }; };
    api.reveal = function (ans) { lb.forEach(function (b, i) { var ok = ans && ans[i] === a.pairs[i][1]; b.classList.add(ok ? 'ok' : 'bad'); }); rb.forEach(function (b) { }); };
  } else if (t === 'sort') {
    host.appendChild(el('div', 'lg-q', md(a.q)));
    var picks = a.items.map(function () { return null; }), rbtn = [];
    a.items.forEach(function (it, i) {
      var row = el('div', 'lg-sortrow'); row.appendChild(el('b', '', esc(it[0]))); rbtn[i] = [];
      a.groups.forEach(function (g, gi) { var b = el('button', 'lg-opt', esc(g)); b.type = 'button'; b.onclick = function () { if (api.locked) return; picks[i] = gi; rbtn[i].forEach(function (x, k) { x.classList.toggle('sel', k === gi); }); api.onChange(); }; rbtn[i].push(b); row.appendChild(b); });
      host.appendChild(row);
    });
    api.ready = function () { return picks.every(function (p) { return p !== null; }); };
    api.answer = function () { return picks.slice(); };
    api.mark = function (ans) { var c = 0; a.items.forEach(function (it, i) { if (ans && ans[i] === it[1]) c++; }); return { m: c / a.items.length }; };
    api.reveal = function (ans) { a.items.forEach(function (it, i) { rbtn[i].forEach(function (b, k) { b.classList.remove('sel'); if (k === it[1]) b.classList.add('right'); else if (ans && ans[i] === k) b.classList.add('wrong'); }); }); };
  } else if (t === 'write') {
    host.appendChild(el('div', 'lg-q', md(a.q)));
    var ta = el('textarea', 'lg-input'); ta.rows = 3; ta.spellcheck = false; host.appendChild(ta);
    if (L.keys) { var kd2 = el('div', 'lg-keys'); L.keys.split('').forEach(function (ch) { var k = el('button', 'lg-key', ch); k.type = 'button'; k.onclick = function () { var s = ta.selectionStart || ta.value.length; ta.value = ta.value.slice(0, s) + ch + ta.value.slice(ta.selectionEnd || s); ta.focus(); ta.setSelectionRange(s + 1, s + 1); api.onChange(); }; kd2.appendChild(k); }); host.appendChild(kd2); }
    ta.oninput = function () { api.onChange(); };
    var checks = [], cbox = el('div');
    api.ready = function () { return ta.value.trim().length > 2; };
    api.answer = function () { return ta.value.trim(); };
    api.mark = function () { return { m: 1, self: true }; };
    api.lock = function () { ta.disabled = true; };
    api.reveal = function () {
      cbox.appendChild(el('div', 'lg-fb good', '<b>A model answer:</b><br>' + md(a.model)));
      (a.checks || []).forEach(function (c) { var lab = el('label'); lab.style.cssText = 'display:block;margin:6px 0;font-weight:700'; var cb = document.createElement('input'); cb.type = 'checkbox'; cb.style.marginRight = '8px'; lab.appendChild(cb); lab.appendChild(document.createTextNode(c)); cbox.appendChild(lab); });
      host.appendChild(cbox);
    };
  }
  api.onChange = function () {}; api.locked = false;
  var lock0 = api.lock; api.lockAll = function () { api.locked = true; lock0 && lock0(); };
  return api;
}
function correctText(a) {
  switch (a.type) {
    case 'choice': return a.opts[a.a];
    case 'type': return a.a[0] + (a.a.length > 1 ? ' (also: ' + a.a.slice(1).join(' / ') + ')' : '');
    case 'order': return a.words.join(' ');
    case 'match': return a.pairs.map(function (p) { return p[0] + ' = ' + p[1]; }).join('; ');
    case 'sort': return a.items.map(function (i) { return i[0] + ' = ' + a.groups[i[1]]; }).join('; ');
    default: return a.model || '';
  }
}
function answerText(a, ans) {
  if (ans == null || ans === '') return '(no answer)';
  switch (a.type) {
    case 'match': return a.pairs.map(function (p, i) { return p[0] + ' = ' + (ans[i] || '?'); }).join('; ');
    case 'sort': return a.items.map(function (it, i) { return it[0] + ' = ' + (ans[i] == null ? '?' : a.groups[ans[i]]); }).join('; ');
    default: return String(ans);
  }
}
function flatten(list) {
  var out = [];
  list.forEach(function (a) {
    if (a.type === 'read') a.items.forEach(function (x) { var c = {}; for (var k in x) c[k] = x[k]; c.passage = a.passage; c.topic = c.topic || a.topic; c.lesson = c.lesson || a.lesson; c.skill = c.skill || a.skill || 'Reading'; out.push(c); });
    else out.push(a);
  });
  return out;
}

/* ---------- screens ---------- */
var view = { name: 'home' };
function poppy(text) { var d = el('div', 'lg-poppy'); d.appendChild(el('div', 'lg-owl', '🦉')); d.appendChild(el('div', 'lg-bubble', md(text))); return d; }
function theme(lang) { var c = (LANGS[lang] || LANGS.french).color; root.style.setProperty('--lg-a', c[0]); root.style.setProperty('--lg-b', c[1]); }
function coursesFor(lang) { return (manifest.courses || []).filter(function (c) { return c.lang === lang; }).sort(function (a, b) { return a.level < b.level ? -1 : 1; }); }
function courseById(id) { return (manifest.courses || []).filter(function (c) { return c.id === id; })[0]; }
function doneCount(c) { return c.lessons.filter(function (l) { return S.lessons[l.id]; }).length; }
function nav(v) { playing = false; view = v; render(); window.scrollTo(0, 0); }

function render() {
  if (!root) return;
  clear(root); root.className = 'lang-library active lg';
  var back;
  if (!manifest) { root.appendChild(el('p', '', 'Loading...')); return; }
  if (view.name === 'home') {
    theme('latin');
    root.appendChild(btn('← Back', 'lg-back ghost', hide)).className = 'lg-back';
    root.appendChild(el('h2', '', 'Learning Languages with Poppy an Ulchabhán 🦉'));
    root.appendChild(poppy('Dia duit! I am **Poppy an Ulchabhán**. Pick a language. Every course has short reading and writing lessons, then a test with a full report.'));
    var g = el('div', 'lg-langs');
    Object.keys(LANGS).forEach(function (k) {
      var L = LANGS[k], cs = coursesFor(k), tot = 0, dn = 0;
      cs.forEach(function (c) { tot += c.lessons.length; dn += doneCount(c); });
      var b = el('button', 'lg-lang', '<span class="lg-flag">' + L.flag + '</span><b>' + L.name + (L.native ? ' (' + L.native + ')' : '') + '</b><small>' + (tot ? dn + ' of ' + tot + ' lessons' : 'Coming soon') + '</small><div class="lg-bar"><i style="width:' + pct(dn, tot) + '%"></i></div>');
      b.type = 'button'; b.style.setProperty('--lg-a', L.color[0]); b.style.setProperty('--lg-b', L.color[1]);
      if (tot) b.onclick = function () { nav({ name: 'lang', lang: k }); }; else b.style.opacity = '.6';
      g.appendChild(b);
    });
    root.appendChild(g);
    root.appendChild(shelf(globalCharms(), 'Poppy\'s special charms'));
  } else if (view.name === 'lang') {
    var L2 = LANGS[view.lang]; theme(view.lang);
    root.appendChild(btn('← All languages', '', function () { nav({ name: 'home' }); })).className = 'lg-back';
    root.appendChild(el('h2', '', L2.flag + ' ' + L2.name));
    var cs2 = coursesFor(view.lang);
    cs2.forEach(function (c, i) {
      var dn = doneCount(c), open = i === 0 || (S.exams[cs2[i - 1].id] || []).length > 0 || dn > 0;
      var card = el('div', 'lg-card', '<h3>' + esc(c.title) + ' <span class="lg-pill">' + c.level + '</span></h3><p style="margin:0 0 6px;font-weight:600">' + esc(c.blurb || '') + '</p><div class="lg-bar"><i style="width:' + pct(dn, c.lessons.length) + '%"></i></div><small style="font-weight:700;color:#6b7280">' + dn + ' of ' + c.lessons.length + ' lessons done' + ((S.exams[c.id] || []).length ? ' &bull; test taken' : '') + '</small><br>');
      if (open) card.appendChild(btn(dn ? 'Continue' : 'Start', '', function () { nav({ name: 'course', cid: c.id }); }));
      else card.appendChild(el('div', 'lg-fb near', '🔒 Take the ' + cs2[i - 1].level + ' test first to open this level.'));
      root.appendChild(card);
    });
    root.appendChild(shelf(langCharms(view.lang), L2.name + ' owl charms'));
  } else if (view.name === 'course') {
    var c2 = courseById(view.cid), L3 = LANGS[c2.lang]; theme(c2.lang);
    root.appendChild(btn('← ' + L3.name, '', function () { nav({ name: 'lang', lang: c2.lang }); })).className = 'lg-back';
    root.appendChild(el('h2', '', L3.flag + ' ' + c2.title));
    var dn2 = doneCount(c2);
    root.appendChild(poppy(dn2 === c2.lessons.length ? 'All lessons done! The test is open. Take your time and good luck.' : 'Do the lessons in order. Each takes about 5 to 10 minutes. The test opens when every lesson is finished.'));
    var pg = el('div', 'lg-prog', '<i style="width:' + pct(dn2, c2.lessons.length) + '%"></i>'); root.appendChild(pg);
    c2.lessons.forEach(function (l, i) {
      var d = S.lessons[l.id], unlocked = i === 0 || S.lessons[c2.lessons[i - 1].id] || d;
      var r = el('button', 'lg-row' + (d ? ' done' : '') + (unlocked ? '' : ' locked'), '<span class="n">' + (i + 1) + '</span><span class="t">' + esc(l.icon || '') + ' ' + esc(l.title) + '</span><span class="s">' + (d ? '★'.repeat(d.stars) : S.partial[l.id] ? '½ saved' : unlocked ? '▶' : '🔒') + '</span>');
      r.type = 'button'; if (unlocked) r.onclick = function () { startLesson(c2, i); };
      root.appendChild(r);
    });
    var ex = c2.exam, all = dn2 === c2.lessons.length, past = (S.exams[c2.id] || []).slice().sort(function (a, b) { return b.ts - a.ts; });
    var ec = el('div', 'lg-card', '<h3>📝 ' + esc(ex.title) + '</h3><p style="margin:0 0 8px;font-weight:600">' + ex.questions + ' questions, ' + ex.marks + ' marks, about ' + ex.mins + ' minutes. Reading and writing. You get a full report at the end and it is saved.</p>');
    if (all) ec.appendChild(btn(past.length ? 'Take the test again' : 'Start the test', '', function () { startExam(c2); }));
    else ec.appendChild(el('div', 'lg-fb near', '🔒 Finish all ' + c2.lessons.length + ' lessons to open the test (' + (c2.lessons.length - dn2) + ' to go).'));
    root.appendChild(ec);
    if (past.length) {
      var pc = el('div', 'lg-card', '<h3>📂 My saved reports</h3>');
      past.forEach(function (p) {
        var bd = band(pct(p.score, p.max), c2), dt = new Date(p.ts);
        var b = el('button', 'lg-row', '<span class="t">' + dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) + ' ' + dt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + '</span><span class="lg-pill">' + p.score + '/' + p.max + ' &bull; ' + bd.name + '</span>');
        b.type = 'button'; b.onclick = function () { nav({ name: 'report', cid: c2.id, ts: p.ts }); };
        pc.appendChild(b);
      });
      root.appendChild(pc);
    }
  } else if (view.name === 'report') {
    showReport(view.cid, view.ts);
  }
}

/* ---------- lesson player ---------- */
function startLesson(c, idx) {
  var meta = c.lessons[idx], L = LANGS[c.lang]; theme(c.lang); playing = true;
  clear(root); root.appendChild(el('p', '', 'Loading lesson...'));
  getJSON(c.id + '/' + meta.file).then(function (lesson) { playLesson(c, idx, lesson, L); }).catch(function () { clear(root); root.appendChild(el('div', 'lg-fb bad', 'This lesson could not load. Check your internet and try again.')); root.appendChild(btn('← Back', '', function () { nav({ name: 'course', cid: c.id }); })); });
}
function playLesson(c, idx, lesson, L) {
  var steps = [], i;
  (lesson.teach || []).forEach(function (t) { steps.push({ k: 'teach', t: t }); });
  if ((lesson.words || []).length) steps.push({ k: 'cards' });
  var queue = flatten(lesson.activities || []).map(function (a) { return { k: 'act', a: a }; });
  var half = Math.ceil(queue.length / 2), part2 = queue.slice(half); queue = queue.slice(0, half);
  var total = steps.length + queue.length + part2.length + 1, pos = 0, ok = 0, wr = 0, partNo = 1;
  var cardsSeen = false, streak = 0, halfSaid = false, wrongSaid = false;
  function frame(inner, title) {
    clear(root);
    root.appendChild(btn('← Leave lesson', '', function () { if (confirm('Leave this lesson? Progress is saved at the halfway point only, so anything before that will be lost.')) nav({ name: 'course', cid: c.id }); })).className = 'lg-back';
    root.appendChild(el('div', 'lg-prog', '<i style="width:' + Math.min(100, pct(pos, total)) + '%"></i>'));
    var card = el('div', 'lg-card'); if (title) card.appendChild(el('h3', '', title)); card.appendChild(inner); root.appendChild(card); window.scrollTo(0, 0);
    return card;
  }
  function next() { pos++; run(); }
  function run() {
    if (steps.length) { var s = steps.shift(); if (s.k === 'teach') return doTeach(s.t); return doCards(); }
    if (queue.length) return doAct(queue.shift());
    if (part2.length) return doBreak();
    return finish();
  }
  function doBreak() {
    recordPartial(meta(), ok, wr);
    clear(root);
    root.appendChild(el('div', 'lg-prog', '<i style="width:50%"></i>'));
    var card = el('div', 'lg-card'); card.appendChild(el('div', 'lg-big', '🌓 Halfway!'));
    card.appendChild(poppy('Part 1 is done and your progress is **saved**, on this device and your other one. Carry on now or come back later. I will keep your place.'));
    card.appendChild(btn('Carry on to Part 2 ▶', '', function () { queue = part2; part2 = []; partNo = 2; run(); }));
    card.appendChild(btn('Save and finish later', 'ghost', function () { nav({ name: 'course', cid: c.id }); }));
    root.appendChild(card); window.scrollTo(0, 0);
  }
  function resume() {
    var sv = S.partial[meta()]; steps = []; ok = sv.ok; wr = sv.wr; queue = part2; part2 = []; partNo = 2; pos = total - queue.length - 1; run();
  }
  function doIntro() {
    clear(root);
    root.appendChild(btn('← Back', '', function () { nav({ name: 'course', cid: c.id }); })).className = 'lg-back';
    root.appendChild(el('h2', '', esc(lesson.icon || '') + ' Lesson ' + (idx + 1) + ': ' + esc(lesson.title)));
    root.appendChild(poppy(lesson.intro || ('Today: ' + lesson.title + '.')));
    var card = el('div', 'lg-card'); card.appendChild(el('p', '', '<b>You will learn:</b> ' + md(lesson.goal || '')));
    var sv = S.partial[meta()];
    if (sv && (c.lessons[idx].id) && part2.length) { card.appendChild(el('div', 'lg-fb near', '🌓 You have Part 1 saved. You can carry on with Part 2.')); card.appendChild(btn('Resume at Part 2 ▶', '', resume)); card.appendChild(btn('Start again', 'ghost', run)); }
    else card.appendChild(btn('Start the lesson ▶', '', run));
    root.appendChild(card);
  }
  function doTeach(t) {
    var d = el('div'); d.appendChild(el('p', '', md(t.text || '')));
    if (t.table) { var tb = '<table class="lg-table"><tr>' + t.table.head.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr>' + t.table.rows.map(function (r) { return '<tr>' + r.map(function (x) { return '<td>' + md(x) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table>'; d.appendChild(el('div', '', tb)); }
    if (t.tip) d.appendChild(poppy(t.tip));
    d.appendChild(btn('Next ▶', '', next));
    frame(d, t.heading);
  }
  function doCards() {
    var words = shuffle(lesson.words), n = 0, flipped = false, again = [], d = el('div');
    function show() {
      clear(d);
      if (n >= words.length) { if (again.length) { words = shuffle(again); again = []; n = 0; } else { return next(); } }
      var w = words[n]; flipped = false;
      d.appendChild(el('p', '', '<small style="font-weight:700;color:#6b7280">Card ' + (n + 1) + ' of ' + words.length + '. Tap the card to flip it.</small>'));
      var f = el('div', 'lg-flash', md(w.t)); f.onclick = function () { flipped = !flipped; f.className = 'lg-flash' + (flipped ? ' back' : ''); f.innerHTML = md(flipped ? w.en : w.t); row.hidden = !flipped; };
      d.appendChild(f);
      var row = el('div'); row.hidden = true;
      row.appendChild(btn('I know it ✓', '', function () { n++; show(); }));
      row.appendChild(btn('Practise again ↻', 'ghost', function () { again.push(w); n++; show(); }));
      d.appendChild(row);
    }
    var card = frame(d, 'Key words'); show();
  }
  function doAct(item) {
    var a = item.a, host = el('div'), api = buildActivity(a, L, 'lesson', host), checked = false;
    var fbHost = el('div'), act = el('div');
    var go = btn('Check', '', null); go.disabled = true;
    api.onChange = function () { if (!checked) go.disabled = !api.ready(); };
    api.onEnter = function () { go.click(); };
    go.onclick = function () {
      if (!checked) {
        checked = true; api.lockAll(); var ans = api.answer(), r = api.mark(ans);
        if (api.reveal) api.reveal(ans);
        var good = r.m >= 0.5 || r.self;
        if (!item.again) { if (good) ok++; else wr++; }
        if (good && !item.again) { streak++; if (NUDGE[streak]) toast(pick(NUDGE[streak])); }
        else if (good && item.again) { toast(pick(NUDGE_RETRY)); }
        else if (!good) { streak = 0; if (!item.again && !wrongSaid) { wrongSaid = true; toast(pick(NUDGE_WRONG)); } }
        if (!halfSaid && pos >= total / 2) { halfSaid = true; setTimeout(function () { toast('Halfway there! Keep going.'); }, 3600); }
        var cls = r.m === 1 || r.self ? 'good' : r.m >= 0.5 ? 'near' : 'bad', msg;
        if (r.self) msg = '👏 Compare yours with the model. Tick what you included.';
        else if (r.m === 1) msg = '✅ ' + pick(CHEER);
        else if (r.near) msg = '🟡 Nearly! Check the accents and capital letters. It is written: <b>' + esc(a.a ? a.a[0] : correctText(a)) + '</b>';
        else if (a.type === 'match' || a.type === 'sort') msg = '❌ ' + (r.m > 0 ? 'Some were right. ' : '') + 'The marked ones need another look. Correct answers: ' + esc(correctText(a));
        else msg = '❌ ' + pick(TRY) + '<br><b>' + esc(correctText(a)) + '</b>';
        if (a.why) msg += '<br>' + md(a.why);
        if (!good && !item.again) { queue.push({ k: 'act', a: a, again: true }); total++; msg += '<br>🔁 We will try this one again at the end.'; }
        fbHost.appendChild(el('div', 'lg-fb ' + cls, msg));
        go.textContent = 'Continue ▶'; go.disabled = false;
      } else next();
    };
    var lab = item.again ? '<small style="font-weight:800;color:#b45309">🔁 Second try</small>' : '<small style="font-weight:800;color:#6b7280">Part ' + partNo + ' of 2 &bull; ' + (a.type === 'type' || a.type === 'order' || a.type === 'write' ? '✍️ Writing' : '👀 Reading') + '</small>';
    var wrap = el('div'); wrap.appendChild(el('div', '', lab)); wrap.appendChild(host); wrap.appendChild(fbHost); act.appendChild(go); wrap.appendChild(act);
    frame(wrap);
  }
  function finish() {
    var tot = ok + wr, acc = tot ? ok / tot : 1, stars = acc >= 0.9 ? 3 : acc >= 0.7 ? 2 : 1;
    var had = earnedIds(); recordLesson(meta(), stars, ok, wr); delete S.partial[meta()]; saveState(); var won = newCharms(had);
    var d = el('div'); d.appendChild(el('div', 'lg-stars', '★'.repeat(stars) + '☆'.repeat(3 - stars)));
    d.appendChild(el('div', 'lg-big', 'Lesson complete!'));
    d.appendChild(poppy(lesson.recap ? 'Today you learned: ' + lesson.recap : 'Well done!'));
    var ncb = newCharmBox(won); if (ncb) { d.appendChild(ncb); setTimeout(function () { toast('New owl charm: ' + won[0].name, won[0].icon); }, 400); }
    d.appendChild(el('p', '', '<b>First time right:</b> ' + ok + ' of ' + tot));
    var nxt = c.lessons[idx + 1];
    if (nxt) d.appendChild(btn('Next lesson ▶', '', function () { startLesson(c, idx + 1); }));
    else d.appendChild(btn('All lessons done! Go to the test', '', function () { nav({ name: 'course', cid: c.id }); }));
    d.appendChild(btn('Back to the course', 'ghost', function () { nav({ name: 'course', cid: c.id }); }));
    pos = total; frame(d);
  }
  function meta() { return c.lessons[idx].id; }
  doIntro();
}

/* ---------- exam ---------- */
function band(p, c) {
  var pass = (c && c.exam && c.exam.pass) || 50;
  if (p >= 85) return { name: 'Distinction', icon: '🏆' };
  if (p >= 70) return { name: 'Merit', icon: '🥈' };
  if (p >= pass) return { name: 'Pass', icon: '✅' };
  return { name: 'Keep practising', icon: '🌱' };
}
function startExam(c) {
  theme(c.lang); playing = true; clear(root); root.appendChild(el('p', '', 'Loading the test...'));
  getJSON(c.id + '/exam.json').then(function (exam) { playExam(c, exam); }).catch(function () { clear(root); root.appendChild(el('div', 'lg-fb bad', 'The test could not load. Check your internet and try again.')); root.appendChild(btn('← Back', '', function () { nav({ name: 'course', cid: c.id }); })); });
}
function examQs(exam) {
  var out = [];
  exam.sections.forEach(function (s) { flatten(s.items).forEach(function (a) { var c = {}; for (var k in a) c[k] = a[k]; c.section = s.title; c.sectionNote = s.note; c.skill = c.skill || typeSkill(a); out.push(c); }); });
  return out;
}
function playExam(c, exam) {
  var L = LANGS[c.lang], qs = examQs(exam), i = 0, answers = [], marks = [], t0 = Date.now();
  function intro() {
    clear(root);
    root.appendChild(btn('← Back', '', function () { nav({ name: 'course', cid: c.id }); })).className = 'lg-back';
    root.appendChild(el('h2', '', '📝 ' + esc(exam.title)));
    root.appendChild(poppy('This is a proper test. You will not see if each answer is right until the end, and you cannot go back. Do your best. You will get a full report that is saved.'));
    var card = el('div', 'lg-card', '<p><b>' + qs.length + ' questions</b>, ' + qs.length + ' marks. Reading and writing only.</p><p>For typed answers, accents and capital letters count: a missing accent earns half a mark.</p><p>Tap <b>Skip</b> if you do not know. A skipped question scores 0.</p>');
    card.appendChild(btn('Begin ▶', '', ask)); root.appendChild(card);
  }
  function ask() {
    if (i >= qs.length) return done();
    var a = qs[i], host = el('div'), api = buildActivity(a, L, 'exam', host);
    clear(root);
    root.appendChild(el('div', 'lg-prog', '<i style="width:' + pct(i, qs.length) + '%"></i>'));
    var card = el('div', 'lg-card');
    card.appendChild(el('small', '', '<b style="color:#6b7280">Question ' + (i + 1) + ' of ' + qs.length + ' &bull; ' + esc(a.section || '') + '</b>'));
    if (i === 0 || qs[i - 1].section !== a.section) if (a.sectionNote) card.appendChild(el('div', 'lg-fb near', md(a.sectionNote)));
    card.appendChild(host);
    var go = btn(i === qs.length - 1 ? 'Finish ✓' : 'Next ▶', '', function () { api.lockAll(); var ans = api.answer(), r = api.mark(ans); answers.push(ans); marks.push(r.m); i++; ask(); });
    go.disabled = true; api.onChange = function () { go.disabled = !api.ready(); }; api.onEnter = function () { go.click(); };
    var skip = btn('Skip', 'ghost small', function () { answers.push(null); marks.push(0); i++; ask(); });
    card.appendChild(go); card.appendChild(skip); root.appendChild(card); window.scrollTo(0, 0);
  }
  function done() {
    var score = marks.reduce(function (x, y) { return x + y; }, 0);
    var rec = { cid: c.id, ts: Date.now(), secs: Math.round((Date.now() - t0) / 1000), ver: String(exam.version || 1), marks: marks, answers: answers, score: score, max: qs.length };
    var had = earnedIds(); recordExam(rec); pendingCharms = newCharms(had); nav({ name: 'report', cid: c.id, ts: rec.ts });
  }
  intro();
}

/* ---------- report ---------- */
function showReport(cid, ts) {
  var c = courseById(cid), rec = (S.exams[cid] || []).filter(function (r) { return r.ts === ts; })[0];
  theme(c.lang); clear(root); root.appendChild(el('p', '', 'Building your report...'));
  getJSON(cid + '/exam.json').then(function (exam) { drawReport(c, exam, rec); }).catch(function () {
    clear(root); root.appendChild(el('div', 'lg-fb bad', 'The report could not load. Check your internet and try again.')); root.appendChild(btn('← Back', '', function () { nav({ name: 'course', cid: cid }); }));
  });
}
function lessonTitle(c, n) { var l = c.lessons[n - 1]; return l ? 'Lesson ' + n + ': ' + l.title : 'Lesson ' + n; }
function drawReport(c, exam, rec) {
  var L = LANGS[c.lang], qs = examQs(exam), p = pct(rec.score, rec.max), bd = band(p, c);
  clear(root); var R = el('div', 'lg-report'); root.appendChild(R);
  var top = el('div', 'lg-noprint'); top.appendChild(btn('← Back to the course', '', function () { nav({ name: 'course', cid: c.id }); })).className = 'lg-back'; R.appendChild(top);
  R.appendChild(el('h2', '', L.flag + ' ' + esc(exam.title) + ': report'));
  var dt = new Date(rec.ts);
  var head = el('div', 'lg-card');
  var ncb = newCharmBox(pendingCharms); pendingCharms = []; if (ncb) { head.appendChild(ncb); setTimeout(function () { toast('New owl charm: ' + (ncb.querySelector('b + .lg-nc b') || ncb.querySelector('.lg-nc b')).textContent); }, 500); }
  head.appendChild(el('div', 'lg-big', rec.score + ' / ' + rec.max + ' (' + p + '%)'));
  head.appendChild(el('div', 'lg-stars', bd.icon));
  head.appendChild(el('p', '', '<b style="display:block;text-align:center;font-size:1.3rem">' + bd.name + '</b><span style="display:block;text-align:center;font-weight:600;color:#6b7280">' + dt.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + ' &bull; ' + Math.max(1, Math.round(rec.secs / 60)) + ' min</span>'));
  var mismatch = String(exam.version || 1) !== String(rec.ver) || qs.length !== rec.marks.length;
  var lvl = c.level, say = p >= 85 ? 'This is a strong ' + lvl + ' result. You are reading and writing securely at ' + lvl + ' level.' : p >= 70 ? 'A good ' + lvl + ' result. Most of the ' + lvl + ' reading and writing is secure, with a few gaps to close.' : bd.name === 'Pass' ? 'You have passed. You are working towards secure ' + lvl + ' reading and writing. Revisit the lessons below, then try again to improve.' : 'Not at ' + lvl + ' standard yet, and that is fine. Revisit the lessons listed below, then take the test again. Each attempt is saved so you can see your progress.';
  head.appendChild(poppy(say));
  head.appendChild(el('small', '', '<i style="color:#6b7280">This is a practice test inside this app. It is not an official CEFR certificate.</i>'));
  R.appendChild(head);
  if (mismatch) { R.appendChild(el('div', 'lg-fb near', 'The test has been updated since this attempt, so only your total is shown for this older report.')); return; }
  // by skill
  var sk = {}, tp = {}, near = 0, near_list = [];
  qs.forEach(function (q, i) {
    var m = rec.marks[i]; sk[q.skill] = sk[q.skill] || { g: 0, t: 0 }; sk[q.skill].g += m; sk[q.skill].t += 1;
    var tpc = q.topic || 'General'; tp[tpc] = tp[tpc] || { g: 0, t: 0, lessons: {}, bad: 0 }; tp[tpc].g += m; tp[tpc].t += 1; if (q.lesson) tp[tpc].lessons[q.lesson] = 1; if (m < 1) tp[tpc].bad++;
    if (m === 0.5) { near++; near_list.push(i); }
  });
  var sc = el('div', 'lg-card', '<h3>Reading and writing</h3>');
  Object.keys(sk).forEach(function (k) { var s = sk[k], pp = pct(s.g, s.t); sc.appendChild(el('div', '', '<b>' + (k === 'Writing' ? '✍️ ' : '👀 ') + k + '</b>: ' + s.g + ' / ' + s.t + ' (' + pp + '%)<div class="lg-bar"><i style="width:' + pp + '%"></i></div>')); });
  var rw = sk.Reading ? pct(sk.Reading.g, sk.Reading.t) : null, ww = sk.Writing ? pct(sk.Writing.g, sk.Writing.t) : null;
  if (rw !== null && ww !== null) sc.appendChild(el('p', '', rw - ww >= 15 ? 'Your reading is stronger than your writing. Typing answers from memory is the skill to work on: read the word, write it, then cover it and write it again.' : ww - rw >= 15 ? 'Your writing is stronger than your reading. Read the short passages again slowly and look for words you already know.' : 'Your reading and writing are in step with each other. Keep both going.'));
  R.appendChild(sc);
  // by topic
  var tc = el('div', 'lg-card', '<h3>Topic by topic</h3><table class="lg-tw"></table>'), tb = tc.querySelector('table'), weak = [];
  Object.keys(tp).forEach(function (k) {
    var t = tp[k], pp = pct(t.g, t.t), st = pp >= 80 ? ['Secure', 'good'] : pp >= 50 ? ['Developing', 'near'] : ['Needs work', 'bad'];
    if (pp < 80) weak.push({ k: k, pp: pp, lessons: Object.keys(t.lessons).map(Number) });
    var tr = el('tr', '', '<td class="bw">' + esc(k) + '</td><td><div class="lg-bar"><i style="width:' + pp + '%"></i></div></td><td>' + t.g + '/' + t.t + ' <span class="lg-tag ' + st[1] + '">' + st[0] + '</span></td>'); tb.appendChild(tr);
  });
  R.appendChild(tc);
  // spelling
  if (near) { R.appendChild(el('div', 'lg-card', '<h3>Accents and spelling</h3><p>' + near + ' answer' + (near > 1 ? 's' : '') + ' had the right word but a missing accent, letter case or tiny slip. Each earned half a mark. Questions: ' + near_list.map(function (i) { return i + 1; }).join(', ') + '. Writing the accents is part of the spelling, so use the accent buttons under the box when you practise.</p>')); }
  // next steps
  var ns = el('div', 'lg-card', '<h3>What to do next</h3>');
  if (!weak.length) ns.appendChild(el('p', '', 'Every topic is secure. ' + (c.level === 'A1' ? 'You are ready for the A2 course.' : 'You have completed this course. Well done!') + ' To keep the words fresh, replay a lesson or two each week.'));
  else {
    weak.sort(function (a, b) { return a.pp - b.pp; });
    ns.appendChild(el('p', '', 'Start with the topics at the top of this list, then retake the test:'));
    weak.forEach(function (w) {
      var d = el('div', 'lg-rev ' + (w.pp < 50 ? 'bad' : 'near'), '<b>' + esc(w.k) + '</b> (' + w.pp + '%)');
      w.lessons.forEach(function (n) { if (c.lessons[n - 1]) d.appendChild(btn('Replay ' + lessonTitle(c, n), 'small ghost lg-noprint', function () { startLesson(c, n - 1); })); });
      ns.appendChild(d);
    });
  }
  R.appendChild(ns);
  // question review
  var rv = el('div', 'lg-card'); rv.appendChild(el('h3', '', 'Every question'));
  var only = false, list = el('div'), tg = btn('Show only the ones to review', 'ghost small lg-noprint', function () { only = !only; tg.textContent = only ? 'Show every question' : 'Show only the ones to review'; paint(); });
  rv.appendChild(tg); rv.appendChild(list);
  function paint() {
    clear(list);
    qs.forEach(function (q, i) {
      var m = rec.marks[i]; if (only && m === 1) return;
      var cls = m === 1 ? 'good' : m > 0 ? 'near' : 'bad', tag = m === 1 ? 'Correct' : m >= 0.5 && q.type !== 'match' && q.type !== 'sort' ? 'Half mark' : m > 0 ? 'Part marks' : 'Incorrect';
      var qt = q.type === 'order' ? q.q + ' (words: ' + q.words.concat(q.extra || []).join(' | ') + ')' : (q.q || '');
      var h = '<b>Q' + (i + 1) + '.</b> ' + md(qt) + ' <span class="lg-tag ' + cls + '">' + tag + ' (' + m + '/1)</span>';
      if (q.passage) h = '<small>' + md(q.passage) + '</small>' + h;
      h += '<small>Your answer: ' + esc(answerText(q, rec.answers[i])) + '</small>';
      if (m < 1) h += '<small style="color:#166534">Correct answer: ' + esc(correctText(q)) + '</small>';
      if (q.why) h += '<small style="color:#312e81">Why: ' + md(q.why) + '</small>';
      if (m < 1 && q.lesson && c.lessons[q.lesson - 1]) h += '<small>Revisit: ' + esc(lessonTitle(c, q.lesson)) + '</small>';
      list.appendChild(el('div', 'lg-rev ' + cls, h));
    });
    if (!list.firstChild) list.appendChild(el('p', '', 'Nothing to review. Full marks!'));
  }
  paint(); R.appendChild(rv);
  var bot = el('div', 'lg-noprint'); bot.appendChild(btn('Print or save as PDF', 'ghost', function () { window.print(); })); bot.appendChild(btn('Back to the course', '', function () { nav({ name: 'course', cid: c.id }); })); R.appendChild(bot);
}

/* ---------- entry points ---------- */
function hide() { root.className = 'lang-library'; if (typeof showChooser === 'function') showChooser(); }
window.showLanguages = function () {
  ['chooser', 'main'].forEach(function (id) { var e = document.getElementById(id); if (e) e.style.display = 'none'; });
  [['results-dashboard', 'results-dashboard'], ['dice-game', 'dice-game'], ['lesson-viewer', 'lesson-viewer'], ['lessons-library', 'lessons-library'], ['deep-library', 'deep-library']].forEach(function (p) { var e = document.getElementById(p[0]); if (e) e.className = p[1]; });
  if (!root) { root = document.createElement('div'); root.id = 'lang-library'; document.getElementById('app').appendChild(root); }
  root.className = 'lang-library active lg';
  view = { name: 'home' };
  if (!manifest) { render(); getJSON('manifest.json').then(function (m) { manifest = m; render(); mergeRemote(); }).catch(function () { clear(root); root.appendChild(el('div', 'lg-fb bad', 'Languages could not load. Check your internet and try again.')); root.appendChild(btn('← Back', '', hide)); }); }
  else { render(); mergeRemote(); }
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
};
window.langUpdateBanner = function () {
  var b = document.getElementById('lang-main-btn'); if (b) b.style.display = released() ? '' : 'none';
  if (root) root.className = 'lang-library';
};
var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
window.langUpdateBanner();
})();
