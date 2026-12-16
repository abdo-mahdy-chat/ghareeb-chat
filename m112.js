const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const ctx=await b.createBrowserContext(); const p=await ctx.newPage();
  await p.evaluateOnNewDocument(()=>{
    try{
      const push=(window.__L=window.__L||[]);
      const o=history.pushState.bind(history);
      history.pushState=(...a)=>{push.push('pushState:'+a[2]);sessionStorage.setItem('__log',JSON.stringify(push));return o(...a);};
      window.addEventListener('beforeunload',()=>{push.push('beforeunload');sessionStorage.setItem('__log',JSON.stringify(push));});
      document.addEventListener('click',e=>{push.push('click:'+(e.target.id||e.target.className||e.target.tagName));sessionStorage.setItem('__log',JSON.stringify(push));},true);
    }catch(_){}
  });
  await p.setViewport({width:390,height:880,isMobile:true}); await p.setUserAgent(UA);
  await p.goto('http://127.0.0.1:'+(process.env.PORT||3000)+'/',{waitUntil:'domcontentloaded'});
  await sleep(4000);
  await p.evaluate(()=>{sessionStorage.setItem('__log','[]');window.__L=[];});
  await p.evaluate(()=>document.querySelector('#btnMenu').click());
  await sleep(2500);
  console.log('log:', await p.evaluate(()=>sessionStorage.getItem('__log')));
  console.log('drawerOn:', await p.evaluate(()=>document.querySelector('#drawer-menu').classList.contains('on')));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
