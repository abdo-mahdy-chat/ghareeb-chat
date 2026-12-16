const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:400,height:900,isMobile:true});
  p.on('pageerror',e=>console.log('PAGEERR:',e.message.slice(0,140)));
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  await p.goto('http://127.0.0.1:4032/',{waitUntil:'domcontentloaded'}); await sleep(1500);
  await p.evaluate(() => {
    const now = Date.now();
    const orig = window.fetch;
    window.fetch = (u, o) => {
      const url = String(u);
      if (url.includes('/api/chats?token=')) return Promise.resolve(new Response(JSON.stringify({ok:true, chats:[
        {partner:'aaa111', name:'غريب من مصر', online:true, last:'السلام عليكم، عامل ايه؟', at:new Date(now-60000).toISOString(), unread:2},
        {partner:'bbb222', name:'غريب من السعودية', online:false, last:'هكلمك بكرة إن شاء الله', at:new Date(now-7200000).toISOString(), unread:0}
      ]}), {headers:{'content-type':'application/json'}}));
      if (url.includes('/messages?token=')) return Promise.resolve(new Response(JSON.stringify({ok:true, partner:'aaa111', name:'غريب من مصر', online:true, messages:[
        {id:1, text:'السلام عليكم', mine:false, at:new Date(now-120000).toISOString()},
        {id:2, text:'وعليكم السلام، أخبارك؟', mine:true, at:new Date(now-90000).toISOString()},
        {id:3, text:'تمام الحمد لله، انت عامل ايه؟', mine:false, at:new Date(now-60000).toISOString()}
      ]}), {headers:{'content-type':'application/json'}}));
      return orig(u, o);
    };
    return loadChats();
  });
  await sleep(800);
  console.log('rows:', await p.evaluate(()=>[...document.querySelectorAll('.chat-row b')].map(e=>e.textContent)), 'display:', await p.evaluate(()=>document.querySelector('#chatsSection').style.display));
  await p.evaluate(()=>document.querySelector('#chatsSection').scrollIntoView());
  await p.screenshot({path:'/downloads/chats-list.png'});
  await p.evaluate(()=>document.querySelectorAll('.chat-row')[0].click()); await sleep(1200);
  console.log('screen:', await p.evaluate(()=>document.querySelector('.screen.active').id), 'msgs:', await p.evaluate(()=>document.querySelectorAll('#threadMessages .msg').length), 'state:', await p.evaluate(()=>document.querySelector('#threadState').textContent));
  await p.screenshot({path:'/downloads/thread-view.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
