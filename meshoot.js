const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio']});
  const p=await b.newPage(); await p.setViewport({width:400,height:900,isMobile:true});
  p.on('pageerror',e=>console.log('PAGEERROR',e.message));
  await p.goto('http://127.0.0.1:3974/',{waitUntil:'domcontentloaded'}); await sleep(1200);
  const t=await p.evaluate(()=>localStorage.getItem('rc_token'));
  await p.evaluate(async tk=>{await fetch('/api/profile',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token:tk,username:'عبده مهدي',avatar:'😎',bio:'بحب التقنية',interests:'تقنية',privacy:'public'})});},t);
  await p.reload({waitUntil:'domcontentloaded'}); await sleep(1500);
  console.log('header avatar:', await p.evaluate(()=>document.querySelector('#btnProfileTop').innerText), '| title:', await p.evaluate(()=>document.querySelector('#btnProfileTop').title));
  await p.evaluate(()=>document.querySelector('#btnCancel')?.click()); await sleep(400);
  await p.evaluate(()=>document.querySelector('#btnProfileTop').click()); await sleep(500);
  console.log('profile modal open?', await p.evaluate(()=>document.querySelector('#modal-profile').classList.contains('on')));
  await p.evaluate(()=>document.querySelectorAll('[data-close]').forEach(b=>b.click())); await sleep(300);
  await p.screenshot({path:'/downloads/stage5-header.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
