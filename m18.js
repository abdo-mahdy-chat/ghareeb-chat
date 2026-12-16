const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Linux; Android 13; SM-A536B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const mk=async()=>{const c=await b.createBrowserContext();const p=await c.newPage();await p.setViewport({width:400,height:900,isMobile:true});await p.setUserAgent(UA);await p.goto('http://127.0.0.1:4006/',{waitUntil:'domcontentloaded'});await sleep(1500);return p;};
  const p1=await mk();
  console.log('rooms on home (initial):', await p1.evaluate(()=>[...document.querySelectorAll('#commList .comm-card b')].map(e=>e.textContent)));
  console.log('labels:', await p1.evaluate(()=>[...document.querySelectorAll('#commList .comm-meta')].map(e=>e.textContent)));
  // افتح غرفة "دردشة عامة"
  await p1.evaluate(()=>{const cards=[...document.querySelectorAll('#commList .comm-card')];const c=cards.find(x=>x.querySelector('b').textContent.includes('دردشة'));c.querySelector('button').click();});
  await sleep(1200);
  await p1.evaluate(()=>{const i=document.querySelector('#commInput');i.value='أهلا يا جماعة، الغرفة شغالة';document.querySelector('#commForm').dispatchEvent(new Event('submit'))});
  await sleep(800);
  console.log('sent message visible:', await p1.evaluate(()=>document.querySelector('#commMessages').innerText.includes('الغرفة شغالة')));
  // زائر تالت يدخل الموقع: لازم يشوف الغرفة فوق + الرسالة موجودة
  const p3=await mk();
  console.log('rooms for a new visitor:', await p3.evaluate(()=>[...document.querySelectorAll('#commList .comm-card')].map(c=>c.querySelector('b').textContent+' | '+c.querySelector('.comm-meta').textContent)));
  await p3.evaluate(()=>{const cards=[...document.querySelectorAll('#commList .comm-card')];const c=cards.find(x=>x.querySelector('b').textContent.includes('دردشة'));c.querySelector('button').click();});
  await sleep(1200);
  console.log('new visitor sees stored message:', await p3.evaluate(()=>document.querySelector('#commMessages').innerText.includes('الغرفة شغالة')));
  await p3.screenshot({path:'/downloads/rooms-live.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
