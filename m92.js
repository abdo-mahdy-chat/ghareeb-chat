const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  for (const w of [360,390]) {
    const p=await b.newPage(); await p.setViewport({width:w,height:800,isMobile:true});
    await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
    await p.goto('http://127.0.0.1:4099/',{waitUntil:'domcontentloaded'}); await sleep(1600);
    await p.evaluate(()=>{document.querySelectorAll('#commList .comm-card button')[0].click();}); await sleep(900);
    const m = await p.evaluate(()=>{
      const c=document.querySelector('#commForm'); const r=c.getBoundingClientRect();
      const kids=[...c.children].map(el=>{const b=el.getBoundingClientRect(); return {tag:el.tagName,l:Math.round(b.left),r:Math.round(b.right)};});
      return {w:innerWidth, formLeft:Math.round(r.left), formRight:Math.round(r.right), overflowX:c.scrollWidth-c.clientWidth, kids, docOvf:document.body.scrollWidth-innerWidth};
    });
    console.log(w, JSON.stringify(m));
    await p.screenshot({path:`/tmp/composer-${w}.png`});
    await p.close();
  }
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
