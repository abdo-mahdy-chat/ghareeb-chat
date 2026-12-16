const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const ctx=await b.createBrowserContext(); const p=await ctx.newPage();
  await p.setViewport({width:390,height:880,isMobile:true}); await p.setUserAgent(UA);
  await p.goto('http://127.0.0.1:'+(process.env.PORT||3000)+'/',{waitUntil:'domcontentloaded'});
  await sleep(4000);
  await p.evaluate(()=>{window.__marker='alive';});
  await p.evaluate(()=>document.querySelector('#btnMenu').click());
  await sleep(800);
  console.log('after open marker:', await p.evaluate(()=>window.__marker||'GONE'), 'on:', await p.evaluate(()=>document.querySelector('#drawer-menu').classList.contains('on')));
  await p.evaluate(()=>{window.__marker2='alive2'; document.querySelector('#drawer-menu .drawer-scrim').click();});
  await sleep(1500);
  try {
    console.log('after close marker2:', await p.evaluate(()=>window.__marker2||'GONE'), 'on:', await p.evaluate(()=>document.querySelector('#drawer-menu').classList.contains('on')));
  } catch(e){ console.log('eval err:', e.message); }
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
