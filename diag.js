const puppeteer=require('puppeteer-core');
const BASE='https://ghareeb-chat.onrender.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let cookie='';
const login=async()=>{const r=await fetch(BASE+'/api/admin/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({password:'abdo'})});
  const sc=r.headers.getSetCookie?r.headers.getSetCookie():[]; cookie=(sc[0]||'').split(';')[0]; return r.status;};
const adminQueue=async()=>{const r=await fetch(BASE+'/api/admin/queue',{headers:{cookie}}); return r.status===200?await r.json():{error:r.status};};
const health=async()=>await (await fetch(BASE+'/api/health')).json();
(async()=>{
  console.log('admin login status:', await login());
  console.log('=== QUEUE BEFORE ===');
  console.log(JSON.stringify(await adminQueue(),null,1));
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio']});
  const mk=async(n)=>{const c=await b.createBrowserContext();const p=await c.newPage();
    p.setDefaultNavigationTimeout(90000); await p.setViewport({width:400,height:860,isMobile:true});
    p.on('pageerror',e=>console.log(n,'PAGEERROR',e.message));
    await p.goto(BASE+'/',{waitUntil:'domcontentloaded'}); await sleep(1500); return p;};
  const A=await mk('A'); const B=await mk('B');
  await A.click('#btnStart'); await sleep(800); await B.click('#btnStart');
  let matched=false;
  for(let i=0;i<20;i++){await sleep(500);
    const a=await A.evaluate(()=>document.querySelector('#screen-chat').classList.contains('active'));
    const c=await B.evaluate(()=>document.querySelector('#screen-chat').classList.contains('active'));
    if(a&&c){matched=true;break;}}
  console.log('MATCH?',matched,'| health:',JSON.stringify(await health()));
  if(matched){
    console.log('A partner:',await A.evaluate(()=>document.querySelector('#partnerName').innerText.replace(/\s+/g,' ').trim()));
    console.log('B partner:',await B.evaluate(()=>document.querySelector('#partnerName').innerText.replace(/\s+/g,' ').trim()));
    await A.click('#msgInput'); await A.type('#msgInput','اختبار المطابقة — من النافذة الأولى'); await A.keyboard.press('Enter'); await sleep(1000);
    await B.click('#msgInput'); await B.type('#msgInput','وصلت — من النافذة التانية'); await B.keyboard.press('Enter'); await sleep(1000);
    console.log('B استلم:',JSON.stringify(await B.evaluate(()=>[...document.querySelectorAll('#messages .msg.them')].map(e=>e.innerText))));
    console.log('A استلم:',JSON.stringify(await A.evaluate(()=>[...document.querySelectorAll('#messages .msg.them')].map(e=>e.innerText))));
  } else {
    console.log('A screen:',await A.evaluate(()=>document.querySelector('.screen.active')?.id),'| B screen:',await B.evaluate(()=>document.querySelector('.screen.active')?.id));
    console.log('=== QUEUE DURING ==='); console.log(JSON.stringify(await adminQueue(),null,1));
  }
  await A.screenshot({path:'/downloads/live-diag-A.png'}); await B.screenshot({path:'/downloads/live-diag-B.png'});
  await b.close();
  await sleep(1500);
  console.log('health after close:',JSON.stringify(await health()));
  process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
