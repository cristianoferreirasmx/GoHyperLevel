import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = process.cwd();
const testRoot = join(root, 'tests');
const vitestCli = join(root, 'node_modules', 'vitest', 'vitest.mjs');
const [shardArg = '1/1'] = process.argv.slice(2);
const [shardText, totalText] = shardArg.split('/');
const shard = Number(shardText);
const total = Number(totalText);
const batchSize = 2;
const batchTimeoutMs = 180_000;

if (!existsSync(testRoot) || !existsSync(vitestCli)) {
  console.error('Test runner could not find tests/ or node_modules/vitest/vitest.mjs.');
  process.exit(2);
}
if (!Number.isInteger(shard) || !Number.isInteger(total) || total < 1 || shard < 1 || shard > total) {
  console.error('Usage: node scripts/test-shard.mjs <shard>/<total>, for example 3/12.');
  process.exit(2);
}

function collect(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return collect(full);
    return entry.isFile() && entry.name.endsWith('.test.ts')
      ? [relative(root, full).split(sep).join('/')]
      : [];
  });
}

function runBatch(files, label) {
  return new Promise((resolve) => {
    let settled = false;
    let timedOut = false;
    let killTimer;
    const detached = process.platform !== 'win32';
    const child = spawn(process.execPath, [vitestCli, 'run', ...files], {
      cwd: root,
      env: process.env,
      stdio: 'inherit',
      detached,
    });
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (killTimer) clearTimeout(killTimer);
      resolve(result);
    };
    const killGroup = (signal) => {
      if (!child.pid) return;
      try {
        process.kill(detached ? -child.pid : child.pid, signal);
      } catch (error) {
        console.error(`Could not send ${signal} to ${label}:`, error);
      }
    };
    const timeout = setTimeout(() => {
      timedOut = true;
      console.error(`\n${label} timed out after ${batchTimeoutMs}ms; terminating its process group.`);
      killGroup('SIGTERM');
      killTimer = setTimeout(() => {
        killGroup('SIGKILL');
        setTimeout(() => finish({ code: 124, timedOut: true, signal: 'SIGKILL' }), 10_000);
      }, 5000);
    }, batchTimeoutMs);

    child.once('error', (error) => finish({ code: 1, error, timedOut }));
    child.once('exit', (code, signal) => finish({ code: timedOut ? 124 : (code ?? 1), signal, timedOut }));
  });
}

const all = collect(testRoot).sort();
const selected = all.filter((_, index) => index % total === shard - 1);
if (!selected.length) {
  console.error(`No tests assigned to shard ${shard}/${total} (found ${all.length} total).`);
  process.exit(2);
}

const initialBatches = [];
for (let i = 0; i < selected.length; i += batchSize) initialBatches.push(selected.slice(i, i + batchSize));
console.log(`CI shard ${shard}/${total}: ${selected.length}/${all.length} test files in ${initialBatches.length} bounded batches of up to ${batchSize}; failed batches are split to isolate the file.`);

const failures = [];
async function runIsolated(files, label) {
  console.log(`\n--- ${label}: ${files.join(', ')} ---`);
  const result = await runBatch(files, label);
  if (result.code === 0) return;
  if (files.length === 1) {
    failures.push(files[0]);
    console.error(`FAILED individual test file ${files[0]} (status=${result.code}, signal=${result.signal ?? 'none'}).`, result.error ?? '');
    return;
  }
  const mid = Math.ceil(files.length / 2);
  console.error(`\n${label} failed (status=${result.code}); isolating the two halves to identify the culprit.`);
  await runIsolated(files.slice(0, mid), `${label}.A`);
  await runIsolated(files.slice(mid), `${label}.B`);
}

for (let index = 0; index < initialBatches.length; index += 1) {
  await runIsolated(initialBatches[index], `Batch ${index + 1}/${initialBatches.length}`);
}
console.log(`\nShard ${shard}/${total}: ${selected.length} files; ${failures.length} individual file(s) failed.`);
if (failures.length) console.error('Failed files:', failures.join(', '));
process.exitCode = failures.length ? 1 : 0;
