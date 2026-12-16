const WebSocket=require('ws');
const PORT=3997, BASE=`http://127.0.0.1:${PORT}`;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function session(invite){const r=await fetch(BASE+'/api/session',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({invite:invite||null})});return r.json();}
async function client(s){const ws=new WebSocket(`ws://127.0.0.1:${PORT}/ws?token=${s.token}`);const events=[];ws.on('message',d=>events.push(JSON.parse(d.toString())));await new Promise(r=>ws.on('open',r));return {ws,events,send:o=>ws.send(JSON.stringify(o))};}
(async()=>{
  const a=await session(); const b=await session();
  const ca=await client(a), cb=await client(b); await sleep(150);
  ca.send({type:'join',filter:'any'}); cb.send({type:'join',filter:'any'}); await sleep(1500);
  console.log('A matched events:', ca.events.filter(e=>e.type==='matched').length);
  console.log('B matched events:', cb.events.filter(e=>e.type==='matched').length);
  const st=(await (await fetch(BASE+'/api/session?token='+a.token)).json()).state;
  console.log('A state free/credits:', st.freeMatches, st.credits);
  process.exit(0);
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
