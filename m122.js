const puppeteer=require('puppeteer-core');
const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const PORT=process.env.PORT||3000;
const BASE='http://127.0.0.1:'+PORT+'/';
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const ctx=await b.createBrowserContext();
  await ctx.overridePermissions('http://127.0.0.1:'+PORT, ['notifications']);
  const p=await ctx.newPage(); await p.setViewport({width:390,height:880}); await p.setUserAgent(UA);
  p.on('console', m=>{ if(m.type()==='error') console.log('[console]', m.text().slice(0,120)); });
  await p.goto(BASE,{waitUntil:'domcontentloaded'}); await sleep(3000);
  // افتح الإعدادات من الدرج
  await p.evaluate(()=>navGo('settings')); await sleep(1500);
  const before=await p.evaluate(()=>({screen:(document.querySelector('.screen.active')||{}).id,
    heading:(document.querySelector('#screen-settings .chatbar .who span')||{}).textContent,
    pushState:(document.querySelector('#setPushState')||{}).textContent,
    checked:document.querySelector('#setPushToggle').getAttribute('aria-checked'),
    disabled:document.querySelector('#setPushToggle').disabled,
    privacy:(document.querySelector('#setPrivacy')||{}).value}));
  await p.screenshot({path:'/tmp/settings-before.png'});
  // فعّل الإشعارات
  await p.evaluate(()=>document.querySelector('#setPushToggle').click()); await sleep(3500);
  const afterOn=await p.evaluate(async()=>({state:(document.querySelector('#setPushState')||{}).textContent,
    checked:document.querySelector('#setPushToggle').getAttribute('aria-checked'),
    serverCount:(await fetch('/api/push/status?token='+localStorage.getItem('rc_token')).then(r=>r.json())).count,
    browserSub:!!(await (await navigator.serviceWorker.ready).pushManager.getSubscription())}));
  await p.screenshot({path:'/tmp/settings-on.png'});
  // اقفلها
  await p.evaluate(()=>document.querySelector('#setPushToggle').click()); await sleep(2500);
  const afterOff=await p.evaluate(async()=>({state:(document.querySelector('#setPushState')||{}).textContent,
    checked:document.querySelector('#setPushToggle').getAttribute('aria-checked'),
    serverCount:(await fetch('/api/push/status?token='+localStorage.getItem('rc_token')).then(r=>r.json())).count,
    browserSub:!!(await (await navigator.serviceWorker.ready).pushManager.getSubscription())}));
  // الخصوصية
  await p.evaluate(()=>{const s=document.querySelector('#setPrivacy'); s.value='anonymous'; s.dispatchEvent(new Event('change'));}); await sleep(1800);
  const priv=await p.evaluate(async()=>{const d=await fetch('/api/profile?token='+localStorage.getItem('rc_token')).then(r=>r.json());return d.profile&&d.profile.privacy;});
  await p.evaluate(()=>{const s=document.querySelector('#setPrivacy'); s.value='public'; s.dispatchEvent(new Event('change'));}); await sleep(1500);
  const priv2=await p.evaluate(async()=>{const d=await fetch('/api/profile?token='+localStorage.getItem('rc_token')).then(r=>r.json());return d.profile&&d.profile.privacy;});
  await p.screenshot({path:'/tmp/settings-after.png'});
  // زرار تعديل الملف
  await p.evaluate(()=>document.querySelector('#setEditProfile').click()); await sleep(900);
  const edit=await p.evaluate(()=>({modal:document.querySelector('#modal-profile').classList.contains('on'), hasUser:!!document.querySelector('#pfUsername')}));
  console.log(JSON.stringify({before,afterOn,afterOff,privacyAnonymous:priv,privacyPublic:priv2,edit},null,1));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
