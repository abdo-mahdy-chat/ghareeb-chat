'use strict';
/* تخزين دائم على Postgres (Supabase).
   لو DATABASE_URL مش موجود أو الاتصال فشل، الموقع بيكمل شغل بالذاكرة من غير ما يقف. */
const { Pool } = require('pg');

let pool = null;
let ok = false;

const DB_DEFAULTS = {
  host: 'aws-0-eu-west-1.pooler.supabase.com',
  user: 'postgres.nsgizsynbqnpvqedtuls',
  database: 'postgres',
  port: 5432
};

function init() {
  const url = process.env.DATABASE_URL;
  const pwd = process.env.PGPASSWORD;
  if (!url && !pwd) { console.log('[db] no database config - running in memory only'); return; }
  const cfg = { ssl: { rejectUnauthorized: false }, max: 4, idleTimeoutMillis: 30000 };
  if (url) {
    cfg.connectionString = url;
  } else {
    cfg.host = process.env.PGHOST || DB_DEFAULTS.host;
    cfg.user = process.env.PGUSER || DB_DEFAULTS.user;
    cfg.database = process.env.PGDATABASE || DB_DEFAULTS.database;
    cfg.port = Number(process.env.PGPORT || DB_DEFAULTS.port);
    cfg.password = pwd;
  }
  pool = new Pool(cfg);
  pool.on('error', e => console.log('[db] pool error', e.message));
  migrate();
}

async function migrate() {
  const ddl = `
    create table if not exists visitors(
      sid text primary key,
      country text,
      first_seen timestamptz not null default now(),
      last_seen timestamptz not null default now(),
      visits int not null default 1
    );
    create table if not exists matches(
      id bigserial primary key,
      sid_a text, sid_b text, kind text,
      created_at timestamptz not null default now()
    );
    create table if not exists chat_messages(
      id bigserial primary key,
      sid_from text, sid_to text, room text, body text,
      created_at timestamptz not null default now()
    );
    create table if not exists reports(
      id bigserial primary key,
      by_sid text, target_sid text, reason text,
      created_at timestamptz not null default now()
    );
    create table if not exists bans(
      sid text primary key,
      created_at timestamptz not null default now()
    );
    create table if not exists communities(
      id text primary key,
      name text not null,
      description text,
      icon text,
      created_at timestamptz not null default now()
    );
    create table if not exists community_members(
      community text references communities(id) on delete cascade,
      sid text not null,
      joined_at timestamptz not null default now(),
      primary key (community, sid)
    );
    create table if not exists community_messages(
      id bigserial primary key,
      community text references communities(id) on delete cascade,
      sid text,
      username text,
      body text,
      created_at timestamptz not null default now()
    );
    create table if not exists blocks(
      sid text not null,
      target text not null,
      created_at timestamptz not null default now(),
      primary key (sid, target)
    );
    create table if not exists media(
      id text primary key,
      mime text not null,
      bytes bytea not null,
      size int not null,
      created_at timestamptz not null default now()
    );
    create table if not exists dm_reads(
      sid text not null,
      partner text not null,
      last_read_at timestamptz not null default now(),
      primary key (sid, partner)
    );
    create table if not exists dm_hidden(
      sid text not null,
      partner text not null,
      hidden_before timestamptz not null default now(),
      primary key (sid, partner)
    );
    create table if not exists voice_hosts(
      community text primary key,
      host_sid text,
      updated_at timestamptz not null default now()
    );
    create table if not exists settings(
      key text primary key,
      value text not null
    );
    create table if not exists push_subs(
      endpoint text primary key,
      p256dh text not null,
      auth text not null,
      created_at timestamptz not null default now()
    );
    create table if not exists user_push_subs(
      endpoint text primary key,
      sid text not null,
      p256dh text,
      auth text,
      created_at timestamptz not null default now()
    );
    create table if not exists device_profiles(
      device_id text primary key,
      sid text not null,
      updated_at timestamptz not null default now()
    );
    create table if not exists profiles(
      sid text primary key,
      username text, bio text, interests text, avatar text, privacy text,
      updated_at timestamptz not null default now()
    );
  `;
  try {
    await pool.query(ddl);
    await pool.query(`alter table communities add column if not exists owner text;`).catch(() => {});
    await pool.query(`alter table community_messages add column if not exists sticker text;`).catch(() => {});
    await pool.query(`alter table community_messages add column if not exists deleted_for_all boolean default false;
      create table if not exists community_deletes(msg_id text, sid text, primary key(msg_id, sid));`).catch(() => {});
    await pool.query(`
      create table if not exists posts(
        id bigserial primary key,
        sid text not null,
        body text,
        image text,
        community text,
        created_at timestamptz not null default now(),
        deleted boolean default false
      );
      create index if not exists posts_created_idx on posts(created_at desc);
      create index if not exists posts_sid_idx on posts(sid);
      create table if not exists post_likes(post_id bigint, sid text, created_at timestamptz default now(), primary key(post_id, sid));
      create table if not exists post_comments(
        id bigserial primary key,
        post_id bigint not null,
        sid text not null,
        body text not null,
        created_at timestamptz default now()
      );
      create index if not exists post_comments_post_idx on post_comments(post_id);
      create table if not exists post_saves(post_id bigint, sid text, created_at timestamptz default now(), primary key(post_id, sid));
      create table if not exists notifications(
        id bigserial primary key,
        sid text not null,
        kind text not null,
        body text,
        link text,
        actor text,
        read boolean default false,
        created_at timestamptz default now()
      );
      create index if not exists notifications_sid_idx on notifications(sid, created_at desc);
      create table if not exists points_log(
        id bigserial primary key,
        sid text not null,
        amount int not null,
        reason text,
        created_at timestamptz default now()
      );
      create index if not exists points_sid_idx on points_log(sid);
      create table if not exists badges(
        id text primary key,
        name text not null,
        icon text,
        description text,
        min_points int default 0
      );
      create table if not exists user_badges(sid text, badge text, created_at timestamptz default now(), primary key(sid, badge));
      create table if not exists events(
        id bigserial primary key,
        title text not null,
        body text,
        image text,
        starts_at timestamptz,
        created_by text,
        created_at timestamptz default now()
      );
      create table if not exists event_members(event_id bigint, sid text, created_at timestamptz default now(), primary key(event_id, sid));
      create table if not exists invites(code text primary key, sid text, uses int default 0, created_at timestamptz default now());
      create table if not exists help_tickets(
        id bigserial primary key,
        sid text,
        subject text,
        body text,
        status text default 'open',
        created_at timestamptz default now()
      );
      create table if not exists moderation_log(
        id bigserial primary key,
        sid text, kind text, body text, matched text, created_at timestamptz default now()
      );
      create index if not exists moderation_sid_idx on moderation_log(sid, created_at desc);
    `).catch(e => console.log('[db] social ddl:', e.message));
    await pool.query(`alter table profiles add column if not exists cover text;`).catch(() => {});
    await pool.query(`alter table profiles add column if not exists verified boolean default false;`).catch(() => {});
    await pool.query(`alter table communities add column if not exists cover text;`).catch(() => {});
    await pool.query(`alter table communities add column if not exists privacy text default 'open';`).catch(() => {});
    await pool.query(`create table if not exists community_requests(community text, sid text, created_at timestamptz default now(), primary key(community, sid));`).catch(() => {});
    await pool.query(`insert into badges(id,name,icon,description,min_points) values
      ('newcomer','عضو جديد','🌱','أول مشاركة',0),
      ('active','عضو نشط','⚡','100 نقطة',100),
      ('expert','خبير','🎯','500 نقطة',500),
      ('legend','أسطورة','👑','2000 نقطة',2000)
      on conflict (id) do nothing`).catch(() => {});
    await pool.query(`create table if not exists session_tokens(
      token text primary key,
      sid text not null,
      country text,
      created_at timestamptz default now()
    );`).catch(() => {});
    await pool.query(`alter table community_messages add column if not exists reply_to text;
      alter table community_messages add column if not exists reply_name text;
      alter table community_messages add column if not exists reply_text text;
      alter table community_messages add column if not exists image text;
      alter table community_messages add column if not exists audio text;`).catch(() => {});
    await pool.query(`insert into communities(id, name, description, icon) values
      ('football','كرة القدم','ماتشات، تحليلات، وأخبار الكورة','⚽'),
      ('tech','التكنولوجيا','موبايلات، برمجة، وذكاء اصطناعي','💻'),
      ('games','الألعاب','ألعاب موبايل وكونسول وتجارب لعب','🎮'),
      ('design','المونتاج والتصميم','مونتاج، فوتوشوب، وتصميم واجهات','🎬'),
      ('general','النقاشات العامة','أي حاجة مش داخلة في التصنيفات التانية','💬')
      on conflict (id) do nothing`);
    await pool.query(`update communities set name='دردشة عامة', description='اتكلم في أي حاجة — من غير تسجيل ولا انضمام', icon='💬' where id='general';
      update communities set name='الكورة', description='ماتشات وتحليلات وأخبار الكورة', icon='⚽' where id='football';
      update communities set name='ترفيه وألعاب', description='أفلام ومسلسلات وألعاب', icon='🎮' where id='games';
      update communities set name='تقنية', description='موبايلات وبرمجة وذكاء اصطناعي', icon='💻' where id='tech';`);
    ok = true;
    console.log('[db] ready');
  } catch (e) {
    console.log('[db] migrate failed:', e.message);
  }
}

