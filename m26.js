const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']});
  const mk=async()=>{const ctx=await b.createBrowserContext();await ctx.overridePermissions('http://127.0.0.1:4016',['microphone']);const p=await ctx.newPage();await p.setViewport({width:400,height:900,isMobile:true});await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');await p.goto('http://127.0.0.1:4016/',{waitUntil:'domcontentloaded'});await sleep(1400);return p;};
  const enter=async(p)=>{await p.evaluate(()=>{const c=[...document.querySelectorAll('#commList .comm-card')].find(x=>x.querySelector('b').textContent.includes('دردشة'));c.querySelector('button').click();});await sleep(900);};
  const p1=await mk(), p2=await mk();
  await enter(p1); await enter(p2);
  await p1.evaluate(()=>document.querySelector('#btnVoice').click()); await sleep(1200);
  await p2.evaluate(()=>document.querySelector('#btnVoice').click()); await sleep(3000);
  console.log('p1 host:', await p1.evaluate(()=>voice.host), '| state.id:', await p1.evaluate(()=>state&&state.id));
  await p2.evaluate(()=>document.querySelector('#btnRequestSpeak').click()); await sleep(1500);
  console.log('p1 requests:', await p1.evaluate(()=>JSON.stringify(voice.requests)));
  console.log('p1 requests html:', await p1.evaluate(()=>document.querySelector('#liveRequests').innerHTML.length));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
