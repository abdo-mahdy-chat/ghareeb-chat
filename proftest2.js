const puppeteer=require('puppeteer-core');
const BASE='http://127.0.0.1:3979/';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio']});
  const mk=async()=>{const c=await b.createBrowserContext();const p=await c.newPage();await p.setViewport({width:400,height:860,isMobile:true});
    p.on('pageerror',e=>console.log('PAGEERROR',e.message)); await p.goto(BASE,{waitUntil:'domcontentloaded'}); await sleep(1000); return p;};
  const A=await mk();
  const t=await A.evaluate(()=>localStorage.getItem('rc_token'));
  await A.evaluate(async(tk)=>{await fetch('/api/profile',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token:tk,username:'عبده مهدي',avatar:'😎',bio:'بحب التقنية',interests:'تقنية',privacy:'public'})});}, t);
  await sleep(400);
  const B=await mk(); await sleep(1800);
  console.log('A screen:', await A.evaluate(()=>document.querySelector('.screen.active')?.id), '| B screen:', await B.evaluate(()=>document.querySelector('.screen.active')?.id));
  console.log('B sees partner:', await B.evaluate(()=>document.querySelector('#partnerName')?.innerText.replace(/\s+/g,' ')));
  console.log('A sees partner:', await A.evaluate(()=>document.querySelector('#partnerName')?.innerText.replace(/\s+/g,' ')));
  await B.screenshot({path:'/downloads/stage3-name.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