async function q(sql, params) {
  if (!pool || !ok) return null;
  try { return await pool.query(sql, params); }
  catch (e) { console.log('[db] query failed:', e.message); return null; }
}

function trackVisitor(sid, country) {
  q(`insert into visitors(sid, country) values ($1,$2)
     on conflict (sid) do update set last_seen = now(), visits = visitors.visits + 1, country = coalesce(excluded.country, visitors.country)`,
    [sid, country || null]);
}
function trackMatch(a, b, kind) { q('insert into matches(sid_a, sid_b, kind) values ($1,$2,$3)', [a, b, kind || 'random']); }
function trackMessage(from, to, room, body) {
  q('insert into chat_messages(sid_from, sid_to, room, body) values ($1,$2,$3,$4)', [from, to, room, String(body).slice(0, 1000)]);
}
async function addBlock(sid, target) {
  return q('insert into blocks(sid, target) values ($1,$2) on conflict do nothing', [sid, target]);
}

async function listBlocks(sid) {
  const r = await q('select target from blocks where sid = $1', [sid]);
  return r ? r.rows.map(x => x.target) : [];
}

async function addReport(by, target, reason) {
  return q('insert into reports(by_sid, target_sid, reason) values ($1,$2,$3)', [by, target, String(reason || '').slice(0, 120)]);
}

async function saveSessionToken(token, sid, country) {
  const r = await q(`insert into session_tokens(token, sid, country) values ($1,$2,$3)
     on conflict (token) do update set sid = excluded.sid, country = coalesce(excluded.country, session_tokens.country)`,
    [token, sid, country || null]);
  return Boolean(r);
}

