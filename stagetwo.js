const puppeteer=require('puppeteer-core');
const BASE='http://127.0.0.1:3983/';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio']});
  const mk=async()=>{const c=await b.createBrowserContext();const p=await c.newPage();await p.setViewport({width:400,height:860,isMobile:true});
    p.on('pageerror',e=>console.log('PAGEERROR',e.message)); await p.goto(BASE,{waitUntil:'domcontentloaded'}); await sleep(1200); return p;};
  const A=await mk(), B=await mk(); await sleep(2000);
  console.log('screens:', await A.evaluate(()=>document.querySelector('.screen.active')?.id), await B.evaluate(()=>document.querySelector('.screen.active')?.id));
  await A.evaluate(()=>{const i=document.querySelector('#msgInput');i.value='أهلاً، رسالة أولى';document.querySelector('#msgForm').dispatchEvent(new Event('submit',{cancelable:true}));});
  await sleep(600);
  await B.evaluate(()=>{const i=document.querySelector('#msgInput');i.value='وصلت، رد تاني';document.querySelector('#msgForm').dispatchEvent(new Event('submit',{cancelable:true}));});
  await sleep(800);
  console.log('B messages:', JSON.stringify(await B.evaluate(()=>[...document.querySelectorAll('#messages .msg')].map(e=>e.className+' :: '+e.innerText.replace(/\n/g,' | ')))));
  console.log('B conn:', await B.evaluate(()=>document.querySelector('#connState').innerText));
  await A.screenshot({path:'/downloads/stage2-chat.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
