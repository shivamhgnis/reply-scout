#!/usr/bin/env node
// Local review page: http://localhost:4321 (only reachable from this computer).
import http from 'node:http';
import fs from 'node:fs';
import { config, read, write, now, p } from '../lib/store.mjs';
import { stats } from '../lib/stats.mjs';

const STATUSES = ['draft', 'approved', 'skipped', 'posted'];
const send = (res, code, body, type = 'application/json') => {
  res.writeHead(code, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store' });
  res.end(type === 'application/json' ? JSON.stringify(body) : body);
};
const readBody = (req) => new Promise((resolve, reject) => {
  let data = '';
  req.on('data', (c) => { data += c; if (data.length > 1e6) reject(new Error('too large')); });
  req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch (e) { reject(e); } });
});

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && url.pathname === '/') return send(res, 200, fs.readFileSync(p('review', 'index.html'), 'utf8'), 'text/html');
    if (req.method === 'GET' && url.pathname === '/api/items') return send(res, 200, read('items'));
    if (req.method === 'GET' && url.pathname === '/api/stats') return send(res, 200, stats());
    const m = url.pathname.match(/^\/api\/items\/([a-z0-9]+)$/i);
    if (req.method === 'POST' && m) {
      // Only same-origin requests from the page may change data.
      if (req.headers.origin && !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(req.headers.origin)) return send(res, 403, { error: 'forbidden' });
      const patch = await readBody(req);
      const items = read('items');
      const item = items.find((i) => i.id === m[1]);
      if (!item) return send(res, 404, { error: 'not found' });
      if (typeof patch.finalText === 'string') item.finalText = patch.finalText.trim() === item.draft.trim() ? null : patch.finalText;
      if (typeof patch.commentUrl === 'string') item.commentUrl = patch.commentUrl.trim() || null;
      if (typeof patch.lead === 'boolean') item.lead = patch.lead;
      if (typeof patch.leadNotes === 'string') item.leadNotes = patch.leadNotes;
      if (patch.status && STATUSES.includes(patch.status) && patch.status !== item.status) {
        item.status = patch.status;
        item.history.push({ at: now(), status: patch.status });
        if (patch.status === 'posted' && !item.postedAt) item.postedAt = now();
      }
      write('items', items);
      return send(res, 200, item);
    }
    send(res, 404, { error: 'not found' });
  } catch (e) {
    send(res, 500, { error: String(e.message || e) });
  }
});

server.listen(config.reviewPort, '127.0.0.1', () => console.log(`Review page: http://localhost:${config.reviewPort}`));
