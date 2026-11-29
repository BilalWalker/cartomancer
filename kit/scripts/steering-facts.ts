// Pure logic of the Steering_Facts_Test, plus readKnownFacts, which reads the
// engine's source and docs. Runs on Node 22.6 or newer (type stripping), so only
// erasable TypeScript syntax is used here. Tests run with: npm run test:kit
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface Fact {
  file: string;
  token: string;
  kind: 'path' | 'style-key' | 'name';
}

export interface KnownFacts {
  /** Every API name, method, field, option and script name the steering may use. */
  names: ReadonlySet<string>;
  /** Keys of STYLE_COLOR_FIELDS. */
  colorKeys: ReadonlySet<string>;
  /** Keys of STYLE_LINE_FIELDS. */
  lineKeys: ReadonlySet<string>;
  /** True when the path (relative to the kit folder) exists. */
  pathExists: (path: string) => boolean;
}

const STYLE_SECTION = /style keys/i;
const IDENTIFIER = /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*(?:\(\))?$/;

/**
 * Inline code tokens (single backticks) of a Markdown text, each with the text of the
 * heading it sits under. Front matter and fenced code blocks are skipped.
 */
export function inlineCodeTokens(markdown: string): { token: string; section: string }[] {
  const lines = markdown.split(/\r?\n/);
  const found: { token: string; section: string }[] = [];
  let section = '';
  let fence: string | null = null;
  let index = 0;
  if (lines[0]?.trim() === '---') {
    index = 1;
    while (index < lines.length && lines[index].trim() !== '---') index++;
    index++;
  }
  for (; index < lines.length; index++) {
    const line = lines[index];
    const fenceMark = /^\s*(`{3,}|~{3,})/.exec(line);
    if (fence !== null) {
      if (fenceMark && fenceMark[1][0] === fence[0] && fenceMark[1].length >= fence.length) fence = null;
      continue;
    }
    if (fenceMark) {
      fence = fenceMark[1];
      continue;
    }
    const heading = /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (heading) {
      section = heading[1];
      continue;
    }
    for (const match of line.matchAll(/`([^`]+)`/g)) {
      found.push({ token: match[1].trim(), section });
    }
  }
  return found;
}

function isPlaceholderOrPattern(token: string): boolean {
  return /[<>*{}]/.test(token) || token.includes('://');
}

function isPath(token: string): boolean {
  if (/\s/.test(token)) return false;
  return token.includes('/') || /\.(?:md|json|ts)$/.test(token);
}

/**
 * Check the steering files against the known facts. Returns one plain message per
 * problem; an empty list means all is well.
 */
export function checkSteering(files: { name: string; text: string }[], known: KnownFacts): string[] {
  const problems: string[] = [];
  const mentionedColors = new Set<string>();
  const mentionedLines = new Set<string>();

  for (const file of files) {
    for (const { token, section } of inlineCodeTokens(file.text)) {
      if (token === '' || isPlaceholderOrPattern(token)) continue;

      if (isPath(token)) {
        if (!known.pathExists(token)) {
          problems.push(`${file.name}: the path \`${token}\` does not exist under kit/.`);
        }
        continue;
      }

      if (STYLE_SECTION.test(section)) {
        if (!IDENTIFIER.test(token)) continue;
        const forColors = /colou?rs?/i.test(section);
        const forLines = /\blines?\b/i.test(section);
        const colorOk = known.colorKeys.has(token);
        const lineOk = known.lineKeys.has(token);
        if (!colorOk && !lineOk) {
          problems.push(`${file.name}: the style key \`${token}\` is not a key of the engine style.`);
          continue;
        }
        if (forColors && !forLines && !colorOk) {
          problems.push(`${file.name}: \`${token}\` is listed as a colour key but is only a line style key.`);
          continue;
        }
        if (forLines && !forColors && !lineOk) {
          problems.push(`${file.name}: \`${token}\` is listed as a line style key but is only a colour key.`);
          continue;
        }
        if (colorOk && !(forLines && !forColors)) mentionedColors.add(token);
        if (lineOk && !(forColors && !forLines)) mentionedLines.add(token);
        continue;
      }

      if (!IDENTIFIER.test(token)) continue;
      const segments = token.replace(/\(\)$/, '').split('.');
      const last = segments[segments.length - 1];
      const first = segments[0];
      if (!known.names.has(last)) {
        problems.push(`${file.name}: the name \`${token}\` is not in the engine API, its docs or the package scripts.`);
      } else if (segments.length > 1 && /^[A-Z]/.test(first) && !known.names.has(first)) {
        problems.push(`${file.name}: the name \`${token}\` is not in the engine API, its docs or the package scripts.`);
      }
    }
  }

  for (const key of known.colorKeys) {
    if (!mentionedColors.has(key)) {
      problems.push(`The steering files do not list the colour style key \`${key}\`.`);
    }
  }
  for (const key of known.lineKeys) {
    if (!mentionedLines.has(key)) {
      problems.push(`The steering files do not list the line style key \`${key}\`.`);
    }
  }
  return problems;
}

// ---- readKnownFacts: reads source text with regular expressions, because Node cannot
// import the engine's `.js` specifiers as `.ts` files without a bundler.

const BUILTIN_WORDS = ['true', 'false', 'null', 'undefined', 'number', 'string', 'boolean', 'object', 'void'];

function exportedNames(source: string): string[] {
  const names: string[] = [];
  for (const match of source.matchAll(/export\s+(?:type\s+)?\{([^}]*)\}/g)) {
    for (const part of match[1].split(',')) {
      const cleaned = part.replace(/\/\/.*$/gm, '').trim().replace(/^type\s+/, '');
      if (cleaned === '') continue;
      const alias = /\bas\s+([\w$]+)\s*$/.exec(cleaned);
      names.push(alias ? alias[1] : cleaned);
    }
  }
  for (const match of source.matchAll(
    /export\s+(?:declare\s+)?(?:async\s+)?(?:function|const|class|interface|type|enum)\s+([\w$]+)/g,
  )) {
    names.push(match[1]);
  }
  return names;
}

