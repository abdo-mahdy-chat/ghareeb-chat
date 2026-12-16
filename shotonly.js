const puppeteer=require('puppeteer-core');
const BASE='http://127.0.0.1:3989/';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio']});
  const mk=async()=>{const c=await b.createBrowserContext();const p=await c.newPage();await p.setViewport({width:400,height:860,isMobile:true});
    p.on('pageerror',e=>console.log('PAGEERROR',e.message)); await p.goto(BASE,{waitUntil:'domcontentloaded'}); await sleep(900); return p;};
  const A=await mk();
  console.log('stats on page:', await A.evaluate(()=>({online:document.getElementById('statOnline').textContent, matches:document.getElementById('statMatches').textContent, visitors:document.getElementById('statVisitors').textContent})));
  await A.screenshot({path:'/downloads/home-new.png'});
  const B=await mk(); await sleep(1500);
  console.log('A screen:', await A.evaluate(()=>document.querySelector('.screen.active')?.id), '| B screen:', await B.evaluate(()=>document.querySelector('.screen.active')?.id));
  await A.evaluate(()=>{const i=document.querySelector('#msgInput'); if(i){i.value='مرحبا'; document.querySelector('#msgForm').dispatchEvent(new Event('submit',{cancelable:true}));}});
  await sleep(700);
  await A.screenshot({path:'/downloads/chat-new.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
