const WebSocket=require('ws');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const B='http://4002'.replace('4002','127.0.0.1:4002'), W='ws://127.0.0.1:4002/ws?token=';
const UA='Mozilla/5.0 (Linux; Android 13; SM-A536B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
async function mk(){const r=await fetch(B+'/api/session',{method:'POST',headers:{'content-type':'application/json','user-agent':UA},body:'{}'});const d=await r.json();return d.token;}
async function health(){const r=await fetch(B+'/api/health');return r.json();}
(async()=>{
  const t1=await mk(), t2=await mk();
  const silent=new WebSocket(W+encodeURIComponent(t1)); silent.on('error',()=>{});
  const active=new WebSocket(W+encodeURIComponent(t2)); active.on('error',()=>{});
  const ping=setInterval(()=>{ if(active.readyState===1) active.send(JSON.stringify({type:'ping'})); }, 3000);
  await sleep(600);
  silent.send(JSON.stringify({type:'join',filter:'any'}));
  active.send(JSON.stringify({type:'join',filter:'any'}));
  await sleep(1500);
  console.log('both queued ->', JSON.stringify(await health()));
  await sleep(12000);
  console.log('after 13.5s (silent should be dropped, active kept) ->', JSON.stringify(await health()));
  clearInterval(ping); silent.close(); active.close();
  process.exit(0);
})();
