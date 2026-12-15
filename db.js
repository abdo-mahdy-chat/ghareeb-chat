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
    create table if not exists profiles(
      sid text primary key,
      username text, bio text, interests text, avatar text, privacy text,
      updated_at timestamptz not null default now()
    );
  `;
  try {
    await pool.query(ddl);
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

module.exports = { init, totals, trackVisitor, trackMatch, trackMessage, trackReport, trackBan, trackUnban, getProfile, saveProfile, isReady: () => ok };
