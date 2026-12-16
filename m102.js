const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const ctx=await b.createBrowserContext(); const p=await ctx.newPage();
  await p.setViewport({width:360,height:880}); await p.setUserAgent(UA);
  await p.goto('http://127.0.0.1:'+(process.env.PORT||3000)+'/',{waitUntil:'domcontentloaded'}); await sleep(1400);
  const w=await p.evaluate(()=>{
    const r=s=>{const e=document.querySelector(s); if(!e) return null; const b=e.getBoundingClientRect(); return {x:Math.round(b.x),w:Math.round(b.width)};};
    const tb=document.querySelector('.topbar');
    return {topbar:r('.topbar'), brand:r('.brand'), name:r('.site-name'), bell:r('.bell'), theme:r('#btnTheme'), me:r('.me-btn'),
      credit:r('.credit'), stats:r('.stats'), bodyScrollW:document.body.scrollWidth, innerW:innerWidth,
      kids:[...tb.children].map(c=>({cls:c.className,x:Math.round(c.getBoundingClientRect().x),w:Math.round(c.getBoundingClientRect().width)}))};
  });
  console.log(JSON.stringify(w,null,1));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
