const WebSocket=require('ws');
const {spawn}=require('child_process');
const PORT=3994, BASE=`http://127.0.0.1:${PORT}`, WSB=`ws://127.0.0.1:${PORT}/ws`;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const session=async()=> (await (await fetch(BASE+'/api/session',{method:'POST',headers:{'content-type':'application/json'},body:'{}'})).json());
function conn(token,label){
  const ws=new WebSocket(`${WSB}?token=${token}`); const c={ws,closed:0,events:[]};
  ws.on('message',d=>c.events.push(JSON.parse(d.toString())));
  ws.on('close',()=>{c.closed++;});
  return new Promise(r=>ws.on('open',()=>r(c)));
}
const health=async()=>await (await fetch(BASE+'/api/health')).json();
(async()=>{
  const srv=spawn('node',['server.js'],{env:{...process.env,PORT},stdio:'ignore'}); await sleep(1200);
  const s=await session();
  const a=await conn(s.token,'tab1'); await sleep(200);
  a.ws.send(JSON.stringify({type:'join',filter:'any'})); await sleep(300);
  console.log('after tab1 join:', JSON.stringify(await health()));
  // التاب التاني بيفتح بنفس التوكن (نفس المتصفح)
  const b2=await conn(s.token,'tab2'); await sleep(500);
  console.log('tab1 socket closed by server?', a.closed>0, '| health:', JSON.stringify(await health()));
  console.log('tab2 got matched/queued events:', b2.events.map(e=>e.type).join(','));
  await sleep(600); console.log('health after 0.6s:', JSON.stringify(await health()));
  // محاكاة إعادة اتصال التاب القديم زي الواجهة (كل 1.5 ثانية)
  let reconnects=0; const origClosed=a.closed;
  for(let i=0;i<3;i++){ await sleep(1500); const c=await conn(s.token,'re'); reconnects++; await sleep(100); c.ws.close(); }
  console.log('reconnects done:', reconnects, '| tab1 closes total:', a.closed, '| tab2 closed?', b2.closed);
  console.log('final health:', JSON.stringify(await health()));
  srv.kill(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