async function getSessionByToken(token) {
  const r = await q('select sid, country from session_tokens where token = $1', [token]);
  return r && r.rows[0] ? r.rows[0] : null;
}

async function saveMedia(id, mime, buf) {
  const r = await q('insert into media(id, mime, bytes, size) values ($1,$2,$3,$4)', [id, mime, buf, buf.length]);
  return Boolean(r);
}

async function getMedia(id) {
  const r = await q('select mime, bytes from media where id = $1', [id]);
  return r && r.rows[0] ? r.rows[0] : null;
}

async function dmAdd(from, to, body, room) {
  const r = await q(`insert into chat_messages(sid_from, sid_to, room, body) values ($1,$2,$3,$4)
                     returning id, created_at`, [from, to, room || null, String(body).slice(0, 1000)]);
  return r ? r.rows[0] : null;
}

async function dmList(sid) {
  const r = await q(`
    with msgs as (
      select case when sid_from = $1 then sid_to else sid_from end as partner,
             body, created_at,
             case when sid_to = $1 then 1 else 0 end as incoming
      from chat_messages
      where (sid_from = $1 or sid_to = $1)
    ), last as (
      select distinct on (partner) partner, body, created_at from msgs order by partner, created_at desc
    )
    select l.partner, l.body, l.created_at,
      (select count(*) from msgs m
        where m.partner = l.partner and m.incoming = 1
          and m.created_at > coalesce((select last_read_at from dm_reads where sid = $1 and partner = l.partner), 'epoch'::timestamptz)) as unread
    from last l
    left join dm_hidden h on h.sid = $1 and h.partner = l.partner
    where h.hidden_before is null or l.created_at > h.hidden_before
    order by l.created_at desc limit 50`, [sid]);
  if (!r) return null;
  return r.rows.map(x => ({ partner: x.partner, last: x.body, at: x.created_at, unread: Number(x.unread || 0) }));
}

async function dmHistory(sid, partner, limit) {
  const r = await q(`select id, sid_from, body, created_at from chat_messages
    where ((sid_from = $1 and sid_to = $2) or (sid_from = $2 and sid_to = $1))
    order by created_at desc limit $3`, [sid, partner, limit || 60]);
  return r ? r.rows.reverse() : null;
}

async function dmMarkRead(sid, partner) {
  return q(`insert into dm_reads(sid, partner, last_read_at) values ($1,$2,now())
            on conflict (sid, partner) do update set last_read_at = now()`, [sid, partner]);
}

async function dmHide(sid, partner) {
  return q(`insert into dm_hidden(sid, partner, hidden_before) values ($1,$2,now())
            on conflict (sid, partner) do update set hidden_before = now()`, [sid, partner]);
}

function trackReport(by, target, reason) { q('insert into reports(by_sid, target_sid, reason) values ($1,$2,$3)', [by, target, String(reason || '').slice(0, 60)]); }
function trackBan(sid) { q('insert into bans(sid) values ($1) on conflict do nothing', [sid]); }
function trackUnban(sid) { q('delete from bans where sid = $1', [sid]); }

async function totals() {
  const r = await q(`select
      (select count(*) from visitors) as visitors,
      (select count(*) from matches) as matches,
      (select count(*) from chat_messages) as messages,
      (select count(*) from reports) as reports,
      (select count(*) from bans) as bans,
      (select count(*) from visitors where last_seen > now() - interval '24 hours') as visitors_24h,
      (select count(*) from matches where created_at > now() - interval '24 hours') as matches_24h,
      (select count(*) from chat_messages where created_at > now() - interval '24 hours') as messages_24h`);
  return r ? r.rows[0] : null;
}

async function listCommunities(sid) {
  const r = await q(`select c.id, c.name, c.description, c.icon, c.owner, c.cover, coalesce(c.privacy,'open') as privacy,
      (select count(*) from community_members m where m.community = c.id) as members,
      exists(select 1 from community_members m where m.community = c.id and m.sid = $1) as joined
    from communities c order by c.id`, [sid || '']);
  return r ? r.rows : null;
}
async function createCommunity(id, name, description, icon, ownerSid, privacy) {
  const r = await q(`insert into communities(id, name, description, icon, owner, privacy) values ($1,$2,$3,$4,$5,$6)
     on conflict (id) do nothing returning id`, [id, name, description || '', icon || '💬', ownerSid || null, privacy || 'open']);
  return Boolean(r && r.rows && r.rows.length);
}

async function communityExists(id) {
  const r = await q('select 1 from communities where id = $1', [id]);
  return Boolean(r && r.rows && r.rows.length);
}

async function requestJoin(id, sid) {
  if (!ok) return true;
  const r = await q('insert into community_requests(community, sid) values ($1,$2) on conflict do nothing', [id, sid]);
  return Boolean(r);
}

async function listRequests(id) {
  if (!ok) return [];
  const r = await q(`select r.sid, r.created_at, p.username, p.avatar from community_requests r
    left join profiles p on p.sid = r.sid where r.community = $1 order by r.created_at asc limit 50`, [id]);
  return r ? r.rows : null;
}

async function approveRequest(id, sid) {
  if (!ok) return null;
  await q('delete from community_requests where community = $1 and sid = $2', [id, sid]);
  return joinCommunity(id, sid);
}

