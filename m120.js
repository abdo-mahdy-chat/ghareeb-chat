const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const BASE='http://127.0.0.1:'+(process.env.PORT||3000)+'/';
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const ctx=await b.createBrowserContext();
  let p=await ctx.newPage(); await p.setViewport({width:390,height:880}); await p.setUserAgent(UA);
  await p.goto(BASE,{waitUntil:'domcontentloaded'}); await sleep(2600);
  const dev1=await p.evaluate(()=>localStorage.getItem('rc_device'));
  const tok1=await p.evaluate(()=>localStorage.getItem('rc_token'));
  // احفظ اسم + نبذة + صورة + غلاف
  await p.evaluate(()=>navGo('profile')); await sleep(700);
  await p.evaluate(()=>document.querySelector('#profEdit').click()); await sleep(500);
  let [c1]=await Promise.all([p.waitForFileChooser({timeout:12000}), p.click('#pfAvatarUpload')]);
  await c1.accept(['/tmp/av.jpg']); await sleep(1800);
  await p.evaluate(()=>{const m=document.querySelector('#modal-profile'); if(!m.classList.contains('on')) document.querySelector('#profEdit').click();}); await sleep(400);
  let [c2]=await Promise.all([p.waitForFileChooser({timeout:12000}), p.click('#pfCoverUpload')]);
  await c2.accept(['/tmp/cov.jpg']); await sleep(2000);
  await p.evaluate(()=>{document.querySelector('#pfUsername').value='مهدي'; document.querySelector('#pfBio').value='بحب الكورة والتقنية'; document.querySelector('#pfSave').click();}); await sleep(2000);
  const before=await p.evaluate(async()=>{
    const t=localStorage.getItem('rc_token');
    const d=await fetch('/api/profile?token='+t).then(r=>r.json());
    return {name:d.profile&&d.profile.username, bio:d.profile&&d.profile.bio, av:d.profile&&d.profile.avatar, cover:d.profile&&d.profile.cover, src:d.source};
  });
  // خروج
  await p.evaluate(()=>{const b=[...document.querySelectorAll('[data-nav]')].find(x=>x.dataset.nav==='logout'); b.click();});
  await sleep(4000);
  const afterLogout=await p.evaluate(async()=>{
    const t=localStorage.getItem('rc_token'), dv=localStorage.getItem('rc_device');
    const d=await fetch('/api/profile?token='+t).then(r=>r.json());
    return {newTok:t?t.slice(0,8):null, device:dv?dv.slice(0,8):null, name:d.profile&&d.profile.username, bio:d.profile&&d.profile.bio, av:d.profile&&d.profile.avatar, cover:d.profile&&d.profile.cover};
  });
  // قفل التاب وفتح واحد جديد
  await p.close();
  p=await ctx.newPage(); await p.setViewport({width:390,height:880}); await p.setUserAgent(UA);
  await p.goto(BASE,{waitUntil:'domcontentloaded'}); await sleep(2600);
  await p.evaluate(()=>navGo('profile')); await sleep(1200);
  const afterReopen=await p.evaluate(()=>({name:(document.querySelector('#profName')||{}).textContent,
    bio:(document.querySelector('#profBio')||{}).textContent,
    av:getComputedStyle(document.querySelector('#profAv')).backgroundImage.slice(0,26),
    cover:getComputedStyle(document.querySelector('#profCover')).backgroundImage.slice(0,26),
    device:localStorage.getItem('rc_device')?localStorage.getItem('rc_device').slice(0,8):null}));
  await p.screenshot({path:'/tmp/device-390.png'});
  console.log(JSON.stringify({dev1:dev1&&dev1.slice(0,8),tok1:tok1&&tok1.slice(0,8),before,afterLogout,afterReopen},null,1));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
