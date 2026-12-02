// Performance numbers shared by the review page and the weekly report.
import { read } from './store.mjs';

const latest = (item, day) => item.checks.filter((c) => c.day === day).at(-1);

function group(items, key) {
  const out = {};
  for (const i of items) {
    const k = i[key] || 'unknown';
    const g = (out[k] ||= { drafted: 0, approved: 0, skipped: 0, posted: 0, upvotes: 0, replies: 0, leads: 0 });
    g.drafted++;
    if (['approved', 'posted'].includes(i.status)) g.approved++;
    if (i.status === 'skipped') g.skipped++;
    if (i.status === 'posted') {
      g.posted++;
      const c = i.checks.at(-1);
      if (c) { g.upvotes += c.upvotes || 0; g.replies += c.replies || 0; }
    }
    if (i.lead) g.leads++;
  }
  return Object.entries(out).map(([name, g]) => ({ name, ...g })).sort((a, b) => b.leads - a.leads || b.replies - a.replies || b.posted - a.posted);
}

export function stats() {
  const items = read('items');
  const runs = read('runs');
  const queries = read('queries');
  const posted = items.filter((i) => i.status === 'posted');
  const avg = (arr) => (arr.length ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : null);
  const at = (day) => posted.map((i) => latest(i, day)).filter(Boolean);
  const reviewed = items.filter((i) => i.status !== 'draft');
  return {
    totals: {
      runs: runs.length,
      threadsChecked: Object.keys(read('seen')).length,
      drafted: items.length,
      waiting: items.filter((i) => i.status === 'draft').length,
      approved: items.filter((i) => i.status === 'approved').length,
      skipped: items.filter((i) => i.status === 'skipped').length,
      posted: posted.length,
      approvalRate: reviewed.length ? Math.round((reviewed.filter((i) => i.status !== 'skipped').length / reviewed.length) * 100) : null,
      editedBeforePosting: posted.filter((i) => i.finalText && i.finalText !== i.draft).length,
      removed: posted.filter((i) => i.checks.some((c) => c.removed)).length,
      leads: items.filter((i) => i.lead).length,
      avgUpvotes7d: avg(at(7).map((c) => c.upvotes)),
      avgReplies7d: avg(at(7).map((c) => c.replies)),
      avgUpvotes30d: avg(at(30).map((c) => c.upvotes)),
      avgReplies30d: avg(at(30).map((c) => c.replies)),
    },
    byIndustry: group(items, 'industry'),
    byService: group(items, 'service'),
    bySubreddit: group(items, 'subreddit'),
    byMarket: group(items, 'market'),
    topQueries: Object.entries(queries)
      .map(([query, s]) => ({ query, ...s }))
      .sort((a, b) => b.qualified - a.qualified || b.found - a.found)
      .slice(0, 15),
    recentRuns: runs.slice(-10).reverse(),
  };
}
