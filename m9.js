const WebSocket=require('ws');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const B='http://127.0.0.1:3983', W='ws://127.0.0.1:3983/ws?token=';
async function mk(){const r=await fetch(B+'/api/session',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});const d=await r.json();return d.token;}
async function run(label,j1,j2){
  const t1=await mk(), t2=await mk();
  const w1=new WebSocket(W+encodeURIComponent(t1)), w2=new WebSocket(W+encodeURIComponent(t2));
  const got={a:false,b:false};
  w1.on('message',m=>{const d=JSON.parse(m);if(d.type==='matched')got.a=true;});
  w2.on('message',m=>{const d=JSON.parse(m);if(d.type==='matched')got.b=true;});
  w1.on('error',()=>{}); w2.on('error',()=>{});
  await sleep(600);
  const t0=Date.now();
  w1.send(JSON.stringify(j1)); await sleep(150);
  w2.send(JSON.stringify(j2));
  for(let i=0;i<60;i++){await sleep(100); if(got.a&&got.b) break;}
  console.log(`${label}: matched=${got.a&&got.b} in ${Date.now()-t0}ms`);
  w1.close(); w2.close(); await sleep(200);
}
(async()=>{
  await run('عبده filter=f بدون نوع  vs  صاحبه any', {type:'join',filter:'f'}, {type:'join',filter:'any'});
  await run('ولد يدور بنت vs ولد يدور بنت (تعارض حقيقي)', {type:'join',gender:'m',filter:'f'}, {type:'join',gender:'m',filter:'f'});
  await run('ولد يدور بنت vs بنت تدور ولد', {type:'join',gender:'m',filter:'f'}, {type:'join',gender:'f',filter:'m'});
  process.exit(0);
})();
