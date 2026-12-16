const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']});
  const p=await b.newPage(); await p.setViewport({width:400,height:860,isMobile:true});
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  await p.goto('http://127.0.0.1:4048/',{waitUntil:'domcontentloaded'}); await sleep(1600);
  await p.screenshot({path:'/tmp/rep-home.png'});
  await p.evaluate(()=>{document.querySelectorAll('#commList .comm-card button')[0].click();}); await sleep(900);
  // صورة
  const [chooser] = await Promise.all([p.waitForFileChooser({timeout:8000}), p.click('#commAttach')]);
  await chooser.accept(['/tmp/big2.jpg']); await sleep(4000);
  // فويس
  await p.click('#commRecord'); await sleep(2600); await p.click('#commRecord'); await sleep(4500);
  const info = await p.evaluate(()=>({
    imgs:document.querySelectorAll('#commMessages img.msg-img').length,
    audios:document.querySelectorAll('#commMessages audio').length,
    empties:[...document.querySelectorAll('#commMessages .msg-body')].filter(x=>!x.textContent.trim() && !x.querySelector('img,audio')).length,
    toast:(document.querySelector('.toast')||{}).textContent||''
  }));
  console.log('room test:', JSON.stringify(info));
  await p.screenshot({path:'/tmp/rep-room.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
