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
const fileTimeoutMs = 120_000;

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

function runFile(file) {
  return new Promise((resolve) => {
    let timedOut = false;
    let killTimer;
    const detached = process.platform !== 'win32';
    let child;
    try {
      child = spawn(process.execPath, [vitestCli, 'run', file], {
        cwd: root,
        env: process.env,
        stdio: 'inherit',
        detached,
      });
    } catch (error) {
      resolve({ file, code: 1, error });
      return;
    }

    const killGroup = (signal) => {
      if (!child.pid) return;
      try {
        process.kill(detached ? -child.pid : child.pid, signal);
      } catch {}
    };
    const timeout = setTimeout(() => {
      timedOut = true;
      console.error(`\nTimed out after ${fileTimeoutMs}ms: ${file}`);
      killGroup('SIGTERM');
      killTimer = setTimeout(() => killGroup('SIGKILL'), 5000);
    }, fileTimeoutMs);

    child.once('error', (error) => {
      clearTimeout(timeout);
      if (killTimer) clearTimeout(killTimer);
      resolve({ file, code: 1, error });
    });
    child.once('exit', (code, signal) => {
      clearTimeout(timeout);
      if (killTimer) clearTimeout(killTimer);
      resolve({ file, code: timedOut ? 124 : (code ?? 1), signal, timedOut });
    });
  });
}

const all = collect(testRoot).sort();
const selected = all.filter((_, index) => index % total === shard - 1);
if (!selected.length) {
  console.error(`No tests assigned to shard ${shard}/${total} (found ${all.length} total).`);
  process.exit(2);
}

console.log(`CI shard ${shard}/${total}: ${selected.length}/${all.length} files; one fresh Vitest process per file.`);
let failures = 0;
for (let index = 0; index < selected.length; index += 1) {
  const file = selected[index];
  console.log(`\n--- [${index + 1}/${selected.length}] ${file} ---`);
  const result = await runFile(file);
  if (result.code !== 0) {
    failures += 1;
    console.error(`FAILED: ${file} (status=${result.code}, signal=${result.signal ?? 'none'}).`, result.error ?? '');
  }
}
console.log(`\nShard ${shard}/${total}: ${selected.length} files, ${failures} failed.`);
process.exitCode = failures ? 1 : 0;
