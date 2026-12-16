const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:360,height:800,isMobile:true});
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  await p.goto('http://127.0.0.1:4086/',{waitUntil:'domcontentloaded'}); await sleep(1700);
  await p.evaluate(()=>navGo('help')); await sleep(900);
  await p.click('#ticketSubject'); await p.type('#ticketSubject','مشكلة تجربة'); await p.click('#ticketBody'); await p.type('#ticketBody','التفاصيل هنا');
  await p.click('#ticketSend'); await sleep(1200);
  await p.screenshot({path:'/tmp/final-help.png'});
  await p.evaluate(()=>navGo('invites')); await sleep(1000);
  await p.screenshot({path:'/tmp/final-invites.png'});
  console.log('help tickets:', await p.evaluate(()=>document.querySelectorAll('.ticket-item').length));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
