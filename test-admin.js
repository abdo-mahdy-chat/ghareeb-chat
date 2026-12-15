// Admin dashboard checks: auth, stats, reports, ban, delete message + screenshot.
const WebSocket = require('ws');
const puppeteer = require('puppeteer-core');
const BASE = 'http://localhost:3000';
const PASSWORD = process.env.ADMIN_PASSWORD;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const out = [];
const check = (n, ok, extra) => out.push(`${ok ? 'PASS' : 'FAIL'}  ${n}${extra ? ' — ' + extra : ''}`);

async function session() {
  const r = await fetch(BASE + '/api/session', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  return r.json();
}
async function client(s) {
  const ws = new WebSocket(`ws://localhost:3000/ws?token=${s.token}`);
  const events = [];
  ws.on('message', d => events.push(JSON.parse(d.toString())));
  await new Promise(res => ws.on('open', res));
  return { ws, events, send: o => ws.send(JSON.stringify(o)) };
}

(async () => {
  // --- unauthenticated access is refused
  let r = await fetch(BASE + '/api/admin/state');
  check('admin state needs login', r.status === 401, 'status=' + r.status);
  r = await fetch(BASE + '/api/admin/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: 'wrong-one' }) });
  check('wrong password refused', r.status === 401);

  // --- login
  r = await fetch(BASE + '/api/admin/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: PASSWORD }) });
  const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
  check('login works', r.status === 200 && cookie.startsWith('gh_admin='), cookie.slice(0, 20) + '…');

  const H = { 'content-type': 'application/json', cookie };

  // --- build traffic: two users chat, one reports the other
  const a = await session(), b = await session();
  const ca = await client(a), cb = await client(b);
  await sleep(150);
  ca.send({ type: 'join', filter: 'any' }); await sleep(150);
  cb.send({ type: 'join', filter: 'any' }); await sleep(400);
  ca.send({ type: 'msg', text: 'رسالة للاختبار ١' }); await sleep(200);
  cb.send({ type: 'msg', text: 'رسالة للاختبار ٢' }); await sleep(200);
  ca.send({ type: 'report', reason: 'إساءة أو شتائم' }); await sleep(300);

  // --- state
  let st = await (await fetch(BASE + '/api/admin/state', { headers: H })).json();
  check('online count > 0', st.stats.online >= 2, 'online=' + st.stats.online);
  check('report listed with reason', st.reports.some(x => x.reason === 'إساءة أو شتائم'), 'reports=' + st.reports.length);
  check('users list has sessions', st.users.length >= 2, 'users=' + st.users.length);

  // --- ban the reported user
  const targetId = st.reports[0].target;
  const fullTarget = st.users.find(u => u.short === targetId);
  r = await fetch(BASE + '/api/admin/ban', { method: 'POST', headers: H, body: JSON.stringify({ sessionId: fullTarget.id }) });
  check('ban endpoint ok', r.status === 200);
  await sleep(400);
  const victim = ca.events.length && ca.socket === undefined ? null : null;
  const bannedEvents = [...ca.events, ...cb.events].filter(e => e.type === 'fatal' && e.error === 'banned');
  check('banned user socket got fatal', bannedEvents.length === 1, 'fatal=' + bannedEvents.length);

  // banned user cannot reconnect with the same session
  const victimSess = ca.events.some(e => e.type === 'fatal') ? a : b;
  const rejoin = new WebSocket('ws://localhost:3000/ws?token=' + victimSess.token);
  const rejoinEvents = [];
  rejoin.on('message', d => rejoinEvents.push(JSON.parse(d.toString())));
  await new Promise(res => { rejoin.on('open', res); rejoin.on('close', res); setTimeout(res, 2000); });
  await sleep(500);
  check('banned user cannot reconnect', rejoinEvents.some(e => e.type === 'fatal' && e.error === 'banned'),
    'events=' + JSON.stringify(rejoinEvents.map(e => e.type + ':' + (e.error || ''))));

  // --- delete a message in a live room
  const x = await session(), y = await session();
  const cx = await client(x), cy = await client(y);
  await sleep(150);
  cx.send({ type: 'join', filter: 'any' }); await sleep(150);
  cy.send({ type: 'join', filter: 'any' }); await sleep(400);
  cx.send({ type: 'msg', text: 'رسالة هتتحذف' }); await sleep(300);
  st = await (await fetch(BASE + '/api/admin/state', { headers: H })).json();
  const room = st.rooms.find(rm => rm.msgs.some(m => m.text === 'رسالة هتتحذف'));
  check('room visible with messages', Boolean(room), room ? 'msgs=' + room.msgs.length : 'none');
  const msg = room.msgs.find(m => m.text === 'رسالة هتتحذف');
  r = await fetch(BASE + '/api/admin/delete-message', { method: 'POST', headers: H, body: JSON.stringify({ roomId: room.id, msgId: msg.id }) });
  check('delete message ok', r.status === 200);
  await sleep(400);
  check('both sides told to remove it', cy.events.some(e => e.type === 'msgDeleted' && e.id === msg.id) && cx.events.some(e => e.type === 'msgDeleted' && e.id === msg.id));
  st = await (await fetch(BASE + '/api/admin/state', { headers: H })).json();
  const room2 = st.rooms.find(rm => rm.id === room.id);
  check('message gone from history', !room2.msgs.some(m => m.id === msg.id));

  // --- unban
  r = await fetch(BASE + '/api/admin/unban', { method: 'POST', headers: H, body: JSON.stringify({ sessionId: fullTarget.id }) });
  check('unban ok', r.status === 200);

  // --- screenshot the dashboard
  const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222' });
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  await p.setViewport({ width: 430, height: 1400, deviceScaleFactor: 2 });
  await p.goto(BASE + '/admin', { waitUntil: 'load', timeout: 15000 });
  await p.type('#passInput', PASSWORD);
  await p.click('#loginForm button[type="submit"]');
  await p.waitForSelector('#dash:not(.hidden)', { timeout: 8000 });
  await sleep(1200);
  await p.screenshot({ path: '/downloads/ghareeb-admin.png', fullPage: true });
  out.push('screenshot: /downloads/ghareeb-admin.png');
  await browser.disconnect();

  console.log(out.join('\n'));
  process.exit(out.some(l => l.startsWith('FAIL')) ? 2 : 0);
})().catch(e => { console.error('ADMIN TEST ERROR:', e.message); console.error(out.join('\n')); process.exit(1); });
