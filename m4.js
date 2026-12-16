const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:400,height:880,isMobile:true});
  p.on('pageerror',e=>console.log('PAGEERR',e.message));
  await p.goto('http://127.0.0.1:3977/',{waitUntil:'domcontentloaded'}); await sleep(800);
  // simulate owner browser: log into admin (sets gh_admin cookie), then use the site
  await p.evaluate(()=>fetch('/api/admin/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({password:'t'})}));
  await p.reload({waitUntil:'domcontentloaded'}); await sleep(1500);
  console.log('home online stat:', await p.evaluate(()=>document.body.innerText.match(/متصل دلوقتي/)?"ok":"?"));
  await p.evaluate(()=>document.querySelector('#btnStart')?.click()); await sleep(2000);
  console.log('screen:', await p.evaluate(()=>document.querySelector('.screen.active').id));
  console.log('queueOnline:', await p.evaluate(()=>document.querySelector('#queueOnline').textContent), 'queueWaiting:', await p.evaluate(()=>document.querySelector('#queueWaiting').textContent));
  await p.screenshot({path:'/downloads/fix-queue-count.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
