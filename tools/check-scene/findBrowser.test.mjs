import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';
import { findBrowser } from './findBrowser.mjs';

const DOWNLOADED = '/cache/chromium/chrome';
const computer = (platform, installed, env = {}) => ({ platform, env, home: '/home/player', exists: (path) => installed.includes(path) });

const WINDOWS = { PROGRAMFILES: 'C:\\Program Files', 'PROGRAMFILES(X86)': 'C:\\Program Files (x86)', LOCALAPPDATA: 'C:\\Users\\player\\AppData\\Local' };

it.each([
  ['darwin', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', {}],
  ['darwin', '/home/player/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', {}],
  ['win32', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', WINDOWS],
  ['win32', 'C:\\Users\\player\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe', WINDOWS],
  ['linux', '/usr/bin/chromium', {}],
])('finds an installed browser on %s: %s', (platform, path, env) => {
  expect(findBrowser(DOWNLOADED, computer(platform, [path], env))).toBe(path);
});

it('prefers the downloaded browser to the installed one', () => {
  expect(findBrowser(DOWNLOADED, computer('linux', [DOWNLOADED, '/usr/bin/chromium']))).toBe(DOWNLOADED);
});

it('knows without being told where the browser is downloaded to', () => {
  const own = chromium.executablePath();
  expect(findBrowser(undefined, computer('linux', [own, '/usr/bin/chromium']))).toBe(own);
});

it('takes the browser it is told to take', () => {
  expect(findBrowser(DOWNLOADED, computer('linux', [DOWNLOADED], { CHECK_SCENE_BROWSER: '/my/browser' }))).toBe('/my/browser');
});

it('says when there is no browser', () => {
  expect(findBrowser(DOWNLOADED, computer('win32', [], {}))).toBeNull();
});
