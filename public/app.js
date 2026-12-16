'use strict';

const $ = sel => document.querySelector(sel);
const $$ = sel => [...document.querySelectorAll(sel)];

const deviceId = (function () {
  try {
    let d = localStorage.getItem('rc_device');
    if (!d || !/^[a-f0-9]{16,64}$/i.test(d)) {
      d = Array.from(crypto.getRandomValues(new Uint8Array(16))).map(b => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem('rc_device', d);
    }
    return d;
  } catch (_) { return null; }
})();

let token = (function () {
  try {
    const t = localStorage.getItem('rc_token');
    if (!t || t === 'undefined' || t === 'null' || !/^[a-f0-9]{16,64}$/i.test(t)) {
      if (t) localStorage.removeItem('rc_token');
      return null;
    }
    return t;
  } catch (_) { return null; }
})();
let csrf = localStorage.getItem('rc_csrf') || '';

/* كل طلبات الكتابة بتبعت توكن CSRF تلقائيًا */
(function () {
  const nativeFetch = window.fetch.bind(window);
  window.fetch = function (url, opts) {
    const o = Object.assign({}, opts || {});
    const method = String(o.method || 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD' && csrf) {
      o.headers = Object.assign({}, o.headers || {}, { 'x-ghareeb-csrf': csrf });
    }
    return nativeFetch(url, o);
  };
})();
let ws = null;
let state = null;
let mySid = null;   // معرّف جلستي على السيرفر
let roomId = null;
let pendingRoom = null;          // private room code from ?room=
let pinned = false;
let muted = localStorage.getItem('rc_muted') === '1';
let chosenFilter = localStorage.getItem('rc_filter') || 'any';
let typingTimer = null;
let typingActive = false;
let replaced = false;      // نفس الجلسة اتفتحت في مكان تاني
let requeueTimer = null;   // عدّاد الرجوع للطابور بعد ما الشات يقفل
let privateWait = false;   // مستنيين حد يدخل غرفة خاصة بلينك

/* ------------------------------------------------------------- helpers */
function toast(text, ms = 2600) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.add('on');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('on'), ms);
}

/* ---------------- سهم الرجوع + زرار رجوع الموبايل ---------------- */
let navQuiet = false;
let homeScroll = 0;

/* الصفحة بتتسكرول على body مش على window في المتصفحات الموبايل — فبنقرا ونكتب في الاتنين */
function pageScrollY() {
  return Math.round(window.scrollY || document.body.scrollTop || document.documentElement.scrollTop || 0);
}
function pageScrollTo(y) {
  const v = Math.max(0, Math.round(y || 0));
  try { window.scrollTo(0, v); } catch (_) {}
  try { document.body.scrollTop = v; } catch (_) {}
  try { document.documentElement.scrollTop = v; } catch (_) {}
}

function navSnapshot() {
  const sc = $$('.screen.active')[0];
  const m = $$('.modal.on')[0];
  return { v: sc ? sc.id.replace('screen-', '') : 'home', m: m ? m.id : null };
}

function applyNav(st) {
  navQuiet = true;
  const view = (st && st.v) || 'home';
  const prev = (($$('.screen.active')[0] || {}).id || '');
  if (prev === 'screen-chat' && view !== 'chat' && roomId) {
    try { wsSend({ type: 'skip' }); } catch (e) {}
  }
  if (prev === 'screen-community' && view !== 'community' && voice.active) stopVoice(true);
  if (prev === 'screen-community' && view !== 'community' && currentCommunity) {
    try { wsSend({ type: 'leaveCommunity', id: currentCommunity }); } catch (e) {}
    currentCommunity = null;
  }
  if (prev === 'screen-queue' && view !== 'queue') {
    clearInterval(requeueTimer); requeueTimer = null;
    try { wsSend({ type: 'cancel' }); } catch (e) {}
  }
  $$('.screen').forEach(x => x.classList.toggle('active', x.id === 'screen-' + view));
  if (view === 'home') {
    try { loadChats(); } catch (_) {}
    // رجوع لقايمة الغرف/الرئيسية بنفس موضع الاسكرول اللي كان فيه
    let y = 0;
    try { y = Number(sessionStorage.getItem('rc_homeScroll') || 0) || 0; } catch (_) {}
    if (!y && typeof homeScroll === 'number') y = homeScroll;
    if (y > 0) {
      const restore = () => pageScrollTo(y);
      requestAnimationFrame(restore);
      setTimeout(restore, 120);
      setTimeout(restore, 400);
    }
  }
  $$('.modal').forEach(m => m.classList.remove('on'));
  if (st && st.m) { const el = $(st.m); if (el) el.classList.add('on'); }
  navQuiet = false;
}

function show(name) {
  if (lastScreen && lastScreen !== name) screenScroll[lastScreen] = pageScrollY();
  $$('.screen').forEach(s => s.classList.toggle('active', s.id === 'screen-' + name));
  const restored = screenScroll[name];
  lastScreen = name;
  if (name !== 'home') pageScrollTo(typeof restored === 'number' ? restored : 0);
  if (name === 'home') {
    try { loadChats(); } catch (_) {}
    if (homeScroll) { const y = homeScroll; homeScroll = 0; setTimeout(() => pageScrollTo(y), 60); }
  }
  if (navQuiet) return;
  if (name === 'queue') { history.replaceState({ v: 'queue', m: null }, ''); return; }
  if (!history.state || history.state.v !== name || history.state.m) {
    history.pushState(navSnapshot(), '');
  }
}

function openModal(id) {
  $(id).classList.add('on');
  if (!navQuiet && (!history.state || history.state.m !== id)) history.pushState(navSnapshot(), '');
}

function closeModals() {
  $$('.modal').forEach(m => m.classList.remove('on'));
  if (!navQuiet && history.state && history.state.m) history.back();
}

function goBack() {
  const st = navSnapshot();
  if (st.v === 'home' && !st.m) return;   // احنا في أول صفحة
  history.back();
}

function makeBackBtn(extra) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'back-arrow' + (extra ? ' ' + extra : '');
  b.setAttribute('aria-label', 'رجوع');
  b.title = 'رجوع';
  b.textContent = '\u2190';
  b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); goBack(); };
  return b;
}


/* ---------------- وضع ليلي / نهاري ---------------- */
function applyTheme(mode) {
  const light = mode === 'light';
  document.documentElement.classList.toggle('light', light);
  document.body.classList.toggle('light', light);
  const b = document.getElementById('btnTheme');
  if (b) b.textContent = light ? '🌙 ليلي' : '☀️ نهاري';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', light ? '#F4F4F5' : '#B8323C');
}

function initTheme() {
  const saved = localStorage.getItem('rc_theme') || 'dark';
  applyTheme(saved);
  const b = document.getElementById('btnTheme');
  if (b) b.onclick = () => {
    const next = (localStorage.getItem('rc_theme') || 'dark') === 'dark' ? 'light' : 'dark';
    localStorage.setItem('rc_theme', next);
    applyTheme(next);
  };
}

function initBackUI() {
  // ارتفاع الهيدر الفعلي عشان شاشة الغرفة تاخد باقي الشاشة بالظبط
  const hdr = document.querySelector('.topbar') || document.querySelector('header');
  const setHdr = () => {
    const h = hdr ? hdr.getBoundingClientRect().height : 64;
    document.documentElement.style.setProperty('--hdr', Math.round(h) + 'px');
  };
  setHdr();
  window.addEventListener('resize', setHdr);
  window.addEventListener('orientationchange', () => setTimeout(setHdr, 300));
  // الهيدر بيغيّر ارتفاعه (لف سطر، خطوط، شارة إشعارات) — نتابعه مش نقيسه مرة واحدة
  if (window.ResizeObserver && hdr) {
    try { new ResizeObserver(setHdr).observe(hdr); } catch (_) {}
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(setHdr).catch(() => {});
  setTimeout(setHdr, 600);
  setTimeout(setHdr, 1800);
  history.replaceState(history.state || { v: 'home', m: null }, '');
  window.addEventListener('popstate', (e) => applyNav(e.state));
  $$('.screen').forEach(sec => {
    if (sec.id === 'screen-home') return;
    if (sec.querySelector('.back-arrow')) return;      // عنده سهم رجوع أصلاً
    if (sec.querySelector('#btnCommBack')) return;     // شريط المجتمع عنده سهمه
    const bar = sec.querySelector('.chatbar');
    const b = makeBackBtn(bar ? 'in-bar' : 'top');
    if (bar) bar.prepend(b); else sec.prepend(b);
  });
  $$('.modal .sheet').forEach(sh => {
    if (sh.querySelector('.sheet-back')) return;
    sh.prepend(makeBackBtn('sheet-back'));
  });
  const cb = $('#btnCommBack');
  if (cb) {
    cb.textContent = '\u2190';
    cb.classList.add('back-arrow', 'in-bar');
    cb.style.padding = '';
    cb.onclick = (e) => { e.preventDefault(); goBack(); };
  }
}

function canAutoJoin() {
  if (replaced || privateWait || roomId) return false;
  if (!state) return false;
  if (state.banned) return false;
  return true;   // المطابقة مجانية للجميع
}

function startRequeue(sec) {
  clearInterval(requeueTimer);
  let n = sec;
  const tick = () => {
    if (n <= 0) { clearInterval(requeueTimer); requeueTimer = null; show('home'); return; }
    toast(`هنوصلك بحد تاني خلال ${n}…`, 1100);
    n -= 1;
  };
  tick();
  requeueTimer = setInterval(tick, 1000);
}

function autoJoin() {
  if (!canAutoJoin()) return;
  show('queue');
  wsSend({ type: 'join', filter: chosenFilter });
}

function wsSend(obj) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
}

/* --------------------------------------------------------------- sounds */
const sfx = {
  ctx: null,
  boot() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { this.ctx = new AC(); } catch (_) { return null; }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  },
  blip(freq, at, dur, vol) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t0 = ctx.currentTime + at;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t0); o.stop(t0 + dur + 0.03);
  },
  play(kind) {
    if (muted) return;
    const ctx = this.boot();
    if (!ctx || ctx.state !== 'running') return;
    if (kind === 'sent') {
      this.blip(760, 0, 0.07, 0.03);                                  // نقرة خفيفة عند الإرسال
    } else {
      this.blip(560, 0, 0.09, 0.05);                                  // نغمتين هاديتين لما توصلك رسالة
      this.blip(840, 0.08, 0.13, 0.045);
    }
  }
};

/* المتصفح بيمنع الصوت قبل أول لمسة — بنفتح الصوت أول تفاعل من المستخدم */
window.__sfx = sfx;   /* للتشخيص فقط */
function unlockSfx() { sfx.boot(); }
['pointerdown', 'touchstart', 'keydown'].forEach(ev =>
  window.addEventListener(ev, unlockSfx, { passive: true }));

let partnerLabel = 'غريب';

function clockOf(ts) {
  const d = ts ? new Date(ts) : new Date();
  return d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
}

function addMsg(text, cls, id, ts, name) {
  const el = document.createElement('div');
  el.className = 'msg ' + cls;
  if (id) el.dataset.id = id;
  if (cls === 'me' || cls === 'them') {
    const meta = document.createElement('div');
    meta.className = 'msg-meta';
    meta.textContent = `${name || (cls === 'me' ? 'أنا' : partnerLabel)} · ${clockOf(ts)}`;
    el.appendChild(meta);
    const body = document.createElement('div');
    body.className = 'msg-body';
    body.textContent = text;
    el.appendChild(body);
  } else {
    el.textContent = text;
  }
  const box = $('#messages');
  const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  box.appendChild(el);
  if (atBottom || cls === 'me') {
    box.scrollTop = box.scrollHeight;
    $('#newMsgBadge').classList.remove('on');
  } else {
    $('#newMsgBadge').classList.add('on');
  }
  return el;
}

function renderState() {
  if (!state) return;
  $('#credits').textContent = state.credits;
  $('#ppCount').textContent = state.passport.length;
  $('#filterHint').textContent = 'المطابقة مجانية وغير محدودة — الكردت بس لزيادة المميزات';
}

/* --------------------------------------------------------- boot + socket */
async function boot() {
  const params = new URLSearchParams(location.search);
  pendingRoom = params.get('room');
  const invite = params.get('invite');

  const res = await fetch('/api/session', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token, invite, page: true, device: deviceId })
  });
  const data = await res.json().catch(() => ({}));
  if (!data || !data.token) {
    // ممنوع نخزّن توكن فاضي — كان بيخلي الاسم والصور تضيع بعد أي تحديث
    try { localStorage.removeItem('rc_token'); } catch (_) {}
    toast('مش قادر أبدأ جلسة — اعمل تحديث للصفحة');
    return;
  }
  token = String(data.token);
  localStorage.setItem('rc_token', token);
  if (data.csrf) { csrf = data.csrf; localStorage.setItem('rc_csrf', csrf); }
  state = data.state;
  setTimeout(() => { try { loadChats(); } catch (_) {} }, 300);
  if (state.gender) localStorage.setItem('rc_gender', state.gender);
  paintChips();
  renderState();
  connect();

  if (invite) {
    toast('أهلاً! خدت +1 كردت من الدعوة', 3200);
    history.replaceState({}, '', '/');
  }
}

