const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Linux; Android 13; SM-A536B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,
    args:['--no-sandbox','--disable-dev-shm-usage','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']});
  const ctx1=await b.createBrowserContext();
  await ctx1.overridePermissions('http://127.0.0.1:4008',['microphone']);
  const ctx2=await b.createBrowserContext();
  await ctx2.overridePermissions('http://127.0.0.1:4008',['microphone']);
  const mk=async(ctx)=>{const p=await ctx.newPage();await p.setViewport({width:400,height:900,isMobile:true});await p.setUserAgent(UA);await p.goto('http://127.0.0.1:4008/',{waitUntil:'domcontentloaded'});await sleep(1400);return p;};
  const enter=async(p)=>{await p.evaluate(()=>{const c=[...document.querySelectorAll('#commList .comm-card')].find(x=>x.querySelector('b').textContent.includes('دردشة'));c.querySelector('button').click();});await sleep(1000);};
  const p1=await mk(ctx1), p2=await mk(ctx2);
  await enter(p1); await enter(p2);
  await p1.evaluate(()=>document.querySelector('#btnVoice').click());
  await sleep(2500);
  console.log('p1 voice state:', await p1.evaluate(()=>document.querySelector('#voiceState').textContent));
  console.log('p2 sees call:', await p2.evaluate(()=>document.querySelector('#voiceState').textContent), '| btn:', await p2.evaluate(()=>document.querySelector('#btnVoice').textContent));
  await p2.evaluate(()=>document.querySelector('#btnVoice').click());
  await sleep(4000);
  console.log('p1 after join:', await p1.evaluate(()=>document.querySelector('#voiceState').textContent));
  console.log('p2 after join:', await p2.evaluate(()=>document.querySelector('#voiceState').textContent));
  const audio = await p1.evaluate(()=>{const a=document.querySelector('audio[id^="remoteAudio-"]');return a?{hasStream:!!a.srcObject, tracks:a.srcObject? a.srcObject.getAudioTracks().length:0, live: a.srcObject? a.srcObject.getAudioTracks().map(t=>t.readyState):[]}:null;});
  console.log('p1 remote audio:', JSON.stringify(audio));
  const conn = await p1.evaluate(()=>[...voice.peers.values()].map(pc=>pc.connectionState));
  console.log('p1 peer connection states:', JSON.stringify(conn));
  await p2.screenshot({path:'/downloads/voice-room.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
