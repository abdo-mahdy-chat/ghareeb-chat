// Protocol-level checks against a FRESH server: invites, filter gating, credits, passport, block, private room, report.
const WebSocket = require('ws');
const PORT = process.env.PORT || 3000;
const BASE = 'http://localhost:' + PORT;
const WSB = 'ws://localhost:' + PORT + '/ws';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const out = [];
const check = (name, ok, extra) => out.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`);

const BROWSER_HEADERS = {
  'content-type': 'application/json',
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
  'sec-fetch-mode': 'cors',
  'x-ghareeb-page': '1'
};
async function session(invite) {
  const r = await fetch(BASE + '/api/session', {
    method: 'POST', headers: BROWSER_HEADERS,
    body: JSON.stringify({ invite: invite || null, page: true })
  });
  return r.json();
}
async function liveState(sess) {
  const r = await fetch(BASE + '/api/session?token=' + sess.token);
  return (await r.json()).state;
}
async function client(sess) {
  const ws = new WebSocket(`${WSB}?token=${sess.token}`);
  const events = [];
  ws.on('message', d => events.push(JSON.parse(d.toString())));
  await new Promise(res => ws.on('open', res));
  return { ws, events, send: o => ws.send(JSON.stringify(o)) };
}

(async () => {
  // ---------- invite credits ----------
  const a = await session();
  const b = await session(a.state.inviteCode);
  await sleep(200);
  const aLive = await liveState(a);
  check('invite: inviter +10', aLive.credits === 10, 'inviter credits=' + aLive.credits);
  check('invite: invitee +0', b.state.credits === 0, 'invitee credits=' + b.state.credits);

  const ca = await client(a), cb = await client(b);
  await sleep(150);

  // ---------- filter blocks same gender ----------
  ca.send({ type: 'setGender', gender: 'm' });
  cb.send({ type: 'setGender', gender: 'm' });
  ca.send({ type: 'join', filter: 'f' });
  await sleep(120);
  cb.send({ type: 'join', filter: 'any' });
  await sleep(400);
  check('filter blocks a same-gender match',
    !ca.events.some(e => e.type === 'matched') && !cb.events.some(e => e.type === 'matched'));

  // ---------- filtered match when a female joins ----------
  const c = await session();
  const cc = await client(c);
  await sleep(120);
  cc.send({ type: 'setGender', gender: 'f' });
  cc.send({ type: 'join', filter: 'any' });
  await sleep(500);
  check('filtered match happens', ca.events.some(e => e.type === 'matched'));
  let st = await liveState(a);
  check('1st free match used', st.freeMatches === 1 && st.credits === 10, `free=${st.freeMatches} credits=${st.credits}`);
  check('passport counts the partner country', st.passport.length === 1, JSON.stringify(st.passport));

  // ---------- block prevents a rematch with that same person ----------
  ca.send({ type: 'block' });
  await sleep(250);
  const ccMatchesBefore = cc.events.filter(e => e.type === 'matched').length;
  ca.send({ type: 'join', filter: 'any' });
  await sleep(150);
  cc.send({ type: 'join', filter: 'any' });
  await sleep(500);
  check('blocked user is not re-matched with the blocker',
    cc.events.filter(e => e.type === 'matched').length === ccMatchesBefore,
    'blocked user matches=' + cc.events.filter(e => e.type === 'matched').length);
  ca.send({ type: 'cancel' }); cc.send({ type: 'cancel' }); await sleep(200);

  // ---------- 2nd free filter, then credits ----------
  const f1 = await session(); const cf1 = await client(f1); await sleep(120);
  const f2 = await session(); const cf2 = await client(f2); await sleep(120);
  const f3 = await session(); const cf3 = await client(f3); await sleep(120);
  cf1.send({ type: 'setGender', gender: 'f' });
  cf2.send({ type: 'setGender', gender: 'f' });
  cf3.send({ type: 'setGender', gender: 'f' });

  ca.send({ type: 'join', filter: 'f' }); await sleep(150);
  cf1.send({ type: 'join', filter: 'any' }); await sleep(450);
  st = await liveState(a);
  check('2nd free match used (free=0, credits unchanged)', st.freeMatches === 0 && st.credits === 10,
    `free=${st.freeMatches} credits=${st.credits}`);
  ca.send({ type: 'block' }); await sleep(250);

  ca.send({ type: 'join', filter: 'f' }); await sleep(150);
  cf2.send({ type: 'join', filter: 'any' }); await sleep(450);
  st = await liveState(a);
  check('3rd match charges 5 credits', st.credits === 5, 'credits=' + st.credits);
  ca.send({ type: 'block' }); await sleep(250);

  ca.send({ type: 'join', filter: 'f' }); await sleep(150);
  cf3.send({ type: 'join', filter: 'any' }); await sleep(450);
  st = await liveState(a);
  check('4th match charges the last 5 credits', st.credits === 0, 'credits=' + st.credits);
  ca.send({ type: 'block' }); await sleep(250);

  // ---------- with no free matches and no credits the filter is refused ----------
  st = await liveState(a);
  check('all credits spent by matches', st.credits === 0 && st.freeMatches === 0,
    `credits=${st.credits} free=${st.freeMatches}`);
  ca.send({ type: 'join', filter: 'f' });
  await sleep(400);
  const refused = ca.events.find(e => e.type === 'error' && e.code === 'no_credits');
  check('filter refused when out of free uses and credits', Boolean(refused), refused ? refused.text : 'no error');

  // ---------- private room: two in, third refused ----------
  const p = await session(); const cpv = await client(p); await sleep(120);
  cpv.send({ type: 'createPrivate' }); await sleep(250);
  const link = cpv.events.find(e => e.type === 'privateLink');
  check('private room link created', Boolean(link), link ? link.code : 'none');
  const g1 = await session(); const cg1 = await client(g1); await sleep(100);
  const g2 = await session(); const cg2 = await client(g2); await sleep(100);
  const g3 = await session(); const cg3 = await client(g3); await sleep(100);
  cg1.send({ type: 'joinPrivate', code: link.code }); await sleep(250);
  cg2.send({ type: 'joinPrivate', code: link.code }); await sleep(450);
  cg3.send({ type: 'joinPrivate', code: link.code }); await sleep(450);
  check('private room pairs exactly two',
    cg1.events.some(e => e.type === 'matched') && cg2.events.some(e => e.type === 'matched'));
  check('private room refuses the third',
    cg3.events.some(e => e.type === 'error' && e.code === 'room_full'));

  // ---------- report closes the room and blocks ----------
  const r1 = await session(); const cr1 = await client(r1); await sleep(100);
  const r2 = await session(); const cr2 = await client(r2); await sleep(100);
  cr1.send({ type: 'join', filter: 'any' }); await sleep(150);
  cr2.send({ type: 'join', filter: 'any' }); await sleep(450);
  cr1.send({ type: 'report', reason: 'إساءة أو شتائم' }); await sleep(350);
  check('report ends the room for the other side',
    cr2.events.some(e => e.type === 'partnerLeft' && e.reason === 'reported'));

  // ---------- long message + rate limit ----------
  cr2.send({ type: 'join', filter: 'any' }); await sleep(100);
  const r3 = await session(); const cr3 = await client(r3); await sleep(100);
  cr3.send({ type: 'join', filter: 'any' }); await sleep(450);
  const long = 'ا'.repeat(1500);
  cr2.send({ type: 'msg', text: long }); await sleep(300);
  const got = cr3.events.find(e => e.type === 'msg');
  check('long message is trimmed to 1000 chars', got && got.text.length === 1000, got ? 'len=' + got.text.length : 'none');

  const health = await (await fetch(BASE + '/api/health')).json();
  out.push('health: ' + JSON.stringify(health));
  console.log(out.join('\n'));
  process.exit(out.some(l => l.startsWith('FAIL')) ? 2 : 0);
})().catch(e => { console.error('LOGIC TEST ERROR:', e.message); process.exit(1); });
