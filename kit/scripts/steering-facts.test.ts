// Tests of the pure steering check with small hand-built facts. The check of the
// real steering files is a later task.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkSteering, inlineCodeTokens, readKnownFacts, type KnownFacts } from './steering-facts.ts';

const known: KnownFacts = {
  names: new Set(['Engine', 'loadMap', 'setDestination', 'test:kit']),
  colorKeys: new Set(['road', 'water']),
  lineKeys: new Set(['roadWidth']),
  pathExists: (path) => path === 'engine/docs/api.md',
};

const cleanText = [
  '# API',
  'Call `Engine` then `loadMap()` and `Engine.setDestination()`. Run `npm run test:kit` for tests.',
  'See `engine/docs/api.md`. A new map goes in `maps/<name>.map.json`.',
  '## Style keys, colours',
  '`road`, `water`',
  '## Style keys, lines',
  '`roadWidth`',
].join('\n');

const check = (text: string, facts: KnownFacts = known): string[] =>
  checkSteering([{ name: 'steering.md', text }], facts);

test('a clean text has no problems', () => {
  assert.deepEqual(check(cleanText), []);
});

test('an invented API name is named in the message', () => {
  const problems = check(cleanText + '\nUse `Engine.flyHome()` too.');
  assert.equal(problems.length, 1);
  assert.match(problems[0], /Engine\.flyHome\(\)/);
});

test('an invented style key is named in the message', () => {
  const problems = check(cleanText.replace('`road`, `water`', '`road`, `water`, `sky`'));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /`sky`/);
});

test('an invented path is named in the message', () => {
  const problems = check(cleanText + '\nSee `engine/docs/nothing.md`.');
  assert.equal(problems.length, 1);
  assert.match(problems[0], /engine\/docs\/nothing\.md/);
});

test('a style key the steering does not list is reported', () => {
  const problems = check(cleanText, { ...known, colorKeys: new Set(['road', 'water', 'grass']) });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /colour style key `grass`/);
});

test('a line key listed under colour keys is reported', () => {
  const problems = check(cleanText.replace('`road`, `water`', '`road`, `water`, `roadWidth`'));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /`roadWidth`/);
});

test('inlineCodeTokens skips front matter and fenced blocks and tracks headings', () => {
  const text = ['---', 'inclusion: always', '---', '# One', '`a` and `b`', '```', '`hidden`', '```', '## Two', '`c`'].join('\n');
  assert.deepEqual(inlineCodeTokens(text), [
    { token: 'a', section: 'One' },
    { token: 'b', section: 'One' },
    { token: 'c', section: 'Two' },
  ]);
});

test('readKnownFacts reads the real engine style keys', () => {
  const facts = readKnownFacts(join(import.meta.dirname, '..'));
  assert.ok(facts.colorKeys.size > 0);
  assert.ok(facts.lineKeys.size > 0);
  assert.ok(facts.names.has('Engine'));
  assert.ok(facts.pathExists('engine/docs/api.md'));
  assert.equal(facts.pathExists('engine/docs/nothing.md'), false);
});
