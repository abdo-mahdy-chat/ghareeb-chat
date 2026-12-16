const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const BASE='http://127.0.0.1:'+(process.env.PORT||3000)+'/';
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const out={};
  for (const w of [360,390,430]) {
    const ctx=await b.createBrowserContext(); const p=await ctx.newPage();
    await p.setViewport({width:w,height:880,isMobile:true}); await p.setUserAgent(UA);
    await p.goto(BASE,{waitUntil:'domcontentloaded'}); await sleep(1600);
    const closed=await p.evaluate(()=>({topbarH:Math.round(document.querySelector('.topbar').getBoundingClientRect().height),
      menuVisible:document.querySelector('#btnMenu').offsetParent!==null,
      drawerOn:document.querySelector('#drawer-menu').classList.contains('on'),
      ovf:document.body.scrollWidth-innerWidth}));
    await p.screenshot({path:`/tmp/drawer-closed-${w}.png`});
    // افتح
    await p.evaluate(()=>document.querySelector('#btnMenu').click()); await sleep(600);
    const open=await p.evaluate(()=>{
      const d=document.querySelector('#drawer-menu'); const nav=document.querySelector('#drawerNav');
      const items=[...nav.querySelectorAll('.nav-item')];
      const dRect=document.querySelector('#drawer-menu .drawer').getBoundingClientRect();
      const bottomNav=document.querySelector('.bottom-nav');
      const bnTop=bottomNav?bottomNav.getBoundingClientRect().top:0;
      const last=items[items.length-1].getBoundingClientRect();
      return {on:d.classList.contains('on'), items:items.length,
        labels:items.map(i=>i.textContent.trim()),
        drawerRight:Math.round(dRect.right), vw:innerWidth, drawerTop:Math.round(dRect.top),
        hScroll:nav.scrollWidth-nav.clientWidth,
        lastItemBottom:Math.round(last.bottom), bottomNavTop:Math.round(bnTop),
        lastItemClickable:last.bottom<=innerHeight,
        ovf:document.body.scrollWidth-innerWidth};
    });
    await p.screenshot({path:`/tmp/drawer-open-${w}.png`});
    // اقفل بالسكريم
    await p.evaluate(()=>{const s=document.querySelector('#drawer-menu .drawer-scrim'); s.click();}); await sleep(500);
    const afterScrim=await p.evaluate(()=>document.querySelector('#drawer-menu').classList.contains('on'));
    // افتح واقفل بزرار ✕
    await p.evaluate(()=>document.querySelector('#btnMenu').click()); await sleep(500);
    await p.evaluate(()=>{const x=[...document.querySelectorAll('#drawer-menu [data-close]')].find(e=>e.textContent.trim()==='✕'); x.click();}); await sleep(400);
    const afterX=await p.evaluate(()=>document.querySelector('#drawer-menu').classList.contains('on'));
    // افتح واضغط عنصر (المساعدة)
    await p.evaluate(()=>document.querySelector('#btnMenu').click()); await sleep(500);
    await p.evaluate(()=>{const it=[...document.querySelectorAll('#drawerNav .nav-item')].find(x=>x.dataset.nav==='help'); it.click();}); await sleep(1800);
    const helpFromDrawer=await p.evaluate(()=>({drawerOn:document.querySelector('#drawer-menu').classList.contains('on'),
      screen:(document.querySelector('.screen.active')||{}).id,
      heading:(document.querySelector('#screen-help .chatbar .who span')||{}).textContent,
      hasForm:!!document.querySelector('#screen-help textarea')}));
    await p.screenshot({path:`/tmp/drawer-help-${w}.png`});
    // زر الرجوع يقفل الدرج
    await p.evaluate(()=>document.querySelector('#btnMenu').click()); await sleep(500);
    const openedAgain=await p.evaluate(()=>document.querySelector('#drawer-menu').classList.contains('on'));
    await p.goBack(); await sleep(900);
    const afterBack=await p.evaluate(()=>document.querySelector('#drawer-menu').classList.contains('on'));
    out[w]={closed,open:{...open,labels:undefined},afterScrim,afterX,helpFromDrawer,openedAgain,afterBack};
    await ctx.close();
  }
  console.log(JSON.stringify(out,null,1));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
