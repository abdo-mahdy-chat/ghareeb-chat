const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  for (const [w,h,name] of [[360,800,'m360'],[390,844,'m390'],[1280,900,'d1280']]) {
    const p=await b.newPage(); await p.setViewport({width:w,height:h,isMobile:w<600});
    await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
    await p.goto('http://127.0.0.1:4071/',{waitUntil:'domcontentloaded'}); await sleep(1800);
    const st = await p.evaluate(()=>({
      overflow: document.body.scrollWidth - innerWidth,
      side: getComputedStyle(document.querySelector('.side-nav')).display,
      rail: getComputedStyle(document.querySelector('.rail')).display,
      bottom: getComputedStyle(document.querySelector('.bottom-nav')).display,
      members: (document.querySelector('#railMembers')||{}).textContent
    }));
    console.log(name, JSON.stringify(st));
    await p.screenshot({path:`/tmp/v2-${name}.png`, fullPage:false});
    await p.close();
  }
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
