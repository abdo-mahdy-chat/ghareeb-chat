const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:360,height:800,isMobile:true});
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  await p.goto('http://127.0.0.1:4076/',{waitUntil:'domcontentloaded'}); await sleep(1600);
  await p.evaluate(()=>navGo('leaders')); await sleep(1000);
  console.log('leaders overflow:', await p.evaluate(()=>document.body.scrollWidth-innerWidth));
  await p.screenshot({path:'/tmp/sc-leaders.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
