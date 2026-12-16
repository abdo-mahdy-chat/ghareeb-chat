'use strict';

const $ = s => document.querySelector(s);
const api = async (url, body) => {
  const r = await fetch(url, body === undefined ? {} : {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body)
  });
  let data = {};
  try { data = await r.json(); } catch (_) {}
  return { ok: r.ok, status: r.status, data };
};

let timer = null;
let visitorTimer = null;
let lastVisitorSeen = Date.now();   // بنبدأ من دلوقتي: التنبيه للزوار اللي بيدخلوا بعد فتح اللوحة
let soundOn = true;
let audioCtx = null;

function beep() {
  if (!soundOn) return;
  try {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    const t0 = audioCtx.currentTime;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(880, t0);
    o.frequency.setValueAtTime(1180, t0 + 0.12);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.18, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.35);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(t0); o.stop(t0 + 0.36);
  } catch (_) {}
}

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('on'), 2400);
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function ago(ts) {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return `قبل ${s} ث`;
  if (s < 3600) return `قبل ${Math.round(s / 60)} د`;
  return `قبل ${Math.round(s / 3600)} س`;
}

const genderAr = g => (g === 'm' ? 'ولد' : g === 'f' ? 'بنت' : '—');
const stateAr = s => ({ chat: 'في شات', queue: 'في الطابور', idle: 'مستني' }[s] || s);

function showDash(on) {
  $('#dash').classList.toggle('hidden', !on);
  $('#loginBox').classList.toggle('hidden', on);
}

function startTimer() {
  if (timer) clearInterval(timer);
  timer = setInterval(refresh, 5000);
  if (visitorTimer) clearInterval(visitorTimer);
  lastVisitorSeen = Date.now();
  checkVisitors();
  visitorTimer = setInterval(checkVisitors, 4000);
}

async function checkVisitors() {
  try {
    const r = await fetch('/api/admin/visitors?since=' + lastVisitorSeen, { cache: 'no-store' });
    if (!r.ok) return;
    const d = await r.json();
    if (!d || !d.ok) return;
    const fresh = d.newVisitors || [];
    if (!fresh.length) return;
    lastVisitorSeen = Math.max(...fresh.map(v => v.at));
    fresh.forEach(v => {
      toast('زائر جديد دخل الآن (' + (v.country || '??') + ')');
    });
    beep();
    if (fresh.length > 1) toast('زائر جديد دخل الآن ×' + fresh.length);
  } catch (_) {}
}


/* ---------------- إشعارات Web Push ---------------- */
function urlB64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function initPush() {
  const localBtn = document.getElementById('btnLocalNotif');
  if (localBtn) {
    localBtn.onclick = async () => {
      try {
        if (Notification.permission !== 'granted') {
          const p = await Notification.requestPermission();
          if (p !== 'granted') { toast('المتصفح مش مسموح له بالإشعارات'); return; }
        }
        const reg = await navigator.serviceWorker.getRegistration();
        if (!reg) { toast('مفيش service worker مسجل — دوس "فعّل التنبيهات" الأول'); return; }
        await reg.showNotification('غريب — اختبار من المتصفح', {
          body: 'لو شفت الإشعار ده يبقى العرض شغال. المشكلة تبقى في التوصيل من السيرفر.',
          tag: 'ghareeb-local-test',
          vibrate: [180, 90, 180]
        });
        toast('الإشعار اتعرض من المتصفح');
      } catch (e) { toast('فشل: ' + (e && e.message ? e.message : 'خطأ')); }
    };
  }
  const btn = document.getElementById('btnPush');
  if (!btn) return;
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    btn.textContent = 'الإشعارات مش مدعومة';
    btn.disabled = true;
    return;
  }
  const paint = async () => {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      btn.textContent = sub ? 'التنبيهات مفعّلة ✓' : 'فعّل التنبيهات';
    } catch (_) { btn.textContent = 'فعّل التنبيهات'; }
    try {
      const { data } = await api('/api/admin/push/status');
      const c = document.getElementById('pushCount');
      if (c && data && data.ok) c.textContent = 'اشتراكات محفوظة: ' + data.count + (data.enabled ? '' : ' (المفاتيح مش متظبطة)');
    } catch (_) {}
  };
  await paint();
  btn.onclick = async () => {
    try {
      if (Notification.permission === 'denied') { toast('الإشعارات مقفولة من إعدادات المتصفح'); return; }
      const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      if (perm !== 'granted') { toast('لازم توافق على الإشعارات'); return; }
      const { data } = await api('/api/admin/push/key');
      if (!data || !data.key) { toast('مفاتيح الإشعارات مش متظبطة على السيرفر'); return; }
      const reg = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8Array(data.key) });
      }
      const r = await api('/api/admin/push/subscribe', { subscription: sub.toJSON() });
      if (r.ok) {
        toast('التنبيهات اتفعّلت');
        await api('/api/admin/push/test', {});
        paint();
      } else {
        toast('فشل تفعيل التنبيهات');
      }
    } catch (e) {
      toast('فشل التفعيل: ' + (e && e.message ? e.message : 'خطأ'));
      if (!window.isSecureContext) toast('لازم تفتح الموقع بـ https من كروم');
    }
  };
}


