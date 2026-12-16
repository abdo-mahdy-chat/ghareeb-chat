const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:400,height:760,isMobile:true});
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  await p.goto('http://127.0.0.1:4055/',{waitUntil:'domcontentloaded'}); await sleep(1600);
  const info = await p.evaluate(()=>{
    const out=[];
    document.querySelectorAll('*').forEach(el=>{
      if (el.scrollHeight - el.clientHeight > 40 && el.clientHeight > 100) out.push({tag:el.tagName,id:el.id,cls:el.className,sh:el.scrollHeight,ch:el.clientHeight,ov:getComputedStyle(el).overflowY});
    });
    return {docH:document.documentElement.scrollHeight, winH:innerHeight, scrollY, bodyOv:getComputedStyle(document.body).overflowY, htmlOv:getComputedStyle(document.documentElement).overflowY, scrollables:out.slice(0,6)};
  });
  console.log(JSON.stringify(info,null,1));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
