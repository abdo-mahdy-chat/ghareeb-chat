const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const BASE='http://127.0.0.1:'+(process.env.PORT||3000)+'/';
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const ctx=await b.createBrowserContext();
  let p=await ctx.newPage(); await p.setViewport({width:390,height:880}); await p.setUserAgent(UA);
  await p.goto(BASE,{waitUntil:'domcontentloaded'}); await sleep(1600);
  // ارفع صورة وغلاف من غير اسم ولا نبذة
  await p.evaluate(()=>navGo('profile')); await sleep(700);
  await p.evaluate(()=>document.querySelector('#profEdit').click()); await sleep(500);
  let [c1]=await Promise.all([p.waitForFileChooser({timeout:12000}), p.click('#pfAvatarUpload')]);
  await c1.accept(['/tmp/av.jpg']); await sleep(1600);
  await p.evaluate(()=>{const m=document.querySelector('#modal-profile'); if(!m.classList.contains('on')) document.querySelector('#profEdit').click();}); await sleep(400);
  let [c2]=await Promise.all([p.waitForFileChooser({timeout:12000}), p.click('#pfCoverUpload')]);
  await c2.accept(['/tmp/cov.jpg']); await sleep(1800);
  await p.evaluate(()=>document.querySelectorAll('.modal').forEach(m=>m.classList.remove('on'))); await sleep(500);
  const tok=await p.evaluate(()=>localStorage.getItem('rc_token'));
  for (const w of [360,390,430,1280]) {
    const q=await ctx.newPage(); await q.setViewport({width:w,height:880}); await q.setUserAgent(UA);
    await q.goto(BASE,{waitUntil:'domcontentloaded'}); await sleep(1600);
    await q.evaluate(()=>navGo('profile')); await sleep(1000);
    const info=await q.evaluate(()=>{
      const av=document.querySelector('#profAv').getBoundingClientRect();
      const nm=document.querySelector('#profName').getBoundingClientRect();
      const cover=document.querySelector('#profCover').getBoundingClientRect();
      return {name:(document.querySelector('#profName')||{}).textContent, user:(document.querySelector('#profUser')||{}).textContent,
        bio:(document.querySelector('#profBio')||{}).textContent,
        avTop:Math.round(av.top), avBottom:Math.round(av.bottom), coverBottom:Math.round(cover.bottom),
        nameTop:Math.round(nm.top), overlap:Math.round(av.bottom-nm.top),
        nameFullWidth:Math.round(nm.width)>=Math.round(document.querySelector('.prof-id').getBoundingClientRect().width)-2,
        ovf:document.body.scrollWidth-innerWidth};
    });
    console.log(w, JSON.stringify(info));
    await q.screenshot({path:`/tmp/prof2-${w}.png`});
    await q.close();
  }
  // نسخة باسم طويل ونبذة عشان نتأكد مفيش لف حول الصورة
  await p.evaluate(async()=>{await fetch('/api/profile',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token:localStorage.getItem('rc_token'),username:'عبده محمد مهدي',bio:'صاحب غريب — بحب الكورة والتقنية والقراءة.'})});});
  for (const w of [360,390]) {
    const q=await ctx.newPage(); await q.setViewport({width:w,height:880}); await q.setUserAgent(UA);
    await q.goto(BASE,{waitUntil:'domcontentloaded'}); await sleep(1600);
    await q.evaluate(()=>navGo('profile')); await sleep(1000);
    const info=await q.evaluate(()=>{const av=document.querySelector('#profAv').getBoundingClientRect();const nm=document.querySelector('#profName').getBoundingClientRect();
      return {name:(document.querySelector('#profName')||{}).textContent, user:(document.querySelector('#profUser')||{}).textContent, avBottom:Math.round(av.bottom), nameTop:Math.round(nm.top), ovf:document.body.scrollWidth-innerWidth};});
    console.log('long-'+w, JSON.stringify(info));
    await q.screenshot({path:`/tmp/prof3-${w}.png`});
    await q.close();
  }
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
