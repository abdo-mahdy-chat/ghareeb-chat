const puppeteer=require('puppeteer-core');
const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const BASE='https://ghareeb-chat.onrender.com/';
const [TOK,CSRF]=fs.readFileSync('/tmp/livetok3.txt','utf8').trim().split(' ');
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const mk=async(w)=>{const ctx=await b.createBrowserContext();const p=await ctx.newPage();
    await p.setViewport({width:w,height:900,isMobile:w<600});await p.setUserAgent(UA);
    await p.evaluateOnNewDocument((t,c)=>{try{localStorage.setItem('rc_token',t);localStorage.setItem('rc_csrf',c);}catch(e){}},TOK,CSRF);
    await p.goto(BASE,{waitUntil:'domcontentloaded'});await sleep(2600);return {ctx,p};};
  const out={};
  // ===== 390 =====
  const A=await mk(390);
  await A.p.evaluate(()=>navGo('profile')); await sleep(1500);
  out.m390=await A.p.evaluate(()=>{
    const r=s=>document.querySelector(s).getBoundingClientRect();
    const cover=r('#profCover'), av=r('#profAv'), nm=r('#profName'), us=r('#profUser'), bio=r('#profBio');
    return {coverBottom:Math.round(cover.bottom),avTop:Math.round(av.top),avBottom:Math.round(av.bottom),
      nameTop:Math.round(nm.top),nameBelowAvatar:nm.top>=av.bottom-1,nameFullWidth:Math.round(nm.width),
      name:(document.querySelector('#profName')||{}).textContent,user:(document.querySelector('#profUser')||{}).textContent,
      bio:(document.querySelector('#profBio')||{}).textContent,
      avImg:getComputedStyle(document.querySelector('#profAv')).backgroundImage.slice(0,26),
      coverImg:getComputedStyle(document.querySelector('#profCover')).backgroundImage.slice(0,26),
      ovf:document.body.scrollWidth-innerWidth};
  });
  await A.p.screenshot({path:'/tmp/live2-prof-390.png'});
  // ===== 1280 =====
  const D=await mk(1280);
  await D.p.evaluate(()=>navGo('profile')); await sleep(1500);
  out.m1280=await D.p.evaluate(()=>{
    const r=s=>document.querySelector(s).getBoundingClientRect();
    const av=r('#profAv'), nm=r('#profName');
    return {sideBySide:Math.abs(av.top-nm.top)<40, name:(document.querySelector('#profName')||{}).textContent,
      ovf:document.body.scrollWidth-innerWidth};
  });
  await D.p.screenshot({path:'/tmp/live2-prof-1280.png'});
  // ===== السايدبار: المساعدة =====
  await D.p.evaluate(()=>{const b=[...document.querySelectorAll('.side-nav .nav-item')].find(x=>x.dataset.nav==='help'); b.click();}); await sleep(2200);
  out.help=await D.p.evaluate(()=>({screen:(document.querySelector('.screen.active')||{}).id,
    heading:(document.querySelector('#screen-help .chatbar .who span')||{}).textContent,
    visibleText:(document.querySelector('#screen-help')||{innerText:''}).innerText.replace(/\s+/g,' ').slice(0,180),
    inputs:[...document.querySelectorAll('#screen-help input,#screen-help textarea,#screen-help select')].length}));
  await D.p.screenshot({path:'/tmp/live2-help.png'});
  // ===== الإعدادات =====
  await D.p.evaluate(()=>{const b=[...document.querySelectorAll('.side-nav .nav-item')].find(x=>x.dataset.nav==='settings'); b.click();}); await sleep(1500);
  out.settingsOpen=await D.p.evaluate(()=>({modalOn:(document.querySelector('#modal-profile')||{classList:{contains:()=>false}}).classList.contains('on'),
    hasUsername:!!document.querySelector('#pfUsername'), hasSave:!!document.querySelector('#pfSave'),
    visible:document.querySelector('#pfUsername')?document.querySelector('#pfUsername').offsetParent!==null:false}));
  // جرّب تغيير النبذة وحفظها
  const newBio='نبذة تجربة حفظ '+Date.now().toString().slice(-4);
  await D.p.evaluate((bio)=>{document.querySelector('#pfBio').value=bio; document.querySelector('#pfSave').click();}, newBio);
  await sleep(2500);
  out.settingsSave=await D.p.evaluate(async(bio)=>{
    const t=localStorage.getItem('rc_token');
    const d=await fetch('/api/profile?token='+encodeURIComponent(t)).then(r=>r.json()).catch(()=>({}));
    return {toast:(document.querySelector('#toast')||{}).textContent||'', savedInDb:(d.profile&&d.profile.bio)||null, expected:bio};
  }, newBio);
  await D.p.screenshot({path:'/tmp/live2-settings.png'});
  // ===== خروج =====
  await D.p.evaluate(()=>{const b=[...document.querySelectorAll('.side-nav .nav-item')].find(x=>x.dataset.nav==='logout'); b.click();}); await sleep(3500);
  out.logout=await D.p.evaluate(()=>({url:location.href, screen:(document.querySelector('.screen.active')||{}).id,
    tokenAfter:localStorage.getItem('rc_token'), hasSession:(typeof token!=='undefined')&&!!token}));
  await D.p.screenshot({path:'/tmp/live2-logout.png'});
  // رجوع الدخول: عمل تحديث ونتأكد إن جلسة جديدة اتعملت والموقع شغال
  await D.p.reload({waitUntil:'domcontentloaded'}); await sleep(3000);
  out.relogin=await D.p.evaluate(()=>({screen:(document.querySelector('.screen.active')||{}).id,
    token:localStorage.getItem('rc_token')?localStorage.getItem('rc_token').slice(0,8):null,
    canStart:!!document.querySelector('#btnStart'), ovf:document.body.scrollWidth-innerWidth}));
  await D.p.screenshot({path:'/tmp/live2-after-relogin.png'});
  console.log(JSON.stringify(out,null,1));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