function connect() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  ws = new WebSocket(`${proto}//${location.host}/ws?token=${encodeURIComponent(token)}`);

  ws.onmessage = ev => {
    let m;
    try { m = JSON.parse(ev.data); } catch (_) { return; }
    onEvent(m);
  };

  ws.onopen = () => {
    const el = $('#connState');
    if (el) { el.textContent = 'متصل'; el.classList.remove('off'); }
  };
  ws.onclose = () => {
    const el = $('#connState');
    if (el) { el.textContent = 'الاتصال اتقطع — بنحاول نرجع…'; el.classList.add('off'); }
    if (replaced) return;                       // مكان تاني فتح الجلسة: منعملش reconnect
    setTimeout(() => { if (token) connect(); }, 1500);
  };
}

function onEvent(m) {
  switch (m.type) {
    case 'ready':
      if (m.sessionId) mySid = m.sessionId;
      if (m.state && m.state.displayName) window.__displayName = m.state.displayName;
      if (typeof m.online === 'number') { $('#onlineCount').textContent = m.online; $('#queueOnline').textContent = m.online; }
      state = m.state;
      renderState();
      if (typeof m.online === 'number') $('#onlineCount').textContent = m.online;
      // البحث بيبدأ بس لما المستخدم يدوس "ابدأ الدردشة" — مفيش دخول تلقائي
      if (pendingRoom) {
        wsSend({ type: 'joinPrivate', code: pendingRoom });
        pendingRoom = null;
        history.replaceState({}, '', '/');
      }
      break;

    case 'online':
      $('#onlineCount').textContent = m.count;
      $('#queueOnline').textContent = m.count;
      break;

    case 'state':
      state = m.state;
      renderState();
      break;

    case 'queued':
      show('queue');
      if (typeof m.online === 'number') $('#queueOnline').textContent = m.online;
      if (typeof m.waiting === 'number') $('#queueWaiting').textContent = m.waiting;
      else if (typeof m.position === 'number') $('#queueWaiting').textContent = m.position;
      break;

    case 'voicePeers': {
      voice.host = m.host || null;
      (m.peers || []).forEach(p => { voice.names[p.sid] = p.name; offerTo(p.sid); });
      if (m.muted) setMuted(true);
      break;
    }

    case 'voiceApproved': {
      setMuted(false);
      toast('اتقبلت — مايكك شغال دلوقتي');
      voiceUi();
      break;
    }

    case 'voiceDenied': {
      toast('طلبك اترفض');
      break;
    }

    case 'voiceMutedByHost': {
      setMuted(Boolean(m.muted), true);
      toast(m.muted ? 'صاحب الغرفة سكّتك' : 'صاحب الغرفة فتح مايكك');
      break;
    }

    case 'voiceKicked': {
      stopVoice(false);
      toast('صاحب الغرفة نزّلك من المسرح');
      break;
    }

    case 'voiceClosed': {
      stopVoice(false);
      toast('صاحب الغرفة قفل المكالمة');
      break;
    }

    case 'voiceSignal': {
      handleVoiceSignal(m.from, m.data || {});
      break;
    }

    case 'voiceState': {
      voice.members = m.peers || [];
      voice.host = m.host || null;
      voice.requests = m.requests || [];
      voice.peerCount = voice.members.length;
      if (voice.active) {
        const me = voice.members.find(p => mySid && p.sid === mySid);
        if (me && typeof me.muted === 'boolean' && me.muted !== voice.muted) setMuted(me.muted, true);
        if (!voice.members.length) stopVoice(false);
      }
      voiceUi();
      break;
    }

    case 'dm': {
      if (threadPartner && m.from === threadPartner) addThreadMsg(m.text, 'them', m.at);
      loadChats();
      break;
    }

    case 'roomsOnline': {
      if (m.counts && commCacheAll && commCacheAll.length) {
        const updated = commCacheAll.map(c => ({ ...c, online: m.counts[c.id] || 0 }));
        commCacheAll = updated;
        renderRooms(updated);
      }
      break;
    }

    case 'queueCount':
      $('#queueWaiting').textContent = m.count;
      if (typeof m.online === 'number') $('#queueOnline').textContent = m.online;
      break;

    case 'cancelled':
      privateWait = false;
      show('home');
      break;

    case 'replaced':
      replaced = true;
      try { ws.close(); } catch (_) {}
      showInfo('الموقع مفتوح في مكان تاني',
        '<p>غريب مفتوح في تاب أو جهاز تاني بنفس المتصفح. سيب تاب واحد بس عشان المطابقة تشتغل.</p>' +
        '<p>لو عايز تكمل هنا، اضغط الزرار تحت.</p>',
        [{ label: 'كمّل هنا', cls: 'primary', fn: () => location.reload() }]);
      break;

    case 'matched': {
      roomId = m.roomId;
      privateWait = false;
      const city = m.partner.city ? `<span class="partner-city">${m.partner.city}</span>` : '';
      $('#partnerName').innerHTML = `${m.partner.name}${city}`;
      partnerLabel = m.partner.name || 'غريب';
      $('#onlineDot').classList.remove('off');
      $('#messages').innerHTML = '';
      $('#typing').classList.remove('on');
      addMsg('اتوصلتوا. قول أهلاً 👋', 'sys');
      (m.history || []).forEach(x => addMsg(x.text, x.from === m.selfId ? 'me' : 'them', x.id, x.ts));
      show('chat');
      $('#msgInput').focus();
      break;
    }

    case 'msg':
      $('#typing').classList.remove('on');
      addMsg(m.text, m.mine ? 'me' : 'them', m.id, m.ts);
      if (!m.mine) sfx.play('recv');
      break;

    case 'msgDeleted': {
      const el = document.querySelector(`#messages .msg[data-id="${m.id}"]`);
      if (el) el.remove();
      break;
    }

    case 'communityJoined': {
      $('#commMembers').textContent = m.members + ' عضو';
      const box = $('#commMessages');
      box.innerHTML = '';
      clearCommReply();
      (m.history || []).forEach(x => box.appendChild(commMsgEl(x, mySid && x.sid === mySid)));
      if (!(m.history || []).length) {
        const e = document.createElement('div');
        e.className = 'room-empty';
        e.textContent = 'مفيش رسايل في الغرفة لسه — اكتب أول رسالة تحت.';
        box.appendChild(e);
      }
      box.scrollTop = box.scrollHeight;
      break;
    }

    case 'communityMsgDeleted':
      commMsgDeleted(m);
      break;

    case 'communityMsg': {
      const box = $('#commMessages');
      const empty = box.querySelector('.room-empty');
      if (empty) empty.remove();
      box.appendChild(commMsgEl(m, m.mine));
      box.scrollTop = box.scrollHeight;
      if (m.mine) clearCommReply();
      break;
    }

    case 'typing':
      $('#typing').classList.toggle('on', Boolean(m.on));
      break;

    case 'partnerLeft': {
      const labels = {
        skipped: 'الطرف التاني مشي.',
        disconnected: 'الطرف التاني مشي.',
        blocked: 'الطرف التاني حظرك',
        reported: 'الشات اتقفل بعد البلاغ',
        left: 'الشات اتقفل'
      };
      roomId = null;
      $('#onlineDot').classList.add('off');
      addMsg(labels[m.reason] || 'الشات اتقفل', 'sys');
      setTimeout(() => { show('home'); startRequeue(3); }, 1200);
      break;
    }

    case 'left':
      roomId = null;
      privateWait = false;
      show('home');
      if (m.reason === 'skipped') startRequeue(3);
      break;

    case 'error':
      toast(m.text || 'حصل خطأ');
      if (m.code === 'no_credits' || m.code === 'need_gender') show('home');
      if (m.code === 'room_full' || m.code === 'room_not_found') show('home');
      break;

    case 'privateLink': {
      const url = location.origin + m.path;
      showInfo('غرفة خاصة بلينك', `
        <p>اعمل غرفة وابعت اللينك لشخص واحد بس. أول واحد يفتح اللينك هيلاقيك مستنيه، والباقي هيلاقي الغرفة مقفولة.</p>
        <div class="linkbox" id="privLink">${url}</div>
        <p style="margin-top:12px">الغرفة بتقفل لو حد خرج.</p>`,
        [{ label: 'انسخ الرابط', cls: 'primary', fn: () => copyText(url) }]);
      break;
    }

    case 'privateWaiting':
      privateWait = true;
      show('queue');
      $('#queueInfo').textContent = 'الغرفة جاهزة — مستنيين الشخص اللي معاه الرابط';
      break;

    case 'toast':
      toast(m.text);
      break;

    case 'fatal':
      replaced = true;
      toast(m.error === 'kicked' ? 'الجلسة اتقفلت من الإدارة' : 'الجلسة اتقفلت', 4000);
      setTimeout(() => { localStorage.removeItem('rc_token'); location.reload(); }, 1500);
      break;
  }
}

function copyText(text) {
  navigator.clipboard?.writeText(text).then(() => toast('اتنسخ')).catch(() => toast('انسخه بإيدك'));
}

/* ------------------------------------------------------------------ UI */
function paintChips() {
  const g = localStorage.getItem('rc_gender') || (state && state.gender) || null;
  $$('#genderChips button').forEach(b => b.classList.toggle('on', b.dataset.g === g));
  $$('#filterChips button').forEach(b => b.classList.toggle('on', b.dataset.f === chosenFilter));
}

function showInfo(title, html, actions) {
  $('#infoTitle').textContent = title;
  $('#infoBody').innerHTML = html;
  const box = $('#infoActions');
  box.innerHTML = '';
  (actions || []).forEach(a => {
    const b = document.createElement('button');
    b.className = 'btn ' + (a.cls || 'ghost');
    b.textContent = a.label;
    b.onclick = a.fn;
    box.appendChild(b);
  });
  openModal('#modal-info');
}

$('#genderChips').addEventListener('click', e => {
  const b = e.target.closest('button[data-g]');
  if (!b) return;
  localStorage.setItem('rc_gender', b.dataset.g);
  wsSend({ type: 'setGender', gender: b.dataset.g });
  paintChips();
});

$('#filterChips').addEventListener('click', e => {
  const b = e.target.closest('button[data-f]');
  if (!b) return;
  chosenFilter = b.dataset.f;
  localStorage.setItem('rc_filter', chosenFilter);
  paintChips();
});

$('#btnStart').onclick = () => {
  clearInterval(requeueTimer); requeueTimer = null;
  if (chosenFilter !== 'any' && !localStorage.getItem('rc_gender')) {
    toast('اختار "أنا" الأول عشان الفلتر يشتغل');
    return;
  }
  wsSend({ type: 'join', filter: chosenFilter });
  show('queue');
};

$('#btnCancel').onclick = () => {
  clearInterval(requeueTimer); requeueTimer = null;
  wsSend({ type: 'cancel' });
  show('home');
};

$('#btnSkip').onclick = () => {
  if (pinned && !confirm('الغرفة مثبتة. متأكد إنك عايز تخرج؟')) return;
  wsSend({ type: 'skip' });
  show('home');
};

$('#btnReport').onclick = () => openModal('#modal-report');

$('#reportReasons').addEventListener('click', e => {
  const b = e.target.closest('button[data-r]');
  if (!b) return;
  wsSend({ type: 'report', reason: b.dataset.r });
  closeModals();
  toast('تم البلاغ والحظر');
  roomId = null;
  show('home');
});

$('#btnPin').onclick = () => {
  pinned = !pinned;
  $('#btnPin').classList.toggle('on', pinned);
  toast(pinned ? 'الغرفة اتثبتت — مش هتخرج بالغلط' : 'الغرفة اتلغى تثبيتها');
};

$('#btnMute').onclick = () => {
  muted = !muted;
  localStorage.setItem('rc_muted', muted ? '1' : '0');
  $('#newMsgBadge').onclick = () => {
  const box = $('#messages');
  box.scrollTop = box.scrollHeight;
  $('#newMsgBadge').classList.remove('on');
};

$('#btnMute').classList.toggle('off', muted);
  $('#btnMute').classList.toggle('on', muted);
  toast(muted ? 'التنبيه اتكتم' : 'التنبيه رجع');
};

$('#btnFull').onclick = () => {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
  else document.exitFullscreen?.();
};

$('#msgForm').addEventListener('submit', e => {
  e.preventDefault();
  const input = $('#msgInput');
  const text = input.value.trim();
  if (!text) return;
  wsSend({ type: 'msg', text });
  sfx.play('sent');
  input.value = '';
  clearTimeout(typingTimer);
  typingActive = false;
  wsSend({ type: 'typing', on: false });
});

$('#msgInput').addEventListener('input', () => {
  if (!typingActive) {
    typingActive = true;
    wsSend({ type: 'typing', on: true });
  }
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => {
    typingActive = false;
    wsSend({ type: 'typing', on: false });
  }, 3000);
});

$('#btnCredits').onclick = () => {
  const link = location.origin + '/?invite=' + state.inviteCode;
  showInfo('الكردت', `
    <span class="big">${state.credits}</span>
    <p>المطابقة <b>مجانية وغير محدودة</b> — الكردت مش لازم عشان تبدأ، وهو لزيادة المميزات بس.</p>
    <p>لينك العزم: كل صاحب جديد يدخل من رابطك تاخد <b>10 كردت</b>.</p>
    <div class="linkbox">${link}</div>`,
    [{ label: 'انسخ رابط الدعوة', cls: 'primary', fn: () => copyText(link) }]);
};

