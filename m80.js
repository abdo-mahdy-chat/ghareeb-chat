const puppeteer=require('puppeteer-core');
const WebSocket=require('ws');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const B='http://127.0.0.1:4094';
const UA={'user-agent':'Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36','content-type':'application/json','x-ghareeb-page':'1','x-ghareeb-test':'1','sec-fetch-mode':'cors','sec-ch-ua':'"Chromium";v="120"'};
const R=[];
function rec(name, ok, note){ R.push({name, ok, note: note||''}); console.log((ok?'PASS':'FAIL'), name, note||''); }
let CSRF='';
async function api(path, body, method){
  const h=Object.assign({},UA); if(CSRF) h['x-ghareeb-csrf']=CSRF;
  const r=await fetch(B+path,{method:method||(body?'POST':'GET'),headers:h,body:body?JSON.stringify(body):undefined});
  let j=null; try{ j=await r.json(); }catch(_){}
  return {status:r.status, json:j};
}
(async()=>{
  let sess=(await api('/api/session',{})).json; let t=sess.token; CSRF=sess.csrf||'';
  rec('csrf token issued', Boolean(CSRF));
  rec('session', Boolean(t));
  const stats=await api('/api/stats'); rec('stats', stats.status===200 && typeof stats.json.visitors==='number');
  const comms=await api('/api/communities?token='+t); rec('communities list', comms.status===200 && comms.json.communities.length>=4);
  const cr=await api('/api/communities/create',{token:t,name:'مجتمع تجربة '+Date.now(),icon:'🧪',privacy:'approval'});
  rec('community create', cr.status===200 && cr.json.ok, cr.json&&cr.json.community&&cr.json.community.id);
  const cid=cr.json&&cr.json.community&&cr.json.community.id;
  if(cid){ const jr=await api('/api/communities/'+cid+'/request',{token:t}); rec('community join request', jr.status===200 && jr.json.ok); }
  const post=await api('/api/posts',{token:t,body:'منشور اختبار شامل'});
  rec('post create', post.status===200 && post.json.ok);
  const pid=post.json&&post.json.post&&post.json.post.id;
  const feed=await api('/api/posts?token='+t); rec('feed list', feed.status===200 && feed.json.posts.length>=1);
  if(pid){
    const lk=await api('/api/posts/'+pid+'/like',{token:t}); rec('post like', lk.status===200 && lk.json.liked===true);
    const cm=await api('/api/posts/'+pid+'/comments',{token:t,body:'تعليق اختبار'}); rec('post comment', cm.status===200 && cm.json.ok);
    const sv=await api('/api/posts/'+pid+'/save',{token:t}); rec('post save', sv.status===200 && sv.json.saved===true);
  }
  const mod=await api('/api/posts',{token:t,body:'كلام فيه كلب وسبة'}); rec('moderation blocks bad words', mod.status===400 && mod.json.error==='moderated');
  const nf=await api('/api/notifications?token='+t); rec('notifications list', nf.status===200 && Array.isArray(nf.json.notifications));
  const pts=await api('/api/me/points?token='+t); rec('points/level', pts.status===200 && typeof pts.json.points==='number');
  for (const p of ['week','month','all']) { const lb=await api('/api/leaderboard?period='+p); rec('leaderboard '+p, lb.status===200 && Array.isArray(lb.json.top)); }
  const ev=await api('/api/events',{token:t,title:'فعالية اختبار',body:'تفاصيل'});
  rec('event create', ev.status===200 && ev.json.ok);
  const evl=await api('/api/events'); rec('events list', evl.status===200 && evl.json.events.length>=1);
  const eid=evl.json&&evl.json.events[0]&&evl.json.events[0].id;
  if(eid){ const ej=await api('/api/events/'+eid+'/join',{token:t}); rec('event join', ej.status===200 && ej.json.joined===true); }
  const sr=await api('/api/search?q=اختبار'); rec('search', sr.status===200 && (sr.json.posts.length+sr.json.communities.length)>=1);
  const up=await api('/api/upload',{token:t,dataUrl:'data:image/jpeg;base64,'+Buffer.alloc(120*1024,7).toString('base64')});
  rec('media upload', up.status===200 && up.json.ok);
  if(up.json&&up.json.id){ const m=await fetch(B+'/media/'+up.json.id,{headers:UA}); rec('media fetch', m.status===200); }

  // مركز المساعدة
  const tk=await api('/api/help/tickets',{token:t,subject:'مشكلة تجربة',body:'تفاصيل المشكلة'});
  rec('help ticket create', tk.status===200 && tk.json.ok);
  const tkl=await api('/api/help/tickets?token='+t); rec('help tickets list', tkl.status===200 && tkl.json.tickets.length>=1);
  // الدعوات
  const inv=await api('/api/invites/me?token='+t); rec('invites me', inv.status===200 && Boolean(inv.json.code));
  // تذاكر الإدارة
  const atk=await api('/api/admin/tickets?password=t'); rec('admin tickets', atk.status===200 && Array.isArray(atk.json.tickets));
  // غلاف مجتمع
  const up2=await api('/api/upload',{token:t,dataUrl:'data:image/jpeg;base64,'+Buffer.alloc(60*1024,9).toString('base64')});
  if(cid && up2.json && up2.json.id){
    const cv=await api('/api/communities/'+cid+'/cover',{token:t,cover:up2.json.id});
    rec('community cover upload', cv.status===200 && cv.json.ok);
  }
  // فلتر السبام
  const spam=await api('/api/posts',{token:t,body:'AAAAAAAAAAAAAAAAAAAAAAAA'});
  rec('moderation spam/caps', spam.status===400 && spam.json.error==='moderated');

  // أمان: CSRF + cross-site
  const noCsrf=await fetch(B+'/api/posts',{method:'POST',headers:UA,body:JSON.stringify({token:t,body:'بدون csrf'})});
  rec('csrf blocks unsigned write', noCsrf.status===403);
  const cross=await fetch(B+'/api/posts',{method:'POST',headers:Object.assign({},UA,{'x-ghareeb-csrf':CSRF,'sec-fetch-site':'cross-site'}),body:JSON.stringify({token:t,body:'cross'})});
  rec('cross-site write blocked', cross.status===403);
  const sys=await api('/api/admin/system?password=t'); rec('admin system status', sys.status===200 && typeof sys.json.uptimeSec==='number');
  const ana=await api('/api/admin/analytics?password=t'); rec('admin analytics', ana.status===200 && Boolean(ana.json.summary));
  const act=await api('/api/admin/activity?password=t'); rec('admin activity log', act.status===200 && Array.isArray(act.json.moderation));
  const unauth=await api('/api/admin/system'); rec('admin endpoints require auth', unauth.status===401);
  const how=await fetch(B+'/how',{headers:UA}); rec('page /how', how.status===200);
  const pv=await fetch(B+'/privacy',{headers:UA}); rec('page /privacy', pv.status===200);
  const al=await api('/api/admin/login',{password:'t'}); rec('admin login', al.status===200 && al.json.ok);
  const as=await api('/api/admin/social?password=t'); rec('admin social feed', as.status===200 && Array.isArray(as.json.posts));
  // WebSocket
  const ws=new WebSocket('ws://127.0.0.1:4094/ws?token='+t,{headers:{'user-agent':UA['user-agent'],'x-ghareeb-test':'1'}});
  const got=await new Promise(res=>{
    const out=[]; const timer=setTimeout(()=>res(out),4000);
    ws.on('open',()=>{ ws.send(JSON.stringify({type:'joinCommunity',id:'general'})); setTimeout(()=>ws.send(JSON.stringify({type:'communityMsg',id:'general',text:'رسالة ويب سوكيت'})),500); });
    ws.on('message',d=>{ const m=JSON.parse(d.toString()); out.push(m.type); if(m.type==='communityMsg'&&m.mine){clearTimeout(timer);res(out);} });
    ws.on('error',()=>{clearTimeout(timer);res(out);});
  });
  rec('websocket join+send', got.includes('communityJoined') && got.includes('communityMsg'), got.slice(0,6).join(','));
  ws.close();
  // UI at three sizes
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  for (const [w,h,tag] of [[360,800,'360'],[390,844,'390'],[1280,900,'1280']]) {
    const p=await b.newPage(); await p.setViewport({width:w,height:h,isMobile:w<600});
    await p.setUserAgent(UA['user-agent']);
    const errs=[]; p.on('pageerror',e=>errs.push(e.message));
    await p.goto(B+'/',{waitUntil:'domcontentloaded'}); await sleep(1800);
    for (const nav of ['home','posts','communities','profile','notifications','leaders','events','search','help','invites']) {
      await p.evaluate(n=>navGo(n),nav); await sleep(700);
      const info=await p.evaluate(()=>({screen:document.querySelector('.screen.active').id, overflow:document.body.scrollWidth-innerWidth}));
      rec('ui '+nav+' @'+tag, info.screen.length>6 && info.overflow<=0, info.screen+' ovf='+info.overflow);
    }
    rec('no js errors @'+tag, errs.length===0, errs.slice(0,2).join(' | '));
    await p.close();
  }
  await b.close();
  const fails=R.filter(x=>!x.ok);
  console.log('\nTOTAL',R.length,'PASS',R.length-fails.length,'FAIL',fails.length);
  require('fs').writeFileSync('/tmp/test-results.json', JSON.stringify(R,null,1));
  process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
