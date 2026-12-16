const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']});
  const mk=async()=>{const ctx=await b.createBrowserContext();await ctx.overridePermissions('http://127.0.0.1:4025',['microphone']);const p=await ctx.newPage();await p.setViewport({width:400,height:900,isMobile:true});await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');await p.goto('http://127.0.0.1:4025/',{waitUntil:'domcontentloaded'});await sleep(1400);return p;};
  const enter=async(p)=>{await p.evaluate(()=>{const c=[...document.querySelectorAll('#commList .comm-card')].find(x=>x.querySelector('b').textContent.includes('دردشة'));c.querySelector('button').click();});await sleep(900);};
  const p1=await mk(), p2=await mk(), p3=await mk();
  await enter(p1); await enter(p2); await enter(p3);
  await p1.evaluate(()=>document.querySelector('#btnVoice').click()); await sleep(1200);
  await p2.evaluate(()=>document.querySelector('#btnVoice').click()); await sleep(2500);
  console.log('p1 tiles:', await p1.evaluate(()=>[...document.querySelectorAll('.live-tile .nm')].map(e=>e.textContent)));
  console.log('p1 has host controls:', await p1.evaluate(()=>document.querySelectorAll('.live-tile .acts .btn').length));
  console.log('p2 has host controls:', await p2.evaluate(()=>document.querySelectorAll('.live-tile .acts .btn').length));
  console.log('p1 close btn:', await p1.evaluate(()=>document.querySelector('#btnVoiceClose').textContent), '| p2 hidden:', await p2.evaluate(()=>document.querySelector('#btnVoiceClose').classList.contains('hidden')));
  // host mutes p2
  await p1.evaluate(()=>{const btns=[...document.querySelectorAll('.live-tile .acts .btn')];const mute=btns.find(b=>b.textContent.includes('اسكّته'));mute.click();});
  await sleep(1500);
  console.log('p2 after host mute:', await p2.evaluate(()=>document.querySelector('#voiceState').textContent));
  // host kicks p2
  await p1.evaluate(()=>{const btns=[...document.querySelectorAll('.live-tile .acts .btn')];const k=btns.find(b=>b.textContent.includes('نزّله'));k.click();});
  await sleep(1500);
  console.log('p2 after kick, in call?', await p2.evaluate(()=>voice.active), '| toast:', await p2.evaluate(()=>document.querySelector('#toast').textContent));
  // p3 joins then host closes
  await p3.evaluate(()=>document.querySelector('#btnVoice').click()); await sleep(2500);
  await p1.evaluate(()=>document.querySelector('#btnVoiceClose').click()); await sleep(1500);
  console.log('p3 after host close, in call?', await p3.evaluate(()=>voice.active));
  await p1.screenshot({path:'/downloads/host-controls.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
