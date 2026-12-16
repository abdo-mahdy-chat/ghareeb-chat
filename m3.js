const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:400,height:880,isMobile:true});
  const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,120))}); p.on('pageerror',e=>errs.push('PAGEERR '+e.message.slice(0,120)));
  await p.goto('http://127.0.0.1:3976/',{waitUntil:'domcontentloaded'}); await sleep(1500);
  console.log('CSP/console errors:', errs.slice(0,4));
  console.log('home back arrows:', await p.evaluate(()=>document.querySelectorAll('.back-arrow').length));
  await p.evaluate(()=>{const btns=[...document.querySelectorAll('.comm-card .btn')]; if(btns[0]) btns[0].click();}); await sleep(1000);
  console.log('community active:', await p.evaluate(()=>document.querySelector('#screen-community').classList.contains('active')));
  console.log('arrows in community:', await p.evaluate(()=>document.querySelectorAll('#screen-community .back-arrow').length));
  console.log('community title:', await p.evaluate(()=>document.querySelector('#commName').textContent));
  await p.screenshot({path:'/downloads/stage6-community.png'});
  console.log('icebreaker text present?', await p.evaluate(()=>document.body.innerText.includes('سؤال يفتح الكلام')));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
