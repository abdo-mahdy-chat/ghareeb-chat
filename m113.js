const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const BASE='http://127.0.0.1:'+(process.env.PORT||3000)+'/';
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const res={};
  for (const w of [360,390,430]) {
    const ctx=await b.createBrowserContext();
    const p=await ctx.newPage();
    await p.setViewport({width:w,height:880,isMobile:true});
    await p.setUserAgent(UA);
    await p.goto(BASE,{waitUntil:'domcontentloaded'});
    await sleep(4200);
    const r={};
    r.closed=await p.evaluate(()=>({topbarH:Math.round(document.querySelector('.topbar').getBoundingClientRect().height),
      menuVisible:document.querySelector('#btnMenu').offsetParent!==null,
      drawerOn:document.querySelector('#drawer-menu').classList.contains('on'),
      ovf:document.body.scrollWidth-innerWidth}));
    await p.screenshot({path:`/tmp/drawer-closed-${w}.png`});
    console.log('step',0,w);
    await p.evaluate(()=>document.querySelector('#btnMenu').click());
    console.log('step',1,w);
    await sleep(700);
    r.open=await p.evaluate(()=>{
      const nav=document.querySelector('#drawerNav');
      const items=[...nav.querySelectorAll('.nav-item')];
      const dr=document.querySelector('#drawer-menu .drawer').getBoundingClientRect();
      const bn=document.querySelector('.bottom-nav');
      return {on:document.querySelector('#drawer-menu').classList.contains('on'),
        items:items.length,
        labels:items.map(i=>i.textContent.trim()).join('|'),
        drawerRight:Math.round(dr.right),vw:innerWidth,
        hScroll:nav.scrollWidth-nav.clientWidth,
        lastBottom:Math.round(items[items.length-1].getBoundingClientRect().bottom),
        bottomNavTop:bn?Math.round(bn.getBoundingClientRect().top):null,
        innerH:innerHeight, ovf:document.body.scrollWidth-innerWidth};
    });
    await p.screenshot({path:`/tmp/drawer-open-${w}.png`});
    console.log('step',2,w);
    await p.evaluate(()=>document.querySelector('#drawer-menu .drawer-scrim').click());
    console.log('step',3,w);
    await sleep(500);
    r.afterScrim=await p.evaluate(()=>document.querySelector('#drawer-menu').classList.contains('on'));
    await p.evaluate(()=>document.querySelector('#btnMenu').click());
    await sleep(500);
    await p.evaluate(()=>{const x=[...document.querySelectorAll('#drawer-menu [data-close]')].pop(); x.click();});
    console.log('step',4,w);
    await sleep(400);
    r.afterX=await p.evaluate(()=>document.querySelector('#drawer-menu').classList.contains('on'));
    await p.evaluate(()=>document.querySelector('#btnMenu').click());
    await sleep(500);
    await p.evaluate(()=>{const it=[...document.querySelectorAll('#drawerNav .nav-item')].find(x=>x.dataset.nav==='help'); it.click();});
    console.log('step',5,w);
    await sleep(1800);
    r.help=await p.evaluate(()=>({drawerOn:document.querySelector('#drawer-menu').classList.contains('on'),
      screen:(document.querySelector('.screen.active')||{}).id,
      heading:(document.querySelector('#screen-help .chatbar .who span')||{}).textContent,
      hasForm:!!document.querySelector('#screen-help textarea')}));
    await p.screenshot({path:`/tmp/drawer-help-${w}.png`});
    console.log('step',6,w);
    // نضيف خطوة تنقّل جوه الصفحة عشان زر الرجوع يفضل جوه الموقع
    await p.evaluate(()=>navGo('posts'));
    console.log('step',7,w);
    await sleep(900);
    await p.evaluate(()=>document.querySelector('#btnMenu').click());
    await sleep(500);
    r.reopened=await p.evaluate(()=>document.querySelector('#drawer-menu').classList.contains('on'));
    await p.evaluate(()=>history.back());
    await sleep(1200);
    r.afterBack=await p.evaluate(()=>({drawerOn:document.querySelector('#drawer-menu').classList.contains('on'),
      screen:(document.querySelector('.screen.active')||{}).id, url:location.pathname}));
    res[w]=r;
    await ctx.close();
  }
  console.log(JSON.stringify(res,null,1));
  await b.close();
  process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