async function communityInfo(id) {
  if (!ok) { const c = memRoomsLocal.get(id); return c || null; }
  const r = await q('select id, name, description, icon, cover, owner, coalesce(privacy,\'open\') as privacy from communities where id = $1', [id]);
  return r && r.rows[0] ? r.rows[0] : null;
}

async function joinCommunity(id, sid) {
  await q('insert into community_members(community, sid) values ($1,$2) on conflict do nothing', [id, sid]);
  const r = await q('select count(*)::int as members from community_members where community=$1', [id]);
  return r ? r.rows[0].members : null;
}
async function leaveCommunity(id, sid) {
  await q('delete from community_members where community=$1 and sid=$2', [id, sid]);
}
async function addCommunityMessage(id, sid, username, body, replyTo, replyName, replyText, image, audio, sticker) {
  const r = await q(`insert into community_messages(community, sid, username, body, reply_to, reply_name, reply_text, image, audio, sticker)
                     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id, created_at`,
    [id, sid, username, body, replyTo || null, replyName || null, replyText || null, image || null, audio || null, sticker || null]);
  return r ? r.rows[0] : null;
}
async function communityMessages(id, limit, viewerSid) {
  const r = await q(`select m.id, m.sid, m.username, m.body, m.reply_to, m.reply_name, m.reply_text, m.image, m.audio, m.sticker,
      m.created_at, m.deleted_for_all
    from community_messages m
    where m.community=$1
      and not exists (select 1 from community_deletes d where d.msg_id = m.id and d.sid = $3)
    order by m.id desc limit $2`, [id, limit || 50, viewerSid || '']);
  if (!r) return null;
  return r.rows.reverse().map(x => x.deleted_for_all
    ? { ...x, body: null, image: null, audio: null, sticker: null, reply_name: null, reply_text: null }
    : x);
}

async function hideCommunityMessage(msgId, sid) {
  const r = await q('insert into community_deletes(msg_id, sid) values ($1,$2) on conflict do nothing', [msgId, sid]);
  return Boolean(r);
}

async function deleteCommunityMessageForAll(msgId) {
  const r = await q('update community_messages set deleted_for_all = true, body = null, image = null, audio = null, sticker = null, reply_to = null, reply_name = null, reply_text = null where id = $1', [msgId]);
  return Boolean(r && r.rowCount);
}

async function recentCommunityMessages(limit) {
  const r = await q('select id, community, username, body, created_at from community_messages order by id desc limit $1', [limit || 50]);
  return r ? r.rows : null;
}
async function deleteCommunityMessage(id) {
  const r = await q('delete from community_messages where id = $1', [id]);
  return Boolean(r && r.rowCount);
}

async function getProfile(sid) {
  if (!ok) return mem.profiles.get(sid) || null;
  const r = await q('select username, bio, interests, avatar, cover, verified, privacy from profiles where sid=$1', [sid]);
  return r && r.rows[0] ? r.rows[0] : null;
}
/* ===== اشتراكات إشعارات المستخدمين (غير اشتراكات الأدمن) ===== */
async function saveUserPushSub(sid, sub) {
  if (!sid || !sub || !sub.endpoint || !sub.keys) return null;
  if (!ok) { mem.userPush.set(sub.endpoint, { sid, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth }); return true; }
  return q(`insert into user_push_subs(endpoint, sid, p256dh, auth) values ($1,$2,$3,$4)
           on conflict (endpoint) do update set sid=excluded.sid, p256dh=excluded.p256dh, auth=excluded.auth`,
    [sub.endpoint, sid, sub.keys.p256dh, sub.keys.auth]);
}
async function listUserPushSubs(sid) {
  if (!ok) return [...mem.userPush.values()].filter(x => x.sid === sid);
  const r = await q('select endpoint, p256dh, auth from user_push_subs where sid=$1', [sid]);
  return r ? r.rows : [];
}
async function removeUserPushSub(endpoint) {
  if (!ok) { mem.userPush.delete(endpoint); return true; }
  return q('delete from user_push_subs where endpoint=$1', [endpoint]);
}

/* ===== هوية الجهاز: البروفايل يفضل مع صاحبه حتى بعد الخروج ===== */
async function bindDevice(deviceId, sid) {
  if (!deviceId) return null;
  if (!ok) {
    const prev = mem.devices.get(deviceId);
    if (prev && prev !== sid && mem.profiles.has(prev) && !mem.profiles.has(sid)) {
      mem.profiles.set(sid, mem.profiles.get(prev));
      mem.profiles.delete(prev);
    }
    mem.devices.set(deviceId, sid);
    return prev || null;
  }
  try {
    const r = await q('select sid from device_profiles where device_id=$1', [deviceId]);
    const prev = r && r.rows[0] ? r.rows[0].sid : null;
    if (prev && prev !== sid) {
      // ننقل صف البروفايل للجلسة الجديدة لو الجديدة ملهاش بروفايل
      await q(`update profiles set sid=$1 where sid=$2 and not exists(select 1 from profiles where sid=$1)`, [sid, prev]);
    }
    await q(`insert into device_profiles(device_id, sid, updated_at) values ($1,$2,now())
             on conflict (device_id) do update set sid=excluded.sid, updated_at=now()`, [deviceId, sid]);
    return prev;
  } catch (_) { return null; }
}

async function adoptProfile(fromSid, toSid) {
  if (!fromSid || !toSid || fromSid === toSid) return false;
  if (!ok) {
    if (mem.profiles.has(fromSid) && !mem.profiles.has(toSid)) {
      mem.profiles.set(toSid, mem.profiles.get(fromSid));
      mem.profiles.delete(fromSid);
      return true;
    }
    return false;
  }
  try {
    const r = await q(`update profiles set sid=$2 where sid=$1 and not exists(select 1 from profiles where sid=$2)`, [fromSid, toSid]);
    return Boolean(r && r.rowCount);
  } catch (_) { return false; }
}

