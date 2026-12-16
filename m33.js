const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:400,height:900,isMobile:true});
  p.on('pageerror',e=>console.log('PAGEERR:',e.message.slice(0,140)));
  p.on('console',m=>{if(m.type()==='error')console.log('CONSOLE:',m.text().slice(0,140))});
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  await p.goto('http://127.0.0.1:4030/',{waitUntil:'domcontentloaded'}); await sleep(1500);
  const r = await p.evaluate(async()=>{
    const out = {token: typeof token !== 'undefined' ? String(token).slice(0,8) : 'undef', hasFn: typeof loadChats};
    try { const res = await fetch('/api/chats?token=' + encodeURIComponent(token)); out.status = res.status; out.body = (await res.text()).slice(0,120); } catch(e){ out.err = e.message; }
    return out;
  });
  console.log(JSON.stringify(r));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
