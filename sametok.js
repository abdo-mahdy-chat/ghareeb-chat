const puppeteer=require('puppeteer-core');
const {spawn}=require('child_process');
const PORT=3996, BASE=`http://127.0.0.1:${PORT}/`;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const srv=spawn('node',['server.js'],{env:{...process.env,PORT},stdio:['ignore','pipe','pipe']});
  const srvLog=[]; srv.stdout.on('data',d=>srvLog.push(d.toString().trim())); srv.stderr.on('data',d=>srvLog.push('ERR '+d.toString().trim()));
  await sleep(1500);
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio']});
  const ctx=await b.createBrowserContext();
  const p1=await ctx.newPage(); const p2=await ctx.newPage();
  for(const p of [p1,p2]){ await p.setViewport({width:400,height:860,isMobile:true}); await p.goto(BASE,{waitUntil:'domcontentloaded'}); }
  await sleep(1000);
  const t1=await p1.evaluate(()=>localStorage.getItem('rc_token'));
  const t2=await p2.evaluate(()=>localStorage.getItem('rc_token'));
  console.log('same token in both tabs?', t1===t2);
  await p1.click('#btnStart'); await sleep(500);
  await p2.click('#btnStart');
  for(let i=0;i<8;i++){
    await sleep(800);
    const h=await (await fetch(BASE+'api/health')).json();
    const s1=await p1.evaluate(()=>document.querySelector('.screen.active')?.id);
    const s2=await p2.evaluate(()=>document.querySelector('.screen.active')?.id);
    const q1=await p1.evaluate(()=>document.querySelector('#queueCount')?.innerText);
    const q2=await p2.evaluate(()=>document.querySelector('#queueCount')?.innerText);
    console.log(`t=${((i+1)*0.8).toFixed(1)}s online=${h.online} queue=${h.queue} rooms=${h.rooms} | p1=${s1} qc=${q1} | p2=${s2} qc=${q2}`);
  }
  console.log('--- server log tail ---');
  console.log(srvLog.slice(-12).join('\n'));
  await b.close(); srv.kill(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