async function getPublicProfile(sid) {
  if (!ok) return mem.profiles.get(sid) || null;
  const r = await q('select username, bio, avatar, cover, verified from profiles where sid=$1', [sid]);
  return r && r.rows[0] ? r.rows[0] : null;
}

async function setProfileMedia(sid, kind, value) {
  const col = kind === 'cover' ? 'cover' : 'avatar';
  if (!ok) {
    const cur = mem.profiles.get(sid) || { username: null, bio: null, interests: null, avatar: null, cover: null, privacy: 'public' };
    cur[col] = value;
    mem.profiles.set(sid, cur);
    return true;
  }
  const r = await q(`insert into profiles(sid, ${col}) values ($1,$2)
    on conflict (sid) do update set ${col} = excluded.${col}, updated_at = now()`, [sid, value]);
  return Boolean(r);
}

async function saveProfile(sid, p) {
  if (!ok) {
    const cur = mem.profiles.get(sid) || {};
    mem.profiles.set(sid, { ...cur, ...p });
    return mem.profiles.get(sid);
  }
  const r = await q(`insert into profiles(sid, username, bio, interests, avatar, privacy) values ($1,$2,$3,$4,$5,$6)
     on conflict (sid) do update set username=excluded.username, bio=excluded.bio, interests=excluded.interests,
       avatar=excluded.avatar, privacy=excluded.privacy, updated_at=now() returning *`,
    [sid, p.username || null, p.bio || null, p.interests || null, p.avatar || null, p.privacy || 'public']);
  return r && r.rows[0] ? r.rows[0] : null;
}

async function setVoiceHost(community, sid) {
  return q(`insert into voice_hosts(community, host_sid, updated_at) values ($1,$2,now())
           on conflict (community) do update set host_sid = excluded.host_sid, updated_at = now()`, [community, sid]);
}

async function getVoiceHost(community) {
  const r = await q('select host_sid from voice_hosts where community = $1', [community]);
  return r && r.rows[0] ? r.rows[0].host_sid : null;
}

async function clearVoiceHost(community) {
  return q('delete from voice_hosts where community = $1', [community]);
}

async function getSetting(key) {
  const r = await q('select value from settings where key = $1', [key]);
  return r && r.rows[0] ? r.rows[0].value : null;
}

async function setSetting(key, value) {
  return q(`insert into settings(key, value) values ($1,$2)
           on conflict (key) do update set value = excluded.value`, [key, String(value)]);
}

async function savePushSub(sub) {
  if (!sub || !sub.endpoint || !sub.keys) return null;
  return q(`insert into push_subs(endpoint, p256dh, auth) values ($1,$2,$3)
           on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth`,
          [sub.endpoint, sub.keys.p256dh, sub.keys.auth]);
}

async function listPushSubs() {
  const r = await q('select endpoint, p256dh, auth from push_subs');
  return r ? r.rows : [];
}

async function removePushSub(endpoint) {
  return q('delete from push_subs where endpoint = $1', [endpoint]);
}

/* ============ مخزن احتياطي في الذاكرة (لو الداتابيز مش متاحة) ============ */
const memRoomsLocal = new Map();
const mem = {
  profiles: new Map(),
  devices: new Map(),
  userPush: new Map(),
  posts: [], pid: 0,
  likes: new Set(), saves: new Set(), comments: [], cid: 0,
  notifs: [], nid: 0, points: [], badges: new Set(),
  events: [], eid: 0, eventMembers: new Set(), moderation: [], tickets: []
};
function memPostRow(p, sid) {
  return {
    id: p.id, sid: p.sid, body: p.body, image: p.image, community: p.community, created_at: p.created_at,
    username: p.username || (mem.profiles.get(p.sid) || {}).username || null,
    avatar: (mem.profiles.get(p.sid) || {}).avatar || null,
    verified: Boolean((mem.profiles.get(p.sid) || {}).verified),
    likes: mem.posts.length && mem.posts.filter(x => x.id === p.id).length ? [...mem.likes].filter(k => k.startsWith(p.id + ':')).length : 0,
    comments: mem.comments.filter(c => c.post_id === p.id).length,
    liked: mem.likes.has(p.id + ':' + (sid || '')),
    saved: mem.saves.has(p.id + ':' + (sid || ''))
  };
}
function memListPosts(sid, limit, community, userSid) {
  return mem.posts
    .filter(p => !p.deleted && (!community || p.community === community) && (!userSid || p.sid === userSid))
    .slice()
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, limit || 20)
    .map(p => memPostRow(p, sid));
}
function memListComments(pid) {
  return mem.comments.filter(c => c.post_id === pid)
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
    .slice(0, 100);
}
function memTotalPoints(sid) { return mem.points.filter(p => p.sid === sid).reduce((a, b) => a + b.amount, 0); }
function memUnread(sid) { return mem.notifs.filter(n => n.sid === sid && !n.read).length; }
function memLeaderboard(limit) {
  const by = {};
  mem.points.forEach(p => { by[p.sid] = (by[p.sid] || 0) + p.amount; });
  return Object.entries(by).map(([sid, points]) => ({ sid, points })).sort((a, b) => b.points - a.points).slice(0, limit || 10);
}
function memListEvents() {
  return mem.events.map(e => ({ ...e, members: [...mem.eventMembers].filter(k => k.startsWith(e.id + ':')).length }));
}

