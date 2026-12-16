const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:400,height:860,isMobile:true});
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  await p.goto('http://127.0.0.1:4051/',{waitUntil:'domcontentloaded'}); await sleep(1600);
  await p.evaluate(()=>{document.querySelectorAll('#commList .comm-card button')[0].click();}); await sleep(800);
  await p.click('#commSticker'); await sleep(400);
  const sheet = await p.evaluate(()=>document.querySelectorAll('.sticker-sheet button').length);
  await p.screenshot({path:'/tmp/sticker-sheet.png'});
  await p.evaluate(()=>{document.querySelectorAll('.sticker-sheet button')[1].click();}); await sleep(1200);
  await p.click('#commSticker'); await sleep(300);
  await p.evaluate(()=>{const bs=document.querySelectorAll('.sticker-sheet button');bs[16].click();}); await sleep(1200);
  const st = await p.evaluate(()=>({
    emojiOnly:[...document.querySelectorAll('#commMessages .msg-body.emoji-only')].map(x=>x.textContent),
    normal:[...document.querySelectorAll('#commMessages .msg-body')].filter(x=>!x.classList.contains('emoji-only')).map(x=>x.textContent.slice(0,20)),
    fs: (document.querySelector('#commMessages .msg-body.emoji-only')||{}) ? getComputedStyle(document.querySelector('#commMessages .msg-body.emoji-only')).fontSize : null
  }));
  console.log('stickers:',sheet, JSON.stringify(st));
  await p.screenshot({path:'/tmp/sticker-msg.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
