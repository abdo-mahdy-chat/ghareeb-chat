const puppeteer=require('puppeteer-core');
const BASE='http://127.0.0.1:3980/';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio']});
  const mk=async()=>{const c=await b.createBrowserContext();const p=await c.newPage();await p.setViewport({width:400,height:860,isMobile:true});
    p.on('pageerror',e=>console.log('PAGEERROR',e.message)); await p.goto(BASE,{waitUntil:'domcontentloaded'}); await sleep(1000); return p;};
  const A=await mk();
  await A.evaluate(()=>document.querySelector('#btnCancel')?.click()); await sleep(400);
  await A.evaluate(()=>document.querySelector('#btnProfile').click()); await sleep(500);
  await A.evaluate(()=>{
    document.querySelector('#pfUsername').value='عبده مهدي';
    document.querySelector('#pfAvatar').value='😎';
    document.querySelector('#pfBio').value='بحب التقنية والتصميم';
    document.querySelector('#pfInterests').value='تقنية، مونتاج';
    document.querySelector('#pfPrivacy').value='public';
    document.querySelector('#pfSave').click();
  });
  await sleep(800);
  const saved=await A.evaluate(async()=>{const t=localStorage.getItem('rc_token');const r=await fetch('/api/profile?token='+encodeURIComponent(t));return (await r.json()).profile;});
  console.log('saved profile:', JSON.stringify(saved));
  const B=await mk(); await sleep(1800);
  console.log('A screen:', await A.evaluate(()=>document.querySelector('.screen.active')?.id));
  console.log('B sees partner as:', await B.evaluate(()=>document.querySelector('#partnerName')?.innerText));
  await A.screenshot({path:'/downloads/stage3-profile.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
