// Runs the existing synthetic acceptance unchanged; no provider or network calls.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
const startedAtUtc = new Date().toISOString();
const start = performance.now();
const files = ['test/workspace-reference-index.test.mjs', 'src/lib/workspace-reference-index.mjs'];
const inputs = files.map(file => ({file, sha256: createHash('sha256').update(readFileSync('/proof/' + file)).digest('hex')}));
process.on('exit', code => {
  console.log('CONTAINER_MEASUREMENT=' + JSON.stringify({
    startedAtUtc, completedAtUtc: new Date().toISOString(), elapsedMs: performance.now() - start,
    node: process.version, platform: process.platform, arch: process.arch, exitCode: code,
    resourceUsage: process.resourceUsage(), inputs,
    scope: 'Existing synthetic workspace-reference-index acceptance; no live model or production authorization proof.',
  }));
});
await import('../test/workspace-reference-index.test.mjs');
