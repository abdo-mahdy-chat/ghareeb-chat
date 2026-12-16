const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:400,height:900,isMobile:true});
  p.on('pageerror',e=>console.log('PAGEERR',e.message.slice(0,120)));
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  await p.goto('http://127.0.0.1:4037/',{waitUntil:'domcontentloaded'}); await sleep(1500);
  console.log('theme btn:', await p.evaluate(()=>document.querySelector('#btnTheme')?.textContent), '| body.light:', await p.evaluate(()=>document.body.classList.contains('light')));
  await p.evaluate(()=>document.querySelector('#btnTheme').click()); await sleep(500);
  console.log('after toggle:', await p.evaluate(()=>document.querySelector('#btnTheme').textContent), '| body.light:', await p.evaluate(()=>document.body.classList.contains('light')), '| saved:', await p.evaluate(()=>localStorage.getItem('rc_theme')));
  await p.screenshot({path:'/downloads/light-mode.png'});
  await p.reload({waitUntil:'domcontentloaded'}); await sleep(1200);
  console.log('after reload light persists:', await p.evaluate(()=>document.body.classList.contains('light')));
  // block/report endpoints need a session token
  const res = await p.evaluate(async()=>{
    const r1 = await fetch('/api/report',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token,target:'xyz',reason:'اختبار'})});
    const r2 = await fetch('/api/block',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token,target:'xyz'})});
    return {report:r1.status, block:r2.status};
  });
  console.log('report/block status:', JSON.stringify(res));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
