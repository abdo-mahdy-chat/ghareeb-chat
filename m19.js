const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Linux; Android 13; SM-A536B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const mk=async()=>{const c=await b.createBrowserContext();const p=await c.newPage();await p.setViewport({width:400,height:900,isMobile:true});await p.setUserAgent(UA);await p.goto('http://127.0.0.1:4007/',{waitUntil:'domcontentloaded'});await sleep(1400);return p;};
  const enter=async(p)=>{await p.evaluate(()=>{const c=[...document.querySelectorAll('#commList .comm-card')].find(x=>x.querySelector('b').textContent.includes('دردشة'));c.querySelector('button').click();});await sleep(1000);};
  const p1=await mk(); await enter(p1);
  await p1.evaluate(()=>{document.querySelector('#commInput').value='أول رسالة في الغرفة';document.querySelector('#commForm').dispatchEvent(new Event('submit'))});
  await sleep(700);
  // p2 يرد على رسالة p1
  const p2=await mk(); await enter(p2);
  const first = await p2.evaluate(()=>{const m=[...document.querySelectorAll('#commMessages .msg')][0];m.click();return document.querySelector('#commReplyBar')?.innerText||'';});
  console.log('reply bar:', first);
  await p2.evaluate(()=>{document.querySelector('#commInput').value='رد على رسالتك';document.querySelector('#commForm').dispatchEvent(new Event('submit'))});
  await sleep(900);
  console.log('p1 sees reply with quote:', await p1.evaluate(()=>document.querySelector('#commMessages').innerText.includes('↩')));
  console.log('p1 sees quoted name/text:', await p1.evaluate(()=>{const q=document.querySelector('#commMessages .msg-reply');return q?q.textContent:'';}));
  await p2.screenshot({path:'/downloads/rooms-reply.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
