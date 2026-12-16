const puppeteer=require('puppeteer-core');
const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  const mk=async()=>{const ctx=await b.createBrowserContext();await ctx.overridePermissions('http://127.0.0.1:4034',['microphone']);const p=await ctx.newPage();await p.setViewport({width:400,height:900,isMobile:true});await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');await p.goto('http://127.0.0.1:4034/',{waitUntil:'domcontentloaded'});await sleep(1400);return p;};
  const enter=async(p)=>{await p.evaluate(()=>{const c=[...document.querySelectorAll('#commList .comm-card')].find(x=>x.querySelector('b').textContent.includes('دردشة'));c.querySelector('button').click();});await sleep(900);};
  const p1=await mk(), p2=await mk();
  await enter(p1); await enter(p2);
  // رفع صورة عبر الـAPI مباشرة من الصفحة (نفس مسار الضغط)
  const up = await p1.evaluate(async () => {
    const cv = document.createElement('canvas'); cv.width = 600; cv.height = 400;
    const g = cv.getContext('2d'); g.fillStyle = '#B8323C'; g.fillRect(0,0,600,400); g.fillStyle='#fff'; g.font='48px sans-serif'; g.fillText('GHAREEB', 120, 220);
    const dataUrl = cv.toDataURL('image/jpeg', 0.72);
    const r = await fetch('/api/upload', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ token, dataUrl }) });
    return await r.json();
  });
  console.log('upload:', JSON.stringify(up));
  await p1.evaluate((id)=>wsSend({type:'communityMsg', id: currentCommunity, text:'', image:id}), up.id);
  await sleep(1200);
  console.log('p2 sees image:', await p2.evaluate(()=>{const i=document.querySelector('#commMessages img.msg-img');return i? {src:i.getAttribute('src'), w:i.naturalWidth, h:i.naturalHeight}:null;}));
  await p2.screenshot({path:'/downloads/image-message.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
