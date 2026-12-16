const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const ctx=await b.createBrowserContext(); const p=await ctx.newPage();
  p.on('framenavigated', f=>{ if(f===p.mainFrame()) console.log('[nav]', f.url()); });
  await p.setViewport({width:390,height:880,isMobile:true}); await p.setUserAgent(UA);
  await p.goto('http://127.0.0.1:'+(process.env.PORT||3000)+'/',{waitUntil:'domcontentloaded'});
  await sleep(4200);
  console.log('history.length', await p.evaluate(()=>history.length), 'state', await p.evaluate(()=>JSON.stringify(history.state)));
  await p.evaluate(()=>document.querySelector('#btnMenu').click());
  await sleep(700);
  console.log('after open: len', await p.evaluate(()=>history.length), 'state', await p.evaluate(()=>JSON.stringify(history.state)), 'url', p.url());
  await p.evaluate(()=>document.querySelector('#drawer-menu .drawer-scrim').click());
  await sleep(1500);
  console.log('after scrim: url', p.url());
  try { console.log('state now', await p.evaluate(()=>JSON.stringify(history.state))); } catch(e) { console.log('eval failed:', e.message); }
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
