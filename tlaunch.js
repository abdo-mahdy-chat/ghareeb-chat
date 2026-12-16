const puppeteer=require('puppeteer-core');
(async()=>{
 console.log('launching');
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio']});
 console.log('launched');
 const p=await b.newPage();
 await p.goto('data:text/html,<h1>hi</h1>');
 console.log('title', await p.evaluate(()=>document.body.innerText));
 await b.close(); console.log('done');
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
