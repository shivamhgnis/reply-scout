#!/usr/bin/env node
// Read-only Reddit reader. It never logs in, posts, comments or votes.
//
//   node scripts/reddit.mjs search "<query>" [--all]   posts matching a query, filtered to the thread-age window
//   node scripts/reddit.mjs thread <post url or id>   post text, flags and top comments
//   node scripts/reddit.mjs rules <subreddit>         subreddit rules and size
//   node scripts/reddit.mjs comment <comment url>     score and reply count of one comment
//
// Uses Reddit's public .json pages, one request at a time with a pause between them,
// and caches responses for 12 hours so a re-run doesn't hit Reddit again.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { config, p, read } from '../lib/store.mjs';

const BASE = 'https://www.reddit.com';
const CACHE_DIR = p('.cache', 'reddit');
const CACHE_TTL_MS = 12 * 3600_000;
fs.mkdirSync(CACHE_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clip = (s, n) => (s && s.length > n ? `${s.slice(0, n)}…` : s || '');
const ageDays = (utc) => Math.floor((Date.now() / 1000 - utc) / 86400);

async function pace() {
  const stamp = p('.cache', 'reddit', '_last');
  const last = fs.existsSync(stamp) ? Number(fs.readFileSync(stamp, 'utf8')) : 0;
  const wait = last + config.redditRequestDelayMs - Date.now();
  if (wait > 0) await sleep(wait);
  fs.writeFileSync(stamp, String(Date.now()));
}

async function get(pathAndQuery, { cache = true } = {}) {
  const url = `${BASE}${pathAndQuery}`;
  const key = p('.cache', 'reddit', crypto.createHash('sha1').update(url).digest('hex') + '.json');
  if (cache && fs.existsSync(key) && Date.now() - fs.statSync(key).mtimeMs < CACHE_TTL_MS) {
    return JSON.parse(fs.readFileSync(key, 'utf8'));
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    await pace();
    const res = await fetch(url, { headers: { 'User-Agent': config.userAgent, Accept: 'application/json' }, redirect: 'follow' });
    if (res.status === 429 && attempt === 0) {
      const wait = Number(res.headers.get('retry-after') || res.headers.get('x-ratelimit-reset') || 60);
      console.error(`Rate limited by Reddit; waiting ${wait}s`);
      await sleep(Math.min(wait, 300) * 1000);
      continue;
    }
    const type = res.headers.get('content-type') || '';
    if (!res.ok || !type.includes('json')) {
      console.error(`Reddit refused ${url}: HTTP ${res.status} (${type || 'no content type'}). Stop the run and report this; do not try other ways to reach Reddit.`);
      process.exit(2);
    }
    const body = await res.json();
    if (cache) fs.writeFileSync(key, JSON.stringify(body));
    return body;
  }
  console.error('Still rate limited after waiting. Stop the run and report this.');
  process.exit(2);
}

function postIdFrom(input) {
  const m = String(input).match(/comments\/([a-z0-9]+)/i);
  return m ? m[1] : String(input).replace(/^t3_/, '');
}

function slimPost(d) {
  return {
    id: d.id,
    subreddit: d.subreddit,
    title: d.title,
    text: clip(d.selftext, 600),
    author: d.author,
    ageDays: ageDays(d.created_utc),
    createdUtc: d.created_utc,
    comments: d.num_comments,
    score: d.score,
    url: `${BASE}${d.permalink}`,
    archived: d.archived,
    locked: d.locked,
  };
}

async function search(query, all) {
  const params = new URLSearchParams({ q: query, sort: 'relevance', t: 'all', limit: '100', type: 'link', raw_json: '1' });
  const body = await get(`/search.json?${params}`);
  const { min, max } = config.threadAgeDays;
  const seen = read('seen');
  const dropped = { tooNew: 0, tooOld: 0, archivedOrLocked: 0, alreadySeen: 0, nsfw: 0 };
  const posts = [];
  for (const { data: d } of body.data?.children || []) {
    const age = ageDays(d.created_utc);
    if (!all) {
      if (d.over_18) { dropped.nsfw++; continue; }
      if (age < min) { dropped.tooNew++; continue; }
      if (age > max) { dropped.tooOld++; continue; }
      if (d.archived || d.locked) { dropped.archivedOrLocked++; continue; }
      if (seen[d.id]) { dropped.alreadySeen++; continue; }
    }
    posts.push(slimPost(d));
  }
  return { query, returned: body.data?.children?.length || 0, kept: posts.length, dropped, posts };
}

function flattenComments(children, depth, out, me) {
  for (const c of children || []) {
    if (c.kind !== 't1') continue;
    const d = c.data;
    if (me && d.author?.toLowerCase() === me) out.mine = true;
    if (out.list.length < 25) out.list.push({ depth, author: d.author, score: d.score, text: clip(d.body, 500) });
    if (depth < 1 && d.replies?.data) flattenComments(d.replies.data.children, depth + 1, out, me);
  }
}

async function thread(input) {
  const id = postIdFrom(input);
  const body = await get(`/comments/${id}.json?limit=60&depth=2&sort=top&raw_json=1`);
  const d = body[0].data.children[0].data;
  const me = config.redditUsername?.toLowerCase();
  const out = { list: [], mine: false };
  flattenComments(body[1].data.children, 0, out, me);
  return {
    ...slimPost(d),
    text: clip(d.selftext, 4000),
    flair: d.link_flair_text,
    removed: Boolean(d.removed_by_category),
    canComment: !d.archived && !d.locked && !d.removed_by_category,
    alreadyCommentedByMe: out.mine,
    topComments: out.list,
  };
}

async function rules(sub) {
  const name = sub.replace(/^\/?r\//, '');
  const [r, about] = [await get(`/r/${name}/about/rules.json`), await get(`/r/${name}/about.json`)];
  return {
    subreddit: name,
    subscribers: about.data?.subscribers,
    type: about.data?.subreddit_type,
    description: clip(about.data?.public_description, 400),
    rules: (r.rules || []).map((x) => ({ rule: x.short_name, details: clip(x.description, 400) })),
  };
}

async function comment(url) {
  const clean = url.split('?')[0].replace(/\/$/, '');
  if (!/\/comments\/[a-z0-9]+\/[^/]*\/[a-z0-9]+$/i.test(clean)) {
    console.error('Expected a comment permalink like https://www.reddit.com/r/sub/comments/abc123/title/def456/');
    process.exit(1);
  }
  const body = await get(`${new URL(clean).pathname}.json?limit=100&raw_json=1`, { cache: false });
  const c = body[1]?.data?.children?.[0]?.data;
  if (!c) return { found: false };
  let replies = 0;
  const count = (kids) => { for (const k of kids || []) if (k.kind === 't1') { replies++; count(k.data.replies?.data?.children); } };
  count(c.replies?.data?.children);
  return { found: true, upvotes: c.score, replies, removed: c.body === '[removed]' || c.author === '[deleted]' };
}

const [cmd, arg, flag] = process.argv.slice(2);
const commands = { search: () => search(arg, flag === '--all'), thread: () => thread(arg), rules: () => rules(arg), comment: () => comment(arg) };
if (!commands[cmd] || !arg) {
  console.error('Usage: node scripts/reddit.mjs search "<query>" | thread <url|id> | rules <subreddit> | comment <comment url>');
  process.exit(1);
}
console.log(JSON.stringify(await commands[cmd](), null, 1));
