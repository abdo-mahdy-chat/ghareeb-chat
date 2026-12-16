const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:360,height:800,isMobile:true});
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  await p.goto('http://127.0.0.1:4059/',{waitUntil:'domcontentloaded'}); await sleep(1500);
  await p.evaluate(()=>{document.querySelectorAll('#commList .comm-card button')[0].click();}); await sleep(900);
  const d = await p.evaluate(()=>{
    const el=document.querySelector('#screen-community'); const cs=getComputedStyle(el);
    const par=el.parentElement; const pcs=getComputedStyle(par);
    return {pos:cs.position, left:cs.left, right:cs.right, ml:cs.marginLeft, mr:cs.marginRight, w:cs.width, tr:cs.transform, dir:cs.direction,
            rect:el.getBoundingClientRect().toJSON(),
            parent:{tag:par.tagName,id:par.id,cls:String(par.className).slice(0,30),display:pcs.display,dir:pcs.direction,pad:pcs.padding,w:par.getBoundingClientRect().width}};
  });
  console.log(JSON.stringify(d));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
