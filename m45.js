const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:400,height:900});
  p.on('console',m=>console.log('[console]',m.text().slice(0,200)));
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  await p.goto('http://127.0.0.1:4046/',{waitUntil:'domcontentloaded'}); await sleep(1500);
  const r = await p.evaluate(async ()=>{
    const res = await fetch('/icons/icon-192.png').catch(()=>null);
    const blob = res && res.ok ? await res.blob() : null;
    if (!blob) return {step:'no-blob'};
    const file = new File([blob],'x.png',{type:blob.type});
    try { const d = await compressImage(file, 1280, 0.72); return {step:'ok', len:d.length}; }
    catch(e){ return {step:'compress-fail', msg:String(e && e.message)}; }
  });
  console.log('compress test:', JSON.stringify(r));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