/* ---------------- تثبيت التطبيق (PWA) ---------------- */
let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  const b = document.getElementById('btnInstall');
  if (b) b.textContent = 'ثبّت التطبيق ✓';
});

function initInstall() {
  const btn = document.getElementById('btnInstall');
  if (!btn) return;
  btn.onclick = async () => {
    if (installPrompt) {
      installPrompt.prompt();
      try {
        const choice = await installPrompt.userChoice;
        toast(choice && choice.outcome === 'accepted' ? 'اتثبّت التطبيق' : 'التثبيت اتلغى');
      } catch (_) {}
      installPrompt = null;
      btn.textContent = 'ثبّت التطبيق';
      return;
    }
    const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
    if (standalone) { toast('التطبيق متثبت بالفعل'); return; }
    toast('من قائمة كروم (⋮) اختار "إضافة إلى الشاشة الرئيسية" أو "تثبيت التطبيق"');
    showInstallHelp();
  };
}

function showInstallHelp() {
  const box = document.getElementById('infoBody');
  if (box && window.showInfo) { /* admin page has no modal */ }
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:auto 12px 12px 12px;background:#1B1C1F;border:1px solid #333438;border-radius:14px;padding:14px;z-index:9999;line-height:1.8';
  d.innerHTML = '<b>تثبيت غريب على الموبايل</b><br>١) افتح الموقع من كروم (مش من داخل فيسبوك أو واتساب).<br>٢) دوس قائمة ⋮ فوق يمين.<br>٣) اختار "تثبيت التطبيق" أو "إضافة إلى الشاشة الرئيسية".<br><span style="color:#A1A1AA">لو البند مش موجود، اعمل Refresh للصفحة واستنى ثانيتين وجرب تاني.</span>';
  const close = document.createElement('button');
  close.className = 'btn ghost small';
  close.textContent = 'تمام';
  close.style.marginTop = '10px';
  close.onclick = () => d.remove();
  d.appendChild(close);
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 20000);
}

function initSound() {
  const btn = document.getElementById('btnSound');
  if (!btn) return;
  const paint = () => { btn.textContent = soundOn ? 'الصوت: شغال' : 'الصوت: مقفول'; };
  paint();
  btn.onclick = () => { soundOn = !soundOn; paint(); if (soundOn) beep(); };
}

async function login(password) {
  if (!audioCtx) beep();   // فتح الصوت بعد أول ضغطة من المستخدم
  const { ok, data, status } = await api('/api/admin/login', { password });
  if (ok) {
    try { localStorage.setItem('gh_admin_pw', password); } catch (_) {}
    $('#loginErr').textContent = '';
    showDash(true);
    refresh();
    startTimer();
    return;
  }
  const msgs = {
    bad_password: 'كلمة السر غلط',
    too_many: 'محاولات كتير — استنى ١٠ دقايق',
    not_configured: 'كلمة السر مش متظبطة على السيرفر'
  };
  $('#loginErr').textContent = msgs[data.error] || 'دخول فشل (' + status + ')';
}

async function refresh() {
  const { ok, status, data } = await api('/api/admin/state');
  if (!ok) {
    if (status === 401) { showDash(false); return; }
    toast('مشكلة في التحديث');
    return;
  }
  render(data);
}

