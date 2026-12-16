const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const ctx=await b.createBrowserContext(); const p=await ctx.newPage();
  p.on('framenavigated', f=>{ if(f===p.mainFrame()) console.log('[nav]', Date.now()%100000, f.url()); });
  await p.setViewport({width:390,height:880,isMobile:true}); await p.setUserAgent(UA);
  await p.goto('http://127.0.0.1:'+(process.env.PORT||3000)+'/',{waitUntil:'domcontentloaded'});
  await sleep(3000);
  await p.evaluate(async()=>{const rs=await navigator.serviceWorker.getRegistrations(); for(const r of rs) await r.unregister();});
  console.log('sw unregistered, waiting');
  await sleep(3000);
  console.log('click menu at', Date.now()%100000);
  await p.evaluate(()=>document.querySelector('#btnMenu').click());
  await sleep(2000);
  console.log('drawer on:', await p.evaluate(()=>document.querySelector('#drawer-menu').classList.contains('on')));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
