const WebSocket = require('ws');
const BASE='http://localhost:3000';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const mk=async()=>{const r=await fetch(BASE+'/api/session',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});const s=await r.json();
    const ws=new WebSocket('ws://localhost:3000/ws?token='+s.token);const ev=[];ws.on('message',d=>ev.push(JSON.parse(d.toString())));
    await new Promise(r2=>ws.on('open',r2));return {ws,ev};};
  const a=await mk(); await sleep(300);
  const b=await mk(); await sleep(400);
  const aCounts=a.ev.filter(e=>e.type==='online').map(e=>e.count);
  const bReady=b.ev.find(e=>e.type==='ready');
  console.log('A online events:', JSON.stringify(aCounts), 'B ready online:', bReady && bReady.online);
  b.ws.close(); await sleep(500);
  console.log('A online after B left:', JSON.stringify(a.ev.filter(e=>e.type==='online').map(e=>e.count)));
  process.exit(0);
})();
