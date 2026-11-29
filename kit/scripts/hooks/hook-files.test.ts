// Reads the hook JSON files in kit/.kiro/hooks. Run with: npm run test:kit
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const kitRoot = join(import.meta.dirname, '..', '..');
const hooksDir = join(kitRoot, '.kiro', 'hooks');
const TRIGGERS = [
  'PreToolUse', 'PostToolUse', 'SessionStart', 'Stop', 'UserPromptSubmit', 'PreTaskExec',
  'PostTaskExec', 'PreCompact', 'PostCompact', 'PostFileCreate', 'PostFileSave', 'PostFileDelete',
];

interface Hook { name: string; trigger: string; matcher?: string; action: { type: string; command: string } }
function readHooks(): { file: string; hooks: Hook[] }[] {
  return readdirSync(hooksDir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => ({ file: f, hooks: JSON.parse(readFileSync(join(hooksDir, f), 'utf8')).hooks as Hook[] }));
}

test('every hook file has a valid trigger and a command that names an existing script', () => {
  const files = readHooks();
  assert.ok(files.length > 0);
  for (const { file, hooks } of files) {
    assert.ok(hooks.length > 0, `${file} has no hooks`);
    for (const h of hooks) {
      assert.ok(TRIGGERS.includes(h.trigger), `${file}: unknown trigger ${h.trigger}`);
      assert.equal(h.action.type, 'command');
      const script = /\S+\.ts\b/.exec(h.action.command)?.[0];
      assert.ok(script, `${file}: the command names no .ts script`);
      // Hook commands run with kit/ as the working folder.
      assert.ok(existsSync(join(kitRoot, script)), `${file}: script ${script} does not exist`);
    }
  }
});

test('the task hook runs after a task and its command names the runner', () => {
  const hook = readHooks().flatMap((f) => f.hooks).find((h) => h.name === 'kit-tests-after-task');
  assert.ok(hook, 'kit-tests-after-task hook is missing');
  assert.equal(hook.trigger, 'PostTaskExec');
  assert.match(hook.action.command, /after-task\.ts/);
});

test('the map hook runs on save and matches *.map.json paths only', () => {
  const hook = readHooks().flatMap((f) => f.hooks).find((h) => h.name === 'check-map-file');
  assert.ok(hook, 'check-map-file hook is missing');
  assert.equal(hook.trigger, 'PostFileSave');
  assert.ok(hook.matcher);
  const re = new RegExp(hook.matcher);
  assert.ok(re.test('maps/town.map.json'));
  assert.ok(!re.test('maps/town.json'));
  assert.ok(!re.test('src/town.map.json.bak'));
  assert.match(hook.action.command, /check-map\.ts/);
});
