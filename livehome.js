const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio']});
  const p=await b.newPage();
  await p.setViewport({width:400,height:900,isMobile:true});
  await p.setRequestInterception(true);
  p.on('request', r => (r.url().includes('/api/session') ? r.abort() : r.continue()));
  p.on('pageerror', e => console.log('PAGEERROR', e.message));
  await p.goto('https://ghareeb-chat.onrender.com/',{waitUntil:'domcontentloaded',timeout:60000});
  await sleep(1500);
  console.log('screen:', await p.evaluate(()=>document.querySelector('.screen.active')?.id));
  await p.screenshot({path:'/downloads/live-home.png'});
  await p.evaluate(()=>window.scrollTo(0,620)); await sleep(300);
  await p.screenshot({path:'/downloads/live-home2.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
