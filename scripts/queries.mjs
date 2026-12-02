#!/usr/bin/env node
// Picks today's Reddit search queries from the profile.
// Queries never used come first, then the ones that found qualified threads most often,
// then the ones used longest ago.
//
//   node scripts/queries.mjs            today's queries (config.queriesPerRun)
//   node scripts/queries.mjs --list     every query it can generate
import { config, profile, read } from '../lib/store.mjs';

// How people describe each industry on Reddit.
const INDUSTRY_TERMS = {
  'law-firms': ['law firm', 'attorney', 'solicitors'],
  accountants: ['accounting firm', 'CPA firm', 'bookkeeping business'],
  'financial-advisors': ['financial advisor', 'RIA', 'wealth management firm'],
  'msp-it': ['MSP', 'IT services company'],
  dental: ['dental practice', 'dentist office'],
  'med-spas': ['med spa', 'aesthetics clinic'],
  'home-services': ['HVAC company', 'plumbing business', 'cleaning business', 'landscaping business'],
  'cnc-machine-shops': ['machine shop', 'CNC shop'],
  'metal-fabrication': ['metal fabrication shop', 'welding fabrication business'],
  'forklift-dealers': ['forklift dealer', 'equipment rental business'],
  'fire-protection': ['fire protection company', 'fire sprinkler contractor'],
  'commercial-roofing': ['commercial roofing company', 'roofing company'],
  'industrial-testing': ['NDT company', 'testing lab'],
  'elder-law': ['elder law firm'],
  'estate-planning': ['estate planning attorney', 'estate planning practice'],
  'home-care': ['home care agency', 'home health agency'],
};

// How people ask for each service.
const SERVICE_TERMS = {
  seo: ['SEO agency', 'SEO company', 'SEO freelancer'],
  ppc: ['Google Ads agency', 'PPC agency', 'Google Ads freelancer'],
  'email-marketing': ['email marketing agency', 'email marketing help'],
  'aeo-geo': ['show up in ChatGPT', 'AI search optimization'],
  'web-development': ['website designer', 'web developer'],
  'saas-development': ['SaaS developer', 'build an MVP'],
  automation: ['marketing automation', 'automate lead follow up'],
};

const GENERIC = ['marketing agency for my', 'recommend a marketer for', 'looking for marketing help'];

export function allQueries() {
  const p = profile();
  const out = [];
  for (const ind of p.industries) {
    const iTerms = INDUSTRY_TERMS[ind.key] || [ind.name];
    for (const svc of p.services) {
      const sTerms = SERVICE_TERMS[svc.key] || [svc.name];
      // One pairing per industry term, rotating service phrasing, keeps the list varied but finite.
      iTerms.forEach((iTerm, n) => out.push({ query: `${sTerms[n % sTerms.length]} for ${iTerm}`, industry: ind.key, service: svc.key }));
    }
    for (const g of GENERIC) out.push({ query: `${g} ${iTerms[0]}`, industry: ind.key, service: null });
  }
  return out;
}

function pick(n) {
  const stats = read('queries');
  const scored = allQueries().map((q) => {
    const s = stats[q.query];
    if (!s) return { ...q, rank: [0, 0, 0] };
    const yieldRate = s.uses ? s.qualified / s.uses : 0;
    return { ...q, rank: [1, -yieldRate, new Date(s.lastUsed).getTime()] };
  });
  scored.sort((a, b) => a.rank[0] - b.rank[0] || a.rank[1] - b.rank[1] || a.rank[2] - b.rank[2] || Math.random() - 0.5);
  // Spread the day's queries across industries instead of spending them all on one.
  const chosen = [];
  const perIndustry = {};
  for (const q of scored) {
    if (chosen.length >= n) break;
    if ((perIndustry[q.industry] || 0) >= 2) continue;
    perIndustry[q.industry] = (perIndustry[q.industry] || 0) + 1;
    chosen.push(q);
  }
  return chosen.map(({ rank, ...q }) => q);
}

if (process.argv[1]?.endsWith('queries.mjs')) {
  const list = process.argv.includes('--list') ? allQueries() : pick(config.queriesPerRun);
  console.log(JSON.stringify(list, null, 1));
}
