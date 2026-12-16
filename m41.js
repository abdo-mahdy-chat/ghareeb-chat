const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  const mk=async()=>{const ctx=await b.createBrowserContext();await ctx.overridePermissions('http://127.0.0.1:4039',['microphone']);const p=await ctx.newPage();await p.setViewport({width:400,height:900,isMobile:true});await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');await p.goto('http://127.0.0.1:4039/',{waitUntil:'domcontentloaded'});await sleep(1400);return p;};
  const enter=async(p)=>{await p.evaluate(()=>{const c=[...document.querySelectorAll('#commList .comm-card')].find(x=>x.querySelector('b').textContent.includes('دردشة'));c.querySelector('button').click();});await sleep(900);};
  const p1=await mk(), p2=await mk();
  await enter(p1);
  // صورة في الغرفة
  const up = await p1.evaluate(async () => {
    const cv = document.createElement('canvas'); cv.width=400; cv.height=300;
    const g=cv.getContext('2d'); g.fillStyle='#B8323C'; g.fillRect(0,0,400,300);
    const r = await fetch('/api/upload',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token,dataUrl:cv.toDataURL('image/jpeg',0.7)})});
    return await r.json();
  });
  await p1.evaluate((id)=>wsSend({type:'communityMsg', id: currentCommunity, text:'', image:id}), up.id);
  await sleep(900);
  // زائر تاني يدخل الغرفة → لازم يشوف الصورة في التاريخ
  await enter(p2);
  await sleep(1200);
  console.log('p2 sees image in history:', await p2.evaluate(()=>!!document.querySelector('#commMessages img.msg-img')));
  // الرجوع: لازم يرجع لنفس مكان التمرير
  await p1.evaluate(()=>{window.scrollTo(0, 300);}); await sleep(300);
  await p1.evaluate(()=>{const c=[...document.querySelectorAll('#commList .comm-card')].find(x=>x.querySelector('b').textContent.includes('كورة'));c.querySelector('button').click();}); await sleep(800);
  await p1.goBack().catch(()=>{}); await sleep(900);
  console.log('after back, screen:', await p1.evaluate(()=>document.querySelector('.screen.active').id), '| scrollY:', await p1.evaluate(()=>Math.round(window.scrollY)));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
