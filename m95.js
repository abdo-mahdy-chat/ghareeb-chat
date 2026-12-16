const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:360,height:800,isMobile:true});
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  p.on('pageerror',e=>console.log('[pageerror]',e.message.slice(0,120)));
  await p.goto('http://127.0.0.1:4100/',{waitUntil:'domcontentloaded'}); await sleep(1700);
  // رفع صورة شخصية + غلاف من صفحة البروفايل
  await p.evaluate(()=>navGo('profile')); await sleep(900);
  await p.evaluate(()=>document.querySelector('#profEdit').click()); await sleep(600);
  const [c1] = await Promise.all([p.waitForFileChooser({timeout:8000}), p.click('#pfAvatarUpload')]);
  await c1.accept(['/tmp/big2.jpg']); await sleep(2500);
  await p.evaluate(()=>{const m=document.querySelector('#modal-profile'); if(m && !m.classList.contains('on')) document.querySelector('#profEdit').click();}); await sleep(500);
  const [c2] = await Promise.all([p.waitForFileChooser({timeout:8000}), p.click('#pfCoverUpload')]);
  await c2.accept(['/tmp/big2.jpg']); await sleep(2500);
  const st = await p.evaluate(()=>({
    screen:document.querySelector('.screen.active').id,
    av:getComputedStyle(document.querySelector('#profAv')).backgroundImage.slice(0,40),
    cover:getComputedStyle(document.querySelector('#profCover')).backgroundImage.slice(0,40),
    startButtons:document.querySelectorAll('#btnStart').length,
    overflow:document.body.scrollWidth-innerWidth
  }));
  console.log('profile:',JSON.stringify(st));
  await p.evaluate(()=>navGo('home')); await sleep(800);
  console.log('home start buttons:', await p.evaluate(()=>document.querySelectorAll('#btnStart').length), 'overflow', await p.evaluate(()=>document.body.scrollWidth-innerWidth));
  await p.screenshot({path:'/tmp/prof-final.png'});
  await p.evaluate(()=>navGo('profile')); await sleep(1000);
  await p.screenshot({path:'/tmp/prof-final2.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
