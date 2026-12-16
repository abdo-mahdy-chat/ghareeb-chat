const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36';
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:400,height:760,isMobile:true});
  await p.setUserAgent(UA);
  await p.goto('http://127.0.0.1:4056/',{waitUntil:'domcontentloaded'}); await sleep(1600);
  // ننزل لحد قسم الغرف
  await p.evaluate(()=>{document.querySelector('#commSection').scrollIntoView({block:'start'});});
  await sleep(400);
  const y0 = await p.evaluate(()=>Math.round(window.scrollY));
  await p.evaluate(()=>{const cs=[...document.querySelectorAll('#commList .comm-card')];const c=cs.find(x=>x.querySelector('b').textContent.includes('الكورة'));c.querySelector('button').click();});
  await sleep(900);
  const inRoom = await p.evaluate(()=>document.querySelector('.screen.active').id);
  await p.evaluate(()=>document.querySelector('#btnCommBack').click());
  await sleep(900);
  const after = await p.evaluate(()=>({screen:document.querySelector('.screen.active').id, y:Math.round(window.scrollY)}));
  console.log('rooms: before',y0,'| in room',inRoom,'| after back',JSON.stringify(after));
  // محادثات محفوظة: نفس الاختبار لو فيه محادثة
  const chats = await p.evaluate(()=>document.querySelectorAll('#chatList .chat-row').length);
  console.log('saved chats:',chats);
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
