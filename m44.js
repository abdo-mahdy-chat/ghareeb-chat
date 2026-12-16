const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:400,height:900,isMobile:true});
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  await p.goto('http://127.0.0.1:4047/',{waitUntil:'domcontentloaded'}); await sleep(1600);
  const rooms = await p.evaluate(()=>[...document.querySelectorAll('#commList .comm-card')].map(c=>c.querySelector('b').textContent+' | '+c.querySelector('.comm-meta').textContent));
  console.log('rooms('+rooms.length+'):', JSON.stringify(rooms));
  await p.evaluate(()=>{document.querySelectorAll('#commList .comm-card button')[0].click();}); await sleep(900);
  const [chooser] = await Promise.all([p.waitForFileChooser({timeout:8000}), p.click('#commAttach')]);
  await chooser.accept(['/tmp/big2.jpg']);
  await sleep(6000);
  const info = await p.evaluate(()=>{
    const imgs=[...document.querySelectorAll('#commMessages img.msg-img')];
    return {n:imgs.length, w:imgs.map(i=>i.naturalWidth), toast:(document.querySelector('.toast')||{}).textContent||''};
  });
  console.log('images:', JSON.stringify(info));
  await p.screenshot({path:'/tmp/rooms-test.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
