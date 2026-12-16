const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:360,height:800,isMobile:true});
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  await p.goto('http://127.0.0.1:4105/',{waitUntil:'domcontentloaded'}); await sleep(1600);
  await p.evaluate(()=>navGo('profile')); await sleep(900);
  const st = await p.evaluate(()=>{
    const g=s=>{const el=document.querySelector(s); if(!el) return null; const cs=getComputedStyle(el); const r=el.getBoundingClientRect(); return {ta:cs.textAlign, l:Math.round(r.left), w:Math.round(r.width), disp:cs.display, flex:cs.flex};};
    return {head:g('.prof-head'), id:g('.prof-id'), name:g('#profName'), av:g('.prof-av')};
  });
  console.log(JSON.stringify(st,null,1));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
