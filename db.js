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
  const r = await q(`select c.id, c.name, c.description, c.icon, c.owner,
      (select count(*) from community_members m where m.community = c.id) as members,
      exists(select 1 from community_members m where m.community = c.id and m.sid = $1) as joined
    from communities c order by c.id`, [sid || '']);
  return r ? r.rows : null;
}
async function createCommunity(id, name, description, icon, ownerSid) {
  const r = await q(`insert into communities(id, name, description, icon, owner) values ($1,$2,$3,$4,$5)
     on conflict (id) do nothing returning id`, [id, name, description || '', icon || '💬', ownerSid || null]);
  return Boolean(r && r.rows && r.rows.length);
}

async function communityExists(id) {
  const r = await q('select 1 from communities where id = $1', [id]);
  return Boolean(r && r.rows && r.rows.length);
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
  const r = await q('select username, bio, interests, avatar, privacy from profiles where sid=$1', [sid]);
  return r && r.rows[0] ? r.rows[0] : null;
}
async function saveProfile(sid, p) {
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

module.exports = { saveSessionToken, getSessionByToken, addBlock, listBlocks, addReport, saveMedia, getMedia, dmAdd, dmList, dmHistory, dmMarkRead, dmHide, setVoiceHost, getVoiceHost, clearVoiceHost, getSetting, setSetting, savePushSub, listPushSubs, removePushSub, init, totals, trackVisitor, trackMatch, trackMessage, trackReport, trackBan, trackUnban, getProfile, saveProfile,
  listCommunities, createCommunity, communityExists, joinCommunity, leaveCommunity, addCommunityMessage, communityMessages,
  recentCommunityMessages, deleteCommunityMessage, hideCommunityMessage, deleteCommunityMessageForAll, isReady: () => ok };
