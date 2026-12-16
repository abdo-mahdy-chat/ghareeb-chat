const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:400,height:900,isMobile:true});
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  await p.goto('http://127.0.0.1:4040/',{waitUntil:'domcontentloaded'}); await sleep(1400);
  await p.evaluate(()=>window.scrollTo(0,320)); await sleep(300);
  const before = await p.evaluate(()=>Math.round(window.scrollY));
  await p.evaluate(()=>{const c=[...document.querySelectorAll('#commList .comm-card')].find(x=>x.querySelector('b').textContent.includes('كورة'));c.querySelector('button').click();});
  await sleep(900);
  console.log('in room:', await p.evaluate(()=>document.querySelector('.screen.active').id));
  await p.evaluate(()=>document.querySelector('#btnCommBack').click()); await sleep(1000);
  console.log('after back screen:', await p.evaluate(()=>document.querySelector('.screen.active').id), '| scroll before:', before, 'after:', await p.evaluate(()=>Math.round(window.scrollY)));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
