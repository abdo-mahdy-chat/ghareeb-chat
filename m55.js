const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:400,height:800,isMobile:true});
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  await p.goto('http://127.0.0.1:4057/',{waitUntil:'domcontentloaded'}); await sleep(1600);
  await p.evaluate(()=>{document.querySelectorAll('#commList .comm-card button')[0].click();}); await sleep(900);
  await p.click('#commInput'); await p.type('#commInput','رسالة للاختبار'); await p.evaluate(()=>document.querySelector('#commForm').dispatchEvent(new Event('submit',{cancelable:true}))); await sleep(1200);
  await p.evaluate(()=>{const els=[...document.querySelectorAll('#commMessages .msg')];els[els.length-1].querySelector('.msg-more').click();}); await sleep(400);
  const opts = await p.evaluate(()=>[...document.querySelectorAll('.sheet-actions button')].map(b=>b.textContent));
  await p.evaluate(()=>{const bs=[...document.querySelectorAll('.sheet-actions button')];const t=bs.find(b=>b.textContent.includes('الجميع'));if(t)t.click();}); await sleep(1200);
  const txt = await p.evaluate(()=>[...document.querySelectorAll('#commMessages .msg-body')].map(x=>x.textContent));
  console.log('opts:',JSON.stringify(opts),'| bodies:',JSON.stringify(txt));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
