const WebSocket=require('ws');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const B='http://127.0.0.1:4003', W='ws://127.0.0.1:4003/ws?token=';
const UA='Mozilla/5.0 (Linux; Android 13; SM-A536B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
async function mk(){const r=await fetch(B+'/api/session',{method:'POST',headers:{'content-type':'application/json','user-agent':UA},body:'{}'});const d=await r.json();return d.token;}
async function health(){return (await (await fetch(B+'/api/health')).json());}
(async()=>{
  // 1) جلسة ساكتة في الطابور
  const t1=await mk(); const silent=new WebSocket(W+encodeURIComponent(t1)); silent.on('error',()=>{});
  await sleep(500); silent.send(JSON.stringify({type:'join',filter:'any'}));
  await sleep(1500); console.log('silent queued ->', JSON.stringify(await health()));
  await sleep(11000); console.log('after 12.5s silent ->', JSON.stringify(await health()));
  // 2) جلسة بتبعت ping
  const t2=await mk(); const active=new WebSocket(W+encodeURIComponent(t2)); active.on('error',()=>{});
  const ping=setInterval(()=>{ if(active.readyState===1) active.send(JSON.stringify({type:'ping'})); },2500);
  await sleep(500); active.send(JSON.stringify({type:'join',filter:'any'}));
  await sleep(12000); console.log('active with ping after 12s ->', JSON.stringify(await health()));
  clearInterval(ping); silent.close(); active.close(); process.exit(0);
})();
