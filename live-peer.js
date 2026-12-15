// Live-URL counterpart: joins the public queue as a second user and chats.
const WebSocket = require('ws');
const BASE = 'https://ghareeb-chat.onrender.com';
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const r = await fetch(BASE + '/api/session', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({})
  });
  const s = await r.json();
  const ws = new WebSocket(BASE.replace('https', 'wss') + '/ws?token=' + s.token);
  ws.on('message', async d => {
    const m = JSON.parse(d.toString());
    console.log('EVENT', JSON.stringify(m).slice(0, 200));
    if (m.type === 'matched') {
      await sleep(700);
      ws.send(JSON.stringify({ type: 'msg', text: 'أهلاً! أنا من التست بتاع الرابط الحقيقي' }));
    }
    if (m.type === 'msg' && !m.mine) {
      await sleep(600);
      ws.send(JSON.stringify({ type: 'msg', text: 'تمام، وصلتني رسالتك — الشات شغال على onrender' }));
    }
  });
  await new Promise(res => ws.on('open', res));
  ws.send(JSON.stringify({ type: 'join', filter: 'any' }));
  console.log('queued as', s.token.slice(0, 6));
  setTimeout(() => { console.log('done'); process.exit(0); }, 90000);
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
