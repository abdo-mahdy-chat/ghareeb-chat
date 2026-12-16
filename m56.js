const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:360,height:800,isMobile:true});
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  await p.goto('http://127.0.0.1:4058/',{waitUntil:'domcontentloaded'}); await sleep(1500);
  await p.evaluate(()=>{document.querySelectorAll('#commList .comm-card button')[0].click();}); await sleep(900);
  await p.click('#commInput'); await p.type('#commInput','تجربة عرض'); await p.evaluate(()=>document.querySelector('#commForm').dispatchEvent(new Event('submit',{cancelable:true}))); await sleep(1200);
  const d = await p.evaluate(()=>{
    const vw=innerWidth, out=[];
    document.querySelectorAll('#screen-community *').forEach(el=>{
      const r=el.getBoundingClientRect();
      if (r.width>vw+2 || r.right>vw+2 || r.left<-2) out.push({tag:el.tagName,id:el.id,cls:String(el.className).slice(0,40),l:Math.round(r.left),r:Math.round(r.right),w:Math.round(r.width)});
    });
    return {vw, bodyScrollLeft:document.body.scrollLeft, bodySW:document.body.scrollWidth, bodyCW:document.body.clientWidth, offenders:out.slice(0,8)};
  });
  console.log(JSON.stringify(d,null,1));
  await p.screenshot({path:'/tmp/reg360.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
