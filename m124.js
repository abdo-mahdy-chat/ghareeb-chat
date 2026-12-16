const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const PORT=process.env.PORT||3000;
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  for (const w of [390,1280]) {
    const p=await b.newPage();
    await p.setViewport({width:w,height:900,isMobile:w<600}); await p.setUserAgent(UA);
    await b.defaultBrowserContext().overridePermissions('http://127.0.0.1:'+PORT,['notifications']);
    await p.goto('http://127.0.0.1:'+PORT+'/',{waitUntil:'domcontentloaded'}); await sleep(3000);
    await p.evaluate(()=>navGo('settings')); await sleep(1200);
    await p.evaluate(()=>document.querySelector('#setPushToggle').click()); await sleep(3500);
    await p.screenshot({path:`/tmp/set-${w}.png`});
    const st=await p.evaluate(()=>({state:(document.querySelector('#setPushState')||{}).textContent,checked:document.querySelector('#setPushToggle').getAttribute('aria-checked'),ovf:document.body.scrollWidth-innerWidth}));
    console.log(w, JSON.stringify(st));
    await p.evaluate(()=>document.querySelector('#setPushToggle').click()); await sleep(1500);
    await p.close();
  }
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
