#!/usr/bin/env node
// Generates web/version.json  ->  version = <VERSION file>.<build>, build = number of commits (= development iterations).
// Run automatically by Vercel on every deploy (vercel.json buildCommand) and by .githooks/pre-commit (with --next).
//   build count sources, in order:  git rev-list --count HEAD (full history)  ->  GitHub API (public repo)  ->  previous version.json
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'web', 'version.json');
const next = process.argv.includes('--next');          // pre-commit: the commit being created counts too
const sh = (c) => { try { return execSync(c, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };
const prev = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : {};
const major = (existsSync(join(root, 'VERSION')) ? readFileSync(join(root, 'VERSION'), 'utf8').trim() : '1.0') || '1.0';

let build = 0, source = '';
if (sh('git rev-parse --is-shallow-repository') === 'false') { build = parseInt(sh('git rev-list --count HEAD'), 10) || 0; source = 'git'; }
if (!build && process.env.VERCEL_GIT_REPO_OWNER) {
  try {
    const url = `https://api.github.com/repos/${process.env.VERCEL_GIT_REPO_OWNER}/${process.env.VERCEL_GIT_REPO_SLUG}/commits?sha=${process.env.VERCEL_GIT_COMMIT_REF || 'main'}&per_page=1`;
    const r = await fetch(url, { headers: { 'User-Agent': 'version-script' }, signal: AbortSignal.timeout(8000) });
    const link = r.headers.get('link') || '';
    const m = link.match(/[?&]page=(\d+)>; rel="last"/);
    build = m ? parseInt(m[1], 10) : (await r.json()).length; source = 'github-api';
  } catch { /* fall through */ }
}
if (!build) { build = prev.build || 1; source = 'previous'; }
if (next && source === 'git') build += 1;

const sha = process.env.VERCEL_GIT_COMMIT_SHA || sh('git rev-parse HEAD') || prev.sha || '';
const msg = (process.env.VERCEL_GIT_COMMIT_MESSAGE || sh('git log -1 --pretty=%s') || prev.message || '').split('\n')[0];
const info = {
  version: `${major}.${build}`, major, build, iterations: build, sha: next ? (prev.sha || sha) : sha,
  branch: process.env.VERCEL_GIT_COMMIT_REF || sh('git rev-parse --abbrev-ref HEAD') || 'main',
  message: next ? 'pending commit' : msg, date: new Date().toISOString(), source,
};
writeFileSync(out, JSON.stringify(info, null, 2) + '\n');
console.log(`[version] v${info.version} · iteration #${build} (${source})`);
