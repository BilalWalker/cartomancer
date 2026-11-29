// Kiro hook runner (trigger `PostTaskExec`): runs the engine tests and the kit tests after a spec
// task and says in plain words whether they pass. Run from kit/: `node scripts/hooks/after-task.ts`.
// The environment variable KIT_HOOK_TEST_COMMANDS (a JSON list of { name, command, args }) replaces
// the groups; it is for the tests of this runner only, so they do not start the real suites.
// The kit group runs `node --test` over scripts/**/*.test.ts, which includes the tests of this
// runner. Those set KIT_HOOK_TEST_COMMANDS, and KIT_HOOK_ACTIVE stops any run started inside a run.
import { spawnSync } from 'node:child_process';
import { type TestGroup, summariseRun } from './lib.ts';

const kitRoot = new URL('../..', import.meta.url);
const windows = process.platform === 'win32';

const DEFAULT_GROUPS: TestGroup[] = [
  { name: 'engine', command: 'npm', args: ['--prefix', 'engine', 'run', 'test'] },
  { name: 'kit', command: 'npm', args: ['run', 'test:kit'] },
];

function isGroup(g: unknown): g is TestGroup {
  const o = g as TestGroup;
  return typeof o === 'object' && o !== null && typeof o.name === 'string' && typeof o.command === 'string' &&
    Array.isArray(o.args) && o.args.every((a) => typeof a === 'string');
}

function fail(text: string): never {
  process.stderr.write(`${text}\n`);
  process.exit(1);
}

if (process.env.KIT_HOOK_ACTIVE === '1') {
  process.stdout.write('Kit tests: already running, so this run was skipped.\n');
  process.exit(0);
}

let groups = DEFAULT_GROUPS;
const override = process.env.KIT_HOOK_TEST_COMMANDS;
if (override !== undefined && override !== '') {
  let parsed: unknown;
  try {
    parsed = JSON.parse(override);
  } catch {
    fail('Kit tests: KIT_HOOK_TEST_COMMANDS is not valid JSON, so nothing was run.');
  }
  if (!Array.isArray(parsed) || parsed.length === 0 || !parsed.every(isGroup)) {
    fail('Kit tests: KIT_HOOK_TEST_COMMANDS must be a list of { name, command, args }, so nothing was run.');
  }
  groups = parsed;
}

const results: { name: string; code: number | null; output: string; command?: string }[] = [];
for (const g of groups) {
  const line = [g.command, ...g.args].join(' ');
  // npm is a .cmd file on Windows and needs a shell; other commands start directly.
  const useShell = windows && g.command === 'npm';
  const r = useShell
    ? spawnSync(line, { cwd: kitRoot, encoding: 'utf8', shell: true, env: { ...process.env, KIT_HOOK_ACTIVE: '1' }, maxBuffer: 64 * 1024 * 1024 })
    : spawnSync(g.command, g.args, { cwd: kitRoot, encoding: 'utf8', env: { ...process.env, KIT_HOOK_ACTIVE: '1' }, maxBuffer: 64 * 1024 * 1024 });
  if (r.error !== undefined || r.status === null) {
    results.push({ name: g.name, code: null, output: r.error?.message ?? 'the command was stopped by a signal', command: line });
  } else {
    results.push({ name: g.name, code: r.status, output: `${r.stdout ?? ''}${r.stderr ?? ''}`, command: line });
  }
  if (results[results.length - 1].code !== 0) break;
}

const summary = summariseRun(results);
if (!summary.ok) fail(summary.text);
process.stdout.write(`${summary.text}\n`);
