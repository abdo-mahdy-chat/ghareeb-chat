const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:360,height:800,isMobile:true});
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  await p.goto('http://127.0.0.1:4097/',{waitUntil:'domcontentloaded'}); await sleep(1600);
  await p.evaluate(()=>{document.querySelectorAll('#commList .comm-card button')[0].click();}); await sleep(1000);
  const m = await p.evaluate(()=>{
    const r = s => { const el=document.querySelector(s); if(!el) return null; const b=el.getBoundingClientRect(); return {t:Math.round(b.top),h:Math.round(b.height),w:Math.round(b.width),disp:getComputedStyle(el).display}; };
    return {screen:r('#screen-community'), stage:r('#screen-community .live-stage'), msgs:r('#commMessages'), voice:r('#voicePanel')||r('.voice-actions'), form:r('#commForm'), nav:r('.bottom-nav')};
  });
  console.log(JSON.stringify(m,null,1));
  await p.screenshot({path:'/tmp/room-bug.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
