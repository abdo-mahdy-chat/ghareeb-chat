const WebSocket=require('ws');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const B='http://127.0.0.1:3994', W='ws://127.0.0.1:3994/ws?token=';
async function sess(headers={},url=''){const r=await fetch(B+'/api/session'+url,{method:'POST',headers:{'content-type':'application/json',...headers},body:'{}'});const d=await r.json();return d.token;}
async function login(){const r=await fetch(B+'/api/admin/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({password:'t'})});return r.headers.get('set-cookie').split(';')[0];}
function conn(t){const w=new WebSocket(W+encodeURIComponent(t));w.on('error',()=>{});return w;}
async function tryMatch(t1,t2,label){
  const w1=conn(t1), w2=conn(t2); let a=false,b=false;
  w1.on('message',m=>{const d=JSON.parse(m);if(d.type==='matched')a=true;});
  w2.on('message',m=>{const d=JSON.parse(m);if(d.type==='matched')b=true;});
  await sleep(500); const t0=Date.now();
  w1.send(JSON.stringify({type:'join',filter:'any'})); await sleep(150);
  w2.send(JSON.stringify({type:'join',filter:'any'}));
  for(let i=0;i<25;i++){await sleep(200); if(a&&b) break;}
  console.log(`${label}: matched=${a&&b} in ${Date.now()-t0}ms`);
  w1.close(); w2.close(); await sleep(200);
}
(async()=>{
  const cookie=await login();
  const adminTok=await sess({cookie});
  const ownerTok=await sess({cookie},'?owner=1');
  const normalTok=await sess({});
  // العدادات
  let st=await (await fetch(B+'/api/stats')).json();
  console.log('stats (expected: internal hidden):', JSON.stringify(st));
  // جلسة أدمن + زائر عادي => المفروض متتطابقش
  await tryMatch(adminTok, normalTok, 'admin-cookie vs زائر عادي (لازم false)');
  // زائرين عاديين => تتطابق
  const n2=await sess({});
  await tryMatch(normalTok, n2, 'زائر عادي vs زائر عادي (لازم true)');
  // وضع صاحب الموقع ?owner=1 => يتطابق
  const n3=await sess({});
  await tryMatch(ownerTok, n3, 'owner=1 vs زائر عادي (لازم true)');
  process.exit(0);
})();
