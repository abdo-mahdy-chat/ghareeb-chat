const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio']});
  const p=await b.newPage();
  await p.setViewport({width:400,height:860,isMobile:true});
  const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  const r=await p.goto('http://127.0.0.1:3997/',{waitUntil:'domcontentloaded'});
  await sleep(1200);
  const info=await p.evaluate(()=>({
    title:document.title,
    brand:document.querySelector('header')?.innerText.replace(/\s+/g,' ').trim().slice(0,60),
    startBtn:!!document.querySelector('#btnStart'),
    online:document.querySelector('#onlineCount')?.textContent,
    token:!!localStorage.getItem('rc_token'),
    wsState: window.ws ? 'exposed' : 'n/a'
  }));
  console.log('HTTP', r.status(), JSON.stringify(info));
  console.log('pageerrors', errs.length ? errs : 'none');
  await p.screenshot({path:'/downloads/zip-verified.png'});
  // admin page
  const a=await b.newPage();
  const ra=await a.goto('http://127.0.0.1:3997/admin',{waitUntil:'domcontentloaded'});
  await sleep(600);
  console.log('admin HTTP', ra.status(), (await a.title()));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1);});
