#!/usr/bin/env node
/**
 * pr-list.mjs — list open PRs into the base branch, with the ticket id parsed from
 * each branch name (agent/<TICKET-ID>-<slug>). Used by /review to assign one agent per PR.
 *
 * Shells out to `gh` (must be authenticated). Emits JSON to stdout.
 * MULTI-REPO: run this with cwd set to the target repo so `gh` uses that repo's remote, e.g.
 *   cd new-ui && node ../agent-autonomy/scripts/pr-list.mjs --base dev
 * Usage: node agent-autonomy/scripts/pr-list.mjs [--base <branch>] [--repo <name>]
 * Output: { base, repo, count, prs: [{ number, title, url, branch, ticket, ciState, mergeable }] }
 *   ciState — SUCCESS | FAILURE | PENDING | NONE (rolled up from status checks)
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);
function arg(flag, fallback) {
  const i = process.argv.indexOf(flag);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const BASE = arg('--base', 'dev');
const REPO = arg('--repo', null); // optional label, echoed back so /review can tag PRs

function ticketFromBranch(branch) {
  const m = /^agent\/([A-Z0-9]+-\d+)-/i.exec(branch || '');
  return m ? m[1].toUpperCase() : null;
}
function rollupCi(rollup) {
  if (!Array.isArray(rollup) || rollup.length === 0) return 'NONE';
  let pending = false;
  for (const c of rollup) {
    const status = c.status || c.state;
    const conclusion = c.conclusion || c.state;
    if (status && status !== 'COMPLETED') pending = true;
    if (conclusion === 'FAILURE' || conclusion === 'ERROR' || conclusion === 'CANCELLED') return 'FAILURE';
  }
  return pending ? 'PENDING' : 'SUCCESS';
}
try {
  const { stdout } = await exec('gh', [
    'pr', 'list', '--base', BASE, '--state', 'open',
    '--json', 'number,title,url,headRefName,mergeable,statusCheckRollup', '--limit', '50',
  ]);
  const raw = JSON.parse(stdout || '[]');
  const prs = raw.map((p) => ({
    number: p.number, title: p.title, url: p.url, branch: p.headRefName,
    ticket: ticketFromBranch(p.headRefName), ciState: rollupCi(p.statusCheckRollup),
    mergeable: p.mergeable, // MERGEABLE | CONFLICTING | UNKNOWN
  }));
  process.stdout.write(JSON.stringify({ base: BASE, repo: REPO, count: prs.length, prs }, null, 2) + '\n');
} catch (err) {
  console.error(`pr-list failed (is gh authenticated, and is cwd the right repo?): ${String(err.message || err)}`);
  process.exit(1);
}
