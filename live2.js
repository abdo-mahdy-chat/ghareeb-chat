const puppeteer=require('puppeteer-core');
const URL='https://ghareeb-chat.onrender.com/';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio']});
  const mk=async(name)=>{
    const ctx=await b.createBrowserContext();           // سياق مستقل = زائر مختلف (توكن مختلف)
    const p=await ctx.newPage();
    p.setDefaultNavigationTimeout(90000);
    await p.setViewport({width:400,height:860,isMobile:true});
    p.on('pageerror',e=>console.log(name,'PAGEERROR',e.message));
    await p.goto(URL,{waitUntil:'domcontentloaded'});
    await sleep(1200);
    return {p,ctx,name};
  };
  const A=await mk('A'), B=await mk('B');
  const tokA=await A.p.evaluate(()=>localStorage.getItem('rc_token'));
  const tokB=await B.p.evaluate(()=>localStorage.getItem('rc_token'));
  console.log('different tokens?', tokA!==tokB, tokA.slice(0,6), tokB.slice(0,6));
  await A.p.click('#btnStart'); await sleep(600);
  await B.p.click('#btnStart');
  const inChat=async(P)=>{try{return await P.evaluate(()=>document.querySelector('#screen-chat').classList.contains('active'))}catch(_){return false}};
  let ok=false;
  for(let i=0;i<25;i++){ await sleep(600); if(await inChat(A.p) && await inChat(B.p)){ok=true;break;} }
  console.log('MATCHED both?', ok);
  if(ok){
    console.log('A partner:', await A.p.evaluate(()=>document.querySelector('#partnerName').innerText.replace(/\s+/g,' ').trim()));
    console.log('B partner:', await B.p.evaluate(()=>document.querySelector('#partnerName').innerText.replace(/\s+/g,' ').trim()));
    const sysA=await A.p.evaluate(()=>[...document.querySelectorAll('#messages .msg.sys')].map(e=>e.innerText));
    console.log('A system lines:', JSON.stringify(sysA));
    await A.p.click('#msgInput'); await A.p.type('#msgInput','أهلاً من الزائر الأول'); await A.p.keyboard.press('Enter');
    await sleep(1200);
    const bGot=await B.p.evaluate(()=>[...document.querySelectorAll('#messages .msg.them')].map(e=>e.innerText));
    console.log('B received:', JSON.stringify(bGot));
    await B.p.click('#msgInput'); await B.p.type('#msgInput','وصلت، أنا الزائر التاني'); await B.p.keyboard.press('Enter');
    await sleep(1200);
    const aGot=await A.p.evaluate(()=>[...document.querySelectorAll('#messages .msg.them')].map(e=>e.innerText));
    console.log('A received:', JSON.stringify(aGot));
    await A.p.screenshot({path:'/downloads/live-visitor-A.png'});
    await B.p.screenshot({path:'/downloads/live-visitor-B.png'});
  } else {
    console.log('A screen:', await A.p.evaluate(()=>[...document.querySelectorAll('.screen.active')].map(e=>e.id)));
    console.log('B screen:', await B.p.evaluate(()=>[...document.querySelectorAll('.screen.active')].map(e=>e.id)));
    console.log('A queue count:', await A.p.evaluate(()=>document.querySelector('#queueCount')?.innerText));
    console.log('B queue count:', await B.p.evaluate(()=>document.querySelector('#queueCount')?.innerText));
  }
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
