const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  for (const [w,tag] of [[360,'m360'],[1280,'d1280']]) {
    const p=await b.newPage(); await p.setViewport({width:w,height:800,isMobile:w<600});
    await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
    await p.goto('http://127.0.0.1:4107/',{waitUntil:'domcontentloaded'}); await sleep(1700);
    await p.evaluate(()=>navGo('profile')); await sleep(900);
    await p.evaluate(()=>document.querySelector('#profEdit').click()); await sleep(400);
    let [c1] = await Promise.all([p.waitForFileChooser({timeout:8000}), p.click('#pfAvatarUpload')]);
    await c1.accept(['/tmp/av.jpg']); await sleep(2000);
    await p.evaluate(()=>{const m=document.querySelector('#modal-profile'); if(!m.classList.contains('on')) document.querySelector('#profEdit').click();}); await sleep(300);
    let [c2] = await Promise.all([p.waitForFileChooser({timeout:8000}), p.click('#pfCoverUpload')]);
    await c2.accept(['/tmp/cov.jpg']); await sleep(2200);
    // اقفل النافذة
    await p.evaluate(()=>{document.querySelectorAll('#modal-profile [data-close]').forEach(b=>b.click()); document.querySelectorAll('.modal').forEach(m=>m.classList.remove('on'));}); await sleep(800);
    const st = await p.evaluate(()=>{
      const t=document.body.innerText||'';
      const avEl=document.querySelector('#profAv');
      return {screen:document.querySelector('.screen.active').id,
        av:getComputedStyle(avEl).backgroundImage.slice(0,25),
        cover:getComputedStyle(document.querySelector('#profCover')).backgroundImage.slice(0,25),
        ovf:document.body.scrollWidth-innerWidth,
        imgLeak:/img:[0-9a-f]{6,}/i.test(t),
        ghareebPlaceholder:/^\s*غريب\s*$/.test((document.querySelector('.prof-id h3')||{}).innerText||''),
        name:(document.querySelector('.prof-id h3')||{}).innerText,
        user:(document.querySelector('.prof-user')||{}).innerText,
        userClipped:(()=>{const e=document.querySelector('.prof-user');return e?e.scrollWidth>e.clientWidth+1:false})(),
        headerHasImgText:/img:/i.test((document.querySelector('#topbar')||document.body).innerText||'')
      };});
    console.log('TXT', tag, (await p.evaluate(()=>document.body.innerText)).slice(0,60).replace(/\n/g,' | '));
    console.log(tag, JSON.stringify(st));
    await p.screenshot({path:`/tmp/profile-${tag}.png`});
    await p.close();
  }
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