$('#btnPassport').onclick = () => {
  const list = state.passport.length
    ? '<ul>' + state.passport.map(c => `<li>${c.name}</li>`).join('') + '</ul>'
    : '<p>لسه ما اتكلمتش مع حد.</p>';
  showInfo('جواز السفر', `<span class="big">${state.passport.length}</span>${list}
    <p>العدّ ده بيتحفظ على جهازك بس، وبيزيد لما تتوصل بحد من بلد جديد.</p>`);
};

let currentCommunity = null;


/* ---------------- غرف الدردشة العامة ---------------- */
let commCacheAll = [];

function roomLabel(n) {
  if (!n) return 'فاضية';
  if (n === 1) return 'فيه واحد بيكلم دلوقتي';
  if (n === 2) return 'فيهم اتنين بيكلموا دلوقتي';
  return 'فيهم ' + n + ' بيكلموا دلوقتي';
}

function renderRooms(list) {
  const box = $('#commList');
  const empty = $('#commEmpty');
  if (!box) return;
  const all = (list || commCacheAll || []).slice();
  // كل الغرف بتظهر دايمًا. اللي فيها ناس تطلع فوق بعددها، والفاضية تفضل ظاهرة تحتها بترتيب ثابت.
  const busy = all.filter(c => (c.online || 0) > 0).sort((a, b) => (b.online - a.online) || (b.members - a.members));
  const idle = all.filter(c => !((c.online || 0) > 0));
  const shown = busy.concat(idle);
  box.innerHTML = '';
  shown.forEach(c => {
    const card = document.createElement('div');
    card.className = 'comm-card';
    card.innerHTML = '<span class="comm-ico"></span><div class="comm-info"><b></b><p></p><div class="comm-meta"></div></div>';
    card.querySelector('.comm-ico').textContent = c.icon || '💬';
    card.querySelector('b').textContent = c.name;
    commCache[c.id] = c;
    card.querySelector('p').textContent = c.description || '';
    const who = (c.who || []).filter(Boolean);
    card.querySelector('.comm-meta').textContent = roomLabel(c.online || 0) + (who.length ? ' · ' + who.join('، ') : '');
    const btn = document.createElement('button');
    btn.className = 'btn ' + ((c.online || 0) > 0 ? 'primary' : 'ghost');
    btn.textContent = 'ادخل';
    btn.onclick = () => openCommunity(c.id, c.name);
    card.appendChild(btn);
    box.appendChild(card);
  });
  if (empty) empty.style.display = 'none';
}







/* ---------------- حظر وإبلاغ ---------------- */
async function blockPartner(partner) {
  if (!partner) return;
  await fetch('/api/block', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, target: partner }) });
  toast('اتحظر — مش هيظهرلك تاني');
  show('home');
}

async function reportPartner(partner, reason) {
  if (!partner) return;
  await fetch('/api/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, target: partner, reason }) });
  toast('البلاغ وصل للإدارة');
}

function threadActionsMenu(partner) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-actions';
  const r1 = document.createElement('button'); r1.className = 'btn ghost'; r1.textContent = 'بلّغ عنه';
  r1.onclick = () => { reportPartner(partner, 'بلاغ من المحادثة'); wrap.remove(); };
  const r2 = document.createElement('button'); r2.className = 'btn danger'; r2.textContent = 'احظره';
  r2.onclick = () => { blockPartner(partner); wrap.remove(); };
  const r3 = document.createElement('button'); r3.className = 'btn ghost'; r3.textContent = 'إلغاء';
  r3.onclick = () => wrap.remove();
  wrap.appendChild(r1); wrap.appendChild(r2); wrap.appendChild(r3);
  document.body.appendChild(wrap);
  setTimeout(() => wrap.remove(), 8000);
}

/* ---------------- رسايل صوتية ---------------- */
let recorder = null, recChunks = [], recStart = 0;

async function toggleRecord(onDone) {
  if (recorder && recorder.state === 'recording') { recorder.stop(); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    recorder = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '' });
    recChunks = [];
    recorder.ondataavailable = (e) => { if (e.data && e.data.size) recChunks.push(e.data); };
    recorder.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      const secs = Math.max(1, Math.round((Date.now() - recStart) / 1000));
      const blob = new Blob(recChunks, { type: 'audio/webm' });
      const reader = new FileReader();
      reader.onloadend = async () => {
        const up = await uploadWithRetry(reader.result);
        if (up.ok) onDone(up.id, secs);
        else toast(up.err === 'too_big' ? 'الرسالة الصوتية طويلة — سجّل مقطع أقصر' : (up.err === 'network' ? 'الشبكة ضعيفة — جرب تبعت الصوت تاني' : 'فشل رفع الرسالة الصوتية (' + up.err + ')'));
      };
      reader.readAsDataURL(blob);
      recorder = null;
      document.querySelectorAll('.recording').forEach(el => el.classList.remove('recording'));
    };
    recStart = Date.now();
    recorder.start();
    toast('بسجّل… دوس تاني عشان توقف');
  } catch (_) { toast('محتاج إذن المايك'); }
}

function audioEl(id) {
  const wrap = document.createElement('div');
  wrap.className = 'voice-note';
  const a = document.createElement('audio');
  a.controls = true;
  a.preload = 'metadata';
  a.src = '/media/' + id;
  wrap.appendChild(a);
  return wrap;
}

/* ---------------- صور في الشات والغرف ---------------- */
async function uploadWithRetry(dataUrl, tries = 2) {
  let lastErr = '';
  for (let t = 0; t < tries; t++) {
    try {
      const r = await fetch('/api/upload', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, dataUrl })
      });
      let d = null;
      try { d = await r.json(); } catch (_) {}
      if (r.ok && d && d.ok) return { ok: true, id: d.id };
      lastErr = (d && d.error) || String(r.status);
      if (d && d.error === 'too_big') return { ok: false, err: 'too_big' };   // مش هينفع نعيد نفس الحجم
      if (r.status === 401) return { ok: false, err: 'no_session' };
    } catch (_) { lastErr = 'network'; }
    if (t < tries - 1) await new Promise(r => setTimeout(r, 900));
  }
  return { ok: false, err: lastErr || 'network' };
}

/* بيرفع الصورة، ولو كبيرة بيصغّرها تلقائيًا لحد ما تعدي */
async function pickAndUploadImage() {
  return new Promise((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    inp.onchange = async () => {
      const file = inp.files && inp.files[0];
      if (!file) return resolve(null);
      const steps = [[1280, 0.72], [1080, 0.6], [900, 0.5], [720, 0.42]];
      let lastErr = '';
      for (const [side, quality] of steps) {
        let dataUrl = null;
        try { dataUrl = await compressImage(file, side, quality); }
        catch (_) { toast('مش قادر أقرا الصورة'); return resolve(null); }
        const res = await uploadWithRetry(dataUrl);
        if (res.ok) return resolve(res.id);
        lastErr = res.err;
        if (res.err === 'no_session') { toast('الجلسة انتهت — اعمل تحديث للصفحة'); return resolve(null); }
        if (res.err !== 'too_big' && res.err !== 'network') break;
      }
      toast(lastErr === 'network' ? 'الشبكة ضعيفة — جرب ترفع الصورة تاني' : (lastErr === 'too_big' ? 'الصورة كبيرة — جرب صورة أصغر' : 'فشل رفع الصورة (' + lastErr + ')'));
      resolve(null);
    };
    inp.click();
  });
}

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result || ''));
    fr.onerror = () => reject(new Error('bad file'));
    fr.readAsDataURL(file);
  });
}

function compressImage(file, maxSide = 1280, quality = 0.72) {
  return new Promise(async (resolve, reject) => {
    let url = '';
    try { url = await readAsDataUrl(file); }   // data: بدل blob: عشان CSP بيسمح بـ data:
    catch (_) { try { url = URL.createObjectURL(file); } catch (__) { return reject(new Error('bad file')); } }
    const img = new Image();
    img.onload = () => {
      let { width: w, height: h } = img;
      const scale = Math.min(1, maxSide / Math.max(w, h));
      w = Math.round(w * scale); h = Math.round(h * scale);
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      cv.getContext('2d').drawImage(img, 0, 0, w, h);
      if (url.startsWith('blob:')) URL.revokeObjectURL(url);
      resolve(cv.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => { if (url.startsWith('blob:')) URL.revokeObjectURL(url); reject(new Error('bad image')); };
    img.src = url;
  });
}

function imgEl(id) {
  const a = document.createElement('a');
  a.href = '/media/' + id;
  a.target = '_blank';
  a.rel = 'noopener';
  const im = document.createElement('img');
  im.src = '/media/' + id;
  im.className = 'msg-img';
  im.loading = 'lazy';
  a.appendChild(im);
  return a;
}

/* ---------------- محادثاتي (محفوظة) ---------------- */
let threadPartner = null;

function clockOfTs(ts) {
  try { return new Date(ts).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }); }
  catch (_) { return ''; }
}

async function loadChats() {
  const box = $('#chatList');
  const sec = $('#chatsSection');
  if (!box || !token) return;
  try {
    const r = await fetch('/api/chats?token=' + encodeURIComponent(token));
    const d = await r.json();
    const list = (d && d.chats) || [];
    if (sec) sec.style.display = list.length ? 'block' : 'none';
    box.innerHTML = '';
    list.forEach(c => {
      const row = document.createElement('div');
      row.className = 'chat-row';
      row.innerHTML = '<div class="cr-av"></div><div class="cr-main"><b></b><span class="cr-last"></span></div><div class="cr-side"><span class="cr-time"></span><span class="cr-badge"></span></div>';
      row.querySelector('.cr-av').textContent = (c.name || 'غ').replace('غريب من ', '').slice(0, 1);
      row.querySelector('b').textContent = c.name + (c.online ? ' ●' : '');
      row.querySelector('.cr-last').textContent = c.last || '';
      row.querySelector('.cr-time').textContent = clockOfTs(c.at);
      const badge = row.querySelector('.cr-badge');
      if (c.unread > 0) { badge.textContent = c.unread; badge.classList.add('on'); }
      row.onclick = () => openThread(c.partner, c.name);
      box.appendChild(row);
    });
  } catch (_) {}
}

async function openThread(partner, name) {
  homeScroll = pageScrollY();
  try { sessionStorage.setItem('rc_homeScroll', String(homeScroll)); } catch (_) {}
  threadPartner = partner;
  $('#threadName').textContent = name || 'محادثة';
  $('#threadMessages').innerHTML = '';
  show('thread');
  try {
    const r = await fetch('/api/chats/' + encodeURIComponent(partner) + '/messages?token=' + encodeURIComponent(token));
    const d = await r.json();
    $('#threadState').textContent = d.online ? 'متصل دلوقتي' : 'مش متصل — رسايلك محفوظة وهيشوفها لما يرجع';
    $('#threadDot').classList.toggle('off', !d.online);
    (d.messages || []).forEach(m => addThreadMsg(m.text, m.mine ? 'me' : 'them', m.at, m.image));
    loadChats();
  } catch (_) {}
}

function addThreadMsg(text, cls, at, image, audio) {
  const box = $('#threadMessages');
  const el = document.createElement('div');
  el.className = 'msg ' + cls;
  el.innerHTML = '<div class="msg-meta"></div><div class="msg-body"></div>';
  el.querySelector('.msg-meta').textContent = (cls === 'me' ? 'أنا' : '') + ' · ' + clockOfTs(at);
  const body = el.querySelector('.msg-body');
  if (text) body.textContent = text;
  if (image) body.appendChild(imgEl(image));
  if (audio) body.appendChild(audioEl(audio));
  if (!text && !image && !audio) { body.textContent = 'رسالة مش متاحة'; body.style.opacity = '.6'; }
  applyEmojiClass(el);
  box.appendChild(el);
  box.scrollTop = box.scrollHeight;
}

/* ---------------- غرف صوتية (WebRTC) ---------------- */
const ICE = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' }
];

const voice = {
  active: false,
  room: null,
  local: null,
  peers: new Map(),     // sid -> RTCPeerConnection
  muted: false,
  names: {},
  host: null,
  members: [],
  requests: [],
  audioEl: null
};

function initialsOf(name) {
  const n = String(name || '؟').replace('غريب من ', '').trim();
  return n ? n.slice(0, 1) : '؟';
}

