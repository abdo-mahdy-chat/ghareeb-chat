const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function run(w,h){
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:w,height:h,isMobile:true});
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  await p.goto('http://127.0.0.1:4062/',{waitUntil:'domcontentloaded'}); await sleep(1500);
  await p.evaluate(()=>{document.body.scrollTop=700;});
  await p.evaluate(()=>{const cs=[...document.querySelectorAll('#commList .comm-card')];const c=cs.find(x=>x.querySelector('b').textContent.includes('الكورة'));c.querySelector('button').click();});
  await sleep(800);
  await p.click('#commInput'); await p.type('#commInput','تجربة عرض'); await p.evaluate(()=>document.querySelector('#commForm').dispatchEvent(new Event('submit',{cancelable:true}))); await sleep(1200);
  const m = await p.evaluate(()=>{const el=document.querySelector('#screen-community');const r=el.getBoundingClientRect();const cb=document.querySelector('#screen-community .chatbar').getBoundingClientRect();return {vw:innerWidth,screenL:Math.round(r.left),screenW:Math.round(r.width),barL:Math.round(cb.left),barR:Math.round(cb.right),sw:document.body.scrollWidth};});
  await p.screenshot({path:`/tmp/fix-${w}.png`});
  await b.close(); return m;
}
(async()=>{ console.log('360:',JSON.stringify(await run(360,800))); console.log('390:',JSON.stringify(await run(390,844))); process.exit(0); })().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
