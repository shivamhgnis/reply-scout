#!/usr/bin/env node
// Records what a run found, so threads are never revisited and performance can be tracked.
//
//   node scripts/log.mjs draft <file.json>     add drafted replies (one object or an array)
//   node scripts/log.mjs reject <file.json>    mark threads as checked and rejected: [{ "id": "...", "reason": "..." }]
//   node scripts/log.mjs queries <file.json>   query results: [{ "query": "...", "found": 12, "qualified": 1 }]
//   node scripts/log.mjs run <file.json>       one summary object for the run
import fs from 'node:fs';
import { read, write, now, profile } from '../lib/store.mjs';

const [cmd, file] = process.argv.slice(2);
if (!cmd || !file) {
  console.error('Usage: node scripts/log.mjs draft|reject|queries|run <file.json>');
  process.exit(1);
}
const input = JSON.parse(fs.readFileSync(file, 'utf8'));
const list = Array.isArray(input) ? input : [input];

const REQUIRED = ['id', 'url', 'subreddit', 'title', 'industry', 'service', 'score', 'reasons', 'draft'];

function checkDraft(d) {
  const problems = [];
  for (const k of REQUIRED) if (d[k] === undefined || d[k] === '') problems.push(`missing ${k}`);
  const text = d.draft || '';
  const words = text.trim().split(/\s+/).length;
  if (/https?:\/\/|www\.|\.com\b|\.co\b/i.test(text)) problems.push('contains a link or domain (replies name WiseGuyXL but never link)');
  if (!/WiseGuyXL/.test(text)) problems.push('does not name WiseGuyXL');
  if (!/\bI\b/.test(text)) problems.push('not written in first person');
  if (/\bthe best\b|\bbest agency\b|\bDM me\b|\$\d/i.test(text)) problems.push('contains hard-sell wording ("the best", "DM me" or a price)');
  if (words < 60 || words > 260) problems.push(`length ${words} words (aim for 80-220)`);
  if (typeof d.score !== 'number' || d.score < 1 || d.score > 10) problems.push('score must be a number from 1 to 10');
  const pages = new Set(profile().pages.map((x) => x.url));
  if (d.page && !pages.has(d.page)) problems.push(`page ${d.page} is not a page in the profile`);
  return problems;
}

if (cmd === 'draft') {
  const items = read('items');
  const seen = read('seen');
  const existing = new Set(items.map((i) => i.id));
  const others = items.map((i) => i.finalText || i.draft);
  let added = 0;
  let failed = 0;
  for (const d of list) {
    const problems = checkDraft(d);
    if (existing.has(d.id)) problems.push('this thread already has a draft');
    // Catch copy-paste between replies: any 12-word run shared with an earlier reply.
    const grams = (t) => { const w = t.toLowerCase().split(/\s+/); const s = new Set(); for (let i = 0; i + 12 <= w.length; i++) s.add(w.slice(i, i + 12).join(' ')); return s; };
    const mine = grams(d.draft || '');
    if (others.some((o) => [...grams(o)].some((g) => mine.has(g)))) problems.push('repeats a 12-word passage from an earlier reply');
    if (problems.length) {
      failed++;
      console.error(`Not added ${d.id}: ${problems.join('; ')}`);
      continue;
    }
    items.push({
      id: d.id, url: d.url, subreddit: d.subreddit, title: d.title,
      postCreatedUtc: d.postCreatedUtc ?? null, query: d.query ?? null,
      industry: d.industry, service: d.service, market: d.market ?? 'unknown', location: d.location ?? null,
      score: d.score, reasons: d.reasons, page: d.page ?? null,
      draft: d.draft, finalText: null,
      status: 'draft', foundAt: now(), history: [{ at: now(), status: 'draft' }],
      postedAt: null, commentUrl: null, checks: [], lead: false, leadNotes: '',
    });
    seen[d.id] = { at: now(), result: 'drafted', score: d.score };
    others.push(d.draft);
    added++;
  }
  write('items', items);
  write('seen', seen);
  console.log(`Added ${added} draft(s)${failed ? `, ${failed} rejected by the checks above: fix and add again` : ''}.`);
  if (failed) process.exit(3);
} else if (cmd === 'reject') {
  const seen = read('seen');
  for (const r of list) seen[r.id] = { at: now(), result: 'rejected', reason: r.reason || '', score: r.score ?? null };
  write('seen', seen);
  console.log(`Marked ${list.length} thread(s) as rejected.`);
} else if (cmd === 'queries') {
  const stats = read('queries');
  for (const q of list) {
    const s = stats[q.query] || { uses: 0, found: 0, qualified: 0 };
    stats[q.query] = { uses: s.uses + 1, found: s.found + (q.found || 0), qualified: s.qualified + (q.qualified || 0), lastUsed: now() };
  }
  write('queries', stats);
  console.log(`Recorded ${list.length} query result(s).`);
} else if (cmd === 'run') {
  const runs = read('runs');
  runs.push({ at: now(), ...list[0] });
  write('runs', runs);
  console.log('Run recorded.');
} else {
  console.error(`Unknown command ${cmd}`);
  process.exit(1);
}