/* ================= المنشورات والإشعارات والنقاط ================= */
async function createPost(sid, body, image, community) {
  if (!ok) {
    const row = { id: ++mem.pid, sid, body: String(body || '').slice(0, 2000), image: image || null, community: community || null, created_at: new Date().toISOString() };
    mem.posts.push(row);
    return { id: row.id, created_at: row.created_at };
  }
  const r = await q('insert into posts(sid, body, image, community) values ($1,$2,$3,$4) returning id, created_at',
    [sid, String(body || '').slice(0, 2000), image || null, community || null]);
  return r ? r.rows[0] : null;
}

async function listPosts(sid, limit, community, userSid) {
  if (!ok) return memListPosts(sid, limit, community, userSid);
  const r = await q(`select p.id, p.sid, p.body, p.image, p.community, p.created_at,
      pr.username, pr.avatar, pr.verified,
      (select count(*) from post_likes l where l.post_id = p.id)::int as likes,
      (select count(*) from post_comments c where c.post_id = p.id)::int as comments,
      exists(select 1 from post_likes l where l.post_id = p.id and l.sid = $1) as liked,
      exists(select 1 from post_saves s where s.post_id = p.id and s.sid = $1) as saved
    from posts p left join profiles pr on pr.sid = p.sid
    where coalesce(p.deleted,false) = false ${community ? 'and p.community = $3' : ''} ${userSid ? 'and p.sid = $' + (community ? '4' : '3') : ''}
    order by p.created_at desc limit $2`,
    community ? (userSid ? [sid || '', limit || 20, community, userSid] : [sid || '', limit || 20, community])
              : (userSid ? [sid || '', limit || 20, userSid] : [sid || '', limit || 20]));
  return r ? r.rows : null;
}

async function listDeletedPosts(limit) {
  if (!ok) return mem.posts.filter(p => p.deleted).slice(-30).reverse();
  const r = await q(`select p.id, p.sid, p.body, p.image, p.community, p.created_at, pr.username
    from posts p left join profiles pr on pr.sid = p.sid
    where p.deleted = true order by p.created_at desc limit $1`, [limit || 30]);
  return r ? r.rows : null;
}

async function restorePost(id) {
  if (!ok) { const p = mem.posts.find(x => x.id === Number(id)); if (p) p.deleted = false; return Boolean(p); }
  const r = await q('update posts set deleted = false where id = $1', [id]);
  return Boolean(r && r.rowCount);
}

async function deletePost(id, sid) {
  if (!ok) { const p = mem.posts.find(x => x.id === Number(id) && x.sid === sid); if (p) p.deleted = true; return Boolean(p); }
  const r = await q('update posts set deleted = true where id = $1 and sid = $2', [id, sid]);
  return Boolean(r && r.rowCount);
}

async function toggleLike(postId, sid) {
  if (!ok) {
    const key = Number(postId) + ':' + sid;
    if (mem.likes.has(key)) { mem.likes.delete(key); return { liked: false }; }
    mem.likes.add(key);
    const p = mem.posts.find(x => x.id === Number(postId));
    return { liked: true, owner: p ? p.sid : null };
  }
  const del = await q('delete from post_likes where post_id = $1 and sid = $2', [postId, sid]);
  if (del && del.rowCount) return { liked: false };
  await q('insert into post_likes(post_id, sid) values ($1,$2) on conflict do nothing', [postId, sid]);
  const owner = await q('select sid from posts where id = $1', [postId]);
  return { liked: true, owner: owner && owner.rows[0] ? owner.rows[0].sid : null };
}

async function addComment(postId, sid, body) {
  if (!ok) {
    const row = { id: ++mem.cid, post_id: Number(postId), sid, body: String(body || '').slice(0, 600), created_at: new Date().toISOString(), username: null };
    mem.comments.push(row);
    const p = mem.posts.find(x => x.id === Number(postId));
    return { row, owner: p ? p.sid : null };
  }
  const r = await q('insert into post_comments(post_id, sid, body) values ($1,$2,$3) returning id, created_at',
    [postId, sid, String(body || '').slice(0, 600)]);
  const owner = await q('select sid from posts where id = $1', [postId]);
  return { row: r ? r.rows[0] : null, owner: owner && owner.rows[0] ? owner.rows[0].sid : null };
}

async function listComments(postId) {
  if (!ok) return memListComments(Number(postId));
  const r = await q(`select c.id, c.sid, c.body, c.created_at, pr.username, pr.avatar
    from post_comments c left join profiles pr on pr.sid = c.sid
    where c.post_id = $1 order by c.created_at asc limit 100`, [postId]);
  return r ? r.rows : null;
}

async function toggleSave(postId, sid) {
  if (!ok) {
    const key = Number(postId) + ':' + sid;
    if (mem.saves.has(key)) { mem.saves.delete(key); return { saved: false }; }
    mem.saves.add(key); return { saved: true };
  }
  const del = await q('delete from post_saves where post_id = $1 and sid = $2', [postId, sid]);
  if (del && del.rowCount) return { saved: false };
  await q('insert into post_saves(post_id, sid) values ($1,$2) on conflict do nothing', [postId, sid]);
  return { saved: true };
}

async function addNotification(sid, kind, body, link, actor) {
  if (!ok) { if (!sid) return null; const row = { id: ++mem.nid, sid, kind, body, link, actor, read: false, created_at: new Date().toISOString() }; mem.notifs.push(row); return row; }
  if (!sid) return null;
  const r = await q('insert into notifications(sid, kind, body, link, actor) values ($1,$2,$3,$4,$5) returning id',
    [sid, kind, String(body || '').slice(0, 300), link || null, actor || null]);
  return r ? r.rows[0] : null;
}

