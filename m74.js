const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  for (const [w,h,tag] of [[360,800,'m360'],[390,844,'m390'],[1280,900,'d1280']]) {
    const p=await b.newPage(); await p.setViewport({width:w,height:h,isMobile:w<600});
    await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
    p.on('pageerror',e=>console.log('[pageerror]',tag,e.message.slice(0,100)));
    await p.goto('http://127.0.0.1:4079/',{waitUntil:'domcontentloaded'}); await sleep(2200);
    const info = await p.evaluate(()=>({
      overflow: document.body.scrollWidth-innerWidth,
      members: (document.querySelector('#statVisitors')||{}).textContent,
      comms: (document.querySelector('#statCommunities')||{}).textContent,
      cats: document.querySelectorAll('#catGrid .cat').length,
      hero: (document.querySelector('.hero h1')||{}).textContent
    }));
    console.log(tag, JSON.stringify(info));
    await p.screenshot({path:`/tmp/home-${tag}.png`});
    await p.close();
  }
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
