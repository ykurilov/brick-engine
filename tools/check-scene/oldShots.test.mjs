import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { removeOldShots } from './oldShots.mjs';

let folder;
beforeEach(() => (folder = mkdtempSync(join(tmpdir(), 'old-shots-'))));
afterEach(() => rmSync(folder, { recursive: true, force: true }));

it('убирает свои снимки и не трогает чужого', () => {
  const ours = ['desktop-problem.png', 'phone-problem.png', 'desktop-0-menu.png', 'phone-menu.png', 'desktop-1-start.png', 'desktop-4-turned-270.png', 'phone-start.png', 'whole-1.png', 'place-12.png'];
  const others = ['my-problem.png', 'desktop.png', 'place-one.png', 'notes.txt', 'report.json'];
  for (const name of [...ours, ...others]) writeFileSync(join(folder, name), '');
  mkdirSync(join(folder, 'place-1.png'));
  removeOldShots(folder);
  expect(readdirSync(folder).sort()).toEqual([...others, 'place-1.png'].sort());
});
