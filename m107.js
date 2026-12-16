const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const ctx=await b.createBrowserContext(); const p=await ctx.newPage();
  await p.setViewport({width:390,height:880}); await p.setUserAgent(UA);
  await p.goto('http://127.0.0.1:'+(process.env.PORT||3000)+'/',{waitUntil:'domcontentloaded'}); await sleep(1600);
  await p.evaluate(()=>navGo('profile')); await sleep(900);
  const d=await p.evaluate(()=>{
    const g=s=>{const e=document.querySelector(s); const c=getComputedStyle(e); const r=e.getBoundingClientRect();
      return {sel:s, x:Math.round(r.x), w:Math.round(r.width), ta:c.textAlign, dir:c.direction, disp:c.display, ai:c.alignItems, ml:c.marginLeft, mr:c.marginRight, pad:c.padding};};
    return ['.prof-wrap','.prof-head','.prof-id','#profName','.prof-av'].map(g);
  });
  console.log(JSON.stringify(d,null,1));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
