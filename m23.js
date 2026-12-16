const puppeteer=require('puppeteer-core');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const p=await b.newPage(); await p.goto('http://127.0.0.1:4012/',{waitUntil:'domcontentloaded'}); await sleep(800);
  const res = await p.evaluate(async () => {
    const servers = [
      { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
      { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' },
      { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' },
      { urls: 'turn:relay1.expressturn.com:3478', username: 'ef0KKXQDXQDXQDXQDX', credential: 'x' }
    ];
    const out = [];
    for (const s of servers) {
      const pc = new RTCPeerConnection({ iceServers: [s], iceTransportPolicy: 'relay' });
      pc.createDataChannel('t');
      const cands = [];
      pc.onicecandidate = e => { if (e.candidate) cands.push(e.candidate.candidate); };
      await pc.setLocalDescription(await pc.createOffer());
      await new Promise(r => setTimeout(r, 6000));
      const relay = cands.filter(c => c.includes('typ relay'));
      out.push({ url: s.urls, total: cands.length, relay: relay.length, sample: relay[0] || cands[0] || null });
      pc.close();
    }
    return out;
  });
  console.log(JSON.stringify(res, null, 1));
  await b.close(); process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
