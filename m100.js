const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const mk=async()=>{const ctx=await b.createBrowserContext();const p=await ctx.newPage();await p.setViewport({width:420,height:880});await p.setUserAgent(UA);await p.goto('http://127.0.0.1:'+(process.env.PORT||3000)+'/',{waitUntil:'domcontentloaded'});await sleep(1500);return p;};
  const A=await mk(), B=await mk();
  await A.evaluate(()=>{document.querySelector('[data-gender="m"]')?.click?.();});
  await A.evaluate(()=>{const b=document.querySelector('#btnStart'); if(b) b.click();}); await sleep(1200);
  await B.evaluate(()=>{document.querySelector('[data-gender="f"]')?.click?.();});
  await B.evaluate(()=>{const b=document.querySelector('#btnStart'); if(b) b.click();}); await sleep(3000);
  const info=await A.evaluate(()=>{
    const scr=document.querySelector('#screen-chat');
    const el=document.querySelector('#btnPin');
    if(!el) return {noBtn:true, active:(document.querySelector('.screen.active')||{}).id};
    const r=el.getBoundingClientRect();
    const cx=r.left+r.width/2, cy=r.top+r.height/2;
    const top=document.elementFromPoint(cx,cy);
    return {screen:(document.querySelector('.screen.active')||{}).id, rect:{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)},
      vis:getComputedStyle(el).visibility, disp:getComputedStyle(el).display, op:getComputedStyle(el).opacity,
      hit: top ? (top.tagName+'.'+(top.className||'')+'#'+(top.id||'')) : null,
      hitRect: top ? (r2=>({x:Math.round(r2.x),y:Math.round(r2.y),w:Math.round(r2.width),h:Math.round(r2.height)}))(top.getBoundingClientRect()) : null,
      chain: top ? (()=>{let out=[],n=top;for(let i=0;i<4&&n;i++){out.push(n.tagName+'.'+(n.className||'')+'#'+(n.id||''));n=n.parentElement;}return out;})() : null,
      hitSame: top===el || (top&&el.contains(top)),
      chatScroll: scr?scr.scrollTop:null, docH:document.body.scrollHeight};
  });
  const geo=await A.evaluate(()=>{
    const tb=document.querySelector('.topbar').getBoundingClientRect();
    const cr=document.querySelector('.credit').getBoundingClientRect();
    const rs=document.querySelector('#screen-chat').getBoundingClientRect();
    const cs=getComputedStyle(document.querySelector('.topbar'));
    return {topbar:{y:Math.round(tb.y),h:Math.round(tb.height)}, credit:{y:Math.round(cr.y),h:Math.round(cr.height)}, room:{y:Math.round(rs.y)},
      hdrVar:getComputedStyle(document.documentElement).getPropertyValue('--hdr'), tbOverflow:cs.overflow, tbWrap:cs.flexWrap, tbPos:cs.position, tbZ:cs.zIndex, roomZ:getComputedStyle(document.querySelector('#screen-chat')).zIndex};
  });
  console.log(JSON.stringify(geo));
  console.log(JSON.stringify(info));
  await A.screenshot({path:'/tmp/room-a.png'});
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
