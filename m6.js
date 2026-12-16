const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const mk=async()=>{const c=await b.createBrowserContext();const p=await c.newPage();await p.setViewport({width:400,height:880,isMobile:true});await p.goto('http://127.0.0.1:3979/',{waitUntil:'domcontentloaded'});await sleep(1200);return p;};
  const p1=await mk(), p2=await mk();
  // p1: بيختار "بتدور على: بنت" من غير ما يحدد نوعه (نفس حالة عبده بالظبط)
  await p1.evaluate(()=>{const btns=[...document.querySelectorAll('[data-look]')]; if(btns.length) btns.find(b=>b.dataset.look==='f')?.click();});
  const t0=Date.now();
  await p1.evaluate(()=>document.querySelector('#btnStart').click());
  await sleep(250);
  await p2.evaluate(()=>document.querySelector('#btnStart').click());
  let ok=false;
  for(let i=0;i<40;i++){ await sleep(250);
    ok = await p1.evaluate(()=>document.querySelector('#screen-chat').classList.contains('active')) && await p2.evaluate(()=>document.querySelector('#screen-chat').classList.contains('active'));
    if(ok) break; }
  console.log('filter=f vs any matched?', ok, 'in', Date.now()-t0, 'ms');
  console.log('p1 queue nums:', await p1.evaluate(()=>{const q=document.querySelector('#queueOnline');return q?q.textContent:'-'}));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
