// Shared paths, config and JSON storage for reply-scout.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const p = (...parts) => path.join(ROOT, ...parts);

export const config = JSON.parse(fs.readFileSync(p('config.json'), 'utf8'));
export const profile = () => JSON.parse(fs.readFileSync(p(config.profile), 'utf8'));

const DEFAULTS = { items: [], seen: {}, runs: [], queries: {} };

export function read(name) {
  const file = p('data', `${name}.json`);
  if (!fs.existsSync(file)) return structuredClone(DEFAULTS[name]);
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

// Write atomically so the review server and a run never leave half-written files.
export function write(name, value) {
  const file = p('data', `${name}.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n');
  fs.renameSync(tmp, file);
}

export const now = () => new Date().toISOString();
export const daysSince = (iso) => (Date.now() - new Date(iso).getTime()) / 86_400_000;
