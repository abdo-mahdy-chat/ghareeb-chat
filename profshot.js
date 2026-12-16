const puppeteer=require('puppeteer-core');
const BASE='http://127.0.0.1:3978/';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio']});
  const c=await b.createBrowserContext(); const p=await c.newPage();
  await p.setViewport({width:400,height:900,isMobile:true});
  await p.goto(BASE,{waitUntil:'domcontentloaded'}); await sleep(1000);
  await p.evaluate(()=>document.querySelector('#btnCancel')?.click()); await sleep(400);
  await p.evaluate(()=>document.querySelector('#btnProfile').click()); await sleep(400);
  await p.evaluate(()=>{
    document.querySelector('#pfUsername').value='عبده مهدي';
    document.querySelector('#pfAvatar').value='😎';
    document.querySelector('#pfBio').value='بحب التقنية والتصميم';
    document.querySelector('#pfInterests').value='تقنية، مونتاج';
  });
  await sleep(300);
  await p.screenshot({path:'/downloads/stage3-modal.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
