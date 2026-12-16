const puppeteer=require('puppeteer-core');
const URL='https://ghareeb-chat.onrender.com/';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const H=async()=>{try{const r=await fetch(URL+'api/health');return await r.json();}catch(e){return {err:e.message}}};
const fmt=h=>`online=${h.online} queue=${h.queue} sessions=${h.sessions} rooms=${h.rooms}`;
(async()=>{
  console.log('H0 قبل أي حاجة:', fmt(await H()));
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio']});
  const mk=async(n)=>{const ctx=await b.createBrowserContext();const p=await ctx.newPage();
    p.setDefaultNavigationTimeout(90000); await p.setViewport({width:400,height:860,isMobile:true});
    p.on('pageerror',e=>console.log(n,'PAGEERROR',e.message));
    await p.goto(URL,{waitUntil:'domcontentloaded'}); await sleep(1500); return p;};
  const A=await mk('A');
  await sleep(1500); console.log('H1 تاب واحد مفتوح:', fmt(await H()));
  const B=await mk('B');
  await sleep(1500); console.log('H2 تابين مفتوحين:', fmt(await H()));
  console.log('tokens مختلفين؟', (await A.evaluate(()=>localStorage.getItem('rc_token'))) !== (await B.evaluate(()=>localStorage.getItem('rc_token'))));
  await A.click('#btnStart'); await sleep(700); await B.click('#btnStart');
  let matched=false;
  for(let i=0;i<25;i++){await sleep(500);
    const a=await A.evaluate(()=>document.querySelector('#screen-chat').classList.contains('active'));
    const c=await B.evaluate(()=>document.querySelector('#screen-chat').classList.contains('active'));
    if(a&&c){matched=true;break;}}
  console.log('MATCH?', matched, '|', fmt(await H()));
  if(matched){
    console.log('A partner:', await A.evaluate(()=>document.querySelector('#partnerName').innerText.replace(/\s+/g,' ').trim()));
    await A.click('#msgInput'); await A.type('#msgInput','تجربة من الجهاز الأول'); await A.keyboard.press('Enter'); await sleep(1200);
    await B.click('#msgInput'); await B.type('#msgInput','ووصلت، أنا الجهاز التاني'); await B.keyboard.press('Enter'); await sleep(1200);
    console.log('B استلم:', JSON.stringify(await B.evaluate(()=>[...document.querySelectorAll('#messages .msg.them')].map(e=>e.innerText))));
    console.log('A استلم:', JSON.stringify(await A.evaluate(()=>[...document.querySelectorAll('#messages .msg.them')].map(e=>e.innerText))));
    await A.screenshot({path:'/downloads/live2-A.png'}); await B.screenshot({path:'/downloads/live2-B.png'});
  } else {
    console.log('A screen:', await A.evaluate(()=>document.querySelector('.screen.active')?.id), 'B screen:', await B.evaluate(()=>document.querySelector('.screen.active')?.id));
  }
  await b.close();
  await sleep(2000); console.log('H3 بعد قفل التابات +2s:', fmt(await H()));
  await sleep(3000); console.log('H4 +5s:', fmt(await H()));
  await sleep(5000); console.log('H5 +10s:', fmt(await H()));
  process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
