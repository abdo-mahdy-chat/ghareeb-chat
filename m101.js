const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  for (const w of [360,390,420,430]) {
    const ctx=await b.createBrowserContext(); const p=await ctx.newPage();
    await p.setViewport({width:w,height:880}); await p.setUserAgent(UA);
    await p.goto('http://127.0.0.1:'+(process.env.PORT||3000)+'/',{waitUntil:'domcontentloaded'}); await sleep(1400);
    const g=await p.evaluate(()=>{const tb=document.querySelector('.topbar').getBoundingClientRect();
      const brand=document.querySelector('.brand').getBoundingClientRect();
      return {h:Math.round(tb.height), brandH:Math.round(brand.height), ovf:document.body.scrollWidth-innerWidth};});
    console.log(w, JSON.stringify(g));
    await p.screenshot({path:`/tmp/tb-${w}.png`, clip:{x:0,y:0,width:w,height:Math.max(240,g.h+10)}});
    await p.close();
  }
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
