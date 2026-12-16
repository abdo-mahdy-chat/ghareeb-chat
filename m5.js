const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const mk=async()=>{const c=await b.createBrowserContext();const p=await c.newPage();await p.setViewport({width:400,height:880,isMobile:true});await p.goto('http://127.0.0.1:3978/',{waitUntil:'domcontentloaded'});await sleep(1200);return p;};
  const p1=await mk(), p2=await mk();
  const t0=Date.now();
  await p1.evaluate(()=>document.querySelector('#btnStart').click());
  await sleep(300);
  await p2.evaluate(()=>document.querySelector('#btnStart').click());
  let m1=false,m2=false;
  for(let i=0;i<40;i++){
    await sleep(250);
    m1=await p1.evaluate(()=>document.querySelector('#screen-chat').classList.contains('active'));
    m2=await p2.evaluate(()=>document.querySelector('#screen-chat').classList.contains('active'));
    if(m1&&m2) break;
  }
  console.log('matched both?', m1, m2, 'after', Date.now()-t0, 'ms');
  if(m1&&m2){
    await p1.evaluate(()=>{document.querySelector('#msgInput').value='ازيك يا صاحبي';document.querySelector('#msgForm').dispatchEvent(new Event('submit'))});
    await sleep(800);
    console.log('p2 sees msg:', await p2.evaluate(()=>document.querySelector('#messages').innerText.includes('ازيك يا صاحبي')));
  } else {
    console.log('p1 queue numbers:', await p1.evaluate(()=>document.querySelector('#queueOnline').textContent+'/'+document.querySelector('#queueWaiting').textContent));
    console.log('p2 queue numbers:', await p2.evaluate(()=>document.querySelector('#queueOnline').textContent+'/'+document.querySelector('#queueWaiting').textContent));
  }
  await p1.screenshot({path:'/downloads/same-ip-chat.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
