const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:360,height:800,isMobile:true});
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  await p.goto('http://127.0.0.1:4088/',{waitUntil:'domcontentloaded'}); await sleep(1700);
  await p.evaluate(()=>navGo('help')); await sleep(1000);
  await p.evaluate(()=>{document.querySelector('#ticketSubject').value='مشكلة في الغرفة الصوتية';document.querySelector('#ticketBody').value='الصوت بيقطع لما أكلم حد.';});
  await p.evaluate(()=>document.querySelector('#ticketSend').click()); await sleep(1500);
  console.log('help:', await p.evaluate(()=>document.querySelector('.screen.active').id), 'tickets:', await p.evaluate(()=>document.querySelectorAll('.ticket-item').length));
  await p.screenshot({path:'/tmp/final-help.png'});
  await p.evaluate(()=>navGo('invites')); await sleep(1200);
  console.log('invites:', await p.evaluate(()=>document.querySelector('.screen.active').id), await p.evaluate(()=>(document.querySelector('#inviteCode')||{}).textContent));
  await p.screenshot({path:'/tmp/final-invites.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
