// Runs the map check runner through vite-node, as the hook does. Run with: npm run test:kit
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

const kitRoot = join(import.meta.dirname, '..', '..');
const dir = mkdtempSync(join(tmpdir(), 'check-map-'));
after(() => rmSync(dir, { recursive: true, force: true }));

// Two roads; the second one crosses the blocked area and is left out of routing.
const validMap = {
  formatVersion: 1,
  nodes: [
    { id: 'a', x: 0, y: 0 },
    { id: 'b', x: 100, y: 0 },
    { id: 'c', x: 200, y: 0 },
  ],
  roads: [
    { id: 'r1', fromNodeId: 'a', toNodeId: 'b', width: 6, kind: 'main' },
    { id: 'r2', fromNodeId: 'b', toNodeId: 'c', width: 6, kind: 'side' },
  ],
  places: [{ id: 'p1', name: 'Start', category: 'test', x: 0, y: 0 }],
  blockedAreas: [
    {
      id: 'w1',
      kind: 'water',
      polygon: [
        { x: 140, y: -10 },
        { x: 160, y: -10 },
        { x: 160, y: 10 },
        { x: 140, y: 10 },
      ],
    },
  ],
  props: [],
  style: { colors: {}, lineStyles: {} },
};

function run(stdin: string) {
  // The same command line as in check-map-file.json; a shell finds npm on every system.
  return spawnSync('npm --prefix engine exec -- vite-node scripts/hooks/check-map.ts', {
    cwd: kitRoot,
    input: stdin,
    encoding: 'utf8',
    shell: true,
  });
}

test('a valid map prints one line with the file, road count and roads left out, exit 0', () => {
  const file = join(dir, 'good.map.json');
  writeFileSync(file, JSON.stringify(validMap));
  const r = run(JSON.stringify({ file }));
  assert.equal(r.status, 0, r.stderr);
  const lines = r.stdout.trim().split('\n');
  assert.equal(lines.length, 1);
  assert.ok(lines[0].includes(file));
  assert.match(lines[0], /2 roads/);
  assert.match(lines[0], /1 road left out because it crosses a blocked area/);
});

test('a broken map writes the engine messages to stderr and names the file, exit 1', () => {
  const file = join(dir, 'broken.map.json');
  writeFileSync(file, JSON.stringify({ ...validMap, formatVersion: 7 }));
  const r = run(JSON.stringify({ nested: { path: file } }));
  assert.equal(r.status, 1);
  assert.ok(r.stderr.includes(file));
  assert.match(r.stderr, /formatVersion|version/i);
});

test('text that is not JSON gets a plain engine message, exit 1', () => {
  const file = join(dir, 'notjson.map.json');
  writeFileSync(file, '{ not json');
  const r = run(JSON.stringify({ file }));
  assert.equal(r.status, 1);
  assert.ok(r.stderr.includes(file));
});

test('a path that does not exist is said in plain words, exit 1', () => {
  const file = join(dir, 'missing.map.json');
  const r = run(JSON.stringify({ file }));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /cannot be read/);
  assert.ok(r.stderr.includes(file));
});

test('input without a map path is said in plain words, exit 1', () => {
  const r = run(JSON.stringify({ file: 'notes.txt' }));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /names no saved \.map\.json file/);
});
