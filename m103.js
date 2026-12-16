const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const BASE='http://127.0.0.1:'+(process.env.PORT||3000)+'/';
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const ctx=await b.createBrowserContext();
  let p=await ctx.newPage(); await p.setViewport({width:390,height:880}); await p.setUserAgent(UA);
  await p.goto(BASE,{waitUntil:'domcontentloaded'}); await sleep(1600);
  const tok1=await p.evaluate(()=>localStorage.getItem('rc_token'));
  await p.evaluate(()=>navGo('profile')); await sleep(600);
  await p.evaluate(()=>document.querySelector('#profEdit').click()); await sleep(500);
  await p.evaluate(()=>{document.querySelector('#pfUsername').value='مهدي';document.querySelector('#pfBio').value='بحب الكورة';});
  await p.evaluate(()=>document.querySelector('#pfSave').click()); await sleep(1500);
  const afterSave=await p.evaluate(()=>({name:document.querySelector('#profName').textContent,user:document.querySelector('#profUser').textContent}));
  // 1) تحديث الصفحة
  await p.reload({waitUntil:'domcontentloaded'}); await sleep(1800);
  await p.evaluate(()=>navGo('profile')); await sleep(900);
  const afterReload=await p.evaluate(()=>({name:document.querySelector('#profName').textContent,bio:document.querySelector('#profBio').textContent,tok:localStorage.getItem('rc_token')}));
  // 2) قفل التاب وفتح واحد جديد بنفس المتصفح
  await p.close();
  p=await ctx.newPage(); await p.setViewport({width:390,height:880}); await p.setUserAgent(UA);
  await p.goto(BASE,{waitUntil:'domcontentloaded'}); await sleep(1800);
  await p.evaluate(()=>navGo('profile')); await sleep(900);
  const afterReopen=await p.evaluate(()=>({name:document.querySelector('#profName').textContent,bio:document.querySelector('#profBio').textContent,tok:localStorage.getItem('rc_token')}));
  console.log(JSON.stringify({tok1:tok1&&tok1.slice(0,8), afterSave, afterReload:{...afterReload,tok:(afterReload.tok||'').slice(0,8)}, afterReopen:{...afterReopen,tok:(afterReopen.tok||'').slice(0,8)}},null,1));
  await p.screenshot({path:'/tmp/persist-390.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
