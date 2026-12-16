const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:360,height:800,isMobile:true});
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  p.on('pageerror',e=>console.log('[pageerror]',e.message.slice(0,160)));
  await p.goto('http://127.0.0.1:4087/',{waitUntil:'domcontentloaded'}); await sleep(1700);
  const r1 = await p.evaluate(()=>{ try{ navGo('help'); }catch(e){ return 'ERR '+e.message; } return document.querySelector('.screen.active').id; });
  await sleep(900);
  const r2 = await p.evaluate(()=>({active:document.querySelector('.screen.active').id, help:!!document.querySelector('#screen-help'), tickets:document.querySelectorAll('.ticket-item').length}));
  console.log('after navGo:',r1, JSON.stringify(r2));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
