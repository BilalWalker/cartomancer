# Design Document

## Overview

Block C adds files only. Nothing in `kit/engine/src` changes. The kit gets a `.kiro` folder, a `scripts/hooks` folder for the two hook scripts, a `package.json` that runs the kit's script tests, and a README.

```
kit/
  README.md
  package.json                     # scripts: test:kit (node --test scripts/)
  .kiro/
    steering/
      map-file-format.md           # Map_File format, screen convention
      engine-api.md                # Engine methods, mount functions, style keys
      application-rules.md         # rules for applications, how to test and run
    templates/new-application/
      requirements.md  design.md  tasks.md
    hooks/
      check-map-file.json          # PostFileSave on *.map.json
      kit-tests-after-task.json    # PostTaskExec
  scripts/
    steering-facts.ts              # pure logic of the Steering_Facts_Test
    steering-facts.test.ts
    hooks/
      lib.ts                       # pure logic of both hook scripts
      check-map.ts                 # runner: loads a map with the engine
      after-task.ts                # runner: runs the test commands
      lib.test.ts  check-map.test.ts  after-task.test.ts  hook-files.test.ts
```

## Decisions

- **Steering files are short and say where to read more.** They state facts an agent needs at once and point to `engine/docs/*.md` for the full tables. Fewer copied facts means fewer places that can drift. `inclusion: always` is used because the files are small.
- **Named_Items are inline code.** The Steering_Facts_Test reads only inline code (single backticks). Fenced code blocks are examples and are not checked, except that the text of a fenced block is searched for nothing. A path the kit user will create is written inside a fenced block or with `<...>` placeholders, so it is skipped.
- **Check classes.** An inline code token is classified in this order: (1) a path (contains `/` or ends in `.md`, `.json` or `.ts`) must exist under `kit/`; (2) a token inside the section headed `Style keys` must be a key of `STYLE_COLOR_FIELDS` or `STYLE_LINE_FIELDS`; (3) any other identifier-like token (`Name`, `Name()`, `object.name()`) must be in the known set. Tokens that are not identifier-like (values such as `#rgb`, `0`, `inclusion: always`) are ignored.
- **Known set.** Names exported by `engine/src/index.ts` and `engine/src/views/index.ts` (parsed from the source text), public method names of `Engine` (parsed from `engine/src/engine.ts`), every inline code identifier in `engine/docs/*.md` (fields, options, handle methods), and script names of the `package.json` files of `engine` and `demo`. The test parses source text with regular expressions because Node cannot import the engine's `.js` specifiers as `.ts` without a bundler.
- **Completeness check for style keys.** The Steering_Files must list every colour and line key of `style.ts`, so a new key added to the engine fails the test until the steering says it.
- **Hook scripts run on Node, the map check runs on `vite-node`.** `after-task.ts` and `lib.ts` use only `node:` imports, like `scripts/hooks` at the repository root. `check-map.ts` imports the engine, whose sources use `.js` specifiers, so it runs through `vite-node`, which the engine already has as a dev dependency. The hook command is `npm --prefix engine exec -- vite-node scripts/hooks/check-map.ts` run from `kit/` (the path is relative to `kit/`, not `../scripts/...`); the engine `package.json` gets no change.
- **Hook input.** Kiro documents the JSON on stdin but not every field name. `lib.ts` collects every string in the JSON (as `scripts/hooks/lib.ts` does) and takes the first that ends in `.map.json`. The hook `matcher` is the regular expression `\.map\.json$`.
- **Task_Hook runs two groups.** The groups are `engine` (`npm --prefix engine run test`) and `kit` (`npm run test:kit`). Each is a command line from a list. The environment variable `KIT_HOOK_TEST_COMMANDS` (a JSON list of `{ name, command, args }`) replaces the list in tests only, so that the test of the runner does not start the real suites. The runner never calls itself: it sets `KIT_HOOK_ACTIVE=1` for the commands it starts and exits 0 with a plain message when that variable is already set, because the kit group runs the tests of the runner itself.
- **Template.** The three skeletons mark every blank as `<FILL IN: ...>`. The parts every application needs are one section each: Map, Player movement, Destination choice, Guidance display, Views, Checks. The template tasks end each in a commit and in `npm run test` of the kit's engine.

