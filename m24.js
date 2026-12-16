const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']});
  const mk=async()=>{const ctx=await b.createBrowserContext();await ctx.overridePermissions('http://127.0.0.1:4013',['microphone']);const p=await ctx.newPage();await p.setViewport({width:400,height:900,isMobile:true});await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');p.on('console',m=>{const t=m.text();if(t.includes('[voice]'))console.log('  ',t.slice(0,120));});await p.goto('http://127.0.0.1:4013/',{waitUntil:'domcontentloaded'});await sleep(1400);return p;};
  const enter=async(p)=>{await p.evaluate(()=>{const c=[...document.querySelectorAll('#commList .comm-card')].find(x=>x.querySelector('b').textContent.includes('دردشة'));c.querySelector('button').click();});await sleep(900);};
  const p1=await mk(), p2=await mk();
  await enter(p1); await enter(p2);
  console.log('-- p1 starts');
  await p1.evaluate(()=>document.querySelector('#btnVoice').click()); await sleep(1500);
  console.log('-- p2 joins');
  await p2.evaluate(()=>document.querySelector('#btnVoice').click()); await sleep(5000);
  const st = await p2.evaluate(()=>{const a=document.querySelector('audio[id^="remoteAudio-"]');return {has:!!a, tracks: a&&a.srcObject? a.srcObject.getAudioTracks().length:0, state: a&&a.srcObject? a.srcObject.getAudioTracks()[0].readyState:'', paused: a?a.paused:null, muted: a?a.muted:null, t: a?a.currentTime:null};});
  console.log('p2 audio element:', JSON.stringify(st));
  console.log('p1 peers:', await p1.evaluate(()=>[...voice.peers.values()].map(pc=>pc.connectionState)));
  // rooms list who
  const p3=await mk();
  console.log('home rooms:', await p3.evaluate(()=>[...document.querySelectorAll('#commList .comm-card')].map(c=>c.querySelector('b').textContent+' | '+c.querySelector('.comm-meta').textContent)));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
