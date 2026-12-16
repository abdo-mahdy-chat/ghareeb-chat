const WebSocket=require('ws');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const B='http://127.0.0.1:3982', W='ws://127.0.0.1:3982/ws?token=';
async function mk(){const r=await fetch(B+'/api/session',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});const d=await r.json();return d.token;}
async function run(f1,f2){
  const t1=await mk(), t2=await mk();
  const w1=new WebSocket(W+encodeURIComponent(t1)), w2=new WebSocket(W+encodeURIComponent(t2));
  const got={a:false,b:false};
  w1.on('message',m=>{if(JSON.parse(m).type==='matched')got.a=true;});
  w2.on('message',m=>{if(JSON.parse(m).type==='matched')got.b=true;});
  w1.on('error',()=>{}); w2.on('error',()=>{});
  await sleep(600);
  const t0=Date.now();
  w1.send(JSON.stringify({type:'join',filter:f1})); await sleep(150);
  w2.send(JSON.stringify({type:'join',filter:f2}));
  for(let i=0;i<50;i++){await sleep(100); if(got.a&&got.b) break;}
  console.log(`filters ${f1} vs ${f2}: matched=${got.a&&got.b} in ${Date.now()-t0}ms`);
  w1.close(); w2.close(); await sleep(200);
}
(async()=>{ await run('f','any'); await run('any','any'); await run('m','f'); process.exit(0); })();
