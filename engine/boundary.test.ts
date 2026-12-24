import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const ENGINE = dirname(fileURLToPath(import.meta.url));
const REPOSITORY = resolve(ENGINE, '..');

/** Goals and rules belong to games. */
const GAME_NOTIONS = new Set(
  'stage stages coin coins checkpoint checkpoints finish finished victory death deaths shop price wardrobe respawn score win lose obby'.split(' ')
);
const RUSSIAN_GAME_NOTIONS = /этап|монет|чекпоинт|финиш|побед|смерт|магазин|забег|(?<!т)очк[аио]/i;
/** Names given by libraries. */
const LIBRARY_NAMES = new Set(['rig.stage']);

function sourcesUnder(folder: string): string[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder).flatMap((name) => {
    if (name === 'node_modules' || name === 'dist') return [];
    const path = join(folder, name);
    if (statSync(path).isDirectory()) return sourcesUnder(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

const engineSources = sourcesUnder(join(ENGINE, 'src'));
const gameSources = [join(REPOSITORY, 'src'), join(REPOSITORY, 'games')].flatMap(sourcesUnder);
const importsOf = (path: string) =>
  ts.preProcessFile(readFileSync(path, 'utf8'), true, true).importedFiles.map(({ fileName }) => fileName);
const isInside = (folder: string, path: string) => !relative(folder, path).startsWith('..');

/** Names and texts of the code; comments may speak freely. */
function wordsOf(path: string): string[] {
  const words: string[] = [];
  const text = readFileSync(path, 'utf8');
  const visit = (node: ts.Node) => {
    if (ts.isPropertyAccessExpression(node) && LIBRARY_NAMES.has(text.slice(node.pos, node.end).trim())) return;
    if (ts.isIdentifier(node) || ts.isStringLiteralLike(node) || ts.isJsxText(node) || ts.isTemplateLiteralToken(node)) {
      words.push(node.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(path, text, ts.ScriptTarget.Latest, false, path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS));
  return words;
}

const partsOf = (word: string) =>
  word
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z]+/);

describe('the border between the engine and games', () => {
  it('has an engine with its own sources', () => {
    expect(engineSources.length).toBeGreaterThan(20);
  });

  it('the engine imports nothing from games', () => {
    const { dependencies = {}, peerDependencies = {} } = JSON.parse(readFileSync(join(ENGINE, 'package.json'), 'utf8'));
    const allowed = [...Object.keys(dependencies), ...Object.keys(peerDependencies), 'vitest'];
    const foreign = engineSources.flatMap((path) =>
      importsOf(path)
        // Tests run in Node, the engine itself does not
        .filter((name) => !(name.startsWith('node:') && path.endsWith('.test.ts')))
        .filter((name) =>
          name.startsWith('.')
            ? !isInside(ENGINE, resolve(dirname(path), name))
            : !allowed.some((dependency) => name === dependency || name.startsWith(`${dependency}/`))
        )
        .map((name) => `${relative(ENGINE, path)} → ${name}`)
    );
    expect(foreign).toEqual([]);
  });

  it('the engine knows no goals and rules of games', () => {
    const found = engineSources.flatMap((path) => {
      const words = wordsOf(path).filter(
        (word) => partsOf(word).some((part) => GAME_NOTIONS.has(part)) || RUSSIAN_GAME_NOTIONS.test(word)
      );
      return [...new Set(words)].map((word) => `${relative(ENGINE, path)}: ${word}`);
    });
    expect(found).toEqual([]);
  });

  it('games take only the public entries of the engine', () => {
    const { name, exports } = JSON.parse(readFileSync(join(ENGINE, 'package.json'), 'utf8'));
    const entries = Object.keys(exports).map((entry) => name + entry.slice(1));
    const forbidden = gameSources.flatMap((path) =>
      importsOf(path)
        .filter((imported) =>
          imported.startsWith('.')
            ? isInside(ENGINE, resolve(dirname(path), imported))
            : imported.startsWith(name) && !entries.includes(imported)
        )
        .map((imported) => `${relative(REPOSITORY, path)} → ${imported}`)
    );
    expect(gameSources.length).toBeGreaterThan(0);
    expect(forbidden).toEqual([]);
  });
});
