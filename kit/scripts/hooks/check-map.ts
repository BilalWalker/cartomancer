// Kiro hook runner (trigger `PostFileSave`, matcher `\.map\.json$`): loads the saved map file with
// the engine and says in one line whether it loads. Run from kit/ through vite-node, because the
// engine sources use `.js` specifiers:
//   npm --prefix engine exec -- vite-node scripts/hooks/check-map.ts
import { readFileSync } from 'node:fs';
import { Engine } from '../../engine/src/engine.ts';
import { describeMapLoad, mapPathFromInput } from './lib.ts';

function readStdin(): string {
  try {
    return readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

function fail(text: string): never {
  process.stderr.write(`${text}\n`);
  process.exit(1);
}

let input: unknown = null;
try {
  const raw = readStdin().replace(/^\uFEFF/, '').trim();
  input = raw === '' ? null : JSON.parse(raw);
} catch {
  input = null;
}

const file = mapPathFromInput(input);
if (file === null) fail('Map check: the hook input names no saved .map.json file, so nothing was checked.');

let text: string;
try {
  text = readFileSync(file, 'utf8');
} catch {
  fail(`Map check: the map file ${file} cannot be read, so it was not checked.`);
}

const engine = new Engine();
const result = engine.loadMap(text);
const described =
  'errors' in result
    ? describeMapLoad(file, { errors: result.errors.map((e) => e.message) })
    : describeMapLoad(file, { roadCount: result.map.roads.length, blockedCount: engine.getBlockedRoads().length });

if (!described.ok) fail(described.text);
process.stdout.write(`${described.text}\n`);
