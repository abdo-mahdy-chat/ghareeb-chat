const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:400,height:880,isMobile:true});
  await p.goto('http://127.0.0.1:3996/',{waitUntil:'load'}); await sleep(2500);
  const reg = await p.evaluate(async()=>{ const r=await navigator.serviceWorker.getRegistration(); return r? {scope:r.scope, active: !!r.active} : null;});
  console.log('SW:', JSON.stringify(reg));
  const mf = await p.evaluate(async()=>{const r=await fetch('/manifest.json');const j=await r.json();return {status:r.status,name:j.name,icons:j.icons.length,display:j.display};});
  console.log('manifest:', JSON.stringify(mf));
  const client = await p.target().createCDPSession();
  await client.send('Page.enable');
  try { const r = await client.send('Page.getInstallabilityErrors'); console.log('installability errors:', JSON.stringify(r.installabilityErrors)); }
  catch(e){ console.log('CDP installability check failed:', e.message.slice(0,120)); }
  await p.screenshot({path:'/downloads/pwa-home.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
