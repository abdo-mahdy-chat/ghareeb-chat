const puppeteer=require('puppeteer-core');
const BASE='http://127.0.0.1:3989/';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio']});
  const mk=async()=>{const c=await b.createBrowserContext();const p=await c.newPage();await p.setViewport({width:400,height:860,isMobile:true});
    p.on('pageerror',e=>console.log('PAGEERROR',e.message)); await p.goto(BASE,{waitUntil:'domcontentloaded'}); await sleep(800); return p;};
  const A=await mk(), B=await mk(); await sleep(1800);
  await A.screenshot({path:'/downloads/stage1-chat.png'});
  // نرجع للصفحة الرئيسية
  await A.evaluate(()=>document.querySelector('#btnCancel').click()); await sleep(600);
  await A.evaluate(()=>window.scrollTo(0,0)); await sleep(400);
  const stats=await A.evaluate(()=>({o:document.getElementById('statOnline').textContent,m:document.getElementById('statMatches').textContent,v:document.getElementById('statVisitors').textContent}));
  console.log('stats:', stats, '| screen:', await A.evaluate(()=>document.querySelector('.screen.active')?.id));
  await A.screenshot({path:'/downloads/stage1-home.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
