const puppeteer=require('puppeteer-core');
const {spawn}=require('child_process');
const PORT=3989, BASE=`http://127.0.0.1:${PORT}/`;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const srv=spawn('node',['server.js'],{env:{...process.env,PORT,ADMIN_PASSWORD:'t'},stdio:'ignore'}); await sleep(2500);
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio']});
  const mk=async()=>{const c=await b.createBrowserContext();const p=await c.newPage();await p.setViewport({width:400,height:860,isMobile:true});await p.goto(BASE,{waitUntil:'domcontentloaded'});await sleep(800);return p;};
  const A=await mk(); await A.screenshot({path:'/downloads/redesign-home.png'});
  const B=await mk();
  await A.evaluate(()=>document.querySelector('#btnStart').click()); await sleep(400);
  await B.evaluate(()=>document.querySelector('#btnStart').click()); await sleep(1200);
  await A.evaluate(()=>{const i=document.querySelector('#msgInput');i.value='أهلاً، تجربة التصميم الجديد';document.querySelector('#msgForm').dispatchEvent(new Event('submit',{cancelable:true}));});
  await sleep(600);
  await A.screenshot({path:'/downloads/redesign-chat.png'});
  const C=await mk(); await C.goto(BASE+'admin',{waitUntil:'domcontentloaded'}); await sleep(700);
  await C.screenshot({path:'/downloads/redesign-admin.png'});
  await b.close(); srv.kill(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
