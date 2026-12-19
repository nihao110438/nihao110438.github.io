/* 界面层：路由、五个主页面、弹层、朗读与自检 */
(function () {
  'use strict';

  var Store = window.N2Store;
  var app = document.getElementById('app');
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function on(sel, fn, root) {
    $$(sel, root || app).forEach(function (el) { el.addEventListener('click', function (e) { fn(e, el); }); });
  }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function go(name, params) {
    var q = '';
    if (params) {
      var parts = [];
      for (var k in params) { parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(params[k])); }
      q = '?' + parts.join('&');
    }
    location.hash = '#/' + name + q;
  }
  function cnDate() { var d = new Date(); return (d.getMonth() + 1) + '月' + d.getDate() + '日 周' + '日一二三四五六'.charAt(d.getDay()); }

  var ICON = {
    close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    speak: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/></svg>',
    mic: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    flame: '<svg viewBox="0 0 24 24"><path d="M12 2c1 3.5 5 5.5 5 10.5a5 5 0 0 1-10 0c0-1.6.6-2.9 1.4-4 .3 1.3.9 2 1.6 2.4C9.6 8 10.4 4.6 12 2z"/></svg>'
  };

  // ---------- 提示与弹层 ----------
  var toastTimer = null;
  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2400);
  }
  window.N2Toast = toast;

  function openSheet(inner, onReady) {
    var root = $('#sheet-root');
    root.innerHTML = '<div class="sheet-backdrop" data-sheet-close="1"></div>' +
      '<div class="sheet" role="dialog" aria-modal="true"><div class="sheet-handle"></div>' + inner + '</div>';
    root.classList.add('open');
    if (onReady) onReady(root);
  }
  function closeSheet() {
    var root = $('#sheet-root');
    root.classList.remove('open');
    root.innerHTML = '';
  }
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (t && t.getAttribute && t.getAttribute('data-sheet-close')) closeSheet();
  });

  // ---------- 朗读 ----------
  var voices = [];
  var activeAudio = null;
  function loadVoices() { if ('speechSynthesis' in window) voices = window.speechSynthesis.getVoices() || []; }
  if ('speechSynthesis' in window) { loadVoices(); window.speechSynthesis.onvoiceschanged = loadVoices; }
  function stopAudio() {
    if (activeAudio) { try { activeAudio.pause(); } catch (e) {} activeAudio = null; }
  }
  function speakSynth(text) {
    if (!text) return;
    if (!('speechSynthesis' in window)) { toast('当前浏览器不支持朗读，请用 Chrome、Edge 或 Safari 打开'); return; }
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'ja-JP';
      u.rate = 0.9;
      for (var i = 0; i < voices.length; i++) {
        if (voices[i].lang && voices[i].lang.toLowerCase().indexOf('ja') === 0) { u.voice = voices[i]; break; }
      }
      window.speechSynthesis.speak(u);
    } catch (e) { toast('朗读失败'); }
  }
  // 手机内置浏览器常常没有日语系统语音，单词改用有道的词典发音兜底。
  function cleanRead(s) {
    return String(s || '').replace(/[（(].*?[)）]/g, '').replace(/[～〜~]/g, '').replace(/\s+/g, '').split(/[／/]/)[0].trim();
  }
  function playAudioUrls(urls, onFail) {
    var i = 0;
    function next() {
      if (i >= urls.length) { if (onFail) onFail(); return; }
      var a = new Audio();
      var done = false;
      function advance() { if (done) return; done = true; if (activeAudio === a) activeAudio = null; next(); }
      a.onerror = advance;
      a.onended = function () { if (activeAudio === a) activeAudio = null; };
      activeAudio = a;
      a.src = urls[i++];
      var p;
      try { p = a.play(); } catch (e) { advance(); return; }
      if (p && p.catch) p.catch(function () { advance(); });
    }
    next();
  }
  function speakWord(k, r) {
    if (!k) return;
    stopAudio();
    if ('speechSynthesis' in window) { try { window.speechSynthesis.cancel(); } catch (e) {} }
    var cands = [];
    var fromR = cleanRead(r), fromK = cleanRead(k);
    if (fromR) cands.push(fromR);
    if (fromK && cands.indexOf(fromK) < 0) cands.push(fromK);
    if (!cands.length || navigator.onLine === false) { speakSynth(k); return; }
    var urls = cands.map(function (c) { return 'https://dict.youdao.com/dictvoice?audio=' + encodeURIComponent(c) + '&le=jap'; });
    playAudioUrls(urls, function () { speakSynth(k); });
  }
  function speak(text) {
    if (!text) return;
    stopAudio();
    speakSynth(text);
  }

  // ---------- 跟读打分（讯飞 Suntone 日语，经 Cloudflare Pages 中转） ----------
  var SCORE_API = 'https://n2-read-score-api.pages.dev';
  var PASS_SCORE = 85;
  var readRec = null;
  var readBusy = false;

  function readCandidates(w) {
    var raw = String((w && (w.r || w.k)) || '').replace(/[（(].*?[)）]/g, '').replace(/[～〜~]/g, '');
    var parts = raw.split(/[／/]/), out = [];
    for (var i = 0; i < parts.length; i++) {
      var s = parts[i].replace(/\s+/g, '').trim();
      if (s && out.indexOf(s) < 0) out.push(s);
    }
    if (!out.length && w && w.k) out.push(String(w.k).replace(/\s+/g, ''));
    return out.slice(0, 2);
  }
  function readStatusHTML(id) {
    var rs = Store.readScore(id);
    if (!rs) return '点按钮读单词，85 分合格';
    return '最好 ' + rs.best + ' 分 · ' + (rs.pass ? '<b class="pass">合格</b>' : '未合格') + ' · 已读 ' + rs.tries + ' 次';
  }
  function syncReadStatus(html, cls) {
    var el = $('#read-status');
    if (el) { el.innerHTML = html; el.className = 'read-status' + (cls ? ' ' + cls : ''); }
  }
  function setReadMode(mode) {
    var b = $('#read-btn');
    if (!b) return;
    if (mode === 'recording') {
      b.className = 'btn ghost read-btn recording';
      b.disabled = false;
      b.innerHTML = '<span class="rec-dot"></span><span>再点一次结束</span>';
    } else if (mode === 'busy') {
      b.className = 'btn ghost read-btn';
      b.disabled = true;
      b.innerHTML = '<span>评分中…</span>';
    } else {
      b.className = 'btn ghost read-btn';
      b.disabled = false;
      b.innerHTML = ICON.mic + '<span>跟读打分</span>';
    }
  }
  function cancelReading() {
    var rec = readRec;
    if (!rec) return;
    readRec = null;
    clearTimeout(rec.timer);
    try {
      rec.proc.onaudioprocess = null;
      rec.proc.disconnect(); rec.source.disconnect(); rec.mute.disconnect();
    } catch (e) {}
    try { rec.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    try { rec.ctx.close(); } catch (e) {}
    setReadMode('normal');
  }
  function downsample16k(buf, from) {
    if (from === 16000) return buf;
    var ratio = from / 16000;
    var len = Math.max(1, Math.round(buf.length / ratio));
    var out = new Float32Array(len);
    for (var i = 0; i < len; i++) {
      var a = Math.floor(i * ratio), b = Math.min(buf.length, Math.floor((i + 1) * ratio));
      var sum = 0, n = 0;
      for (var j = a; j < b; j++) { sum += buf[j]; n++; }
      out[i] = n ? sum / n : 0;
    }
    return out;
  }
  function encodeMp3(pcm) {
    var L = window.lamejs;
    if (!L) throw new Error('语音编码组件未加载，请刷新页面');
    var i16 = new Int16Array(pcm.length);
    for (var i = 0; i < pcm.length; i++) {
      var s = Math.max(-1, Math.min(1, pcm[i]));
      i16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }
    var enc = new L.Mp3Encoder(1, 16000, 32);
    var chunks = [], total = 0;
    for (var p = 0; p < i16.length; p += 1152) {
      var b = enc.encodeBuffer(i16.subarray(p, p + 1152));
      if (b.length) chunks.push(new Uint8Array(b));
    }
    var tail = enc.flush();
    if (tail.length) chunks.push(new Uint8Array(tail));
    for (var k = 0; k < chunks.length; k++) total += chunks[k].length;
    var out = new Uint8Array(total), off = 0;
    for (var m = 0; m < chunks.length; m++) { out.set(chunks[m], off); off += chunks[m].length; }
    return out;
  }
  function u8ToBase64(u8) {
    var s = '';
    for (var i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }
  async function fetchScoreTicket() {
    var ctl = window.AbortController ? new AbortController() : null;
    var tm = ctl ? setTimeout(function () { ctl.abort(); }, 8000) : null;
    try {
      var r = await fetch(SCORE_API + '/ticket', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
        signal: ctl ? ctl.signal : undefined
      });
      var j = null;
      try { j = await r.json(); } catch (e) {}
      if (!r.ok || !j || !j.ok || !j.url || !j.appId) throw new Error((j && j.error) || '获取评分许可失败');
      return j;
    } finally { if (tm) clearTimeout(tm); }
  }
  // 让国内手机直连讯飞，Cloudflare 只签发短期票据；比绕海外中转快得多。
  function directScore(ticket, text, b64) {
    return new Promise(function (resolve, reject) {
      var ws = null, done = false;
      var timer = setTimeout(function () { finish(reject, new Error('直连评分超时')); }, 12000);
      function finish(fn, val) {
        if (done) return;
        done = true; clearTimeout(timer);
        try { if (ws && ws.readyState <= 1) ws.close(); } catch (e) {}
        fn(val);
      }
      try { ws = new WebSocket(ticket.url); } catch (e) { finish(reject, new Error('无法直连评分服务')); return; }
      ws.onopen = function () {
        try {
          ws.send(JSON.stringify({
            header: { app_id: ticket.appId, status: 2 },
            parameter: { st: {
              lang: 'jp', core: 'sent', refText: text,
              result: { encoding: 'utf8', compress: 'raw', format: 'json' },
              scale: 100, precision: 1, phoneme_output: 1, slack: 0
            } },
            payload: { data: { encoding: 'lame', sample_rate: 16000, channels: 1, bit_depth: 16, status: 2, seq: 0, audio: b64 } }
          }));
        } catch (e) { finish(reject, new Error('发送音频失败')); }
      };
      ws.onmessage = function (ev) {
        var msg;
        try { msg = JSON.parse(ev.data); } catch (e) { finish(reject, new Error('评分服务返回格式异常')); return; }
        var h = msg.header || {};
        if (h.code !== 0) { finish(reject, new Error('讯飞错误 ' + h.code + '：' + (h.message || '未知'))); return; }
        if (msg.payload && msg.payload.result && msg.payload.result.text) {
          try {
            var raw = atob(msg.payload.result.text);
            var bytes = Uint8Array.from(raw, function (c) { return c.charCodeAt(0); });
            var inner = JSON.parse(new TextDecoder().decode(bytes));
            if (inner.error || inner.errId) { finish(reject, new Error(inner.error || ('评分错误 ' + inner.errId))); return; }
            var result = inner.result || inner;
            if (typeof result.overall === 'number') { finish(resolve, { ok: true, score: Math.round(result.overall), duration: result.duration || '' }); return; }
          } catch (e) { finish(reject, new Error('评分结果解析失败')); return; }
        }
        if (h.status === 2) finish(reject, new Error('没有拿到评分结果，请再读一次'));
      };
      ws.onerror = function () { finish(reject, new Error('直连评分服务失败')); };
      ws.onclose = function () { if (!done) finish(reject, new Error('评分服务提前断开')); };
    });
  }
  async function proxyScore(text, b64) {
    var ctl = window.AbortController ? new AbortController() : null;
    var tm = ctl ? setTimeout(function () { ctl.abort(); }, 35000) : null;
    try {
      var r = await fetch(SCORE_API + '/score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text, audio: b64 }),
        signal: ctl ? ctl.signal : undefined
      });
      var j = null;
      try { j = await r.json(); } catch (e) {}
      if (!r.ok || !j || !j.ok) throw new Error((j && j.error) || ('评分服务错误 ' + r.status));
      return j;
    } finally { if (tm) clearTimeout(tm); }
  }
  async function postScore(text, b64) {
    try {
      var ticket = await fetchScoreTicket();
      return await directScore(ticket, text, b64);
    } catch (e) {
      // 个别网络可能限制直连：回退到 Cloudflare 中转（已放宽到 28 秒）。
      return await proxyScore(text, b64);
    }
  }
  async function scoreRecording(w, mp3) {
    try {
      var cands = readCandidates(w);
      if (!cands.length) throw new Error('这个词没有可用的读音');
      var b64 = u8ToBase64(mp3);
      var best = -1;
      for (var i = 0; i < cands.length; i++) {
        var data = await postScore(cands[i], b64);
        var s = Math.round(Number(data.score) || 0);
        if (s > best) best = s;
        if (best >= PASS_SCORE) break;
      }
      var cur = Store.setReadScore(w.id, best);
      var passed = best >= PASS_SCORE;
      if (session && session.ids[session.idx] === w.id) {
        syncReadStatus('本次 ' + best + ' 分 · ' + (passed ? '<b class="pass">合格</b>' : '<b class="fail">未合格</b>') + '　最好 ' + cur.best + ' 分', passed ? 'pass' : 'fail');
        setReadMode('normal');
        toast(passed ? '跟读合格：' + best + ' 分' : '本次 ' + best + ' 分，85 分合格，再来一次');
      } else {
        setReadMode('normal');
      }
    } catch (err) {
      var msg = (err && err.message) || '网络错误';
      if (err && err.name === 'AbortError') msg = '请求超时，请重试';
      if (session && session.ids[session.idx] && readBusy) {
        syncReadStatus('评分失败：' + esc(msg), 'bad');
        setReadMode('normal');
      }
      toast('评分没成功：' + msg);
    } finally {
      readBusy = false;
    }
  }
  function stopReading() {
    var rec = readRec;
    if (!rec) return;
    readRec = null;
    clearTimeout(rec.timer);
    try {
      rec.proc.onaudioprocess = null;
      rec.proc.disconnect(); rec.source.disconnect(); rec.mute.disconnect();
    } catch (e) {}
    try { rec.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    try { rec.ctx.close(); } catch (e) {}
    var total = 0, i;
    for (i = 0; i < rec.chunks.length; i++) total += rec.chunks[i].length;
    if (total < rec.rate * 0.35) {
      setReadMode('normal');
      syncReadStatus('没录到声音，再点一次重读', 'bad');
      toast('没录到声音，请重读');
      return;
    }
    var all = new Float32Array(total), off = 0;
    for (i = 0; i < rec.chunks.length; i++) { all.set(rec.chunks[i], off); off += rec.chunks[i].length; }
    var mp3;
    try { mp3 = encodeMp3(downsample16k(all, rec.rate)); } catch (e) {
      setReadMode('normal');
      syncReadStatus('录音编码失败：' + esc(e.message || e), 'bad');
      return;
    }
    readBusy = true;
    setReadMode('busy');
    syncReadStatus('评分中… 请稍等', 'busy');
    scoreRecording(rec.w, mp3);
  }
  async function startReading() {
    if (readBusy) return;
    if (readRec) { stopReading(); return; }
    var w = currentWord();
    if (!w) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      var um = '这个浏览器不支持麦克风，请用 Chrome、Edge 或 Safari 打开';
      syncReadStatus(um, 'bad'); toast(um); return;
    }
    if (!window.lamejs) {
      var lm = '语音组件未加载，请联网后刷新页面';
      syncReadStatus(lm, 'bad'); toast(lm); return;
    }
    try {
      var stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
      var AC = window.AudioContext || window.webkitAudioContext;
      var ctx = new AC();
      if (ctx.state === 'suspended') { try { await ctx.resume(); } catch (e) {} }
      var source = ctx.createMediaStreamSource(stream);
      var proc = ctx.createScriptProcessor(4096, 1, 1);
      var chunks = [];
      proc.onaudioprocess = function (ev) { chunks.push(new Float32Array(ev.inputBuffer.getChannelData(0))); };
      var mute = ctx.createGain(); mute.gain.value = 0;
      source.connect(proc); proc.connect(mute); mute.connect(ctx.destination);
      var rec = { w: w, stream: stream, ctx: ctx, source: source, proc: proc, mute: mute, chunks: chunks, rate: ctx.sampleRate, timer: null };
      readRec = rec;
      rec.timer = setTimeout(function () { if (readRec === rec) stopReading(); }, 6000);
      setReadMode('recording');
      syncReadStatus('正在录音… 请朗读「' + esc(w.k) + '」', 'rec');
    } catch (err) {
      readRec = null;
      setReadMode('normal');
      var em = (err && err.name === 'NotAllowedError') ? '需要允许麦克风权限才能跟读' : ('无法打开麦克风：' + ((err && err.message) || '请用系统浏览器打开'));
      syncReadStatus(em, 'bad');
      toast(em);
    }
  }
  function toggleReading() { if (readBusy) return; if (readRec) stopReading(); else startReading(); }

  // ---------- 路由 ----------
  function parseHash() {
    var h = location.hash.replace(/^#\/?/, '');
    var qi = h.indexOf('?');
    var name = qi >= 0 ? h.slice(0, qi) : h;
    var params = {};
    if (qi >= 0) {
      h.slice(qi + 1).split('&').forEach(function (kv) {
        var p = kv.split('=');
        if (p[0]) params[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || '');
      });
    }
    return { name: name || 'home', params: params };
  }
  function currentRoute() { return parseHash().name; }
  function render() {
    if (readRec) cancelReading();
    var r = parseHash();
    var v = (routes[r.name] || routes.home)();
    app.innerHTML = v.render(r.params);
    $$('.tab').forEach(function (t) { t.classList.toggle('on', t.getAttribute('data-tab') === r.name); });
    v.bind(r.params);
    window.scrollTo(0, 0);
  }

  function stat(n, label) { return '<div class="stat"><b>' + n + '</b><span>' + label + '</span></div>'; }
  function kv(k, v) { return '<div class="kv"><span>' + k + '</span><b>' + v + '</b></div>'; }
  function chip(v, label, cur) { return '<button class="chip' + (String(cur) === String(v) ? ' on' : '') + '" data-v="' + v + '">' + label + '</button>'; }

  // ---------- 首页 ----------
  function viewHome() {
    return {
      render: function () {
        var s = Store.stats();
        var goal = s.goal || 30;
        var pct = goal > 0 ? Math.min(1, s.todayStudied / goal) : 0;
        var C = 2 * Math.PI * 52;
        var dash = (C * pct).toFixed(1) + ' ' + C.toFixed(1);
        var freshLeft = Math.min(Store.newQuotaLeft(), s.fresh);
        var queue = Math.min(goal, s.due + freshLeft);
        var hint = s.todayStudied === 0 ? '今天还没开始，约 ' + queue + ' 张等你'
          : (s.todayStudied >= goal ? '今日目标已达成' : '还差 ' + (goal - s.todayStudied) + ' 张达成目标');
        var max = 1;
        s.last7.forEach(function (d) { if (d.s > max) max = d.s; });
        var bars = s.last7.map(function (d) {
          var h = Math.round(d.s / max * 100);
          return '<div class="bar' + (d.isToday ? ' today' : '') + '"><div class="bar-track"><i style="height:' + h + '%"></i></div>' +
            '<span class="bar-val">' + (d.s || '') + '</span><span class="bar-lab">' + d.label + '</span></div>';
        }).join('');
        return '' +
          '<header class="top">' +
            '<div><div class="brand">N2 学習帳</div><div class="sub">' + cnDate() + ' · 数据存在本机</div></div>' +
            '<div class="streak">' + ICON.flame + '<b>' + s.streak + '</b><span>天</span></div>' +
          '</header>' +
          '<section class="card hero">' +
            '<svg class="ring" viewBox="0 0 120 120" aria-hidden="true">' +
              '<circle class="ring-bg" cx="60" cy="60" r="52"></circle>' +
              '<circle class="ring-fg" cx="60" cy="60" r="52" transform="rotate(-90 60 60)" stroke-dasharray="' + dash + '"' + (pct > 0 ? '' : ' opacity="0"') + '></circle>' +
              '<text class="ring-num" x="60" y="58" text-anchor="middle">' + s.todayStudied + '</text>' +
              '<text class="ring-lab" x="60" y="78" text-anchor="middle">/ ' + goal + '</text>' +
            '</svg>' +
            '<div class="hero-text"><div class="hero-title">今日学习</div><div class="hero-sub">' + hint + '</div>' +
            '<div class="hero-meta">已学 ' + s.learned + ' / ' + s.total + ' 词</div></div>' +
          '</section>' +
          '<section class="grid4">' + stat(s.due, '待复习') + stat(freshLeft, '新词') + stat(s.wrong, '错题') + stat(s.mastered, '已掌握') + '</section>' +
          '<button class="btn primary block lg" data-act="start">开始今日学习</button>' +
          '<div class="row3">' +
            '<button class="btn ghost" data-act="quiz">随机测验</button>' +
            '<button class="btn ghost" data-act="wrong">错题本</button>' +
            '<button class="btn ghost" data-act="grammar">语法</button>' +
          '</div>' +
          '<section class="card"><div class="card-title">近 7 天学习量</div><div class="bars">' + bars + '</div></section>';
      },
      bind: function () {
        on('[data-act="start"]', function () { session = null; go('study'); });
        on('[data-act="quiz"]', function () { go('quiz'); });
        on('[data-act="wrong"]', function () { go('wrong'); });
        on('[data-act="grammar"]', function () { go('grammar'); });
      }
    };
  }

  // ---------- 学习（单词卡） ----------
  var session = null;
  var MAX_SESSION = 60;

  function buildSession(extra) {
    var now = Date.now();
    var due = Store.due(now);
    var ids = due.slice(0, MAX_SESSION);
    var quota = extra ? 10 : Store.newQuotaLeft(now);
    var room = Math.max(0, MAX_SESSION - ids.length);
    var fresh = shuffle(Store.fresh()).slice(0, Math.min(quota, room));
    return { ids: ids.concat(fresh), idx: 0, flipped: false, done: 0, good: 0, again: {}, extra: !!extra, finished: false };
  }
  function currentWord() { return session ? Store.word(session.ids[session.idx]) : null; }
  function intervalLabel(id, r) {
    var d = Store.preview(id, r);
    if (d === 0) return '本组再看';
    if (d === 1) return '明天';
    return d + ' 天后';
  }

  function studyCardHTML() {
    while (session.idx < session.ids.length && !Store.word(session.ids[session.idx])) session.idx++;
    if (session.idx >= session.ids.length) { session.finished = true; return studyDoneHTML(); }
    var id = session.ids[session.idx];
    var w = Store.word(id);
    var total = session.ids.length;
    var pct = Math.round(session.idx / total * 100);
    var tag = esc((w.no ? '#' + w.no + ' · ' : '') + (w.p || '单词'));
    return '' +
      '<div class="study-top">' +
        '<button class="icon-btn" data-act="exit" aria-label="退出">' + ICON.close + '</button>' +
        '<div class="progress"><i style="width:' + pct + '%"></i></div>' +
        '<div class="count">' + (session.idx + 1) + ' / ' + total + '</div>' +
      '</div>' +
      '<div class="fc" id="fc" data-act="flip" role="button" tabindex="0" aria-label="翻转卡片">' +
        '<div class="fc-inner">' +
          '<div class="fc-face fc-front">' +
            '<div class="fc-tag">' + tag + '</div>' +
            '<div class="fc-word jp' + (w.k.length > 8 ? ' sm' : '') + '">' + esc(w.k) + '</div>' +
            (Store.settings().showKana ? '<div class="fc-kana jp">' + esc(w.r) + '</div>' : '<div class="fc-kana"></div>') +
            '<div class="fc-foot"><button class="icon-btn" data-act="speak" aria-label="朗读单词">' + ICON.speak + '</button><span class="fc-hint">点击卡片看释义</span></div>' +
          '</div>' +
          '<div class="fc-face fc-back">' +
            '<div class="fc-tag">' + tag + '</div>' +
            '<div class="fc-word-sm jp">' + esc(w.k) + '<span class="fc-kana-sm">' + esc(w.r) + '</span></div>' +
            '<div class="fc-mean">' + esc(w.m) + '</div>' +
            (w.e ? '<div class="fc-ex jp">' + esc(w.e) + '</div>' : '') +
            (w.z ? '<div class="fc-exz">' + esc(w.z) + '</div>' : '') +
            '<div class="fc-foot"><button class="icon-btn" data-act="speak-ex" aria-label="朗读例句">' + ICON.speak + '</button><span class="fc-hint">点击卡片翻回</span></div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="read-row">' +
        '<button class="btn ghost read-btn" id="read-btn" data-act="read" aria-label="跟读打分">' + ICON.mic + '<span>跟读打分</span></button>' +
        '<div class="read-status" id="read-status">' + readStatusHTML(id) + '</div>' +
      '</div>' +
      '<div class="rate" id="rate">' +
        '<button class="rate-btn r0" data-rate="0"><b>不会</b><span>' + intervalLabel(id, 0) + '</span></button>' +
        '<button class="rate-btn r1" data-rate="1"><b>模糊</b><span>' + intervalLabel(id, 1) + '</span></button>' +
        '<button class="rate-btn r2" data-rate="2"><b>认识</b><span>' + intervalLabel(id, 2) + '</span></button>' +
      '</div>';
  }

  function studyDoneHTML() {
    var s = Store.stats();
    var head;
    if (session && session.done > 0) {
      head = '<div class="empty-title">本组完成</div><div class="empty-sub">共 ' + session.done + ' 张，认识 ' + session.good + ' 张' +
        (session.extra ? '' : ' · 今日新词已学完') + '</div>';
    } else {
      head = '<div class="empty-title">现在没有要学的卡片</div><div class="empty-sub">' +
        (s.fresh > 0 ? '今日新词已学完，可以再学一组' : '词库已全部学完') + '</div>';
    }
    var more = (s.fresh > 0 || s.due > 0) ? '<button class="btn primary block lg" data-act="more">再学一组</button>' : '';
    return '<div class="empty">' + head + more +
      (s.wrong ? '<button class="btn ghost block" data-act="wrong-quiz">练错题（' + s.wrong + '）</button>' : '') +
      '<button class="btn ghost block" data-act="home">回首页</button></div>';
  }

  function flipCard() {
    if (!session || session.finished || !session.ids.length) return;
    session.flipped = !session.flipped;
    var fc = $('#fc');
    if (fc) fc.classList.toggle('flipped', session.flipped);
    var rate = $('#rate');
    if (rate) rate.classList.toggle('ready', session.flipped);
    if (session.flipped && Store.settings().autoSpeak) { var w = currentWord(); if (w) speakWord(w.k, w.r); }
  }

  function rateCard(r) {
    if (!session || session.finished) return;
    if (!session.flipped) { toast('先点一下卡片看答案'); return; }
    var id = session.ids[session.idx];
    Store.rate(id, r);
    session.done++;
    if (r >= 2) session.good++;
    if (r === 0) {
      session.again[id] = (session.again[id] || 0) + 1;
      if (session.again[id] <= 2) session.ids.push(id);
    }
    session.idx++;
    session.flipped = false;
    if (session.idx >= session.ids.length) session.finished = true;
    render();
  }

  function viewStudy() {
    return {
      render: function () {
        if (!session) session = buildSession(false);
        if (session.finished || !session.ids.length) return studyDoneHTML();
        return studyCardHTML();
      },
      bind: function () {
        on('[data-act="exit"]', function () { go('home'); });
        on('[data-act="flip"]', function () { flipCard(); });
        on('[data-act="speak"]', function (e) { e.stopPropagation(); var w = currentWord(); if (w) speakWord(w.k, w.r); });
        on('[data-act="speak-ex"]', function (e) { e.stopPropagation(); var w = currentWord(); if (w) speak(w.e); });
        on('[data-act="read"]', function (e) { e.stopPropagation(); toggleReading(); });
        on('[data-rate]', function (e, el) { rateCard(parseInt(el.getAttribute('data-rate'), 10)); });
        on('[data-act="more"]', function () { session = buildSession(true); render(); });
        on('[data-act="wrong-quiz"]', function () { quiz = null; quizSetup.type = 'k2m'; quizSetup.scope = 'wrong'; go('quiz'); });
        on('[data-act="home"]', function () { go('home'); });
      }
    };
  }

  // ---------- 测验 ----------
  var quiz = null;
  var quizSetup = { type: 'k2m', scope: 'all', count: 10 };
  var gMap = {};
  Store.grammar().forEach(function (g) { gMap[g.id] = g; });

  function poolFor(type, scope) {
    var now = Date.now();
    if (type === 'grammar') {
      var gs = Store.grammar(), st = Store.grammarStates();
      if (scope === 'learned') return gs.filter(function (g) { return st[g.id] === 2; });
      if (scope === 'due') return gs.filter(function (g) { return st[g.id] === 1; });
      if (scope === 'wrong') return gs.filter(function (g) { return Store.isWrong(g.id); });
      return gs;
    }
    var ws = Store.words();
    if (scope === 'learned') return ws.filter(function (w) { return !!Store.card(w.id); });
    if (scope === 'due') { var due = Store.due(now); return ws.filter(function (w) { return due.indexOf(w.id) >= 0; }); }
    if (scope === 'wrong') return ws.filter(function (w) { return Store.isWrong(w.id); });
    return ws;
  }

  function buildQuiz(type, scope, count) {
    var pool = poolFor(type, scope);
    if (pool.length < 4) return null;
    var items = shuffle(pool.slice()).slice(0, count).map(function (it) {
      var others = shuffle(pool.filter(function (o) { return o.id !== it.id && o.m !== it.m; })).slice(0, 3);
      return { id: it.id, item: it, opts: shuffle([it].concat(others)) };
    });
    return { type: type, scope: scope, items: items, idx: 0, picked: null, correct: 0, wrong: [], finished: false };
  }

  function startQuiz() {
    var q = buildQuiz(quizSetup.type, quizSetup.scope, quizSetup.count);
    if (!q) { toast('这个范围的内容太少（至少 4 个），换一个范围试试'); return; }
    quiz = q;
    render();
  }
  function answerQuiz(i) {
    if (!quiz || quiz.picked !== null) return;
    var q = quiz.items[quiz.idx];
    quiz.picked = i;
    if (q.opts[i].id === q.id) quiz.correct++;
    else quiz.wrong.push(q.id);
    render();
  }
  function nextQuiz() {
    if (!quiz || quiz.picked === null) return;
    if (quiz.idx + 1 >= quiz.items.length) {
      quiz.finished = true;
      Store.quizResult(quiz.items.map(function (x) { return x.id; }), quiz.wrong);
      quiz.wrong.forEach(function (id) { if (gMap[id] && Store.grammarStates()[id] !== 2) Store.setGrammar(id, 1); });
    } else {
      quiz.idx++;
      quiz.picked = null;
    }
    render();
  }

  function quizSetupHTML() {
    var s = Store.stats();
    return '' +
      '<h1 class="h1">测验 <span class="h1-sub">答错的词会自动进错题本</span></h1>' +
      '<section class="card">' +
        '<div class="label">题型</div>' +
        '<div class="chips" data-group="type">' +
          chip('k2m', '日文 → 中文', quizSetup.type) + chip('m2k', '中文 → 日文', quizSetup.type) + chip('grammar', '语法', quizSetup.type) +
        '</div>' +
        '<div class="label">范围</div>' +
        '<div class="chips" data-group="scope">' +
          chip('all', '全部', quizSetup.scope) + chip('learned', '已学', quizSetup.scope) + chip('due', '待复习', quizSetup.scope) + chip('wrong', '错题', quizSetup.scope) +
        '</div>' +
        '<div class="label">题数</div>' +
        '<div class="chips" data-group="count">' + chip('10', '10 题', quizSetup.count) + chip('20', '20 题', quizSetup.count) + '</div>' +
        '<button class="btn primary block lg" data-act="q-start">开始测验</button>' +
        '<div class="hint">已学 ' + s.learned + ' 词 · 待复习 ' + s.due + ' · 错题 ' + s.wrong + ' · 语法需复习 ' + s.grammarReview + '</div>' +
      '</section>';
  }

  function quizQuestionHTML() {
    var q = quiz.items[quiz.idx];
    var it = q.item;
    var prompt, sub = '', isJp = true;
    if (quiz.type === 'grammar') { prompt = it.g; sub = it.c; }
    else if (quiz.type === 'm2k') { prompt = it.m; sub = it.p || ''; isJp = false; }
    else { prompt = it.k; sub = it.r; }
    var picked = quiz.picked;
    var opts = q.opts.map(function (o, i) {
      var cls = 'opt';
      if (picked !== null) {
        if (o.id === it.id) cls += ' ok';
        else if (i === picked) cls += ' bad';
        else cls += ' dim';
      }
      var label = quiz.type === 'm2k'
        ? '<span class="jp">' + esc(o.k) + '</span><small class="jp">' + esc(o.r) + '</small>'
        : '<span>' + esc(o.m) + '</span>';
      return '<button class="' + cls + '" data-opt="' + i + '"' + (picked !== null ? ' disabled' : '') + '><i>' + 'ABCD'.charAt(i) + '</i><div>' + label + '</div></button>';
    }).join('');
    var fb = '';
    if (picked !== null) {
      var ok = q.opts[picked].id === it.id;
      var right = quiz.type === 'm2k' ? it.k + '（' + it.r + '）' : it.m;
      fb = '<div class="q-fb ' + (ok ? 'ok' : 'bad') + '">' +
        '<div class="q-fb-title">' + (ok ? '正确' : '正确答案：' + esc(right)) + '</div>' +
        (it.e ? '<div class="jp">' + esc(it.e) + '</div>' : '') +
        (it.z ? '<div class="q-fb-z">' + esc(it.z) + '</div>' : '') +
        '</div>' +
        '<button class="btn primary block q-next" data-act="q-next">' + (quiz.idx + 1 >= quiz.items.length ? '看结果' : '下一题') + '</button>';
    }
    var total = quiz.items.length;
    return '' +
      '<div class="study-top">' +
        '<button class="icon-btn" data-act="q-exit" aria-label="退出测验">' + ICON.close + '</button>' +
        '<div class="progress"><i style="width:' + Math.round(quiz.idx / total * 100) + '%"></i></div>' +
        '<div class="count">' + (quiz.idx + 1) + ' / ' + total + '</div>' +
      '</div>' +
      '<section class="card q-card">' +
        '<div class="q-prompt' + (isJp ? ' jp' : ' zh') + '">' + esc(prompt) + '</div>' +
        (sub ? '<div class="q-sub jp">' + esc(sub) + '</div>' : '') +
      '</section>' +
      '<div class="opts">' + opts + '</div>' + fb;
  }

  function quizResultHTML() {
    var total = quiz.items.length;
    var pct = Math.round(quiz.correct / total * 100);
    var rows = quiz.wrong.map(function (id) {
      var it = gMap[id] || Store.word(id);
      if (!it) return '';
      var head = gMap[id] ? '<li><span class="jp">' + esc(it.g) + '</span><em>' + esc(it.m) + '</em></li>'
        : '<li><span class="jp">' + esc(it.k) + '<small>' + esc(it.r) + '</small></span><em>' + esc(it.m) + '</em></li>';
      return head;
    }).join('');
    return '' +
      '<div class="study-top"><button class="icon-btn" data-act="q-setup" aria-label="返回">' + ICON.close + '</button></div>' +
      '<section class="card result"><div class="result-score">' + pct + '<span>%</span></div>' +
        '<div class="result-sub">答对 ' + quiz.correct + ' / ' + total + ' 题</div></section>' +
      (rows ? '<section class="card"><div class="card-title">错题（已加入错题本）</div><ul class="wlist">' + rows + '</ul></section>' : '') +
      '<button class="btn primary block lg" data-act="q-retry">再来一次</button>' +
      '<button class="btn ghost block" data-act="q-setup" style="margin-top:10px">换题型或范围</button>';
  }

  function viewQuiz() {
    return {
      render: function () {
        if (quiz && quiz.finished) return quizResultHTML();
        if (quiz) return quizQuestionHTML();
        return quizSetupHTML();
      },
      bind: function () {
        on('.chip', function (e, el) {
          var group = el.parentNode.getAttribute('data-group');
          var v = el.getAttribute('data-v');
          quizSetup[group] = group === 'count' ? parseInt(v, 10) : v;
          $$('.chip', el.parentNode).forEach(function (c) { c.classList.toggle('on', c === el); });
        });
        on('[data-act="q-start"]', startQuiz);
        on('[data-act="q-exit"]', function () { quiz = null; render(); });
        on('[data-opt]', function (e, el) { answerQuiz(parseInt(el.getAttribute('data-opt'), 10)); });
        on('[data-act="q-next"]', nextQuiz);
        on('[data-act="q-retry"]', function () { quiz = null; startQuiz(); });
        on('[data-act="q-setup"]', function () { quiz = null; render(); });
      }
    };
  }

  // ---------- 语法 ----------
  var gFilter = 'all';
  var gQuery = '';

  function grammarRows() {
    var st = Store.grammarStates();
    var q = gQuery.trim().toLowerCase();
    var rows = Store.grammar().filter(function (g) {
      var s = st[g.id] || 0;
      if (gFilter === 'review' && s !== 1) return false;
      if (gFilter === 'known' && s !== 2) return false;
      if (gFilter === 'none' && s !== 0) return false;
      if (!q) return true;
      return (g.g + ' ' + g.c + ' ' + g.m + ' ' + g.e).toLowerCase().indexOf(q) >= 0;
    });
    if (!rows.length) return '<div class="empty-inline">没有匹配的语法</div>';
    return rows.map(function (g) {
      var s = st[g.id] || 0;
      return '<button class="grow" data-id="' + g.id + '"><div class="grow-main">' +
        '<div class="grow-pat jp">' + esc(g.g) + '</div><div class="grow-mean">' + esc(g.m) + '</div></div>' +
        '<span class="badge s' + s + '">' + (s === 2 ? '已掌握' : s === 1 ? '需复习' : '') + '</span></button>';
    }).join('');
  }

  function openGrammar(id) {
    var g = gMap[id];
    if (!g) return;
    var cur = Store.grammarStates()[id] || 0;
    openSheet(
      '<div class="sheet-title jp">' + esc(g.g) + '</div>' +
      kv('接续', '<span class="jp">' + esc(g.c) + '</span>') +
      kv('意思', esc(g.m)) +
      (g.e ? '<div class="ex jp">' + esc(g.e) + '</div>' : '') +
      (g.z ? '<div class="exz">' + esc(g.z) + '</div>' : '') +
      (g.n ? '<div class="note">' + esc(g.n) + '</div>' : '') +
      '<div class="sheet-actions">' +
        '<button class="btn ' + (cur === 1 ? 'primary' : 'ghost') + '" data-gmark="1">需复习</button>' +
        '<button class="btn ' + (cur === 2 ? 'primary' : 'ghost') + '" data-gmark="2">已掌握</button>' +
      '</div>' +
      (g.e ? '<button class="btn ghost block" data-gspeak="1" style="margin-top:10px">' + ICON.speak + '朗读例句</button>' : ''),
      function (root) {
        $$('[data-gmark]', root).forEach(function (b) {
          b.addEventListener('click', function () {
            var s = parseInt(b.getAttribute('data-gmark'), 10);
            Store.setGrammar(id, s === cur ? 0 : s);
            closeSheet();
            render();
          });
        });
        var sp = $('[data-gspeak]', root);
        if (sp) sp.addEventListener('click', function () { speak(g.e); });
      }
    );
  }

  function viewGrammar() {
    return {
      render: function () {
        var s = Store.stats();
        return '' +
          '<h1 class="h1">语法 <span class="h1-sub">' + s.grammarKnown + ' / ' + s.grammarTotal + ' 已掌握</span></h1>' +
          '<div class="search">' + ICON.search + '<input id="gq" type="search" placeholder="搜索句型、意思或例句" value="' + esc(gQuery) + '"></div>' +
          '<div class="chips" data-group="gf">' +
            chip('all', '全部', gFilter) + chip('review', '需复习 ' + s.grammarReview, gFilter) +
            chip('known', '已掌握 ' + s.grammarKnown, gFilter) + chip('none', '未标记', gFilter) +
          '</div>' +
          '<div class="glist" id="glist">' + grammarRows() + '</div>';
      },
      bind: function () {
        var input = $('#gq');
        function bindRows() { on('.grow', function (e, el) { openGrammar(el.getAttribute('data-id')); }); }
        input.addEventListener('input', function () {
          gQuery = input.value;
          $('#glist').innerHTML = grammarRows();
          bindRows();
        });
        on('.chip', function (e, el) {
          gFilter = el.getAttribute('data-v');
          $$('.chip', el.parentNode).forEach(function (c) { c.classList.toggle('on', c === el); });
          $('#glist').innerHTML = grammarRows();
          bindRows();
        });
        bindRows();
      }
    };
  }

  // ---------- 错题本 ----------
  function viewWrong() {
    return {
      render: function () {
        var list = Store.wrongList();
        if (!list.length) {
          return '<h1 class="h1">错题本</h1><div class="empty"><div class="empty-title">还没有错题</div>' +
            '<div class="empty-sub">测验答错的词会自动收进这里</div>' +
            '<button class="btn ghost block" data-act="home">回首页</button></div>';
        }
        var rows = list.map(function (w) {
          return '<div class="wrow"><button class="wrow-main" data-speak="' + esc(w.k) + '" data-reading="' + esc(w.r) + '">' + ICON.speak +
            '<div><div class="wrow-k jp">' + esc(w.k) + '<small>' + esc(w.r) + '</small></div>' +
            '<div class="wrow-m">' + esc(w.m) + '</div></div></button>' +
            '<div class="wrow-side"><span class="wcount">错 ' + w.n + ' 次</span>' +
            '<button class="link-btn" data-rm="' + w.id + '">移出</button></div></div>';
        }).join('');
        return '<h1 class="h1">错题本 <span class="h1-sub">' + list.length + ' 词</span></h1>' +
          '<div class="row2"><button class="btn primary" data-act="wquiz">错题测验</button>' +
          '<button class="btn ghost" data-act="wclear">全部移出</button></div>' +
          '<div class="card list">' + rows + '</div>';
      },
      bind: function () {
        on('[data-act="home"]', function () { go('home'); });
        on('[data-act="wquiz"]', function () { quiz = null; quizSetup.type = 'k2m'; quizSetup.scope = 'wrong'; go('quiz'); });
        on('[data-act="wclear"]', function () { Store.clearWrong(); toast('错题本已清空'); render(); });
        on('[data-speak]', function (e, el) { speakWord(el.getAttribute('data-speak'), el.getAttribute('data-reading')); });
        on('[data-rm]', function (e, el) { Store.removeWrong(el.getAttribute('data-rm')); render(); });
      }
    };
  }

  // ---------- 我的 ----------
  var STEP = {
    dailyNew: { min: 5, max: 50, title: '每日新词', hint: '每天最多学多少个没见过的新词' },
    dailyGoal: { min: 10, max: 100, title: '每日目标', hint: '首页圆环的目标张数' }
  };
  function stepperHTML(key, value) {
    var c = STEP[key];
    return '<div class="set-row"><div><div class="set-title">' + c.title + '</div><div class="set-hint">' + c.hint + '</div></div>' +
      '<div class="stepper"><button data-step="' + key + '" data-delta="-5" aria-label="减少">−</button><b>' + value + '</b>' +
      '<button data-step="' + key + '" data-delta="5" aria-label="增加">＋</button></div></div>';
  }
  function toggleHTML(key, title, hint, on) {
    return '<div class="set-row"><div><div class="set-title">' + title + '</div><div class="set-hint">' + hint + '</div></div>' +
      '<button class="toggle' + (on ? ' on' : '') + '" data-toggle="' + key + '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '" aria-label="' + title + '"><i></i></button></div>';
  }

  function exportBackup() {
    var name = 'n2-study-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    try {
      var blob = new Blob([Store.exportJSON()], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 800);
      toast('已导出 ' + name);
    } catch (e) { toast('导出失败：' + e.message); }
  }

  function openWordImport() {
    openSheet(
      '<div class="sheet-title">导入词表</div>' +
      '<div class="hint" style="margin-top:0">每行一个词，用逗号或制表符分隔：<br><b>单词,假名,释义</b>，后面可以再加「,例句,例句翻译」。<br>例：食べる,たべる,吃</div>' +
      '<textarea class="ta" id="wl" rows="7" placeholder="食べる,たべる,吃"></textarea>' +
      '<div class="sheet-actions"><button class="btn ghost" data-sheet-close="1">取消</button><button class="btn primary" id="wl-ok">导入</button></div>',
      function (root) {
        $('#wl-ok', root).addEventListener('click', function () {
          var res = Store.importWords($('#wl', root).value);
          closeSheet();
          if (!res.added) toast(res.invalid ? '没有可导入的词，请检查格式' : '这些词已经在词库里了');
          else toast('已导入 ' + res.added + ' 个词' + (res.skipped ? '，跳过 ' + res.skipped + ' 个重复' : '') + (res.invalid ? '，' + res.invalid + ' 行格式不对' : ''));
          render();
        });
      }
    );
  }

  function openCustomList() {
    var list = Store.words().filter(function (w) { return w.custom; });
    var rows = list.map(function (w) {
      return '<div class="wrow"><div class="wrow-main"><div><div class="wrow-k jp">' + esc(w.k) + '<small>' + esc(w.r) + '</small></div>' +
        '<div class="wrow-m">' + esc(w.m) + '</div></div></div><button class="link-btn" data-del="' + w.id + '">删除</button></div>';
    }).join('');
    openSheet('<div class="sheet-title">自建词（' + list.length + '）</div><div class="list">' +
      (rows || '<div class="empty-inline">还没有自建词</div>') + '</div>',
      function (root) {
        $$('[data-del]', root).forEach(function (btn) {
          btn.addEventListener('click', function () {
            Store.removeCustom(btn.getAttribute('data-del'));
            toast('已删除');
            openCustomList();
            render();
          });
        });
      });
  }

  function openBackupImport() {
    openSheet(
      '<div class="sheet-title">导入备份</div>' +
      '<div class="hint" style="margin-top:0">选择之前导出的 JSON 文件，或把内容粘贴到下面。导入会覆盖现在的学习记录。</div>' +
      '<label class="file">选择文件<input type="file" id="bk-file" accept=".json,application/json"></label>' +
      '<textarea class="ta" id="bk-text" rows="5" placeholder="或在此粘贴备份内容"></textarea>' +
      '<div class="sheet-actions"><button class="btn ghost" data-sheet-close="1">取消</button><button class="btn primary" id="bk-ok">导入并覆盖</button></div>',
      function (root) {
        var file = $('#bk-file', root), text = $('#bk-text', root);
        file.addEventListener('change', function () {
          var f = file.files && file.files[0];
          if (!f) return;
          var reader = new FileReader();
          reader.onload = function () { text.value = String(reader.result || ''); };
          reader.onerror = function () { toast('读取文件失败'); };
          reader.readAsText(f);
        });
        $('#bk-ok', root).addEventListener('click', function () {
          var v = text.value.trim();
          if (!v) { toast('请先选择文件或粘贴内容'); return; }
          try { Store.importJSON(v); } catch (err) { toast('导入失败：' + err.message); return; }
          closeSheet();
          session = null; quiz = null;
          toast('备份已导入');
          render();
        });
      }
    );
  }

  function openReset() {
    openSheet(
      '<div class="sheet-title">清空全部数据？</div>' +
      '<div class="hint" style="margin-top:0">学习记录、错题本和自建词都会被删除，无法恢复。建议先导出备份。</div>' +
      '<div class="sheet-actions"><button class="btn ghost" data-sheet-close="1">取消</button><button class="btn danger" id="rs-ok">确认清空</button></div>',
      function (root) {
        $('#rs-ok', root).addEventListener('click', function () {
          Store.reset();
          session = null; quiz = null;
          closeSheet();
          toast('已清空');
          render();
        });
      }
    );
  }

  var deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    if (currentRoute() === 'me') render();
  });

  function viewMe() {
    return {
      render: function () {
        var s = Store.stats();
        var st = s.settings;
        var total = Math.max(1, s.total);
        var installHTML = deferredPrompt
          ? '<button class="btn primary block" data-act="install">添加到主屏幕</button>'
          : '<div class="hint" style="margin-top:0">安卓 Chrome：点右上角菜单 →「添加到主屏幕」或「安装应用」。<br>iPhone Safari：点底部分享按钮 →「添加到主屏幕」。</div>';
        return '' +
          '<h1 class="h1">我的</h1>' +
          '<section class="card">' +
            '<div class="card-title">学习统计</div>' +
            '<div class="meter"><i class="m1" style="width:' + (s.mastered / total * 100).toFixed(1) + '%"></i>' +
              '<i class="m2" style="width:' + (s.learning / total * 100).toFixed(1) + '%"></i>' +
              '<i class="m3" style="width:' + (s.fresh / total * 100).toFixed(1) + '%"></i></div>' +
            '<div class="legend"><span><i style="background:var(--ok)"></i>已掌握 ' + s.mastered + '</span>' +
              '<span><i style="background:var(--warn)"></i>学习中 ' + s.learning + '</span>' +
              '<span><i style="background:var(--line)"></i>未学 ' + s.fresh + '</span></div>' +
            '<div style="height:10px"></div>' +
            kv('连续学习', s.streak + ' 天') +
            kv('累计学习', s.days + ' 天') +
            kv('学习正确率', s.accuracy == null ? '—' : s.accuracy + '%') +
            kv('测验正确率', s.quizAccuracy == null ? '—' : s.quizAccuracy + '%') +
            kv('语法已掌握', s.grammarKnown + ' / ' + s.grammarTotal) +
          '</section>' +
          '<section class="card">' +
            '<div class="card-title">学习设置</div>' +
            stepperHTML('dailyNew', st.dailyNew) +
            stepperHTML('dailyGoal', st.dailyGoal) +
            toggleHTML('showKana', '显示假名', '单词卡正面显示读音', st.showKana) +
            toggleHTML('autoSpeak', '自动朗读', '翻开单词卡时朗读单词', st.autoSpeak) +
          '</section>' +
          '<section class="card">' +
            '<div class="card-title">词库</div>' +
            kv('内置词库', s.builtinCount + ' 词') +
            kv('自建词库', s.customCount + ' 词') +
            '<div class="stack" style="margin-top:12px">' +
              '<button class="btn ghost block" data-act="import-words">导入词表</button>' +
              (s.customCount ? '<button class="btn ghost block" data-act="manage-words">管理自建词</button>' : '') +
            '</div>' +
          '</section>' +
          '<section class="card">' +
            '<div class="card-title">数据备份</div>' +
            '<div class="stack">' +
              '<button class="btn ghost block" data-act="export">导出备份</button>' +
              '<button class="btn ghost block" data-act="import-backup">导入备份</button>' +
              '<button class="btn danger block" data-act="reset">清空全部数据</button>' +
            '</div>' +
            '<div class="hint">学习记录只保存在这台设备的浏览器里。清除浏览器数据、换手机或卸载前，请先导出备份。</div>' +
          '</section>' +
          '<section class="card"><div class="card-title">安装到手机</div>' + installHTML + '</section>' +
          '<div class="foot">N2 学習帳 · 1.0 · 数据保存在本机，可离线使用</div>';
      },
      bind: function () {
        on('[data-step]', function (e, el) {
          var key = el.getAttribute('data-step');
          var d = parseInt(el.getAttribute('data-delta'), 10);
          var c = STEP[key];
          var next = Math.min(c.max, Math.max(c.min, Store.settings()[key] + d));
          if (next === Store.settings()[key]) return;
          Store.setSetting(key, next);
          render();
        });
        on('[data-toggle]', function (e, el) {
          var key = el.getAttribute('data-toggle');
          Store.setSetting(key, !Store.settings()[key]);
          render();
        });
        on('[data-act="import-words"]', openWordImport);
        on('[data-act="manage-words"]', openCustomList);
        on('[data-act="export"]', exportBackup);
        on('[data-act="import-backup"]', openBackupImport);
        on('[data-act="reset"]', openReset);
        on('[data-act="install"]', function () {
          if (!deferredPrompt) return;
          deferredPrompt.prompt();
          deferredPrompt.userChoice.then(function () { deferredPrompt = null; render(); });
        });
      }
    };
  }

  var routes = { home: viewHome, study: viewStudy, quiz: viewQuiz, grammar: viewGrammar, wrong: viewWrong, me: viewMe };

  // ---------- 键盘快捷键（桌面调试用） ----------
  document.addEventListener('keydown', function (e) {
    var name = currentRoute();
    if (name === 'study' && session && !session.finished) {
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flipCard(); }
      else if (e.key === '1' || e.key === '2' || e.key === '3') { rateCard(parseInt(e.key, 10) - 1); }
    } else if (name === 'quiz' && quiz && !quiz.finished) {
      if (e.key >= '1' && e.key <= '4') answerQuiz(parseInt(e.key, 10) - 1);
      else if (e.key === 'Enter') { e.preventDefault(); nextQuiz(); }
    }
  });

  // ---------- 自检（?selftest=1）：在临时数据上验证核心逻辑 ----------
  function isKana(s) {
    if (!s) return false;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      var ok = (c >= 0x3041 && c <= 0x3096) || (c >= 0x30A1 && c <= 0x30FA) || c === 0x30FC || c === 0x30FB;
      if (!ok) return false;
    }
    return true;
  }
  function runSelfTest() {
    var out = [];
    function ok(name, cond, extra) { out.push((cond ? 'PASS ' : 'FAIL ') + name + (extra ? ' :: ' + extra : '')); }
    try {
      Store.withSandbox(function () {
        var words = Store.words();
        ok('vocab loaded', words.length >= 150, words.length + ' words');
        var badField = words.filter(function (w) { return !w.k || !w.m; });
        ok('vocab fields complete', badField.length === 0, badField.length ? badField[0].k : '');
        var badKana = words.filter(function (w) { return w.r && !isKana(w.r.split('／').join('')); });
        ok('readings are kana', badKana.length === 0, badKana.length ? badKana[0].k + '=' + badKana[0].r : '');
        var seen = {}, dups = [];
        words.forEach(function (w) { var key = w.k + '|' + w.r + '|' + w.m; if (seen[key]) dups.push(w.k); seen[key] = 1; });
        ok('no duplicate words', dups.length === 0, dups.join(','));
        var rs1 = Store.setReadScore(words[0].id, 84);
        ok('read score below 85 not pass', rs1.pass === false && rs1.best === 84);
        var rs2 = Store.setReadScore(words[0].id, 91);
        ok('read score keeps best and passes at 85', rs2.best === 91 && rs2.pass === true && rs2.tries === 2);
        var gs = Store.grammar();
        ok('grammar loaded', gs.length >= 40, gs.length + ' items');
        var badG = gs.filter(function (g) { return !g.g || !g.c || !g.m || !g.e || !g.z; });
        ok('grammar fields complete', badG.length === 0, badG.length ? badG[0].g : '');

        var now = new Date(2026, 0, 5, 10, 0, 0).getTime();
        var DAY = 86400000;
        var id = words[0].id;
        ok('new quota full', Store.newQuotaLeft(now) === 15);
        Store.rate(id, 2, now);
        ok('good on new card -> 2 days', Store.card(id).i === 2, 'i=' + Store.card(id).i);
        ok('not due today', Store.due(now).indexOf(id) === -1);
        ok('due in two days', Store.due(now + 2 * DAY).indexOf(id) >= 0);
        Store.rate(id, 1, now + 2 * DAY);
        ok('hard does not lengthen interval', Store.card(id).i === 2, 'i=' + Store.card(id).i);
        Store.rate(id, 2, now + 4 * DAY);
        ok('next good -> 5 days', Store.card(id).i === 5, 'i=' + Store.card(id).i);
        Store.rate(id, 0, now + 9 * DAY);
        ok('again -> interval 0', Store.card(id).i === 0);
        ok('again -> due now', Store.due(now + 9 * DAY).indexOf(id) >= 0);
        ok('new quota used', Store.newQuotaLeft(now) === 14, 'left=' + Store.newQuotaLeft(now));
        var s = Store.stats(now + 9 * DAY);
        ok('streak recorded', s.streak >= 1, 'streak=' + s.streak);
        ok('today log', s.todayStudied === 1, 'today=' + s.todayStudied);
        ok('accuracy', s.accuracy === 50, 'acc=' + s.accuracy);

        Store.addWrong(words[1].id, now);
        ok('wrong added', Store.wrongList().length === 1);
        ok('wrong becomes due', Store.due(now).indexOf(words[1].id) >= 0);
        Store.removeWrong(words[1].id);
        ok('wrong removed', Store.wrongList().length === 0);

        var res = Store.importWords('テスト単語,てすとたんご,测试词\nサンプル,さんぷる,样本\nテスト単語,てすとたんご,测试词\n坏行\n');
        ok('custom import counts', res.added === 2 && res.skipped === 1 && res.invalid === 1, JSON.stringify(res));
        ok('custom in deck', Store.words().length === words.length + 2);

        var json = Store.exportJSON();
        Store.importJSON(json);
        ok('backup roundtrip', Store.words().length === words.length + 2 && Store.wrongList().length === 0);
        ok('read score survives backup', Store.readScore(words[0].id).best === 91);

        var q = buildQuiz('k2m', 'all', 10);
        var wellFormed = q && q.items.length === 10 && q.items.every(function (x) {
          return x.opts.length === 4 && x.opts.filter(function (o) { return o.id === x.id; }).length === 1;
        });
        ok('vocab quiz built', !!wellFormed);
        ok('grammar quiz built', !!buildQuiz('grammar', 'all', 5));
        ok('reverse quiz built', !!buildQuiz('m2k', 'all', 5));
        ok('tiny pool rejected', buildQuiz('k2m', 'wrong', 5) === null);
        quiz = buildQuiz('k2m', 'all', 10);
        for (var qi = 0; qi < 10; qi++) { answerQuiz(0); nextQuiz(); }
        ok('quiz loop finishes', quiz.finished && quiz.correct + quiz.wrong.length === 10, 'c=' + quiz.correct + ' w=' + quiz.wrong.length);
        ok('quiz logged', Store.stats().quizAccuracy != null);
        quiz = null;
        session = buildSession(false);
        var before = session.ids.length;
        ok('session has cards', before >= 1, 'n=' + before);
        rateCard(2); rateCard(1); rateCard(0);
        ok('rating without flip is blocked', session.idx === 0 && session.done === 0);
        flipCard(); rateCard(0);
        ok('again re-queues card', session.ids.length === before + 1 && session.idx === 1, 'len=' + session.ids.length);
        session = null;
      });
    } catch (e) { out.push('ERROR ' + e.message); }
    var pre = document.createElement('pre');
    pre.id = 'selftest';
    pre.textContent = out.join('\n');
    app.innerHTML = '';
    app.appendChild(pre);
  }

  // ---------- 启动 ----------
  if (location.search.indexOf('selftest=1') >= 0) { runSelfTest(); return; }

  window.addEventListener('hashchange', render);
  render();

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    var hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (hadController) location.reload();
      hadController = true;
    });
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* 离线缓存不可用不影响使用 */ });
    });
  }
})();