function renderStage() {
  const tiles = $('#liveTiles');
  if (!tiles) return;
  const members = voice.members || [];
  const head = $('#commMembers');
  if (head) head.textContent = members.length ? '● لايف · ' + members.length + ' موجود' : '';
  tiles.innerHTML = '';
  members.forEach((p, i) => {
    const el = document.createElement('div');
    el.className = 'live-tile' + ((voice.host ? p.sid === voice.host : i === 0) ? ' main' : '');
    const isHostPeer = voice.host && p.sid === voice.host;
    el.innerHTML = '<div class="av"></div><div class="nm"></div><div class="st"></div><div class="acts"></div>';
    el.querySelector('.av').textContent = initialsOf(p.name);
    el.querySelector('.nm').textContent = p.name;
    el.querySelector('.st').textContent = isHostPeer ? '★ صاحب الغرفة' : (p.muted ? 'بيسمع' : 'بيتكلم');
    // أزرار التحكم بتظهر لصاحب الغرفة بس
    const iAmHost = Boolean(voice.host && mySid && voice.host === mySid);
    if (iAmHost && !isHostPeer) {
      const acts = el.querySelector('.acts');
      const mb = document.createElement('button');
      mb.className = 'btn ghost tiny';
      mb.textContent = p.muted ? 'شغّل مايكه' : 'اسكّته';
      mb.onclick = (e) => { e.stopPropagation(); wsSend({ type: 'voiceMuteOther', id: voice.room || currentCommunity, sid: p.sid, muted: !p.muted }); };
      const kb = document.createElement('button');
      kb.className = 'btn danger tiny';
      kb.textContent = 'نزّله';
      kb.onclick = (e) => { e.stopPropagation(); wsSend({ type: 'voiceKick', id: voice.room || currentCommunity, sid: p.sid }); };
      acts.appendChild(mb); acts.appendChild(kb);
    }
    tiles.appendChild(el);
  });

  const reqBox = $('#liveRequests');
  if (reqBox) {
    reqBox.innerHTML = '';
    if (voice.host === mySid && (voice.requests || []).length) {
      voice.requests.forEach(r => {
        const row = document.createElement('div');
        row.className = 'req';
        row.innerHTML = '<span></span><span class="acts"></span>';
        row.querySelector('span').textContent = '✋ ' + r.name + ' رفع إيده';
        const ok = document.createElement('button');
        ok.className = 'btn primary tiny'; ok.textContent = 'اقبل';
        ok.onclick = () => wsSend({ type: 'voiceApprove', id: voice.room || currentCommunity, sid: r.sid });
        const no = document.createElement('button');
        no.className = 'btn ghost tiny'; no.textContent = 'رفض';
        no.onclick = () => wsSend({ type: 'voiceReject', id: voice.room || currentCommunity, sid: r.sid });
        row.querySelector('.acts').appendChild(ok); row.querySelector('.acts').appendChild(no);
        reqBox.appendChild(row);
      });
    }
  }
}

function voiceUi() {
  const btn = $('#btnVoice'), stateEl = $('#voiceState'), mute = $('#btnMute'), leave = $('#btnVoiceLeave'), req = $('#btnRequestSpeak');
  if (!btn) return;
  renderStage();
  if (voice.active) {
    btn.classList.add('hidden');
    mute.classList.remove('hidden');
    leave.classList.remove('hidden');
    mute.textContent = voice.muted ? 'شغّل المايك' : 'اقفل المايك';
    const isHost = Boolean(voice.host && mySid && voice.host === mySid);
    if (req) {
      if (voice.muted && !isHost) { req.classList.remove('hidden'); req.textContent = '✋ ارفع إيدك'; }
      else req.classList.add('hidden');
    }
    const muteAll = $('#btnMuteAll');
    if (muteAll) { if (isHost) muteAll.classList.remove('hidden'); else muteAll.classList.add('hidden'); }
    const closeBtn = $('#btnVoiceClose');
    if (closeBtn) {
      if (isHost) { closeBtn.classList.remove('hidden'); closeBtn.textContent = 'اقفل المكالمة'; }
      else closeBtn.classList.add('hidden');
    }
    stateEl.textContent = voice.muted ? 'بتسمع بس — اطلب تتكلم' : 'مايكك شغال';
    const hint2 = $('#voiceHint');
    if (hint2) hint2.style.display = 'none';
  } else {
    btn.classList.remove('hidden');
    mute.classList.add('hidden');
    leave.classList.add('hidden');
    if (req) req.classList.add('hidden');
    const cb = $('#btnVoiceClose');
    if (cb) cb.classList.add('hidden');
    const n = (voice.members || []).length;
    const hint = $('#voiceHint');
    if (hint) hint.style.display = 'block';
    btn.textContent = n ? '🎤 انضم للكلام (' + n + ')' : '🎙 اتكلم مع الناس';
    stateEl.textContent = n ? 'فيه ناس في الصوت دلوقتي' : '';
  }
}

function newPeer(sid, polite) {
  const pc = new RTCPeerConnection({ iceServers: ICE });
  voice.peers.set(sid, pc);
  if (voice.local) voice.local.getTracks().forEach(tr => pc.addTrack(tr, voice.local));
  voiceUi();
  pc.pendingCandidates = [];
  pc.onicecandidate = (e) => {
    if (e.candidate) wsSend({ type: 'voiceSignal', to: sid, data: { candidate: e.candidate } });
  };
  pc.onicegatheringstatechange = () => console.log('[voice] iceGathering', sid, pc.iceGatheringState);
  pc.oniceconnectionstatechange = () => console.log('[voice] iceConnection', sid, pc.iceConnectionState);
  pc.ontrack = (e) => {
    let audio = document.getElementById('remoteAudio-' + sid);
    if (!audio && voice.audioEl && !voice.audioEl.srcObject) {
      audio = voice.audioEl;
      audio.id = 'remoteAudio-' + sid;
    }
    if (!audio) {
      audio = document.createElement('audio');
      audio.id = 'remoteAudio-' + sid;
      audio.autoplay = true;
      audio.setAttribute('playsinline', '');
      audio.setAttribute('webkit-playsinline', '');
      audio.muted = false;
      audio.volume = 1;
      document.body.appendChild(audio);
    }
    audio.srcObject = e.streams[0];
    audio.play().then(() => console.log('[voice] remote audio playing', sid))
      .catch((err) => {
        console.log('[voice] remote audio play blocked:', err && err.name);
        showUnmuteHint();
      });
    console.log('[voice] remote tracks', sid, e.streams[0].getAudioTracks().length, e.streams[0].getAudioTracks().map(x => x.readyState).join(','));
  };
  pc.onconnectionstatechange = () => {
    console.log('[voice] connection', sid, pc.connectionState);
    if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) {
      pc.close();
      voice.peers.delete(sid);
    }
    voiceUi();
  };
  return pc;
}



function setMuted(muted, silent) {
  voice.muted = Boolean(muted);
  if (voice.local) voice.local.getAudioTracks().forEach(tr => { tr.enabled = !voice.muted; });
  if (!silent) wsSend({ type: 'voiceMute', id: voice.room || currentCommunity, muted: voice.muted });
  voiceUi();
}

function showUnmuteHint() {
  let btn = document.getElementById('btnUnmuteAudio');
  if (btn) { btn.classList.remove('hidden'); return; }
  btn = document.createElement('button');
  btn.id = 'btnUnmuteAudio';
  btn.className = 'btn primary small';
  btn.type = 'button';
  btn.textContent = '🔊 شغّل الصوت';
  btn.style.cssText = 'position:fixed;bottom:96px;left:50%;transform:translateX(-50%);z-index:9999';
  btn.onclick = async () => {
    const auds = [...document.querySelectorAll('audio[id^="remoteAudio-"]')];
    for (const a of auds) { a.muted = false; try { await a.play(); } catch (_) {} }
    btn.remove();
  };
  document.body.appendChild(btn);
}

async function startVoice() {
  if (!currentCommunity) return;
  try {
    voice.local = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false });
  } catch (e) {
    toast('محتاج إذن المايك عشان تتكلم صوت');
    return;
  }
  const at = voice.local.getAudioTracks();
  console.log('[voice] local mic tracks', at.length, at.map(x => x.readyState + '/' + (x.enabled ? 'on' : 'off')).join(','));
  if (!at.length) { toast('مفيش مايك متاح على الجهاز'); stopVoice(false); return; }
  voice.active = true;
  voice.room = currentCommunity;
  voice.muted = false;
  voice.members = [];
  // عنصر صوت جاهز من نفس لمسة المستخدم — الموبايل بيمنع تشغيل عنصر جديد بعد كده
  if (!voice.audioEl) {
    voice.audioEl = document.createElement('audio');
    voice.audioEl.id = 'remoteAudio-main';
    voice.audioEl.autoplay = true;
    voice.audioEl.setAttribute('playsinline', '');
    voice.audioEl.setAttribute('webkit-playsinline', '');
    voice.audioEl.volume = 1;
    document.body.appendChild(voice.audioEl);
  }
  wsSend({ type: 'voiceJoin', id: currentCommunity });
  voiceUi();
}

function stopVoice(sendLeave = true) {
  if (voice.room && sendLeave) wsSend({ type: 'voiceLeave', id: voice.room });
  voice.peers.forEach(pc => { try { pc.close(); } catch (_) {} });
  voice.peers.clear();
  document.querySelectorAll('audio[id^="remoteAudio-"]').forEach(a => { a.srcObject = null; a.remove(); });
  if (voice.audioEl) { try { voice.audioEl.srcObject = null; voice.audioEl.remove(); } catch (_) {} voice.audioEl = null; }
  if (voice.local) { voice.local.getTracks().forEach(t => t.stop()); voice.local = null; }
  voice.active = false;
  voice.room = null;
  voice.peerCount = 0;
  voiceUi();
}

async function handleVoiceSignal(from, data) {
  if (!voice.active) return;
  let pc = voice.peers.get(from);
  if (!pc) pc = newPeer(from);
  try {
    if (data.sdp) {
      await pc.setRemoteDescription(data.sdp);
      // لازم نصّف الطلبات اللي وصلت قبل الوصف البعيد بدل ما نرميها
      for (const c of (pc.pendingCandidates || [])) { try { await pc.addIceCandidate(c); } catch (_) {} }
      pc.pendingCandidates = [];
      if (data.sdp.type === 'offer') {
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        wsSend({ type: 'voiceSignal', to: from, data: { sdp: pc.localDescription } });
      }
    } else if (data.candidate) {
      if (!pc.remoteDescription) { (pc.pendingCandidates = pc.pendingCandidates || []).push(data.candidate); }
      else { await pc.addIceCandidate(data.candidate); }
    }
  } catch (_) {}
}

async function offerTo(sid) {
  const pc = newPeer(sid);
  const offer = await pc.createOffer({ offerToReceiveAudio: true });
  await pc.setLocalDescription(offer);
  wsSend({ type: 'voiceSignal', to: sid, data: { sdp: pc.localDescription } });
}

/* ---------------- رسايل الغرف: عرض + رد ---------------- */
let commReply = null;

function commMsgEl(x, mine) {
  const el = document.createElement('div');
  el.className = 'msg ' + (mine ? 'me' : 'them');
  el.dataset.mid = String(x.id);
  el.innerHTML = '<div class="msg-meta"></div>' + (x.replyName ? '<div class="msg-reply"></div>' : '') + '<div class="msg-body"></div>';
  el.querySelector('.msg-meta').textContent = (mine ? 'أنا' : x.name) + ' · ' + clockOf(x.ts);
  if (x.replyName) {
    const q = el.querySelector('.msg-reply');
    q.textContent = '↩ ' + x.replyName + ': ' + String(x.replyText || '').slice(0, 60);
  }
  const bodyEl = el.querySelector('.msg-body');
  if (x.deletedForAll) {
    bodyEl.textContent = 'الرسالة دي اتمسحت';
    bodyEl.style.opacity = '.55';
    bodyEl.style.fontStyle = 'italic';
    el.classList.add('msg-deleted');
  } else {
    if (x.text) bodyEl.textContent = x.text;
    if (x.image) { bodyEl.appendChild(imgEl(x.image)); }
    if (x.audio) { bodyEl.appendChild(audioEl(x.audio)); }
    if (x.sticker) { bodyEl.appendChild(stickerEl(x.sticker)); }
    if (!x.text && !x.image && !x.audio && !x.sticker) { bodyEl.textContent = 'رسالة مش متاحة'; bodyEl.style.opacity = '.6'; }
    applyEmojiClass(el);
  }
  const more = document.createElement('button');
  more.type = 'button';
  more.className = 'msg-more';
  more.textContent = '⋮';
  more.onclick = (ev) => { ev.stopPropagation(); msgMenu(x, el); };
  el.appendChild(more);
  let pressTimer = null;
  el.addEventListener('touchstart', () => { pressTimer = setTimeout(() => msgMenu(x, el), 550); }, { passive: true });
  ['touchend', 'touchmove', 'touchcancel'].forEach(ev => el.addEventListener(ev, () => clearTimeout(pressTimer), { passive: true }));
  el.addEventListener('contextmenu', (ev) => { ev.preventDefault(); msgMenu(x, el); });
  el.onclick = () => setCommReply(x);
  return el;
}

function setCommReply(x) {
  commReply = { id: x.id, name: x.name, text: String(x.text || '').slice(0, 60) };
  let bar = $('#commReplyBar');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'commReplyBar';
    bar.className = 'reply-bar';
    const form = $('#commForm');
    form.parentNode.insertBefore(bar, form);
  }
  bar.style.display = 'flex';
  bar.innerHTML = '';
  const span = document.createElement('span');
  span.textContent = 'بترد على ' + commReply.name + ': ' + commReply.text;
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.textContent = '×';
  closeBtn.className = 'reply-x';
  closeBtn.onclick = (ev) => { ev.stopPropagation(); clearCommReply(); };
  bar.appendChild(span); bar.appendChild(closeBtn);
  const inp = $('#commInput');
  if (inp) inp.focus();
}

