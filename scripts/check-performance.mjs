#!/usr/bin/env node
// Checks posted replies on Reddit at the days in config.performanceCheckDays (7 and 30):
// upvotes, reply count and whether the comment was removed.
//   node scripts/check-performance.mjs          only checks that are due
//   node scripts/check-performance.mjs --now    check every posted reply now (recorded as day 0)
import { execFileSync } from 'node:child_process';
import { config, read, write, now, daysSince, p } from '../lib/store.mjs';

const force = process.argv.includes('--now');
const items = read('items');
let checked = 0;
let missingUrl = 0;
for (const item of items.filter((i) => i.status === 'posted')) {
  if (!item.commentUrl) { missingUrl++; continue; }
  const age = daysSince(item.postedAt);
  const due = force ? [0] : config.performanceCheckDays.filter((d) => age >= d && !item.checks.some((c) => c.day === d));
  if (!due.length) continue;
  const out = execFileSync(process.execPath, [p('scripts', 'reddit.mjs'), 'comment', item.commentUrl], { encoding: 'utf8' });
  const r = JSON.parse(out);
  for (const day of due) item.checks.push({ day, at: now(), upvotes: r.upvotes ?? null, replies: r.replies ?? null, removed: r.found ? r.removed : true });
  checked++;
}
write('items', items);
console.log(`Checked ${checked} posted repl${checked === 1 ? 'y' : 'ies'}.${missingUrl ? ` ${missingUrl} posted repl${missingUrl === 1 ? 'y has' : 'ies have'} no comment link yet, so can't be tracked.` : ''}`);