const NOT_METHODS = new Set(['constructor', 'if', 'for', 'while', 'switch', 'return', 'catch', 'function']);

function engineMethods(source: string): string[] {
  const start = source.search(/export\s+class\s+Engine\b/);
  if (start < 0) return [];
  const names: string[] = [];
  for (const match of source.slice(start).matchAll(/^ {2}(?:async\s+)?(?:get\s+|set\s+)?([A-Za-z_]\w*)\s*\(/gm)) {
    if (!NOT_METHODS.has(match[1])) names.push(match[1]);
  }
  return names;
}

function docIdentifiers(markdown: string): string[] {
  const names: string[] = [];
  for (const { token } of inlineCodeTokens(markdown)) {
    for (const word of token.matchAll(/[A-Za-z_$][\w$]*/g)) names.push(word[0]);
  }
  return names;
}

function scriptNames(packageJsonText: string): string[] {
  const parsed = JSON.parse(packageJsonText) as { scripts?: Record<string, string> };
  return Object.keys(parsed.scripts ?? {});
}

function styleKeys(source: string, table: 'STYLE_COLOR_FIELDS' | 'STYLE_LINE_FIELDS'): Set<string> {
  const start = source.indexOf(`export const ${table}`);
  if (start < 0) throw new Error(`style.ts does not define ${table}`);
  const end = source.indexOf('};', start);
  const body = source.slice(source.indexOf('{', source.indexOf('=', start)) + 1, end);
  const keys = new Set<string>();
  for (const match of body.matchAll(/^\s*(?:"([^"]+)"|([A-Za-z_]\w*))\s*:/gm)) {
    keys.add(match[1] ?? match[2]);
  }
  return keys;
}

/** Build the known facts from the engine's source, docs and package files under kitRoot. */
export function readKnownFacts(kitRoot: string): KnownFacts {
  const read = (path: string): string => readFileSync(join(kitRoot, path), 'utf8');
  const names = new Set<string>(BUILTIN_WORDS);

  for (const name of exportedNames(read('engine/src/index.ts'))) names.add(name);
  for (const name of exportedNames(read('engine/src/views/index.ts'))) names.add(name);
  for (const name of engineMethods(read('engine/src/engine.ts'))) names.add(name);

  const docsDir = join(kitRoot, 'engine', 'docs');
  for (const entry of readdirSync(docsDir)) {
    if (entry.endsWith('.md')) {
      for (const name of docIdentifiers(readFileSync(join(docsDir, entry), 'utf8'))) names.add(name);
    }
  }

  for (const path of ['engine/package.json', 'demo/package.json', 'package.json']) {
    if (existsSync(join(kitRoot, path))) {
      for (const name of scriptNames(read(path))) names.add(name);
    }
  }

  const styleSource = read('engine/src/views/style.ts');
  return {
    names,
    colorKeys: styleKeys(styleSource, 'STYLE_COLOR_FIELDS'),
    lineKeys: styleKeys(styleSource, 'STYLE_LINE_FIELDS'),
    pathExists: (path: string) => existsSync(join(kitRoot, path.replace(/\/+$/, ''))),
  };
}
