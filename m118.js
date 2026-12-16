const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  for (const w of [320,360,390,430,600]) {
    const ctx=await b.createBrowserContext(); const p=await ctx.newPage();
    await p.setViewport({width:w,height:880,isMobile:true}); await p.setUserAgent(UA);
    await p.goto('http://127.0.0.1:'+(process.env.PORT||3000)+'/',{waitUntil:'domcontentloaded'}); await sleep(3800);
    const g=await p.evaluate(()=>({h:Math.round(document.querySelector('.topbar').getBoundingClientRect().height),ovf:document.body.scrollWidth-innerWidth,
      menu:document.querySelector('#btnMenu').getBoundingClientRect().width,
      name:getComputedStyle(document.querySelector('.site-name')).fontSize}));
    console.log(w, JSON.stringify(g));
    await p.screenshot({path:`/tmp/topbar-${w}.png`, clip:{x:0,y:0,width:w,height:80}});
    await ctx.close();
  }
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
