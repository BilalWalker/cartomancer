// Tests of the spec template in kit/.kiro/templates/new-application.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkSteering, readKnownFacts } from './steering-facts.ts';

const kitRoot = join(import.meta.dirname, '..');
const templateDir = join(kitRoot, '.kiro', 'templates', 'new-application');
const names = ['requirements.md', 'design.md', 'tasks.md'];

const text = (name: string): string => readFileSync(join(templateDir, name), 'utf8');

const parts: [string, RegExp][] = [
  ['Map', /^#+\s*(?:Requirement \d+:\s*)?(?:\d+\.\s*)?Map\s*$/im],
  ['Player movement', /^#+\s*(?:Requirement \d+:\s*)?(?:\d+\.\s*)?Player movement\s*$/im],
  ['Destination choice', /^#+\s*(?:Requirement \d+:\s*)?(?:\d+\.\s*)?Destination choice\s*$/im],
  ['Guidance display', /^#+\s*(?:Requirement \d+:\s*)?(?:\d+\.\s*)?Guidance display\s*$/im],
  ['Views', /^#+\s*(?:Requirement \d+:\s*)?(?:\d+\.\s*)?Views\s*$/im],
  ['Checks', /^#+\s*(?:Requirement \d+:\s*)?(?:\d+\.\s*)?Checks\s*$/im],
];

for (const name of names) {
  test(`${name} exists, has the six parts and a FILL IN mark`, () => {
    assert.ok(existsSync(join(templateDir, name)), `${name} is missing`);
    const content = text(name);
    for (const [part, pattern] of parts) {
      if (name === 'tasks.md') {
        assert.match(content, new RegExp(`^- \\[ \\] \\d+\\. ${part}\\s*$`, 'm'), `${name} has no task for ${part}`);
      } else {
        assert.match(content, pattern, `${name} has no section for ${part}`);
      }
    }
    assert.ok(content.includes('<FILL IN:'), `${name} has no <FILL IN: ...> mark`);
  });
}

test('the requirements say the engine is not changed and missing features are reported', () => {
  const content = text('requirements.md').replace(/\s+/g, ' ');
  assert.match(content, /does not change the engine/);
  assert.match(content, /reports? it to the kit maintainer/);
});

test('every task in tasks.md is a checkbox task, mentions a commit and runs both test commands', () => {
  const lines = text('tasks.md').split(/\r?\n/);
  const blocks: string[] = [];
  for (const line of lines) {
    if (/^- \[[ x-]\] \d+\. /.test(line)) blocks.push(line);
    else if (blocks.length > 0 && /^\s/.test(line)) blocks[blocks.length - 1] += '\n' + line;
  }
  assert.equal(blocks.length, 6);
  for (const block of blocks) {
    assert.match(block, /commit/i, `no commit in: ${block}`);
    assert.ok(block.includes('npm --prefix <ENGINE_DIR> run test'), `engine tests not run in: ${block}`);
    assert.ok(block.includes('npm run test:kit'), `kit tests not run in: ${block}`);
  }
});

for (const name of names) {
  test(`${name} has a Glossary, a Goal and result part and a time line`, () => {
    const content = text(name);
    assert.match(content, /^#+\s*Glossary\s*$/m, `${name} has no Glossary`);
    if (name === 'tasks.md') {
      assert.match(content, /Goal and result/, `${name} has no Goal and result sub-task`);
    } else {
      assert.match(content, /^#+\s*(?:Requirement \d+:\s*)?Goal and result\s*$/m, `${name} has no Goal and result part`);
    }
    assert.match(content, /system clock/, `${name} has no line on time and the system clock`);
  });

  test(`${name} has no bare --prefix engine`, () => {
    assert.doesNotMatch(text(name), /--prefix engine\b/);
  });
}

test('API names and paths used in the template exist in the kit', () => {
  const files = names.map((name) => ({ name, text: text(name) }));
  const problems = checkSteering(files, readKnownFacts(kitRoot)).filter(
    (problem) => !problem.startsWith('The steering files do not list'),
  );
  assert.deepEqual(problems, [], problems.join('\n'));
});
