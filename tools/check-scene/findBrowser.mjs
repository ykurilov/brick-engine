// Ищет на этом компьютере браузер, в котором можно проверить игру.
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { posix, win32 } from 'node:path';
import { chromium } from 'playwright-core';

const MAC_APPS = [
  'Google Chrome.app/Contents/MacOS/Google Chrome',
  'Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  'Chromium.app/Contents/MacOS/Chromium',
];
const WINDOWS_APPS = ['Google\\Chrome\\Application\\chrome.exe', 'Microsoft\\Edge\\Application\\msedge.exe', 'Chromium\\Application\\chrome.exe'];
const LINUX_APPS = [
  '/opt/google/chrome/chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/google-chrome',
  '/opt/microsoft/msedge/msedge',
  '/usr/bin/microsoft-edge',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/snap/bin/chromium',
];

function usualPlaces({ platform, env, home }) {
  if (platform === 'darwin') {
    return ['/Applications', posix.join(home, 'Applications')].flatMap((folder) => MAC_APPS.map((app) => posix.join(folder, app)));
  }
  if (platform === 'win32') {
    const folders = [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean);
    return WINDOWS_APPS.flatMap((app) => folders.map((folder) => win32.join(folder, app)));
  }
  return LINUX_APPS;
}

/**
 * Путь к браузеру или null. Главнее всех CHECK_SCENE_BROWSER, за ним браузер из `pnpm install-browser`.
 * @param {string} [downloaded] куда кладёт браузер `pnpm install-browser`, известно и без подсказки
 */
export function findBrowser(downloaded = chromium.executablePath(), { platform = process.platform, env = process.env, home = homedir(), exists = existsSync } = {}) {
  if (env.CHECK_SCENE_BROWSER) return env.CHECK_SCENE_BROWSER;
  return [downloaded, ...usualPlaces({ platform, env, home })].find((path) => path && exists(path)) ?? null;
}