function clearCommReply() {
  commReply = null;
  const bar = $('#commReplyBar');
  if (bar) { bar.style.display = 'none'; bar.innerHTML = ''; }
}

async function loadCommunities() {
  try {
    const r = await fetch('/api/communities?token=' + encodeURIComponent(token));
    const d = await r.json();
    const box = $('#commList');
    if (!box || !d.communities) return;
    commCacheAll = d.communities;
    renderRooms(d.communities);
  } catch (_) {}
}

const commCache = {};

/* ---------- إنشاء غرفة جديدة ---------- */
const btnNewRoom = $('#btnNewRoom');
if (btnNewRoom) btnNewRoom.onclick = () => {
  $('#nrName').value = ''; $('#nrIcon').value = ''; $('#nrDesc').value = '';
  $('#nrNote').textContent = 'الغرفة بتظهر لكل الناس في قايمة الغرف وبتفضل موجودة بعد أي إعادة تشغيل.';
  openModal('#modal-newroom');
  setTimeout(() => $('#nrName').focus(), 150);
};
const nrCreate = $('#nrCreate');
if (nrCreate) nrCreate.onclick = async () => {
  const name = $('#nrName').value.trim();
  const icon = $('#nrIcon').value.trim();
  const description = $('#nrDesc').value.trim();
  if (name.length < 2) { $('#nrNote').textContent = 'اكتب اسم الغرفة (حرفين على الأقل).'; return; }
  nrCreate.disabled = true;
  try {
    const r = await fetch('/api/communities/create', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token, name, icon, description, privacy: ($('#nrPrivacy') || {}).value || 'open' })
    });
    const d = await r.json().catch(() => null);
    if (r.ok && d && d.ok) {
      closeModals();
      toast('اتعملت الغرفة — ادخل واتكلم');
      await loadCommunities();
      openCommunity(d.community.id, d.community.name);
    } else {
      const err = (d && d.error) || String(r.status);
      $('#nrNote').textContent = err === 'dup_name' ? 'فيه غرفة بنفس الاسم — جرب اسم تاني.'
        : err === 'too_many' ? 'وصلت لحد الغرف المسموح (5).'
        : err === 'no_session' ? 'الجلسة انتهت — اعمل تحديث للصفحة.'
        : 'مش قادر أعمل الغرفة (' + err + ')';
    }
  } catch (_) { $('#nrNote').textContent = 'الشبكة ضعيفة — جرب تاني.'; }
  nrCreate.disabled = false;
};


async function openCommunity(id, name) {
  homeScroll = pageScrollY();
  try { sessionStorage.setItem('rc_homeScroll', String(homeScroll)); } catch (_) {}
  currentCommunity = id;
  name = name || (commCache[id] || {}).name || 'مجتمع';
  fetch('/api/communities/join', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, id }) }).catch(() => {});
  wsSend({ type: 'joinCommunity', id });
  $('#commName').textContent = name;
  $('#commMessages').innerHTML = '';
  show('community');
  loadCommunities();
}

$('#btnCommBack').onclick = () => {
  if (currentCommunity) wsSend({ type: 'leaveCommunity', id: currentCommunity });
  currentCommunity = null;
  if (history.state && history.state.v === 'community') history.back();
  else show('home');
};

$('#commAttach') && ($('#commAttach').onclick = async () => {
  if (!currentCommunity) return;
  const id = await pickAndUploadImage();
  if (id) wsSend({ type: 'communityMsg', id: currentCommunity, text: '', image: id, replyTo: commReply ? commReply.id : null });
});

$('#commRecord') && ($('#commRecord').onclick = () => {
  if (!currentCommunity) return;
  const btn = $('#commRecord');
  btn.classList.toggle('recording');
  toggleRecord((id, secs) => {
    btn.classList.remove('recording');
    wsSend({ type: 'communityMsg', id: currentCommunity, text: '', audio: id, dur: secs });
  });
});

$('#commForm').addEventListener('submit', e => {
  e.preventDefault();
  const input = $('#commInput');
  const text = input.value.trim();
  if (!text || !currentCommunity) return;
  wsSend({ type: 'communityMsg', id: currentCommunity, text, replyTo: commReply ? commReply.id : null });
  input.value = '';
});

function paintMeAvatar(profile) {
  const el = $('#btnProfileTop');
  if (!el) return;
  const name = profile && profile.username ? String(profile.username).trim() : '';
  const av = profile && profile.avatar ? String(profile.avatar) : '';
  if (av.startsWith('img:')) {
    el.textContent = '';
    el.style.backgroundImage = 'url(/media/' + av.slice(4) + ')';
    el.style.backgroundSize = 'cover';
    el.style.backgroundPosition = 'center';
    el.style.color = 'transparent';
  } else {
    el.style.backgroundImage = '';
    el.style.color = '';
    el.textContent = (av && !av.startsWith('img:')) ? av : (name ? name[0] : 'أ');
  }
  el.title = name ? 'ملفي: ' + name : 'ملفي الشخصي';
  window.__meProfile = profile || null;
}

$('#btnProfileTop').onclick = () => navGo('profile');

$('#btnProfile').onclick = async () => {
  openModal('#modal-profile');
  try {
    const r = await fetch('/api/profile?token=' + encodeURIComponent(token));
    const d = await r.json();
    const p = d.profile || {};
    $('#pfUsername').value = p.username || '';
    $('#pfAvatar').value = (p.avatar && !String(p.avatar).startsWith('img:')) ? p.avatar : '';
    $('#pfBio').value = p.bio || '';
    $('#pfInterests').value = p.interests || '';
    $('#pfPrivacy').value = p.privacy || 'public';
    paintMeAvatar(p);
  } catch (_) {}
};

$('#pfSave').onclick = async () => {
  const body = {
    token,
    username: $('#pfUsername').value.trim(),
    avatar: $('#pfAvatar').value.trim(),
    bio: $('#pfBio').value.trim(),
    interests: $('#pfInterests').value.trim(),
    privacy: $('#pfPrivacy').value
  };
  try {
    const r = await fetch('/api/profile', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const d = await r.json();
    if (!r.ok || d.ok === false) { toast(d.text || 'الملف ما اتحفظش — جرب تاني'); return; }
    closeModals();
    paintMeAvatar(d.profile || body);
    if (window.__displayName && d.profile && d.profile.username) window.__displayName = d.profile.username;
    try { loadProfilePage(); } catch (_) {}
    toast('الملف اتحفظ');
  } catch (_) { toast('مش عارف أحفظ الملف دلوقتي'); }
};

$('#btnPrivate').onclick = () => { clearInterval(requeueTimer); requeueTimer = null; wsSend({ type: 'createPrivate' }); };
$('#linkPrivate').onclick = () => wsSend({ type: 'createPrivate' });
$('#linkPassport').onclick = () => $('#btnPassport').click();
$('#linkInvite').onclick = () => $('#btnInvite').click();

$('#btnInvite').onclick = () => {
  const link = location.origin + '/?invite=' + state.inviteCode;
  showInfo('لينك العزم', `
    <p>ابعت اللينك لصحابك. كل صاحب جديد يدخل منه تاخد <b>10 كردت</b>. المطابقة نفسها مجانية ومش محتاجة كردت.</p>
    <div class="linkbox">${link}</div>`,
    [{ label: 'انسخ الرابط', cls: 'primary', fn: () => copyText(link) }]);
};

$$('[data-close]').forEach(b => b.onclick = closeModals);

/* ================= الإعدادات ================= */
function urlB64ToU8(base64) {
  const pad = '='.repeat((4 - base64.length % 4) % 4);
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
}

async function pushStatus() {
  const out = { supported: 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,
    permission: 'Notification' in window ? Notification.permission : 'unsupported',
    serverKey: null, subscribed: false };
  try {
    const r = await fetch('/api/push/key');
    const d = await r.json().catch(() => ({}));
    out.serverKey = d.ok ? d.key : null;
  } catch (_) {}
  try {
    const r = await fetch('/api/push/status?token=' + encodeURIComponent(token));
    const d = await r.json().catch(() => ({}));
    out.serverCount = d && d.count ? d.count : 0;
    if (d && d.ok && d.enabled === false) out.serverKey = null;
  } catch (_) { out.serverCount = 0; }
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    out.subscribed = Boolean(sub);
    out.endpoint = sub ? sub.endpoint : null;
  } catch (_) {}
  return out;
}

async function renderSettingsPush() {
  const btn = $('#setPushToggle');
  const state = $('#setPushState');
  const hint = $('#setPushHint');
  if (!btn || !state) return;
  const st = await pushStatus();
  btn.disabled = !st.supported || !st.serverKey;
  const on = st.subscribed || (st.serverCount > 0);
  btn.setAttribute('aria-checked', on ? 'true' : 'false');
  if (!st.supported) { state.textContent = 'المتصفح ده مش بيدعم الإشعارات'; hint.textContent = ''; return; }
  if (!st.serverKey) { state.textContent = 'الإشعارات مش مفعّلة على السيرفر'; hint.textContent = ''; return; }
  if (on) { state.textContent = 'مفعّلة على الجهاز ده'; hint.textContent = 'هيوصلك إشعار لما حد يعمل إعجاب أو تعليق على منشورك.'; return; }
  if (st.permission === 'denied') { state.textContent = 'المتصفح رافض الإشعارات'; hint.textContent = 'افتح إعدادات الموقع في المتصفح واسمح بالإشعارات، وبعدها فعّلها من هنا.'; return; }
  state.textContent = 'مقفولة';
  hint.textContent = 'لو فعّلتها، هيوصلك إشعار لما حد يعمل إعجاب أو تعليق على منشورك.';
}

async function togglePush() {
  const btn = $('#setPushToggle');
  if (!btn || btn.disabled) return;
  btn.disabled = true;
  try {
    const st = await pushStatus();
    if (st.subscribed || st.serverCount > 0) {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      const endpoint = sub ? sub.endpoint : st.endpoint;
      if (sub) await sub.unsubscribe();
      if (endpoint) {
        await fetch('/api/push/unsubscribe', { method: 'POST', headers: { 'content-type': 'application/json', 'x-ghareeb-csrf': csrf || '' }, body: JSON.stringify({ token, endpoint }) });
      }
      toast('الإشعارات اتقفلت');
    } else {
      if (!st.serverKey) { toast('الإشعارات مش متاحة دلوقتي'); return; }
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { toast('المتصفح رفض الإشعارات'); await renderSettingsPush(); return; }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToU8(st.serverKey) });
      const r = await fetch('/api/push/subscribe', { method: 'POST', headers: { 'content-type': 'application/json', 'x-ghareeb-csrf': csrf || '' }, body: JSON.stringify({ token, subscription: sub.toJSON() }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d.ok === false) { toast('مش قادر أفعّل الإشعارات'); await renderSettingsPush(); return; }
      toast('الإشعارات اتفعّلت');
    }
  } catch (e) {
    toast('مش قادر أغيّر الإشعارات');
  } finally {
    btn.disabled = false;
    await renderSettingsPush();
  }
}

async function loadSettings() {
  await renderSettingsPush();
  try {
    const p = await fetch('/api/profile?token=' + encodeURIComponent(token)).then(r => r.json());
    const prof = (p && p.profile) || {};
    const sel = $('#setPrivacy');
    if (sel) sel.value = prof.privacy === 'anonymous' ? 'anonymous' : 'public';
    window.__settingsProfile = prof;
  } catch (_) {}
}

$('#setPushToggle') && ($('#setPushToggle').onclick = togglePush);
$('#setEditProfile') && ($('#setEditProfile').onclick = () => $('#btnProfile') && $('#btnProfile').click());
$('#setPrivacyLink') && ($('#setPrivacyLink').onclick = () => { location.href = '/privacy'; });
$('#setPrivacy') && ($('#setPrivacy').onchange = async (e) => {
  const privacy = e.target.value === 'anonymous' ? 'anonymous' : 'public';
  const cur = window.__settingsProfile || {};
  try {
    const r = await fetch('/api/profile', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token, username: cur.username || '', bio: cur.bio || '', interests: cur.interests || '', privacy })
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d.ok === false) { toast(d.text || 'مش قادر أحفظ الخصوصية'); return; }
    window.__settingsProfile = d.profile || cur;
    toast(privacy === 'anonymous' ? 'هتظهر مجهول' : 'اسمك هيظهر');
  } catch (_) { toast('مش قادر أحفظ الخصوصية'); }
});

initTheme();
initBackUI();

$('#threadMenu') && ($('#threadMenu').onclick = () => { if (threadPartner) threadActionsMenu(threadPartner); });

$('#threadForm') && $('#threadForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = $('#threadInput');
  const text = input.value.trim();
  if (!text || !threadPartner) return;
  input.value = '';
  addThreadMsg(text, 'me', new Date().toISOString());
  try {
    await fetch('/api/chats/' + encodeURIComponent(threadPartner) + '/send', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token, text })
    });
  } catch (_) {}
});
loadChats();

