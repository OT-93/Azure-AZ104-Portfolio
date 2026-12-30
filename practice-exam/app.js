/* AZ-104 Practice Exam — offline simulator. No external dependencies. */
(function () {
  'use strict';

  var APP_VERSION = '1.5.0';
  var POOL = (window.AZQ || []).slice();

  var DOMAINS = [
    { id: 'identity', name: 'Manage Azure identities and governance', short: 'Identity & governance', weight: '20–25%', w: 22.5, color: '#3b9bff', path: 'https://learn.microsoft.com/en-us/training/paths/az-104-manage-identities-governance/' },
    { id: 'storage', name: 'Implement and manage storage', short: 'Storage', weight: '15–20%', w: 17.5, color: '#22c55e', path: 'https://learn.microsoft.com/en-us/training/paths/az-104-manage-storage/' },
    { id: 'compute', name: 'Deploy and manage Azure compute resources', short: 'Compute', weight: '20–25%', w: 22.5, color: '#f59e0b', path: 'https://learn.microsoft.com/en-us/training/paths/az-104-manage-compute-resources/' },
    { id: 'network', name: 'Implement and manage virtual networking', short: 'Networking', weight: '15–20%', w: 17.5, color: '#a855f7', path: 'https://learn.microsoft.com/en-us/training/paths/az-104-manage-virtual-networks/' },
    { id: 'monitor', name: 'Monitor and maintain Azure resources', short: 'Monitor & backup', weight: '10–15%', w: 12.5, color: '#ef4444', path: 'https://learn.microsoft.com/en-us/training/paths/az-104-monitor-backup-resources/' }
  ];
  var DOMAIN_BY_ID = {};
  DOMAINS.forEach(function (d) { DOMAIN_BY_ID[d.id] = d; });

  var MODES = [
    { min: 100, n: 50, label: 'Full exam', tag: 'Real exam' },
    { min: 60, n: 30, label: 'Long practice' },
    { min: 40, n: 20, label: 'Medium practice' },
    { min: 20, n: 10, label: 'Quick practice' }
  ];

  var TYPE_LABEL = {
    single: 'Multiple choice',
    multi: 'Multiple select',
    yesno: 'Yes / No series',
    goal: 'Problem / solution',
    order: 'Build list (sequence)',
    drop: 'Hot area (drop-down)',
    match: 'Drag and drop (match)'
  };

  var Q_BY_ID = {};
  POOL.forEach(function (q) { Q_BY_ID[q.id] = q; });

  // ---------- storage ----------
  var LS = {
    get: function (k, def) { try { var v = localStorage.getItem('az104.' + k); return v ? JSON.parse(v) : def; } catch (e) { return def; } },
    set: function (k, v) { try { localStorage.setItem('az104.' + k, JSON.stringify(v)); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem('az104.' + k); } catch (e) {} }
  };
  var settings = LS.get('settings', { theme: 'dark', shuffle: true, preferUnseen: true, modeIdx: 0, practiceDomains: DOMAINS.map(function (d) { return d.id; }), practiceN: 20 });
  document.documentElement.setAttribute('data-theme', settings.theme);

  // ---------- utils ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function fmt(s) {
    var h = esc(s);
    h = h.replace(/`([^`]+)`/g, '<code>$1</code>');
    h = h.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    return h;
  }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function range(n) { var r = []; for (var i = 0; i < n; i++) r.push(i); return r; }
  function letter(i) { return String.fromCharCode(65 + i); }
  function fmtTime(ms) {
    if (ms < 0) ms = 0;
    var s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
    return (h ? h + ':' : '') + (h && m < 10 ? '0' : '') + m + ':' + (ss < 10 ? '0' : '') + ss;
  }
  function $(sel) { return document.querySelector(sel); }
  function toast(msg) {
    var t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 1800);
  }
  function modal(title, text, buttons) {
    var root = $('#modal-root');
    var html = '<div class="modal-back"><div class="modal" role="dialog" aria-modal="true"><h3>' + esc(title) + '</h3><p>' + esc(text) + '</p><div class="actions">';
    buttons.forEach(function (b, i) { html += '<button class="btn ' + (b.cls || '') + '" data-mi="' + i + '">' + esc(b.label) + '</button>'; });
    html += '</div></div></div>';
    root.innerHTML = html;
    root.querySelectorAll('[data-mi]').forEach(function (el) {
      el.onclick = function () { var b = buttons[+el.getAttribute('data-mi')]; root.innerHTML = ''; if (b.fn) b.fn(); };
    });
  }

  // ---------- question helpers ----------
  function maxPoints(q) {
    switch (q.t) {
      case 'single': case 'goal': return 1;
      case 'multi': return q.a.length;
      case 'yesno': return q.st.length;
      case 'order': return q.a.length;
      case 'drop': return q.slots.length;
      case 'match': return q.items.length;
    }
    return 1;
  }
  function isAnswered(q, ans) {
    if (ans == null) return false;
    switch (q.t) {
      case 'single': return typeof ans === 'number';
      case 'goal': return typeof ans === 'boolean';
      case 'multi': return ans.length > 0;
      case 'yesno': return ans.every(function (v) { return typeof v === 'boolean'; });
      case 'order': return ans.length > 0;
      case 'drop': return ans.every(function (v) { return typeof v === 'number'; });
      case 'match': return ans.every(function (v) { return typeof v === 'number'; });
    }
    return false;
  }
  function earned(q, ans) {
    if (ans == null) return 0;
    var e = 0, i;
    switch (q.t) {
      case 'single': return ans === q.a ? 1 : 0;
      case 'goal': return ans === q.a ? 1 : 0;
      case 'multi': ans.forEach(function (x) { if (q.a.indexOf(x) >= 0) e++; }); return e;
      case 'yesno': for (i = 0; i < q.st.length; i++) if (ans[i] === q.a[i]) e++; return e;
      case 'order': for (i = 0; i < q.a.length; i++) if (ans[i] === q.a[i]) e++; return e;
      case 'drop': for (i = 0; i < q.slots.length; i++) if (ans[i] === q.slots[i].a) e++; return e;
      case 'match': for (i = 0; i < q.items.length; i++) if (ans[i] === q.a[i]) e++; return e;
    }
    return 0;
  }
  function instruction(q) {
    switch (q.t) {
      case 'single': return 'Select the correct answer.';
      case 'multi': return 'Each correct answer presents part of the solution. Choose ' + numWord(q.a.length) + '. NOTE: Each correct selection is worth one point.';
      case 'yesno': return 'For each of the following statements, select Yes if the statement is true. Otherwise, select No. NOTE: Each correct selection is worth one point.';
      case 'goal': return 'Does the solution meet the goal?';
      case 'order': return 'To answer, move the appropriate actions from the list of actions to the answer area and arrange them in the correct order. Tap an action to add it, then use the arrows to reorder.';
      case 'drop': return 'To answer, select the appropriate options in the answer area. NOTE: Each correct selection is worth one point.';
      case 'match': return 'To answer, drag the appropriate values to the correct targets. Each value may be used once, more than once, or not at all. Tap a value, then tap a target. NOTE: Each correct selection is worth one point.';
    }
    return '';
  }
  function numWord(n) { return ['zero', 'one', 'two', 'three', 'four', 'five'][n] || String(n); }
  function emptyAnswer(q) {
    switch (q.t) {
      case 'multi': case 'order': return [];
      case 'yesno': return q.st.map(function () { return null; });
      case 'drop': return q.slots.map(function () { return null; });
      case 'match': return q.items.map(function () { return null; });
    }
    return null;
  }

  // ---------- exam building ----------
  function apportion(n, domainIds) {
    var ds = DOMAINS.filter(function (d) { return domainIds.indexOf(d.id) >= 0; });
    var tw = ds.reduce(function (s, d) { return s + d.w; }, 0);
    var res = {}, rems = [], used = 0;
    ds.forEach(function (d) { var x = n * d.w / tw; res[d.id] = Math.floor(x); used += res[d.id]; rems.push({ id: d.id, r: x - Math.floor(x) }); });
    rems.sort(function (a, b) { return b.r - a.r; });
    for (var i = 0; used < n; i++, used++) res[rems[i % rems.length].id]++;
    return res;
  }
  function pick(pool, k, preferUnseen) {
    var seen = LS.get('seen', {});
    var s = shuffle(pool);
    if (preferUnseen) s.sort(function (a, b) { return (seen[a.id] || 0) - (seen[b.id] || 0); });
    return s.slice(0, k);
  }
  function makePerm(q) {
    var p = {};
    var sh = settings.shuffle;
    if (q.t === 'single' || q.t === 'multi') p.o = sh ? shuffle(range(q.o.length)) : range(q.o.length);
    if (q.t === 'order') p.o = shuffle(range(q.o.length));
    if (q.t === 'match') p.v = sh ? shuffle(range(q.o.length)) : range(q.o.length);
    if (q.t === 'drop') p.s = q.slots.map(function (s) { return (sh && !s.fixed) ? shuffle(range(s.o.length)) : range(s.o.length); });
    return p;
  }
  function newExam(opts) {
    var qs = [];
    if (opts.ids) {
      qs = opts.ids.map(function (id) { return Q_BY_ID[id]; }).filter(Boolean);
    } else {
      var counts = apportion(opts.n, opts.domains);
      Object.keys(counts).forEach(function (d) {
        var poolD = POOL.filter(function (q) { return q.d === d; });
        qs = qs.concat(pick(poolD, counts[d], settings.preferUnseen));
      });
      if (qs.length < opts.n) {
        var have = {}; qs.forEach(function (q) { have[q.id] = 1; });
        var rest = POOL.filter(function (q) { return !have[q.id] && opts.domains.indexOf(q.d) >= 0; });
        qs = qs.concat(pick(rest, opts.n - qs.length, settings.preferUnseen));
      }
      qs = shuffle(qs);
    }
    var ex = {
      v: 1, mode: opts.mode, minutes: opts.minutes || 0, timed: !!opts.minutes,
      qids: qs.map(function (q) { return q.id; }),
      perms: {}, answers: {}, flags: {}, revealed: {},
      idx: 0, remainingMs: (opts.minutes || 0) * 60000, elapsedMs: 0,
      started: Date.now(), instant: !!opts.instant, title: opts.title
    };
    qs.forEach(function (q) { ex.perms[q.id] = makePerm(q); ex.answers[q.id] = emptyAnswer(q); });
    return ex;
  }

  // ---------- app state ----------
  var exam = LS.get('current', null);
  if (exam && (!exam.qids || exam.qids.some(function (id) { return !Q_BY_ID[id]; }))) { exam = null; LS.del('current'); }
  var view = 'home';
  var updateReady = false; // set when a new version took control (see updates, below)
  var lastResult = null;
  var armed = null; // match UI: {kind:'value'|'slot', i}
  var timerHandle = null, lastTick = 0;
  var reviewFilter = 'all';

  function saveExam() { if (exam) LS.set('current', exam); }

  function render() {
    if (updateReady && view === 'home') { applyUpdate(); return; }
    stopTimer();
    var app = $('#app');
    if (view === 'home') app.innerHTML = homeHTML();
    else if (view === 'exam') { app.innerHTML = examHTML(); startTimer(); }
    else if (view === 'review') { app.innerHTML = reviewHTML(); startTimer(); }
    else if (view === 'results') app.innerHTML = resultsHTML();
    bind();
    if (view === 'exam') { var w = $('.qwrap'); if (w) w.focus && w.focus(); }
  }

  // ---------- HOME ----------
  function homeHTML() {
    var hist = LS.get('history', []);
    var missed = LS.get('missed', {});
    var missedIds = Object.keys(missed).filter(function (id) { return Q_BY_ID[id]; });
    var seen = LS.get('seen', {});
    var seenCount = POOL.filter(function (q) { return seen[q.id]; }).length;
    var best = hist.length ? Math.max.apply(null, hist.map(function (h) { return h.scaled; })) : null;
    var avg = hist.length ? Math.round(hist.reduce(function (s, h) { return s + h.scaled; }, 0) / hist.length) : null;
    var counts = {}; POOL.forEach(function (q) { counts[q.d] = (counts[q.d] || 0) + 1; });

    var h = '<div class="wrap">';
    h += '<div class="hero"><img class="logo" src="icons/icon-192-v2.png" alt=""><div><h1>AZ-104 Practice Exam</h1><p>Microsoft Azure Administrator · offline simulator</p></div><div class="spacer"></div>' +
      '<button class="icon-btn" data-act="theme" aria-label="Toggle theme">' + (settings.theme === 'dark' ? '☀︎' : '☾') + '</button></div>';

    if (exam) {
      var answered = exam.qids.filter(function (id) { return isAnswered(Q_BY_ID[id], exam.answers[id]); }).length;
      h += '<div class="card" style="border-color:var(--accent)"><div class="row"><div style="flex:1"><strong>Exam in progress</strong><div class="note">' + esc(exam.title) + ' · ' + answered + '/' + exam.qids.length + ' answered' + (exam.timed ? ' · ' + fmtTime(exam.remainingMs) + ' left' : '') + '</div></div>' +
        '<button class="btn primary" data-act="resume">Resume</button><button class="btn ghost" data-act="discard">Discard</button></div></div>';
    }

    h += '<div class="section-title">Exam simulation</div><div class="grid modes">';
    MODES.forEach(function (m, i) {
      h += '<button class="card mode' + (settings.modeIdx === i ? ' selected' : '') + '" data-act="mode" data-i="' + i + '">' +
        (m.tag ? '<span class="tag">' + m.tag + '</span>' : '') +
        '<div class="big">' + m.min + '<small>min</small></div><div><strong>' + m.n + ' questions</strong></div><div class="sub">' + m.label + '</div></button>';
    });
    h += '</div>';
    h += '<div class="card" style="margin-top:12px"><label class="toggle"><input type="checkbox" data-set="shuffle"' + (settings.shuffle ? ' checked' : '') + '> Shuffle answer order</label>' +
      '<label class="toggle"><input type="checkbox" data-set="preferUnseen"' + (settings.preferUnseen ? ' checked' : '') + '> Prefer questions I haven\'t seen yet</label>' +
      '<div class="note">Questions are picked across the 5 skill areas in proportion to the official weights. Score is shown on the 1–1000 scale; 700 passes.</div></div>';
    h += '<div class="start-bar"><button class="btn primary" data-act="start-exam">Start ' + MODES[settings.modeIdx].min + '-minute exam</button></div>';

    h += '<div class="section-title">Practice by skill area · instant feedback</div><div class="card"><div class="domain-pick">';
    DOMAINS.forEach(function (d) {
      var on = settings.practiceDomains.indexOf(d.id) >= 0;
      h += '<label><input type="checkbox" data-dom="' + d.id + '"' + (on ? ' checked' : '') + '><span style="width:10px;height:10px;border-radius:3px;background:' + d.color + '"></span><span>' + esc(d.name) + ' <span class="note">(' + d.weight + ')</span></span><span class="cnt">' + (counts[d.id] || 0) + ' q</span></label>';
    });
    h += '</div><div class="row" style="margin-top:12px">';
    [10, 20, 40, 0].forEach(function (n) {
      h += '<button class="chip' + (settings.practiceN === n ? ' on' : '') + '" data-act="pn" data-n="' + n + '">' + (n ? n + ' questions' : 'All') + '</button>';
    });
    h += '</div><div class="start-bar"><button class="btn primary" data-act="start-practice">Start practice</button>' +
      '<button class="btn" data-act="start-missed"' + (missedIds.length ? '' : ' disabled') + '>Retry mistakes (' + missedIds.length + ')</button></div></div>';

    h += '<div class="section-title">Your progress</div><div class="stats">' +
      stat(hist.length, 'Exams taken') + stat(best == null ? '–' : best, 'Best score') + stat(avg == null ? '–' : avg, 'Average score') +
      stat(Math.round(100 * seenCount / Math.max(1, POOL.length)) + '%', 'Pool seen (' + seenCount + '/' + POOL.length + ')') + '</div>';
    if (hist.length) {
      h += '<div class="card" style="margin-top:12px">';
      hist.slice(-10).reverse().forEach(function (r) {
        h += '<div class="history-item"><div><strong>' + esc(r.title) + '</strong><div class="note">' + new Date(r.date).toLocaleString() + '</div></div><div class="row"><strong>' + r.scaled + '</strong><span class="pill ' + (r.pass ? 'pass' : 'fail') + '">' + (r.pass ? 'PASS' : 'FAIL') + '</span></div></div>';
      });
      h += '<div style="margin-top:8px"><button class="btn ghost" data-act="reset">Reset progress</button></div></div>';
    }

    h += '<div class="section-title">About the real exam</div><div class="card note" style="font-size:14px;line-height:1.7">' +
      '• <strong>Duration:</strong> 100 minutes (role-based exam without labs; seat time 120 min).<br>' +
      '• <strong>Questions:</strong> Microsoft says most exams have about 40–60 questions. This app uses 50 for the full mode.<br>' +
      '• <strong>Passing score:</strong> 700 on a 1–1000 scaled score. No penalty for wrong answers; multi-part questions give one point per correct part.<br>' +
      '• <strong>Question types</strong> shown in the official exam sandbox include multiple choice, build list, drag and drop, hot area, case studies, and active screen.<br>' +
      '• <strong>Note:</strong> the real scaling is not public, so the score here is an estimate (points earned × 1000).<br>' +
      '• Skills outline version: April 17, 2026. Sources: <a href="https://learn.microsoft.com/en-us/credentials/certifications/azure-administrator/?practice-assessment-type=certification" target="_blank" rel="noopener">AZ-104 certification page</a>, ' +
      '<a href="https://learn.microsoft.com/en-us/credentials/certifications/resources/study-guides/az-104" target="_blank" rel="noopener">study guide</a>, ' +
      '<a href="https://learn.microsoft.com/en-us/credentials/support/exam-duration-exam-experience" target="_blank" rel="noopener">exam duration and experience</a>, ' +
      '<a href="https://learn.microsoft.com/en-us/credentials/certifications/exam-scoring-reports" target="_blank" rel="noopener">exam scoring</a>.</div>';
    h += '<p class="note" style="text-align:center;margin-top:18px">Pool: ' + POOL.length + ' original questions · v' + APP_VERSION + ' · works offline</p>';
    h += '</div>';
    return h;
  }
  function stat(v, l) { return '<div class="card stat"><div class="v">' + esc(v) + '</div><div class="l">' + esc(l) + '</div></div>'; }

  // ---------- EXAM ----------
  function curQ() { return Q_BY_ID[exam.qids[exam.idx]]; }

  function examHTML() {
    var q = curQ(), id = q.id, ans = exam.answers[id];
    var n = exam.qids.length;
    var answered = exam.qids.filter(function (x) { return isAnswered(Q_BY_ID[x], exam.answers[x]); }).length;
    var h = '<div class="exam-top"><div class="inner">' +
      (exam.timed ? '<div class="timer" id="timer">' + fmtTime(exam.remainingMs) + '</div>' : '<div class="timer" id="timer">' + fmtTime(exam.elapsedMs) + '</div>') +
      '<div class="qcount">Question ' + (exam.idx + 1) + ' of ' + n + '</div><div class="spacer"></div>' +
      '<button class="icon-btn" data-act="home-from-exam" title="Save and go home">⌂</button></div>' +
      '<div class="progress"><div style="width:' + Math.round(100 * answered / n) + '%"></div></div></div>';
    h += '<div class="qwrap" tabindex="-1">';
    var revealed = exam.instant && exam.revealed[id];
    h += questionBody(q, ans, exam.perms[id], { review: revealed, interactive: !revealed, hideMeta: !exam.instant });
    if (exam.instant && revealed) h += feedbackHTML(q, ans, exam.perms[id]);
    h += lessonHTML(q);
    h += '</div>';
    var flagged = !!exam.flags[id];
    h += '<div class="exam-bottom"><div class="inner">' +
      '<button class="btn" data-act="prev"' + (exam.idx === 0 ? ' disabled' : '') + '>‹ <span class="lbl">Previous</span></button>' +
      '<button class="btn flag-btn' + (flagged ? ' on' : '') + '" data-act="flag">⚑ <span class="lbl">' + (flagged ? 'Marked' : 'Mark for review') + '</span></button>' +
      '<div class="grow"></div>' +
      '<button class="btn" data-act="review-screen">▦ <span class="lbl">Review</span></button>';
    if (exam.instant && !revealed) h += '<button class="btn primary" data-act="check"' + (isAnswered(q, ans) ? '' : ' disabled') + '>Check</button>';
    else if (exam.idx < n - 1) h += '<button class="btn primary" data-act="next"><span class="lbl">Next</span> ›</button>';
    else h += '<button class="btn primary" data-act="review-screen">Finish ›</button>';
    h += '</div></div>';
    return h;
  }

  function questionBody(q, ans, perm, o) {
    var d = DOMAIN_BY_ID[q.d];
    var h = '<div class="qmeta"><span class="badge type">' + TYPE_LABEL[q.t] + '</span>' + (o.hideMeta ? '' : '<span class="badge" style="color:' + d.color + '">' + esc(d.short) + '</span>' + (q.s ? '<span class="badge">' + esc(q.s) + '</span>' : '')) + '</div>';
    h += '<div class="qtext">' + fmt(q.q) + '</div>';
    if (q.t === 'goal') h += '<div class="lockinfo">This question is part of a series that presents the same scenario. Each question has a unique solution that might meet the stated goal. On the real exam, after you answer a question in this section you can\'t return to it.</div>';
    h += '<div class="instr">' + esc(instruction(q)) + '</div>';
    var dis = o.interactive ? '' : ' disabled';
    var i, j;
    switch (q.t) {
      case 'single':
      case 'multi':
        h += '<div class="opts">';
        perm.o.forEach(function (oi, pos) {
          var on = q.t === 'single' ? ans === oi : (ans || []).indexOf(oi) >= 0;
          var cls = 'opt' + (q.t === 'multi' ? ' multi' : '') + (on ? ' on' : '');
          if (o.review) {
            var correct = q.t === 'single' ? q.a === oi : q.a.indexOf(oi) >= 0;
            if (correct) cls += ' correct'; else if (on) cls += ' wrong';
          }
          h += '<button class="' + cls + '" data-act="opt" data-oi="' + oi + '"' + dis + '><span class="key">' + letter(pos) + '</span><span>' + fmt(q.o[oi]) + '</span></button>';
        });
        h += '</div>';
        break;
      case 'goal':
        h += '<div class="opts">';
        [true, false].forEach(function (v, pos) {
          var on = ans === v, cls = 'opt' + (on ? ' on' : '');
          if (o.review) { if (q.a === v) cls += ' correct'; else if (on) cls += ' wrong'; }
          h += '<button class="' + cls + '" data-act="goal" data-v="' + v + '"' + dis + '><span class="key">' + letter(pos) + '</span><span>' + (v ? 'Yes' : 'No') + '</span></button>';
        });
        h += '</div>';
        break;
      case 'yesno':
        h += '<table class="yn"><tr><th>Statements</th><th>Yes</th><th>No</th></tr>';
        q.st.forEach(function (st, si) {
          h += '<tr><td>' + fmt(st) + '</td>';
          [true, false].forEach(function (v) {
            var on = ans && ans[si] === v, cls = 'yn-btn' + (on ? ' on' : '');
            if (o.review) { if (q.a[si] === v) cls += ' correct'; else if (on) cls += ' wrong'; }
            h += '<td class="c"><button class="' + cls + '" data-act="yn" data-si="' + si + '" data-v="' + v + '"' + dis + ' aria-label="' + (v ? 'Yes' : 'No') + '">' + (on ? '●' : '') + '</button></td>';
          });
          h += '</tr>';
        });
        h += '</table>';
        break;
      case 'order':
        var chosen = ans || [];
        h += '<div class="dnd"><div><h4>Actions</h4><div class="pane">';
        perm.o.forEach(function (oi) {
          if (chosen.indexOf(oi) >= 0) return;
          h += '<div class="item add" ' + (o.interactive ? 'data-act="ord-add" data-oi="' + oi + '"' : '') + '><span class="txt">' + fmt(q.o[oi]) + '</span></div>';
        });
        h += '</div></div><div><h4>Answer area</h4><div class="pane">';
        if (!chosen.length) h += '<div class="note" style="padding:8px">Tap actions to add them here, in order.</div>';
        chosen.forEach(function (oi, pos) {
          var cls = 'item placed';
          if (o.review) cls += (q.a[pos] === oi ? ' correct' : ' wrong');
          h += '<div class="' + cls + '"><span class="num">' + (pos + 1) + '</span><span class="txt">' + fmt(q.o[oi]) + '</span>';
          if (o.interactive) h += '<span class="ctl"><button data-act="ord-up" data-pos="' + pos + '" aria-label="Move up">↑</button><button data-act="ord-down" data-pos="' + pos + '" aria-label="Move down">↓</button><button data-act="ord-del" data-pos="' + pos + '" aria-label="Remove">✕</button></span>';
          h += '</div>';
        });
        h += '</div></div></div>';
        break;
      case 'drop':
        if (q.code) {
          var parts = esc(q.code).split(/\{(\d+)\}/);
          h += '<div class="code-block">';
          for (i = 0; i < parts.length; i++) {
            if (i % 2 === 0) h += parts[i];
            else h += dropSelect(q, ans, perm, +parts[i], o);
          }
          h += '</div>';
        } else {
          h += '<div class="hot">';
          q.slots.forEach(function (s, si) { h += '<div class="hrow"><div>' + fmt(s.l) + '</div>' + dropSelect(q, ans, perm, si, o) + '</div>'; });
          h += '</div>';
        }
        break;
      case 'match':
        h += '<div class="match-values" aria-label="Values">';
        perm.v.forEach(function (vi) {
          var isArmed = armed && armed.kind === 'value' && armed.i === vi;
          h += '<button class="vchip' + (isArmed ? ' armed' : '') + '" data-act="m-val" data-vi="' + vi + '"' + dis + '>' + fmt(q.o[vi]) + '</button>';
        });
        h += '</div>';
        q.items.forEach(function (it, ti) {
          var v = ans ? ans[ti] : null;
          var cls = 'slot' + (v != null ? ' filled' : '') + (armed && armed.kind === 'slot' && armed.i === ti ? ' target' : '');
          if (o.review) cls += (v === q.a[ti] ? ' correct' : ' wrong');
          h += '<div class="mrow"><div>' + fmt(it) + '</div><div class="' + cls + '" ' + (o.interactive ? 'data-act="m-slot" data-ti="' + ti + '"' : '') + '><span>' + (v != null ? fmt(q.o[v]) : '<span class="note">Drop value here</span>') + '</span>' +
            (v != null && o.interactive ? '<button class="x" data-act="m-clear" data-ti="' + ti + '" aria-label="Clear">✕</button>' : '') + '</div></div>';
        });
        break;
    }
    return h;
  }
  function dropSelect(q, ans, perm, si, o) {
    var s = q.slots[si], v = ans ? ans[si] : null;
    var cls = '';
    if (o.review) cls = v === s.a ? 'correct' : 'wrong';
    var h = '<select class="' + cls + '" data-act="drop" data-si="' + si + '"' + (o.interactive ? '' : ' disabled') + '><option value="">' + (s.ph ? esc(s.ph) : '▾ select') + '</option>';
    perm.s[si].forEach(function (oi) { h += '<option value="' + oi + '"' + (v === oi ? ' selected' : '') + '>' + esc(s.o[oi]) + '</option>'; });
    return h + '</select>';
  }

  function answerKey(q, perm) {
    switch (q.t) {
      case 'single': return 'Correct answer: ' + fmt(q.o[q.a]);
      case 'goal': return 'Correct answer: ' + (q.a ? 'Yes' : 'No');
      case 'multi': return 'Correct answers: ' + q.a.map(function (i) { return fmt(q.o[i]); }).join(' · ');
      case 'yesno': return 'Correct answers: ' + q.a.map(function (v, i) { return (i + 1) + ') ' + (v ? 'Yes' : 'No'); }).join('  ');
      case 'order': return 'Correct order:<br>' + q.a.map(function (oi, i) { return (i + 1) + '. ' + fmt(q.o[oi]); }).join('<br>');
      case 'drop': return 'Correct selections:<br>' + q.slots.map(function (s, i) { return (s.l ? fmt(s.l) + ' → ' : 'Box ' + (i + 1) + ' → ') + '<strong>' + fmt(s.o[s.a]) + '</strong>'; }).join('<br>');
      case 'match': return 'Correct matches:<br>' + q.items.map(function (it, i) { return fmt(it) + ' → <strong>' + fmt(q.o[q.a[i]]) + '</strong>'; }).join('<br>');
    }
    return '';
  }
  function feedbackHTML(q, ans) {
    var e = earned(q, ans), m = maxPoints(q);
    var cls = e === m ? 'ok' : (e === 0 ? 'ko' : 'partial');
    var txt = e === m ? '✓ Correct' : (e === 0 ? '✗ Incorrect' : '~ Partially correct');
    var h = '<div class="feedback"><div class="verdict ' + cls + '">' + txt + ' · ' + e + '/' + m + ' point' + (m > 1 ? 's' : '') + '</div>';
    h += '<div class="answer-key">' + answerKey(q) + '</div>';
    h += '<div class="explain">' + fmt(q.e || '') + '<span class="ref">' + (q.r ? '<a href="' + esc(q.r) + '" target="_blank" rel="noopener">Microsoft Learn doc ↗</a> · ' : '') +
      '<a href="' + DOMAIN_BY_ID[q.d].path + '" target="_blank" rel="noopener">Learning path ↗</a> · ' +
      '<a href="https://learn.microsoft.com/en-us/search/?terms=' + encodeURIComponent(q.s + ' Azure') + '" target="_blank" rel="noopener">Search Learn: ' + esc(q.s) + ' ↗</a></span></div></div>';
    return h;
  }

  // ---------- LESSONS (built from the study log by tools/lessons.mjs) ----------
  var AZL = window.AZL || { lessons: [], lps: {}, skillLp: {} };
  var LP_NAMES = { 1: 'Prerequisites for Azure administrators', 2: 'Manage identities and governance in Azure', 3: 'Configure and manage virtual networks', 4: 'Implement and manage storage in Azure', 5: 'Deploy and manage Azure compute resources', 6: 'Monitor and back up Azure resources' };
  var lessonOpen = {};
  function lessonsFor(q) {
    var res = [];
    AZL.lessons.forEach(function (L) {
      if (L.sk.indexOf(q.s) >= 0) { res.push({ L: L, hits: [] }); return; }
      var hits = [];
      L.sections.forEach(function (s, i) { if (s.sk.indexOf(q.s) >= 0) hits.push(i); });
      if (hits.length) res.push({ L: L, hits: hits });
    });
    return res;
  }
  function lessonHTML(q) {
    var list = lessonsFor(q), key = q.id;
    var hasLesson = list.some(function (x) { return !x.L.recap; });
    if (!hasLesson) list = [];
    var h = '<details class="lesson' + (list.length ? '' : ' empty') + '" data-lkey="' + esc(key) + '"' + (lessonOpen[key] ? ' open' : '') + '>' +
      '<summary><span class="lz-ico" aria-hidden="true">📘</span><span class="lz-t">Spiegazione dalla lezione</span><span class="lz-hint">' + (list.length ? 'tocca per aprire' : 'non ancora pronta') + '</span></summary><div class="lesson-body">';
    if (!list.length) {
      var lp = AZL.skillLp && AZL.skillLp[q.s];
      var started = lp && AZL.lessons.some(function (L) { return L.lp === lp && !L.recap; });
      h += '<p class="note">Non abbiamo ancora studiato questo argomento' + (lp ? ': arriverà ' + (started ? 'in una delle prossime lezioni del ' : 'con il ') + '<strong>Learning Path ' + lp + ' — ' + esc(AZL.lps[lp] || LP_NAMES[lp]) + '</strong>' : '') + '. Quando la lezione sarà pronta, la trovi qui, uguale a quella dello studio.</p>';
    }
    list.sort(function (a, b) { return (a.L.recap ? 1 : 0) - (b.L.recap ? 1 : 0); });
    list.forEach(function (x) {
      var L = x.L;
      if (L.recap) {
        h += '<details class="lz-recap"><summary>📚 ' + esc(L.title) + '</summary>' + L.intro;
        L.sections.forEach(function (s) { h += '<section class="lz-sec"><h4>' + s.h + '</h4>' + s.html + '</section>'; });
        h += '</details>';
        return;
      }
      h += '<div class="lz-lesson"><div class="lz-head"><span class="badge">Learning Path ' + L.lp + '</span><span class="badge">Lezione ' + L.n + '</span>' + (L.date ? '<span class="badge">' + esc(L.date) + '</span>' : '') + '</div>' +
        '<h3 class="lz-title">' + esc(L.title) + '</h3>';
      if (x.hits.length) h += '<p class="note">La parte collegata a questa domanda è evidenziata.</p>';
      h += L.intro;
      L.sections.forEach(function (s, i) { h += '<section class="lz-sec' + (x.hits.indexOf(i) >= 0 ? ' hit' : '') + '"><h4>' + s.h + '</h4>' + s.html + '</section>'; });
      h += '</div>';
    });
    if (list.length) h += '<button class="btn lz-close" data-act="lesson-close" data-lkey="' + esc(key) + '">Chiudi la lezione ▲</button>';
    return h + '</div></details>';
  }
  document.addEventListener('toggle', function (ev) {
    var d = ev.target;
    if (d && d.classList && d.classList.contains('lesson')) lessonOpen[d.getAttribute('data-lkey')] = d.open;
  }, true);
  function openZoom(src, alt) {
    var root = $('#modal-root');
    root.innerHTML = '<div class="zoom-back" role="dialog" aria-modal="true" aria-label="' + esc(alt || 'Immagine') + '"><div class="zoom-bar"><span>' + esc(alt || '') + '</span>' +
      '<button class="btn" data-z="size">⤢ Zoom</button><button class="btn" data-z="close" aria-label="Chiudi">✕</button></div>' +
      '<div class="zoom-scroll"><img src="' + esc(src) + '" alt="' + esc(alt || '') + '"></div></div>';
    var back = root.querySelector('.zoom-back');
    var toggle = function () { back.classList.toggle('big'); };
    root.querySelector('[data-z="close"]').onclick = closeZoom;
    root.querySelector('[data-z="size"]').onclick = toggle;
    root.querySelector('.zoom-scroll img').onclick = toggle;
  }
  function closeZoom() { var z = document.querySelector('.zoom-back'); if (z) $('#modal-root').innerHTML = ''; }

  // ---------- REVIEW SCREEN ----------
  function reviewHTML() {
    var n = exam.qids.length;
    var answered = 0, flagged = 0;
    var h = '<div class="exam-top"><div class="inner"><div class="timer" id="timer">' + fmtTime(exam.timed ? exam.remainingMs : exam.elapsedMs) + '</div><div class="qcount">Review screen</div><div class="spacer"></div></div></div>';
    h += '<div class="qwrap"><h2 style="margin:6px 0">Review your answers</h2><p class="note">Tap a question number to go back to it. Questions marked for review show a flag. Unanswered questions have a dashed border.</p><div class="review-grid">';
    exam.qids.forEach(function (id, i) {
      var q = Q_BY_ID[id], a = isAnswered(q, exam.answers[id]);
      if (a) answered++; if (exam.flags[id]) flagged++;
      var cls = 'rcell ' + (a ? 'answered' : 'unanswered') + (exam.flags[id] ? ' flagged' : '');
      if (exam.instant && exam.revealed[id]) { var e = earned(q, exam.answers[id]), m = maxPoints(q); cls += e === m ? ' ok' : (e === 0 ? ' ko' : ' part'); }
      h += '<button class="' + cls + '" data-act="goto" data-i="' + i + '">' + (i + 1) + '</button>';
    });
    h += '</div><div class="legend"><span>Answered: ' + answered + '/' + n + '</span><span>Unanswered: ' + (n - answered) + '</span><span>⚑ Marked: ' + flagged + '</span></div>';
    var firstFlag = exam.qids.findIndex(function (id) { return exam.flags[id]; });
    var firstUn = exam.qids.findIndex(function (id) { return !isAnswered(Q_BY_ID[id], exam.answers[id]); });
    h += '<div class="row" style="margin-top:18px">' +
      '<button class="btn" data-act="goto" data-i="' + Math.max(0, firstFlag) + '"' + (firstFlag < 0 ? ' disabled' : '') + '>Review marked</button>' +
      '<button class="btn" data-act="goto" data-i="' + Math.max(0, firstUn) + '"' + (firstUn < 0 ? ' disabled' : '') + '>Review unanswered</button>' +
      '<button class="btn" data-act="goto" data-i="' + exam.idx + '">Back to question ' + (exam.idx + 1) + '</button></div>';
    h += '<div class="start-bar"><button class="btn danger block" data-act="end">End exam and see score</button></div></div>';
    return h;
  }

  // ---------- RESULTS ----------
  function finishExam(auto) {
    stopTimer();
    var byDom = {}, tot = 0, got = 0, missed = LS.get('missed', {}), seen = LS.get('seen', {});
    var perQ = {};
    exam.qids.forEach(function (id) {
      var q = Q_BY_ID[id], m = maxPoints(q), e = earned(q, exam.answers[id]);
      tot += m; got += e; perQ[id] = [e, m];
      byDom[q.d] = byDom[q.d] || [0, 0]; byDom[q.d][0] += e; byDom[q.d][1] += m;
      seen[id] = (seen[id] || 0) + 1;
      if (e < m) missed[id] = (missed[id] || 0) + 1; else delete missed[id];
    });
    var scaled = Math.round(1000 * got / Math.max(1, tot));
    var res = {
      date: Date.now(), title: exam.title, mode: exam.mode, minutes: exam.minutes, n: exam.qids.length,
      got: got, tot: tot, scaled: scaled, pass: scaled >= 700, byDom: byDom,
      usedMs: exam.timed ? exam.minutes * 60000 - exam.remainingMs : exam.elapsedMs, auto: !!auto
    };
    var hist = LS.get('history', []); hist.push(res); LS.set('history', hist.slice(-100));
    LS.set('missed', missed); LS.set('seen', seen);
    lastResult = { res: res, exam: exam, perQ: perQ };
    LS.set('lastResult', lastResult);
    exam = null; LS.del('current');
    view = 'results'; reviewFilter = 'all';
    render();
    window.scrollTo(0, 0);
    if (auto) modal('Time is up', 'The exam ended automatically because the timer reached zero. Your answers were scored.', [{ label: 'OK', cls: 'primary' }]);
  }

  function resultsHTML() {
    var R = lastResult.res, ex = lastResult.exam, perQ = lastResult.perQ;
    var pct = R.scaled / 1000, circ = 2 * Math.PI * 80;
    var col = R.pass ? 'var(--ok)' : 'var(--bad)';
    var h = '<div class="wrap"><div class="card score-hero">' +
      '<div class="score-ring"><svg width="190" height="190" viewBox="0 0 190 190"><circle cx="95" cy="95" r="80" fill="none" stroke="var(--border)" stroke-width="14"/>' +
      '<circle cx="95" cy="95" r="80" fill="none" stroke="' + col + '" stroke-width="14" stroke-linecap="round" stroke-dasharray="' + (circ * pct) + ' ' + circ + '"/></svg>' +
      '<div class="center"><div class="num">' + R.scaled + '</div><div class="of">of 1000 · pass 700</div></div></div>' +
      '<div class="result-badge ' + (R.pass ? 'pass' : 'fail') + '">' + (R.pass ? 'PASS' : 'FAIL') + '</div>' +
      '<p class="note">' + esc(R.title) + ' · ' + R.got + '/' + R.tot + ' points · ' + R.n + ' questions · time used ' + fmtTime(R.usedMs) + '</p></div>';
    h += '<div class="section-title">Performance by skill area</div><div class="card">';
    DOMAINS.forEach(function (d) {
      var v = R.byDom[d.id]; if (!v) return;
      var p = Math.round(100 * v[0] / v[1]);
      h += '<div class="dbar"><div class="lbl"><span>' + esc(d.name) + '</span><strong>' + p + '%</strong></div><div class="track"><div class="fill" style="width:' + p + '%;background:' + d.color + '"></div><div class="mark70"></div></div></div>';
    });
    h += '<div class="note">The line marks 70%. Focus your study on the areas below it.</div></div>';
    h += '<div class="start-bar"><button class="btn primary" data-act="home">Home</button><button class="btn" data-act="again">New exam, same mode</button></div>';
    h += '<div class="section-title">Answers and explanations</div><div class="filters">';
    [['all', 'All'], ['wrong', 'Incorrect or partial'], ['flag', 'Marked for review']].forEach(function (f) {
      h += '<button class="chip' + (reviewFilter === f[0] ? ' on' : '') + '" data-act="rfilter" data-f="' + f[0] + '">' + f[1] + '</button>';
    });
    h += '</div>';
    ex.qids.forEach(function (id, i) {
      var q = Q_BY_ID[id]; if (!q) return;
      var em = perQ[id], ok = em[0] === em[1];
      if (reviewFilter === 'wrong' && ok) return;
      if (reviewFilter === 'flag' && !ex.flags[id]) return;
      h += '<div class="card rv-item"><div class="rv-head"><strong>Question ' + (i + 1) + '</strong><span class="pill ' + (ok ? 'pass' : 'fail') + '">' + em[0] + '/' + em[1] + '</span>' + (ex.flags[id] ? '<span class="badge" style="color:var(--flag)">⚑ marked</span>' : '') + '<span class="badge">' + esc(q.id) + '</span></div>';
      h += questionBody(q, ex.answers[id], ex.perms[id], { review: true, interactive: false });
      h += feedbackHTML(q, ex.answers[id]);
      h += lessonHTML(q);
      h += '</div>';
    });
    h += '</div>';
    return h;
  }

  // ---------- timer ----------
  function startTimer() {
    stopTimer();
    lastTick = Date.now();
    timerHandle = setInterval(tick, 1000);
  }
  function stopTimer() { if (timerHandle) clearInterval(timerHandle); timerHandle = null; }
  function tick() {
    if (!exam) return;
    var now = Date.now(), dt = now - lastTick; lastTick = now;
    if (dt > 5000) dt = 1000; // app was suspended: don't count sleep time
    exam.elapsedMs += dt;
    if (exam.timed) exam.remainingMs -= dt;
    var t = $('#timer');
    if (t) {
      t.textContent = fmtTime(exam.timed ? exam.remainingMs : exam.elapsedMs);
      if (exam.timed) {
        t.classList.toggle('low', exam.remainingMs < 10 * 60000 && exam.remainingMs >= 60000);
        t.classList.toggle('crit', exam.remainingMs < 60000);
      }
    }
    if (Math.floor(exam.elapsedMs / 1000) % 5 === 0) saveExam();
    if (exam.timed && exam.remainingMs <= 0) { exam.remainingMs = 0; finishExam(true); }
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) saveExam(); else lastTick = Date.now(); });
  window.addEventListener('pagehide', saveExam);

  // ---------- events ----------
  function setAnswer(fn) {
    var q = curQ(), id = q.id;
    exam.answers[id] = fn(exam.answers[id], q);
    saveExam();
    var y = window.scrollY;
    render();
    window.scrollTo(0, y);
  }

  function bind() {
    var app = $('#app');
    app.onclick = function (ev) {
      var el = ev.target.closest('[data-act]');
      if (!el || el.disabled) return;
      var act = el.getAttribute('data-act');
      handle(act, el, ev);
    };
    app.onchange = function (ev) {
      var el = ev.target;
      if (el.matches('select[data-act="drop"]')) {
        var si = +el.getAttribute('data-si'), v = el.value === '' ? null : +el.value;
        setAnswer(function (a) { a = (a || []).slice(); a[si] = v; return a; });
      } else if (el.matches('[data-set]')) {
        settings[el.getAttribute('data-set')] = el.checked; LS.set('settings', settings);
      } else if (el.matches('[data-dom]')) {
        var d = el.getAttribute('data-dom');
        var arr = settings.practiceDomains.filter(function (x) { return x !== d; });
        if (el.checked) arr.push(d);
        settings.practiceDomains = arr; LS.set('settings', settings);
      }
    };
  }

  function handle(act, el, ev) {
    var q, i;
    switch (act) {
      case 'theme':
        settings.theme = settings.theme === 'dark' ? 'light' : 'dark'; LS.set('settings', settings);
        document.documentElement.setAttribute('data-theme', settings.theme); render(); break;
      case 'mode': settings.modeIdx = +el.getAttribute('data-i'); LS.set('settings', settings); render(); break;
      case 'pn': settings.practiceN = +el.getAttribute('data-n'); LS.set('settings', settings); render(); break;
      case 'start-exam':
        confirmReplace(function () {
          var m = MODES[settings.modeIdx];
          exam = newExam({ mode: 'exam', minutes: m.min, n: Math.min(m.n, POOL.length), domains: DOMAINS.map(function (d) { return d.id; }), title: m.min + '-min exam (' + m.n + ' q)' });
          startExamView();
        }); break;
      case 'start-practice':
        if (!settings.practiceDomains.length) { toast('Select at least one skill area'); return; }
        confirmReplace(function () {
          var avail = POOL.filter(function (x) { return settings.practiceDomains.indexOf(x.d) >= 0; }).length;
          var n = settings.practiceN ? Math.min(settings.practiceN, avail) : avail;
          var names = settings.practiceDomains.length === DOMAINS.length ? 'All areas' : settings.practiceDomains.map(function (d) { return DOMAIN_BY_ID[d].short; }).join(', ');
          exam = newExam({ mode: 'practice', minutes: 0, n: n, domains: settings.practiceDomains, instant: true, title: 'Practice · ' + names });
          startExamView();
        }); break;
      case 'start-missed':
        confirmReplace(function () {
          var ids = shuffle(Object.keys(LS.get('missed', {})).filter(function (id) { return Q_BY_ID[id]; }));
          exam = newExam({ mode: 'missed', ids: ids, instant: true, title: 'Retry mistakes' });
          startExamView();
        }); break;
      case 'resume': view = 'exam'; render(); window.scrollTo(0, 0); break;
      case 'lesson-close':
        lessonOpen[el.getAttribute('data-lkey')] = false;
        var det = el.closest('details'); if (det) { det.open = false; det.scrollIntoView({ block: 'nearest' }); }
        break;
      case 'zoom': openZoom(el.getAttribute('src'), el.getAttribute('alt')); break;
      case 'discard': modal('Discard exam?', 'The exam in progress will be deleted and not scored.', [{ label: 'Cancel' }, { label: 'Discard', cls: 'danger', fn: function () { exam = null; LS.del('current'); render(); } }]); break;
      case 'reset': modal('Reset progress?', 'This deletes your exam history, mistakes list and seen questions on this device.', [{ label: 'Cancel' }, { label: 'Reset', cls: 'danger', fn: function () { ['history', 'missed', 'seen', 'lastResult'].forEach(LS.del); render(); } }]); break;
      case 'home-from-exam': saveExam(); view = 'home'; render(); window.scrollTo(0, 0); break;
      case 'home': view = 'home'; render(); window.scrollTo(0, 0); break;
      case 'again':
        var last = lastResult.res;
        if (last.mode === 'exam') {
          var mi = MODES.findIndex(function (m) { return m.min === last.minutes; });
          if (mi >= 0) settings.modeIdx = mi;
        }
        view = 'home'; render(); window.scrollTo(0, 0); break;
      case 'opt':
        i = +el.getAttribute('data-oi');
        setAnswer(function (a, q) {
          if (q.t === 'single') return i;
          a = (a || []).slice();
          var k = a.indexOf(i);
          if (k >= 0) a.splice(k, 1);
          else { if (a.length >= q.a.length) { toast('You can select ' + q.a.length + '. Deselect one first.'); return a; } a.push(i); }
          return a;
        }); break;
      case 'goal': var gv = el.getAttribute('data-v') === 'true'; setAnswer(function () { return gv; }); break;
      case 'yn':
        var si = +el.getAttribute('data-si'), yv = el.getAttribute('data-v') === 'true';
        setAnswer(function (a) { a = a.slice(); a[si] = yv; return a; }); break;
      case 'ord-add': i = +el.getAttribute('data-oi'); setAnswer(function (a) { a = a.slice(); a.push(i); return a; }); break;
      case 'ord-up': case 'ord-down': case 'ord-del':
        var p = +el.getAttribute('data-pos');
        setAnswer(function (a) {
          a = a.slice();
          if (act === 'ord-del') a.splice(p, 1);
          else { var t2 = act === 'ord-up' ? p - 1 : p + 1; if (t2 >= 0 && t2 < a.length) { var tmp = a[p]; a[p] = a[t2]; a[t2] = tmp; } }
          return a;
        }); break;
      case 'm-val':
        var vi = +el.getAttribute('data-vi');
        if (armed && armed.kind === 'slot') { var ti0 = armed.i; armed = null; setAnswer(function (a) { a = a.slice(); a[ti0] = vi; return a; }); }
        else { armed = (armed && armed.kind === 'value' && armed.i === vi) ? null : { kind: 'value', i: vi }; rerenderKeepScroll(); }
        break;
      case 'm-slot':
        if (ev.target.closest('[data-act="m-clear"]')) return;
        var ti = +el.getAttribute('data-ti');
        if (armed && armed.kind === 'value') { var v2 = armed.i; armed = null; setAnswer(function (a) { a = a.slice(); a[ti] = v2; return a; }); }
        else { armed = { kind: 'slot', i: ti }; rerenderKeepScroll(); toast('Now tap a value'); }
        break;
      case 'm-clear': ev.stopPropagation(); var tc = +el.getAttribute('data-ti'); setAnswer(function (a) { a = a.slice(); a[tc] = null; return a; }); break;
      case 'flag': q = curQ(); exam.flags[q.id] = !exam.flags[q.id]; saveExam(); rerenderKeepScroll(); break;
      case 'prev': if (exam.idx > 0) { exam.idx--; armed = null; saveExam(); render(); window.scrollTo(0, 0); } break;
      case 'next': if (exam.idx < exam.qids.length - 1) { exam.idx++; armed = null; saveExam(); render(); window.scrollTo(0, 0); } break;
      case 'check': q = curQ(); exam.revealed[q.id] = true; saveExam(); rerenderKeepScroll(); break;
      case 'review-screen': saveExam(); view = 'review'; render(); window.scrollTo(0, 0); break;
      case 'goto': exam.idx = +el.getAttribute('data-i'); armed = null; view = 'exam'; saveExam(); render(); window.scrollTo(0, 0); break;
      case 'end':
        var un = exam.qids.filter(function (id) { return !isAnswered(Q_BY_ID[id], exam.answers[id]); }).length;
        modal('End the exam?', (un ? 'You have ' + un + ' unanswered question' + (un > 1 ? 's' : '') + '. ' : '') + 'After you end the exam you can\'t change your answers.', [{ label: 'Keep working' }, { label: 'End exam', cls: 'danger', fn: function () { finishExam(false); } }]);
        break;
      case 'rfilter': reviewFilter = el.getAttribute('data-f'); rerenderKeepScroll(); break;
    }
  }
  function rerenderKeepScroll() { var y = window.scrollY; render(); window.scrollTo(0, y); }
  function startExamView() { saveExam(); view = 'exam'; armed = null; render(); window.scrollTo(0, 0); }
  function confirmReplace(fn) {
    if (!exam) return fn();
    modal('Replace the exam in progress?', 'You have an unfinished exam. Starting a new one discards it.', [{ label: 'Cancel' }, { label: 'Start new', cls: 'danger', fn: fn }]);
  }

  // keyboard shortcuts (desktop)
  document.addEventListener('keydown', function (e) {
    if (document.querySelector('.zoom-back')) { if (e.key === 'Escape') closeZoom(); return; }
    if (view !== 'exam' || !exam || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target && /select|input|textarea/i.test(e.target.tagName)) return;
    if (e.key === 'ArrowRight') { var n = $('[data-act="next"]'); if (n) n.click(); }
    else if (e.key === 'ArrowLeft') { var p = $('[data-act="prev"]'); if (p && !p.disabled) p.click(); }
    else if (e.key === 'f' || e.key === 'F') { $('[data-act="flag"]').click(); }
    else if (/^[1-6a-fA-F]$/.test(e.key) && e.key !== 'f' && e.key !== 'F') {
      var idx = /\d/.test(e.key) ? +e.key - 1 : e.key.toLowerCase().charCodeAt(0) - 97;
      var opts = document.querySelectorAll('.opts .opt'); if (opts[idx] && !opts[idx].disabled) opts[idx].click();
    }
  });

  // restore last result view if user reloads on results page? keep simple: start at home
  lastResult = LS.get('lastResult', null);
  render();

  // ---------- updates ----------
  // A new deploy installs a new service worker, which takes control at once (skipWaiting + clients.claim).
  // On the home screen the app reloads by itself; during an exam, a review or on the results it shows a
  // banner instead, so an exam is never interrupted. Going back home applies the update.
  function applyUpdate() {
    saveExam();
    try { sessionStorage.setItem('az104.updated', '1'); } catch (e) {}
    location.reload();
  }
  function showUpdateBar() {
    if (document.querySelector('.update-bar')) return;
    var b = document.createElement('div');
    b.className = 'update-bar'; b.setAttribute('role', 'status');
    b.innerHTML = '<span>New version ready</span><button class="btn primary" data-upd="now">Update</button>' +
      '<button class="icon-btn" data-upd="later" aria-label="Later">✕</button>';
    b.addEventListener('click', function (e) {
      var t = e.target.closest('[data-upd]'); if (!t) return;
      if (t.getAttribute('data-upd') === 'now') applyUpdate(); else b.remove();
    });
    document.body.appendChild(b);
  }
  function onUpdateReady() {
    if (updateReady) return;
    updateReady = true;
    if (view === 'home' && !$('#modal-root').innerHTML) applyUpdate(); else showUpdateBar();
  }
  try {
    if (sessionStorage.getItem('az104.updated')) { sessionStorage.removeItem('az104.updated'); toast('App updated to v' + APP_VERSION); }
  } catch (e) {}

  // service worker for offline/PWA (only works over http/https)
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    // on the very first visit the first service worker takes control: that is not an update, so no reload
    var hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (hadController) onUpdateReady(); else hadController = true;
    });
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').then(function (reg) {
        // an app on the Home Screen often resumes from the background without loading again: check then too
        document.addEventListener('visibilitychange', function () { if (!document.hidden) reg.update().catch(function () {}); });
      }).catch(function () {});
    });
  }
})();
