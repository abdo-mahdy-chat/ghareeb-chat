const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:360,height:800,isMobile:true});
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  await p.goto('http://127.0.0.1:4074/',{waitUntil:'domcontentloaded'}); await sleep(1500);
  await p.evaluate(()=>{document.querySelector('[data-nav="posts"]').click();}); await sleep(700);
  await p.click('#postBody'); await p.type('#postBody','منشور'); await p.click('#postSend'); await sleep(1200);
  const off = await p.evaluate(()=>{
    const vw=innerWidth, out=[];
    document.querySelectorAll('#screen-feed *').forEach(el=>{
      const r=el.getBoundingClientRect();
      if (r.right>vw+1||r.left<-1) out.push({tag:el.tagName,cls:String(el.className).slice(0,32),l:Math.round(r.left),r:Math.round(r.right)});
    });
    return {vw, out:out.slice(0,6), sw:document.body.scrollWidth};
  });
  console.log(JSON.stringify(off,null,1));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
