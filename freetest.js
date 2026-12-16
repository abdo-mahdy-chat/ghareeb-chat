const WebSocket=require('ws');
const {spawn}=require('child_process');
const PORT=3987, BASE=`http://127.0.0.1:${PORT}`, WSB=`ws://127.0.0.1:${PORT}/ws`;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const session=async()=> (await (await fetch(BASE+'/api/session',{method:'POST',headers:{'content-type':'application/json'},body:'{}'})).json());
const conn=t=>new Promise(res=>{const ws=new WebSocket(`${WSB}?token=${t}`);const ev=[];ws.on('message',d=>ev.push(JSON.parse(d.toString())));ws.on('open',()=>res({ws,ev,send:o=>ws.send(JSON.stringify(o))}));});
(async()=>{
  const srv=spawn('node',['server.js'],{env:{...process.env,PORT},stdio:'ignore'}); await sleep(1200);
  const a=await session(), b=await session();
  const ca=await conn(a.token), cb=await conn(b.token); await sleep(200);
  console.log('credits at start:', a.state.credits, 'free:', a.state.freeMatches);
  let matches=0;
  for(let i=0;i<5;i++){
    ca.send({type:'join',filter:'any'}); await sleep(200);
    cb.send({type:'join',filter:'any'}); await sleep(600);
    matches += ca.ev.filter(e=>e.type==='matched').length;
    ca.send({type:'skip'}); cb.send({type:'skip'}); await sleep(300);
  }
  const st=(await (await fetch(BASE+'/api/session?token='+a.token)).json()).state;
  console.log('5 rounds -> matched events:', matches, '| credits:', st.credits, 'free:', st.freeMatches);
  console.log('no_credits error seen?', ca.ev.some(e=>e.code==='no_credits') || cb.ev.some(e=>e.code==='no_credits'));
  srv.kill(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
