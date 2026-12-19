/* 本地数据层：localStorage 持久化 + 简化版 SM-2 间隔重复 */
(function (global) {
  'use strict';
  var KEY = 'n2study.v1';
  var DAY = 86400000;

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dayKey(ts) { var d = new Date(ts); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function startOfDay(ts) { var d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function endOfDay(ts) { var d = new Date(ts); d.setHours(23, 59, 59, 999); return d.getTime(); }

  function defaults() {
    return {
      v: 1,
      settings: { dailyNew: 15, dailyGoal: 30, showKana: true, autoSpeak: false },
      cards: {},      // 单词 id -> { i 间隔天数, e 难度系数, d 下次复习时间, r 连续答对, l 遗忘次数, f 首次学习时间, n 学习次数, t 最近评分时间 }
      grammar: {},    // 语法 id -> { s: 1 需复习 | 2 已掌握, t }
      wrong: {},      // id -> { n 错误次数, t 最近错误时间 }
      log: {},        // 'YYYY-MM-DD' -> { s 学习张数, c 认识张数, q 测验题数, qc 测验答对 }
      read: {},       // id -> { best 最好分, last 最近分, pass 是否达到85分, tries 次数, t 时间 }
      custom: [],     // 自建词条
      streak: { last: '', count: 0 },
      createdAt: Date.now()
    };
  }

  function merge(base, p) {
    var out = base;
    if (p.settings && typeof p.settings === 'object') {
      for (var k in p.settings) { if (Object.prototype.hasOwnProperty.call(p.settings, k)) out.settings[k] = p.settings[k]; }
    }
    ['cards', 'grammar', 'wrong', 'log', 'read'].forEach(function (key) { if (p[key] && typeof p[key] === 'object') out[key] = p[key]; });
    if (Array.isArray(p.custom)) out.custom = p.custom;
    if (p.streak && typeof p.streak === 'object') out.streak = { last: p.streak.last || '', count: p.streak.count || 0 };
    if (p.createdAt) out.createdAt = p.createdAt;
    return out;
  }

  var sandbox = false;
  var state = load();
  var _words = null, _wordMap = null;

  function load() {
    var s = defaults();
    try {
      var raw = global.localStorage.getItem(KEY);
      if (raw) { var p = JSON.parse(raw); if (p && typeof p === 'object' && p.v === 1) s = merge(s, p); }
    } catch (e) { /* 存储损坏或不可用时退回默认值 */ }
    return s;
  }
  function save() {
    if (sandbox) return;
    try { global.localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { if (global.N2Toast) global.N2Toast('保存失败：浏览器存储不可用或已满'); }
  }

  var builtin = (global.N2_VOCAB || []).map(function (a, i) {
    return { id: 'v' + (i + 1), no: a[0] == null ? '' : String(a[0]), k: a[1], r: a[2] || '', m: a[3], p: a[4] || '', e: a[5] || '', z: a[6] || '', custom: false };
  });
  var grammar = (global.N2_GRAMMAR || []).map(function (a, i) {
    return { id: 'g' + (i + 1), g: a[0], c: a[1] || '', m: a[2], e: a[3] || '', z: a[4] || '', n: a[5] || '' };
  });

  function words() {
    if (!_words) {
      _words = builtin.concat(state.custom.map(function (c) {
        return { id: c.id, no: '', k: c.k, r: c.r || '', m: c.m, p: c.p || '', e: c.e || '', z: c.z || '', custom: true };
      }));
      _wordMap = {};
      _words.forEach(function (w) { _wordMap[w.id] = w; });
    }
    return _words;
  }
  function word(id) { words(); return _wordMap[id] || null; }

  // ---- 间隔重复 ----
  // rating: 0 不会 / 1 模糊 / 2 认识 / 3 简单
  function nextInterval(c, rating) {
    if (rating === 0) return 0;
    if (rating === 1) return c.i === 0 ? 1 : Math.max(1, Math.round(c.i * 1.2));
    if (rating === 2) return c.i === 0 ? 2 : c.i === 1 ? 4 : Math.round(c.i * c.e);
    return c.i === 0 ? 3 : c.i === 1 ? 6 : Math.round(c.i * c.e * 1.3);
  }
  function preview(id, rating) {
    var c = state.cards[id] || { i: 0, e: 2.5 };
    return nextInterval(c, rating);
  }
  function logStudy(now, good) {
    var k = dayKey(now);
    var l = state.log[k] || { s: 0, c: 0, q: 0, qc: 0 };
    l.s += 1; if (good) l.c += 1;
    state.log[k] = l;
  }
  function touchStreak(now) {
    var k = dayKey(now), y = dayKey(now - DAY);
    if (state.streak.last === k) return;
    state.streak.count = state.streak.last === y ? state.streak.count + 1 : 1;
    state.streak.last = k;
  }
  function rate(id, rating, now) {
    now = now || Date.now();
    var c = state.cards[id] || { i: 0, e: 2.5, d: 0, r: 0, l: 0, f: now, n: 0 };
    if (!c.f) c.f = now;
    var iv = nextInterval(c, rating);
    if (rating === 0) { c.e = Math.max(1.3, c.e - 0.2); c.r = 0; c.l = (c.l || 0) + 1; }
    else if (rating === 1) { c.e = Math.max(1.3, c.e - 0.15); c.r += 1; }
    else if (rating === 2) { c.r += 1; }
    else { c.e = Math.min(3.0, c.e + 0.15); c.r += 1; }
    c.i = iv;
    c.d = iv === 0 ? now : startOfDay(now) + iv * DAY;
    c.n = (c.n || 0) + 1;
    c.t = now;
    state.cards[id] = c;
    logStudy(now, rating >= 2);
    touchStreak(now);
    save();
  }

  function due(now) {
    now = now || Date.now();
    var end = endOfDay(now), ids = [];
    for (var id in state.cards) {
      var c = state.cards[id];
      if (c && c.d && c.d <= end && word(id)) ids.push(id);
    }
    ids.sort(function (a, b) { return state.cards[a].d - state.cards[b].d; });
    return ids;
  }
  function fresh() {
    var ids = [];
    words().forEach(function (w) { if (!state.cards[w.id]) ids.push(w.id); });
    return ids;
  }
  function newToday(now) {
    now = now || Date.now();
    var s = startOfDay(now), n = 0;
    for (var id in state.cards) { var c = state.cards[id]; if (c && c.f && startOfDay(c.f) === s) n++; }
    return n;
  }
  function newQuotaLeft(now) { return Math.max(0, state.settings.dailyNew - newToday(now)); }

  // ---- 错题本 ----
  function addWrong(id, now) {
    now = now || Date.now();
    var w = state.wrong[id] || { n: 0, t: 0 };
    w.n += 1; w.t = now;
    state.wrong[id] = w;
    var c = state.cards[id];
    if (c) { if (c.d > now) { c.i = Math.max(1, Math.round(c.i * 0.5)); c.d = now; } }
    else if (word(id)) { state.cards[id] = { i: 0, e: 2.5, d: now, r: 0, l: 0, f: now, n: 0 }; }
  }
  function removeWrong(id) { delete state.wrong[id]; save(); }
  function clearWrong() { state.wrong = {}; save(); }
  function wrongList() {
    var out = [];
    for (var id in state.wrong) {
      var w = word(id);
      if (w) out.push({ id: id, k: w.k, r: w.r, m: w.m, n: state.wrong[id].n || 1, t: state.wrong[id].t || 0 });
    }
    out.sort(function (a, b) { return b.t - a.t; });
    return out;
  }

  // ---- 测验 ----
  function quizResult(ids, wrongIds, now) {
    now = now || Date.now();
    var k = dayKey(now);
    var l = state.log[k] || { s: 0, c: 0, q: 0, qc: 0 };
    l.q += ids.length; l.qc += ids.length - wrongIds.length;
    state.log[k] = l;
    wrongIds.forEach(function (id) { addWrong(id, now); });
    touchStreak(now);
    save();
  }

  // ---- 语法标记 ----
  function setGrammar(id, status) {
    if (!status) delete state.grammar[id];
    else state.grammar[id] = { s: status, t: Date.now() };
    save();
  }
  function grammarStates() {
    var m = {};
    for (var id in state.grammar) m[id] = state.grammar[id].s;
    return m;
  }

  // ---- 设置与统计 ----
  function setSetting(key, value) { state.settings[key] = value; save(); }

  function stats(now) {
    now = now || Date.now();
    var total = words().length, learned = 0, mastered = 0;
    words().forEach(function (w) { var c = state.cards[w.id]; if (c) { learned++; if (c.i >= 14) mastered++; } });
    var today = state.log[dayKey(now)] || { s: 0, c: 0, q: 0, qc: 0 };
    var sumS = 0, sumC = 0, sumQ = 0, sumQC = 0, days = 0;
    for (var k in state.log) {
      var l = state.log[k];
      if (!l) continue;
      days++; sumS += l.s || 0; sumC += l.c || 0; sumQ += l.q || 0; sumQC += l.qc || 0;
    }
    var last7 = [];
    for (var i = 6; i >= 0; i--) {
      var d = new Date(startOfDay(now) - i * DAY);
      var key = dayKey(d.getTime());
      var l2 = state.log[key];
      last7.push({ key: key, label: '日一二三四五六'.charAt(d.getDay()), s: l2 ? (l2.s || 0) : 0, isToday: i === 0 });
    }
    var gs = grammarStates(), gKnown = 0, gReview = 0;
    for (var gid in gs) { if (gs[gid] === 2) gKnown++; else if (gs[gid] === 1) gReview++; }
    return {
      total: total, learned: learned, mastered: mastered, learning: learned - mastered, fresh: total - learned,
      due: due(now).length, wrong: wrongList().length,
      todayStudied: today.s || 0, todayCorrect: today.c || 0,
      goal: state.settings.dailyGoal, streak: state.streak.count, days: days,
      accuracy: sumS ? Math.round(sumC / sumS * 100) : null,
      quizAccuracy: sumQ ? Math.round(sumQC / sumQ * 100) : null,
      last7: last7, settings: state.settings,
      grammarTotal: grammar.length, grammarKnown: gKnown, grammarReview: gReview,
      customCount: state.custom.length, builtinCount: builtin.length
    };
  }

  // ---- 备份与导入 ----
  function exportJSON() { return JSON.stringify(state); }
  function importJSON(text) {
    var p = JSON.parse(text);
    if (!p || typeof p !== 'object' || p.v !== 1) throw new Error('备份文件格式不正确');
    state = merge(defaults(), p);
    _words = null;
    save();
    return true;
  }
  function reset() { state = defaults(); _words = null; save(); }

  function readScore(id) { return state.read[id] || null; }
  function setReadScore(id, score) {
    var r = state.read[id] || { best: 0, last: 0, pass: false, tries: 0, t: 0 };
    r.last = score;
    r.tries += 1;
    if (score > r.best) r.best = score;
    r.pass = r.best >= 85;
    r.t = Date.now();
    state.read[id] = r;
    save();
    return r;
  }

  function parseWordList(text) {
    var out = [];
    String(text || '').split('\n').forEach(function (raw) {
      var line = raw.split(String.fromCharCode(13)).join('').trim();
      if (!line || line.charAt(0) === '#') return;
      var parts = line.indexOf('\t') >= 0 ? line.split('\t') : line.split(/[，,]/);
      parts = parts.map(function (s) { return s.trim(); });
      if (parts.length < 2) return;
      var w = parts.length === 2 ? { k: parts[0], r: '', m: parts[1] } : { k: parts[0], r: parts[1], m: parts[2], e: parts[3] || '', z: parts[4] || '' };
      if (!w.k || !w.m) return;
      out.push(w);
    });
    return out;
  }
  function addCustom(list) {
    var added = 0, skipped = 0, seen = {};
    words().forEach(function (w) { seen[w.k + '|' + w.r] = 1; });
    list.forEach(function (w) {
      var key = w.k + '|' + (w.r || '');
      if (seen[key]) { skipped++; return; }
      seen[key] = 1;
      state.custom.push({
        id: 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36),
        k: w.k, r: w.r || '', m: w.m, p: w.p || '', e: w.e || '', z: w.z || ''
      });
      added++;
    });
    _words = null;
    if (added) save();
    return { added: added, skipped: skipped };
  }
  function removeCustom(id) {
    state.custom = state.custom.filter(function (c) { return c.id !== id; });
    delete state.cards[id];
    delete state.wrong[id];
    _words = null;
    save();
  }

  // 从文本导入词表：返回新增、重复跳过、格式不对的行数
  function importWords(text) {
    var lines = String(text || '').split('\n').map(function (raw) {
      var line = raw.split(String.fromCharCode(13)).join('').trim();
      return (!line || line.charAt(0) === '#') ? '' : line;
    }).filter(function (line) { return !!line; });
    var valid = parseWordList(text);
    var res = addCustom(valid);
    res.invalid = lines.length - valid.length;
    return res;
  }

  // 自检用：在临时数据上跑逻辑，不写入本机存储
  function withSandbox(fn) {
    var backup = state;
    sandbox = true;
    state = defaults();
    _words = null;
    try { return fn(); } finally { state = backup; sandbox = false; _words = null; }
  }

  global.N2Store = {
    words: words, word: word,
    grammar: function () { return grammar; }, grammarStates: grammarStates, setGrammar: setGrammar,
    settings: function () { return state.settings; }, setSetting: setSetting,
    card: function (id) { return state.cards[id] || null; },
    rate: rate, preview: preview, due: due, fresh: fresh, newToday: newToday, newQuotaLeft: newQuotaLeft,
    addWrong: addWrong, removeWrong: removeWrong, clearWrong: clearWrong, wrongList: wrongList,
    isWrong: function (id) { return !!state.wrong[id]; },
    quizResult: quizResult, stats: stats,
    readScore: readScore, setReadScore: setReadScore,
    exportJSON: exportJSON, importJSON: importJSON, reset: reset,
    parseWordList: parseWordList, importWords: importWords, addCustom: addCustom, removeCustom: removeCustom,
    withSandbox: withSandbox
  };
})(window);
