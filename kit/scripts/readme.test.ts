// Checks that every path written in backticks in kit/README.md exists. Run with: npm run test:kit
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const kitRoot = join(import.meta.dirname, '..');

test('README.md explains the hooks and how to run them by hand', () => {
  const text = readFileSync(join(kitRoot, 'README.md'), 'utf8');
  for (const phrase of ['check-map-file', 'kit-tests-after-task', 'workspace folder', 'check-map.ts', 'after-task.ts']) {
    assert.ok(text.includes(phrase), `README.md does not mention: ${phrase}`);
  }
});

test('every path in backticks in README.md exists', () => {
  const text = readFileSync(join(kitRoot, 'README.md'), 'utf8').replace(/```[\s\S]*?```/g, '');
  const paths = [...text.matchAll(/`([^`\s]+)`/g)]
    .map((m) => m[1] as string)
    .filter((p) => p.includes('/') && !p.includes('<') && !p.includes('*'));
  assert.ok(paths.length > 0, 'README.md names no paths');
  for (const p of paths) {
    assert.ok(existsSync(join(kitRoot, p)), `README.md names a path that does not exist: ${p}`);
  }
});
