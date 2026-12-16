const puppeteer=require('puppeteer-core');
const {spawn}=require('child_process');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const srv=spawn('node',['server.js'],{env:{...process.env,PORT:3998},stdio:'ignore'});
  await sleep(1500);
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio']});
  const p=await b.newPage();
  await p.setViewport({width:400,height:860,isMobile:true});
  p.on('pageerror',e=>console.log('PAGEERROR',e.message));
  await p.evaluateOnNewDocument(()=>{
    window.__osc=0;
    const AC=window.AudioContext||window.webkitAudioContext;
    const orig=AC.prototype.createOscillator;
    AC.prototype.createOscillator=function(...a){window.__osc++;return orig.apply(this,a);};
  });
  await p.goto('http://127.0.0.1:3998/',{waitUntil:'domcontentloaded'});
  await sleep(700);
  console.log('ctx before gesture:', await p.evaluate(()=>window.__sfx.ctx ? window.__sfx.ctx.state : 'null'));
  // أول تفاعل حقيقي من المستخدم
  await p.mouse.click(200,300);
  await sleep(400);
  console.log('ctx after first real click:', await p.evaluate(()=>window.__sfx.ctx ? window.__sfx.ctx.state : 'null'));
  let o0=await p.evaluate(()=>window.__osc);
  await p.evaluate(()=>window.__sfx.play('recv'));
  await sleep(300);
  console.log('recv oscillators:', (await p.evaluate(()=>window.__osc))-o0, '(expect 2)');
  o0=await p.evaluate(()=>window.__osc);
  await p.evaluate(()=>window.__sfx.play('sent'));
  await sleep(300);
  console.log('sent oscillators:', (await p.evaluate(()=>window.__osc))-o0, '(expect 1)');
  // كتم
  await p.evaluate(()=>document.querySelector('#btnMute').click());
  await sleep(200);
  o0=await p.evaluate(()=>window.__osc);
  await p.evaluate(()=>window.__sfx.play('recv'));
  await sleep(300);
  console.log('recv while muted:', (await p.evaluate(()=>window.__osc))-o0, '(expect 0)');
  // رجوع الصوت
  await p.evaluate(()=>document.querySelector('#btnMute').click());
  await sleep(200);
  o0=await p.evaluate(()=>window.__osc);
  await p.evaluate(()=>window.__sfx.play('recv'));
  await sleep(300);
  console.log('recv after unmute:', (await p.evaluate(()=>window.__osc))-o0, '(expect 2)');
  // إرسال فعلي من الواجهة (submit) بينما الصوت مفتوح
  await p.evaluate(()=>document.querySelector('#btnStart').click());
  await sleep(1200);
  await b.close(); srv.kill(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1);});
