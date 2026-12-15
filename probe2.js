const WebSocket = require('ws');
const BASE='http://localhost:3000', WSB='ws://localhost:3000/ws';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const mk=async()=>{const r=await fetch(BASE+'/api/session',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});const s=await r.json();
    const ws=new WebSocket(`${WSB}?token=${s.token}`);const ev=[];ws.on('message',d=>ev.push(JSON.parse(d.toString())));
    await new Promise(r2=>ws.on('open',r2));return {s,ws,ev,send:o=>ws.send(JSON.stringify(o))};};
  const a=await mk(), b=await mk();
  a.send({type:'join',filter:'any'}); await sleep(150); b.send({type:'join',filter:'any'}); await sleep(400);
  console.log('matched:', a.ev.some(e=>e.type==='matched'), b.ev.some(e=>e.type==='matched'));
  b.send({type:'typing',on:true}); await sleep(400);
  console.log('A got typing:', JSON.stringify(a.ev.filter(e=>e.type==='typing')));
  process.exit(0);
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
