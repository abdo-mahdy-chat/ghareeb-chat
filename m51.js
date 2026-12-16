const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36';
async function join(b){
  const p=await b.newPage(); await p.setViewport({width:400,height:860,isMobile:true});
  await p.setUserAgent(UA);
  await p.goto('http://127.0.0.1:4053/',{waitUntil:'domcontentloaded'}); await sleep(1500);
  await p.evaluate(()=>{document.querySelectorAll('#commList .comm-card button')[0].click();}); await sleep(900);
  return p;
}
async function send(p,txt){ await p.click('#commInput'); await p.type('#commInput',txt); await p.evaluate(()=>document.querySelector('#commForm').dispatchEvent(new Event('submit',{cancelable:true}))); await sleep(1200); }
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p1=await join(b); const p2=await join(b);
  await send(p1,'رسالة هتتمسح للجميع');
  console.log('counts after send p1/p2:', await p1.evaluate(()=>document.querySelectorAll('#commMessages .msg').length), await p2.evaluate(()=>document.querySelectorAll('#commMessages .msg').length));
  await p1.evaluate(()=>{const els=[...document.querySelectorAll('#commMessages .msg')];els[els.length-1].querySelector('.msg-more').click();});
  await sleep(400);
  const opts = await p1.evaluate(()=>[...document.querySelectorAll('.sheet-actions button')].map(b=>b.textContent));
  await p1.evaluate(()=>{const bs=[...document.querySelectorAll('.sheet-actions button')];const t=bs.find(b=>b.textContent.includes('الجميع'));if(t)t.click();});
  await sleep(1300);
  const after = await p2.evaluate(()=>({n:document.querySelectorAll('#commMessages .msg').length,texts:[...document.querySelectorAll('#commMessages .msg-body')].map(x=>x.textContent)}));
  console.log('options:',JSON.stringify(opts),'| p2 after all-delete:',JSON.stringify(after));
  await p2.screenshot({path:'/tmp/del-all.png'});
  await send(p1,'رسالة تانية');
  await p2.evaluate(()=>{const els=[...document.querySelectorAll('#commMessages .msg')];els[els.length-1].querySelector('.msg-more').click();});
  await sleep(400);
  await p2.evaluate(()=>{const bs=[...document.querySelectorAll('.sheet-actions button')];const t=bs.find(b=>b.textContent.includes('عندي'));if(t)t.click();});
  await sleep(1000);
  console.log('delete-for-me → p2',await p2.evaluate(()=>document.querySelectorAll('#commMessages .msg').length),'p1',await p1.evaluate(()=>document.querySelectorAll('#commMessages .msg').length));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