## Architecture

The pure logic (`steering-facts.ts`, `hooks/lib.ts`) does no IO. Two runners (`check-map.ts`, `after-task.ts`) do the IO and call the pure logic. Hook JSON files in `kit/.kiro/hooks/` call the runners.

## Data Models

The types are in the interfaces below: `Fact`, `KnownFacts`, `TestGroup` and the result objects of `describeMapLoad` and `summariseRun`. A hook file is `{ "version": "v1", "hooks": [ { name, description, trigger, matcher?, action: { type: "command", command }, timeout } ] }`, as in `.kiro/hooks/`.

## Components and Interfaces

### `scripts/steering-facts.ts`

```ts
export interface Fact { file: string; token: string; kind: 'path' | 'style-key' | 'name' }
export function inlineCodeTokens(markdown: string): { token: string; section: string }[]
export function checkSteering(files: { name: string; text: string }[], known: KnownFacts): string[]
```

`KnownFacts` holds the set of names, the colour keys, the line keys and a `pathExists(path)` function. `checkSteering` returns one plain message per problem (empty list when all is well). `known` is built by `readKnownFacts(kitRoot)` in the same file.

### `scripts/hooks/lib.ts`

```ts
export function mapPathFromInput(input: unknown): string | null
export function describeMapLoad(file: string, result: { roadCount: number; blockedCount: number } | { errors: string[] }): { ok: boolean; text: string }
export interface TestGroup { name: string; command: string; args: string[] }
export function summariseRun(results: { name: string; code: number | null; output: string; command?: string }[]): { ok: boolean; text: string }
```

### `scripts/hooks/check-map.ts`

Reads stdin, calls `mapPathFromInput`, reads the file, calls `new Engine().loadMap(text)`, prints `describeMapLoad`. Exit 0 or 1.

### `scripts/hooks/after-task.ts`

Runs each test group with `spawnSync` (shell on Windows for `npm`), collects exit code and output, prints `summariseRun`. Exit 0 or 1.

## Correctness Properties

No property-based tests in this block. The behaviour is text and configuration checks with a small input space; see the testing strategy.

## Error handling

Every failure path of the hooks prints plain words and exits with 1, as in Requirements 4 and 5. A map file that cannot be parsed as JSON gets the engine's own message.

## Testing strategy

Tests are examples, not properties: the code is configuration and text checks, where 100 random cases find nothing that 3 examples do not. The one exception is `mapPathFromInput`, which gets a fast-check-free table of shapes of hook input (flat, nested, no path, several strings).

- `steering-facts.test.ts`: the real steering files pass against the real engine (Requirement 2.1 to 2.4); a set of broken texts (invented API name, invented style key, invented path, missing key) each fail with the item named (Requirement 2.5).
- `lib.test.ts`: `mapPathFromInput`, `describeMapLoad`, `summariseRun` (last 20 lines, group name).
- `check-map.test.ts`: spawns the runner through `vite-node` with a temporary valid and a temporary broken map and checks exit codes and messages; plus a missing path.
- `after-task.test.ts`: spawns the runner with `KIT_HOOK_TEST_COMMANDS` set to a passing and a failing `node -e` command, and a command that does not exist.
- `hook-files.test.ts`: reads `kit/.kiro/hooks/*.json`, checks trigger names, that the named script exists, that the matcher accepts `maps/town.map.json` and rejects `maps/town.json` and `src/town.map.json.bak`.
- A template test inside `steering-facts.test.ts` checks that the three skeletons exist, cover the six parts and contain `<FILL IN:` (Requirement 3.1 to 3.3). Requirements 1.7, 3.6 and 7.4 (no existing game or product named) are checked by reading the files and by a search of the new files for such names; no word list is kept in a test, because the list would itself name them.

## Not done in this block

The hooks are not run inside Kiro itself in this repository (the active workspace is the repository root, not `kit/`). Their trigger names and matcher follow the Kiro hook file format used by the hooks in `.kiro/hooks/`; the live behaviour of the `PostFileSave` input field is not verified here and is reported.
