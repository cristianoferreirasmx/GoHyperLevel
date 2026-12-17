import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = process.cwd();
const testRoot = join(root, 'tests');
const vitestCli = join(root, 'node_modules', 'vitest', 'vitest.mjs');
const [shardArg = '1/1'] = process.argv.slice(2);
const [shardText, totalText] = shardArg.split('/');
const shard = Number(shardText);
const total = Number(totalText);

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

const all = collect(testRoot).sort();
const selected = all.filter((_, index) => index % total === shard - 1);
const batchSize = 5;
const batches = Math.ceil(selected.length / batchSize);
let failures = 0;

console.log(`CI shard ${shard}/${total}: ${selected.length} test files in ${batches} fresh-process batches.`);
for (let offset = 0; offset < selected.length; offset += batchSize) {
  const batch = selected.slice(offset, offset + batchSize);
  console.log(`\n--- Batch ${Math.floor(offset / batchSize) + 1}/${batches} (${batch.length} files) ---`);
  const result = spawnSync(process.execPath, [vitestCli, 'run', ...batch], {
    cwd: root,
    env: process.env,
    stdio: 'inherit',
  });
  if (result.error || result.status !== 0) {
    failures += 1;
    console.error(`Batch failed (status=${result.status}, signal=${result.signal ?? 'none'}).`, result.error ?? '');
  }
}

console.log(`\nShard ${shard}/${total}: ${selected.length} files, ${batches} batches, ${failures} failed batches.`);
process.exitCode = failures ? 1 : 0;
