const WebSocket=require('ws');
const {spawn}=require('child_process');
const PORT=3993, BASE=`http://127.0.0.1:${PORT}`, WSB=`ws://127.0.0.1:${PORT}/ws`;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const session=async()=> (await (await fetch(BASE+'/api/session',{method:'POST',headers:{'content-type':'application/json'},body:'{}'})).json());
function conn(token){
  const ws=new WebSocket(`${WSB}?token=${token}`); const c={ws,closed:false,events:[]};
  ws.on('message',d=>c.events.push(JSON.parse(d.toString())));
  ws.on('close',()=>{c.closed=true;});
  return new Promise(r=>ws.on('open',()=>r(c)));
}
const health=async()=>await (await fetch(BASE+'/api/health')).json();
(async()=>{
  const srv=spawn('node',['server.js'],{env:{...process.env,PORT},stdio:'ignore'}); await sleep(1200);
  const s=await session();
  const a=await conn(s.token); await sleep(200);
  a.ws.send(JSON.stringify({type:'join',filter:'any'})); await sleep(300);
  console.log('1) tab1 joined:', JSON.stringify(await health()));
  const b2=await conn(s.token); await sleep(500);
  const h2=await health();
  console.log('2) tab2 opened same token -> tab1 closed?', a.closed, '| tab1 got replaced?', a.events.some(e=>e.type==='replaced'), '| queue still:', h2.queue, '(expect 1)');
  const o=await session(); const co=await conn(o.token); await sleep(200);
  co.ws.send(JSON.stringify({type:'join',filter:'any'})); await sleep(700);
  console.log('3) other visitor joined -> tab2 matched?', b2.events.some(e=>e.type==='matched'), '| other matched?', co.events.some(e=>e.type==='matched'), '| rooms:', (await health()).rooms);
  srv.kill(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