$('#btnVoice') && ($('#btnVoice').onclick = () => startVoice());
$('#btnMute') && ($('#btnMute').onclick = () => {
  if (!voice.local) return;
  setMuted(!voice.muted);
});
$('#btnRequestSpeak') && ($('#btnRequestSpeak').onclick = () => {
  wsSend({ type: 'voiceRequest', id: voice.room || currentCommunity });
  toast('طلبك اتبعت لصاحب الغرفة');
});
$('#btnVoiceLeave') && ($('#btnVoiceLeave').onclick = () => stopVoice(true));
$('#btnMuteAll') && ($('#btnMuteAll').onclick = () => {
  wsSend({ type: 'voiceMuteAll', id: voice.room || currentCommunity });
  toast('سكّتت الكل — اقبل اللي عايز يتكلم');
});
$('#btnVoiceClose') && ($('#btnVoiceClose').onclick = () => {
  wsSend({ type: 'voiceClose', id: voice.room || currentCommunity });
  stopVoice(false);
  toast('قفلت المكالمة');
});
$$('.modal').forEach(m => m.addEventListener('click', e => { if (e.target === m) closeModals(); }));

$('#newMsgBadge').onclick = () => {
  const box = $('#messages');
  box.scrollTop = box.scrollHeight;
  $('#newMsgBadge').classList.remove('on');
};

$('#btnMute').classList.toggle('off', muted);
$('#btnMute').classList.toggle('on', muted);

async function loadStats() {
  try {
    const r = await fetch('/api/stats', { cache: 'no-store' });
    const d = await r.json();
    const set = (id, v) => { const el = document.getElementById(id); if (el && v !== null && v !== undefined) el.textContent = v; };
    set('statOnline', d.online);
    set('statQueue', d.queue);
    set('statMatches', d.matches);
    set('statVisitors', d.visitors);
  } catch (_) {}
}
loadStats();
loadCommunities();
(async () => {
  try {
    const r = await fetch('/api/profile?token=' + encodeURIComponent(token));
    const d = await r.json();
    paintMeAvatar(d.profile);
  } catch (_) {}
})();
setInterval(loadStats, 15000);

boot();

/* تسجيل service worker عشان الموقع يبقى قابل للتثبيت والإشعارات */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}


/* ---------- ستيكر وإيموجي كبير ---------- */
const STICKER_IMGS = ['tamam','khalas','yasaater','maleesh','teslam','bravo','kefaya','ahla','mabrouk','roo2','shokran','ya3ni'];
const STICKERS = ['😀','😂','🥰','😍','😎','🤔','😴','😡','😭','🤯','😱','🤗','👍','👏','🙏','💪','🔥','❤️','💔','✨','🎉','🎊','☕','🍕','⚽','🎮','🎵','🌹','🌙','☀️','💯','👀','🤝','✌️','🫡','😂😂','🔥🔥'];

function emojiOnlyText(text) {
  const t = String(text || '').trim();
  if (!t || t.length > 16) return false;
  if (/[\p{L}\p{N}]/u.test(t)) return false;          // فيه حروف أو أرقام؟ يبقى نص عادي
  return /\p{Extended_Pictographic}/u.test(t);
}

function applyEmojiClass(el) {
  const body = el.querySelector('.msg-body') || el;
  const txt = (body.textContent || '').trim();
  if (emojiOnlyText(txt)) body.classList.add('emoji-only');
}

function stickerSheet(onPick) {
  document.querySelectorAll('.sticker-sheet').forEach(x => x.remove());
  const box = document.createElement('div');
  box.className = 'sticker-sheet';
  STICKERS.forEach(e => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = e;
    b.onclick = () => { box.remove(); onPick(e); };
    box.appendChild(b);
  });
  document.body.appendChild(box);
  setTimeout(() => {
    const close = (ev) => {
      if (box.contains(ev.target)) return;
      box.remove();
      document.removeEventListener('click', close, true);
    };
    document.addEventListener('click', close, true);
  }, 60);
}

$('#commSticker') && ($('#commSticker').onclick = () => {
  if (!currentCommunity) return;
  stickerSheet(e => wsSend({ type: 'communityMsg', id: currentCommunity, text: e }));
});

$('#threadSticker') && ($('#threadSticker').onclick = () => {
  if (!threadPartner) return;
  stickerSheet(async e => {
    addThreadMsg(e, 'me', new Date().toISOString());
    try {
      await fetch('/api/chats/' + encodeURIComponent(threadPartner) + '/send', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, text: e })
      });
    } catch (_) { toast('الشبكة ضعيفة — الرسالة اتبعتت لما ترجع'); }
  });
});


/* ---------- مسح الرسايل (زي واتساب) ---------- */
function msgMenu(x, el) {
  if (x.deletedForAll) return;
  document.querySelectorAll('.sheet-actions').forEach(n => n.remove());
  const wrap = document.createElement('div');
  wrap.className = 'sheet-actions';
  const mine = x.mine === true;
  const fresh = Date.now() - Number(x.ts || 0) < 60 * 60 * 1000;
  const b1 = document.createElement('button');
  b1.className = 'btn ghost'; b1.textContent = 'امسحها عندي';
  b1.onclick = () => { wrap.remove(); wsSend({ type: 'deleteCommunityMsg', id: currentCommunity, msgId: x.id, scope: 'me' }); };
  wrap.appendChild(b1);
  if (mine && fresh) {
    const b2 = document.createElement('button');
    b2.className = 'btn danger'; b2.textContent = 'امسحها عند الجميع';
    b2.onclick = () => { wrap.remove(); wsSend({ type: 'deleteCommunityMsg', id: currentCommunity, msgId: x.id, scope: 'all' }); };
    wrap.appendChild(b2);
  }
  const b3 = document.createElement('button');
  b3.className = 'btn ghost'; b3.textContent = 'إلغاء';
  b3.onclick = () => wrap.remove();
  wrap.appendChild(b3);
  document.body.appendChild(wrap);
  setTimeout(() => wrap.remove(), 8000);
}

function commMsgDeleted(m) {
  if (!m || String(m.id) !== String(currentCommunity)) return;
  const el = document.querySelector('#commMessages .msg[data-mid="' + m.msgId + '"]');
  if (!el) return;
  if (m.scope === 'me') { el.remove(); return; }
  const body = el.querySelector('.msg-body');
  if (body) {
    body.innerHTML = '';
    body.textContent = 'الرسالة دي اتمسحت';
    body.style.opacity = '.55';
    body.style.fontStyle = 'italic';
  }
  el.classList.add('msg-deleted');
}


/* ---------- ستيكرات مصرية (ملفات SVG محلية) ---------- */
function stickerEl(name) {
  const im = document.createElement('img');
  im.src = '/stickers/' + encodeURIComponent(name) + '.svg';
  im.alt = 'ستيكر';
  im.className = 'sticker-img';
  im.loading = 'lazy';
  return im;
}

function stickerPanel(onPick) {
  document.querySelectorAll('.sticker-panel').forEach(x => x.remove());
  const box = document.createElement('div');
  box.className = 'sticker-panel';
  STICKER_IMGS.forEach(name => {
    const b = document.createElement('button');
    b.type = 'button';
    const im = document.createElement('img');
    im.src = '/stickers/' + name + '.svg';
    im.alt = name;
    b.appendChild(im);
    b.onclick = () => { box.remove(); onPick(name); };
    box.appendChild(b);
  });
  document.body.appendChild(box);
  setTimeout(() => {
    const close = (ev) => { if (box.contains(ev.target)) return; box.remove(); document.removeEventListener('click', close, true); };
    document.addEventListener('click', close, true);
  }, 60);
}

$('#commStickers') && ($('#commStickers').onclick = () => {
  if (!currentCommunity) return;
  stickerPanel(name => wsSend({ type: 'communityMsg', id: currentCommunity, text: '', sticker: name }));
});


/* ---------- إطار التصميم الجديد: سايدبار + شريط سفلي + عمود يمين ---------- */
function setNavActive(key) {
  document.querySelectorAll('[data-nav]').forEach(b => b.classList.toggle('on', b.dataset.nav === key));
}

function navGo(key) {
  switch (key) {
    case 'home': show('home'); pageScrollTo(0); break;
    case 'communities':
      show('communities');
      loadCommunitiesPage();
      break;
    case 'rooms': {
      show('home');
      const sec = $('#commSection');
      if (sec) pageScrollTo(sec.getBoundingClientRect().top + pageScrollY() - 70);
      break;
    }
    case 'posts':
      show('feed');
      loadFeed();
      break;
    case 'leaders':
      show('leaders');
      loadLeaders('week');
      break;
    case 'events':
      show('events');
      loadEvents();
      break;
    case 'profile':
      show('profile-page');
      loadProfilePage();
      break;
    case 'notifications':
      show('notifications');
      loadNotifications();
      break;
    case 'search':
      show('search');
      setTimeout(() => $('#searchInput') && $('#searchInput').focus(), 120);
      break;
    case 'help':
      show('help');
      loadTickets();
      break;
    case 'invites':
      show('invites');
      loadInvites();
      break;
    case 'privacy': location.href = '/privacy'; return;
    case 'settings': show('settings'); loadSettings(); break;
    case 'logout':
      try { localStorage.removeItem('rc_token'); } catch (_) {}
      location.reload();
      return;
  }
  setNavActive(key);
}

document.querySelectorAll('[data-nav]').forEach(btn => {
  btn.addEventListener('click', () => navGo(btn.dataset.nav));
});

/* ===== درج القائمة (موبايل) ===== */
(function initDrawer() {
  const menuBtn = document.getElementById('btnMenu');
  const drawer = document.getElementById('drawer-menu');
  const holder = document.getElementById('drawerNav');
  if (!menuBtn || !drawer || !holder) return;
  document.querySelectorAll('.side-nav .side-card .nav-item').forEach(src => {
    const c = src.cloneNode(true);
    c.removeAttribute('id');
    holder.appendChild(c);
  });
  menuBtn.onclick = () => {
    openModal('#drawer-menu');
    menuBtn.setAttribute('aria-expanded', 'true');
  };
  // الإغلاق بالسكريم أو ✕ بيتعامل معاه الهاندلر العام [data-close] (مرة واحدة بس)
  drawer.addEventListener('click', (e) => {
    const item = e.target.closest('[data-nav]');
    if (!item) return;
    const key = item.dataset.nav;
    drawer.classList.remove('on');
    menuBtn.setAttribute('aria-expanded', 'false');
    // نستبدل حالة الدرج بحالة الشاشة الجديدة بدل ما نعمل history.back (كان بيعمل تنقل مكرر)
    try { history.replaceState({ v: key, m: null }, ''); } catch (_) {}
    navGo(key);
  });
})();
const sideJoin = $('#sideJoin');
if (sideJoin) sideJoin.onclick = () => { show('home'); pageScrollTo(0); };

function railRefresh() {
  fetch('/api/stats').then(r => r.json()).then(d => {
    const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
    set('#railMembers', (d.visitors || 0).toLocaleString('ar-EG'));
    set('#railOnline', (d.online || 0).toLocaleString('ar-EG'));
    set('#railRooms', String((commCacheAll || []).filter(c => (c.online || 0) > 0).length));
    set('#railCommunities', String((commCacheAll || []).length || 0));
    const dot = $('#railDot'), conn = $('#railConn');
    if (dot && conn) { const on = (d.online || 0) >= 0; dot.classList.toggle('off', !on); conn.textContent = on ? 'متصل' : 'غير متصل'; }
    const trend = $('#railTrending');
    if (trend) {
      const list = (commCacheAll || []).slice().sort((a, b) => (b.members || 0) - (a.members || 0)).slice(0, 4);
      trend.innerHTML = list.length ? list.map(c => `<div class="rail-row"><span>${c.icon || '💬'} ${c.name}</span><b>${(c.members || 0)}</b></div>`).join('') : '<p class="tiny" style="margin:6px 0">—</p>';
    }
  }).catch(() => {});
}
railRefresh();
setInterval(railRefresh, 30000);


/* ================= الفيد / المنشورات ================= */
function timeAgo(iso) {
  const t = new Date(iso).getTime();
  if (!t) return '';
  const d = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (d < 60) return 'الآن';
  if (d < 3600) return 'منذ ' + Math.round(d / 60) + ' دقيقة';
  if (d < 86400) return 'منذ ' + Math.round(d / 3600) + ' ساعة';
  return 'منذ ' + Math.round(d / 86400) + ' يوم';
}

function openLightbox(src) {
  let ov = document.getElementById('lightbox');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'lightbox';
    ov.className = 'lightbox';
    ov.innerHTML = '<img alt="">';
    ov.onclick = () => ov.classList.remove('on');
    document.body.appendChild(ov);
  }
  ov.querySelector('img').src = src;
  ov.classList.add('on');
}

function feedSkeleton(n) {
  const box = $('#feedList');
  if (!box) return;
  box.innerHTML = '';
  for (let i = 0; i < (n || 3); i++) {
    const d = document.createElement('div');
    d.className = 'post-card skel-card';
    d.innerHTML = '<div class="skel-row"><span class="skel skel-av"></span><span class="skel skel-l1"></span></div><div class="skel skel-l2"></div><div class="skel skel-l3"></div>';
    box.appendChild(d);
  }
}