function render(d) {
  $('#sOnline').textContent = d.stats.online;
  $('#sQueue').textContent = d.stats.queue;
  $('#sRooms').textContent = d.stats.rooms;
  $('#sReports').textContent = d.stats.reports;
  $('#sBanned').textContent = d.stats.banned;
  if (d.db) {
    $('#sVisitors').textContent = d.db.visitors;
    $('#sActive').textContent = d.db.visitors24h;
    $('#sMatches').textContent = d.db.matches;
    $('#sMessages').textContent = d.db.messages;
  }
  $('#sCommunities').textContent = d.communities ? d.communities.length : 0;
  $('#communityList').innerHTML = d.communities && d.communities.length
    ? d.communities.map(c => `<div class="card"><div class="row1"><div><b>${esc(c.name)}</b>
        <div class="meta">${c.members} عضو</div></div></div></div>`).join('')
    : '<div class="empty">مفيش مجتمعات</div>';
  $('#communityMsgs').innerHTML = d.communityMessages && d.communityMessages.length
    ? d.communityMessages.map(m => `<div class="card"><div class="row1">
        <div><span class="reason">${esc(m.name || '')}</span>
          <div class="meta">${esc(m.community)} · ${ago(new Date(m.at).getTime())}</div>
          <div>${esc(m.body)}</div>
        </div>
        <div class="dash-actions">
          <button class="btn danger tiny" data-delcomm="${esc(m.id)}" data-comm="${esc(m.community)}">حذف الرسالة</button>
        </div></div></div>`).join('')
    : '<div class="empty">مفيش رسائل مجتمعات لسه</div>';
  $('#lastUpdate').textContent = 'آخر تحديث: ' + new Date().toLocaleTimeString('ar-EG');

  const tb = $('#usersTable tbody');
  tb.innerHTML = d.users.length ? d.users.map(u => `
    <tr>
      <td><b>${esc(u.short)}</b>${u.online ? '' : ' <span class="badge">أوفلاين</span>'}</td>
      <td>${esc(u.country)}</td>
      <td>${u.type === 'internal' ? '<span class="badge">داخلي</span>' : u.type === 'bot' ? '<span class="badge ban">بوت</span>' : '<span class="badge">عادي</span>'}</td>
      <td>${genderAr(u.gender)}</td>
      <td>${u.banned ? '<span class="badge ban">محظور</span>' : `<span class="badge ${u.state}">${stateAr(u.state)}</span>`}</td>
      <td>${u.credits}</td>
      <td>${u.banned
        ? `<button class="btn tiny" data-unban="${esc(u.id)}">فك الحظر</button>`
        : `<button class="btn danger tiny" data-ban="${esc(u.id)}">حظر</button>`}
        ${u.online ? `<button class="btn tiny" data-kick="${esc(u.id)}">اطرد الجلسة</button>` : ''}</td>
    </tr>`).join('') : '<tr><td colspan="7" class="empty">مفيش حد متصل دلوقتي</td></tr>';

  $('#reportsList').innerHTML = d.reports.length ? d.reports.map(r => `
    <div class="card">
      <div class="row1">
        <div><span class="reason">${esc(r.reason)}</span>
          <div class="meta">مبلّغ: ${esc(r.by)} · متبلّغ عليه: ${esc(r.target)} · ${ago(r.at)}</div>
        </div>
        <div class="dash-actions">
          <button class="btn danger tiny" data-ban="${esc(r.targetId)}">حظر المتبلّغ عليه</button>
        </div>
      </div>
    </div>`).join('') : '<div class="empty">مفيش بلاغات</div>';

  $('#roomsList').innerHTML = d.rooms.length ? d.rooms.slice().reverse().map(r => `
    <div class="card">
      <div class="row1">
        <div class="meta">غرفة ${esc(r.a)} ↔ ${esc(r.b)} · ${r.kind === 'private' ? 'خاصة' : 'عشوائية'} · بدأت ${r.ageSec} ث</div>
      </div>
      ${r.msgs.length ? r.msgs.map(m => `
        <div class="msg-line">
          <span class="meta">${esc(m.from)}</span>
          <span class="txt">${esc(m.text)}</span>
          <button class="btn danger tiny" data-del="${esc(r.id)}|${esc(m.id)}">حذف</button>
        </div>`).join('') : '<div class="empty">مفيش رسايل</div>'}
    </div>`).join('') : '<div class="empty">مفيش غرف شغالة</div>';

  $('#bannedList').innerHTML = d.banned.length
    ? d.banned.map(b => `<div class="card"><div class="row1"><b>${esc(b)}</b>
        <button class="btn tiny" data-unbanfull="${esc(b)}">فك الحظر</button></div></div>`).join('')
    : '<div class="empty">مفيش محظورين</div>';
}

