'use strict';
const express = require('express');
const http = require('http');
const db = require('./db');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');


/* حماية: أي خطأ غير متوقع في راوت مسنك مايوقعش السيرفر */
process.on('unhandledRejection', (e) => { console.log('[unhandledRejection]', e && e.message); });
process.on('uncaughtException', (e) => { console.log('[uncaughtException]', e && e.message); });

const app = express();
app.set('trust proxy', true);
app.use(express.json({ limit: '10mb' }));   // الصور والرسايل الصوتية بتيجي base64 في JSON

/* الجلسات في الذاكرة، وأي restart على Render بيضيعها.
   هنا: لو التوكن مش موجود في الذاكرة نرجّعه من الداتابيز (نفس الـsid)،
   ولو مالوش أثر نعمل جلسة جديدة ونرجّع التوكن الجديد في هيدر x-ghareeb-token
   عشان الكلاينت يحدّثه ويعيد المحاولة بدل ما يقول «فشل الرفع». */
app.use(async (req, res, next) => {
  try {
    if (req.path === '/api/session') return next();
    const t = (req.body && req.body.token) || (req.query && req.query.token);
    if (!validToken(t) || tokens.has(t)) return next();
    const ua = String(req.headers['user-agent'] || '');
    if (isBotUa(ua)) return next();
    let row = null;
    try { row = await db.getSessionByToken(t); } catch (_) {}
    if (row && row.sid) {
      const s = createSession(row.country || 'EG');
      sessions.delete(s.id);
      s.id = row.sid;
      s.token = t;
      sessions.set(s.id, s);
      tokens.set(t, s.id);
      req.healed = true;
      return next();
    }
    const s = createSession(countryFromReq(req));
    // نخلي توكن العميل القديم صالح لنفس الجلسة (ونحفظه) عشان ميتكررش إنشاء جلسات
    tokens.set(t, s.id);
    if (!s.aliases) s.aliases = [];
    s.aliases.push(t);
    db.saveSessionToken(t, s.id, s.country);
    req.healed = true;
    return next();
  } catch (e) { next(); }
});

/* الـmanifest لازم يترجع بنوع application/manifest+json عشان كروم يعتبره صالح */
app.get('/manifest.json', (req, res) => {
  res.type('application/manifest+json');
  res.set('cache-control', 'public, max-age=300');
  res.sendFile(require('path').join(__dirname, 'public', 'manifest.json'));
});

/* ---------- أمان أساسي ---------- */
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'geolocation=(), camera=(), microphone=(self)');
  res.setHeader('Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: blob:; media-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; " +
    "script-src 'self'; connect-src 'self' ws: wss:; frame-ancestors 'self'; base-uri 'self'");
  next();
});

/* ================= تقوية الأمان ================= */
/* 1) ترويسات أمان إضافية */
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(self), camera=(self)');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});

/* 2) حماية CSRF: نرفض أي طلب كتابة جاي من موقع تاني */
app.use((req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  const site = req.headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none') {
    return res.status(403).json({ ok: false, error: 'cross_site_blocked' });
  }
  const origin = req.headers.origin;
  if (origin) {
    try {
      const host = new URL(origin).host;
      if (host !== req.headers.host) return res.status(403).json({ ok: false, error: 'bad_origin' });
    } catch (_) { return res.status(403).json({ ok: false, error: 'bad_origin' }); }
  }
  next();
});

/* 3) توكن CSRF لكل جلسة (double submit) — بيتطلب في كل طلب كتابة بياخد token */
const csrfTokens = new Map();   // sid -> token
function csrfFor(sid) {
  if (!csrfTokens.has(sid)) csrfTokens.set(sid, crypto.randomBytes(16).toString('hex'));
  return csrfTokens.get(sid);
}
app.use((req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  if (req.path === '/api/session' || req.path.startsWith('/api/admin') || req.path === '/api/upload') return next();
  const sid = sidFromToken(req);
  if (!sid) return next();          // الراوت نفسه بيرد 401
  const sent = req.headers['x-ghareeb-csrf'] || (req.body && req.body.csrf);
  const want = csrfFor(sid);
  if (!sent || sent !== want) return res.status(403).json({ ok: false, error: 'bad_csrf' });
  next();
});

/* 4) حد طلبات لكل مسار (مفتاح: sid أو ip) */
const routeHits = new Map();
function rateLimit(name, max, windowMs) {
  return (req, res, next) => {
    const sid = sidFromToken(req);
    const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.ip || 'x';
    const key = name + ':' + (sid || ip);
    const now = Date.now();
    const rec = routeHits.get(key);
    if (!rec || now - rec.t > windowMs) { routeHits.set(key, { t: now, n: 1 }); return next(); }
    rec.n += 1;
    if (rec.n > max) return res.status(429).json({ ok: false, error: 'too_many_requests' });
    next();
  };
}
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of routeHits) if (now - v.t > 10 * 60 * 1000) routeHits.delete(k);
}, 60 * 1000).unref?.();

/* ---------- حد بسيط لعدد الطلبات ---------- */
const rlHits = new Map();
app.use('/api', (req, res, next) => {
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.ip || 'x';
  const now = Date.now();
  const win = 60 * 1000;
  const max = req.path.startsWith('/admin') ? 60 : 240;
  const rec = rlHits.get(ip);
  if (!rec || now - rec.t > win) { rlHits.set(ip, { t: now, n: 1 }); return next(); }
  rec.n += 1;
  if (rec.n > max) return res.status(429).json({ ok: false, error: 'too_many_requests' });
  next();
});
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of rlHits) if (now - v.t > 120000) rlHits.delete(k);
}, 60000).unref?.();

/* نسخة الأصول: بندخل hash في اسم app.js/style.css عشان أي تحديث يوصل فورًا ومفيش كاش قديم */
const fs = require('fs');
const ASSET_V = (() => {
  try {
    const h = crypto.createHash('md5');
    for (const f of ['app.js', 'style.css']) {
      try { h.update(fs.readFileSync(path.join(__dirname, 'public', f))); } catch (_) {}
    }
    return h.digest('hex').slice(0, 8);
  } catch (_) { return 'v1'; }
})();
app.get(['/', '/index.html'], (req, res, next) => {
  try {
    let html = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');
    html = html.replace('/app.js"', '/app.js?v=' + ASSET_V + '"').replace('/style.css"', '/style.css?v=' + ASSET_V + '"');
    res.set('cache-control', 'no-store, must-revalidate');
    res.type('html').send(html);
  } catch (e) { next(); }
});
app.use(express.static(path.join(__dirname, 'public'), { maxAge: 0 }));

const PORT = process.env.PORT || 3000;

/* ------------------------------------------------------------------ state */
const sessions = new Map();     // id -> session
const tokens = new Map();       // token -> session id
const queue = [];               // session ids waiting for a random match
const rooms = new Map();        // roomId -> room
const counters = { matches: 0, messages: 0, visitors: 0, startedAt: Date.now() };
const recentVisitors = [];      // آخر الزوار: { at, country, short }
let lastVisitorAt = 0;
const privateRooms = new Map(); // code -> {code, hostId, guestId, roomId, createdAt}
const reports = [];             // {id, at, byId, targetId, reason}
const banned = new Set();       // session ids banned by the admin
const adminTokens = new Set();  // live admin session tokens
const loginAttempts = new Map();// ip -> {count, resetAt}
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
// IPs بتاعة أدوات المراقبة/المتصفح السحابي: ممنوع تعمل جلسة أو تتحسب زائر
const TOOL_IPS = String(process.env.TOOL_IPS || '9.236.83.254')
  .split(',').map(x => x.trim()).filter(Boolean);

/* ---------------- إشعارات Web Push ---------------- */
const VAPID_PUBLIC = process.env.VAPID_PUBLIC_KEY || '';
const VAPID_PRIVATE = process.env.VAPID_PRIVATE_KEY || '';
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || 'https://ghareeb-chat.onrender.com';
let webpush = null;
let vapidPub = VAPID_PUBLIC;
let vapidMissAt = 0;

async function ensurePush() {
  if (webpush) return webpush;
  if (vapidMissAt && Date.now() - vapidMissAt < 30000) return null;   // بنعيد المحاولة كل 30 ثانية
  let pub = VAPID_PUBLIC, priv = VAPID_PRIVATE;
  if (!pub || !priv) {
    try {
      pub = await db.getSetting('vapid_public');
      priv = await db.getSetting('vapid_private');
    } catch (_) {}
  }
  if (!pub || !priv) { vapidMissAt = Date.now(); console.log('[push] disabled (no VAPID keys)'); return null; }
  try {
    webpush = require('web-push');
    webpush.setVapidDetails(VAPID_SUBJECT, pub, priv);
    vapidPub = pub;
    console.log('[push] enabled');
  } catch (e) { console.log('[push] init failed:', e.message); webpush = null; }
  return webpush;
}
ensurePush();

async function pushToAdmins(payload) {
  if (!(await ensurePush())) return { sent: 0, total: 0, results: [] };
  let subs = [];
  try { subs = await db.listPushSubs(); } catch (_) { return { sent: 0, total: 0, results: [] }; }
  const body = JSON.stringify({
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    ...payload
  });
  const options = { TTL: 3600, urgency: 'high' };
  let sent = 0;
  const results = [];
  for (const s of subs) {
    const sub = { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } };
    try {
      const r = await webpush.sendNotification(sub, body, options);
      sent += 1;
      results.push({ ok: true, status: r && r.statusCode });
      console.log('[push] sent', r && r.statusCode, String(s.endpoint).slice(0, 40));
    } catch (e) {
      const code = e && e.statusCode;
      results.push({ ok: false, status: code || null, body: String((e && (e.body || e.message)) || '').slice(0, 200) });
      console.log('[push] failed', code, String((e && (e.body || e.message)) || '').slice(0, 200));
      if (code === 404 || code === 410) { try { await db.removePushSub(s.endpoint); } catch (_) {} }
    }
  }
  return { sent, total: subs.length, results };
}

async function pushToUser(sid, payload) {
  if (!sid) return { sent: 0, total: 0 };
  if (!(await ensurePush())) return { sent: 0, total: 0 };
  let subs = [];
  try { subs = await db.listUserPushSubs(sid); } catch (_) { return { sent: 0, total: 0 }; }
  const body = JSON.stringify({ icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', ...payload });
  const options = { TTL: 3600, urgency: 'high' };
  let sent = 0;
  for (const s of subs) {
    const sub = { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } };
    try { await webpush.sendNotification(sub, body, options); sent += 1; }
    catch (e) {
      const code = e && e.statusCode;
      if (code === 404 || code === 410) { try { await db.removeUserPushSub(s.endpoint); } catch (_) {} }
    }
  }
  return { sent, total: subs.length };
}

const COUNTRIES = {
  EG: 'مصر', SA: 'السعودية', AE: 'الإمارات', KW: 'الكويت', QA: 'قطر', BH: 'البحرين',
  OM: 'عمان', JO: 'الأردن', MA: 'المغرب', DZ: 'الجزائر', TN: 'تونس', LY: 'ليبيا',
  SD: 'السودان', IQ: 'العراق', SY: 'سوريا', LB: 'لبنان', PS: 'فلسطين', YE: 'اليمن',
  US: 'أمريكا', GB: 'بريطانيا', DE: 'ألمانيا', FR: 'فرنسا', TR: 'تركيا', CA: 'كندا'
};

const WELCOME_CREDITS = 0;      // نفس الأصل: مطابقتين مجانيتين وبعدها بكردت
const FREE_MATCHES = 2;
const MATCH_COST = 5;
const INVITE_REWARD_INVITER = 10;
const INVITE_REWARD_INVITEE = 0;

const ICEBREAKERS = [
  'لو هتسافر بكرة لمكان واحد بس، تختار فين؟',
  'إيه أحلى حاجة حصلتلك الأسبوع ده؟',
  'لو معاك مليون جنيه دلوقتي، أول حاجة تعملها إيه؟',
  'إيه أكلة مش بتحبها خالص؟',
  'آخر فيلم أو مسلسل عجبك؟',
  'لو تسمع أغنية واحدة طول اليوم، هتكون إيه؟',
  'إيه أكتر حاجة بتضحكك؟',
  'لو تتعلم حاجة جديدة ببلاش، هتختار إيه؟',
  'إيه أحلى مكان زرته في مصر؟',
  'صباحك بيبدأ بكوباية إيه؟'
];

const FLAGS = {
  EG: '🇪🇬', SA: '🇸🇦', AE: '🇦🇪', KW: '🇰🇼', QA: '🇶🇦', BH: '🇧🇭', OM: '🇴🇲',
  JO: '🇯🇴', MA: '🇲🇦', DZ: '🇩🇿', TN: '🇹🇳', LY: '🇱🇾', SD: '🇸🇩', IQ: '🇮🇶',
  SY: '🇸🇾', LB: '🇱🇧', PS: '🇵🇸', YE: '🇾🇪', US: '🇺🇸', GB: '🇬🇧', DE: '🇩🇪',
  FR: '🇫🇷', TR: '🇹🇷', CA: '🇨🇦', IT: '🇮🇹', ES: '🇪🇸', NL: '🇳🇱', RU: '🇷🇺',
  IN: '🇮🇳', PK: '🇵🇰', NG: '🇳🇬', KE: '🇰🇪', BR: '🇧🇷', AU: '🇦🇺'
};

function flagOf(code) { return FLAGS[code] || '🌍'; }

const geoCache = new Map();   // ip -> country code

function isPrivateIp(ip) {
  if (!ip) return true;
  const v = ip.replace(/^::ffff:/, '');
  return /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|::1$|localhost$)/.test(v);
}

