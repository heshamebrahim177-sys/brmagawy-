/* مقر برمجاوي — مكتب ثلاثي الأبعاد. ملف واحد، بدون أي مكتبات غير three.js المحلية. */
(function () {
  'use strict';

  var LS_KEY = 'brmagawy-office3d-v1';
  var TZ = 'Africa/Cairo';

  var STATUS = [
    { id: 'new', label: 'جديدة' },
    { id: 'doing', label: 'قيد التنفيذ' },
    { id: 'review', label: 'بانتظار المراجعة' },
    { id: 'done', label: 'مكتملة' }
  ];

  var TYPE = {
    owner: { label: 'المالك', cls: 'owner' },
    human: { label: 'شخص حقيقي', cls: 'human' },
    persona: { label: 'شخصية عرض', cls: 'persona' },
    ai: { label: 'مساعد AI', cls: 'ai' }
  };

  /* ---------- utils ---------- */
  function uid(p) { return (p || 'id') + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function isoLocal(d) {
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + 'T' + p2(d.getHours()) + ':' + p2(d.getMinutes());
  }
  function nowISO() { return isoLocal(new Date()); }
  function todayKey(d) { d = d || new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function dueDate(t) { return t && t.due ? new Date(t.due) : null; }
  function fmtTime(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return '';
    try {
      return new Intl.DateTimeFormat('ar-EG', { hour: '2-digit', minute: '2-digit', timeZone: TZ }).format(d);
    } catch (e) { return p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  }
  function fmtDate(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return '';
    try {
      return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'short', timeZone: TZ }).format(d);
    } catch (e) { return todayKey(d); }
  }
  function fmtFull(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return '';
    try {
      return new Intl.DateTimeFormat('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ }).format(d);
    } catch (e) { return todayKey(d); }
  }
  function sameDay(a, b) { return todayKey(a) === todayKey(b); }
  function isOverdue(t) {
    var d = dueDate(t);
    return !!d && t.status !== 'done' && d.getTime() < Date.now();
  }
  function isToday(t) {
    var d = dueDate(t);
    return !!d && sameDay(d, new Date());
  }
  function dueLabel(t) {
    var d = dueDate(t);
    if (!d) return 'من غير موعد';
    if (t.status === 'done') return 'خلص ' + fmtDate(d);
    if (isOverdue(t)) {
      var days = Math.floor((Date.now() - d.getTime()) / 86400000);
      return days >= 1 ? 'متأخر ' + days + ' يوم' : 'متأخر';
    }
    if (isToday(t)) return 'النهاردة ' + fmtTime(d);
    return fmtDate(d) + ' · ' + fmtTime(d);
  }
  function statusLabel(id) {
    for (var i = 0; i < STATUS.length; i++) if (STATUS[i].id === id) return STATUS[i].label;
    return id;
  }
  function relTime(iso) {
    if (!iso) return '—';
    var diff = Date.now() - new Date(iso).getTime();
    if (isNaN(diff)) return '—';
    var m = Math.round(diff / 60000);
    if (m < 1) return 'دلوقتي';
    if (m < 60) return 'قبل ' + m + ' دقيقة';
    var h = Math.round(m / 60);
    if (h < 24) return 'قبل ' + h + ' ساعة';
    var dd = Math.round(h / 24);
    return 'قبل ' + dd + ' يوم';
  }

  /* ---------- data: real work from the office board and the channel ---------- */
  var DATA_V = 9;
  var BOARD_READ = '٩ ديسمبر ٢٠٢٦، ٩:٤٥ ص';

  // المهام الحقيقية: كارت لوحة المكتب + الشغل اللي كل واحد عليه دلوقتي
  // مفيش مهام مكتوبة جوه التطبيق: لوحة المكتب هي المصدر الوحيد
  function importedTasks() { return []; }

  function seed() {
    var now = nowISO();

    var depts = [
      { id: 'production', name: 'الإنتاج', desc: 'سكربت وصوت كل شورت', leadId: 'beto', color: '#7c5cff', hidden: false, demo: false },
      { id: 'editing', name: 'المونتاج', desc: 'قص وتجميع الشورت ٩٠ ثانية', leadId: 'jiro', color: '#4dd4ff', hidden: false, demo: false },
      { id: 'publishing', name: 'النشر', desc: 'يوتيوب وإنستجرام والجدولة', leadId: 'king', color: '#e6ff00', hidden: false, demo: false },
      { id: 'office', name: 'المكتب', desc: 'اللوحة والقرارات', leadId: 'hesham', color: '#a855f7', hidden: false, demo: false },
      { id: 'marketing', name: 'التسويق والمبيعات', desc: 'الوصول والنمو وأي عميل جديد', leadId: 'hesham', color: '#ff8a3d', hidden: true, demo: false }
    ];

    var members = [
      {
        id: 'hesham', name: 'هشام', role: 'المالك — القرار النهائي', dept: 'office', type: 'owner',
        color: '#e6ff00', resp: ['الموافقة على كل شورت قبل النشر', 'مراجعة خطة الأسبوع', 'أي ربط أو مصاريف جديدة'],
        lastUpdate: '', demo: false
      },
      {
        id: 'king', name: 'كينج', role: 'توزيع الشغل والنشر على يوتيوب وإنستجرام', dept: 'publishing', type: 'ai',
        color: '#a855f7', resp: ['توزيع الشغل على الفريق', 'النشر على يوتيوب وإنستجرام'],
        lastUpdate: '', demo: false
      },
      {
        id: 'beto', name: 'بيتو', role: 'الاقتراحات والتخطيط', dept: 'production', type: 'persona',
        color: '#7c5cff', resp: ['الاقتراحات والتخطيط'],
        lastUpdate: '', demo: false
      },
      {
        id: 'jimmy', name: 'جيمي', role: 'مراجعة كل حاجة مع بيتو وكينج وجيرو', dept: 'office', type: 'ai',
        color: '#4dd4ff', resp: ['مراجعة كل حاجة مع بيتو وكينج وجيرو', 'تجهيز خطة النشر'],
        lastUpdate: '', demo: false
      },
      {
        id: 'jiro', name: 'جيرو', role: 'توليد الصور والبرومتات', dept: 'editing', type: 'ai',
        color: '#ff8a3d', resp: ['توليد الصور والبرومتات', 'برومتات الصور اللي بتبقى صورة مصغرة'],
        lastUpdate: '', demo: false
      }
    ];

    return {
      v: DATA_V,
      settings: {
        project: 'برمجاوي | Brmagawy',
        field: 'تعليم البرمجة من الصفر بالعربي — يوتيوب شورتس وإنستجرام',
        showSales: false
      },
      members: members,
      depts: depts,
      tasks: importedTasks(),
      chainOverrides: {},
      meta: { createdAt: now, savedAt: now }
    };
  }

  // ترحيل: نشيل المهام التجريبية، ونضيف المهام الحقيقية اللي لسه مش موجودة
  function migrate(s) {
    if (!s) return s;
    var v = s.v || 1;
    if (v >= DATA_V) return s;
    if (v < 2) s.tasks = (s.tasks || []).filter(function (t) { return !t.demo; });
    if (v < 7) {
      s.tasks = (s.tasks || []).filter(function (t) {
        return !(String(t.id).indexOf('board-') === 0 || String(t.id).indexOf('real-') === 0);
      });
    }
    if (v < 4) {
      (s.members || []).forEach(function (m) { if (m.id === 'beto' && m.dept === 'office') m.dept = 'production'; });
    }
    if (v < 9) {
      (s.members || []).forEach(function (m) { m.lastUpdate = ''; });
      (s.depts || []).forEach(function (dd) { if (dd.id === 'editing' && !dd.leadId) dd.leadId = 'jiro'; });
    }
    var have = {};
    (s.tasks || []).forEach(function (t) { have[t.id] = 1; });
    importedTasks().forEach(function (t) { if (!have[t.id]) s.tasks.push(t); });
    var real = seed();
    (s.members || []).forEach(function (m) {
      for (var i = 0; i < real.members.length; i++) {
        if (real.members[i].id === m.id) { m.role = real.members[i].role; m.resp = real.members[i].resp; m.demo = false; }
      }
    });
    real.members.forEach(function (r) {
      var found = false;
      (s.members || []).forEach(function (m) { if (m.id === r.id) found = true; });
      if (!found) s.members.push(r);
    });
    (s.depts || []).forEach(function (dd) { dd.demo = false; });
    if (!s.chainOverrides) s.chainOverrides = {};
    s.v = DATA_V;
    return s;
  }

  /* ---------- live board (same state as the office dashboard) ---------- */
  var BOARD = {
    SB: 'https://bsonbjdbfbvkberzmuqu.supabase.co',
    SK: 'sb_publishable_EADCNYJj-JTWAvoWASQK_w_vW002xj7',
    BK: 'office-c67fd4e55db47e85edb2443750b5dbe246a4',
    NAME: 'office3d',
    KEY: 'office3d.board.v1',
    timer: null
  };

  function isoUtc() { return new Date().toISOString(); }

  function boardRpc(fn, body) {
    return fetch(BOARD.SB + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: { apikey: BOARD.SK, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.text();
    }).then(function (txt) {
      if (!txt) return null;
      try { return JSON.parse(txt); } catch (e) { return null; }
    });
  }

  var BOARD_SEED = [
    { id: 's1', title: 'إضافة لينك اليوتيوب في بايو انستا', tag: 'انستجرام', col: 'done' },
    { id: 's2', title: 'الدفعة الجاية: الدروس ١١ وما بعدها', tag: 'إنتاج', col: 'review' },
    { id: 's3', title: 'متابعة شروط الربح من القناة', tag: 'ربح', col: 'done' },
    { id: 's4', title: 'نشر ريلز انستا (الدروس ٢ إلى ١٠) في معادها', tag: 'انستجرام', col: 'review' },
    { id: 's5', title: 'دروس ٢ إلى ١٠ مجدولة على يوتيوب', tag: 'يوتيوب', col: 'done' },
    { id: 's6', title: 'الدرس ١ منشور على يوتيوب', tag: 'يوتيوب', col: 'done' },
    { id: 's7', title: 'الدرس ١ منشور على انستا بالكابشن النهائي', tag: 'انستجرام', col: 'done' },
    { id: 's8', title: 'حساب @brmagawy تحول لحساب Creator', tag: 'انستجرام', col: 'done' },
    { id: 's9', title: 'لينك انستا اتضاف في قناة اليوتيوب', tag: 'يوتيوب', col: 'done' },
    { id: 's10', title: 'هاشتاجات موحدة على الدروس ١ إلى ١٠', tag: 'يوتيوب', col: 'done' }
  ];

  // Same text the office page builds, so every write from here keeps the summary in step with the cards.
  function boardSummary(st) {
    var del = {};
    (st.deleted || []).forEach(function (i) { del[i] = 1; });
    var ed = st.edits || {}, mv = st.moves || {};
    var cols = [['new', 'مهام جديدة'], ['doing', 'شغال دلوقتي'], ['review', 'في المراجعة'], ['done', 'خلصت']];
    var cards = BOARD_SEED.concat(st.added || []).filter(function (c) {
      return c && c.id && !del[c.id];
    }).map(function (c) {
      return { title: ed['t:' + c.id] || c.title || '', tag: c.tag || '', col: mv[c.id] || c.col || 'new' };
    });
    var out = 'لوحة مكتب برمجاوي:\n';
    cols.forEach(function (cc) {
      var it = cards.filter(function (x) { return x.col === cc[0]; });
      out += '\n' + cc[1] + ' (' + it.length + '):' + (it.length ? '\n' + it.map(function (x) {
        return '- ' + x.title + ' [' + x.tag + ']';
      }).join('\n') : ' فاضي');
    });
    return out;
  }

  function boardRead() { return boardRpc('get_board', { p_key: BOARD.BK }); }
  function boardSet(st) {
    if (st && typeof st === 'object') st.summary = boardSummary(st);
    return boardRpc('set_board', { p_key: BOARD.BK, p_state: st });
  }

  function boardNorm(srv) {
    var s = (srv && typeof srv === 'object') ? JSON.parse(JSON.stringify(srv)) : {};
    if (!Array.isArray(s.added)) s.added = [];
    if (!Array.isArray(s.deleted)) s.deleted = [];
    if (!s.moves || typeof s.moves !== 'object') s.moves = {};
    if (!s.mt || typeof s.mt !== 'object') s.mt = {};
    if (!s.edits || typeof s.edits !== 'object') s.edits = {};
    if (!s.et || typeof s.et !== 'object') s.et = {};
    if (!s.last || typeof s.last !== 'object') s.last = {};
    return s;
  }

  function boardCache(st) {
    try { localStorage.setItem(BOARD.KEY, JSON.stringify(st)); } catch (e) {}
  }

  function boardCached() {
    try { return boardNorm(JSON.parse(localStorage.getItem(BOARD.KEY) || 'null')); } catch (e) { return boardNorm(null); }
  }

  function boardCards(st) {
    var del = {};
    (st.deleted || []).forEach(function (id) { del[id] = 1; });
    var ed = st.edits || {};
    var out = [];
    (st.added || []).forEach(function (c) {
      if (!c || !c.id || del[c.id]) return;
      out.push({
        id: String(c.id),
        title: ed['t:' + c.id] || c.title || '',
        note: ed['n:' + c.id] || c.note || '',
        who: c.who || '',
        tag: c.tag || '',
        col: (st.moves || {})[c.id] || c.col || 'new',
        due: c.due || ''
      });
    });
    return out;
  }

  var WHO_TO_MEMBER = {
    'صاحب القناة': 'hesham', 'هشام': 'hesham', 'المدير': 'hesham',
    'بيتو': 'beto', 'Gemini': 'jimmy', 'جيمي': 'jimmy', 'Jimmy': 'jimmy',
    'كينج': 'king', 'King': 'king', 'شغال النشر': 'king',
    'جيرو': 'jiro', 'Jiro': 'jiro'
  };

  function ownerFromWho(who) { return WHO_TO_MEMBER[String(who || '').trim()] || ''; }

  function deptForOwner(id) {
    if (id === 'king') return 'publishing';
    if (id === 'jiro') return 'editing';
    if (id === 'beto') return 'production';
    return 'office';
  }

  function deptFromTag(tag) {
    for (var i = 0; i < state.depts.length; i++) if (state.depts[i].name === tag) return state.depts[i].id;
    return '';
  }

  function taskFromCard(card) {
    var id = 'board-' + card.id;
    var old = taskById(id);
    var owner = ownerFromWho(card.who);
    return {
      id: id,
      title: card.title,
      project: (old && old.project) || 'برمجاوي',
      dept: deptFromTag(card.tag) || (old && old.dept) || deptForOwner(owner),
      ownerId: owner,
      due: card.due || (old ? old.due : null),
      status: ['new', 'doing', 'review', 'done'].indexOf(card.col) >= 0 ? card.col : 'new',
      output: old ? old.output : '',
      note: card.note || '',
      who: card.who || '',
      source: 'لوحة المكتب',
      sourceId: card.id,
      demo: false,
      history: (old && old.history) || [],
      createdAt: (old && old.createdAt) || nowISO(),
      updatedAt: nowISO()
    };
  }

  function boardApply(st) {
    var cards = boardCards(st);
    var seen = {};
    var changed = false;
    cards.forEach(function (c) {
      var t = taskFromCard(c);
      seen[t.id] = 1;
      var idx = -1;
      for (var i = 0; i < state.tasks.length; i++) if (state.tasks[i].id === t.id) idx = i;
      if (idx === -1) { state.tasks.push(t); changed = true; }
      else {
        var old = state.tasks[idx];
        if (old.title !== t.title || old.status !== t.status || old.note !== t.note || old.ownerId !== t.ownerId) changed = true;
        state.tasks[idx] = t;
      }
    });
    var before = state.tasks.length;
    state.tasks = state.tasks.filter(function (t) {
      return !(String(t.id).indexOf('board-') === 0 && !seen[t.id]);
    });
    if (state.tasks.length !== before) changed = true;
    return changed;
  }

  function boardSyncLabel(ok, at) {
    var el = document.getElementById('syncpill');
    if (!el) return;
    if (ok === true) { el.textContent = '✓ متزامن مع المكتب' + (at ? ' · ' + fmtTime(at) : ''); el.className = 'savepill ok'; }
    else if (ok === false) { el.textContent = '✗ مش قادر أوصل للمكتب، شغال من المحفوظ'; el.className = 'savepill bad'; }
    else { el.textContent = 'بيتزامن مع المكتب…'; el.className = 'savepill'; }
  }

  function boardPull() {
    return boardRead().then(function (srv) {
      if (!srv || !srv.at) { boardSyncLabel(true, ''); return false; }
      var st = boardNorm(srv);
      boardCache(st);
      var changed = boardApply(st);
      boardSyncLabel(true, st.at);
      if (changed) { save(true); render(); }
      return changed;
    }).catch(function () {
      boardSyncLabel(false);
      return false;
    });
  }

  function boardWrite(change) {
    boardSyncLabel(null);
    return boardRead().catch(function () { return null; }).then(function (srv) {
      var st = boardNorm(srv);
      change(st);
      st.at = isoUtc();
      st.last = st.last || {};
      st.last[BOARD.NAME] = st.at;
      return boardSet(st).then(function () {
        return boardRead().catch(function () { return null; });
      }).then(function (after) {
        if (after && after.at === st.at) {
          boardCache(boardNorm(after));
          boardApply(boardNorm(after));
          save(true); render();
          boardSyncLabel(true, st.at);
          return true;
        }
        var st2 = boardNorm(after || st);
        change(st2);
        st2.at = isoUtc();
        st2.last = st2.last || {};
        st2.last[BOARD.NAME] = st2.at;
        return boardSet(st2).then(function () {
          return boardRead().catch(function () { return null; });
        }).then(function (a2) {
          var ok = !!(a2 && a2.at === st2.at);
          if (ok) {
            boardCache(boardNorm(a2));
            boardApply(boardNorm(a2));
            save(true); render();
            boardSyncLabel(true, st2.at);
          } else {
            boardSyncLabel(false);
          }
          return ok;
        });
      });
    }).catch(function () { boardSyncLabel(false); return false; });
  }

  function boardAddCard(card) {
    return boardWrite(function (st) {
      st.added = st.added || [];
      var id = card.id || ('u' + Date.now());
      var rec = { id: id, title: card.title, tag: card.tag, who: card.who, col: card.col || 'new' };
      if (card.note) rec.note = card.note;
      if (card.due) rec.due = card.due;
      var found = false;
      for (var i = 0; i < st.added.length; i++) {
        if (st.added[i] && st.added[i].id === id) { st.added[i] = Object.assign({}, st.added[i], rec); found = true; }
      }
      if (!found) st.added.push(rec);
    });
  }

  function whoLabelFor(ownerId, deptId) {
    return ownerId ? memberName(ownerId) : ('قسم ' + deptName(deptId));
  }

  function boardUpdateCard(cardId, f) {
    return boardWrite(function (st) {
      var now = isoUtc();
      (st.added || []).forEach(function (c, i) {
        if (c && c.id === cardId) {
          var r = Object.assign({}, c);
          if (f.who !== undefined) r.who = f.who;
          if (f.tag !== undefined) r.tag = f.tag;
          if (f.due !== undefined) { if (f.due) r.due = f.due; else delete r.due; }
          st.added[i] = r;
        }
      });
      if (f.title !== undefined) { st.edits['t:' + cardId] = f.title; st.et['t:' + cardId] = now; }
      if (f.note !== undefined) { st.edits['n:' + cardId] = f.note; st.et['n:' + cardId] = now; }
      if (f.col !== undefined) { st.moves[cardId] = f.col; st.mt[cardId] = now; }
    });
  }

  function boardDeleteCard(cardId) {
    return boardWrite(function (st) {
      if (st.deleted.indexOf(cardId) < 0) st.deleted.push(cardId);
    });
  }

  function boardMove(cardId, col) {
    return boardWrite(function (st) {
      st.moves[cardId] = col;
      st.mt[cardId] = isoUtc();
    });
  }

  function boardStart() {
    var cached = boardCached();
    if (cached && cached.at) boardApply(cached);
    boardPull();
    BOARD.timer = setInterval(function () {
      if (document.hidden) return;
      boardPull();
    }, 45000);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) boardPull();
    });
  }

  /* ---------- state ---------- */
  var state;
  var storageOK = true;

  function load() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (!raw) return null;
      var s = JSON.parse(raw);
      if (!s || !s.members || !s.depts || !s.tasks) return null;
      return s;
    } catch (e) { storageOK = false; return null; }
  }

  function save(silent) {
    state.meta.savedAt = nowISO();
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(state));
      storageOK = true;
    } catch (e) { storageOK = false; }
    paintSavePill();
    if (!silent) toast('اتحفظ');
  }

  function paintSavePill() {
    var el = document.getElementById('savepill');
    if (!el) return;
    if (!storageOK) { el.textContent = 'مش قادر يحفظ على المتصفح ده'; el.className = 'savepill'; return; }
    el.textContent = 'محفوظ · ' + fmtTime(state.meta.savedAt);
    el.className = 'savepill ok';
  }

  var toastTimer = null;
  function toast(msg) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 1600);
  }

  /* ---------- selectors ---------- */
  function memberById(id) {
    for (var i = 0; i < state.members.length; i++) if (state.members[i].id === id) return state.members[i];
    return null;
  }
  function deptById(id) {
    for (var i = 0; i < state.depts.length; i++) if (state.depts[i].id === id) return state.depts[i];
    return null;
  }
  function taskById(id) {
    for (var i = 0; i < state.tasks.length; i++) if (state.tasks[i].id === id) return state.tasks[i];
    return null;
  }
  function visibleDepts() {
    return state.depts.filter(function (d) { return !d.hidden; });
  }
  function deptName(id) { var d = deptById(id); return d ? d.name : 'بدون قسم'; }
  function memberName(id) { var m = memberById(id); return m ? m.name : 'من غير مسؤول'; }
  function deptColor(id) { var d = deptById(id); return d ? d.color : '#7c5cff'; }
  var CHAIN = ['production', 'editing', 'publishing', 'marketing'];

  function chainStages() {
    var vis = visibleDepts().map(function (d) { return d.id; });
    return CHAIN.filter(function (id) { return vis.indexOf(id) >= 0; });
  }

  function chainNext(deptId) {
    var seq = chainStages();
    var i = seq.indexOf(deptId);
    if (i === -1 || i + 1 >= seq.length) return null;
    return seq[i + 1];
  }

  function deptLead(deptId) {
    var d = deptById(deptId);
    if (d && d.leadId && memberById(d.leadId)) return d.leadId;
    for (var i = 0; i < state.members.length; i++) if (state.members[i].dept === deptId) return state.members[i].id;
    return '';
  }

  function chainOwnerFor(task, deptId) {
    var ov = state.chainOverrides && state.chainOverrides[task.id];
    if (ov && memberById(ov)) return ov;
    return deptLead(deptId);
  }

  function chainDue() {
    var d = new Date();
    if (d.getHours() >= 18) d.setDate(d.getDate() + 1);
    d.setHours(18, 0, 0, 0);
    return isoLocal(d);
  }

  function chainFire(task) {
    var nextDept = chainNext(task.dept);
    if (!nextDept) { toast('آخر مرحلة، مفيش مهمة جديدة'); return; }
    var ownerId = chainOwnerFor(task, nextDept);
    var title = task.title + ' — ' + deptName(nextDept);
    var whoLabel = ownerId ? memberName(ownerId) : ('قسم ' + deptName(nextDept));
    var note = 'جاية من ' + (task.ownerId ? memberName(task.ownerId) : ('قسم ' + deptName(task.dept))) + ' بعد ما خلّص «' + task.title + '»';
    var due = chainDue();
    task.history = task.history || [];
    task.history.push({
      at: nowISO(), fromDept: task.dept, toDept: nextDept,
      by: memberName(task.ownerId), delivered: task.output || '', next: whoLabel
    });
    save(true);
    boardAddCard({ title: title, tag: deptName(nextDept), who: whoLabel, note: note, due: due, col: 'new' })
      .then(function (ok) {
        if (ok) {
          boardPull();
          toast('اتعملت مهمة لـ ' + whoLabel + ' في ' + deptName(nextDept));
        } else {
          var id = 'chain-' + task.id + '-' + nextDept;
          if (!taskById(id)) {
            state.tasks.push({
              id: id, title: title, project: task.project, dept: nextDept, ownerId: ownerId,
              due: due, status: 'new', output: task.output || '', note: note,
              source: 'سلسلة', sourceId: '', demo: false, history: [],
              createdAt: nowISO(), updatedAt: nowISO()
            });
          }
          save(); render();
          toast('اتعملت هنا، وهتتنقل للمكتب لما الشبكة ترجع');
        }
        if (taskById(task.id)) openTask(task.id);
      });
  }

  function tasksOf(memberId) {
    return state.tasks.filter(function (t) { return t.ownerId === memberId && t.status !== 'done'; });
  }
  function tasksInDept(deptId) {
    return state.tasks.filter(function (t) { return t.dept === deptId; });
  }
  function openTasks() {
    return state.tasks.filter(function (t) { return t.status !== 'done'; });
  }
  function counts() {
    var c = { overdue: 0, review: 0, todayDone: 0, open: 0, byStatus: { new: 0, doing: 0, review: 0, done: 0 } };
    state.tasks.forEach(function (t) {
      c.byStatus[t.status] = (c.byStatus[t.status] || 0) + 1;
      if (t.status !== 'done') {
        c.open++;
        if (isOverdue(t)) c.overdue++;
        if (t.status === 'review') c.review++;
      } else if (t.updatedAt && sameDay(new Date(t.updatedAt), new Date())) {
        c.todayDone++;
      }
    });
    return c;
  }

  function hasDemo() {
    return state.tasks.some(function (t) { return t.demo; }) ||
      state.members.some(function (m) { return m.demo; }) ||
      state.depts.some(function (d) { return d.demo; });
  }

  /* ---------- rendering ---------- */
  var view = 'office';
  var twoD = false;

  function $(id) { return document.getElementById(id); }

  function render() {
    renderQuickNav();
    renderStats();
    renderBoard();
    renderToday();
    renderTeam();
    renderSettings();
    renderPlan();
    paintSavePill();
    if (window.Office3D) window.Office3D.refresh();
  }

  function renderQuickNav() {
    var el = $('quicknav');
    if (!el) return;
    var html = '<button class="chip" type="button" data-act="fly-overview">نظرة عامة</button>';
    visibleDepts().forEach(function (d) {
      html += '<button class="chip" type="button" data-act="fly-dept" data-id="' + esc(d.id) + '">' +
        '<span class="dot" style="background:' + esc(d.color) + '"></span>' + esc(d.name) + '</button>';
    });
    state.members.forEach(function (m) {
      html += '<button class="chip" type="button" data-act="open-member" data-id="' + esc(m.id) + '">' +
        '<span class="dot" style="background:' + esc(m.color) + '"></span>' + esc(m.name) + '</button>';
    });
    el.innerHTML = html;
  }

  function renderStats() {
    var el = $('officestats');
    if (!el) return;
    var c = counts();
    el.innerHTML =
      '<div class="stat ' + (c.overdue ? 'bad' : 'good') + '"><b>' + c.overdue + '</b><span>متأخر</span></div>' +
      '<div class="stat ' + (c.review ? 'warn' : 'good') + '"><b>' + c.review + '</b><span>مستني قرارك</span></div>' +
      '<div class="stat good"><b>' + c.todayDone + '</b><span>خلص النهاردة</span></div>';
  }

  function taskCard(t) {
    var cls = 'task' + (isOverdue(t) ? ' overdue' : '');
    return '<button class="' + cls + '" type="button" data-act="open-task" data-id="' + esc(t.id) + '">' +
      '<span class="t">' + esc(t.title) + '</span>' +
      '<span class="meta">' +
        '<span class="badge" style="background:' + esc(deptColor(t.dept)) + '22;color:' + esc(deptColor(t.dept)) + '">' + esc(deptName(t.dept)) + '</span>' +
        '<span>' + esc(memberName(t.ownerId)) + '</span>' +
        '<span class="due">' + esc(dueLabel(t)) + '</span>' +
        (t.demo ? '<span class="badge demo">تجريبي</span>' : '') +
      '</span>' +
    '</button>';
  }

  function renderBoard() {
    var el = $('board');
    if (!el) return;
    var html = '';
    STATUS.forEach(function (s) {
      var list = state.tasks.filter(function (t) { return t.status === s.id; });
      list.sort(function (a, b) { return (a.due || '').localeCompare(b.due || ''); });
      html += '<div class="col" data-s="' + s.id + '"><h3>' + s.label + ' <span class="n">' + list.length + '</span></h3>';
      if (!list.length) html += '<p class="empty">مفيش حاجة هنا</p>';
      list.forEach(function (t) { html += taskCard(t); });
      html += '</div>';
    });
    el.innerHTML = html;
  }

  function renderToday() {
    var el = $('view-today');
    if (!el) return;
    var overdue = openTasks().filter(isOverdue);
    var today = openTasks().filter(function (t) { return isToday(t) && !isOverdue(t); });
    var waiting = openTasks().filter(function (t) { return t.status === 'review'; });

    function block(title, list, emptyMsg) {
      var h = '<div class="sect"><h2>' + title + ' <span class="count">' + list.length + '</span></h2>';
      if (!list.length) h += '<p class="empty">' + emptyMsg + '</p>';
      list.forEach(function (t) {
        h += '<button class="row" type="button" data-act="open-task" data-id="' + esc(t.id) + '">' +
          '<span class="grow"><span class="ttl">' + esc(t.title) + '</span>' +
          '<span class="sub">' + esc(deptName(t.dept)) + ' · ' + esc(memberName(t.ownerId)) + ' · ' + esc(dueLabel(t)) + '</span></span>' +
          '<span class="badge s-' + t.status + '">' + statusLabel(t.status) + '</span>' +
        '</button>';
      });
      return h + '</div>';
    }

    el.innerHTML = '<h2 style="font-size:15px;margin:0 0 4px">' + fmtFull(new Date().toISOString()) + '</h2>' +
      '<p class="sub" style="font-size:12px;color:var(--muted);margin:0">اللي محتاج منك حاجة النهاردة</p>' +
      block('متأخر', overdue, 'مفيش حاجة متأخرة') +
      block('مستني قرارك', waiting, 'مفيش حاجة مستنية موافقتك') +
      block('المطلوب النهاردة', today, 'مفيش تسليمات النهاردة');
  }

  function renderTeam() {
    var el = $('view-team');
    if (!el) return;
    var html = '<div class="btnrow" style="margin-bottom:10px">' +
      '<button class="btn neon" type="button" data-act="add-member">＋ عضو جديد</button></div>';
    state.members.forEach(function (m) {
      var open = tasksOf(m.id);
      html += '<button class="row" type="button" data-act="open-member" data-id="' + esc(m.id) + '">' +
        '<span class="dot" style="width:14px;height:14px;border-radius:50%;margin-top:5px;background:' + esc(m.color) + '"></span>' +
        '<span class="grow"><span class="ttl">' + esc(m.name) + ' <span class="badge ' + TYPE[m.type].cls + '">' + TYPE[m.type].label + '</span></span>' +
        '<span class="sub">' + esc(m.role) + '</span>' +
        '<span class="sub">' + esc(deptName(m.dept)) + ' · شغال على ' + open.length + ' مهمة' + (m.lastUpdate ? ' · آخر تحديث ' + esc(relTime(m.lastUpdate)) : '') + '</span></span>' +
        (m.demo ? '<span class="badge demo">تجريبي</span>' : '') +
      '</button>';
    });
    html += '<div class="note"><b>مين فيهم حقيقي؟</b> هشام هو المالك وحسابه الحقيقي. بيتو شخصية عرض لشخص شغال معاك فعليًا على القناة. جيمي وكينج مساعدين AI، ومكتوب عليهم كده، ومش بيتحسبلهم أي شغل ما اتعملش فعلًا.</div>';
    el.innerHTML = html;
  }

  function renderSettings() {
    var el = $('view-settings');
    if (!el) return;
    var dhtml = '';
    state.depts.forEach(function (d) {
      dhtml += '<div class="row"><span class="dot" style="width:12px;height:12px;border-radius:50%;margin-top:6px;background:' + esc(d.color) + '"></span>' +
        '<span class="grow"><span class="ttl">' + esc(d.name) + (d.hidden ? ' <span class="badge">مخفي</span>' : '') + '</span>' +
        '<span class="sub">' + esc(d.desc || '') + ' · مسؤول القسم: ' + esc(memberName(d.leadId)) + '</span></span>' +
        '<span class="btnrow"><button class="btn sm" type="button" data-act="edit-dept" data-id="' + esc(d.id) + '">تعديل</button>' +
        '<button class="btn sm danger" type="button" data-act="del-dept" data-id="' + esc(d.id) + '">مسح</button></span></div>';
    });

    el.innerHTML =
      '<div class="sect"><h2>المقر</h2>' +
        '<div class="field"><label for="set-project">اسم المشروع</label><input id="set-project" value="' + esc(state.settings.project) + '"></div>' +
        '<div class="field"><label for="set-field">المجال</label><input id="set-field" value="' + esc(state.settings.field) + '"></div>' +
        '<button class="btn purple" type="button" data-act="save-settings">حفظ الإعدادات</button>' +
      '</div>' +
      '<div class="sect"><h2>الأقسام <button class="btn sm neon" type="button" data-act="add-dept">＋ قسم</button></h2>' + dhtml + '</div>' +
      '<div class="sect"><h2>العرض</h2>' +
        '<div class="row"><span class="grow"><span class="ttl">وحدة التسويق والمبيعات</span>' +
        '<span class="sub">مخفية لأن مفيش عملاء ولا CRM متوصل. لو حبيت تظهرها شغّلها من هنا.</span></span>' +
        '<button class="btn sm" type="button" data-act="toggle-sales">' + (state.settings.showSales ? 'اخفيها' : 'اظهرها') + '</button></div>' +
      '</div>' +
      '<div class="sect"><h2>الصلاحيات</h2>' +
        '<div class="row"><span class="grow"><span class="ttl">مين يقدر يعدّل</span><span class="sub">انت بس، المالك. مفيش حسابات للأعضاء، فاللي في المقر شخصيات عرض مش ناس بتدخل بحساب.</span></span></div>' +
        '<div class="row"><span class="grow"><span class="ttl">مساعدين AI</span><span class="sub">جيمي وكينج مكتوب عليهم مساعد AI، ومش بيتحسبلهم إنهم نفذوا حاجة إلا لو مسجلة هنا فعلًا.</span></span></div>' +
        '<div class="row"><span class="grow"><span class="ttl">التكاملات</span><span class="sub">أي تكامل مش متوصل بيظهر معطّل، ومش بيعرض أي رقم من عنده.</span></span></div>' +
      '</div>' +
      '<div class="sect"><h2>التكاملات</h2>' +
        '<div class="row"><span class="grow"><span class="ttl">يوتيوب</span><span class="sub">مش متصل — الأرقام بتتقرأ من الاستوديو يدويًا</span></span><span class="badge">معطّل</span></div>' +
        '<div class="row"><span class="grow"><span class="ttl">إنستجرام</span><span class="sub">مش متصل — النشر بيتم من الاستوديو</span></span><span class="badge">معطّل</span></div>' +
        '<div class="row"><span class="grow"><span class="ttl">جوجل كالندر</span><span class="sub">مش متصل — المواعيد مكتوبة هنا بس</span></span><span class="badge">معطّل</span></div>' +
        '<div class="note">مفيش أي ربط حقيقي من الصفحة دي. الأرقام والحالات اللي هنا هي اللي انت أو كينج كتبتوها، مش مسحوبة من يوتيوب.</div>' +
      '</div>' +
      '<div class="sect"><h2>البيانات</h2>' +
        '<div class="btnrow">' +
          (hasDemo() ? '<button class="btn" type="button" data-act="clear-demo">امسح البيانات التجريبية</button>' : '') +
          '<button class="btn" type="button" data-act="export">نزّل نسخة JSON</button>' +
          '<button class="btn" type="button" data-act="import">ارفع نسخة</button>' +
          '<button class="btn danger" type="button" data-act="reset">رجّع كل حاجة من الأول</button>' +
        '</div>' +
        '<div class="note">المهام اللي جوه المقر دي شغل حقيقي: كارت لوحة المكتب (قراءة ' + esc(BOARD_READ) + ') + الشغل الحالي على القناة. مفيش حاجة تجريبية.</div>' +
        '<div class="note">المهام اللي جاية من لوحة المكتب بتتزامن معاها وهي شغالة قدامك (كل ٤٥ ثانية)، وأي تغيير حالة هنا بيروح للمكتب. المتصفح ده بيحفظ نسخة تشتغل بيها لو النت قطع. آخر حفظ: ' + esc(fmtTime(state.meta.savedAt)) + '</div>' +
      '</div>';
  }

  function renderPlan() {
    var el = $('plan');
    if (!el) return;
    var html = '';
    visibleDepts().forEach(function (d) {
      var people = state.members.filter(function (m) { return m.dept === d.id; });
      html += '<div class="room" data-act="open-dept" data-id="' + esc(d.id) + '" role="button" tabindex="0">' +
        '<h4><span>' + esc(d.name) + '</span><span>' + tasksInDept(d.id).length + ' مهمة</span></h4>' +
        '<div class="people">';
      if (!people.length) html += '<span class="sub" style="font-size:11px;color:var(--muted)">مفيش حد هنا</span>';
      people.forEach(function (m) {
        html += '<span class="person" data-act="open-member" data-id="' + esc(m.id) + '">' +
          '<span class="dot" style="background:' + esc(m.color) + '"></span>' + esc(m.name) + '</span>';
      });
      html += '</div>';
      var tks = tasksInDept(d.id);
      html += '<div class="roomtasks">';
      if (!tks.length) html += '<span class="sub" style="font-size:11px;color:var(--muted)">مفيش مهام في القسم ده</span>';
      tks.slice(0, 4).forEach(function (t) {
        var c = t.status === 'done' ? '#73c9a9' : t.status === 'review' ? '#d4b36a' : t.status === 'doing' ? '#4dd4ff' : '#a855f7';
        html += '<div class="rtask"><span class="dot" style="background:' + c + '"></span>' + esc(t.title) + '</div>';
      });
      if (tks.length > 4) html += '<div class="rtask more">+' + (tks.length - 4) + ' كمان</div>';
      html += '</div></div>';
    });
    html += '<div class="room" data-act="open-room" style="grid-column:1 / -1;cursor:pointer"><h4><span>غرفة الاجتماعات</span><span>—</span></h4>' +
      '<span class="sub" style="font-size:11px;color:var(--muted)">مفيهاش مواعيد متوصلة. الاجتماعات بتتكتب في المهام.</span></div>';
    el.innerHTML = html;
  }

  function setView(next) {
    view = next;
    ['office', 'board', 'today', 'team', 'settings'].forEach(function (v) {
      var sec = $('view-' + v);
      if (sec) sec.classList.toggle('hide', v !== next);
    });
    var tabs = document.querySelectorAll('#tabs button');
    for (var i = 0; i < tabs.length; i++) tabs[i].classList.toggle('on', tabs[i].getAttribute('data-view') === next);
    if (window.Office3D) window.Office3D.setActive(next === 'office' && !twoD);
    window.scrollTo(0, 0);
  }

  /* ---------- sheet ---------- */
  function openSheet(html) {
    var sheet = $('sheet'), bd = $('backdrop');
    sheet.innerHTML = html;
    sheet.classList.add('open');
    bd.classList.remove('hide');
    sheet.scrollTop = 0;
  }
  function closeSheet() {
    if (typeof roomStop === 'function') roomStop();
    $('sheet').classList.remove('open');
    $('backdrop').classList.add('hide');
  }
  function openModal(html) {
    var m = $('modal');
    m.innerHTML = '<div class="card">' + html + '</div>';
    m.classList.remove('hide');
  }
  function closeModal() {
    var m = $('modal');
    m.classList.add('hide');
    m.innerHTML = '';
  }

  function sheetHead(title, sub) {
    return '<div class="sheet-head"><div><h3>' + title + '</h3>' +
      (sub ? '<p class="sub" style="font-size:12px;color:var(--muted);margin:2px 0 0">' + sub + '</p>' : '') +
      '</div><button class="close" type="button" data-act="close-sheet" aria-label="قفل">×</button></div>';
  }


  /* ---------- غرفة الاجتماعات: محادثة مشتركة (صف منفصل على نفس الخادم) ---------- */
  var ROOM = {
    K: 'office3d-room-7f3a91c2d84e5b60',
    CACHE: 'office3d.room.v1',
    ME: 'office3d.me.v1',
    MAX_MSGS: 300, MAX_TEXT: 1000, MAX_CHARS: 45000,
    st: { msgs: [], seen: {}, at: '' },
    open: false, timer: null, ok: null, sending: false
  };

  function roomNorm(x) {
    var o = (x && typeof x === 'object') ? JSON.parse(JSON.stringify(x)) : {};
    if (!Array.isArray(o.msgs)) o.msgs = [];
    if (!o.seen || typeof o.seen !== 'object') o.seen = {};
    return o;
  }
  function roomMerge(a, b) {
    var out = roomNorm(a), byId = {};
    out.msgs.forEach(function (m) { if (m && m.id) byId[m.id] = m; });
    roomNorm(b).msgs.forEach(function (m) { if (m && m.id && !byId[m.id]) { byId[m.id] = m; out.msgs.push(m); } });
    out.msgs.sort(function (x, y) { return (x.at || '') < (y.at || '') ? -1 : (x.at || '') > (y.at || '') ? 1 : (x.id < y.id ? -1 : 1); });
    var sb = roomNorm(b).seen;
    Object.keys(sb).forEach(function (k) { if (!out.seen[k] || sb[k] > out.seen[k]) out.seen[k] = sb[k]; });
    if (!out.at || (roomNorm(b).at || '') > out.at) out.at = roomNorm(b).at || out.at;
    return out;
  }
  function roomTrim(st) {
    if (st.msgs.length > ROOM.MAX_MSGS) st.msgs = st.msgs.slice(st.msgs.length - ROOM.MAX_MSGS);
    while (st.msgs.length > 20 && JSON.stringify(st).length > ROOM.MAX_CHARS) st.msgs.shift();
    return st;
  }
  function roomCacheSave() { try { localStorage.setItem(ROOM.CACHE, JSON.stringify(ROOM.st)); } catch (e) {} }
  function roomCacheLoad() {
    try { ROOM.st = roomNorm(JSON.parse(localStorage.getItem(ROOM.CACHE) || 'null')); } catch (e) { ROOM.st = roomNorm(null); }
  }
  function roomRead() { return boardRpc('get_board', { p_key: ROOM.K }); }
  function roomSet(st) { return boardRpc('set_board', { p_key: ROOM.K, p_state: st }); }

  function roomMe() {
    try { var m = JSON.parse(localStorage.getItem(ROOM.ME) || 'null'); if (m && m.id && m.name) return m; } catch (e) {}
    return null;
  }

  function roomPull() {
    return roomRead().then(function (srv) {
      ROOM.ok = true;
      var merged = roomMerge(ROOM.st, srv);
      var changed = JSON.stringify(merged.msgs.map(function (m) { return m.id; })) !== JSON.stringify(ROOM.st.msgs.map(function (m) { return m.id; })) ||
        JSON.stringify(merged.seen) !== JSON.stringify(ROOM.st.seen);
      ROOM.st = merged; roomCacheSave();
      if (ROOM.open) roomPaint(changed);
      return changed;
    }).catch(function () { ROOM.ok = false; if (ROOM.open) roomPaint(false); return false; });
  }

  function roomSend(text) {
    var me = roomMe();
    var msg = {
      id: 'm' + Date.now() + Math.random().toString(36).slice(2, 6),
      at: isoUtc(), from: me.id, name: me.name, kind: 'human', via: 'app',
      text: text.slice(0, ROOM.MAX_TEXT)
    };
    function attempt() {
      return roomRead().catch(function () { return null; }).then(function (srv) {
        var st = roomMerge(srv, ROOM.st);
        var have = st.msgs.some(function (m) { return m.id === msg.id; });
        if (!have) st.msgs.push(msg);
        st.msgs.sort(function (x, y) { return (x.at || '') < (y.at || '') ? -1 : 1; });
        st.seen[me.id] = msg.at;
        st.at = isoUtc();
        roomTrim(st);
        return roomSet(st).then(function () { return roomRead(); }).then(function (after) {
          var okRow = !!(after && after.at === st.at);
          return { ok: okRow, st: roomMerge(st, after) };
        });
      });
    }
    return attempt().then(function (r) { return r.ok ? r : attempt(); }).then(function (r) {
      if (r.ok) { ROOM.st = r.st; roomCacheSave(); ROOM.ok = true; }
      return r.ok ? msg : false;
    }).catch(function () { return false; });
  }


  var ROOM_AI = {
    jimmy: { name: 'جيمي', fn: 'rapid-processor', role: 'مسؤول عن مراجعة كل حاجة مع بيتو وكينج وجيرو قبل ما أي شورت يتنشر' },
    jiro: { name: 'جيرو', fn: 'clever-processor', role: 'مسؤول عن توليد الصور والبرومتات اللي بتبقى الصورة المصغرة. مش بترسم الصور بنفسك، بتكتب البرومت جاهز لأداة توليد صور' }
  };
  ROOM.pending = {}; ROOM.failed = {};
  try { var rq = /[?&]room=(office3d-room-test-[a-z0-9]{6,24})/.exec(location.search); if (rq) { ROOM.K = rq[1]; ROOM.CACHE += '.' + rq[1]; ROOM.ME += '.test'; } } catch (e) {}

  function roomPrompt(id) {
    var a = ROOM_AI[id];
    var recent = ROOM.st.msgs.slice(-12).map(function (m) { return (m.name || m.from) + ': ' + m.text; }).join('\n');
    var open = state.tasks.filter(function (t) { return t.status !== 'done'; }).slice(0, 10).map(function (t) {
      return '- ' + t.title + ' (' + deptName(t.dept) + '، ' + (t.ownerId ? memberName(t.ownerId) : 'من غير مسؤول') + '، ' + statusLabel(t.status) + ')';
    }).join('\n');
    return 'إنت ' + a.name + '، عضو في فريق برمجاوي (قناة تعليم برمجة من الصفر بالعربي على يوتيوب شورتس وإنستجرام، الفريق: هشام صاحب القناة، كينج، بيتو، جيمي، جيرو). دورك: ' + a.role + '.\n' +
      'إنت في غرفة اجتماعات الفريق. دي المهام المفتوحة دلوقتي:\n' + (open || '(مفيش)') + '\n\n' +
      'آخر الرسايل في الغرفة:\n' + recent + '\n\n' +
      'رد على آخر رسالة بالعربي المصري، باختصار في جملتين أو تلاتة، بصوتك إنت من دورك. ماتكتبش اسمك في أول الرد. اتكلم عن نفسك بس: ماتتكلمش بالنيابة عن حد تاني ولا تقول إن حد تاني هيعمل حاجة. ماتخترعش شغل اتعمل ولا أرقام مش موجودة فوق. لو مش عارف قول إنك مش عارف.';
  }

  function roomAiCall(id) {
    var prompt = roomPrompt(id);
    function once() {
      var ac = new AbortController(), to = setTimeout(function () { ac.abort(); }, 45000);
      return fetch(BOARD.SB + '/functions/v1/' + ROOM_AI[id].fn, {
        method: 'POST', signal: ac.signal,
        headers: { apikey: BOARD.SK, 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: prompt })
      }).then(function (r) { return r.json(); }).then(function (j) {
        clearTimeout(to);
        if (j && typeof j.text === 'string' && j.text.trim()) return { text: j.text.trim(), model: j.model || '' };
        throw new Error('empty');
      }, function (e) { clearTimeout(to); throw e; });
    }
    return once().catch(function () { return new Promise(function (r) { setTimeout(r, 3000); }).then(once); });
  }

  function roomPostRecord(rec) {
    return roomRead().catch(function () { return null; }).then(function (srv) {
      var st = roomMerge(srv, ROOM.st);
      if (!st.msgs.some(function (m) { return m.id === rec.id; })) st.msgs.push(rec);
      st.msgs.sort(function (x, y) { return (x.at || '') < (y.at || '') ? -1 : 1; });
      st.seen[rec.from] = rec.at;
      st.at = isoUtc();
      roomTrim(st);
      return roomSet(st).then(function () { return roomRead(); }).then(function (after) {
        var ok = !!(after && after.at === st.at);
        ROOM.st = roomMerge(st, after); roomCacheSave();
        return ok;
      });
    });
  }

  function roomAskAi(srcMsg) {
    Object.keys(ROOM_AI).forEach(function (id) {
      ROOM.pending[id] = true; delete ROOM.failed[id];
      roomPaint(true);
      roomAiCall(id).then(function (r) {
        var rec = { id: 'r-' + srcMsg.id + '-' + id, at: isoUtc(), from: id, name: ROOM_AI[id].name, kind: 'ai', via: ROOM_AI[id].fn, model: r.model, replyTo: srcMsg.id, text: r.text.slice(0, ROOM.MAX_TEXT) };
        return roomPostRecord(rec).then(function (ok) { if (!ok) { return roomPostRecord(rec); } return true; });
      }).then(function () { ROOM.pending[id] = false; roomPaint(true); var l = $('room-list'); if (l) l.scrollTop = l.scrollHeight; },
        function () { ROOM.pending[id] = false; ROOM.failed[id] = { src: srcMsg.id }; roomPaint(true); });
    });
  }

  var ROSTER_LOCAL = {
    king: 'ai', hesham: 'owner', beto: 'human', jimmy: 'ai', jiro: 'ai'
  };

  function roomPresenceHtml() {
    var st = ROOM.st, rows = '';
    state.members.forEach(function (m) {
      var line;
      if (m.id === 'king') {
        var seen = st.seen.king;
        line = seen ? ('بيرد من خلال Instinct · آخر ظهور ' + relTime(seen)) : 'بيرد من خلال Instinct · لسه ما ظهرش في الغرفة';
      } else if (m.type === 'ai') {
        line = ROOM_AI[m.id] ? 'بيرد في الغرفة بنفسه (مساعد AI)' : 'في الغرفة، بس مش متصل بالرد لسه';
      } else {
        var sn = st.seen[m.id];
        line = sn ? ('بيكتب من الأبلكيشن · آخر رسالة ' + relTime(sn)) : 'بيكتب من الأبلكيشن · لسه ما كتبش';
      }
      line = (ROOM.meeting ? 'في اجتماع · ' : '') + line;
      rows += '<div class="rp"><span class="rn">' + esc(m.name) + ' <span class="badge ' + (TYPE[m.type] ? TYPE[m.type].cls : '') + '">' + esc(TYPE[m.type] ? TYPE[m.type].label : '') + '</span></span><span class="rs">' + esc(line) + '</span></div>';
    });
    return rows;
  }

  function roomNotice() {
    var msgs = ROOM.st.msgs;
    var lastHuman = null, lastKing = null;
    msgs.forEach(function (m) { if (m.from === 'king') lastKing = m; else lastHuman = m; });
    if (!msgs.length) return 'الغرفة فاضية. جيمي وجيرو بيردوا بنفسهم لما حد يكتب. كينج بيرد لما Instinct يكتب. بيتو بيرد بس لو كتب بنفسه.';
    if (lastHuman && (!lastKing || lastKing.at < lastHuman.at)) {
      var age = Date.now() - new Date(lastHuman.at).getTime();
      if (age > 3 * 60000) return 'كينج لسه ما ردش على آخر رسالة (من ' + relTime(lastHuman.at) + '). هو بيرد لما Instinct يكتب، مش تلقائي. بيتو بيرد بس لو كتب بنفسه.';
    }
    return '';
  }

  function roomMsgHtml(m, me) {
    var mine = me && m.from === me.id;
    var kindLabel = m.kind === 'ai' ? 'مساعد AI' : (m.from === 'hesham' ? 'المالك' : 'شخص حقيقي');
    var cls = m.kind === 'ai' ? 'ai' : (m.from === 'hesham' ? 'owner' : 'human');
    return '<div class="rmsg' + (mine ? ' mine' : '') + '">' +
      '<div class="rname"><b>' + esc(m.name || m.from) + '</b> <span class="badge ' + cls + '">' + kindLabel + '</span> <span class="rtime">' + esc(fmtTime(m.at)) + '</span></div>' +
      '<div class="rtext">' + esc(m.text) + '</div></div>';
  }

  function roomPaint(scroll) {
    var list = $('room-list');
    if (!list) return;
    var me = roomMe();
    var near = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
    var extra = '';
    Object.keys(ROOM_AI).forEach(function (id) {
      if (ROOM.pending[id]) extra += '<div class="rmsg pend"><div class="rname"><b>' + esc(ROOM_AI[id].name) + '</b> <span class="badge ai">مساعد AI</span></div><div class="rtext">بيكتب…</div></div>';
      else if (ROOM.failed[id]) extra += '<div class="rmsg fail"><div class="rname"><b>' + esc(ROOM_AI[id].name) + '</b> <span class="badge ai">مساعد AI</span></div><div class="rtext">ما قدرش يرد دلوقتي (الخدمة ما ردتش). مفيش رد اتألف.</div></div>';
    });
    list.innerHTML = (ROOM.st.msgs.map(function (m) { return roomMsgHtml(m, me); }).join('') || '<div class="rempty">مفيش رسايل لسه.</div>') + extra;
    if (scroll && near) list.scrollTop = list.scrollHeight;
    var n = roomNotice(), nb = $('room-notice');
    if (nb) { nb.textContent = n; nb.style.display = n ? '' : 'none'; }
    var pr = $('room-presence'); if (pr) pr.innerHTML = roomPresenceHtml();
    var sy = $('room-sync');
    if (sy) { sy.textContent = ROOM.ok === false ? '✗ مش قادر أوصل للغرفة، بعرض المحفوظ' : (ROOM.ok ? '✓ الغرفة متزامنة' : '…'); sy.className = 'savepill ' + (ROOM.ok === false ? 'bad' : (ROOM.ok ? 'ok' : '')); }
  }

  function roomStop() {
    ROOM.open = false;
    if (ROOM.timer) { clearInterval(ROOM.timer); ROOM.timer = null; }
  }

  function openRoom() {
    startMeeting();
    roomCacheLoad();
    var me = roomMe();
    var html = sheetHead('غرفة الاجتماعات · في اجتماع', 'محادثة مشتركة مع الفريق. كل واحد بيرد باسمه. مهام الفريق مابتتغيرش من الاجتماع.') +
      '<div class="btnrow" style="margin:0 0 8px"><button class="btn sm danger" type="button" data-act="end-meeting">إنهاء الاجتماع</button></div>' +
      '<div class="rsync"><span id="room-sync" class="savepill">…</span></div>' +
      '<div id="room-notice" class="rnotice" style="display:none"></div>' +
      '<div id="room-list" class="rlist" aria-live="polite"></div>';
    if (me) {
      html += '<div class="rme">بتكتب باسم <b>' + esc(me.name) + '</b> · <button class="linkbtn" type="button" data-act="room-switch">غيّر</button></div>' +
        '<div class="rcomp"><textarea id="room-input" dir="rtl" rows="2" maxlength="' + ROOM.MAX_TEXT + '" placeholder="اكتب رسالتك…"></textarea>' +
        '<button class="btn neon" type="button" data-act="room-send" id="room-sendbtn">ابعت</button></div>';
    } else {
      html += '<div class="rwho"><p>إنت مين؟ هنكتب اسمك فوق كل رسالة.</p>' +
        '<div class="btnrow"><button class="btn neon" type="button" data-act="room-me" data-id="hesham" data-name="هشام">هشام</button>' +
        '<button class="btn purple" type="button" data-act="room-me" data-id="beto" data-name="بيتو">بيتو</button></div>' +
        '<div class="field" style="margin-top:8px"><label for="room-guest">أو اسم تاني</label><input id="room-guest" dir="rtl" maxlength="24" placeholder="اسمك"></div>' +
        '<button class="btn" type="button" data-act="room-me-guest">كمّل</button></div>';
    }
    html += '<details class="rpres"><summary>مين في الغرفة</summary><div id="room-presence"></div></details>';
    openSheet(html);
    ROOM.open = true;
    roomPaint(true);
    var l = $('room-list'); if (l) l.scrollTop = l.scrollHeight;
    roomPull().then(function () { var l2 = $('room-list'); if (l2) l2.scrollTop = l2.scrollHeight; });
    if (ROOM.timer) clearInterval(ROOM.timer);
    ROOM.timer = setInterval(function () { if (!document.hidden && ROOM.open) roomPull(); }, 30000);
  }

  ROOM.meeting = false;

  function meetBarPaint() {
    var bar = $('meetbar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'meetbar'; bar.className = 'meetbar hide';
      var st = $('stage'); if (st && st.parentNode) st.parentNode.insertBefore(bar, st);
    }
    if (!ROOM.meeting) { bar.classList.add('hide'); bar.innerHTML = ''; return; }
    bar.classList.remove('hide');
    bar.innerHTML = '<span class="mt">الاجتماع شغال · ' + state.members.length + ' في الغرفة · مهام الفريق زي ما هي</span>' +
      '<span class="mb"><button class="btn sm neon" type="button" data-act="open-room">افتح الشات</button>' +
      '<button class="btn sm danger" type="button" data-act="end-meeting">إنهاء الاجتماع</button></span>';
  }

  function startMeeting() {
    if (ROOM.meeting) return;
    ROOM.meeting = true;
    if (window.Office3D && window.Office3D.setMeeting) window.Office3D.setMeeting(true);
    meetBarPaint();
  }
  function endMeeting() {
    ROOM.meeting = false;
    if (window.Office3D && window.Office3D.setMeeting) window.Office3D.setMeeting(false);
    meetBarPaint();
  }

  function openMember(id) {
    var m = memberById(id);
    if (!m) return;
    var open = tasksOf(id);
    var html = sheetHead(esc(m.name) + ' <span class="badge ' + TYPE[m.type].cls + '">' + TYPE[m.type].label + '</span>', esc(m.role)) +
      (ROOM.meeting ? '<div class="rnotice">في اجتماع دلوقتي. مهامه زي ما هي، مفيش حاجة اتغيرت.</div>' : '');
    html += '<dl class="kv">' +
      '<dt>القسم</dt><dd>' + esc(deptName(m.dept)) + '</dd>' +
      (m.lastUpdate ? '<dt>آخر تحديث</dt><dd>' + esc(relTime(m.lastUpdate)) + '</dd>' : '') +
      '<dt>مهام مفتوحة</dt><dd>' + open.length + '</dd>' +
      '</dl>';
    html += '<div class="block"><h4>المسؤوليات</h4><ul class="clean">' +
      (m.resp && m.resp.length ? m.resp.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') : '<li>مفيش مسؤوليات مكتوبة</li>') +
      '</ul></div>';
    html += '<div class="block"><h4>شغال على إيه دلوقتي</h4>';
    if (!open.length) html += '<p class="sub" style="font-size:12px;color:var(--muted);margin:0">مفيش مهام مفتوحة</p>';
    open.forEach(function (t) {
      html += '<div class="row" data-act="open-task" data-id="' + esc(t.id) + '" role="button" tabindex="0">' +
        '<span class="grow"><span class="ttl">' + esc(t.title) + '</span>' +
        '<span class="sub">' + esc(dueLabel(t)) + ' · ' + esc(deptName(t.dept)) + '</span></span>' +
        '<span class="badge s-' + t.status + '">' + statusLabel(t.status) + '</span></div>';
    });
    html += '</div>';
    if (m.type === 'ai') {
      html += '<div class="note">مساعد AI — شخصية في المقر، مش حساب حقيقي. المهام اللي فوق شغل مطلوب منه فعلًا، ومش بيتحسبله إنه عمل حاجة ما اتعملتش.</div>';
    }
    html += '<div class="btnrow" style="margin-top:12px">' +
      '<button class="btn purple" type="button" data-act="add-task" data-member="' + esc(m.id) + '">＋ مهمة ليه</button>' +
      '<button class="btn" type="button" data-act="edit-member" data-id="' + esc(m.id) + '">تعديل</button>' +
      '<button class="btn danger" type="button" data-act="del-member" data-id="' + esc(m.id) + '">مسح</button>' +
      '</div>';
    openSheet(html);
  }

  function openDept(id) {
    var d = deptById(id);
    if (!d) return;
    var list = tasksInDept(id);
    var html = sheetHead(esc(d.name), esc(d.desc || ''));
    html += '<dl class="kv">' +
      '<dt>مسؤول القسم</dt><dd>' + esc(memberName(d.leadId)) + '</dd>' +
      '<dt>المهام</dt><dd>' + list.length + ' مهمة · ' + list.filter(function (t) { return t.status !== 'done'; }).length + ' مفتوحة</dd>' +
      '</dl>';
    html += '<div class="block"><h4>الناس في القسم</h4>';
    var people = state.members.filter(function (m) { return m.dept === id; });
    if (!people.length) html += '<p class="sub" style="font-size:12px;color:var(--muted);margin:0">مفيش حد متسجل هنا</p>';
    people.forEach(function (m) {
      html += '<div class="row" data-act="open-member" data-id="' + esc(m.id) + '" role="button" tabindex="0">' +
        '<span class="dot" style="width:12px;height:12px;border-radius:50%;margin-top:6px;background:' + esc(m.color) + '"></span>' +
        '<span class="grow"><span class="ttl">' + esc(m.name) + '</span><span class="sub">' + esc(m.role) + '</span></span>' +
        '<span class="badge ' + TYPE[m.type].cls + '">' + TYPE[m.type].label + '</span></div>';
    });
    html += '</div><div class="block"><h4>مهام القسم</h4>';
    if (!list.length) html += '<p class="sub" style="font-size:12px;color:var(--muted);margin:0">مفيش مهام</p>';
    list.sort(function (a, b) { return (a.due || '').localeCompare(b.due || ''); }).forEach(function (t) {
      html += '<div class="row" data-act="open-task" data-id="' + esc(t.id) + '" role="button" tabindex="0">' +
        '<span class="grow"><span class="ttl">' + esc(t.title) + '</span>' +
        '<span class="sub">' + esc(memberName(t.ownerId)) + ' · ' + esc(dueLabel(t)) + '</span></span>' +
        '<span class="badge s-' + t.status + '">' + statusLabel(t.status) + '</span></div>';
    });
    html += '</div><div class="btnrow" style="margin-top:12px">' +
      '<button class="btn purple" type="button" data-act="add-task" data-dept="' + esc(d.id) + '">＋ مهمة في القسم</button>' +
      '<button class="btn" type="button" data-act="edit-dept" data-id="' + esc(d.id) + '">تعديل القسم</button>' +
      '</div>';
    openSheet(html);
  }

  function openTask(id) {
    var t = taskById(id);
    if (!t) return;
    var html = sheetHead(esc(t.title), esc(t.project || '') + ' · ' + esc(deptName(t.dept)));
    html += '<dl class="kv">' +
      '<dt>المسؤول</dt><dd>' + esc(memberName(t.ownerId)) + '</dd>' +
      '<dt>الموعد</dt><dd>' + esc(dueLabel(t)) + '</dd>' +
      '<dt>الحالة</dt><dd>' + statusLabel(t.status) + '</dd>' +
      '<dt>المخرج المطلوب</dt><dd>' + esc(t.output || 'مش مكتوب') + '</dd>' +
      (t.note ? '<dt>التفاصيل</dt><dd>' + esc(t.note) + '</dd>' : '') +
      (t.demo ? '<dt>نوع البيانات</dt><dd>تجريبية — اقدر تعدّلها أو تمسحها</dd>' : '') +
      '</dl>';
    html += '<div class="block"><h4>انقل الحالة</h4><div class="btnrow">';
    STATUS.forEach(function (s) {
      html += '<button class="btn sm' + (t.status === s.id ? ' purple' : '') + '" type="button" data-act="set-status" data-id="' + esc(t.id) + '" data-status="' + s.id + '">' + s.label + '</button>';
    });
    html += '</div></div>';
    if (t.history && t.history.length) {
      html += '<div class="block"><h4>سجل التسليم</h4>';
      t.history.slice().reverse().forEach(function (h) {
        html += '<div class="row"><span class="grow"><span class="ttl">' + esc(deptName(h.fromDept)) + ' ← ' + esc(deptName(h.toDept)) + '</span>' +
          '<span class="sub">سلّم: ' + esc(h.by || '—') + ' · استلم: ' + esc(h.next || '—') + '</span>' +
          '<span class="sub">' + esc(h.delivered || '') + '</span></span>' +
          '<span class="badge">' + esc(fmtDate(h.at)) + ' ' + esc(fmtTime(h.at)) + '</span></div>';
      });
      html += '</div>';
    }
    var nx = chainNext(t.dept);
    html += '<div class="block"><h4>الخطوة الجاية</h4>';
    if (!nx) {
      html += '<div class="note">آخر مرحلة في السلسلة (' + esc(chainStages().map(deptName).join(' ← ')) + ') — لما تخلص مفيش مهمة جديدة بتتعمل.</div>';
    } else {
      var nxOwner = chainOwnerFor(t, nx);
      html += '<div class="note">السلسلة: ' + esc(chainStages().map(deptName).join(' ← ')) + '</div>' +
        '<div class="row"><span class="grow"><span class="ttl">' + esc(deptName(nx)) + '</span>' +
        '<span class="sub">لما تخلص، بتتعمل مهمة لـ ' + esc(nxOwner ? memberName(nxOwner) : 'قسم ' + deptName(nx)) + ' ميعادها ' + esc(fmtDate(new Date(chainDue()))) + '</span></span></div>' +
        '<div class="field"><label for="chain-owner">المسؤول بعدها</label><select id="chain-owner">' +
        '<option value=""' + (!nxOwner ? ' selected' : '') + '>القسم (من غير شخص)</option>' +
        state.members.map(function (m) { return '<option value="' + esc(m.id) + '"' + (m.id === nxOwner ? ' selected' : '') + '>' + esc(m.name) + '</option>'; }).join('') +
        '</select></div>' +
        '<button class="btn sm" type="button" data-act="set-chain-owner" data-id="' + esc(t.id) + '">احفظ المسؤول</button>';
    }
    html += '</div>';
    html += '<div class="btnrow" style="margin-top:12px">' +
      '<button class="btn purple" type="button" data-act="handoff" data-id="' + esc(t.id) + '">انقلها لقسم تاني</button>' +
      '<button class="btn" type="button" data-act="edit-task" data-id="' + esc(t.id) + '">تعديل</button>' +
      '<button class="btn danger" type="button" data-act="del-task" data-id="' + esc(t.id) + '">مسح</button>' +
      '</div>';
    openSheet(html);
  }

  /* ---------- forms ---------- */
  function memberOptions(selected) {
    return '<option value=""' + (!selected ? ' selected' : '') + '>من غير مسؤول (القسم)</option>' + state.members.map(function (m) {
      return '<option value="' + esc(m.id) + '"' + (m.id === selected ? ' selected' : '') + '>' + esc(m.name) + '</option>';
    }).join('');
  }
  function deptOptions(selected, includeHidden) {
    return state.depts.filter(function (d) { return includeHidden || !d.hidden; }).map(function (d) {
      return '<option value="' + esc(d.id) + '"' + (d.id === selected ? ' selected' : '') + '>' + esc(d.name) + '</option>';
    }).join('');
  }
  function typeOptions(selected) {
    return Object.keys(TYPE).map(function (k) {
      return '<option value="' + k + '"' + (k === selected ? ' selected' : '') + '>' + TYPE[k].label + '</option>';
    }).join('');
  }

  function memberForm(m) {
    var isNew = !m;
    m = m || { id: '', name: '', role: '', dept: (visibleDepts()[0] || {}).id, type: 'persona', resp: [], color: '#7c5cff' };
    openModal('<h3>' + (isNew ? 'عضو جديد' : 'تعديل ' + esc(m.name)) + '</h3>' +
      '<div class="field"><label for="f-name">الاسم</label><input id="f-name" value="' + esc(m.name) + '" placeholder="مثال: بيتو"></div>' +
      '<div class="field"><label for="f-role">المسمى / بيعمل إيه</label><input id="f-role" value="' + esc(m.role) + '" placeholder="مثال: تنسيق القناة"></div>' +
      '<div class="grid2">' +
        '<div class="field"><label for="f-dept">القسم</label><select id="f-dept">' + deptOptions(m.dept, true) + '</select></div>' +
        '<div class="field"><label for="f-type">النوع</label><select id="f-type">' + typeOptions(m.type) + '</select></div>' +
      '</div>' +
      '<div class="field"><label for="f-resp">المسؤوليات (كل واحدة في سطر)</label><textarea id="f-resp">' + esc((m.resp || []).join('\n')) + '</textarea></div>' +
      '<div class="field"><label for="f-color">اللون</label><input id="f-color" type="color" value="' + esc(m.color || '#7c5cff') + '" style="min-height:44px;padding:4px"></div>' +
      '<div class="btnrow"><button class="btn neon" type="button" data-act="save-member" data-id="' + esc(m.id) + '">حفظ</button>' +
      '<button class="btn" type="button" data-act="close-modal">إلغاء</button></div>');
  }

  function deptForm(d) {
    var isNew = !d;
    d = d || { id: '', name: '', desc: '', leadId: (state.members[0] || {}).id, color: '#7c5cff', hidden: false };
    openModal('<h3>' + (isNew ? 'قسم جديد' : 'تعديل ' + esc(d.name)) + '</h3>' +
      '<div class="field"><label for="d-name">اسم القسم</label><input id="d-name" value="' + esc(d.name) + '"></div>' +
      '<div class="field"><label for="d-desc">بيعمل إيه</label><input id="d-desc" value="' + esc(d.desc || '') + '"></div>' +
      '<div class="grid2">' +
        '<div class="field"><label for="d-lead">مسؤول القسم</label><select id="d-lead">' + memberOptions(d.leadId) + '</select></div>' +
        '<div class="field"><label for="d-color">اللون</label><input id="d-color" type="color" value="' + esc(d.color || '#7c5cff') + '" style="min-height:44px;padding:4px"></div>' +
      '</div>' +
      '<div class="btnrow"><button class="btn neon" type="button" data-act="save-dept" data-id="' + esc(d.id) + '">حفظ</button>' +
      '<button class="btn" type="button" data-act="close-modal">إلغاء</button></div>');
  }

  function taskForm(t, defaults) {
    var isNew = !t;
    defaults = defaults || {};
    var d = new Date(Date.now() + 3600000);
    t = t || {
      id: '', title: '', project: state.settings.project, dept: defaults.dept || (visibleDepts()[0] || {}).id,
      ownerId: defaults.member || (state.members[0] || {}).id, due: isoLocal(d), status: defaults.status || 'new', output: ''
    };
    openModal('<h3>' + (isNew ? 'مهمة جديدة' : 'تعديل المهمة') + '</h3>' +
      '<div class="field"><label for="t-title">عنوان المهمة</label><input id="t-title" value="' + esc(t.title) + '" placeholder="مثال: مونتاج شورت ١٤:٠٠"></div>' +
      '<div class="field"><label for="t-project">المشروع</label><input id="t-project" value="' + esc(t.project || '') + '"></div>' +
      '<div class="grid2">' +
        '<div class="field"><label for="t-dept">القسم</label><select id="t-dept">' + deptOptions(t.dept, true) + '</select></div>' +
        '<div class="field"><label for="t-owner">المسؤول عن التسليم</label><select id="t-owner">' + memberOptions(t.ownerId) + '</select></div>' +
      '</div>' +
      '<div class="grid2">' +
        '<div class="field"><label for="t-due">الموعد</label><input id="t-due" type="datetime-local" value="' + esc(t.due) + '"></div>' +
        '<div class="field"><label for="t-status">الحالة</label><select id="t-status">' +
          STATUS.map(function (s) { return '<option value="' + s.id + '"' + (s.id === t.status ? ' selected' : '') + '>' + s.label + '</option>'; }).join('') +
        '</select></div>' +
      '</div>' +
      '<div class="field"><label for="t-output">المخرج المطلوب</label><input id="t-output" value="' + esc(t.output || '') + '" placeholder="مثال: فيديو ٩٠ ثانية عمودي"></div>' +
      '<div class="btnrow"><button class="btn neon" type="button" data-act="save-task" data-id="' + esc(t.id) + '">حفظ</button>' +
      '<button class="btn" type="button" data-act="close-modal">إلغاء</button></div>');
  }

  function handoffForm(t) {
    var others = state.depts.filter(function (d) { return d.id !== t.dept; });
    openModal('<h3>نقل «' + esc(t.title) + '» لقسم تاني</h3>' +
      '<div class="field"><label for="h-dept">القسم الجديد</label><select id="h-dept">' +
        others.map(function (d) { return '<option value="' + esc(d.id) + '">' + esc(d.name) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label for="h-delivered">اتسلّم إيه</label><input id="h-delivered" placeholder="مثال: سكربت وصوت جاهزين"></div>' +
      '<div class="field"><label for="h-next">مين عليه الخطوة الجاية</label><select id="h-next">' + memberOptions(t.ownerId) + '</select></div>' +
      '<div class="btnrow"><button class="btn neon" type="button" data-act="save-handoff" data-id="' + esc(t.id) + '">انقل</button>' +
      '<button class="btn" type="button" data-act="close-modal">إلغاء</button></div>');
  }

  /* ---------- actions ---------- */
  function val(id) { var el = $(id); return el ? el.value : ''; }

  var actions = {
    'open-room': function () { openRoom(); },
    'end-meeting': function () { endMeeting(); roomStop(); closeSheet(); toast('الاجتماع خلص، الكل رجع مكانه'); },
    'room-me': function (el) {
      try { localStorage.setItem(ROOM.ME, JSON.stringify({ id: el.getAttribute('data-id'), name: el.getAttribute('data-name') })); } catch (e) {}
      openRoom();
    },
    'room-me-guest': function () {
      var n = val('room-guest').trim();
      if (!n) { toast('اكتب اسمك'); return; }
      var id = 'guest-' + n.replace(/\s+/g, '_').slice(0, 24);
      try { localStorage.setItem(ROOM.ME, JSON.stringify({ id: id, name: n.slice(0, 24) })); } catch (e) {}
      openRoom();
    },
    'room-switch': function () { try { localStorage.removeItem(ROOM.ME); } catch (e) {} openRoom(); },
    'room-send': function () {
      if (ROOM.sending) return;
      var inp = $('room-input'); var text = inp ? inp.value.trim() : '';
      if (!text) return;
      ROOM.sending = true;
      var btn = $('room-sendbtn'); if (btn) { btn.disabled = true; btn.textContent = 'بيتبعت…'; }
      roomSend(text).then(function (sent) {
        var ok = !!sent;
        ROOM.sending = false;
        if (btn) { btn.disabled = false; btn.textContent = 'ابعت'; }
        if (ok) { roomAskAi(sent); var i2 = $('room-input'); if (i2) i2.value = ''; roomPaint(true); var l = $('room-list'); if (l) l.scrollTop = l.scrollHeight; }
        else { toast('الرسالة ماوصلتش للغرفة. نصّك لسه مكتوب، جرّب تاني'); roomPaint(false); }
      });
    },
    'close-sheet': function () { roomStop(); closeSheet(); },
    'close-modal': function () { closeModal(); },
    'open-member': function (el) { openMember(el.getAttribute('data-id')); },
    'open-dept': function (el) { openDept(el.getAttribute('data-id')); },
    'open-task': function (el) { openTask(el.getAttribute('data-id')); },
    'fly-dept': function (el) {
      var id = el.getAttribute('data-id');
      if (window.Office3D) window.Office3D.focusDept(id);
      openDept(id);
    },
    'fly-overview': function () { if (window.Office3D) window.Office3D.overview(); },
    'toggle2d': function () {
      twoD = !twoD;
      $('stage').classList.toggle('hide', twoD);
      $('plan').classList.toggle('hide', !twoD);
      $('toggle2d').textContent = twoD ? 'عرض 3D' : 'عرض 2D';
      if (window.Office3D) window.Office3D.setActive(!twoD);
      if (twoD) renderPlan();
    },
    'sort-due': function () {
      state.tasks.sort(function (a, b) { return (a.due || '').localeCompare(b.due || ''); });
      save(); render(); toast('اترتبوا حسب الموعد');
    },
    'add-task': function (el) {
      taskForm(null, { dept: el.getAttribute('data-dept'), member: el.getAttribute('data-member') });
    },
    'edit-task': function (el) { taskForm(taskById(el.getAttribute('data-id'))); },
    'save-task': function (el) {
      var id = el.getAttribute('data-id');
      var t = id ? taskById(id) : null;
      var title = val('t-title').trim();
      if (!title) { toast('اكتب عنوان للمهمة'); return; }
      var payload = {
        title: title,
        project: val('t-project').trim(),
        dept: val('t-dept'),
        ownerId: val('t-owner'),
        due: val('t-due'),
        status: val('t-status'),
        output: val('t-output').trim(),
        updatedAt: nowISO()
      };
      if (t && t.sourceId) {
        var fields = {
          title: payload.title, note: payload.output || t.note || '', col: payload.status,
          who: whoLabelFor(payload.ownerId, payload.dept), tag: deptName(payload.dept), due: payload.due || ''
        };
        closeModal();
        toast('بيتحفظ على لوحة المكتب…');
        boardUpdateCard(t.sourceId, fields).then(function (ok) {
          toast(ok ? 'اتحفظ على لوحة المكتب' : 'ماتحفظش، المكتب مش متاح دلوقتي');
          if (taskById(t.id)) openTask(t.id);
        });
        return;
      }
      if (t) {
        Object.keys(payload).forEach(function (k) { t[k] = payload[k]; });
      } else if (!id) {
        closeModal();
        toast('بيتضاف على لوحة المكتب…');
        boardAddCard({
          title: payload.title, tag: deptName(payload.dept), who: whoLabelFor(payload.ownerId, payload.dept),
          note: payload.output || '', due: payload.due || '', col: payload.status || 'new'
        }).then(function (ok) {
          toast(ok ? 'اتضافت على لوحة المكتب' : 'ماتضافتش، المكتب مش متاح دلوقتي. جرب تاني');
        });
        return;
      } else {
        payload.id = uid('task');
        payload.demo = false;
        payload.history = [];
        payload.createdAt = nowISO();
        state.tasks.push(payload);
        t = payload;
      }
      var owner = memberById(t.ownerId);
      if (owner) owner.lastUpdate = nowISO();
      closeModal();
      save();
      render();
      openTask(t.id);
    },
    'del-task': function (el) {
      var id = el.getAttribute('data-id');
      if (!window.confirm('نمسح المهمة دي؟')) return;
      var dt = taskById(id);
      closeSheet();
      if (dt && dt.sourceId) {
        boardDeleteCard(dt.sourceId).then(function (ok) {
          toast(ok ? 'اتمسحت من لوحة المكتب' : 'ماتمسحتش، المكتب مش متاح دلوقتي');
        });
        return;
      }
      state.tasks = state.tasks.filter(function (t) { return t.id !== id; });
      save(); render();
      toast('اتمسحت');
    },
    'set-status': function (el) {
      var t = taskById(el.getAttribute('data-id'));
      if (!t) return;
      var next = el.getAttribute('data-status');
      var was = t.status;
      t.status = next;
      t.updatedAt = nowISO();
      var m = memberById(t.ownerId);
      if (m) m.lastUpdate = nowISO();
      save(); render(); openTask(t.id);
      toast('بقت ' + statusLabel(t.status));
      var doneNow = (next === 'done' && was !== 'done');
      var after = function () { if (doneNow) chainFire(t); };
      if (t.sourceId) {
        boardMove(t.sourceId, next).then(function (ok) {
          toast(ok ? 'اتنقلت على لوحة المكتب كمان' : 'اتحفظت هنا بس، المكتب مش متاح دلوقتي');
          after();
        });
      } else after();
    },
    'set-chain-owner': function (el) {
      var t = taskById(el.getAttribute('data-id'));
      if (!t) return;
      state.chainOverrides = state.chainOverrides || {};
      state.chainOverrides[t.id] = val('chain-owner');
      save(); openTask(t.id);
      toast('تمام، الخطوة الجاية اتحفظت');
    },
    'handoff': function (el) { handoffForm(taskById(el.getAttribute('data-id'))); },
    'save-handoff': function (el) {
      var t = taskById(el.getAttribute('data-id'));
      if (!t) return;
      var to = val('h-dept');
      var nextId = val('h-next');
      t.history = t.history || [];
      t.history.push({
        at: nowISO(),
        fromDept: t.dept,
        toDept: to,
        by: memberName(t.ownerId),
        delivered: val('h-delivered').trim(),
        next: memberName(nextId)
      });
      t.dept = to;
      t.ownerId = nextId;
      t.updatedAt = nowISO();
      var m = memberById(nextId);
      if (m) m.lastUpdate = nowISO();
      closeModal();
      save(); render(); openTask(t.id);
      toast('اتنقلت لـ ' + deptName(to));
    },
    'add-member': function () { memberForm(null); },
    'edit-member': function (el) { memberForm(memberById(el.getAttribute('data-id'))); },
    'save-member': function (el) {
      var id = el.getAttribute('data-id');
      var name = val('f-name').trim();
      if (!name) { toast('اكتب الاسم'); return; }
      var resp = val('f-resp').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
      if (id) {
        var m = memberById(id);
        m.name = name; m.role = val('f-role').trim(); m.dept = val('f-dept');
        m.type = val('f-type'); m.resp = resp; m.color = val('f-color'); m.lastUpdate = nowISO();
      } else {
        state.members.push({
          id: uid('member'), name: name, role: val('f-role').trim(), dept: val('f-dept'),
          type: val('f-type'), resp: resp, color: val('f-color'), lastUpdate: nowISO(), demo: false
        });
      }
      closeModal();
      save(); render();
      toast('اتحفظ');
    },
    'del-member': function (el) {
      var id = el.getAttribute('data-id');
      var m = memberById(id);
      if (!window.confirm('نمسح ' + (m ? m.name : 'العضو') + '؟ مهامه هتفضل من غير مسؤول.')) return;
      state.members = state.members.filter(function (x) { return x.id !== id; });
      state.tasks.forEach(function (t) { if (t.ownerId === id) t.ownerId = ''; });
      closeSheet();
      save(); render();
      toast('اتمسح');
    },
    'add-dept': function () { deptForm(null); },
    'edit-dept': function (el) { deptForm(deptById(el.getAttribute('data-id'))); },
    'save-dept': function (el) {
      var id = el.getAttribute('data-id');
      var name = val('d-name').trim();
      if (!name) { toast('اكتب اسم القسم'); return; }
      if (id) {
        var d = deptById(id);
        d.name = name; d.desc = val('d-desc').trim(); d.leadId = val('d-lead'); d.color = val('d-color');
      } else {
        state.depts.push({
          id: uid('dept'), name: name, desc: val('d-desc').trim(), leadId: val('d-lead'),
          color: val('d-color'), hidden: false, demo: false
        });
      }
      closeModal();
      save(); render();
      toast('اتحفظ');
    },
    'del-dept': function (el) {
      var id = el.getAttribute('data-id');
      if (!window.confirm('نمسح القسم ده؟ مهامه هتنقل لأول قسم تاني.')) return;
      state.depts = state.depts.filter(function (d) { return d.id !== id; });
      var fallback = state.depts[0] ? state.depts[0].id : '';
      state.tasks.forEach(function (t) { if (t.dept === id) t.dept = fallback; });
      state.members.forEach(function (m) { if (m.dept === id) m.dept = fallback; });
      save(); render();
      toast('اتمسح');
    },
    'save-settings': function () {
      state.settings.project = val('set-project').trim() || state.settings.project;
      state.settings.field = val('set-field').trim();
      save(); render();
      toast('اتحفظ');
    },
    'toggle-sales': function () {
      state.settings.showSales = !state.settings.showSales;
      var mk = deptById('marketing');
      if (mk) mk.hidden = !state.settings.showSales;
      save(); render();
    },
    'clear-demo': function () {
      if (!window.confirm('هيمسح الكروت والأعضاء والأقسام التجريبية ويسيب اللي انت ضفته. تمام؟')) return;
      state.tasks = state.tasks.filter(function (t) { return !t.demo; });
      state.members = state.members.filter(function (m) { return !m.demo; });
      state.depts = state.depts.filter(function (d) { return !d.demo; });
      if (!state.depts.length) {
        state.depts.push({ id: 'office', name: 'المكتب', desc: 'اللوحة والقرارات', leadId: (state.members[0] || {}).id || '', color: '#a855f7', hidden: false, demo: false });
      }
      if (!state.members.length) {
        state.members.push({ id: 'hesham', name: 'هشام', role: 'المالك', dept: state.depts[0].id, type: 'owner', color: '#e6ff00', resp: [], lastUpdate: nowISO(), demo: false });
      }
      save(); render();
      toast('اتمسحت البيانات التجريبية');
    },
    'export': function () {
      try {
        var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'brmagawy-office-' + todayKey() + '.json';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        toast('نزلت النسخة');
      } catch (e) { toast('المتصفح منع التنزيل'); }
    },
    'import': function () {
      var input = document.createElement('input');
      input.type = 'file';
      input.accept = 'application/json';
      input.onchange = function () {
        var f = input.files && input.files[0];
        if (!f) return;
        var r = new FileReader();
        r.onload = function () {
          try {
            var s = JSON.parse(String(r.result));
            if (!s.members || !s.depts || !s.tasks) throw new Error('bad');
            state = s;
            save(); render();
            toast('اترفعت');
          } catch (e) { toast('الملف مش مفهوم'); }
        };
        r.readAsText(f);
      };
      input.click();
    },
    'reset': function () {
      if (!window.confirm('هيرجع المهام الحقيقية من الأول ويمسح أي حاجة انت ضفتها. تمام؟')) return;
      state = seed();
      save(); render();
      toast('رجعنا من الأول');
    }
  };

  function bind() {
    document.addEventListener('click', function (e) {
      var el = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!el) return;
      var act = el.getAttribute('data-act');
      if (!actions[act]) return;
      e.preventDefault();
      e.stopPropagation();
      actions[act](el, e);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { closeModal(); closeSheet(); }
    });
    var tabs = document.querySelectorAll('#tabs button');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener('click', function () { setView(this.getAttribute('data-view')); });
    }
  }

  function init() {
    state = load();
    if (state) {
      var before = state.v || 1;
      state = migrate(state);
      if ((state.v || 1) !== before) save(true);
    } else { state = seed(); save(true); }
    bind();
    window.OfficeData = function () {
      return { members: state.members, depts: visibleDepts(), tasks: state.tasks, counts: counts(), meeting: !!ROOM.meeting };
    };
    window.OfficeUI = { openMember: openMember, openDept: openDept, openTask: openTask, openBoard: function () { setView('board'); }, openRoom: openRoom };
    if (window.Office3D) window.Office3D.init();
    if (window.Office3D && window.Office3D.available === false) {
      twoD = true;
      $('stage').classList.add('hide');
      $('plan').classList.remove('hide');
      $('toggle2d').textContent = 'عرض 3D';
    }
    render();
    setView('office');
    boardStart();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