document.addEventListener('click', async e => {
  const kick = e.target.closest('[data-kick]');
  if (kick) {
    await api('/api/admin/kick', { sessionId: kick.dataset.kick });
    refresh();
    return;
  }
  const ban = e.target.closest('[data-ban]');
  const unban = e.target.closest('[data-unban]');
  const del = e.target.closest('[data-del]');
  if (ban) {
    const id = ban.dataset.ban;
    if (!confirm('تحظر المستخدم ده وتقفل الشات بتاعه؟')) return;
    const { ok, data } = await api('/api/admin/ban', { sessionId: id });
    toast(ok ? 'اتحظر' : 'مش لاقي المستخدم');
    refresh();
  } else if (unban) {
    await api('/api/admin/unban', { sessionId: unban.dataset.unban });
    toast('اتفك الحظر');
    refresh();
  } else if (del) {
    const [roomId, msgId] = del.dataset.del.split('|');
    const { ok } = await api('/api/admin/delete-message', { roomId, msgId });
    toast(ok ? 'الرسالة اتحذفت من الطرفين' : 'الرسالة مش موجودة');
    refresh();
  }
});

$('#loginForm').addEventListener('submit', e => {
  e.preventDefault();
  login($('#passInput').value);
});

$('#btnRefresh').onclick = refresh;
$('#btnLogout').onclick = async () => {
  await api('/api/admin/logout', {});
  showDash(false);
  if (timer) clearInterval(timer);
};

(async () => {
  const { ok } = await api('/api/admin/state');
  showDash(ok);
  if (ok) {
    refresh();
    startTimer();
  }
})();

initSound();
initPush();
initInstall();
if ('serviceWorker' in navigator) { navigator.serviceWorker.register('/sw.js').catch(() => {}); }
initPush();


/* ================= إدارة المنشورات والفعاليات والتذاكر ================= */
async function adminSocial() {
  try {
    const r = await fetch('/api/admin/social?password=' + encodeURIComponent(localStorage.getItem('gh_admin_pw') || ''));
    const d = await r.json().catch(() => null);
    if (!d || !d.ok) return;
    const posts = document.getElementById('adminPosts');
    if (posts) {
      posts.innerHTML = '';
      (d.posts || []).forEach(p => {
        const row = document.createElement('div');
        row.className = 'post-row';
        row.innerHTML = '<div class="txt"></div><div class="meta"></div><button class="btn ghost small">حذف</button>';
        row.querySelector('.txt').textContent = p.body || '(صورة)';
        row.querySelector('.meta').textContent = '#' + p.id + ' · ' + (p.likes || 0) + ' إعجاب · ' + (p.comments || 0) + ' تعليق';
        row.querySelector('button').onclick = async () => {
          await fetch('/api/admin/post-delete?password=' + encodeURIComponent(localStorage.getItem('gh_admin_pw') || ''), {
            method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: p.id })
          });
          row.remove();
        };
        posts.appendChild(row);
      });
    }
    const evs = document.getElementById('adminEvents');
    if (evs) {
      evs.innerHTML = '';
      (d.events || []).forEach(e => {
        const row = document.createElement('div');
        row.className = 'ev-row';
        row.innerHTML = '<div class="txt"></div><div class="meta"></div>';
        row.querySelector('.txt').textContent = e.title;
        row.querySelector('.meta').textContent = (e.starts_at ? new Date(e.starts_at).toLocaleString('ar-EG') : '—') + ' · ' + (e.members || 0) + ' مشارك';
        evs.appendChild(row);
      });
    }
  } catch (_) {}
}

async function adminTickets() {
  try {
    const r = await fetch('/api/admin/tickets?password=' + encodeURIComponent(localStorage.getItem('gh_admin_pw') || ''));
    const d = await r.json().catch(() => null);
    const box = document.getElementById('adminTickets');
    if (!box || !d || !d.ok) return;
    box.innerHTML = '';
    (d.tickets || []).forEach(t => {
      const row = document.createElement('div');
      row.className = 'tk-row';
      row.innerHTML = '<div class="txt"></div><div class="meta"></div>';
      row.querySelector('.txt').textContent = t.subject + ' — ' + t.body;
      row.querySelector('.meta').textContent = (t.status || 'open') + ' · ' + new Date(t.created_at).toLocaleString('ar-EG');
      box.appendChild(row);
    });
    if (!(d.tickets || []).length) box.innerHTML = '<p class="muted">مفيش تذاكر.</p>';
  } catch (_) {}
}

document.getElementById('evCreate') && document.getElementById('evCreate').addEventListener('click', async () => {
  const title = (document.getElementById('evTitle').value || '').trim();
  const when = document.getElementById('evWhen').value || null;
  if (title.length < 3) return;
  await fetch('/api/admin/event-create?password=' + encodeURIComponent(localStorage.getItem('gh_admin_pw') || ''), {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title, startsAt: when })
  });
  document.getElementById('evTitle').value = '';
  adminSocial();
});

