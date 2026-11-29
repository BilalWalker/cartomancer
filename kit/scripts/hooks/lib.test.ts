// Run with: npm run test:kit
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeMapLoad, mapPathFromInput, summariseRun } from './lib.ts';

test('summariseRun says in one line how many checks ran when all pass', () => {
  const r = summariseRun([
    { name: 'engine', code: 0, output: 'lots\nof\noutput' },
    { name: 'kit', code: 0, output: '' },
  ]);
  assert.equal(r.ok, true);
  assert.ok(!r.text.includes('\n'));
  assert.match(r.text, /2 checks ran/);
});

test('summariseRun names the failed group and keeps only the last 20 lines', () => {
  const output = Array.from({ length: 50 }, (_, i) => `line ${i + 1}`).join('\n') + '\n';
  const r = summariseRun([
    { name: 'engine', code: 0, output: 'fine' },
    { name: 'kit', code: 1, output },
  ]);
  assert.equal(r.ok, false);
  assert.match(r.text, /group kit/);
  assert.ok(r.text.includes('line 50'));
  assert.ok(r.text.includes('line 31'));
  assert.ok(!r.text.includes('line 30\n') && !r.text.endsWith('line 30'));
  assert.ok(!r.text.includes('fine'));
});

test('summariseRun keeps all lines when there are fewer than 20', () => {
  const r = summariseRun([{ name: 'engine', code: 2, output: 'a\nb' }]);
  assert.ok(r.text.includes('a\nb'));
  assert.match(r.text, /group engine/);
});

test('summariseRun says which command could not be started', () => {
  const r = summariseRun([{ name: 'kit', code: null, output: 'spawn nope ENOENT', command: 'nope --x' }]);
  assert.equal(r.ok, false);
  assert.match(r.text, /"nope --x"/);
  assert.match(r.text, /could not be started/);
});

test('mapPathFromInput finds a flat path', () => {
  assert.equal(mapPathFromInput({ file: 'maps/town.map.json' }), 'maps/town.map.json');
});

test('mapPathFromInput finds a nested path and takes the first of several', () => {
  const input = { event: 'save', data: { paths: ['notes.txt', 'a/b.map.json', 'c/d.map.json'] } };
  assert.equal(mapPathFromInput(input), 'a/b.map.json');
});

test('mapPathFromInput returns null when no string ends in .map.json', () => {
  assert.equal(mapPathFromInput({ file: 'maps/town.json', n: 3 }), null);
  assert.equal(mapPathFromInput({ file: 'src/town.map.json.bak' }), null);
  assert.equal(mapPathFromInput(null), null);
  assert.equal(mapPathFromInput('plain'), null);
});

test('describeMapLoad names the file, the road count and the roads left out', () => {
  const r = describeMapLoad('town.map.json', { roadCount: 12, blockedCount: 2 });
  assert.equal(r.ok, true);
  assert.match(r.text, /town\.map\.json/);
  assert.match(r.text, /12 roads/);
  assert.match(r.text, /2 roads left out because they cross a blocked area/);
  assert.ok(!r.text.includes('\n'));
});

test('describeMapLoad uses singular words and says when nothing is left out', () => {
  assert.match(describeMapLoad('a.map.json', { roadCount: 1, blockedCount: 1 }).text, /1 road, 1 road left out because it crosses/);
  assert.match(describeMapLoad('a.map.json', { roadCount: 3, blockedCount: 0 }).text, /3 roads, no road left out/);
});

test('describeMapLoad lists every engine error and names the file', () => {
  const r = describeMapLoad('bad.map.json', { errors: ['first problem', 'second problem'] });
  assert.equal(r.ok, false);
  assert.match(r.text, /bad\.map\.json/);
  assert.match(r.text, /- first problem/);
  assert.match(r.text, /- second problem/);
});