async function listNotifications(sid, limit) {
  if (!ok) return mem.notifs.filter(n => n.sid === sid).sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, limit || 30);
  const r = await q(`select id, kind, body, link, actor, read, created_at from notifications
    where sid = $1 order by created_at desc limit $2`, [sid, limit || 30]);
  return r ? r.rows : null;
}

async function unreadCount(sid) {
  if (!ok) return memUnread(sid);
  const r = await q('select count(*)::int as n from notifications where sid = $1 and read = false', [sid]);
  return r && r.rows[0] ? r.rows[0].n : 0;
}

async function markNotifications(sid, id) {
  if (!ok) { mem.notifs.forEach(n => { if (n.sid === sid && (!id || n.id === Number(id))) n.read = true; }); return true; }
  if (id) return q('update notifications set read = true where sid = $1 and id = $2', [sid, id]);
  return q('update notifications set read = true where sid = $1 and read = false', [sid]);
}

async function deleteNotification(sid, id) {
  if (!ok) { mem.notifs = mem.notifs.filter(n => !(n.sid === sid && n.id === Number(id))); return true; }
  return q('delete from notifications where sid = $1 and id = $2', [sid, id]);
}

async function addPoints(sid, amount, reason) {
  if (!ok) { if (sid && amount) mem.points.push({ sid, amount, reason, at: Date.now() }); return memTotalPoints(sid); }
  if (!sid || !amount) return null;
  await q('insert into points_log(sid, amount, reason) values ($1,$2,$3)', [sid, amount, reason || null]);
  return totalPoints(sid);
}

async function totalPoints(sid) {
  if (!ok) return memTotalPoints(sid);
  const r = await q('select coalesce(sum(amount),0)::int as p from points_log where sid = $1', [sid]);
  return r && r.rows[0] ? r.rows[0].p : 0;
}

async function leaderboard(limit, days) {
  if (!ok) return memLeaderboard(limit);
  const r = await q(`select sid, sum(amount)::int as points from points_log
    ${days ? `where created_at > now() - ($2 || ' days')::interval` : ''}
    group by sid order by points desc limit $1`, days ? [limit || 10, days] : [limit || 10]);
  return r ? r.rows : null;
}

async function userBadges(sid) {
  if (!ok) {
    const pts = memTotalPoints(sid);
    return [{ id: 'newcomer', name: 'عضو جديد', icon: '🌱', min_points: 0 }]
      .concat(pts >= 100 ? [{ id: 'active', name: 'عضو نشط', icon: '⚡', min_points: 100 }] : [])
      .concat(pts >= 500 ? [{ id: 'expert', name: 'خبير', icon: '🎯', min_points: 500 }] : [])
      .concat(pts >= 2000 ? [{ id: 'legend', name: 'أسطورة', icon: '👑', min_points: 2000 }] : []);
  }
  const r = await q(`select b.id, b.name, b.icon, b.description, b.min_points from badges b
    join user_badges ub on ub.badge = b.id where ub.sid = $1`, [sid]);
  return r ? r.rows : null;
}

async function grantBadges(sid, points) {
  if (!ok) return true;
  const r = await q(`insert into user_badges(sid, badge)
    select $1, id from badges where min_points <= $2 on conflict do nothing`, [sid, points || 0]);
  return Boolean(r);
}

async function createEvent(title, body, image, startsAt, sid) {
  if (!ok) { const row = { id: ++mem.eid, title, body, image, starts_at: startsAt, created_at: new Date().toISOString() }; mem.events.push(row); return row; }
  const r = await q('insert into events(title, body, image, starts_at, created_by) values ($1,$2,$3,$4,$5) returning id',
    [title, body || '', image || null, startsAt || null, sid || null]);
  return r ? r.rows[0] : null;
}

async function listEvents(limit) {
  if (!ok) return memListEvents().slice(0, limit || 20);
  const r = await q(`select e.id, e.title, e.body, e.image, e.starts_at,
      (select count(*) from event_members m where m.event_id = e.id)::int as members
    from events e order by coalesce(e.starts_at, e.created_at) asc limit $1`, [limit || 20]);
  return r ? r.rows : null;
}

async function toggleEventMember(eventId, sid) {
  if (!ok) { const k = Number(eventId) + ':' + sid; if (mem.eventMembers.has(k)) { mem.eventMembers.delete(k); return { joined: false }; } mem.eventMembers.add(k); return { joined: true }; }
  const del = await q('delete from event_members where event_id = $1 and sid = $2', [eventId, sid]);
  if (del && del.rowCount) return { joined: false };
  await q('insert into event_members(event_id, sid) values ($1,$2) on conflict do nothing', [eventId, sid]);
  return { joined: true };
}

async function searchAll(term, limit) {
  if (!ok) {
    const t = String(term || '').toLowerCase();
    return {
      posts: mem.posts.filter(p => !p.deleted && (p.body || '').toLowerCase().includes(t)).slice(0, limit || 10).map(p => ({ id: p.id, body: p.body, created_at: p.created_at })),
      people: [],
      communities: []
    };
  }
  const t = '%' + String(term || '') + '%';
  const posts = await q(`select id, body, created_at from posts where body ilike $1 and coalesce(deleted,false)=false order by created_at desc limit $2`, [t, limit || 10]);
  const people = await q(`select sid, username, avatar from profiles where username ilike $1 limit $2`, [t, limit || 10]);
  const comms = await q(`select id, name, icon from communities where name ilike $1 or description ilike $1 limit $2`, [t, limit || 10]);
  return {
    posts: posts ? posts.rows : [],
    people: people ? people.rows : [],
    communities: comms ? comms.rows : []
  };
}

