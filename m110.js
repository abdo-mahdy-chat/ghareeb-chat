const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const BASE='http://127.0.0.1:'+(process.env.PORT||3000)+'/';
const log=(...a)=>console.log(...a);
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const WIDTHS=[360,390,430];
  const ctx=await b.createBrowserContext(); const p=await ctx.newPage();
  p.on('framenavigated', f=>{ if(f===p.mainFrame()) log('[nav]', f.url()); });
  await p.setViewport({width:w,height:880,isMobile:true}); await p.setUserAgent(UA);
  await p.goto(BASE,{waitUntil:'domcontentloaded'}); await sleep(4200);
  log(w,'1 loaded');
  log(w,'closed:', JSON.stringify(await p.evaluate(()=>({h:Math.round(document.querySelector('.topbar').getBoundingClientRect().height),menu:document.querySelector('#btnMenu').offsetParent!==null,ovf:document.body.scrollWidth-innerWidth}))));
  await p.screenshot({path:'`/tmp/drawer-closed-${w}.png`'});
  log(w,'2 shot closed');
  await p.evaluate(()=>document.querySelector('#btnMenu').click()); await sleep(700);
  log(w,'3 open:', JSON.stringify(await p.evaluate(()=>{
    const nav=document.querySelector('#drawerNav'); const items=[...nav.querySelectorAll('.nav-item')];
    const dr=document.querySelector('#drawer-menu .drawer').getBoundingClientRect();
    const bn=document.querySelector('.bottom-nav'); const bnTop=bn?Math.round(bn.getBoundingClientRect().top):null;
    return {on:document.querySelector('#drawer-menu').classList.contains('on'),items:items.length,
      labels:items.map(i=>i.textContent.trim()).join('|'),
      drawerRight:Math.round(dr.right),vw:innerWidth,hScroll:nav.scrollWidth-nav.clientWidth,
      lastBottom:Math.round(items[items.length-1].getBoundingClientRect().bottom),bnTop,innerH:innerHeight,
      ovf:document.body.scrollWidth-innerWidth};
  })));
  await p.screenshot({path:'`/tmp/drawer-open-${w}.png`'});
  log(w,'4 shot open');
  await p.evaluate(()=>document.querySelector('#drawer-menu .drawer-scrim').click()); await sleep(500);
  log(w,'5 scrim closed ->', await p.evaluate(()=>document.querySelector('#drawer-menu').classList.contains('on')));
  await p.evaluate(()=>document.querySelector('#btnMenu').click()); await sleep(500);
  await p.evaluate(()=>{const x=[...document.querySelectorAll('#drawer-menu [data-close]')].pop(); x.click();}); await sleep(400);
  log(w,'6 x closed ->', await p.evaluate(()=>document.querySelector('#drawer-menu').classList.contains('on')));
  await p.evaluate(()=>document.querySelector('#btnMenu').click()); await sleep(500);
  await p.evaluate(()=>{const it=[...document.querySelectorAll('#drawerNav .nav-item')].find(x=>x.dataset.nav==='help'); it.click();});
  await sleep(1800);
  log(w,'7 help:', JSON.stringify(await p.evaluate(()=>({drawerOn:document.querySelector('#drawer-menu').classList.contains('on'),
    screen:(document.querySelector('.screen.active')||{}).id,
    heading:(document.querySelector('#screen-help .chatbar .who span')||{}).textContent,
    hasForm:!!document.querySelector('#screen-help textarea')}))));
  await p.screenshot({path:'`/tmp/drawer-help-${w}.png`'});
  log(w,'8 shot help');
  await p.evaluate(()=>document.querySelector('#btnMenu').click()); await sleep(500);
  log(w,'9 reopened ->', await p.evaluate(()=>document.querySelector('#drawer-menu').classList.contains('on')));
  await p.evaluate(()=>history.back()); await sleep(1000);
  log(w,'10 after back ->', await p.evaluate(()=>document.querySelector('#drawer-menu').classList.contains('on')));
  await ctx.close();
  }
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
