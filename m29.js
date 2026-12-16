const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  const mk=async()=>{const ctx=await b.createBrowserContext();await ctx.overridePermissions('http://127.0.0.1:4024',['microphone']);const p=await ctx.newPage();await p.setViewport({width:400,height:900,isMobile:true});await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');await p.goto('http://127.0.0.1:4024/',{waitUntil:'domcontentloaded'});await sleep(1400);return p;};
  const enter=async(p)=>{await p.evaluate(()=>{const c=[...document.querySelectorAll('#commList .comm-card')].find(x=>x.querySelector('b').textContent.includes('دردشة'));c.querySelector('button').click();});await sleep(900);};
  const p1=await mk(); await enter(p1);
  await p1.evaluate(()=>document.querySelector('#btnVoice').click()); await sleep(2000);
  const m = await p1.evaluate(()=>{const r=el=>el?{t:Math.round(el.getBoundingClientRect().top),h:Math.round(el.getBoundingClientRect().height),sh:el.scrollHeight,st:el.scrollTop}:null;
    return {vh:innerHeight, screen:r(document.querySelector('#screen-community')), chatbar:r(document.querySelector('#screen-community .chatbar')), stage:r(document.querySelector('#liveStage')), tiles:r(document.querySelector('#liveTiles')), chat:r(document.querySelector('#commMessages'))};});
  console.log(JSON.stringify(m,null,1));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
