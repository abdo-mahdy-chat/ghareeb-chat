const puppeteer=require('puppeteer-core');
const {spawn}=require('child_process');
const PORT=3995, BASE=`http://127.0.0.1:${PORT}/`;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const srv=spawn('node',['server.js'],{env:{...process.env,PORT},stdio:'ignore'});
  await sleep(1500);
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio']});
  const ctx=await b.createBrowserContext();
  const wrap=()=>{ const Orig=window.WebSocket; window.__wsCount=0;
    window.WebSocket=function(...a){ window.__wsCount++; return new Orig(...a); };
    window.WebSocket.prototype=Orig.prototype; };
  const mk=async()=>{ const p=await ctx.newPage(); await p.setViewport({width:400,height:860,isMobile:true});
    await p.evaluateOnNewDocument(wrap); await p.goto(BASE,{waitUntil:'domcontentloaded'}); return p; };
  const p1=await mk(), p2=await mk();
  await sleep(800);
  console.log('same token?', (await p1.evaluate(()=>localStorage.getItem('rc_token'))) === (await p2.evaluate(()=>localStorage.getItem('rc_token'))));
  await p1.click('#btnStart'); await sleep(400); await p2.click('#btnStart');
  for(let i=0;i<6;i++){
    await sleep(1000);
    let h={}; try{ h=await (await fetch(BASE+'api/health')).json(); }catch(_){}
    let s1='?',s2='?',c1='?',c2='?';
    try{ s1=await p1.evaluate(()=>document.querySelector('.screen.active')?.id); c1=await p1.evaluate(()=>window.__wsCount); }catch(e){ s1='ERR'; }
    try{ s2=await p2.evaluate(()=>document.querySelector('.screen.active')?.id); c2=await p2.evaluate(()=>window.__wsCount); }catch(e){ s2='ERR'; }
    console.log(`t=${i+1}s online=${h.online} queue=${h.queue} | p1 ${s1} ws=${c1} | p2 ${s2} ws=${c2}`);
  }
  await b.close(); srv.kill(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
