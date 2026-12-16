const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:360,height:800,isMobile:true});
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  await p.goto('http://127.0.0.1:4061/',{waitUntil:'domcontentloaded'}); await sleep(1500);
  await p.evaluate(()=>{document.querySelectorAll('#commList .comm-card button')[0].click();}); await sleep(800);
  const d=await p.evaluate(()=>{
    const cb=document.querySelector('#screen-community .chatbar'); const cs=getComputedStyle(cb);
    const par=cb.parentElement; const pcs=getComputedStyle(par);
    return {cb:{pos:cs.position,left:cs.left,right:cs.right,ml:cs.marginLeft,mr:cs.marginRight,pad:cs.padding,w:cs.width,tr:cs.transform,fl:cs.float,dsp:cs.display},
            par:{id:par.id,cls:String(par.className),pos:pcs.position,w:pcs.width,pad:pcs.padding,dsp:pcs.display,dir:pcs.direction,sw:par.scrollWidth,cw:par.clientWidth},
            firstChild:(()=>{const f=cb.firstElementChild;const r=f.getBoundingClientRect();return {tag:f.tagName,cls:String(f.className).slice(0,30),l:Math.round(r.left),w:Math.round(r.width)};})()};
  });
  console.log(JSON.stringify(d,null,1));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
