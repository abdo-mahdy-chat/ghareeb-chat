const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.setViewport({width:360,height:800,isMobile:true});
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36');
  p.on('pageerror',e=>console.log('[pageerror]',e.message.slice(0,140)));
  await p.goto('http://127.0.0.1:4078/',{waitUntil:'domcontentloaded'}); await sleep(1700);
  // منشور أول عشان البروفايل فيه بيانات
  await p.evaluate(()=>navGo('posts')); await sleep(600);
  await p.click('#postBody'); await p.type('#postBody','منشور تجربة للبروفايل'); await p.click('#postSend'); await sleep(1200);
  const shots={};
  for (const [nav,file] of [['profile','prof'],['notifications','notif'],['leaders','leaders'],['events','events'],['search','search']]) {
    await p.evaluate(n=>navGo(n), nav); await sleep(1200);
    const info = await p.evaluate(()=>({screen:document.querySelector('.screen.active').id, overflow:document.body.scrollWidth-innerWidth, h:document.querySelector('.screen.active').scrollHeight}));
    console.log(nav, JSON.stringify(info));
    await p.screenshot({path:`/tmp/sc-${file}.png`});
  }
  // بحث
  await p.evaluate(()=>navGo('search')); await sleep(400);
  await p.type('#searchInput','تجربة'); await sleep(900);
  console.log('search hits:', await p.evaluate(()=>document.querySelectorAll('.search-hit').length));
  await p.screenshot({path:'/tmp/sc-search.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
