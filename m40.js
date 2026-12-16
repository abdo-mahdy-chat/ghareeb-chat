const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const mk=async()=>{const ctx=await b.createBrowserContext();const p=await ctx.newPage();await p.setViewport({width:400,height:900,isMobile:true});await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');await p.goto('http://127.0.0.1:4038/',{waitUntil:'domcontentloaded'});await sleep(1400);return p;};
  const enter=async(p)=>{await p.evaluate(()=>{const c=[...document.querySelectorAll('#commList .comm-card')].find(x=>x.querySelector('b').textContent.includes('دردشة'));c.querySelector('button').click();});await sleep(900);};
  const p1=await mk(), p2=await mk();
  await enter(p1); await enter(p2);
  await p1.evaluate(()=>{document.querySelector('#commInput').value='رسالتي أنا';document.querySelector('#commForm').dispatchEvent(new Event('submit'))}); await sleep(500);
  await p2.evaluate(()=>{document.querySelector('#commInput').value='رسالته هو';document.querySelector('#commForm').dispatchEvent(new Event('submit'))}); await sleep(800);
  const pos = await p2.evaluate(()=>[...document.querySelectorAll('#commMessages .msg')].map(m=>{const r=m.getBoundingClientRect();return {cls:m.className, left:Math.round(r.left), right:Math.round(r.right)};}));
  console.log(JSON.stringify(pos));
  await p2.screenshot({path:'/downloads/direction-fixed.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
