const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const BASE='http://127.0.0.1:'+(process.env.PORT||3000)+'/';
async function dev(b){
  const ctx=await b.createBrowserContext(); const p=await ctx.newPage();
  await p.setViewport({width:390,height:880}); await p.setUserAgent(UA);
  await p.goto(BASE,{waitUntil:'domcontentloaded'}); await sleep(2200);
  const d=await p.evaluate(()=>localStorage.getItem('rc_device'));
  return {p,d};
}
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const A=await dev(b), B=await dev(b);
  await A.p.evaluate(async()=>{await fetch('/api/profile',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token:localStorage.getItem('rc_token'),username:'صاحب أ',bio:'بروفايل أ'})});});
  await sleep(800);
  await A.p.reload({waitUntil:'domcontentloaded'}); await sleep(2200);
  await B.p.reload({waitUntil:'domcontentloaded'}); await sleep(2200);
  const a=await A.p.evaluate(async()=>{const d=await fetch('/api/profile?token='+localStorage.getItem('rc_token')).then(r=>r.json());return d.profile&&d.profile.username;});
  const bb=await B.p.evaluate(async()=>{const d=await fetch('/api/profile?token='+localStorage.getItem('rc_token')).then(r=>r.json());return d.profile&&d.profile.username;});
  console.log(JSON.stringify({devA:A.d.slice(0,8),devB:B.d.slice(0,8),differentDevice:A.d!==B.d,profileA:a,profileB:bb}));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
