const WebSocket=require('ws');
const PORT=3997, BASE=`http://127.0.0.1:${PORT}`;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function session(invite){const r=await fetch(BASE+'/api/session',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({invite:invite||null})});return r.json();}
async function liveState(s){const r=await fetch(BASE+'/api/session?token='+s.token);return (await r.json()).state;}
async function client(s){const ws=new WebSocket(`ws://127.0.0.1:${PORT}/ws?token=${s.token}`);const events=[];ws.on('message',d=>events.push(JSON.parse(d.toString())));await new Promise(r=>ws.on('open',r));return {ws,events,send:o=>ws.send(JSON.stringify(o))};}
(async()=>{
  const a=await session(); const b=await session(a.state.inviteCode); await sleep(200);
  const ca=await client(a), cb=await client(b); await sleep(150);
  ca.send({type:'setGender',gender:'m'}); cb.send({type:'setGender',gender:'m'});
  ca.send({type:'join',filter:'f'}); await sleep(120); cb.send({type:'join',filter:'any'}); await sleep(400);
  const c=await session(); const cc=await client(c); await sleep(120);
  cc.send({type:'setGender',gender:'f'}); cc.send({type:'join',filter:'any'}); await sleep(500);
  let st=await liveState(a); console.log('after match1: free',st.freeMatches,'credits',st.credits,'ca matched', ca.events.filter(e=>e.type==='matched').length);
  ca.send({type:'block'}); await sleep(250);
  cc.send({type:'join',filter:'any'}); await sleep(500);
  console.log('cc matched after rejoin', cc.events.filter(e=>e.type==='matched').length);
  ca.send({type:'cancel'}); cc.send({type:'cancel'}); await sleep(200);
  const f1=await session(); const cf1=await client(f1); await sleep(120);
  cf1.send({type:'setGender',gender:'f'});
  ca.send({type:'join',filter:'f'}); await sleep(150);
  console.log('ca after join, before partner:', 'free',(await liveState(a)).freeMatches,'credits',(await liveState(a)).credits);
  cf1.send({type:'join',filter:'any'}); await sleep(450);
  st=await liveState(a);
  console.log('after match2: free',st.freeMatches,'credits',st.credits,'ca matched',ca.events.filter(e=>e.type==='matched').length);
  console.log('ca events:', ca.events.map(e=>e.type).join(','));
  process.exit(0);
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
