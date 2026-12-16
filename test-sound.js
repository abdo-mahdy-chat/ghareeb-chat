const puppeteer = require('puppeteer-core');
const { spawn } = require('child_process');
const PORT = 3999, BASE = `http://127.0.0.1:${PORT}/`;
const log = (...a) => console.log(new Date().toISOString().slice(11,19), ...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT }, stdio: ['ignore','pipe','pipe'] });
  srv.stdout.on('data', d => log('SRV', d.toString().trim()));
  srv.stderr.on('data', d => log('SRVERR', d.toString().trim()));
  await sleep(1500);
  log('server up?');

  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--mute-audio']
  });
  log('browser launched');

  const instrument = () => {
    window.__osc = 0; window.__ctxState = 'none';
    const AC = window.AudioContext || window.webkitAudioContext;
    const orig = AC.prototype.createOscillator;
    AC.prototype.createOscillator = function (...a) { window.__osc++; window.__ctxState = this.state; return orig.apply(this, a); };
  };

  async function openPage(label) {
    const p = await browser.newPage();
    p.setDefaultNavigationTimeout(15000);
    await p.setViewport({ width: 400, height: 860, isMobile: true });
    await p.evaluateOnNewDocument(instrument);
    p.on('pageerror', e => log(label, 'PAGEERROR', e.message));
    await p.goto(BASE, { waitUntil: 'domcontentloaded' });
    await p.evaluate(() => localStorage.clear());
    await p.goto(BASE, { waitUntil: 'domcontentloaded' });
    await sleep(800);
    log(label, 'ready');
    return p;
  }

  const A = await openPage('A');
  const B = await openPage('B');
  const st = p => p.evaluate(() => ({ osc: window.__osc, ctx: window.__ctxState }));
  log('before gesture A', JSON.stringify(await st(A)));

  await A.evaluate(() => document.querySelector('#btnStart').click());
  await B.evaluate(() => document.querySelector('#btnStart').click());
  await sleep(1800);
  const inChat = await A.evaluate(() => document.querySelector('#screen-chat').classList.contains('active'));
  log('matched?', inChat);

  await A.mouse.click(200, 700);
  await B.mouse.click(200, 700);
  await sleep(400);
  log('after real clicks A', JSON.stringify(await st(A)), 'B', JSON.stringify(await st(B)));

  async function send(p, text) {
    await p.click('#msgInput'); await p.type('#msgInput', text); await p.keyboard.press('Enter'); await sleep(1200);
  }

  let a0 = (await st(A)).osc, b0 = (await st(B)).osc;
  await send(A, 'أهلاً');
  log(`SEND: A +${(await st(A)).osc - a0} (expect 1)  B +${(await st(B)).osc - b0} (expect 2)`);

  await B.evaluate(() => document.querySelector('#btnMute').click()); await sleep(300);
  b0 = (await st(B)).osc;
  await send(A, 'تاني');
  log(`MUTED B: +${(await st(B)).osc - b0} (expect 0)`);

  await B.evaluate(() => document.querySelector('#btnMute').click()); await sleep(300);
  b0 = (await st(B)).osc;
  await send(A, 'تالت');
  log(`UNMUTED B: +${(await st(B)).osc - b0} (expect 2)`);

  await browser.close(); srv.kill(); log('DONE');
  process.exit(0);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
