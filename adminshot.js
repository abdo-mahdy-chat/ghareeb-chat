const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio']});
  const p=await b.newPage(); await p.setViewport({width:400,height:900,isMobile:true});
  p.on('pageerror',e=>console.log('PAGEERROR',e.message));
  await p.goto('http://127.0.0.1:3975/admin',{waitUntil:'domcontentloaded'}); await sleep(600);
  await p.type('#passInput','t'); await p.click('button[type=submit]'); await sleep(1200);
  await p.screenshot({path:'/downloads/stage5-admin.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