function clientIp(req) {
  const fwd = (req.headers['x-forwarded-for'] || '').toString().split(',')[0].trim();
  return fwd || req.socket.remoteAddress || '';
}

// best-effort country lookup, cached; falls back to EG
async function lookupCountry(ip) {
  if (isPrivateIp(ip)) return null;
  if (geoCache.has(ip)) return geoCache.get(ip);
  // returns {code, city} or null
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1200);
    const r = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}?fields=success,country_code,city`, { signal: ctrl.signal });
    clearTimeout(timer);
    const j = await r.json();
    const code = j && j.success && typeof j.country_code === 'string' ? j.country_code.toUpperCase() : null;
    if (code && /^[A-Z]{2}$/.test(code)) {
      geoCache.set(ip, { code, city: (j.city || '').toString().slice(0, 40) || null });
      return geoCache.get(ip);
    }
  } catch (_) {}
  return null;
}

function countryFromReq(req) {
  const raw = (req.headers['cf-ipcountry'] || req.headers['x-country'] || '').toString().toUpperCase();
  return /^[A-Z]{2}$/.test(raw) ? raw : 'EG';
}

function countryName(code) { return COUNTRIES[code] || code || 'مصر'; }

function newId() { return crypto.randomBytes(8).toString('hex'); }

function createSession(country, inviteCode) {
  const id = newId();
  const s = {
    id,
    token: crypto.randomBytes(16).toString('hex'),
    credits: WELCOME_CREDITS,
    freeMatches: FREE_MATCHES,
    city: null,
    gender: null,
    filter: 'any',
    country,
    passport: new Set(),
    blocked: new Set(),
    inviteCode: id.slice(0, 6).toUpperCase(),
    ws: null,
    roomId: null,
    queued: false,
    lastMsgAt: 0,
    createdAt: Date.now()
  };
  sessions.set(id, s);
  tokens.set(s.token, id);
  db.saveSessionToken(s.token, s.id, s.country);


  if (inviteCode) {
    const inviterId = [...sessions.values()].find(x => x.inviteCode === String(inviteCode).toUpperCase() && x.id !== id);
    if (inviterId) {
      inviterId.credits += INVITE_REWARD_INVITER;
      s.credits += INVITE_REWARD_INVITEE;
      s.invitedBy = inviterId.id;
      pushState(inviterId);
      if (inviterId.ws) send(inviterId.ws, { type: 'toast', text: 'حد دخل من رابطك — خدت +2 كردت' });
    }
  }
  return s;
}

function stateOf(s) {
  return {
    displayName: displayName(s),
    avatar: (s.profile && s.profile.avatar) || null,
    credits: s.credits,
    freeMatches: s.freeMatches,
    city: s.city,
    inviteCode: s.inviteCode,
    gender: s.gender,
    filter: s.filter,
    passport: [...s.passport].map(c => ({ code: c, name: countryName(c) })),
    country: s.country
  };
}

function pushState(s) {
  if (s && s.ws) send(s.ws, { type: 'state', state: stateOf(s) });
}

function displayName(s) {
  const p = s && s.profile;
  if (p && p.username && (p.privacy || 'public') !== 'anonymous') return p.username;
  return `غريب من ${countryName(s ? s.country : 'EG')}`;
}

const BOT_UA = /bot|crawler|spider|headless|puppeteer|playwright|selenium|phantom|preview|facebookexternalhit|googlebot|bingbot|yandex|baiduspider|slurp|duckduckbot|ahrefs|semrush|pingdom|uptime|monitor|python-requests|python-urllib|curl\/|wget\/|axios\/|node-fetch|go-http-client|java\/|okhttp|libwww|scrapy|httpclient/i;

function isBotUa(ua) {
  const v = String(ua || '');
  if (!v || v.length < 12) return true;      // من غير user-agent = مش متصفح
  return BOT_UA.test(v);
}

function onlineCount() {
  let n = 0;
  for (const s of sessions.values()) if (s.ws && !s.internal) n += 1;
  return n;
}

function queueCount() {
  let n = 0;
  for (const id of queue) { const s = sessions.get(id); if (s && !s.internal) n += 1; }
  return n;
}

function broadcastQueue() {
  const n = queue.length;
  for (const id of queue) {
    const s = sessions.get(id);
    if (s) send(s.ws, { type: 'queueCount', count: n, online: onlineCount() });
  }
}

function broadcastRooms() {
  const counts = {};
  for (const s of sessions.values()) {
    if (s.ws && s.community) counts[s.community] = (counts[s.community] || 0) + 1;
  }
  for (const s of sessions.values()) {
    if (s.ws) send(s.ws, { type: 'roomsOnline', counts });
  }
}

function broadcastOnline() {
  const n = onlineCount();
  for (const s of sessions.values()) if (s.ws) send(s.ws, { type: 'online', count: n });
}

function send(ws, obj) {
  if (ws && ws.readyState === 1) {
    try { ws.send(JSON.stringify(obj)); } catch (_) {}
  }
}

/* --------------------------------------------------------------- matching */
function compatible(a, b, relax) {
  if (!a || !b) return false;
  if (a.internal || b.internal) return false;   // الجلسات المخفية مبتتطابقش مع حد
  if (a.blocked.has(b.id) || b.blocked.has(a.id)) return false;
  if (relax) return true;   // استنى كتير ومفيش حد مناسب: بنطابق مع أي حد بدل ما يفضل واقف
  // فلتر النوع بيستبعد بس لو الطرف التاني محدّد نوعه فعلاً ومختلف.
  // لو مش محدّد، أو مفيش حد تاني خالص، منمنعش المطابقة.
  if (a.filter !== 'any' && b.gender && a.filter !== b.gender) return false;
  if (b.filter !== 'any' && a.gender && b.filter !== a.gender) return false;
  return true;
}

const RELAX_AFTER_MS = 12000;   // بعد 12 ثانية في الطابور بنخفف فلتر النوع

function waitingLongEnough(a, b) {
  const now = Date.now();
  return a.queuedAt && b.queuedAt && now - a.queuedAt > RELAX_AFTER_MS && now - b.queuedAt > RELAX_AFTER_MS;
}

function canAffordMatch(s) {
  return true;   // المطابقة مجانية وغير محدودة للجميع
}

function chargeMatch(s) {
  // مفيش خصم: الكردت بقى للدعوات بس ومش بيمنع أي مطابقة
  return;
}

function dequeue(id) {
  let i = queue.indexOf(id);
  while (i !== -1) { queue.splice(i, 1); i = queue.indexOf(id); }
  const s = sessions.get(id);
  if (s) s.queued = false;
}

function tryMatch() {
  // 1) تنظيف الطابور: أي جلسة مش موجودة، أو اتصالها مقفول، أو بقت في غرفة → تتشال
  for (let i = queue.length - 1; i >= 0; i--) {
    const s = sessions.get(queue[i]);
    const dead = !s || !s.ws || s.roomId;
    if (dead) {
      console.log('[queue-clean]', queue[i] ? queue[i].slice(0, 4) : '?', 'reason=' + (!s ? 'missing' : !s.ws ? 'no_socket' : 'in_room'));
      queue.splice(i, 1);
      if (s) s.queued = false;
    }
  }

  let matchedAny = false;
  outer:
  for (let i = 0; i < queue.length; i++) {
    const a = sessions.get(queue[i]);
    if (!a) { queue.splice(i, 1); i--; continue; }
    for (let j = i + 1; j < queue.length; j++) {
      const b = sessions.get(queue[j]);
      if (!b) { queue.splice(j, 1); j--; continue; }
      const relax = waitingLongEnough(a, b);
      if (!compatible(a, b, relax)) {
        console.log('[no-match]', a.id.slice(0, 4), `gender=${a.gender} filter=${a.filter}`, 'vs', b.id.slice(0, 4), `gender=${b.gender} filter=${b.filter}`,
          a.blocked.has(b.id) || b.blocked.has(a.id) ? 'reason=blocked' : 'reason=filter');
        continue;
      }
      if (relax) console.log('[match-relaxed]', a.id.slice(0, 4), b.id.slice(0, 4), 'filters off after wait');
      queue.splice(j, 1);
      queue.splice(i, 1);
      a.queued = false; b.queued = false;
      openRoom(a, b, 'random');
      matchedAny = true;
      break outer;
    }
  }
  if (matchedAny) return tryMatch();
}

function openRoom(a, b, kind) {
  chargeMatch(a); chargeMatch(b);
  counters.matches += 1;
  if (!a.internal && !b.internal) db.trackMatch(a.id, b.id, kind);
  const room = {
    id: newId(),
    kind,
    a: a.id,
    b: b.id,
    msgs: [],
    createdAt: Date.now()
  };
  rooms.set(room.id, room);
  console.log('[match]', a.id.slice(0,4), '+', b.id.slice(0,4), kind);
  a.roomId = room.id;
  b.roomId = room.id;
  a.passport.add(b.country);
  b.passport.add(a.country);

  // السؤال الافتتاحي اتشال بطلب من صاحب الموقع — الشات يبدأ فاضي
  const pair = [[a, b], [b, a]];
  for (const [self, other] of pair) {
    send(self.ws, {
      type: 'matched',
      roomId: room.id,
      selfId: self.id,
      partner: {
        name: displayName(other),
        country: other.country,
        countryName: countryName(other.country),
        flag: flagOf(other.country),
        city: other.city || null
      },
      history: room.msgs
    });
    pushState(self);
  }
  return room;
}

function endRoom(roomId, reason, notifyId) {
  const room = rooms.get(roomId);
  if (!room) return;
  rooms.delete(roomId);
  for (const id of [room.a, room.b]) {
    const s = sessions.get(id);
    if (!s) continue;
    if (s.roomId === roomId) s.roomId = null;
    if (notifyId && id !== notifyId) {
      send(s.ws, { type: 'partnerLeft', reason });
    }
  }
  for (const pr of privateRooms.values()) {
    if (pr.roomId === roomId) { pr.roomId = null; }
  }
}

const COMMUNITY_SEED = [
  { id: 'general', name: 'دردشة عامة', description: 'اتكلم في أي حاجة — من غير تسجيل ولا انضمام', icon: '💬' },
  { id: 'football', name: 'الكورة', description: 'ماتشات وتحليلات وأخبار الكورة', icon: '⚽' },
  { id: 'games', name: 'ترفيه وألعاب', description: 'أفلام ومسلسلات وألعاب', icon: '🎮' },
  { id: 'tech', name: 'تقنية', description: 'موبايلات وبرمجة وذكاء اصطناعي', icon: '💻' },
  { id: 'design', name: 'المونتاج والتصميم', description: 'مونتاج، فوتوشوب، وتصميم واجهات', icon: '🎬' }
];
const communityState = new Map();

/* الغرف اللي بيعملها المستخدمين بتتخزن في الداتابيز — بنحتفظ بالـids في الذاكرة عشان الفحص يفضل سريع */
const STICKERS = new Set(['tamam','khalas','yasaater','maleesh','teslam','bravo','kefaya','ahla','mabrouk','roo2','shokran','ya3ni']);
const customRoomIds = new Set();
async function refreshCustomRooms() {
  try {
    const rows = await db.listCommunities('');
    if (rows) { customRoomIds.clear(); rows.forEach(r => customRoomIds.add(r.id)); }
  } catch (_) {}
}
const memRooms = new Map();   // احتياطي لو الداتابيز مش متاحة (تطوير محلي)
function visibleFor(sid, bucket) {
  return bucket.msgs.filter(x => !(x.hiddenFor && x.hiddenFor.has(sid)));
}
function roomKnown(id) {
  return COMMUNITY_SEED.some(c => c.id === id) || customRoomIds.has(id) || memRooms.has(id);
}


function communityBucket(id) {
  if (!communityState.has(id)) communityState.set(id, { members: new Set(), msgs: [] });
  return communityState.get(id);
}

/* ------------------------------------------------------------------- http */
app.post('/api/session', async (req, res) => {
  const token = (req.body && req.body.token) || null;
  const invite = (req.body && req.body.invite) || null;
  const override = (req.body && req.body.country) || null;
  const ua = String(req.headers['user-agent'] || '');
  const controlCenter = /ABDE[-_ ]?MAHDY[-_ ]?CONTROL[-_ ]?CENTER/i.test(ua);
  const ipNow = clientIp(req) || '';
  if (TOOL_IPS.includes(ipNow)) {
    return res.status(403).json({ ok: false, error: 'no_session' });
  }
  const pageMarker = Boolean((req.body && req.body.page) || req.query.page || req.headers['x-ghareeb-page']);
  const browserLike = Boolean(req.headers['sec-fetch-mode'] || req.headers['sec-ch-ua']);
  // مفيش جلسة ولا عدّ زائر إلا لتحميل صفحة من متصفح حقيقي.
  // فحوصات /api/health والمراقبة والكراولرز والبوتات كلها بتترفض من غير جلسة.
  if (controlCenter || isBotUa(ua) || (!pageMarker && !browserLike)) {
    return res.status(403).json({ ok: false, error: 'no_session' });
  }
  let s = token && tokens.has(token) ? sessions.get(tokens.get(token)) : null;
  let created = false;
  if (!s) { s = createSession(countryFromReq(req), invite); created = true; if (invite) db.bumpInvite(String(invite).toUpperCase()).catch(() => {}); }
  s.ua = String(ua).slice(0, 200);
  s.ip = clientIp(req) || null;
  // هوية الجهاز: نفس المتصفح يرجع له نفس الملف بعد الخروج أو قفل المتصفح
  const device = (req.body && req.body.device) || req.query.device || null;
  if (device && /^[a-f0-9]{16,64}$/i.test(String(device))) {
    s.device = String(device);
    try {
      const prevSid = await db.bindDevice(s.device, s.id);
      if (!prevSid && created) {
        // أول مرة الجهاز يظهر: لو معاه توكن جلسة قديمة معروفة، نتبنى بروفايلها بدل ما يبدأ من الصفر
        const oldTok = String((req.body && req.body.token) || req.query.token || '');
        if (/^[a-f0-9]{16,64}$/i.test(oldTok)) {
          try {
            const row = await db.getSessionByToken(oldTok);
            if (row && row.sid && row.sid !== s.id) await db.adoptProfile(row.sid, s.id);
          } catch (_) {}
        }
      }
      try {
        const prof = await db.getProfile(s.id);
        if (prof) s.profile = prof;
      } catch (_) {}
    } catch (_) {}
  }
  const isTest = Boolean((req.body && req.body.test) || req.query.test || req.headers['x-ghareeb-test']);
  const fromAdminBrowser = Boolean(adminToken(req));
  const agentFlag = Boolean(req.headers['x-ghareeb-agent'] || req.query.agent);
  // جلسات الاختبار بس هي اللي بتتستبعد. فتح لوحة الإدارة في نفس المتصفح مينفعش يخفّي صاحب الموقع من العدادات.
  // الاستبعاد للجلسات المعلّمة TEST صراحة أو أدوات الوكيل بس.
  // جلسة صاحب الموقع (حتى لو فاتح لوحة الإدارة في نفس المتصفح) زائر عادي تمامًا.
  if (isTest || agentFlag) { s.internal = true; s.testFlag = true; }
  else { s.internal = false; s.testFlag = false; }
  if (created && !s.internal) {
    counters.visitors += 1;
    lastVisitorAt = Date.now();
    recentVisitors.push({ at: lastVisitorAt, country: s.country || '??', short: s.id.slice(0, 6) });
    if (!fromAdminBrowser) {
      pushToAdmins({
        title: 'زائر جديد دخل الموقع',
        body: `زائر جديد دخل الآن (${s.country || '??'})`,
        url: '/admin'
      }).catch(() => {});
    }
    while (recentVisitors.length > 100) recentVisitors.shift();
    db.trackVisitor(s.id, s.country);
  }
  if (created) {
    if (override && /^[A-Za-z]{2}$/.test(override)) {
      s.country = override.toUpperCase();
    } else if (s.country === 'EG') {
      lookupCountry(clientIp(req)).then(geo => {
        if (!geo || !sessions.has(s.id)) return;
        s.country = geo.code || s.country;
        s.city = geo.city || null;
        pushState(s);
      });
    }
  }
  res.json({ token: s.token, csrf: csrfFor(s.id), state: stateOf(s) });
});

app.get('/api/session', (req, res) => {
  const s = req.query.token ? sessions.get(tokens.get(req.query.token)) : null;
  if (!s) return res.status(404).json({ error: 'unknown_session' });
  res.json({ token: s.token, state: stateOf(s) });
});

function validToken(t) {
  return typeof t === 'string' && /^[a-f0-9]{16,64}$/i.test(t);
}

function sidFromToken(req) {
  const cands = [
    (req.body && req.body.token),
    (req.query && req.query.token),
    req.headers['x-ghareeb-token'],
    req.headers['x-ghareeb-session']
  ];
  for (const c of cands) { if (validToken(c) && tokens.has(c)) return tokens.get(c); }
  return null;
}

/* ---------------- غرف صوتية (WebRTC signaling) ---------------- */
const voiceRooms = new Map();   // communityId -> { host, members:Set, requests:Set, muted:Map }

function sessionDisplayName(s) {
  if (!s) return 'غريب';
  const prof = s.profile || {};
  return prof.username && (prof.privacy || 'public') !== 'anonymous' ? prof.username : `غريب من ${countryName(s.country)}`;
}

function voiceRoom(id, create) {
  let r = voiceRooms.get(id);
  if (!r && create) {
    r = { host: null, members: new Set(), requests: new Set(), muted: new Map() };
    voiceRooms.set(id, r);
  }
  return r || null;
}

function voicePeers(id) {
  const r = voiceRoom(id, false);
  if (!r) return [];
  return [...r.members].filter(sid => sessions.has(sid)).map(sid => ({
    sid, name: sessionDisplayName(sessions.get(sid)), muted: Boolean(r.muted.get(sid))
  }));
}

function voicePayload(id) {
  const r = voiceRoom(id, false);
  return {
    type: 'voiceState',
    id,
    host: r ? r.host : null,
    peers: voicePeers(id),
    requests: r ? [...r.requests].filter(sid => sessions.has(sid)).map(sid => ({ sid, name: sessionDisplayName(sessions.get(sid)) })) : []
  };
}

function broadcastVoice(id) {
  const payload = voicePayload(id);
  const r = voiceRoom(id, false);
  for (const s of sessions.values()) {
    if (!s.ws) continue;
    if (s.community === id || (r && r.members.has(s.id))) send(s.ws, payload);
  }
}

function communityOnlineCount(id) {
  let n = 0;
  for (const s of sessions.values()) if (s.ws && s.community === id) n += 1;
  return n;
}

function communityWho(id, limit = 3) {
  const names = [];
  for (const s of sessions.values()) {
    if (s.ws && s.community === id) names.push(sessionDisplayName(s));
    if (names.length >= limit) break;
  }
  return names;
}

app.get('/api/communities', async (req, res) => {
  const sid = sidFromToken(req) || '';
  res.set('cache-control', 'no-store');
  const fromDb = await db.listCommunities(sid);
  if (fromDb) {
    const rows = fromDb.filter(c => c.id !== 'design').map(c => ({
      id: c.id, name: c.name, description: c.description, icon: c.icon, cover: c.cover || null, privacy: c.privacy || 'open',
      members: Number(c.members), joined: Boolean(c.joined),
      online: communityOnlineCount(c.id),
      who: communityWho(c.id),
      owner: c.owner || null
    })).sort((a, b) => (b.online - a.online) || (b.members - a.members));
    for (const r of memRooms.values()) rows.push({ ...r, online: communityOnlineCount(r.id), who: communityWho(r.id) });
    return res.json({ ok: true, persistent: true, communities: rows });
  }
  const seedRows = COMMUNITY_SEED.filter(c => c.id !== 'design').map(c => {
    const b = communityBucket(c.id);
    return { ...c, members: b.members.size, joined: b.members.has(sid), online: communityOnlineCount(c.id), who: communityWho(c.id) };
  });
  for (const r of memRooms.values()) seedRows.push({ ...r, online: communityOnlineCount(r.id), who: communityWho(r.id) });
  res.json({ ok: true, persistent: false, communities: seedRows });
});

app.post('/api/communities/:id/request', rateLimit('commjoin', 20, 600000), async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  const id = String(req.params.id || '');
  if (!roomKnown(id)) return res.status(404).json({ ok: false, error: 'not_found' });
  const info = await db.communityInfo(id);
  if (info && info.privacy === 'approval') {
    await db.requestJoin(id, sid);
    if (info.owner) await db.addNotification(info.owner, 'join_request', 'فيه طلب انضمام لمجتمعك', '/', sid);
    return res.json({ ok: true, requested: true });
  }
  const members = await db.joinCommunity(id, sid);
  res.json({ ok: true, joined: true, members: members == null ? 0 : Number(members) });
});

app.get('/api/communities/:id/requests', async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  const id = String(req.params.id || '');
  const info = await db.communityInfo(id);
  if (!info || info.owner !== sid) return res.status(403).json({ ok: false, error: 'forbidden' });
  res.json({ ok: true, requests: (await db.listRequests(id)) || [] });
});

app.post('/api/communities/:id/approve', async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  const id = String(req.params.id || '');
  const info = await db.communityInfo(id);
  if (!info || info.owner !== sid) return res.status(403).json({ ok: false, error: 'forbidden' });
  const target = String((req.body && req.body.sid) || '');
  if (!target) return res.status(400).json({ ok: false, error: 'bad_sid' });
  const members = await db.approveRequest(id, target);
  await db.addNotification(target, 'join_approved', 'تم قبول انضمامك لمجتمع ' + (info.name || ''), '/', sid);
  res.json({ ok: true, members: members == null ? 0 : Number(members) });
});

app.post('/api/communities/join', async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ error: 'no_session' });
  const id = String((req.body && req.body.id) || '');
  if (!roomKnown(id)) return res.status(400).json({ error: 'bad_community' });
  const bucket = communityBucket(id);
  bucket.members.add(sid);
  const members = await db.joinCommunity(id, sid);
  res.json({ ok: true, members: members == null ? bucket.members.size : Number(members) });
});

app.post('/api/communities/create', rateLimit('commcreate', 5, 3600000), async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  const name = String((req.body && req.body.name) || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  const desc = String((req.body && req.body.description) || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  const icon = String((req.body && req.body.icon) || '💬').trim().slice(0, 8) || '💬';
  const privacy = (req.body && req.body.privacy) === 'approval' ? 'approval' : 'open';
  if (name.length < 2) return res.status(400).json({ ok: false, error: 'bad_name' });
  const existing = await db.listCommunities(sid);
  const owned = (existing || []).filter(c => c.owner === sid).length;
  if (owned >= 5) return res.status(400).json({ ok: false, error: 'too_many' });
  const dup = (existing || []).some(c => String(c.name || '').trim() === name);
  if (dup) return res.status(400).json({ ok: false, error: 'dup_name' });
  const id = 'u-' + crypto.randomBytes(5).toString('hex');
  const okCreate = await db.createCommunity(id, name, desc || 'غرفة من المستخدمين', icon, sid, privacy);
  if (!okCreate) {
    if (db.isReady()) return res.status(500).json({ ok: false, error: 'db' });
    memRooms.set(id, { id, name, description: desc || 'غرفة من المستخدمين', icon, owner: sid, members: 0, joined: false });
  }
  customRoomIds.add(id);
  refreshCustomRooms();
  const row = { id, name, description: desc || 'غرفة من المستخدمين', icon, members: 0, joined: false, online: 0, who: [], owner: sid };
  res.json({ ok: true, community: row });
});

/* ================= المنشورات ================= */
const BAD_WORDS = ['كلب','حمار','غبي','تافه','حقير','قذر','شرموط','خرا','زبالة','حقيرة','وسخ','قذرة','غبية'];
const SPAM_PATTERNS = [/(https?:\/\/\S+){3,}/i, /(.)\1{12,}/, /(?:\+?\d[\d\s-]{8,}){2,}/];

/* فلتر محتوى: كلمات + تكرار حروف + سبام روابط/أرقام + حروف كابيتال زايدة */
function moderate(text) {
  const raw = String(text || '');
  const t = raw.toLowerCase();
  const reasons = [];
  const word = BAD_WORDS.find(w => t.includes(w));
  if (word) reasons.push('word:' + word);
  if (SPAM_PATTERNS.some(re => re.test(raw))) reasons.push('spam');
  const letters = raw.replace(/[^A-Za-z]/g, '');
  if (letters.length > 12 && letters.replace(/[^A-Z]/g, '').length / letters.length > 0.8) reasons.push('caps');
  if (raw.length > 0 && raw.replace(/\s/g, '').length / raw.length > 0.9 && raw.length > 200) reasons.push('wall');
  return reasons.length ? reasons.join(',') : null;
}

app.get('/api/posts', async (req, res) => {
  const sid = sidFromToken(req) || '';
  res.set('cache-control', 'no-store');
  let rows = await db.listPosts(sid, Math.min(Number(req.query.limit) || 20, 50), req.query.community || null, req.query.user ? String(req.query.user).slice(0, 64) : null);
  rows = rows || [];
  if (req.query.mine && sid) rows = rows.filter(x => x.sid === sid);
  res.json({ ok: true, posts: rows });
});

app.post('/api/posts', rateLimit('post', 10, 60000), async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  const body = String((req.body && req.body.body) || '').trim().slice(0, 2000);
  const image = (req.body && req.body.image) ? String(req.body.image).slice(0, 64) : null;
  const community = (req.body && req.body.community) ? String(req.body.community).slice(0, 40) : null;
  if (!body && !image) return res.status(400).json({ ok: false, error: 'empty' });
  const bad = await checkContent(body, sid, 'post');
  if (bad) return res.status(400).json({ ok: false, error: 'moderated' });
  const row = await db.createPost(sid, body, image, community);
  if (!row) return res.status(500).json({ ok: false, error: 'db' });
  const pts = await db.addPoints(sid, 10, 'post');
  await db.grantBadges(sid, pts);
  res.json({ ok: true, post: row, points: pts });
});

app.post('/api/posts/:id/like', rateLimit('like', 60, 60000), async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ ok: false, error: 'bad_id' });
  const r = await db.toggleLike(id, sid);
  if (r.liked && r.owner && r.owner !== sid) {
    await db.addNotification(r.owner, 'like', 'حد عمل إعجاب بمنشورك', '/', sid);
    await db.addPoints(r.owner, 2, 'like');
    pushToUser(r.owner, { title: 'غريب', body: 'حد عمل إعجاب بمنشورك', url: '/' }).catch(() => {});
  }
  res.json({ ok: true, liked: r.liked });
});

app.post('/api/posts/:id/save', rateLimit('save', 60, 60000), async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  const r = await db.toggleSave(Number(req.params.id), sid);
  res.json({ ok: true, saved: r.saved });
});

app.get('/api/posts/:id/comments', async (req, res) => {
  const rows = await db.listComments(Number(req.params.id));
  res.set('cache-control', 'no-store');
  res.json({ ok: true, comments: rows || [] });
});

app.post('/api/posts/:id/comments', rateLimit('comment', 20, 60000), async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  const body = String((req.body && req.body.body) || '').trim().slice(0, 600);
  if (!body) return res.status(400).json({ ok: false, error: 'empty' });
  const bad = await checkContent(body, sid, 'comment');
  if (bad) return res.status(400).json({ ok: false, error: 'moderated' });
  const r = await db.addComment(Number(req.params.id), sid, body);
  if (r.owner && r.owner !== sid) {
    await db.addNotification(r.owner, 'comment', 'حد علّق على منشورك', '/', sid);
    await db.addPoints(r.owner, 3, 'comment');
    pushToUser(r.owner, { title: 'غريب', body: 'حد علّق على منشورك', url: '/' }).catch(() => {});
  }
  await db.addPoints(sid, 5, 'comment');
  res.json({ ok: true, comment: r.row });
});

app.delete('/api/posts/:id', async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  const okDel = await db.deletePost(Number(req.params.id), sid);
  res.json({ ok: okDel });
});

/* ================= الإشعارات ================= */
app.get('/api/notifications', async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  res.set('cache-control', 'no-store');
  const rows = await db.listNotifications(sid, 30);
  const unread = await db.unreadCount(sid);
  res.json({ ok: true, notifications: rows || [], unread });
});

app.post('/api/notifications/read', async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  await db.markNotifications(sid, req.body && req.body.id ? Number(req.body.id) : null);
  res.json({ ok: true });
});

app.delete('/api/notifications/:id', async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  await db.deleteNotification(sid, Number(req.params.id));
  res.json({ ok: true });
});

/* ================= النقاط والمتصدرين ================= */
app.get('/api/users/:sid', async (req, res) => {
  const sid = String(req.params.sid || '').slice(0, 64);
  if (!sid) return res.status(400).json({ ok: false, error: 'bad_sid' });
  res.set('cache-control', 'no-store');
  const prof = (await db.getPublicProfile(sid)) || {};
  const points = (await db.totalPoints(sid)) || 0;
  const badges = (await db.userBadges(sid)) || [];
  const level = points >= 2000 ? 'أسطورة' : points >= 500 ? 'خبير' : points >= 100 ? 'نشط' : 'مبتدئ';
  const posts = (await db.listPosts(sidFromToken(req) || '', 50, null, sid)) || [];
  res.json({
    ok: true,
    profile: {
      sid,
      username: prof.username || null,
      bio: prof.bio || null,
      avatar: prof.avatar || null,
      cover: prof.cover || null,
      verified: Boolean(prof.verified)
    },
    points, level, badges, posts
  });
});

app.get('/api/me/points', async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  const points = await db.totalPoints(sid);
  await db.grantBadges(sid, points);
  const badges = await db.userBadges(sid);
  const level = points >= 2000 ? 'أسطورة' : points >= 500 ? 'خبير' : points >= 100 ? 'نشط' : 'مبتدئ';
  res.json({ ok: true, points, level, badges: badges || [] });
});

app.get('/api/leaderboard', async (req, res) => {
  const period = String(req.query.period || 'all');
  const days = period === 'week' ? 7 : period === 'month' ? 30 : null;
  const rows = await db.leaderboard(10, days);
  res.set('cache-control', 'no-store');
  res.json({ ok: true, period, top: rows || [] });
});

/* ================= الفعاليات ================= */
app.get('/api/events', async (req, res) => {
  res.set('cache-control', 'no-store');
  res.json({ ok: true, events: (await db.listEvents(20)) || [] });
});

app.post('/api/events', rateLimit('eventcreate', 10, 3600000), async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  const title = String((req.body && req.body.title) || '').trim().slice(0, 120);
  if (title.length < 3) return res.status(400).json({ ok: false, error: 'bad_title' });
  const row = await db.createEvent(title, (req.body && req.body.body) || '', (req.body && req.body.image) || null, (req.body && req.body.startsAt) || null, sid);
  res.json({ ok: Boolean(row), event: row });
});

app.post('/api/events/:id/join', rateLimit('eventjoin', 30, 600000), async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  const r = await db.toggleEventMember(Number(req.params.id), sid);
  res.json({ ok: true, joined: r.joined });
});

/* ================= إدارة موسّعة ================= */
app.get('/api/admin/social', requireAdmin, async (req, res) => {
  const posts = await db.listPosts('', 30, null);
  const events = await db.listEvents(20);
  res.json({ ok: true, posts: posts || [], events: events || [] });
});

app.post('/api/admin/post-delete', requireAdmin, async (req, res) => {
  const id = Number(req.body && req.body.id);
  const owner = await db.listPosts('', 500, null);
  const row = (owner || []).find(p => Number(p.id) === id);
  const okDel = row ? await db.deletePost(id, row.sid) : false;
  res.json({ ok: okDel });
});

app.post('/api/admin/event-create', requireAdmin, async (req, res) => {
  const title = String((req.body && req.body.title) || '').trim().slice(0, 120);
  if (title.length < 3) return res.status(400).json({ ok: false, error: 'bad_title' });
  const row = await db.createEvent(title, (req.body && req.body.body) || '', null, (req.body && req.body.startsAt) || null, 'admin');
  res.json({ ok: Boolean(row), event: row });
});

/* ================= موديل مراقبة المحتوى (اختياري) ================= */
/* الفلتر المحلي بيشتغل دايمًا. لو فيه OPENAI_API_KEY في البيئة، الرسالة اللي عدّت
   الفلتر المحلي بتتبعت لـOpenAI Moderation (مجاني) للتأكد. لو أي حاجة فشلت → بنسيبها تعدي (fail open). */
const AI_MOD = {
  key: process.env.OPENAI_API_KEY || '',
  url: 'https://api.openai.com/v1/moderations',
  model: process.env.OPENAI_MODERATION_MODEL || 'omni-moderation-latest',
  timeoutMs: Number(process.env.OPENAI_MODERATION_TIMEOUT_MS || 1500),
  cache: new Map()   // hash -> { flagged, categories, at }
};

function aiModerationEnabled() { return Boolean(AI_MOD.key); }

async function aiModerate(text) {
  const t = String(text || '').trim();
  if (!aiModerationEnabled() || t.length < 3) return null;
  const key = crypto.createHash('sha256').update(t).digest('hex').slice(0, 32);
  const hit = AI_MOD.cache.get(key);
  if (hit && Date.now() - hit.at < 10 * 60 * 1000) return hit;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), AI_MOD.timeoutMs);
  try {
    const r = await fetch(AI_MOD.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + AI_MOD.key },
      body: JSON.stringify({ model: AI_MOD.model, input: t.slice(0, 2000) }),
      signal: ctrl.signal
    });
    clearTimeout(timer);
    if (!r.ok) return null;                 // fail open
    const d = await r.json();
    const res = d && d.results && d.results[0];
    if (!res) return null;
    const categories = Object.keys(res.categories || {}).filter(k => res.categories[k]);
    const out = { flagged: Boolean(res.flagged), categories, at: Date.now() };
    AI_MOD.cache.set(key, out);
    if (AI_MOD.cache.size > 500) AI_MOD.cache.delete(AI_MOD.cache.keys().next().value);
    return out;
  } catch (_) {
    clearTimeout(timer);
    return null;                            // fail open على أي خطأ/تايم أوت
  }
}

/* بيرجع سبب الرفض أو null. المحلي الأول، وبعدين الموديل لو متاح. */
async function checkContent(text, sid, kind) {
  const local = moderate(text);
  if (local) {
    await db.logModeration(sid, 'blocked_' + kind, text, 'local:' + local);
    return 'moderated';
  }
  const ai = await aiModerate(text);
  if (ai && ai.flagged) {
    await db.logModeration(sid, 'blocked_' + kind, '', 'ai:' + ai.categories.slice(0, 4).join('|'));
    return 'moderated';
  }
  return null;
}

/* ================= مركز المساعدة ================= */
app.get('/api/help/tickets', async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  res.json({ ok: true, tickets: (await db.listTickets(sid)) || [] });
});

app.post('/api/help/tickets', rateLimit('ticket', 5, 3600000), async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  const subject = String((req.body && req.body.subject) || '').trim().slice(0, 200);
  const body = String((req.body && req.body.body) || '').trim().slice(0, 2000);
  if (subject.length < 3 || body.length < 5) return res.status(400).json({ ok: false, error: 'bad_ticket' });
  const row = await db.createTicket(sid, subject, body);
  res.json({ ok: Boolean(row), ticket: row });
});

app.get('/api/admin/deleted-posts', requireAdmin, async (req, res) => {
  try { res.json({ ok: true, posts: (await db.listDeletedPosts(30)) || [] }); }
  catch (e) { res.status(500).json({ ok: false, error: 'db' }); }
});

app.post('/api/admin/post-restore', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.body && req.body.id);
    if (!id) return res.status(400).json({ ok: false, error: 'bad_id' });
    const done = await db.restorePost(id);
    res.json({ ok: done });
  } catch (e) { res.status(500).json({ ok: false, error: 'db' }); }
});

app.get('/api/admin/analytics', requireAdmin, async (req, res) => {
  try {
    const t = await db.totals();
    const summary = await db.analyticsSummary();
    res.json({ ok: true, summary, totals: t || { visitors: counters.visitors, matches: counters.matches, messages: counters.messages } });
  } catch (e) { console.log('[analytics]', e.message); res.status(500).json({ ok: false, error: 'analytics' }); }
});

app.get('/api/admin/activity', requireAdmin, async (req, res) => {
  try {
    const mods = (await db.moderationLog(50)) || [];
    const recentReports = reports.slice(-50).reverse();
    res.json({ ok: true, moderation: mods, reports: recentReports });
  } catch (e) { console.log('[activity]', e.message); res.status(500).json({ ok: false, error: 'activity' }); }
});

app.get('/api/admin/system', requireAdmin, async (req, res) => {
  const mem = process.memoryUsage();
  res.json({
    ok: true,
    uptimeSec: Math.round(process.uptime()),
    rssMB: Math.round(mem.rss / 1048576),
    heapMB: Math.round(mem.heapUsed / 1048576),
    node: process.version,
    dbReady: db.isReady(),
    aiModeration: aiModerationEnabled(),
    sessions: sessions.size,
    online: [...sessions.values()].filter(x => x.ws).length,
    queue: queue.length,
    rooms: rooms.size,
    wsClients: wss ? wss.clients.size : 0
  });
});

app.get('/api/admin/tickets', requireAdmin, async (req, res) => {
  res.json({ ok: true, tickets: (await db.allTickets()) || [] });
});

/* ================= الدعوات ================= */
app.get('/api/invites/me', async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  const s = sessions.get(sid);
  const code = (s && s.inviteCode) || String(sid).slice(0, 6).toUpperCase();
  const info = await db.ensureInvite(sid, code);
  res.json({ ok: true, code: info.code, uses: info.uses, link: '/?invite=' + info.code });
});

/* ================= غلاف المجتمع ================= */
app.post('/api/communities/:id/cover', rateLimit('cover', 10, 3600000), async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  const id = String(req.params.id || '');
  const info = (await db.communityInfo(id)) || memRooms.get(id) || null;
  if (!info) return res.status(404).json({ ok: false, error: 'not_found' });
  if (info.owner !== sid) return res.status(403).json({ ok: false, error: 'forbidden' });
  const cover = String((req.body && req.body.cover) || '').slice(0, 64);
  if (!cover) return res.status(400).json({ ok: false, error: 'bad_cover' });
  let done = await db.setCommunityCover(id, sid, cover);
  const local = memRooms.get(id);
  if (local) { local.cover = cover; done = true; }
  res.json({ ok: Boolean(done) });
});

/* ================= البحث ================= */
app.get('/api/search', async (req, res) => {
  const term = String(req.query.q || '').trim();
  if (term.length < 2) return res.json({ ok: true, posts: [], people: [], communities: [] });
  const r = await db.searchAll(term, 10);
  res.set('cache-control', 'no-store');
  res.json({ ok: true, ...r });
});

/* ---------------- محادثات محفوظة ---------------- */
/* ---------------- حظر وإبلاغ ---------------- */
app.post('/api/block', async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  const target = String((req.body && req.body.target) || '');
  if (!target || target === sid) return res.status(400).json({ ok: false, error: 'bad_target' });
  const s = sessions.get(sid);
  if (s) s.blocked.add(target);
  await db.addBlock(sid, target);
  res.json({ ok: true });
});

app.post('/api/profile/avatar', rateLimit('avatar', 10, 600000), async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  const image = String((req.body && req.body.image) || '').slice(0, 64);
  if (!image) return res.status(400).json({ ok: false, error: 'bad_image' });
  await db.setProfileMedia(sid, 'avatar', 'img:' + image);
  const s = sessions.get(sid);
  if (s) { s.profile = s.profile || {}; s.profile.avatar = 'img:' + image; }
  res.json({ ok: true, avatar: 'img:' + image });
});

app.post('/api/profile/cover', rateLimit('coverimg', 10, 600000), async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  const image = String((req.body && req.body.image) || '').slice(0, 64);
  if (!image) return res.status(400).json({ ok: false, error: 'bad_image' });
  await db.setProfileMedia(sid, 'cover', image);
  const s = sessions.get(sid);
  if (s) { s.profile = s.profile || {}; s.profile.cover = image; }
  res.json({ ok: true, cover: image });
});

app.post('/api/report', async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  const target = String((req.body && req.body.target) || '');
  const reason = String((req.body && req.body.reason) || 'بلاغ').slice(0, 120);
  if (!target) return res.status(400).json({ ok: false, error: 'bad_target' });
  await db.addReport(sid, target, reason);
  reports.push({ id: crypto.randomBytes(4).toString('hex'), at: Date.now(), byId: sid, targetId: target, reason });
  console.log('[report]', sid.slice(0, 6), '->', target.slice(0, 6), reason);
  res.json({ ok: true });
});

/* ---------------- الصور ---------------- */
app.post('/api/upload', rateLimit('upload', 30, 60000), async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  const dataUrl = String((req.body && req.body.dataUrl) || '');
  const m = dataUrl.match(/^data:((image\/(png|jpeg|webp))|(audio\/(webm|mp4|mpeg|ogg)));base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return res.status(400).json({ ok: false, error: 'bad_media' });
  const mime = m[1];
  const buf = Buffer.from(m[6], 'base64');
  const limit = mime.startsWith('audio/') ? 3 * 1024 * 1024 : 3 * 1024 * 1024;
  if (buf.length > limit) return res.status(413).json({ ok: false, error: 'too_big' });
  const id = crypto.randomBytes(9).toString('hex');
  const okSave = await db.saveMedia(id, mime, buf);
  if (!okSave) memMedia.set(id, { mime, bytes: buf });   // احتياطي لو الداتابيز مش متاحة
  res.json({ ok: true, id, url: '/media/' + id });
});

const memMedia = new Map();

app.get('/media/:id', async (req, res) => {
  const mid = String(req.params.id || '');
  let row = await db.getMedia(mid);
  if (!row && memMedia.has(mid)) { const v = memMedia.get(mid); row = { mime: v.mime, bytes: v.bytes }; }
  if (!row) return res.status(404).end();
  res.set('content-type', row.mime);
  res.set('cache-control', 'public, max-age=31536000, immutable');
  res.send(Buffer.from(row.bytes));
});

app.get('/api/chats', async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  const list = await db.dmList(sid);
  res.set('cache-control', 'no-store');
  res.json({
    ok: true,
    chats: (list || []).map(c => {
      const other = sessions.get(c.partner);
      return {
        partner: c.partner,
        name: other ? sessionDisplayName(other) : 'غريب',
        online: Boolean(other && other.ws),
        last: String(c.last || '').slice(0, 120),
        at: c.at,
        unread: c.unread
      };
    })
  });
});

app.get('/api/chats/:partner/messages', async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  const rows = await db.dmHistory(sid, req.params.partner, 60);
  await db.dmMarkRead(sid, req.params.partner);
  const other = sessions.get(req.params.partner);
  res.set('cache-control', 'no-store');
  res.json({
    ok: true,
    partner: req.params.partner,
    name: other ? sessionDisplayName(other) : 'غريب',
    online: Boolean(other && other.ws),
    messages: (rows || []).map(r => ({ id: r.id, text: r.body, mine: r.sid_from === sid, at: r.created_at }))
  });
});

app.post('/api/chats/:partner/send', async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  const text = String((req.body && req.body.text) || '').replace(/\s+/g, ' ').trim().slice(0, 1000);
  if (!text) return res.status(400).json({ ok: false, error: 'empty' });
  const partner = String(req.params.partner || '');
  if (!partner || partner === sid) return res.status(400).json({ ok: false, error: 'bad_partner' });
  const row = await db.dmAdd(sid, partner, text, null);
  const other = sessions.get(partner);
  if (other && other.ws) send(other.ws, { type: 'dm', from: sid, name: sessionDisplayName(sessions.get(sid)), text, at: row ? row.created_at : new Date().toISOString() });
  res.json({ ok: true, at: row ? row.created_at : null });
});

app.post('/api/chats/:partner/read', async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  await db.dmMarkRead(sid, req.params.partner);
  res.json({ ok: true });
});

app.delete('/api/chats/:partner', async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  await db.dmHide(sid, req.params.partner);
  res.json({ ok: true });
});

app.get('/api/profile', async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ error: 'no_session' });
  const s = sessions.get(sid);
  const fromDb = await db.getProfile(sid);
  res.set('cache-control', 'no-store');
  // الداتابيز هي مصدر الحقيقة. الجلسة بتستخدم بس لو الداتابيز مش راجعة (مش متاحة أو وقعت)
  const base = fromDb || (s && s.profile) || null;
  if (fromDb && s) s.profile = Object.assign({}, s.profile || {}, fromDb);
  res.json({ ok: true, profile: base && Object.keys(base).length ? base : null, source: fromDb ? 'db' : (s && s.profile ? 'session' : 'none') });
});

app.post('/api/profile', async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ error: 'no_session' });
  const s = sessions.get(sid);
  const clean = v => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, '').trim();
  const username = clean(req.body && req.body.username).slice(0, 24);
  const bio = clean(req.body && req.body.bio).slice(0, 160);
  const interests = clean(req.body && req.body.interests).slice(0, 120);
  const avatarIn = clean(req.body && req.body.avatar).slice(0, 40);
  const prevProf = (await db.getProfile(sid)) || {};
  const avatar = avatarIn || prevProf.avatar || '';
  const privacy = (req.body && req.body.privacy) === 'anonymous' ? 'anonymous' : 'public';
  if (username && !/^[\p{L}\p{N} _.-]{2,24}$/u.test(username)) {
    return res.status(400).json({ error: 'bad_username', text: 'الاسم لازم حروف أو أرقام من غير رموز غريبة' });
  }
  const profile = { username, bio, interests, avatar, privacy };
  if (s) s.profile = profile;
  const saved = await db.saveProfile(sid, profile);
  if (!saved && db.isReady()) {
    if (s) s.profile = Object.assign({}, s.profile || {}, profile);
    return res.status(503).json({ ok: false, error: 'not_saved', text: 'الملف ما اتحفظش في الداتابيز — جرب تاني', profile });
  }
  const out = saved || profile;
  if (s) s.profile = Object.assign({}, s.profile || {}, out);
  if (s && s.device) { try { await db.bindDevice(s.device, s.id); } catch (_) {} }
  res.json({ ok: true, profile: out, persistent: Boolean(saved) });
});

app.get('/api/stats', async (req, res) => {
  res.set('cache-control', 'no-store');
  const t = await db.totals();
  res.json({
    online: onlineCount(),
    queue: queueCount(),
    persistent: Boolean(t),
    visitors: t ? Number(t.visitors) : counters.visitors,   // visitors total
    matches: t ? Number(t.matches) : counters.matches,
    messages: t ? Number(t.messages) : counters.messages,
    visitors24h: t ? Number(t.visitors_24h) : null,
    matches24h: t ? Number(t.matches_24h) : null,
    sinceSec: Math.round((Date.now() - counters.startedAt) / 1000)
  });
});

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    uptimeSec: Math.round(process.uptime()),
    sessions: sessions.size,
    online: [...sessions.values()].filter(s => s.ws).length,
    queue: queue.length,
    rooms: rooms.size,
    reports: reports.length
  });
});

app.get('/api/private/:code', (req, res) => {
  const pr = privateRooms.get(String(req.params.code).toUpperCase());
  if (!pr) return res.status(404).json({ ok: false, error: 'not_found' });
  res.json({ ok: true, full: Boolean(pr.guestId && pr.hostId && pr.roomId), waiting: Boolean(pr.hostId && !pr.guestId) });
});


/* ------------------------------------------------------------------ admin */
function safeEq(a, b) {
  const A = Buffer.from(String(a)), B = Buffer.from(String(b));
  if (A.length !== B.length) return false;
  return crypto.timingSafeEqual(A, B);
}

function adminToken(req) {
  const c = req.headers.cookie || '';
  const m = c.match(/gh_admin=([a-f0-9]{48})/);
  return m && adminTokens.has(m[1]) ? m[1] : null;
}

function adminPasswordOk(req) {
  const pw = String((req.query && req.query.password) || req.headers['x-admin-password'] || (req.body && req.body.password) || '');
  return Boolean(ADMIN_PASSWORD) && pw === ADMIN_PASSWORD;
}

function requireAdmin(req, res, next) {
  if (!adminToken(req) && !adminPasswordOk(req)) return res.status(401).json({ ok: false, error: 'unauthorized' });
  next();
}

app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));
app.get('/how', (req, res) => res.sendFile(path.join(__dirname, 'public', 'how.html')));
app.get('/privacy', (req, res) => res.sendFile(path.join(__dirname, 'public', 'privacy.html')));

app.post('/api/admin/login', (req, res) => {
  if (!ADMIN_PASSWORD) return res.status(503).json({ error: 'not_configured' });
  const ip = clientIp(req) || 'unknown';
  const now = Date.now();
  const rec = loginAttempts.get(ip) || { count: 0, resetAt: now + 10 * 60 * 1000 };
  if (now > rec.resetAt) { rec.count = 0; rec.resetAt = now + 10 * 60 * 1000; }
  if (rec.count >= 8) return res.status(429).json({ error: 'too_many' });
  const pass = String((req.body && req.body.password) || '');
  if (!pass || !safeEq(pass, ADMIN_PASSWORD)) {
    rec.count += 1;
    loginAttempts.set(ip, rec);
    return res.status(401).json({ error: 'bad_password' });
  }
  rec.count = 0;
  loginAttempts.set(ip, rec);
  const token = crypto.randomBytes(24).toString('hex');
  adminTokens.add(token);
  const secure = req.secure || (req.headers['x-forwarded-proto'] || '').includes('https');
  res.setHeader('Set-Cookie', `gh_admin=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400${secure ? '; Secure' : ''}`);
  res.json({ ok: true });
});

app.post('/api/admin/logout', requireAdmin, (req, res) => {
  const t = adminToken(req);
  if (t) adminTokens.delete(t);
  res.setHeader('Set-Cookie', 'gh_admin=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
  res.json({ ok: true });
});

/* زوار جدد: endpoint خفيف للمراقبة من برّه (كوكي الأدمن أو باسورد) */
app.get('/api/admin/visitors', (req, res) => {
  if (!adminToken(req) && !adminPasswordOk(req)) return res.status(401).json({ ok: false, error: 'unauthorized' });
  const since = Number(req.query.since) || 0;
  const fresh = recentVisitors.filter(v => v.at > since);
  res.set('cache-control', 'no-store');
  res.json({
    ok: true,
    total: counters.visitors,
    lastAt: lastVisitorAt || null,
    lastAtISO: lastVisitorAt ? new Date(lastVisitorAt).toISOString() : null,
    online: onlineCount(),
    queue: queueCount(),
    newVisitors: fresh.map(v => ({ at: v.at, atISO: new Date(v.at).toISOString(), country: v.country })),
    recent: recentVisitors.slice(-10).map(v => ({ at: v.at, atISO: new Date(v.at).toISOString(), country: v.country }))
  });
});

/* ---------------- إشعارات الإدارة ---------------- */
app.get('/api/push/key', async (req, res) => {
  res.set('cache-control', 'no-store');
  const wp = await ensurePush();
  if (!wp) return res.status(503).json({ ok: false, error: 'push_disabled' });
  res.json({ ok: true, key: vapidPub });
});

app.get('/api/push/status', async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  const wp = await ensurePush();
  let count = 0;
  try { count = (await db.listUserPushSubs(sid)).length; } catch (_) {}
  res.set('cache-control', 'no-store');
  res.json({ ok: true, enabled: Boolean(wp), count });
});

app.post('/api/push/subscribe', rateLimit('pushsub', 20, 60000), async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  const sub = req.body && req.body.subscription;
  if (!sub || !sub.endpoint || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) {
    return res.status(400).json({ ok: false, error: 'bad_payload' });
  }
  const saved = await db.saveUserPushSub(sid, sub);
  if (!saved) return res.status(503).json({ ok: false, error: 'not_saved' });
  res.json({ ok: true });
});

app.post('/api/push/unsubscribe', rateLimit('pushunsub', 20, 60000), async (req, res) => {
  const sid = sidFromToken(req);
  if (!sid) return res.status(401).json({ ok: false, error: 'no_session' });
  const endpoint = req.body && req.body.endpoint;
  if (!endpoint) return res.status(400).json({ ok: false, error: 'bad_payload' });
  await db.removeUserPushSub(String(endpoint));
  res.json({ ok: true });
});

app.get('/api/admin/push/key', requireAdmin, async (req, res) => {
  const wp = await ensurePush();
  res.set('cache-control', 'no-store');
  res.json({ ok: true, enabled: Boolean(wp), key: wp ? vapidPub : null });
});

/* تخزين مفاتيح VAPID مرة واحدة في قاعدة البيانات (من غير ما تتحط في الكود) */
app.post('/api/admin/push/setup', requireAdmin, async (req, res) => {
  const pub = req.body && req.body.publicKey;
  const priv = req.body && req.body.privateKey;
  if (!pub || !priv) return res.status(400).json({ ok: false, error: 'missing_keys' });
  await db.setSetting('vapid_public', pub);
  await db.setSetting('vapid_private', priv);
  webpush = null; vapidMissAt = 0;
  const wp = await ensurePush();
  res.json({ ok: true, enabled: Boolean(wp) });
});

app.get('/api/admin/push/subs', requireAdmin, async (req, res) => {
  let subs = [];
  try { subs = await db.listPushSubs(); } catch (_) {}
  const now = Date.now();
  res.set('cache-control', 'no-store');
  res.json({
    ok: true,
    count: subs.length,
    hosts: subs.map(s => {
      let host = '';
      try { host = new URL(s.endpoint).host; } catch (_) { host = 'invalid'; }
      return { host, len: String(s.endpoint).length, p256dhLen: String(s.p256dh || '').length };
    })
  });
});

app.get('/api/admin/push/status', requireAdmin, async (req, res) => {
  const wp = await ensurePush();
  let subs = [];
  try { subs = await db.listPushSubs(); } catch (_) {}
  res.set('cache-control', 'no-store');
  res.json({ ok: true, enabled: Boolean(wp), count: subs.length });
});

app.post('/api/admin/push/subscribe', requireAdmin, async (req, res) => {
  const sub = req.body && req.body.subscription;
  if (!sub || !sub.endpoint || !sub.keys) {
    console.log('[push] subscribe rejected: bad payload');
    return res.status(400).json({ ok: false, error: 'bad_subscription' });
  }
  const r = await db.savePushSub(sub);
  if (!r) {
    console.log('[push] subscribe failed: db not available');
    return res.status(503).json({ ok: false, error: 'db_unavailable' });
  }
  console.log('[push] subscribe saved:', String(sub.endpoint).slice(0, 40));
  res.json({ ok: true });
});

app.post('/api/admin/push/unsubscribe', requireAdmin, async (req, res) => {
  const ep = req.body && req.body.endpoint;
  if (ep) await db.removePushSub(ep);
  res.json({ ok: true });
});

app.post('/api/admin/push/test', requireAdmin, async (req, res) => {
  const r = await pushToAdmins({
    title: 'غريب — تنبيه تجريبي',
    body: 'الإشعارات شغالة. أول ما حد يدخل الموقع هتوصلك رسالة.',
    url: '/admin'
  });
  res.json({ ok: true, ...r });
});

app.post('/api/admin/push/clear', requireAdmin, async (req, res) => {
  let subs = [];
  try { subs = await db.listPushSubs(); } catch (_) {}
  for (const s of subs) { try { await db.removePushSub(s.endpoint); } catch (_) {} }
  res.json({ ok: true, removed: subs.length });
});

app.get('/api/admin/queue', requireAdmin, (req, res) => {
  const now = Date.now();
  res.set('cache-control', 'no-store');
  res.json({
    now,
    queueLength: queue.length,
    online: [...sessions.values()].filter(s => s.ws).length,
    rooms: rooms.size,
    entries: queue.map((id, i) => {
      const s = sessions.get(id);
      if (!s) return { pos: i + 1, id, missing: true };
      return {
        pos: i + 1,
        short: s.id.slice(0, 6),
        gender: s.gender,
        filter: s.filter,
        online: Boolean(s.ws),
        wsState: s.ws ? s.ws.readyState : null,
        inRoom: Boolean(s.roomId),
        queuedFlag: Boolean(s.queued),
        waitingSec: s.queuedAt ? Math.round((now - s.queuedAt) / 1000) : null,
        freeMatches: s.freeMatches,
        credits: s.credits,
        blocked: s.blocked.size,
        country: s.country
      };
    })
  });
});

app.get('/api/admin/state', requireAdmin, async (req, res) => {
  const now = Date.now();
  const all = [...sessions.values()];
  const t = await db.totals();
  const comms = await db.listCommunities('');
  const recentCommunity = await db.recentCommunityMessages(60);
  res.json({
    now,
    uptimeSec: Math.round(process.uptime()),
    stats: {
      online: onlineCount(),
      internal: all.filter(s => s.ws && s.internal).length,
      sessions: all.length,
      queue: queue.length,
      rooms: rooms.size,
      reports: reports.length,
      banned: banned.size
    },
    users: all
      .filter(s => s.ws || banned.has(s.id))
      .map(s => ({
        id: s.id,
        short: s.id.slice(0, 6),
        country: s.country,
        gender: s.gender,
        online: Boolean(s.ws),
        internal: Boolean(s.internal),
        type: s.internal ? 'internal' : (isBotUa(s.ua) ? 'bot' : 'normal'),
        ua: s.ua || null,
        ip: s.ip || null,
        state: s.roomId ? 'chat' : (s.queued ? 'queue' : 'idle'),
        roomId: s.roomId,
        credits: s.credits,
        freeMatches: s.freeMatches,
        banned: banned.has(s.id)
      }))
      .sort((a, b) => Number(b.online) - Number(a.online)),
    reports: reports.slice(-100).reverse().map(r => ({
      id: r.id, at: r.at, reason: r.reason,
      by: r.byId.slice(0, 6), target: r.targetId.slice(0, 6),
      targetId: r.targetId, roomId: r.roomId
    })),
    banned: [...banned].map(id => id.slice(0, 6)),
    db: t ? {
      visitors: Number(t.visitors), matches: Number(t.matches), messages: Number(t.messages),
      reports: Number(t.reports), bans: Number(t.bans),
      visitors24h: Number(t.visitors_24h), matches24h: Number(t.matches_24h), messages24h: Number(t.messages_24h)
    } : null,
    communities: comms ? comms.map(c => ({ id: c.id, name: c.name, members: Number(c.members) })) : null,
    communityMessages: recentCommunity ? recentCommunity.map(m => ({
      id: String(m.id), community: m.community, name: m.username, body: m.body, at: m.created_at
    })) : null,
    rooms: [...rooms.values()].slice(-30).map(r => ({
      id: r.id,
      kind: r.kind,
      ageSec: Math.round((now - r.createdAt) / 1000),
      a: r.a.slice(0, 6), b: r.b.slice(0, 6),
      msgs: r.msgs.map(m => ({ id: m.id, from: m.from.slice(0, 6), text: m.text, ts: m.ts }))
    }))
  });
});

app.post('/api/admin/ban', requireAdmin, (req, res) => {
  const id = String((req.body && req.body.sessionId) || '');
  const s = sessions.get(id);
  if (!s) return res.status(404).json({ error: 'not_found' });
  banned.add(id);
  db.trackBan(id);
  dequeue(id);
  if (s.roomId) endRoom(s.roomId, 'blocked', id);
  send(s.ws, { type: 'fatal', error: 'banned' });
  try { s.ws && s.ws.close(); } catch (_) {}
  res.json({ ok: true, banned: banned.size });
});

app.post('/api/admin/delete-community-message', requireAdmin, async (req, res) => {
  const id = String((req.body && req.body.id) || '');
  const okDel = await db.deleteCommunityMessage(id);
  const comm = String((req.body && req.body.community) || '');
  const bucket = communityState.get(comm);
  if (bucket) bucket.msgs = bucket.msgs.filter(m => String(m.id) !== id);
  res.json({ ok: Boolean(okDel) });
});

app.post('/api/admin/kick', requireAdmin, (req, res) => {
  const id = String((req.body && req.body.sessionId) || '');
  const s = sessions.get(id);
  if (!s) return res.status(404).json({ error: 'not_found' });
  dequeue(id);
  if (s.roomId) endRoom(s.roomId, 'disconnected', id);
  if (s.ws) { try { send(s.ws, { type: 'fatal', error: 'kicked' }); s.ws.close(); } catch (_) {} }
  s.ws = null;
  broadcastOnline();
  res.json({ ok: true });
});

app.post('/api/admin/unban', requireAdmin, (req, res) => {
  const id = String((req.body && req.body.sessionId) || '');
  banned.delete(id);
  res.json({ ok: true, banned: banned.size });
});

app.post('/api/admin/delete-message', requireAdmin, (req, res) => {
  const roomId = String((req.body && req.body.roomId) || '');
  const msgId = String((req.body && req.body.msgId) || '');
  const room = rooms.get(roomId);
  if (!room) return res.status(404).json({ error: 'no_room' });
  const idx = room.msgs.findIndex(m => m.id === msgId);
  if (idx === -1) return res.status(404).json({ error: 'no_message' });
  room.msgs.splice(idx, 1);
  for (const sid of [room.a, room.b]) {
    const u = sessions.get(sid);
    if (u) send(u.ws, { type: 'msgDeleted', id: msgId });
  }
  res.json({ ok: true });
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

/* نبضة حياة: أي اتصال مبيجاوبش على ping بيتهدّ فورًا، عشان الجلسات الميتة
   (موبايل قفل الشاشة، شبكة قطعت) متفضلش محسوبة "متصل" أو واقفة في الطابور */
const HEARTBEAT_MS = Number(process.env.HEARTBEAT_MS || 20000);
const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) { try { ws.terminate(); } catch (_) {} continue; }
    ws.isAlive = false;
    try { ws.ping(); } catch (_) {}
  }
}, HEARTBEAT_MS);
heartbeat.unref && heartbeat.unref();

wss.on('connection', (ws, req) => {
  const url = new URL(req.url, 'http://localhost');
  const token = url.searchParams.get('token');
  const s = token ? sessions.get(tokens.get(token)) : null;
  if (!s) { send(ws, { type: 'fatal', error: 'unknown_session' }); ws.close(); return; }

  if (banned.has(s.id)) { send(ws, { type: 'fatal', error: 'banned' }); ws.close(); return; }
  if (s.ws && s.ws !== ws) {
    // نفس الجلسة فتحت في تاب/جهاز تاني: نبلّغ الاتصال القديم ونقفله من غير ما نلمس الطابور
    try { send(s.ws, { type: 'replaced' }); } catch (_) {}
    try { s.ws.close(); } catch (_) {}
  }
  s.ws = ws;
  s.lastEventAt = Date.now();
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  send(ws, { type: 'ready', state: stateOf(s), sessionId: s.id, online: onlineCount() });
  broadcastOnline();

  // resume an active room after a refresh
  if (s.roomId && rooms.has(s.roomId)) {
    const room = rooms.get(s.roomId);
    const otherId = room.a === s.id ? room.b : room.a;
    const other = sessions.get(otherId);
    send(ws, {
      type: 'matched',
      roomId: room.id,
      selfId: s.id,
      partner: { name: `غريب من ${countryName(other ? other.country : 'EG')}`, country: other ? other.country : 'EG' },
      history: room.msgs
    });
  }

  ws.on('message', raw => {
    let m;
    try { m = JSON.parse(raw.toString()); } catch (_) { return; }
    if (!m || typeof m.type !== 'string') return;
    handle(s, m);
  });

  ws.on('close', () => {
    // اتصال قديم اتبدّل باتصال أحدث لنفس الجلسة: منلمسش الطابور ولا الغرفة
    if (s.ws !== ws) return;
    s.ws = null;
    s.closedAt = Date.now();
    dequeue(s.id);
    broadcastRooms();
    if (s.community && voiceRooms.has(s.community)) {
      const r = voiceRooms.get(s.community);
      r.members.delete(s.id);
      r.requests.delete(s.id);
      r.muted.delete(s.id);
      if (r.host === s.id) {
        r.host = [...r.members][0] || null;
        if (r.host) { r.muted.set(r.host, false); db.setVoiceHost(s.community, r.host).catch(() => {}); }
        else db.clearVoiceHost(s.community).catch(() => {});
      }
      if (!r.members.size) voiceRooms.delete(s.community);
      broadcastVoice(s.community);
    }
    if (s.roomId) endRoom(s.roomId, 'disconnected', s.id);
    broadcastOnline();
  });
});

/* ------------------------------------------------------------------ logic */
function handle(s, m) {
  s.lastEventAt = Date.now();
  switch (m.type) {
    case 'setGender': {
      s.gender = m.gender === 'f' ? 'f' : m.gender === 'm' ? 'm' : null;
      pushState(s);
      break;
    }
    case 'join': {
      if (banned.has(s.id)) {
        send(s.ws, { type: 'error', code: 'banned', text: 'الحساب ده محظور من الإدارة' });
        return;
      }
      if (s.roomId) endRoom(s.roomId, 'left', s.id);
      s.filter = ['m', 'f'].includes(m.filter) ? m.filter : 'any';
      // لو مش محدّد نوعه، الفلتر ملوش معنى: بنطابقه مع أي حد بدل ما نرفضه
      if (!s.gender) s.filter = 'any';
      if (!canAffordMatch(s)) {
      }
      dequeue(s.id);
      queue.push(s.id);
      s.queued = true;
      s.queuedAt = Date.now();
      send(s.ws, { type: 'queued', position: queue.length, online: onlineCount(), waiting: queueCount() });
      broadcastQueue();
      console.log('[join]', s.id.slice(0,4), 'gender=' + s.gender, 'filter=' + s.filter, 'free=' + s.freeMatches, 'credits=' + s.credits, 'queue=' + queue.length);
      tryMatch();
      break;
    }
    case 'cancel': {
      dequeue(s.id);
      broadcastQueue();
      send(s.ws, { type: 'cancelled' });
      break;
    }
    case 'msg': {
      const room = s.roomId ? rooms.get(s.roomId) : null;
      if (!room) { send(s.ws, { type: 'error', code: 'no_room', text: 'مفيش شات شغال' }); return; }
      const now = Date.now();
      if (now - s.lastMsgAt < 250) return;
      s.lastMsgAt = now;
      const text = String(m.text || '').replace(/\s+/g, ' ').trim().slice(0, 1000);
      const image = m.image ? String(m.image).slice(0, 64) : null;
      const audio = m.audio ? String(m.audio).slice(0, 64) : null;
      const sticker = m.sticker && STICKERS.has(String(m.sticker)) ? String(m.sticker) : null;
      if (!text && !image && !audio && !sticker) return;
      counters.messages += 1;
      if (!s.internal) db.dmAdd(s.id, room.a === s.id ? room.b : room.a, text, room.id).catch(() => {});
      if (!s.internal && room.msgs.length === 0) {
        pushToAdmins({ title: 'أول رسالة في شات جديد', body: 'فيه اتنين بدأوا يتكلموا على الموقع', url: '/admin' }).catch(() => {});
      }
      const otherId = room.a === s.id ? room.b : room.a;
      const other = sessions.get(otherId);
      const mid = crypto.randomBytes(4).toString('hex');
      room.msgs.push({ id: mid, from: s.id, text, image, audio, ts: now });
      if (room.msgs.length > 200) room.msgs.shift();
      send(s.ws, { type: 'msg', id: mid, text, image, audio, mine: true, ts: now });
      if (other) send(other.ws, { type: 'msg', id: mid, text, mine: false, ts: now });
      break;
    }
    case 'joinCommunity': {
      const id = String(m.id || '');
      if (!roomKnown(id)) return;
      s.community = id;
      const bucket = communityBucket(id);
      bucket.members.add(s.id);
      send(s.ws, { type: 'communityJoined', id, members: bucket.members.size, history: visibleFor(s.id, bucket).slice(-50) });
      send(s.ws, { type: 'voiceState', id, peers: voicePeers(id) });
      broadcastRooms();
      // لو الذاكرة فاضية (بعد restart) بنحمّل آخر الرسايل المحفوظة من قاعدة البيانات
      if (!bucket.msgs.length) {
        db.communityMessages(id, 50, s.id).then(rows => {
          if (!rows || !rows.length) return;
          bucket.msgs = rows.map(r => ({
            id: r.id,
            sid: r.sid,
            name: r.username || 'غريب',
            text: r.body,
            image: r.image || null,
            audio: r.audio || null,
            sticker: r.sticker || null,
            ts: new Date(r.created_at).getTime(),
            deletedForAll: Boolean(r.deleted_for_all),
            ...(r.reply_name ? { replyName: r.reply_name, replyText: r.reply_text || '' } : {})
          }));
          if (s.ws) send(s.ws, { type: 'communityJoined', id, members: bucket.members.size, history: visibleFor(s.id, bucket).slice(-50) });
        }).catch(() => {});
      }
      db.joinCommunity(id, s.id);
      break;
    }
    case 'deleteCommunityMsg': {
      const cid = String(m.id || '');
      const msgId = String(m.msgId || '');
      const scope = m.scope === 'all' ? 'all' : 'me';
      if (!cid || !msgId) return;
      const bucket = communityBucket(cid);
      const msg = bucket.msgs.find(x => String(x.id) === msgId);
      if (scope === 'me') {
        db.hideCommunityMessage(msgId, s.id).catch(() => {});
        if (msg) { msg.hiddenFor = msg.hiddenFor || new Set(); msg.hiddenFor.add(s.id); }
        send(s.ws, { type: 'communityMsgDeleted', id: cid, msgId, scope: 'me' });
        return;
      }
      if (!msg) return;
      if (msg.sid !== s.id) { send(s.ws, { type: 'toast', text: 'مش مسموح تمسح رسالة حد تاني' }); return; }
      if (Date.now() - Number(msg.ts || 0) > 60 * 60 * 1000) {
        send(s.ws, { type: 'toast', text: 'مدة المسح عند الجميع خلصت (60 دقيقة)' });
        return;
      }
      msg.text = null; msg.image = null; msg.audio = null; msg.sticker = null; msg.deletedForAll = true;
      delete msg.replyName; delete msg.replyText;
      db.deleteCommunityMessageForAll(msgId).catch(() => {});
      for (const o of sessions.values()) {
        if (o.ws && o.community === cid) send(o.ws, { type: 'communityMsgDeleted', id: cid, msgId, scope: 'all' });
      }
      return;
    }
    case 'leaveCommunity': {
      s.community = null;
      broadcastRooms();
      break;
    }
    case 'communityMsg': {
      const id = String(m.id || '');
      if (!s.community || s.community !== id) return;
      const text = String(m.text || '').replace(/\s+/g, ' ').trim().slice(0, 1000);
      const image = m.image ? String(m.image).slice(0, 64) : null;
      const audio = m.audio ? String(m.audio).slice(0, 64) : null;
      const sticker = m.sticker && STICKERS.has(String(m.sticker)) ? String(m.sticker) : null;
      if (!text && !image && !audio && !sticker) return;
      const now = Date.now();
      if (now - (s.lastCommunityMsgAt || 0) < 400) return;
      s.lastCommunityMsgAt = now;
      const bucket = communityBucket(id);
      const prof = s.profile || {};
      const name = prof.username && (prof.privacy || 'public') !== 'anonymous' ? prof.username : `غريب من ${countryName(s.country)}`;
      let reply = null;
      if (m.replyTo) {
        const orig = bucket.msgs.find(x => String(x.id) === String(m.replyTo));
        if (orig) reply = { replyName: orig.name, replyText: String(orig.text || '').slice(0, 80) };
      }
      const entry = { id: crypto.randomBytes(4).toString('hex'), sid: s.id, name, text, image, audio, sticker, ts: now, ...(reply || {}) };
      bucket.msgs.push(entry);
      if (bucket.msgs.length > 200) bucket.msgs.shift();
      db.addCommunityMessage(id, s.id, name, text, reply ? m.replyTo : null, reply ? reply.replyName : null, reply ? reply.replyText : null, image, audio, sticker);
      for (const memberId of bucket.members) {
        const u = sessions.get(memberId);
        if (u && u.ws && u.community === id) send(u.ws, { type: 'communityMsg', ...entry, mine: u.id === s.id });
      }
      break;
    }
    case 'voiceJoin': {
      const id = String(m.id || '');
      if (!s.community || s.community !== id) return;
      const r = voiceRoom(id, true);
      const existing = [...r.members].filter(sid => sid !== s.id);
      r.members.add(s.id);
      if (!r.host) { r.host = s.id; r.muted.set(s.id, false); db.setVoiceHost(id, s.id).catch(() => {}); }
      // لو الجلسة دي كانت صاحب الغرفة قبل الـrefresh، بترجع صاحبها
      if (r.host !== s.id) {
        db.getVoiceHost(id).then(saved => {
          if (saved && saved === s.id && r.members.has(s.id) && (!r.host || !r.members.has(r.host))) {
            r.host = s.id; r.muted.set(s.id, false); broadcastVoice(id);
          }
        }).catch(() => {});
      }
      else if (!r.muted.has(s.id)) r.muted.set(s.id, true);   // الداخل الجديد بيسمع الأول
      send(s.ws, {
        type: 'voicePeers', id, host: r.host, muted: Boolean(r.muted.get(s.id)),
        peers: existing.filter(sid => sessions.has(sid)).map(sid => ({ sid, name: sessionDisplayName(sessions.get(sid)), muted: Boolean(r.muted.get(sid)) }))
      });
      broadcastVoice(id);
      console.log('[voice-join]', id, s.id.slice(0, 6), 'peers=' + existing.length, 'host=' + String(r.host).slice(0, 6));
      break;
    }
    case 'voiceSignal': {
      const to = String(m.to || '');
      const target = sessions.get(to);
      if (target && target.ws) send(target.ws, { type: 'voiceSignal', from: s.id, data: m.data });
      break;
    }
    case 'voiceMute': {
      const id = String(m.id || '');
      const r = voiceRoom(id, false);
      if (!r || !r.members.has(s.id)) return;
      r.muted.set(s.id, Boolean(m.muted));
      broadcastVoice(id);
      break;
    }
    case 'voiceRequest': {
      const id = String(m.id || '');
      const r = voiceRoom(id, false);
      if (!r || !r.members.has(s.id)) return;
      if (r.host === s.id) return;
      r.requests.add(s.id);
      broadcastVoice(id);
      break;
    }
    case 'voiceApprove': {
      const id = String(m.id || '');
      const r = voiceRoom(id, false);
      if (!r || r.host !== s.id) return;
      const target = String(m.sid || '');
      if (!r.members.has(target)) return;
      r.requests.delete(target);
      r.muted.set(target, false);
      const ts = sessions.get(target);
      if (ts && ts.ws) send(ts.ws, { type: 'voiceApproved', id });
      broadcastVoice(id);
      break;
    }
    case 'voiceReject': {
      const id = String(m.id || '');
      const r = voiceRoom(id, false);
      if (!r || r.host !== s.id) return;
      const target = String(m.sid || '');
      r.requests.delete(target);
      const ts = sessions.get(target);
      if (ts && ts.ws) send(ts.ws, { type: 'voiceDenied', id });
      broadcastVoice(id);
      break;
    }
    case 'voiceMuteOther': {
      const id = String(m.id || '');
      const r = voiceRoom(id, false);
      if (!r || r.host !== s.id) return;
      const target = String(m.sid || '');
      if (!r.members.has(target) || target === s.id) return;
      r.muted.set(target, m.muted === undefined ? true : Boolean(m.muted));
      const ts = sessions.get(target);
      if (ts && ts.ws) send(ts.ws, { type: 'voiceMutedByHost', id, muted: r.muted.get(target) });
      broadcastVoice(id);
      break;
    }
    case 'voiceMuteAll': {
      const id = String(m.id || '');
      const r = voiceRoom(id, false);
      if (!r || r.host !== s.id) return;
      for (const sid of r.members) {
        if (sid === r.host) continue;
        r.muted.set(sid, true);
        const ts = sessions.get(sid);
        if (ts && ts.ws) send(ts.ws, { type: 'voiceMutedByHost', id, muted: true });
      }
      broadcastVoice(id);
      break;
    }
    case 'voiceKick': {
      const id = String(m.id || '');
      const r = voiceRoom(id, false);
      if (!r || r.host !== s.id) return;
      const target = String(m.sid || '');
      if (!r.members.has(target) || target === s.id) return;
      r.members.delete(target);
      r.requests.delete(target);
      r.muted.delete(target);
      const ts = sessions.get(target);
      if (ts && ts.ws) send(ts.ws, { type: 'voiceKicked', id });
      broadcastVoice(id);
      break;
    }
    case 'voiceClose': {
      const id = String(m.id || '');
      const r = voiceRoom(id, false);
      if (!r || r.host !== s.id) return;
      for (const sid of [...r.members]) {
        const ts = sessions.get(sid);
        if (ts && ts.ws) send(ts.ws, { type: 'voiceClosed', id });
      }
      voiceRooms.delete(id);
      db.clearVoiceHost(id).catch(() => {});
      broadcastVoice(id);
      break;
    }
    case 'voiceLeave': {
      const id = String(m.id || '');
      const r = voiceRoom(id, false);
      if (r) {
        r.members.delete(s.id);
        r.requests.delete(s.id);
        r.muted.delete(s.id);
        if (r.host === s.id) {
          r.host = [...r.members][0] || null;
          if (r.host) { r.muted.set(r.host, false); db.setVoiceHost(id, r.host).catch(() => {}); }
          else db.clearVoiceHost(id).catch(() => {});
        }
        if (!r.members.size) voiceRooms.delete(id);
      }
      broadcastVoice(id);
      break;
    }
    case 'typing': {
      const room = s.roomId ? rooms.get(s.roomId) : null;
      if (!room) return;
      const otherId = room.a === s.id ? room.b : room.a;
      const other = sessions.get(otherId);
      if (other) send(other.ws, { type: 'typing', on: Boolean(m.on) });
      break;
    }
    case 'skip': {
      dequeue(s.id);
      if (s.roomId) endRoom(s.roomId, 'skipped', s.id);
      send(s.ws, { type: 'left', reason: 'skipped' });
      break;
    }
    case 'report': {
      const room = s.roomId ? rooms.get(s.roomId) : null;
      if (!room) return;
      const otherId = room.a === s.id ? room.b : room.a;
      reports.push({
        id: crypto.randomBytes(4).toString('hex'),
        at: Date.now(), byId: s.id, targetId: otherId,
        roomId: room.id, reason: String(m.reason || '').slice(0, 60)
      });
      s.blocked.add(otherId);
      db.trackReport(s.id, otherId, m.reason);
      endRoom(room.id, 'reported', s.id);
      send(s.ws, { type: 'left', reason: 'reported' });
      break;
    }
    case 'block': {
      const room = s.roomId ? rooms.get(s.roomId) : null;
      if (!room) return;
      const otherId = room.a === s.id ? room.b : room.a;
      s.blocked.add(otherId);
      endRoom(room.id, 'blocked', s.id);
      send(s.ws, { type: 'left', reason: 'blocked' });
      break;
    }
    case 'createPrivate': {
      const code = crypto.randomBytes(3).toString('hex').toUpperCase();
      privateRooms.set(code, { code, hostId: null, guestId: null, roomId: null, createdAt: Date.now() });
      send(s.ws, { type: 'privateLink', code, path: `/?room=${code}` });
      break;
    }
    case 'joinPrivate': {
      const code = String(m.code || '').toUpperCase();
      const pr = privateRooms.get(code);
      if (!pr) { send(s.ws, { type: 'error', code: 'room_not_found', text: 'الرابط مش صحيح أو انتهت صلاحيته' }); return; }
      if (pr.guestId && pr.hostId && pr.roomId) {
        send(s.ws, { type: 'error', code: 'room_full', text: 'الغرفة دي اتملت — الرابط لشخص واحد بس' });
        return;
      }
      if (!pr.hostId) {
        pr.hostId = s.id;
        send(s.ws, { type: 'privateWaiting', code });
        return;
      }
      if (pr.hostId === s.id) { send(s.ws, { type: 'privateWaiting', code }); return; }
      const host = sessions.get(pr.hostId);
      if (!host) { pr.hostId = s.id; send(s.ws, { type: 'privateWaiting', code }); return; }
      pr.guestId = s.id;
      if (host.roomId) endRoom(host.roomId, 'left', host.id);
      dequeue(s.id); dequeue(host.id);
      const room = openRoom(host, s, 'private');
      pr.roomId = room ? room.id : null;
      break;
    }
    case 'ping': send(s.ws, { type: 'pong', ts: Date.now() }); break;
    default: break;
  }
}

/* ------------------------------------------------ مسح دوري للطابور */
setInterval(() => { try { if (queue.length > 1) tryMatch(); } catch (_) {} }, 4000).unref();

/* --------------- مسح جلسات الطابور اللي مش بتبعت أي حدث (idle) --------------- */
const QUEUE_IDLE_MS = Number(process.env.QUEUE_IDLE_MS || 90000);
setInterval(() => {
  const now = Date.now();
  for (const id of [...queue]) {
    const s = sessions.get(id);
    if (!s) { dequeue(id); continue; }
    const last = s.lastEventAt || s.queuedAt || s.createdAt || now;
    if (now - last > QUEUE_IDLE_MS) {
      console.log('[idle-drop]', id.slice(0, 6), Math.round((now - last) / 1000) + 's silent');
      try { if (s.ws) send(s.ws, { type: 'error', code: 'idle', text: 'الجلسة اتقفلت لعدم النشاط — اضغط ابدأ تاني' }); } catch (_) {}
      dequeue(id);
      sessions.delete(id);
      tokens.delete(s.token);
    }
  }
}, 15000).unref();

/* ------------------------------------ مسح الجلسات العالقة اللي اتصالها اتقفل */
const STALE_SESSION_MS = Number(process.env.STALE_SESSION_MS || 60000);
setInterval(() => {
  const now = Date.now();
  for (const [id, s] of sessions) {
    if (s.ws) continue;
    const since = s.closedAt || s.createdAt || now;
    if (now - since > STALE_SESSION_MS) {
      sessions.delete(id);
      tokens.delete(s.token);
      dequeue(id);
      console.log('[session-clean]', id.slice(0, 6), 'closed', Math.round((now - since) / 1000) + 's ago');
    }
  }
}, 15000).unref();

/* --------------------------------------------------------------- clean up */
setInterval(() => {
  const cutoff = Date.now() - 24 * 3600 * 1000;
  for (const [code, pr] of privateRooms) if (pr.createdAt < cutoff) privateRooms.delete(code);
  for (const [id, s] of sessions) if (!s.ws && Date.now() - s.createdAt > 48 * 3600 * 1000) {
    sessions.delete(id); tokens.delete(s.token);
    (s.aliases || []).forEach(a => tokens.delete(a));
  }
}, 60 * 1000).unref();

/* أخطاء HTTP بترجع JSON دايمًا (بدل صفحة HTML) عشان العميل يعرف السبب */
app.use((err, req, res, next) => {
  if (err && (err.type === 'entity.too.large' || err.status === 413)) return res.status(413).json({ ok: false, error: 'too_big' });
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ ok: false, error: 'bad_json' });
  console.log('[http error]', req.method, req.path, err && err.message);
  if (res.headersSent) return next(err);
  res.status(500).json({ ok: false, error: 'server' });
});

db.init();
setTimeout(refreshCustomRooms, 3000);
setInterval(refreshCustomRooms, 60 * 1000).unref();

server.listen(PORT, () => {
  console.log(`random chat listening on http://localhost:${PORT}`);
});
