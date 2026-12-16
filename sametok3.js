const puppeteer=require('puppeteer-core');
const {spawn}=require('child_process');
const PORT=3992, BASE=`http://127.0.0.1:${PORT}/`;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const srv=spawn('node',['server.js'],{env:{...process.env,PORT},stdio:'ignore'}); await sleep(1200);
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio']});
  const mk=async(ctx)=>{ const p=await (ctx||b).newPage(); await p.setViewport({width:400,height:860,isMobile:true});
    p.setDefaultNavigationTimeout(20000); await p.goto(BASE,{waitUntil:'domcontentloaded'}); await sleep(600); return p; };
  const ctxSame=await b.createBrowserContext();
  const p1=await mk(ctxSame), p2=await mk(ctxSame);
  console.log('same token?', (await p1.evaluate(()=>localStorage.getItem('rc_token'))) === (await p2.evaluate(()=>localStorage.getItem('rc_token'))));
  await p1.evaluate(()=>document.querySelector('#btnStart').click());
  await sleep(600);
  await p2.evaluate(()=>document.querySelector('#btnStart').click());
  await sleep(2500);
  const info=async p=>p.evaluate(()=>({
    modal: document.querySelector('#modal-info').classList.contains('on'),
    modalTitle: document.querySelector('#infoTitle').textContent,
    screen: document.querySelector('.screen.active')?.id
  }));
  console.log('p1:', JSON.stringify(await info(p1)));
  console.log('p2:', JSON.stringify(await info(p2)));
  console.log('health:', JSON.stringify(await (await fetch(BASE+'api/health')).json()));
  await p1.screenshot({path:'/downloads/same-tab-notice.png'});
  // زائر مستقل تمامًا (سياق تاني = توكن تاني)
  const ctxOther=await b.createBrowserContext();
  const p3=await mk(ctxOther);
  await p3.evaluate(()=>document.querySelector('#btnStart').click());
  let matched=false;
  for(let i=0;i<15;i++){ await sleep(500); if(await p2.evaluate(()=>document.querySelector('#screen-chat').classList.contains('active')) && await p3.evaluate(()=>document.querySelector('#screen-chat').classList.contains('active'))){matched=true;break;} }
  console.log('p2+p3 matched?', matched, '| health:', JSON.stringify(await (await fetch(BASE+'api/health')).json()));
  await p3.evaluate(()=>{ const i=document.querySelector('#msgInput'); i.value='تجربة محلية'; document.querySelector('#msgForm').dispatchEvent(new Event('submit',{cancelable:true})); });
  await sleep(900);
  console.log('p2 received:', JSON.stringify(await p2.evaluate(()=>[...document.querySelectorAll('#messages .msg.them')].map(e=>e.innerText))));
  await p2.screenshot({path:'/downloads/same-tab-after-match.png'});
  await b.close(); srv.kill(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