const screenScroll = {};
let lastScreen = null;

function postEl(p, mySid) {
  const el = document.createElement('article');
  el.className = 'post-card';
  el.dataset.pid = p.id;
  const name = p.username || 'غريب';
  el.innerHTML = `
    <div class="post-head">
      <div class="post-av"></div>
      <div>
        <div class="post-name"><span class="nm"></span>${p.verified ? '<span class="vf">✔</span>' : ''}</div>
        <div class="post-time"></div>
      </div>
    </div>
    <div class="post-body"></div>
    <div class="post-stats">
      <span class="st-like"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-9a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 4.6-7 9-7 9z"/></svg><b>0</b></span>
      <span class="st-com"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v10H9l-5 4z"/></svg><b>0</b></span>
    </div>
    <div class="post-actions">
      <button type="button" data-act="like"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-9a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 4.6-7 9-7 9z"/></svg><span>أعجبني</span></button>
      <button type="button" data-act="comment"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v10H9l-5 4z"/></svg><span>تعليق</span></button>
      <button type="button" data-act="save"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10v16l-5-3.5L7 20z"/></svg><span>حفظ</span></button>
    </div>
    <div class="comment-box">
      <div class="comment-list"></div>
      <div class="crow"><input type="text" placeholder="اكتب تعليق…" maxlength="600"><button type="button" class="btn primary small" data-act="send">إرسال</button></div>
    </div>`;
  const avEl = el.querySelector('.post-av');
  const pav = p.avatar ? String(p.avatar) : '';
  if (pav.startsWith('img:')) {
    avEl.textContent = '';
    avEl.style.backgroundImage = 'url(/media/' + pav.slice(4) + ')';
    avEl.style.backgroundSize = 'cover';
    avEl.style.backgroundPosition = 'center';
  } else {
    avEl.style.backgroundImage = '';
    avEl.textContent = (name || 'غ').slice(0, 1);
  }
  el.querySelector('.nm').textContent = name;
  const head = el.querySelector('.post-head');
  if (p.sid) {
    head.classList.add('is-link');
    head.onclick = () => openUserProfile(p.sid);
  }
  el.querySelector('.post-time').textContent = timeAgo(p.created_at);
  el.querySelector('.post-body').textContent = p.body || '';
  if (p.image) {
    const im = document.createElement('img');
    im.className = 'post-img';
    im.src = '/media/' + p.image;
    im.loading = 'lazy';
    im.onclick = () => openLightbox(im.src);
    el.querySelector('.post-body').appendChild(im);
  }
  el.querySelector('.st-like b').textContent = p.likes || 0;
  el.querySelector('.st-com b').textContent = p.comments || 0;
  const likeBtn = el.querySelector('[data-act="like"]');
  if (p.liked) likeBtn.classList.add('on');
  const saveBtn = el.querySelector('[data-act="save"]');
  if (p.saved) saveBtn.classList.add('on');
  likeBtn.onclick = async () => {
    const r = await fetch('/api/posts/' + p.id + '/like', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }) });
    const d = await r.json().catch(() => null);
    if (d && d.ok) {
      p.liked = d.liked; p.likes = Math.max(0, (p.likes || 0) + (d.liked ? 1 : -1));
      likeBtn.classList.toggle('on', d.liked);
      el.querySelector('.st-like b').textContent = p.likes;
    }
  };
  saveBtn.onclick = async () => {
    const r = await fetch('/api/posts/' + p.id + '/save', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }) });
    const d = await r.json().catch(() => null);
    if (d && d.ok) { saveBtn.classList.toggle('on', d.saved); toast(d.saved ? 'اتحفظ' : 'اتشال من المحفوظ'); }
  };
  const box = el.querySelector('.comment-box');
  el.querySelector('[data-act="comment"]').onclick = async () => {
    box.classList.toggle('on');
    if (!box.classList.contains('on')) return;
    await loadComments(p.id, box.querySelector('.comment-list'));
  };
  const sendC = async () => {
    const inp = box.querySelector('input');
    const body = inp.value.trim();
    if (!body) return;
    const r = await fetch('/api/posts/' + p.id + '/comments', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, body }) });
    const d = await r.json().catch(() => null);
    if (d && d.ok) { inp.value = ''; await loadComments(p.id, box.querySelector('.comment-list')); p.comments = (p.comments || 0) + 1; el.querySelector('.st-com b').textContent = p.comments; }
    else if (d && d.error === 'moderated') toast('التعليق فيه كلام غير مناسب');
  };
  box.querySelector('[data-act="send"]').onclick = sendC;
  box.querySelector('input').addEventListener('keydown', e => { if (e.key === 'Enter') sendC(); });
  return el;
}

async function loadComments(pid, box) {
  const r = await fetch('/api/posts/' + pid + '/comments');
  const d = await r.json().catch(() => null);
  box.innerHTML = '';
  ((d && d.comments) || []).forEach(c => {
    const it = document.createElement('div');
    it.className = 'comment-item';
    const b = document.createElement('b');
    b.textContent = (c.username || 'غريب') + ': ';
    it.appendChild(b);
    it.appendChild(document.createTextNode(c.body));
    box.appendChild(it);
  });
}

async function loadFeed() {
  const box = $('#feedList');
  if (!box || !token) return;
  if (!box.children.length) feedSkeleton(3);
  const r = await fetch('/api/posts?token=' + encodeURIComponent(token) + '&limit=30');
  const d = await r.json().catch(() => null);
  const posts = (d && d.posts) || [];
  box.innerHTML = '';
  posts.forEach(p => box.appendChild(postEl(p, mySid)));
  const empty = $('#feedEmpty');
  if (empty) empty.style.display = posts.length ? 'none' : 'block';
}

let postImage = null;
$('#postBody') && ($('#postBody').oninput = () => {
  const t = $('#postBody');
  t.style.height = 'auto';
  t.style.height = Math.min(180, t.scrollHeight) + 'px';
});
$('#postImageBtn') && ($('#postImageBtn').onclick = async () => {
  const id = await pickAndUploadImage();
  if (id) { postImage = id; toast('الصورة اتحملت — دوس نشر'); }
});
$('#postSend') && ($('#postSend').onclick = async () => {
  const body = ($('#postBody').value || '').trim();
  if (!body && !postImage) return;
  const btn = $('#postSend');
  btn.disabled = true;
  try {
    const r = await fetch('/api/posts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, body, image: postImage }) });
    const d = await r.json().catch(() => null);
    if (d && d.ok) { $('#postBody').value = ''; postImage = null; toast('اتنشر'); await loadFeed(); }
    else if (d && d.error === 'moderated') toast('المنشور فيه كلام غير مناسب');
    else toast('مش قادر أنشر — جرب تاني');
  } catch (_) { toast('الشبكة ضعيفة'); }
  btn.disabled = false;
});


/* ================= البروفايل الكامل ================= */
let viewSid = null;      // null = بروفايلي، غير كده = بروفايل حد تاني

function openUserProfile(sid) {
  if (!sid) return;
  if (!mySid || sid === mySid) return navGo('profile');
  show('profile-page');
  setNavActive('profile');
  loadProfilePage(sid);
}

async function loadProfilePage(sid) {
  const other = Boolean(sid && mySid && sid !== mySid);
  viewSid = other ? sid : null;
  try {
    let p = {}, pts = {}, mine = [];
    if (other) {
      const r = await fetch('/api/users/' + encodeURIComponent(sid));
      const d = await r.json().catch(() => ({}));
      p = d.profile || {};
      pts = { points: d.points || 0, level: d.level || 'مبتدئ', badges: d.badges || [] };
      mine = d.posts || [];
    } else {
      const [pRes, ptsRes, postsRes] = await Promise.all([
        fetch('/api/profile?token=' + encodeURIComponent(token)),
        fetch('/api/me/points?token=' + encodeURIComponent(token)),
        fetch('/api/posts?token=' + encodeURIComponent(token) + '&limit=50&mine=1')
      ]);
      p = (await pRes.json().catch(() => ({}))).profile || {};
      pts = await ptsRes.json().catch(() => ({}));
      mine = (await postsRes.json().catch(() => ({}))).posts || [];
    }
    const uname = (p.username || '').trim();
    const name = uname || (other ? 'مستخدم من غريب' : (window.__displayName || 'حسابي'));
    $('#profName').textContent = name;
    $('#profUser').textContent = uname
      ? '@' + uname.replace(/\s+/g, '')
      : (other ? 'من غير يوزر' : 'لسه مفيش يوزر');
    $('#profBio').textContent = p.bio || (other ? 'مفيش نبذة' : 'لسه مفيش نبذة');
    const editBtn = $('#profEdit');
    if (editBtn) editBtn.style.display = other ? 'none' : '';
    const titleEl = document.querySelector('#screen-profile-page .chatbar .who span');
    if (titleEl) titleEl.textContent = other ? 'ملف ' + name : 'ملفي الشخصي';
    const postsTab = document.querySelector('#profTabs .tab[data-tab="posts"]');
    if (postsTab) postsTab.textContent = other ? 'المنشورات' : 'منشوراتي';
    if (!other) paintMeAvatar(p);
    const av = p.avatar || '';
    if (String(av).startsWith('img:')) {
      $('#profAv').textContent = '';
      $('#profAv').style.backgroundImage = 'url(/media/' + av.slice(4) + ')';
      $('#profAv').style.backgroundSize = 'cover';
      $('#profAv').style.backgroundPosition = 'center';
    } else {
      $('#profAv').style.backgroundImage = '';
      $('#profAv').textContent = av || name.slice(0, 1);
    }
    const cover = p.cover || '';
    const coverEl = $('#profCover');
    if (coverEl) {
      coverEl.style.backgroundImage = cover ? 'url(/media/' + cover + ')' : '';
      coverEl.style.backgroundSize = 'cover';
      coverEl.style.backgroundPosition = 'center';
    }
    $('#profPoints').textContent = pts.points || 0;
    $('#profLevel').textContent = pts.level || 'مبتدئ';
    $('#profPosts').textContent = mine.length;
    const badges = $('#profBadges');
    badges.innerHTML = '';
    (pts.badges || []).forEach(b => {
      const el = document.createElement('span');
      el.className = 'badge-pill';
      el.textContent = (b.icon || '🏅') + ' ' + b.name;
      badges.appendChild(el);
    });
    window.__profData = { mine, badges: pts.badges || [], other };
    document.querySelectorAll('#profTabs .tab').forEach(t => t.classList.toggle('on', t.dataset.tab === 'posts'));
    renderProfTab('posts');
  } catch (_) {}
}

function renderProfTab(tab) {
  const box = $('#profTabBody');
  if (!box) return;
  const d = window.__profData || { mine: [], badges: [] };
  box.innerHTML = '';
  if (tab === 'posts') {
    if (!d.mine.length) { box.innerHTML = '<p class="tiny">' + (d.other ? 'مفيش منشورات.' : 'مفيش منشورات لسه — انشر أول واحد من صفحة المنشورات.') + '</p>'; return; }
    d.mine.forEach(p => box.appendChild(postEl(p, mySid)));
  } else {
    if (!d.badges.length) { box.innerHTML = '<p class="tiny">لسه مفيش شارات — اجمع نقاط بالنشر والتعليق.</p>'; return; }
    const wrap = document.createElement('div');
    wrap.className = 'prof-badges';
    d.badges.forEach(b => { const el = document.createElement('span'); el.className = 'badge-pill'; el.textContent = (b.icon || '🏅') + ' ' + b.name; wrap.appendChild(el); });
    box.appendChild(wrap);
  }
}

document.querySelectorAll('#profTabs .tab').forEach(t => {
  t.onclick = () => {
    document.querySelectorAll('#profTabs .tab').forEach(x => x.classList.toggle('on', x === t));
    renderProfTab(t.dataset.tab);
  };
});
$('#profEdit') && ($('#profEdit').onclick = () => $('#btnProfile') && $('#btnProfile').click());

async function uploadProfileImage(kind) {
  const id = await pickAndUploadImage();
  if (!id) return;
  const r = await fetch('/api/profile/' + kind, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token, image: id })
  });
  const d = await r.json().catch(() => null);
  if (d && d.ok) { toast(kind === 'cover' ? 'الغلاف اتغير' : 'الصورة الشخصية اتغيرت'); loadProfilePage(); }
  else toast('مش قادر أحفظ الصورة');
}
$('#pfAvatarUpload') && ($('#pfAvatarUpload').onclick = () => uploadProfileImage('avatar'));
$('#pfCoverUpload') && ($('#pfCoverUpload').onclick = () => uploadProfileImage('cover'));

