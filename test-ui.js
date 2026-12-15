const puppeteer = require('puppeteer-core');
const fs = require('fs');

const BASE = 'http://localhost:3000';
const OUT = '/downloads';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = [];
let phase = 'launch';
const mark = n => { phase = n; console.error('[step] ' + n); };

async function main() {
  mark('connect');
  const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222' });
  const W = ms => new Promise((_, rej) => setTimeout(() => rej(new Error('op timeout after ' + ms + 'ms')), ms));
  const op = (label, pr, ms = 10000) => Promise.race([pr, W(ms)]).catch(e => { throw new Error(label + ': ' + e.message); });
  const errs = [];
  const mk = async (name) => {
    const ctx = browser.createBrowserContext ? await browser.createBrowserContext() : await browser.createIncognitoBrowserContext();
    const p = await ctx.newPage();
    await p.setViewport({ width: 420, height: 880, deviceScaleFactor: 2 });
    p.on('pageerror', e => errs.push(name + ' pageerror: ' + e.message));
    p.on('console', m => { if (m.type() === 'error') errs.push(name + ' console: ' + m.text()); });
    return p;
  };

  try {
    mark('goto-home');
    const A = await mk('A');
    const B = await mk('B');
    await op('goto', A.goto(BASE, { waitUntil: 'load', timeout: 15000 }), 20000);
    await op('goto', B.goto(BASE, { waitUntil: 'load', timeout: 15000 }), 20000);
    log.push('title: ' + (await A.title()));

    mark('home-shots');
    await sleep(500);
    await op('shot', (A.bringToFront(), A.screenshot({ path: OUT + '/randomchat-01-home.png' })));
    await op('click', (A.bringToFront(), A.click('#filterChips button[data-f="f"]')));
    await op('shot', (A.bringToFront(), A.screenshot({ path: OUT + '/randomchat-02-filter.png' })));

    mark('start-queue');
    await op('click', (A.bringToFront(), A.click('#genderChips button[data-g="m"]')));
    await op('click', (B.bringToFront(), B.click('#genderChips button[data-g="f"]')));
    await op('click', (A.bringToFront(), A.click('#btnStart')));
    await sleep(600);
    log.push('A screen: ' + await A.evaluate(() => document.querySelector('.screen.active').id));
    log.push('A gender/filter: ' + await A.evaluate(() => localStorage.getItem('rc_gender') + '/' + localStorage.getItem('rc_filter')));
    log.push('health after A: ' + JSON.stringify(await (await fetch(BASE + '/api/health')).json()));
    await op('shot', (A.bringToFront(), A.screenshot({ path: OUT + '/randomchat-03-queue.png' })));

    mark('start-B');
    await op('click', (B.bringToFront(), B.click('#filterChips button[data-f="any"]')));
    await op('click', (B.bringToFront(), B.click('#btnStart')));
    await sleep(800);
    log.push('B screen: ' + await B.evaluate(() => document.querySelector('.screen.active').id));
    log.push('B gender: ' + await B.evaluate(() => localStorage.getItem('rc_gender')));
    log.push('health after B: ' + JSON.stringify(await (await fetch(BASE + '/api/health')).json()));
    log.push('A toast: ' + await A.evaluate(() => document.querySelector('#toast').textContent));
    await A.waitForSelector('#screen-chat.active', { timeout: 8000, polling: 150 });
    await B.waitForSelector('#screen-chat.active', { timeout: 8000, polling: 150 });
    log.push('MATCH ok, partner on A: ' + await A.$eval('#partnerName', e => e.textContent));

    mark('messages');
    await op('type', (A.bringToFront(), A.type('#msgInput', 'أهلاً، إزاي حالك؟')));
    await op('click', (A.bringToFront(), A.click('#msgForm button[type="submit"]')));
    await B.waitForFunction(() => [...document.querySelectorAll('#messages .msg.them')].some(e => e.textContent.includes('أهلاً')), { timeout: 6000, polling: 100 });
    await op('type', (B.bringToFront(), B.type('#msgInput', 'تمام الحمد لله، انت منين؟')));
    await op('click', (B.bringToFront(), B.click('#msgForm button[type="submit"]')));
    await A.waitForFunction(() => [...document.querySelectorAll('#messages .msg.them')].some(e => e.textContent.includes('منين')), { timeout: 6000, polling: 100 });
    log.push('both directions delivered: yes');

    mark('typing');
    await op('click', (B.bringToFront(), B.click('#msgInput')));
    await op('type', (B.bringToFront(), B.type('#msgInput', 'بكتب…')));
    await A.waitForFunction(() => document.querySelector('#typing').classList.contains('on'), { timeout: 6000, polling: 100 });
    log.push('typing indicator on A: yes');
    await sleep(300);
    await op('shot', (A.bringToFront(), A.screenshot({ path: OUT + '/randomchat-04-chat-a.png' })));
    await op('shot', (B.bringToFront(), B.screenshot({ path: OUT + '/randomchat-05-chat-b.png' })));

    mark('pin-mute');
    await op('click', (A.bringToFront(), A.click('#btnPin')));
    await op('click', (A.bringToFront(), A.click('#btnMute')));
    log.push('pin on: ' + await A.$eval('#btnPin', e => e.classList.contains('on')) + ' / mute on: ' + await A.$eval('#btnMute', e => e.classList.contains('on')));
    await op('shot', (A.bringToFront(), A.screenshot({ path: OUT + '/randomchat-06-chat-tools.png' })));
    await op('click', (A.bringToFront(), A.click('#btnPin')));
    await op('click', (A.bringToFront(), A.click('#btnMute')));

    mark('skip');
    A.on('dialog', async d => { try { await d.accept(); } catch (_) {} });
    await op('click', (A.bringToFront(), A.click('#btnSkip')));
    await B.waitForFunction(() => [...document.querySelectorAll('#messages .msg.sys')].some(e => e.textContent.includes('خرج')), { timeout: 6000, polling: 100 });
    log.push('skip: partner saw leave notice on B: yes');
    log.push('A back home: ' + await A.evaluate(() => document.querySelector('.screen.active').id));

    mark('private');
    await op('click', (A.bringToFront(), A.click('#btnPrivate')));
    await A.waitForSelector('#modal-info.on', { timeout: 5000 });
    const privLink = await A.$eval('#privLink', e => e.textContent.trim());
    log.push('private link: ' + privLink);
    await op('shot', (A.bringToFront(), A.screenshot({ path: OUT + '/randomchat-07-private-link.png' })));

    const C = await mk('C');
    const D = await mk('D');
    await op('goto', C.goto(privLink, { waitUntil: 'load', timeout: 15000 }), 20000);
    await C.waitForSelector('#screen-queue.active', { timeout: 8000, polling: 150 });
    log.push('C waiting in private room: yes');
    await op('goto', D.goto(privLink, { waitUntil: 'load', timeout: 15000 }), 20000);
    await C.waitForSelector('#screen-chat.active', { timeout: 8000, polling: 150 });
    await D.waitForSelector('#screen-chat.active', { timeout: 8000, polling: 150 });
    log.push('private room paired C+D: yes');
    await op('type', (D.bringToFront(), D.type('#msgInput', 'الغرفة الخاصة شغالة')));
    await op('click', (D.bringToFront(), D.click('#msgForm button[type="submit"]')));
    await C.waitForFunction(() => [...document.querySelectorAll('#messages .msg.them')].some(e => e.textContent.includes('الغرفة الخاصة')), { timeout: 6000, polling: 100 });
    log.push('private room message delivered: yes');
    await op('shot', (C.bringToFront(), C.screenshot({ path: OUT + '/randomchat-08-private-chat.png' })));

    const E = await mk('E');
    await op('goto', E.goto(privLink, { waitUntil: 'load', timeout: 15000 }), 20000);
    await sleep(1200);
    log.push('third visitor toast: ' + await E.evaluate(() => document.querySelector('#toast').textContent));

    mark('report');
    await op('click', (D.bringToFront(), D.click('#btnReport')));
    await D.waitForSelector('#modal-report.on', { timeout: 5000 });
    await op('shot', (D.bringToFront(), D.screenshot({ path: OUT + '/randomchat-09-report.png' })));
    await op('click', (D.bringToFront(), D.click('#reportReasons button[data-r="إساءة أو شتائم"]')));
    await C.waitForFunction(() => [...document.querySelectorAll('#messages .msg.sys')].some(e => e.textContent.includes('بلاغ')), { timeout: 6000, polling: 100 });
    log.push('report closed the room for C: yes');

    mark('modals');
    await op('goto', A.goto(BASE, { waitUntil: 'load', timeout: 15000 }), 20000);
    await sleep(600);
    await op('click', (A.bringToFront(), A.click('#btnCredits')));
    await A.waitForSelector('#modal-info.on');
    await sleep(300);
    await op('shot', (A.bringToFront(), A.screenshot({ path: OUT + '/randomchat-10-credits.png' })));
    await op('click', (A.bringToFront(), A.click('#modal-info [data-close]')));
    await op('click', (A.bringToFront(), A.click('#btnPassport')));
    await sleep(400);
    await op('shot', (A.bringToFront(), A.screenshot({ path: OUT + '/randomchat-11-passport.png' })));
  } finally {
    const health = await (await fetch(BASE + '/api/health')).json();
    log.push('health: ' + JSON.stringify(health));
    console.log(log.join('\n'));
    console.log('PAGE ERRORS: ' + (errs.length ? errs.join(' | ') : 'none'));
    await browser.disconnect();
  }
}

main().then(() => process.exit(0)).catch(e => {
  console.error('TEST FAILED at phase [' + phase + ']: ' + e.message);
  console.error('LOG SO FAR:\n' + log.join('\n'));
  process.exit(1);
});
