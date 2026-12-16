const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:360,height:800,isMobile:true});
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  await p.goto('http://127.0.0.1:4098/',{waitUntil:'domcontentloaded'}); await sleep(1600);
  await p.evaluate(()=>{document.querySelectorAll('#commList .comm-card button')[0].click();}); await sleep(1000);
  const empty = await p.evaluate(()=>({emptyTxt:(document.querySelector('.room-empty')||{}).textContent||'', form:document.querySelector('#commForm').getBoundingClientRect().toJSON(), nav:document.querySelector('.bottom-nav').getBoundingClientRect().toJSON()}));
  console.log('empty state:', empty.emptyTxt.slice(0,30), '| form bottom:', Math.round(empty.form.bottom), '| nav top:', Math.round(empty.nav.top));
  await p.screenshot({path:'/tmp/room-fixed.png'});
  // نبعت رسالة ونتأكد إن الفقاعة ظاهرة
  await p.click('#commInput'); await p.type('#commInput','أول رسالة في الغرفة'); await p.evaluate(()=>document.querySelector('#commForm').dispatchEvent(new Event('submit',{cancelable:true}))); await sleep(1200);
  const st = await p.evaluate(()=>({msgs:document.querySelectorAll('#commMessages .msg').length, empty:!!document.querySelector('.room-empty'), visible:(()=>{const el=document.querySelector('#commMessages .msg'); if(!el) return false; const b=el.getBoundingClientRect(); return b.height>0 && b.top<innerHeight;})()}));
  console.log('after send:', JSON.stringify(st));
  await p.screenshot({path:'/tmp/room-fixed2.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