setTimeout(() => { adminSocial(); adminTickets(); }, 1500);
setInterval(() => { adminSocial(); adminTickets(); }, 60000);


/* ================= حالة النظام والتحليلات والسجل ================= */
function adminPw() { return encodeURIComponent(localStorage.getItem('gh_admin_pw') || ''); }

async function adminSystem() {
  try {
    const d = await (await fetch('/api/admin/system?password=' + adminPw())).json();
    const box = document.getElementById('sysStatus');
    if (!box || !d.ok) return;
    box.innerHTML = '';
    const rows = [
      ['الحالة', d.dbReady ? 'قاعدة البيانات متصلة' : 'ذاكرة فقط'],
      ['مدة التشغيل', Math.floor(d.uptimeSec / 60) + ' دقيقة'],
      ['ذاكرة السيرفر', d.rssMB + ' MB'],
      ['جلسات', d.sessions + ' · متصل ' + d.online],
      ['WebSocket', d.wsClients],
      ['غرف شغالة', d.rooms],
      ['Node', d.node]
    ];
    rows.forEach(([k, v]) => {
      const el = document.createElement('div');
      el.className = 'post-row';
      el.innerHTML = '<div class="txt"></div><div class="meta"></div>';
      el.querySelector('.txt').textContent = k;
      el.querySelector('.meta').textContent = v;
      box.appendChild(el);
    });
  } catch (_) {}
}

async function adminAnalytics() {
  try {
    const d = await (await fetch('/api/admin/analytics?password=' + adminPw())).json();
    const box = document.getElementById('analytics');
    if (!box || !d.ok) return;
    box.innerHTML = '';
    const s = d.summary || {};
    const cards = [
      ['منشورات', s.posts], ['تعليقات', s.comments], ['أعضاء نشطين', s.users],
      ['إشعارات', s.notifications], ['محتوى مرفوض', s.moderated], ['تذاكر مفتوحة', s.tickets], ['فعاليات', s.events]
    ];
    cards.forEach(([k, v]) => {
      const el = document.createElement('div');
      el.className = 'post-row';
      el.innerHTML = '<div class="txt"></div><div class="meta"></div>';
      el.querySelector('.txt').textContent = k;
      el.querySelector('.meta').textContent = String(v == null ? 0 : v);
      box.appendChild(el);
    });
    const daily = s.daily || [];
    if (daily.length) {
      const line = daily.map(x => x.d.slice(5) + ': ' + x.n).join('  ·  ');
      const el = document.createElement('div');
      el.className = 'post-row';
      el.innerHTML = '<div class="txt">منشورات آخر ٧ أيام</div><div class="meta"></div>';
      el.querySelector('.meta').textContent = line;
      box.appendChild(el);
    }
  } catch (_) {}
}

async function adminActivity() {
  try {
    const d = await (await fetch('/api/admin/activity?password=' + adminPw())).json();
    const box = document.getElementById('activityLog');
    if (!box || !d.ok) return;
    box.innerHTML = '';
    (d.moderation || []).forEach(m => {
      const el = document.createElement('div');
      el.className = 'tk-row';
      el.innerHTML = '<div class="txt"></div><div class="meta"></div>';
      el.querySelector('.txt').textContent = '🚫 ' + (m.kind || '') + ': ' + (m.body || '').slice(0, 60);
      el.querySelector('.meta').textContent = (m.matched || '') + (m.created_at ? ' · ' + new Date(m.created_at).toLocaleString('ar-EG') : '');
      box.appendChild(el);
    });
    (d.reports || []).forEach(r => {
      const el = document.createElement('div');
      el.className = 'tk-row';
      el.innerHTML = '<div class="txt"></div><div class="meta"></div>';
      el.querySelector('.txt').textContent = '⚠ بلاغ: ' + (r.reason || '');
      el.querySelector('.meta').textContent = new Date(r.at || Date.now()).toLocaleString('ar-EG');
      box.appendChild(el);
    });
    if (!box.children.length) box.innerHTML = '<p class="muted">مفيش نشاط مسجّل.</p>';
  } catch (_) {}
}

setTimeout(() => { adminSystem(); adminAnalytics(); adminActivity(); }, 1800);
setInterval(() => { adminSystem(); adminAnalytics(); adminActivity(); }, 60000);
