const puppeteer=require('puppeteer-core');
const fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b64=f=>'data:image/jpeg;base64,'+fs.readFileSync(f).toString('base64');
const UA='Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36';
async function newPage(b,w){
  const ctx=await b.createBrowserContext();
  const p=await ctx.newPage();
  await p.setViewport({width:w,height:800,isMobile:w<600});
  await p.setUserAgent(UA);
  await p.goto('http://127.0.0.1:4110/',{waitUntil:'domcontentloaded'});
  await sleep(1600);
  return p;
}
async function setPhoto(p,file){
  await p.evaluate(()=>navGo('profile')); await sleep(500);
  await p.evaluate(()=>document.querySelector('#profEdit').click()); await sleep(400);
  let [c]=await Promise.all([p.waitForFileChooser({timeout:8000}), p.click('#pfAvatarUpload')]);
  await c.accept([file]); await sleep(1600);
  await p.evaluate(()=>document.querySelectorAll('.modal').forEach(m=>m.classList.remove('on'))); await sleep(300);
}
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const out={};
  for (const [w,tag] of [[360,'m360'],[1280,'d1280']]) {
    const A=await newPage(b,w);
    await setPhoto(A,'/tmp/av.jpg');
    await A.evaluate(async(img)=>{
      const up=await fetch('/api/upload',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token,dataUrl:img})}).then(r=>r.json());
      await fetch('/api/profile',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token,username:'عبده مهدي',bio:'صاحب غريب — بحب الكورة والتقنية.',avatar:''})});
      await fetch('/api/posts',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token,body:'منشور تجريبي للشكل الجديد — إحساس التطبيق.'})});
      await fetch('/api/posts',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token,body:'منشور بصورة عشان نجرب العارض.',image:up.id})});
    }, b64('/tmp/pimg.jpg'));
    const B=await newPage(b,w);
    await B.evaluate(async()=>{
      await fetch('/api/profile',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token,username:'سارة',bio:'بحب الرسم والسفر.'})});
      await fetch('/api/posts',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token,body:'أول منشور لسارة — تجربة ربط البروفايل.'})});
    });
    await A.evaluate(()=>navGo('posts')); await sleep(1500);
    const feedInfo=await A.evaluate(()=>({n:document.querySelectorAll('#feedList .post-card').length,names:[...document.querySelectorAll('#feedList .nm')].map(e=>e.textContent),links:document.querySelectorAll('#feedList .post-head.is-link').length,ovf:document.body.scrollWidth-innerWidth}));
    await A.screenshot({path:`/tmp/feed-${tag}.png`});
    const opened=await A.evaluate(async()=>{
      const cards=[...document.querySelectorAll('#feedList .post-card')];
      const sarah=cards.find(c=>c.querySelector('.nm').textContent==='سارة');
      if(!sarah) return {err:'no-sarah'};
      sarah.querySelector('.post-head').click();
      await new Promise(r=>setTimeout(r,1400));
      return {
        name:document.querySelector('#profName').textContent,
        user:document.querySelector('#profUser').textContent,
        bio:document.querySelector('#profBio').textContent,
        posts:document.querySelectorAll('#profTabBody .post-card').length,
        editHidden:(document.querySelector('#profEdit').style.display==='none'),
        title:document.querySelector('#screen-profile-page .chatbar .who span').textContent
      };
    });
    await A.screenshot({path:`/tmp/other-${tag}.png`});
    await A.evaluate(()=>navGo('profile')); await sleep(1400);
    await A.screenshot({path:`/tmp/prof-${tag}.png`});
    const own=await A.evaluate(()=>({name:document.querySelector('#profName').textContent,posts:document.querySelectorAll('#profTabBody .post-card').length,editShown:(document.querySelector('#profEdit').style.display!=='none')}));
    await A.evaluate(()=>navGo('home')); await sleep(1200);
    await A.screenshot({path:`/tmp/home-${tag}.png`});
    const side=await A.evaluate(()=>{
      const nav=document.querySelector('.side-nav');
      if(!nav) return {mobile:true};
      const rows=[...nav.querySelectorAll('.nav-item')];
      return {mobile:false, rows:rows.length, hrs:nav.querySelectorAll('hr').length,
        heights:[...new Set(rows.map(r=>Math.round(r.getBoundingClientRect().height)))],
        visible:getComputedStyle(nav).display};
    });
    out[tag]={feedInfo,opened,own,side};
    await A.close(); await B.close();
  }
  console.log(JSON.stringify(out,null,1));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
