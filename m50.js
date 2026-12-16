const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36';
async function join(b){
  const p=await b.newPage(); await p.setViewport({width:400,height:860,isMobile:true});
  await p.setUserAgent(UA);
  await p.goto('http://127.0.0.1:4052/',{waitUntil:'domcontentloaded'}); await sleep(1500);
  await p.evaluate(()=>{document.querySelectorAll('#commList .comm-card button')[0].click();}); await sleep(800);
  return p;
}
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p1=await join(b); const p2=await join(b);
  await p1.type('#commInput','رسالة هتتمسح للجميع'); await p1.keyboard.press('Enter'); await sleep(1200);
  const before = await p2.evaluate(()=>document.querySelectorAll('#commMessages .msg').length);
  // صاحب الرسالة يمسحها للجميع
  await p1.evaluate(()=>{const els=[...document.querySelectorAll('#commMessages .msg')];els[els.length-1].querySelector('.msg-more').click();});
  await sleep(400);
  const opts = await p1.evaluate(()=>[...document.querySelectorAll('.sheet-actions button')].map(b=>b.textContent));
  await p1.evaluate(()=>{const bs=[...document.querySelectorAll('.sheet-actions button')];bs.find(b=>b.textContent.includes('الجميع')).click();});
  await sleep(1200);
  const after = await p2.evaluate(()=>({n:document.querySelectorAll('#commMessages .msg').length, texts:[...document.querySelectorAll('#commMessages .msg-body')].map(x=>x.textContent)}));
  console.log('options:',JSON.stringify(opts),'| p2 before:',before,'| p2 after:',JSON.stringify(after));
  // عندي: p2 يمسح رسالة p1 عنده
  await p1.type('#commInput','رسالة تانية'); await p1.keyboard.press('Enter'); await sleep(1200);
  await p2.evaluate(()=>{const els=[...document.querySelectorAll('#commMessages .msg')];els[els.length-1].querySelector('.msg-more').click();});
  await sleep(400);
  await p2.evaluate(()=>{const bs=[...document.querySelectorAll('.sheet-actions button')];bs.find(b=>b.textContent.includes('عندي')).click();});
  await sleep(1000);
  const p2c = await p2.evaluate(()=>document.querySelectorAll('#commMessages .msg').length);
  const p1c = await p1.evaluate(()=>document.querySelectorAll('#commMessages .msg').length);
  console.log('after delete-for-me → p2 count',p2c,'| p1 count',p1c);
  await p2.screenshot({path:'/tmp/del-me.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
