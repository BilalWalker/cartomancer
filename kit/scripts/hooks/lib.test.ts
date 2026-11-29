// Run with: npm run test:kit
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeMapLoad, mapPathFromInput } from './lib.ts';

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