async function analyticsSummary() {
  if (!ok) return { posts: mem.posts.length, comments: mem.comments.length, users: new Set(mem.posts.map(p => p.sid)).size, notifications: mem.notifs.length, moderated: mem.moderation.length, daily: [] };
  const one = async (sql) => { const r = await q(sql); return r && r.rows[0] ? Number(Object.values(r.rows[0])[0]) : 0; };
  return {
    posts: await one('select count(*) from posts where coalesce(deleted,false)=false'),
    comments: await one('select count(*) from post_comments'),
    users: await one('select count(distinct sid) from posts'),
    notifications: await one('select count(*) from notifications'),
    moderated: await one('select count(*) from moderation_log'),
    tickets: await one("select count(*) from help_tickets where status='open'"),
    events: await one('select count(*) from events'),
    daily: (await q(`select to_char(created_at,'YYYY-MM-DD') as d, count(*)::int as n from posts
      where created_at > now() - interval '7 days' group by 1 order by 1`)).rows || []
  };
}

async function moderationLog(limit) {
  if (!ok) return mem.moderation.slice(-50).reverse();
  const r = await q('select sid, kind, body, matched, created_at from moderation_log order by created_at desc limit $1', [limit || 50]);
  return r ? r.rows : null;
}

async function logModeration(sid, kind, body, matched) {
  if (!ok) { mem.moderation.push({ sid, kind, body, matched, at: Date.now() }); return true; }
  return q('insert into moderation_log(sid, kind, body, matched) values ($1,$2,$3,$4)',
    [sid, kind, String(body || '').slice(0, 500), matched || null]);
}

async function listTickets(sid) {
  if (!ok) return mem.tickets.filter(t => t.sid === sid);
  const r = await q('select id, subject, body, status, created_at from help_tickets where sid = $1 order by created_at desc limit 30', [sid]);
  return r ? r.rows : null;
}

async function allTickets() {
  if (!ok) return mem.tickets;
  const r = await q('select id, sid, subject, body, status, created_at from help_tickets order by created_at desc limit 100');
  return r ? r.rows : null;
}

async function inviteStats(sid) {
  if (!ok) return { code: null, uses: 0, invited: 0 };
  const r = await q('select code, uses from invites where sid = $1', [sid]);
  const row = r && r.rows[0];
  return { code: row ? row.code : null, uses: row ? Number(row.uses) : 0 };
}

async function ensureInvite(sid, code) {
  if (!ok) return { code, uses: 0 };
  await q('insert into invites(code, sid) values ($1,$2) on conflict (code) do nothing', [code, sid]);
  const r = await q('select code, uses from invites where code = $1', [code]);
  return r && r.rows[0] ? { code: r.rows[0].code, uses: Number(r.rows[0].uses) } : { code, uses: 0 };
}

async function bumpInvite(code) {
  if (!ok) return null;
  const r = await q('update invites set uses = uses + 1 where code = $1 returning uses', [code]);
  return r && r.rows[0] ? Number(r.rows[0].uses) : null;
}

async function setCommunityCover(id, sid, cover) {
  if (!ok) { const c = memRoomsLocal.get(id); if (c) c.cover = cover; return Boolean(c); }
  const r = await q('update communities set cover = $3 where id = $1 and owner = $2', [id, sid, cover]);
  return Boolean(r && r.rowCount);
}

async function createTicket(sid, subject, body) {
  if (!ok) { const row = { id: mem.tickets.length + 1, sid, subject, body }; mem.tickets.push(row); return row; }
  const r = await q('insert into help_tickets(sid, subject, body) values ($1,$2,$3) returning id',
    [sid, String(subject || '').slice(0, 200), String(body || '').slice(0, 2000)]);
  return r ? r.rows[0] : null;
}

module.exports = { saveUserPushSub, listUserPushSubs, removeUserPushSub, bindDevice, adoptProfile, getPublicProfile, setProfileMedia, listDeletedPosts, restorePost, analyticsSummary, moderationLog, listTickets, allTickets, inviteStats, ensureInvite, bumpInvite, setCommunityCover, createPost, listPosts, deletePost, toggleLike, addComment, listComments, toggleSave, addNotification, listNotifications, unreadCount, markNotifications, deleteNotification, addPoints, totalPoints, leaderboard, userBadges, grantBadges, createEvent, listEvents, toggleEventMember, searchAll, logModeration, createTicket, saveSessionToken, getSessionByToken, addBlock, listBlocks, addReport, saveMedia, getMedia, dmAdd, dmList, dmHistory, dmMarkRead, dmHide, setVoiceHost, getVoiceHost, clearVoiceHost, getSetting, setSetting, savePushSub, listPushSubs, removePushSub, init, totals, trackVisitor, trackMatch, trackMessage, trackReport, trackBan, trackUnban, getProfile, saveProfile,
  listCommunities, createCommunity, communityExists, requestJoin, listRequests, approveRequest, communityInfo, joinCommunity, leaveCommunity, addCommunityMessage, communityMessages,
  recentCommunityMessages, deleteCommunityMessage, hideCommunityMessage, deleteCommunityMessageForAll, isReady: () => ok };
