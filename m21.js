const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,
    args:['--no-sandbox','--disable-dev-shm-usage','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']});
  const ctx=await b.createBrowserContext();
  await ctx.overridePermissions('http://127.0.0.1:4009',['microphone']);
  const p=await ctx.newPage(); const logs=[];
  p.on('console',m=>logs.push(m.type()+': '+m.text().slice(0,160)));
  p.on('pageerror',e=>logs.push('PAGEERR: '+e.message.slice(0,160)));
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  await p.goto('http://127.0.0.1:4009/',{waitUntil:'domcontentloaded'}); await sleep(1500);
  console.log('mediaDevices:', await p.evaluate(()=>!!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia)));
  console.log('getUserMedia direct:', await p.evaluate(async()=>{try{const s=await navigator.mediaDevices.getUserMedia({audio:true});return 'ok tracks='+s.getAudioTracks().length;}catch(e){return 'ERR '+e.name+' '+e.message;}}));
  await p.evaluate(()=>{const c=[...document.querySelectorAll('#commList .comm-card')].find(x=>x.querySelector('b').textContent.includes('دردشة'));c.querySelector('button').click();});
  await sleep(900);
  console.log('btnVoice exists:', await p.evaluate(()=>!!document.querySelector('#btnVoice')));
  await p.evaluate(()=>document.querySelector('#btnVoice').click());
  await sleep(2000);
  console.log('state:', await p.evaluate(()=>document.querySelector('#voiceState').textContent), '| toast:', await p.evaluate(()=>document.querySelector('#toast').textContent));
  console.log('logs:', logs.slice(-8));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
