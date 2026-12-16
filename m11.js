const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:1200,height:820});
  await p.goto('http://127.0.0.1:3991/admin',{waitUntil:'domcontentloaded'}); await sleep(700);
  await p.type('#passInput','t'); await p.click('#loginForm button[type=submit]'); await sleep(2000);
  const ctx2=await b.createBrowserContext(); const p2=await ctx2.newPage();
  await p2.goto('http://127.0.0.1:3991/',{waitUntil:'domcontentloaded'});
  for(let i=0;i<14;i++){ await sleep(400); const on=await p.evaluate(()=>document.querySelector('#toast').classList.contains('on')); if(on) break; }
  await p.screenshot({path:'/downloads/visitor-alert2.png'});
  console.log('toast on:', await p.evaluate(()=>document.querySelector('#toast').classList.contains('on')), '|', await p.evaluate(()=>document.querySelector('#toast').textContent), '| btn:', await p.evaluate(()=>document.querySelector('#btnSound').textContent));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
