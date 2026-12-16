const WebSocket=require('ws');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const B='http://127.0.0.1:3997', W='ws://127.0.0.1:3997/ws?token=';
async function sess(headers={}){const r=await fetch(B+'/api/session',{method:'POST',headers:{'content-type':'application/json',...headers},body:'{}'});const d=await r.json();return d.token;}
async function login(){const r=await fetch(B+'/api/admin/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({password:'t'})});return r.headers.get('set-cookie').split(';')[0];}
function conn(t){const w=new WebSocket(W+encodeURIComponent(t));w.on('error',()=>{});return w;}
(async()=>{
  const cookie=await login();
  const ownerTok=await sess({cookie});      // صاحب الموقع بيفتح الموقع وعنده كوكي الإدارة
  const normalTok=await sess({});
  const w1=conn(ownerTok), w2=conn(normalTok);
  let a=false,b=false,err=null;
  w1.on('message',m=>{const d=JSON.parse(m);if(d.type==='matched')a=true;if(d.type==='error')err=d.text;});
  w2.on('message',m=>{const d=JSON.parse(m);if(d.type==='matched')b=true;});
  await sleep(500);
  w1.send(JSON.stringify({type:'join',filter:'any'})); await sleep(150);
  w2.send(JSON.stringify({type:'join',filter:'any'}));
  for(let i=0;i<25;i++){await sleep(200); if(a&&b) break;}
  console.log('owner(admin cookie) + زائر عادي -> matched=', a&&b, '| error banner:', err);
  const st=await (await fetch(B+'/api/stats')).json();
  console.log('stats online/visitors:', st.online, st.visitors);
  process.exit(0);
})();
