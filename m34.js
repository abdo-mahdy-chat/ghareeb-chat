const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:400,height:900,isMobile:true});
  p.on('pageerror',e=>console.log('PAGEERR:',e.message.slice(0,140)));
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  await p.setRequestInterception(true);
  const now = Date.now();
  p.on('request', req => {
    const u = req.url();
    if (u.includes('/api/chats?token=')) {
      console.log('INTERCEPT list');
      return req.respond({status:200, contentType:'application/json', body: JSON.stringify({ok:true, chats:[
        {partner:'aaa111', name:'غريب من مصر', online:true, last:'السلام عليكم، عامل ايه؟', at:new Date(now-60000).toISOString(), unread:2},
        {partner:'bbb222', name:'غريب من السعودية', online:false, last:'هكلمك بكرة إن شاء الله', at:new Date(now-7200000).toISOString(), unread:0}
      ]})});
    }
    req.continue();
  });
  await p.goto('http://127.0.0.1:4031/',{waitUntil:'domcontentloaded'}); await sleep(2000);
  const dbg = await p.evaluate(async()=>{
    const res = await fetch('/api/chats?token=' + encodeURIComponent(token));
    const txt = await res.text();
    return {status: res.status, body: txt.slice(0,200), section: document.querySelector('#chatsSection').style.display};
  });
  console.log(JSON.stringify(dbg));
  await p.evaluate(()=>loadChats()); await sleep(800);
  console.log('after manual loadChats, rows:', await p.evaluate(()=>document.querySelectorAll('.chat-row').length), 'display:', await p.evaluate(()=>document.querySelector('#chatsSection').style.display));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
