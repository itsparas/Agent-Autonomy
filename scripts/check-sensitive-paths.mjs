#!/usr/bin/env node
/**
 * check-sensitive-paths.mjs — the auto-merge guard.
 * Reads newline-separated changed paths on stdin (e.g. `git diff --name-only <base>...HEAD`):
 *   0 → no DO-NOT-TOUCH paths touched → safe to auto-merge on green CI
 *   1 → at least one sensitive path touched → wait for a human (prints which)
 *   2 → guard could not run (missing/bad config) → callers MUST treat like exit 1
 *
 * MULTI-REPO: pass --config <file> to select the right per-repo pattern file (paths are
 * resolved relative to the current working directory). With no --config, falls back to
 * agent-autonomy/sensitive-paths.json next to this script (single-repo mode).
 *   git diff --name-only origin/dev...HEAD \
 *     | node agent-autonomy/scripts/check-sensitive-paths.mjs --config agent-autonomy/sensitive-paths.backend.json
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
function arg(flag, fallback) {
  const i = process.argv.indexOf(flag);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const configArg = arg('--config', null);
const configPath = configArg
  ? path.resolve(process.cwd(), configArg)
  : path.resolve(here, '..', 'sensitive-paths.json'); // single-repo fallback

let SENSITIVE;
try {
  const raw = JSON.parse(await readFile(configPath, 'utf8'));
  if (!raw || !Array.isArray(raw.patterns) || raw.patterns.length === 0) {
    throw new Error('"patterns" must be a non-empty array');
  }
  SENSITIVE = raw.patterns.map((p, i) => {
    if (!p || typeof p.re !== 'string' || typeof p.label !== 'string') {
      throw new Error(`patterns[${i}] must have string "label" and "re"`);
    }
    try { return { label: p.label, re: new RegExp(p.re) }; }
    catch (e) { throw new Error(`patterns[${i}] ("${p.label}") invalid regex: ${e.message}`); }
  });
} catch (err) {
  console.error(`GUARD FAILED — could not load ${configPath}: ${err.message}`);
  console.error('Exit 2: do NOT auto-merge. Fix the config (non-empty "patterns" of {label, re}).');
  process.exit(2);
}
const input = await new Promise((resolve) => {
  let buf = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (d) => (buf += d));
  process.stdin.on('end', () => resolve(buf));
});
function normalizePath(p) {
  let s = p.trim();
  if (s.startsWith('"') && s.endsWith('"')) s = s.slice(1, -1);
  s = s.replace(/^\.\//, '');
  return s;
}
const files = input.split('\n').map((s) => s.trim()).filter(Boolean).map(normalizePath);
const hits = [];
for (const f of files) for (const rule of SENSITIVE) if (rule.re.test(f)) hits.push({ file: f, label: rule.label });
if (hits.length > 0) {
  console.error('BLOCKED: PR touches DO-NOT-TOUCH paths — must be merged by a human:');
  for (const h of hits) console.error(`  - ${h.file}  (${h.label})`);
  process.exit(1);
}
console.log(`OK: ${files.length} changed file(s), none sensitive — eligible for auto-merge on green CI.`);
process.exit(0);
