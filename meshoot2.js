const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:400,height:880,isMobile:true,hasTouch:true});
  p.on('pageerror',e=>console.log('PAGEERROR',e.message));
  await p.goto('http://127.0.0.1:3975/',{waitUntil:'domcontentloaded'}); await sleep(1200);
  console.log('back arrows total:', await p.evaluate(()=>document.querySelectorAll('.back-arrow').length));
  // open profile modal
  await p.evaluate(()=>document.querySelector('#btnProfileTop').click()); await sleep(500);
  console.log('profile modal on:', await p.evaluate(()=>document.querySelector('#modal-profile').classList.contains('on')));
  await p.screenshot({path:'/downloads/back-profile.png'});
  // press in-sheet back
  await p.evaluate(()=>document.querySelector('#modal-profile .sheet-back').click()); await sleep(600);
  console.log('after sheet back, modal on:', await p.evaluate(()=>document.querySelector('#modal-profile').classList.contains('on')));
  // go to community screen
  await p.evaluate(()=>show('community')); await sleep(600);
  console.log('community active:', await p.evaluate(()=>document.querySelector('#screen-community').classList.contains('active')));
  await p.screenshot({path:'/downloads/back-community.png'});
  // hardware back
  await p.goBack().catch(()=>{}); await sleep(800);
  console.log('after hardware back, active screen:', await p.evaluate(()=>document.querySelector('.screen.active').id));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
