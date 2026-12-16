const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:1280,height:900});
  await p.goto('http://127.0.0.1:4070/',{waitUntil:'domcontentloaded'}); await sleep(1500);
  const d=await p.evaluate(()=>{
    const sh=document.querySelector('.shell'), nav=document.querySelector('.side-nav'), rail=document.querySelector('.rail');
    const cs=getComputedStyle(sh);
    return {dir:cs.direction, cols:cs.gridTemplateColumns,
      navCol:getComputedStyle(nav).gridColumnStart, navLeft:Math.round(nav.getBoundingClientRect().left),
      railLeft:Math.round(rail.getBoundingClientRect().left),
      cssLoaded:[...document.styleSheets].map(s=>s.href||'inline')};
  });
  console.log(JSON.stringify(d,null,1));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
