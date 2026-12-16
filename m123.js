const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const PORT=process.env.PORT||3000;
const BASE='http://127.0.0.1:'+PORT+'/';
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); // default context (Push API works here, not in incognito)
  await p.setViewport({width:390,height:880}); await p.setUserAgent(UA);
  await b.defaultBrowserContext().overridePermissions('http://127.0.0.1:'+PORT,['notifications']);
  p.on('console', m=>{ if(m.type()==='error') console.log('[console]', m.text().slice(0,100)); });
  await p.goto(BASE,{waitUntil:'domcontentloaded'}); await sleep(3200);
  await p.evaluate(()=>navGo('settings')); await sleep(1500);
  const before=await p.evaluate(()=>({state:(document.querySelector('#setPushState')||{}).textContent, checked:document.querySelector('#setPushToggle').getAttribute('aria-checked'), disabled:document.querySelector('#setPushToggle').disabled}));
  await p.evaluate(()=>document.querySelector('#setPushToggle').click()); await sleep(4500);
  const on=await p.evaluate(async()=>({state:(document.querySelector('#setPushState')||{}).textContent, checked:document.querySelector('#setPushToggle').getAttribute('aria-checked'),
    serverCount:(await fetch('/api/push/status?token='+localStorage.getItem('rc_token')).then(r=>r.json())).count,
    browserSub:!!(await (await navigator.serviceWorker.ready).pushManager.getSubscription())}));
  await p.screenshot({path:'/tmp/settings-on2.png'});
  await p.evaluate(()=>document.querySelector('#setPushToggle').click()); await sleep(3000);
  const off=await p.evaluate(async()=>({state:(document.querySelector('#setPushState')||{}).textContent, checked:document.querySelector('#setPushToggle').getAttribute('aria-checked'),
    serverCount:(await fetch('/api/push/status?token='+localStorage.getItem('rc_token')).then(r=>r.json())).count}));
  console.log(JSON.stringify({before,on,off},null,1));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
