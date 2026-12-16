const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  for (const [w,h,tag] of [[360,800,'m360'],[1280,900,'d1280']]) {
    const p=await b.newPage(); await p.setViewport({width:w,height:h,isMobile:w<600});
    await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
    p.on('pageerror',e=>console.log('[pageerror]',tag,e.message.slice(0,110)));
    await p.goto('http://127.0.0.1:4080/',{waitUntil:'domcontentloaded'}); await sleep(1800);
    await p.evaluate(()=>navGo('communities')); await sleep(1200);
    const st = await p.evaluate(()=>({screen:document.querySelector('.screen.active').id, cards:document.querySelectorAll('.cm-card').length, overflow:document.body.scrollWidth-innerWidth}));
    console.log(tag, JSON.stringify(st));
    await p.screenshot({path:`/tmp/comm-${tag}.png`});
    await p.close();
  }
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
