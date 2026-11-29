// Runs the task hook runner with stand-in commands, never the real suites. Run with: npm run test:kit
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { test } from 'node:test';

const kitRoot = join(import.meta.dirname, '..', '..');
const script = join('scripts', 'hooks', 'after-task.ts');

function run(commands: unknown) {
  const env = { ...process.env, KIT_HOOK_TEST_COMMANDS: JSON.stringify(commands) };
  delete env.KIT_HOOK_ACTIVE;
  return spawnSync(process.execPath, [script], { cwd: kitRoot, encoding: 'utf8', env });
}

const pass = (name: string) => ({ name, command: 'node', args: ['-e', 'console.log("ok")'] });

test('passing groups print one line with the number of checks, exit 0', () => {
  const r = run([pass('one'), pass('two')]);
  assert.equal(r.status, 0, r.stderr);
  const lines = r.stdout.trim().split('\n');
  assert.equal(lines.length, 1);
  assert.match(lines[0], /2 checks ran/);
});

test('a failing group is named with the tail of its output on stderr, exit 1', () => {
  const code = 'for (let i = 1; i <= 30; i++) console.log("row " + i); process.exit(3)';
  const r = run([pass('good'), { name: 'bad', command: 'node', args: ['-e', code] }]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /group bad/);
  assert.ok(r.stderr.includes('row 30'));
  assert.ok(r.stderr.includes('row 11'));
  assert.ok(!r.stderr.includes('row 10\n'));
});

test('a command that does not exist is named, exit 1', () => {
  const r = run([{ name: 'ghost', command: 'no-such-command-for-kit-hook', args: ['--flag'] }]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /no-such-command-for-kit-hook --flag/);
  assert.match(r.stderr, /could not be started/);
});

test('a bad KIT_HOOK_TEST_COMMANDS value is said in plain words, exit 1', () => {
  const r = run({ not: 'a list' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /KIT_HOOK_TEST_COMMANDS/);
});