/* ================= الإشعارات ================= */
async function loadNotifications() {
  const box = $('#notifList');
  if (!box) return;
  const r = await fetch('/api/notifications?token=' + encodeURIComponent(token));
  const d = await r.json().catch(() => null);
  const list = (d && d.notifications) || [];
  box.innerHTML = '';
  list.forEach(n => {
    const el = document.createElement('div');
    el.className = 'notif-item' + (n.read ? '' : ' unread');
    el.innerHTML = '<div class="notif-body"><div class="nb"></div><div class="notif-time"></div></div><button class="notif-del" title="حذف">✕</button>';
    el.querySelector('.nb').textContent = n.body || '';
    el.querySelector('.notif-time').textContent = timeAgo(n.created_at);
    el.querySelector('.notif-del').onclick = async (ev) => {
      ev.stopPropagation();
      await fetch('/api/notifications/' + n.id, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }) });
      el.remove();
    };
    box.appendChild(el);
  });
  const empty = $('#notifEmpty');
  if (empty) empty.style.display = list.length ? 'none' : 'block';
  setNotifBadge((d && d.unread) || 0);
}
function setNotifBadge(n) {
  const b = $('#notifBadge');
  if (b) { b.textContent = n > 0 ? String(n) : ''; b.style.display = n > 0 ? 'inline-grid' : 'none'; }
}
$('#notifReadAll') && ($('#notifReadAll').onclick = async () => {
  await fetch('/api/notifications/read', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }) });
  await loadNotifications();
});

/* ================= المتصدرون ================= */
async function loadLeaders(period) {
  const box = $('#leadList');
  if (!box) return;
  const r = await fetch('/api/leaderboard?period=' + (period || 'week'));
  const d = await r.json().catch(() => null);
  const top = (d && d.top) || [];
  box.innerHTML = '';
  if (!top.length) { box.innerHTML = '<p class="tiny">لسه مفيش نقاط — النشاط بيبدأ يتحسب مع أول منشور أو تعليق.</p>'; return; }
  top.forEach((row, i) => {
    const el = document.createElement('div');
    el.className = 'lead-item';
    el.innerHTML = '<div class="lead-rank"></div><div class="lead-name"></div><div class="lead-pts"></div>';
    el.querySelector('.lead-rank').textContent = i + 1;
    el.querySelector('.lead-name').textContent = row.sid === mySid ? 'أنا' : ('عضو ' + String(row.sid).slice(0, 4));
    el.querySelector('.lead-pts').textContent = row.points + ' نقطة';
    box.appendChild(el);
  });
}
document.querySelectorAll('#leadPeriod .chip').forEach(c => {
  c.onclick = () => {
    document.querySelectorAll('#leadPeriod .chip').forEach(x => x.classList.toggle('on', x === c));
    loadLeaders(c.dataset.period);
  };
});

/* ================= الفعاليات ================= */
async function loadEvents() {
  const box = $('#evList');
  if (!box) return;
  const r = await fetch('/api/events');
  const d = await r.json().catch(() => null);
  const list = (d && d.events) || [];
  box.innerHTML = '';
  list.forEach(e => {
    const el = document.createElement('div');
    el.className = 'ev-card';
    el.innerHTML = '<h4></h4><div class="ev-meta"></div><div class="ev-body"></div><button class="btn primary small" style="margin-top:8px">شارك</button>';
    el.querySelector('h4').textContent = e.title;
    el.querySelector('.ev-meta').textContent = (e.starts_at ? new Date(e.starts_at).toLocaleString('ar-EG') : 'الموعد قريب') + ' · ' + (e.members || 0) + ' مشارك';
    el.querySelector('.ev-body').textContent = e.body || '';
    el.querySelector('button').onclick = async (ev) => {
      const rr = await fetch('/api/events/' + e.id + '/join', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }) });
      const dd = await rr.json().catch(() => null);
      if (dd && dd.ok) { toast(dd.joined ? 'اتسجلت في الفعالية' : 'اتشالت مشاركتك'); loadEvents(); }
    };
    box.appendChild(el);
  });
  const empty = $('#evEmpty');
  if (empty) empty.style.display = list.length ? 'none' : 'block';
}

/* ================= البحث ================= */
async function runSearch() {
  const q = ($('#searchInput').value || '').trim();
  const box = $('#searchResults');
  if (!box) return;
  if (q.length < 2) { box.innerHTML = ''; return; }
  const r = await fetch('/api/search?q=' + encodeURIComponent(q));
  const d = await r.json().catch(() => null);
  box.innerHTML = '';
  const add = (title, items, render) => {
    if (!items || !items.length) return;
    const h = document.createElement('h4');
    h.textContent = title;
    h.style.margin = '10px 0 6px';
    box.appendChild(h);
    items.forEach(it => { const el = document.createElement('div'); el.className = 'search-hit'; render(el, it); box.appendChild(el); });
  };
  add('منشورات', d && d.posts, (el, it) => { el.textContent = it.body || '(صورة)'; });
  add('أشخاص', d && d.people, (el, it) => { el.textContent = it.username || it.sid.slice(0, 6); });
  add('مجتمعات', d && d.communities, (el, it) => { el.textContent = (it.icon || '💬') + ' ' + it.name; });
  if (!box.children.length) box.innerHTML = '<p class="tiny">مفيش نتايج.</p>';
}
$('#searchInput') && $('#searchInput').addEventListener('input', () => {
  clearTimeout(window.__searchT);
  window.__searchT = setTimeout(runSearch, 300);
});


$('#btnBell') && ($('#btnBell').onclick = () => navGo('notifications'));
/* تحديث عدّاد الإشعارات كل دقيقة */
async function refreshNotifBadge() {
  try {
    const r = await fetch('/api/notifications?token=' + encodeURIComponent(token));
    const d = await r.json().catch(() => null);
    if (d && d.ok) setNotifBadge(d.unread || 0);
  } catch (_) {}
}
if (token) { setTimeout(refreshNotifBadge, 2500); setInterval(refreshNotifBadge, 60000); }


/* ================= الرئيسية الجديدة ================= */
function fillHomeStats(d) {
  const set = (id, v) => { const el = $(id); if (el) el.textContent = (v == null ? 0 : Number(v)).toLocaleString('ar-EG'); };
  set('#statVisitors', d.visitors);
  set('#statOnline', d.online);
  set('#statMessages', d.messages);
  set('#statCommunities', (commCacheAll || []).length);
  set('#statQueue', d.queue);
  set('#statMatches', d.matches);
}
async function refreshHomeStats() {
  try {
    const [s1, s2] = await Promise.all([
      fetch('/api/stats').then(r => r.json()),
      fetch('/api/communities?token=' + encodeURIComponent(token || '')).then(r => r.json())
    ]);
    if (s2 && s2.communities) commCacheAll = s2.communities;
    fillHomeStats(s1 || {});
  } catch (_) {}
}
refreshHomeStats();
setInterval(refreshHomeStats, 30000);


document.querySelectorAll('#catGrid .cat').forEach(c => {
  c.onclick = () => {
    const cat = c.dataset.cat;
    if (cat === 'posts') return navGo('posts');
    if (cat === 'voice') return navGo('rooms');
    show('home');
    const sec = $('#commSection');
    if (sec) pageScrollTo(sec.getBoundingClientRect().top + pageScrollY() - 70);
  };
});


/* ================= شاشة المجتمعات ================= */
let commFilter = 'all';

function commCardEl(c) {
  const el = document.createElement('div');
  el.className = 'cm-card';
  el.innerHTML = `
    <div class="cm-cover"><span class="cm-ico"></span><span class="cm-lock"></span></div>
    <div class="cm-body">
      <div class="cm-name"><span class="nm"></span></div>
      <div class="cm-desc"></div>
      <div class="cm-meta"></div>
      <div class="cm-actions">
        <button class="btn primary small" data-act="join"></button>
        <button class="btn ghost small" data-act="open">دخول</button>
        <button class="btn ghost small" data-act="cover" style="display:none">غلاف</button>
      </div>
    </div>`;
  if (c.cover) el.querySelector('.cm-cover').style.backgroundImage = 'url(/media/' + c.cover + ')', el.querySelector('.cm-cover').style.backgroundSize = 'cover';
  el.querySelector('.cm-ico').textContent = c.icon || '💬';
  el.querySelector('.cm-lock').textContent = c.privacy === 'approval' ? '🔒 بموافقة' : '🌐 مفتوح';
  el.querySelector('.nm').textContent = c.name;
  el.querySelector('.cm-desc').textContent = c.description || '';
  el.querySelector('.cm-meta').textContent = (c.members || 0) + ' عضو · ' + (c.online || 0) + ' متصل';
  const joinBtn = el.querySelector('[data-act="join"]');
  joinBtn.textContent = c.joined ? 'عضو ✓' : (c.privacy === 'approval' ? 'اطلب انضمام' : 'انضم');
  joinBtn.onclick = async () => {
    const r = await fetch('/api/communities/' + encodeURIComponent(c.id) + '/request', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token })
    });
    const d = await r.json().catch(() => null);
    if (d && d.ok) {
      joinBtn.textContent = d.requested ? 'الطلب اتبعت' : 'عضو ✓';
      toast(d.requested ? 'طلبك اتبعت لصاحب المجتمع' : 'انضممت للمجتمع');
      loadCommunitiesPage();
    }
  };
  el.querySelector('[data-act="open"]').onclick = () => openCommunity(c.id, c.name);
  const coverBtn = el.querySelector('[data-act="cover"]');
  if (c.owner && mySid && c.owner === mySid) {
    coverBtn.style.display = 'inline-flex';
    coverBtn.onclick = async () => {
      const id = await pickAndUploadImage();
      if (!id) return;
      const r = await fetch('/api/communities/' + encodeURIComponent(c.id) + '/cover', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, cover: id })
      });
      const d = await r.json().catch(() => null);
      if (d && d.ok) { toast('الغلاف اتغير'); loadCommunitiesPage(); } else toast('مش قادر أغيّر الغلاف');
    };
  }
  return el;
}

async function loadCommunitiesPage() {
  const grid = $('#commGrid');
  if (!grid) return;
  const r = await fetch('/api/communities?token=' + encodeURIComponent(token || ''));
  const d = await r.json().catch(() => null);
  let list = (d && d.communities) || [];
  commCacheAll = list;
  if (commFilter !== 'all') list = list.filter(c => c.id === commFilter);
  grid.innerHTML = '';
  list.forEach(c => grid.appendChild(commCardEl(c)));
  if (!list.length) grid.innerHTML = '<p class="tiny">مفيش مجتمعات هنا لسه — اعمل واحد جديد.</p>';
}

document.querySelectorAll('#commFilters .chip').forEach(ch => {
  ch.onclick = () => {
    document.querySelectorAll('#commFilters .chip').forEach(x => x.classList.toggle('on', x === ch));
    commFilter = ch.dataset.f;
    loadCommunitiesPage();
  };
});
$('#commCreateBtn') && ($('#commCreateBtn').onclick = () => {
  if (typeof navGo === 'function') navGo('home');
  setTimeout(() => { const b = $('#btnNewRoom'); if (b) b.click(); }, 200);
});


/* ================= المساعدة ================= */
async function loadTickets() {
  const box = $('#ticketList');
  if (!box) return;
  const r = await fetch('/api/help/tickets?token=' + encodeURIComponent(token));
  const d = await r.json().catch(() => null);
  const list = (d && d.tickets) || [];
  box.innerHTML = '';
  if (!list.length) { box.innerHTML = '<p class="tiny">مفيش تذاكر لسه.</p>'; return; }
  list.forEach(t => {
    const el = document.createElement('div');
    el.className = 'ticket-item';
    el.innerHTML = '<b></b><span class="ticket-state"></span><div class="tb" style="color:var(--dim);margin-top:4px"></div>';
    el.querySelector('b').textContent = t.subject;
    el.querySelector('.ticket-state').textContent = t.status === 'open' ? 'مفتوحة' : 'مقفولة';
    el.querySelector('.tb').textContent = t.body;
    box.appendChild(el);
  });
}
$('#ticketSend') && ($('#ticketSend').onclick = async () => {
  const subject = ($('#ticketSubject').value || '').trim();
  const body = ($('#ticketBody').value || '').trim();
  if (subject.length < 3 || body.length < 5) { toast('اكتب الموضوع والتفاصيل'); return; }
  const r = await fetch('/api/help/tickets', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, subject, body }) });
  const d = await r.json().catch(() => null);
  if (d && d.ok) { $('#ticketSubject').value = ''; $('#ticketBody').value = ''; toast('وصلت تذكرتك'); loadTickets(); }
  else toast('مش قادر أبعت التذكرة');
});

/* ================= الدعوات ================= */
async function loadInvites() {
  const codeEl = $('#inviteCode'), metaEl = $('#inviteMeta');
  if (!codeEl) return;
  const r = await fetch('/api/invites/me?token=' + encodeURIComponent(token));
  const d = await r.json().catch(() => null);
  if (!d || !d.ok) { codeEl.textContent = '—'; return; }
  codeEl.textContent = d.code;
  const link = location.origin + d.link;
  metaEl.textContent = 'اتستخدمت ' + (d.uses || 0) + ' مرة';
  window.__inviteLink = link;
}
$('#inviteCopy') && ($('#inviteCopy').onclick = async () => {
  const link = window.__inviteLink || '';
  try { await navigator.clipboard.writeText(link); toast('اتنسخ اللينك'); }
  catch (_) { toast(link); }
});
$('#inviteShare') && ($('#inviteShare').onclick = async () => {
  const link = window.__inviteLink || '';
  if (navigator.share) { try { await navigator.share({ title: 'غريب', url: link }); } catch (_) {} }
  else { try { await navigator.clipboard.writeText(link); toast('اتنسخ اللينك'); } catch (_) { toast(link); } }
});
