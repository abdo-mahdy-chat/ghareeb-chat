const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:400,height:900,isMobile:true});
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  const res = await p.goto('http://127.0.0.1:4041/',{waitUntil:'domcontentloaded'}); await sleep(1500);
  console.log('index cache:', res.headers()['cache-control']);
  console.log('script src:', await p.evaluate(()=>[...document.querySelectorAll('script[src]')].map(s=>s.getAttribute('src')).join(',')));
  await p.evaluate(()=>{document.querySelectorAll('#commList .comm-card button')[0].click();}); await sleep(900);
  console.log('in room:', await p.evaluate(()=>document.querySelector('.screen.active').id));
  const [chooser] = await Promise.all([p.waitForFileChooser({timeout:8000}), p.click('#commAttach')]);
  await chooser.accept(['/tmp/big.jpg']);
  await sleep(4000);
  const info = await p.evaluate(()=>{
    const imgs=[...document.querySelectorAll('#commMessages img.msg-img')];
    return {n:imgs.length, loaded: imgs.map(i=>i.naturalWidth), toast:(document.querySelector('.toast')||{}).textContent||''};
  });
  console.log('images:', JSON.stringify(info));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
