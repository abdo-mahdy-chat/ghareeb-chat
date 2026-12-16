const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  const ctx=await b.createBrowserContext();await ctx.overridePermissions('http://127.0.0.1:4021',['microphone']);
  const p=await ctx.newPage();await p.setViewport({width:400,height:900,isMobile:true});
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  await p.goto('http://127.0.0.1:4021/',{waitUntil:'domcontentloaded'}); await sleep(1400);
  await p.evaluate(()=>{const c=[...document.querySelectorAll('#commList .comm-card')].find(x=>x.querySelector('b').textContent.includes('دردشة'));c.querySelector('button').click();}); await sleep(900);
  const m = await p.evaluate(()=>{
    const r = el => el? ({top:Math.round(el.getBoundingClientRect().top), h:Math.round(el.getBoundingClientRect().height)}):null;
    return {vh: innerHeight, screen: r(document.querySelector('#screen-community')), chatbar: r(document.querySelector('#screen-community .chatbar')), tiles: r(document.querySelector('#liveTiles')), chat: r(document.querySelector('#commMessages')), bar: r(document.querySelector('#voiceBar')), composer: r(document.querySelector('#commForm')), header: r(document.querySelector('.topbar'))};
  });
  console.log(JSON.stringify(m,null,1));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
