const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  for (const [w,h,tag] of [[360,800,'m360'],[1280,900,'d1280']]) {
    const p=await b.newPage(); await p.setViewport({width:w,height:h,isMobile:w<600});
    await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
    p.on('pageerror',e=>console.log('[err]',e.message.slice(0,120)));
    await p.goto('http://127.0.0.1:4074/',{waitUntil:'domcontentloaded'}); await sleep(1600);
    // إنشاء منشور
    await p.evaluate(()=>{const nav=[...document.querySelectorAll('[data-nav="posts"]')][0];nav.click();}); await sleep(900);
    console.log(tag,'screen:',await p.evaluate(()=>document.querySelector('.screen.active').id));
    await p.click('#postBody'); await p.type('#postBody','أول منشور على غريب — تجربة الفيد الجديد');
    await p.click('#postSend'); await sleep(1500);
    const st = await p.evaluate(()=>({posts:document.querySelectorAll('.post-card').length, body:(document.querySelector('.post-body')||{}).textContent}));
    // إعجاب + تعليق
    await p.evaluate(()=>{const b=document.querySelector('[data-act="like"]');if(b)b.click();}); await sleep(800);
    await p.evaluate(()=>{const b=document.querySelector('[data-act="comment"]');if(b)b.click();}); await sleep(900);
    await p.evaluate(()=>{const i=document.querySelector('.comment-box input');if(i){i.value='تعليق تجربة';i.dispatchEvent(new Event('input',{bubbles:true}));}});
    await p.evaluate(()=>{const b=document.querySelector('[data-act="send"]');if(b)b.click();}); await sleep(1200);
    const st2 = await p.evaluate(()=>({likes:(document.querySelector('.st-like')||{}).textContent, comments:document.querySelectorAll('.comment-item').length, overflow:document.body.scrollWidth-innerWidth}));
    console.log(tag,'feed:',JSON.stringify(st),'| after:',JSON.stringify(st2));
    await p.screenshot({path:`/tmp/feed-${tag}.png`});
    await p.close();
  }
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
