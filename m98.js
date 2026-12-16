const puppeteer=require('puppeteer-core');
const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b64=f=>'data:image/jpeg;base64,'+fs.readFileSync(f).toString('base64');
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  for (const [w,tag] of [[360,'m360'],[1280,'d1280']]) {
    const p=await b.newPage(); await p.setViewport({width:w,height:800,isMobile:w<600});
    await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
    await p.goto('http://127.0.0.1:4109/',{waitUntil:'domcontentloaded'}); await sleep(1600);
    // بروفايل: صورة + غلاف + يوزر
    await p.evaluate(()=>navGo('profile')); await sleep(600);
    await p.evaluate(()=>document.querySelector('#profEdit').click()); await sleep(400);
    let [c1]=await Promise.all([p.waitForFileChooser({timeout:8000}), p.click('#pfAvatarUpload')]);
    await c1.accept(['/tmp/av.jpg']); await sleep(1600);
    await p.evaluate(()=>{const m=document.querySelector('#modal-profile'); if(!m.classList.contains('on')) document.querySelector('#profEdit').click();}); await sleep(300);
    let [c2]=await Promise.all([p.waitForFileChooser({timeout:8000}), p.click('#pfCoverUpload')]);
    await c2.accept(['/tmp/cov.jpg']); await sleep(1800);
    await p.evaluate(()=>{document.querySelectorAll('.modal').forEach(m=>m.classList.remove('on'));}); await sleep(300);
    // منشورات عبر الـAPI
    const made=await p.evaluate(async (img)=>{
      const up=await fetch('/api/upload',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token,dataUrl:img})}).then(r=>r.json()).catch(()=>({}));
      const a=await fetch('/api/posts',{method:'POST',headers:{'content-type':'application/json','x-ghareeb-csrf':window.__csrf||''},body:JSON.stringify({token,body:'منشور تجريبي للشكل الجديد — إحساس التطبيق.'})}).then(r=>r.json()).catch(e=>({e:String(e)}));
      const b2=await fetch('/api/posts',{method:'POST',headers:{'content-type':'application/json','x-ghareeb-csrf':window.__csrf||''},body:JSON.stringify({token,body:'منشور بصورة عشان نجرب العارض.',image:up&&up.id})}).then(r=>r.json()).catch(e=>({e:String(e)}));
      return {up:up&&up.id,a,b:b2};
    }, b64('/tmp/pimg.jpg'));
    console.log('posts', tag, JSON.stringify(made).slice(0,200));
    await p.evaluate(()=>navGo('posts')); await sleep(1500);
    const st1=await p.evaluate(()=>({n:document.querySelectorAll('#feedList .post-card').length, avBg:getComputedStyle(document.querySelector('#feedList .post-av')).backgroundImage.slice(0,24), ovf:document.body.scrollWidth-innerWidth}));
    console.log('feed', tag, JSON.stringify(st1));
    await p.screenshot({path:`/tmp/feed-${tag}.png`});
    // عارض الصورة
    const hasImg=await p.evaluate(()=>!!document.querySelector('#feedList .post-img'));
    if(hasImg){ await p.evaluate(()=>document.querySelector('#feedList .post-img').click()); await sleep(500);
      const lb=await p.evaluate(()=>{const l=document.getElementById('lightbox');return l?l.classList.contains('on'):false;});
      console.log('lightbox', tag, lb);
      await p.screenshot({path:`/tmp/light-${tag}.png`});
      await p.evaluate(()=>document.getElementById('lightbox').classList.remove('on'));
    }
    // استرجاع السكرول
    await p.evaluate(()=>pageScrollTo(400)); await sleep(200);
    await p.evaluate(()=>navGo('profile')); await sleep(700);
    await p.evaluate(()=>navGo('posts')); await sleep(800);
    const y=await p.evaluate(()=>pageScrollY());
    console.log('scroll-restore', tag, y);
    await p.close();
  }
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
