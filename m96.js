const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:360,height:800,isMobile:true});
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  await p.goto('http://127.0.0.1:4101/',{waitUntil:'domcontentloaded'}); await sleep(1700);
  await p.evaluate(()=>navGo('profile')); await sleep(800);
  await p.evaluate(()=>document.querySelector('#profEdit').click()); await sleep(500);
  let [c1] = await Promise.all([p.waitForFileChooser({timeout:8000}), p.click('#pfAvatarUpload')]);
  await c1.accept(['/tmp/big2.jpg']); await sleep(2200);
  await p.evaluate(()=>{const m=document.querySelector('#modal-profile'); if(!m.classList.contains('on')) document.querySelector('#profEdit').click();}); await sleep(400);
  let [c2] = await Promise.all([p.waitForFileChooser({timeout:8000}), p.click('#pfCoverUpload')]);
  await c2.accept(['/tmp/big2.jpg']); await sleep(2500);
  const st = await p.evaluate(()=>({av:getComputedStyle(document.querySelector('#profAv')).backgroundImage.slice(0,30), cover:getComputedStyle(document.querySelector('#profCover')).backgroundImage.slice(0,30), ovf:document.body.scrollWidth-innerWidth}));
  console.log(JSON.stringify(st));
  await p.screenshot({path:'/tmp/prof-final2.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
