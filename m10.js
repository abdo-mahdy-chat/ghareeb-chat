const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:1200,height:900});
  p.on('pageerror',e=>console.log('PAGEERR',e.message));
  await p.goto('http://127.0.0.1:3990/admin',{waitUntil:'domcontentloaded'}); await sleep(800);
  await p.type('#passInput','t'); await p.click('#loginForm button[type=submit]'); await sleep(2500);
  console.log('dash visible:', await p.evaluate(()=>!document.querySelector('#dash').classList.contains('hidden')));
  console.log('sound btn:', await p.evaluate(()=>document.querySelector('#btnSound').textContent));
  // زائر جديد يدخل
  const ctx2 = await b.createBrowserContext(); const p2 = await ctx2.newPage();
  await p2.goto('http://127.0.0.1:3990/',{waitUntil:'domcontentloaded'}); await sleep(1500);
  await sleep(5000);
  console.log('toast text:', await p.evaluate(()=>document.querySelector('#toast').textContent));
  await p.screenshot({path:'/downloads/visitor-alert.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
