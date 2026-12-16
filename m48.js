const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:400,height:860,isMobile:true});
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  await p.goto('http://127.0.0.1:4050/',{waitUntil:'domcontentloaded'}); await sleep(1600);
  await p.click('#btnNewRoom'); await sleep(400);
  await p.type('#nrName','غرفة الشغل الحر'); await p.type('#nrIcon','💼');
  await p.screenshot({path:'/tmp/nr-modal.png'});
  await p.click('#nrCreate'); await sleep(2000);
  await p.evaluate(()=>document.querySelector('#btnCommBack').click()); await sleep(1200);
  await p.evaluate(()=>document.querySelector('#commSection').scrollIntoView({block:'start'})); await sleep(600);
  await p.screenshot({path:'/tmp/nr-list.png'});
  console.log('ok');
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
