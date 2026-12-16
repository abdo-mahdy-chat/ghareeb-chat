const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const BASE='https://ghareeb-chat.onrender.com/';
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const ctx=await b.createBrowserContext();
  let p=await ctx.newPage(); await p.setViewport({width:390,height:880}); await p.setUserAgent(UA);
  await p.goto(BASE,{waitUntil:'domcontentloaded'}); await sleep(2500);
  const t1=await p.evaluate(()=>localStorage.getItem('rc_token'));
  // يفتح الملف ويحفظ اسم
  await p.evaluate(()=>{const b=document.querySelector('#btnProfileTop')||document.querySelector('#btnProfile'); if(b) b.click();});
  await sleep(900);
  await p.evaluate(()=>{document.querySelector('#pfUsername').value='مهدي'; document.querySelector('#pfBio').value='بحب الكورة'; document.querySelector('#pfSave').click();});
  await sleep(2000);
  const savedToast=await p.evaluate(()=>({toast:(document.querySelector('#toast')||{}).textContent||'', name:(document.querySelector('#profName')||{}).textContent||''}));
  // تحديث الصفحة
  await p.reload({waitUntil:'domcontentloaded'}); await sleep(2500);
  const afterReload=await p.evaluate(async()=>{
    const t=localStorage.getItem('rc_token');
    const d=await fetch('/api/profile?token='+encodeURIComponent(t)).then(r=>r.json());
    return {tok:t?t.slice(0,8):null, apiName:d.profile?d.profile.username:null, source:d.source};
  });
  // قفل التاب وفتح واحد جديد
  await p.close();
  p=await ctx.newPage(); await p.setViewport({width:390,height:880}); await p.setUserAgent(UA);
  await p.goto(BASE,{waitUntil:'domcontentloaded'}); await sleep(2500);
  const afterReopen=await p.evaluate(async()=>{
    const t=localStorage.getItem('rc_token');
    const d=await fetch('/api/profile?token='+encodeURIComponent(t)).then(r=>r.json());
    return {tok:t?t.slice(0,8):null, apiName:d.profile?d.profile.username:null, bio:d.profile?d.profile.bio:null, source:d.source};
  });
  await p.evaluate(()=>{const b=document.querySelector('#btnProfileTop')||document.querySelector('#btnProfile'); if(b) b.click();});
  await sleep(900);
  await p.screenshot({path:'/tmp/live-name.png'});
  console.log(JSON.stringify({t1:t1&&t1.slice(0,8), savedToast, afterReload, afterReopen},null,1));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
