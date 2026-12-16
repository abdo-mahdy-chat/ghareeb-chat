const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:360,height:800,isMobile:true});
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  await p.goto('http://127.0.0.1:4064/',{waitUntil:'domcontentloaded'}); await sleep(1500);
  await p.evaluate(()=>{document.querySelectorAll('#commList .comm-card button')[0].click();}); await sleep(800);
  await p.click('#commStickers'); await sleep(600);
  const panel = await p.evaluate(()=>document.querySelectorAll('.sticker-panel button').length);
  await p.screenshot({path:'/tmp/st-panel.png'});
  await p.evaluate(()=>{document.querySelectorAll('.sticker-panel button')[0].click();}); await sleep(1200);
  await p.click('#commStickers'); await sleep(400);
  await p.evaluate(()=>{document.querySelectorAll('.sticker-panel button')[5].click();}); await sleep(1200);
  // إيموجي كبيرة
  await p.click('#commInput'); await p.type('#commInput','🔥🔥'); await p.evaluate(()=>document.querySelector('#commForm').dispatchEvent(new Event('submit',{cancelable:true}))); await sleep(1000);
  const st = await p.evaluate(()=>({
    stickers: document.querySelectorAll('#commMessages img.sticker-img').length,
    stickerLoaded: [...document.querySelectorAll('#commMessages img.sticker-img')].map(i=>i.naturalWidth),
    emojiOnly: document.querySelectorAll('#commMessages .msg-body.emoji-only').length,
    screenW: document.querySelector('#screen-community').getBoundingClientRect().width,
    overflow: document.querySelector('#screen-community').scrollWidth
  }));
  console.log('stickers:',panel,JSON.stringify(st));
  await p.screenshot({path:'/tmp/st-msg.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
