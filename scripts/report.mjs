#!/usr/bin/env node
// Writes a performance summary to reports/<date>.md and prints it.
import fs from 'node:fs';
import { stats } from '../lib/stats.mjs';
import { p } from '../lib/store.mjs';

const s = stats();
const t = s.totals;
const table = (rows, label) => rows.length
  ? [`| ${label} | Drafted | Approved | Skipped | Posted | Upvotes | Replies | Leads |`, '|---|---|---|---|---|---|---|---|',
     ...rows.map((r) => `| ${r.name} | ${r.drafted} | ${r.approved} | ${r.skipped} | ${r.posted} | ${r.upvotes} | ${r.replies} | ${r.leads} |`)].join('\n')
  : '_Nothing yet._';
const date = new Date().toISOString().slice(0, 10);
const md = `# reply-scout report, ${date}

- Runs: ${t.runs} · Threads checked: ${t.threadsChecked} · Drafts: ${t.drafted} (${t.waiting} waiting for review)
- Approved or posted: ${t.approved + t.posted} · Skipped: ${t.skipped} · Approval rate: ${t.approvalRate ?? '–'}%
- Posted: ${t.posted} (${t.editedBeforePosting} edited first) · Removed by Reddit or mods: ${t.removed}
- Average upvotes / replies after 7 days: ${t.avgUpvotes7d ?? '–'} / ${t.avgReplies7d ?? '–'}; after 30 days: ${t.avgUpvotes30d ?? '–'} / ${t.avgReplies30d ?? '–'}
- Leads: ${t.leads}

## By industry
${table(s.byIndustry, 'Industry')}

## By service
${table(s.byService, 'Service')}

## By subreddit
${table(s.bySubreddit, 'Subreddit')}

## Best search queries
${s.topQueries.length ? ['| Query | Uses | Found | Qualified |', '|---|---|---|---|', ...s.topQueries.map((q) => `| ${q.query} | ${q.uses} | ${q.found} | ${q.qualified} |`)].join('\n') : '_Nothing yet._'}
`;
fs.mkdirSync(p('reports'), { recursive: true });
fs.writeFileSync(p('reports', `${date}.md`), md);
console.log(md);
