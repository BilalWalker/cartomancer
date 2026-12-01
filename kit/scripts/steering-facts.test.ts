// Tests of the pure steering check with small hand-built facts. The check of the
// real steering files is a later task.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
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

// ---- The real steering files, checked against the real kit.

const kitRoot = join(import.meta.dirname, '..');
const steeringDir = join(kitRoot, '.kiro', 'steering');
const steeringFiles = readdirSync(steeringDir)
  .filter((entry) => entry.endsWith('.md'))
  .sort()
  .map((entry) => ({ name: entry, text: readFileSync(join(steeringDir, entry), 'utf8') }));
const allSteering = steeringFiles.map((file) => file.text).join('\n');

test('the real steering files pass the check against the real kit', () => {
  const problems = checkSteering(steeringFiles, readKnownFacts(kitRoot));
  assert.deepEqual(problems, [], problems.join('\n'));
});

test('the three steering files exist', () => {
  assert.deepEqual(
    steeringFiles.map((file) => file.name),
    ['application-rules.md', 'engine-api.md', 'map-file-format.md'],
  );
});

test('every steering file has front matter with inclusion: always', () => {
  for (const file of steeringFiles) {
    assert.match(file.text, /^---\r?\ninclusion: always\r?\n---/, `${file.name} lacks inclusion: always`);
  }
});

const requiredTopics: [string, RegExp[]][] = [
  [
    'top-level fields',
    ['formatVersion', 'nodes', 'roads', 'places', 'blockedAreas', 'props', 'backgroundPicture', 'style'].map(
      (field) => new RegExp('`' + field + '`'),
    ),
  ],
  ['road kinds', [/`main`/, /`side`/, /`footpath`/, /`corridor`/]],
  ['blocked area kinds', [/`mountain`/, /`water`/, /`wall`/]],
  ['refusal of a bad file', [/refused/i, /half-loaded/i]],
  ['screen convention', [/x grows to the right/i, /y grows down/i, /clockwise/i]],
  ['Engine API', [/## Engine/, /`loadMap/, /`setDestination/, /`feedPosition/]],
  ['the turn helpers', [/`headingOfSegment\(/, /`classifyTurn\(/]],
  ['saveMap for writing map text', [/`saveMap\(map\)`/, /not their own serializer/i]],
  ['the three mount functions', [/`mountMinimap/, /`mountFullMap/, /`mountTiltedView/]],
  ['no system clock', [/no system clock/i]],
  ['timestamp in milliseconds', [/timestamp in milliseconds/i]],
  ['never edit the engine', [/never edit the engine/i]],
  ['script names', [/`test`/, /`test:kit`/, /`dev`/]],
];

for (const [topic, patterns] of requiredTopics) {
  test(`the steering files cover: ${topic}`, () => {
    for (const pattern of patterns) {
      assert.match(allSteering, pattern, `missing ${pattern} for ${topic}`);
    }
  });
}
