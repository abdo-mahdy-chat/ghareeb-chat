const puppeteer=require('puppeteer-core');
const {spawn}=require('child_process');
const PORT=3988, BASE=`http://127.0.0.1:${PORT}/`;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const health=async()=>await (await fetch(BASE+'api/health')).json();
(async()=>{
  const srv=spawn('node',['server.js'],{env:{...process.env,PORT,ADMIN_PASSWORD:'t'},stdio:'ignore'}); await sleep(1300);
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio']});
  const mk=async(n)=>{const c=await b.createBrowserContext();const p=await c.newPage();
    await p.setViewport({width:400,height:860,isMobile:true});
    p.on('pageerror',e=>console.log(n,'PAGEERROR',e.message));
    await p.goto(BASE,{waitUntil:'domcontentloaded'}); await sleep(1200); return p;};
  const scr=p=>p.evaluate(()=>document.querySelector('.screen.active')?.id);
  const A=await mk('A'); await sleep(800);
  console.log('1) بعد فتح الموقع من غير أي ضغطة: screen =', await scr(A), '| server:', JSON.stringify(await health()));
  console.log('   العدادات:', await A.evaluate(()=>({online:document.querySelector('#queueOnline')?.innerText, waiting:document.querySelector('#queueWaiting')?.innerText})));
  await A.screenshot({path:'/downloads/auto-queue.png'});
  const t0=Date.now();
  const B=await mk('B');
  let matched=false;
  for(let i=0;i<16;i++){await sleep(300);
    if(await scr(A)==='screen-chat' && await scr(B)==='screen-chat'){matched=true;break;}}
  console.log('2) مطابقة تلقائية؟', matched, '| في', Date.now()-t0, 'ms من فتح التاني');
  if(matched){
    const name=await A.evaluate(()=>document.querySelector('#partnerName').innerText.replace(/\s+/g,' ').trim());
    console.log('   اسم الطرف:', JSON.stringify(name), '| إيموجي علم؟', /[\u{1F1E6}-\u{1F1FF}]/u.test(name));
    await A.click('#msgInput'); await A.type('#msgInput','رسالة تلقائية'); await A.keyboard.press('Enter'); await sleep(900);
    console.log('   B استلم:', JSON.stringify(await B.evaluate(()=>[...document.querySelectorAll('#messages .msg.them')].map(e=>e.innerText))));
    await A.screenshot({path:'/downloads/auto-chat.png'});
  }
  await A.click('#btnSkip'); await sleep(5200);
  console.log('3) بعد التخطي 5.2 ثانية: screen =', await scr(A), '| server:', JSON.stringify(await health()));
  await b.close(); srv.kill(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
