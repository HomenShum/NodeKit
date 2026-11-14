import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.resolve(process.argv[2] || '');
if (process.argv.length !== 3 || existsSync(output)) throw Error('One new output directory is required.');
const remote = process.env.GITHUB_ACTIONS === 'true';
const branch = 'codex/docker-synthetic-compare-20261114';
if (remote && (process.env.GITHUB_REPOSITORY !== 'HomenShum/NodeKit' ||
    process.env.GITHUB_REF !== 'refs/heads/' + branch || process.env.GITHUB_EVENT_NAME !== 'workflow_dispatch' ||
    process.env.RUNNER_ENVIRONMENT !== 'github-hosted' || process.env.GITHUB_RUN_ATTEMPT !== '1')) {
  throw Error('Only the approved branch, first manual attempt and GitHub-hosted runner are eligible.');
}
mkdirSync(output, { recursive: true });
const start = performance.now();
const image = 'node@sha256:6c74791e557ce11fc957704f6d4fe134a7bc8d6f5ca4403205b2966bd488f6b3';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const name = remote ? 'nodekit-comparison-' + process.env.GITHUB_RUN_ID : 'nodekit-comparison-' + Date.now();
const docker = 'docker';
const prefix = process.platform === 'win32' ? ['--context', 'desktop-linux'] : [];
const receipt = {
  schema: 'nodekit.container-comparison/v1', startedAtUtc: new Date().toISOString(), mode: remote ? 'github-hosted' : 'local-windows-wsl',
  sourceBase: 'bd8844df96c2ced3b4583f601ef87414891ece14', image, name, steps: [],
  runner: {hostNode: process.version, platform: process.platform, arch: process.arch, cpuCount: os.cpus().length, memoryBytes: os.totalmem(),
    runId: remote ? process.env.GITHUB_RUN_ID : null, sha: remote ? process.env.GITHUB_SHA : null,
    imageOs: remote ? process.env.ImageOS : null, imageVersion: remote ? process.env.ImageVersion : null},
  limits: {cpu: 1, memoryMiB: 128, pids: 32, tmpfsMiB: 16, network: 'none', readonly: true, user: '1000:1000', wallMs: 60000},
  setup: {dependencyInstallMs: 0, buildMs: 0, reason: 'Existing plain JavaScript test; no install or build required.'},
  operations: {modelCalls: 0, providerRetries: 0, containerTestRuns: 0, artifactUploads: 0},
};
function run(label, program, args, timeout = 12000) {
  const began = performance.now(), startedAtUtc = new Date().toISOString();
  const result = spawnSync(program, args, {cwd: root, shell: false, windowsHide: true, encoding: 'utf8', timeout, maxBuffer: 2 * 1024 * 1024});
  const step = {label, startedAtUtc, elapsedMs: performance.now() - began, exitCode: result.status,
    errorCode: result.error?.code || null, stdout: result.stdout?.trim() || '', stderr: result.stderr?.trim() || ''};
  receipt.steps.push(step); return step;
}
try {
  receipt.inputs = ['test/workspace-reference-index.test.mjs','src/lib/workspace-reference-index.mjs','scripts/container-comparison-measure.mjs','scripts/container-comparison.mjs']
    .map(file => ({file, sha256: hash(readFileSync(path.join(root, file)))}));
  let inspect = run('image-before', docker, [...prefix, 'image', 'inspect', '--format', '{{json .}}', image]);
  receipt.imageAlreadyPresent = inspect.exitCode === 0;
  if (inspect.exitCode !== 0) {
    if (!remote) throw Error('Local pinned image unavailable; no pull authorized for this local baseline.');
    const pull = run('pull-pinned-image', docker, ['pull', '--platform', 'linux/amd64', image], 300000);
    if (pull.exitCode !== 0) throw Error('Pinned image pull failed; no fallback.');
    inspect = run('image-after-pull', docker, ['image','inspect','--format','{{json .}}',image]);
  }
  if (inspect.exitCode !== 0) throw Error('Image identity unavailable.');
  const meta = JSON.parse(inspect.stdout);
  receipt.imageIdentity = {id: meta.Id, repoDigests: meta.RepoDigests, os: meta.Os, architecture: meta.Architecture, sizeBytes: meta.Size};
  inspect.stdout = JSON.stringify(receipt.imageIdentity);
  if (meta.Os !== 'linux' || meta.Architecture !== 'amd64' || !meta.RepoDigests.includes(image)) throw Error('Pinned image platform or digest mismatch.');
  const args = [...prefix, 'run','--rm','--pull=never','--platform','linux/amd64','--name',name,'--label','codex.task=nodekit-container-comparison',
    '--network','none','--read-only','--memory','128m','--memory-swap','128m','--cpus','1','--pids-limit','32',
    '--cap-drop','ALL','--security-opt','no-new-privileges','--user','1000:1000',
    '--tmpfs','/tmp:rw,nosuid,nodev,noexec,size=16m,mode=1777',
    '--mount','type=bind,source='+root+',target=/proof,readonly','--workdir','/proof','--entrypoint','node',image,'/proof/scripts/container-comparison-measure.mjs'];
  receipt.operations.containerTestRuns = 1;
  const test = run('container-acceptance', docker, args, 60000);
  if (test.errorCode) {receipt.uncertainContainerState = true; throw Error('Container client did not finish; inspect the named task container before cleanup.');}
  const match = test.stdout.match(/^CONTAINER_MEASUREMENT=(.*)$/m);
  if (match) receipt.measurement = JSON.parse(match[1]);
  if (test.exitCode !== 0 || !/^# pass 5$/m.test(test.stdout) || !/^# fail 0$/m.test(test.stdout) || !receipt.measurement) throw Error('Five-test acceptance failed or measurement missing.');
  if (!receipt.measurement.inputs.every(f => receipt.inputs.some(g => f.file === g.file && f.sha256 === g.sha256))) throw Error('Container inputs differ.');
  const remaining = run('test-container-removal', docker, [...prefix,'ps','-a','--filter','name=^/'+name+'$','--format','{{.Names}}']);
  if (remaining.exitCode !== 0 || remaining.stdout) throw Error('Task container cleanup not confirmed.');
  receipt.status = 'PASS_SYNTHETIC_ACCEPTANCE';
} catch (error) {
  receipt.status = 'FAILED_OR_BLOCKED'; receipt.error = error.message; process.exitCode = 1;
} finally {
  receipt.elapsedMs = performance.now() - start; receipt.completedAtUtc = new Date().toISOString();
  const bytes = JSON.stringify(receipt, null, 2) + '\n';
  writeFileSync(path.join(output,'receipt.json'), bytes, {flag: 'wx'});
  const digest = hash(bytes);
  console.log('COMPARISON_RECEIPT_BASE64=' + Buffer.from(bytes).toString('base64'));
  console.log('COMPARISON_RECEIPT_SHA256=' + digest);
  console.log(JSON.stringify({status: receipt.status, elapsedMs: receipt.elapsedMs, testMs: receipt.measurement?.elapsedMs, receiptSha256: digest, output}));
  if (remote) appendFileSync(process.env.GITHUB_STEP_SUMMARY,
    `Synthetic workspace-index comparison: **${receipt.status}**. Receipt SHA-256: \`${digest}\`. Full receipt is in the job log. No model/API calls or artifact/cache uploads.\n`);
}
