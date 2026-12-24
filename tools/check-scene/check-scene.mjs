// Запускает игру в автобраузере и проверяет сцену: pnpm check-scene <папка игры> [папка для снимков]
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { findBrowser } from './findBrowser.mjs';
import { removeOldShots } from './oldShots.mjs';
import { readPage, startGame } from './startGame.mjs';

const REPOSITORY = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
/** Сами программы, а не ярлыки из .bin: ярлыки на Windows так не запускаются. */
const TOOLS = {
  tsc: join(REPOSITORY, 'node_modules/typescript/bin/tsc'),
  vite: join(REPOSITORY, 'node_modules/vite/bin/vite.js'),
};
/** Плавно: почти каждый кадр успевает за экраном 60 Гц и ни один не замирает на глазах. */
const SMOOTH_P95_MS = 20;
const SMOOTH_WORST_MS = 50;

const SCREENS = {
  desktop: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

const game = resolve(process.argv[2] ?? '');
if (!process.argv[2] || !existsSync(join(game, 'index.html'))) {
  console.log(`${process.argv[2] ? `В папке ${game} нет игры. ` : ''}Укажи папку игры: pnpm check-scene games/starter`);
  process.exit(2);
}
const out = resolve(process.argv[3] ?? join(REPOSITORY, 'check-scene-out'));
mkdirSync(out, { recursive: true });
removeOldShots(out);

const results = [];
const toLookAt = [];
const report = (isFine, what, details = '') => {
  results.push({ isFine, what, details });
  console.log(`${isFine ? 'ДА ' : 'НЕТ'} ${what}${details ? `: ${details}` : ''}`);
  return isFine;
};
/** Проверить не вышло, и виновата не игра. */
const unclear = (what, why) => {
  results.push({ isFine: null, what, details: why });
  console.log(`--- ${what}: проверить не вышло, ${why}`);
};
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

function build() {
  const run = (tool, args) => spawnSync(process.execPath, [TOOLS[tool], ...args], { cwd: game, encoding: 'utf8' });
  const types = run('tsc', ['--noEmit', '-p', '.']);
  if (!report(types.status === 0, 'типы сходятся', types.status === 0 ? '' : `\n${types.stdout.trim()}`)) return false;
  const bundle = run('vite', ['build', '--outDir', join(out, 'build'), '--emptyOutDir', '--logLevel', 'warn']);
  return report(bundle.status === 0, 'игра собирается', bundle.status === 0 ? '' : `\n${bundle.stderr.trim()}`);
}

const freePort = () =>
  new Promise((done, fail) => {
    const probe = createServer().on('error', fail);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => done(port));
    });
  });

async function serve(port) {
  const server = spawn(process.execPath, [TOOLS.vite, 'preview', '--outDir', join(out, 'build'), '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: game, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((ready, fail) => {
    server.stdout.on('data', (text) => /Local/.test(text) && ready());
    server.stderr.on('data', (text) => console.log(String(text).trim()));
    server.on('exit', (code) => fail(new Error(`сервер не запустился, код ${code}`)));
  });
  return server;
}

/** Чем браузер рисует; null, если 3D в нём нет вовсе. */
async function videoCardOf(browser) {
  const page = await browser.newPage();
  return page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    return gl && gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
  });
}

/** Открывает браузер с видеокартой, а где её нет, просит рисовать процессором. */
async function openBrowser(executablePath) {
  const ways = [process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu'] : ['--enable-gpu'], ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']];
  for (const way of ways) {
    const opened = await chromium.launch({ executablePath, headless: true, args: [...way, '--ignore-gpu-blocklist', '--mute-audio'] });
    const card = await videoCardOf(opened);
    if (card) return { browser: opened, card, hasVideoCard: !/swiftshader|llvmpipe|softpipe|basic render/i.test(card) };
    await opened.close();
  }
  return null;
}

const heroOf = (page) => page.evaluate(() => window.__BRICK_ENGINE__ ?? null);

/** Секунду смотрит на героя, которого никто не трогает. */
async function standsStill(page) {
  const seen = [];
  for (let i = 0; i < 20; i += 1, await pause(50)) seen.push(await heroOf(page));
  const heights = seen.map(({ y }) => y);
  const last = seen.at(-1);
  return {
    isFine: seen.every(({ onGround }) => onGround) && Math.max(...heights) - Math.min(...heights) < 0.05,
    place: `x ${last.x.toFixed(2)}, y ${last.y.toFixed(2)}, z ${last.z.toFixed(2)}`,
  };
}

/** Ждёт, пока с героем не случится нужное; без видеокарты секунда игры тянется дольше обычной. */
async function heroWill(page, happens) {
  for (const start = Date.now(); Date.now() - start < (hasVideoCard ? 3000 : 30000); await pause(30)) {
    if (happens(await heroOf(page))) return true;
  }
  return false;
}

/** Прыжок с места: с разбега герой улетел бы за край маленькой площадки. */
async function jumps(page) {
  const before = await heroOf(page);
  await page.keyboard.down('Space');
  const tookOff = await heroWill(page, (hero) => hero.jumpCount > before.jumpCount && !hero.onGround);
  await page.keyboard.up('Space');
  return tookOff && (await heroWill(page, (hero) => hero.onGround));
}

async function runs(page) {
  const before = await heroOf(page);
  await page.keyboard.down('KeyW');
  const moved = await heroWill(page, (hero) => Math.hypot(hero.x - before.x, hero.z - before.z) > 0.5);
  await page.keyboard.up('KeyW');
  return moved;
}

async function hold(page, key, ms) {
  await page.keyboard.down(key);
  await pause(ms);
  await page.keyboard.up(key);
}

/** Поворачивает камеру мышью вокруг героя на четверть круга. */
async function turnCamera(page) {
  const { width, height } = SCREENS.desktop.viewport;
  const [x, y] = [width / 2 - height / 8, height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + height / 4, y, { steps: hasVideoCard ? 20 : 4 });
  await page.mouse.up();
  await pause(500);
}

const startFrames = (page) =>
  page.evaluate(() => {
    const times = [];
    window.__checkSceneFrames = times;
    const tick = (now) => {
      times.push(now);
      if (window.__checkSceneFrames === times) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

async function stopFrames(page) {
  const times = await page.evaluate(() => {
    const seen = window.__checkSceneFrames;
    window.__checkSceneFrames = null;
    return seen;
  });
  const lengths = times.slice(1).map((time, i) => time - times[i]).sort((a, b) => a - b);
  const share = (part) => Number(lengths[Math.floor((lengths.length - 1) * part)].toFixed(1));
  return { frames: lengths.length, median: share(0.5), p95: share(0.95), worst: share(1) };
}

/** Снимает всю сцену целиком и каждое её место: со старта видно не всё. */
async function lookAround(page) {
  const { width, height } = SCREENS.desktop.viewport;
  const views = await page.evaluate((aspect) => window.__BRICK_ENGINE__.views(aspect), width / height);
  for (const view of views) {
    await page.evaluate((place) => window.__BRICK_ENGINE__.lookFrom(place), view);
    await pause(400);
    await page.screenshot({ path: join(out, `${view.name}.png`) });
  }
  await page.evaluate(() => window.__BRICK_ENGINE__.lookFrom(null));
  return views.map(({ name, shows }) => `${name}.png: ${name.startsWith('whole') ? 'вся сцена' : shows.join('; ')}`);
}

async function openGame(browser, screen) {
  const context = await browser.newContext(SCREENS[screen]);
  const page = await context.newPage();
  const errors = [];
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text().slice(0, 400)));
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(address);
  const menu = screen === 'desktop' ? 'desktop-0-menu.png' : 'phone-menu.png';
  const { problems, seconds, isTooLate, pressed } = await startGame(readPage(page), {
    limitMs: hasVideoCard ? 60000 : 240000,
    onMenu: async () => {
      await page.screenshot({ path: join(out, menu) });
      toLookAt.push(`${menu}: экран до начала игры`);
    },
  });
  if (isTooLate && !hasVideoCard && errors.length === 0) {
    unclear(`${screen}: сцена показалась`, `${problems[0]}. ${NO_VIDEO_CARD}`);
  } else if (!report(!problems, `${screen}: сцена показалась`, problems ? `\n  ${problems.join('\n  ')}` : `за ${seconds} с${pressed.length > 0 ? `, на стартовом экране нажато: ${pressed.join(', ')}` : ''}`)) {
    await page.screenshot({ path: join(out, `${screen}-problem.png`) });
  }
  return { page, errors, isShown: !problems };
}

async function checkDesktop(browser) {
  const { page, errors, isShown } = await openGame(browser, 'desktop');
  if (isShown) {
    await pause(1500);
    const { isFine, place } = await standsStill(page);
    report(isFine, 'герой стоит на опоре', place);
    await page.screenshot({ path: join(out, 'desktop-1-start.png') });
    const hollow = await page.evaluate(() => window.__BRICK_ENGINE__.hollowProps());
    const advice = 'Растяни solids до нарисованного. Нарочно мягкой фигуре дай soft: true';
    report(hollow.length === 0, 'герой не входит внутрь предметов', hollow.length ? `\n  ${hollow.join('\n  ')}\n  ${advice}` : '');

    await startFrames(page);
    for (const [what, isDone] of [['герой прыгает и приземляется', jumps], ['герой бежит', runs]]) {
      const isSeen = await isDone(page);
      if (isSeen || hasVideoCard) report(isSeen, what);
      else unclear(what, NO_VIDEO_CARD);
    }
    await hold(page, 'KeyS', 300);
    for (const key of ['KeyA', 'KeyD']) await hold(page, key, 300);
    // Без видеокарты плавность не судим, и лишние повороты заняли бы минуты
    for (let side = 0; hasVideoCard && side < 4; side += 1) await turnCamera(page);
    const pace = await stopFrames(page);
    const numbers = `обычный кадр ${pace.median} мс, 95 из 100 не дольше ${pace.p95} мс, худший ${pace.worst} мс, всего ${pace.frames}`;
    if (!hasVideoCard) console.log(`--- плавность не судим, браузер рисует без видеокарты: ${numbers}`);
    else report(pace.p95 <= SMOOTH_P95_MS && pace.worst <= SMOOTH_WORST_MS, 'картинка плавная', numbers);

    for (const side of ['2-turned-90', '3-turned-180', '4-turned-270']) {
      await turnCamera(page);
      await page.screenshot({ path: join(out, `desktop-${side}.png`) });
    }
    toLookAt.push('desktop-1-start.png и повороты 2-4: вид игрока на старте', ...(await lookAround(page)));
  }
  report(errors.length === 0, 'desktop: без ошибок в консоли', errors.length ? `\n  ${[...new Set(errors)].join('\n  ')}` : '');
}

async function checkPhone(browser) {
  const { page, errors, isShown } = await openGame(browser, 'phone');
  if (isShown) {
    await pause(1500);
    await page.screenshot({ path: join(out, 'phone-start.png') });
    toLookAt.push('phone-start.png: вид игрока на телефоне');
  }
  report(errors.length === 0, 'phone: без ошибок в консоли', errors.length ? `\n  ${[...new Set(errors)].join('\n  ')}` : '');
}

const NO_VIDEO_CARD = 'браузер рисует без видеокарты и очень медленно';

let server;
let browser;
let address;
let hasVideoCard = false;
try {
  const browserPath = findBrowser();
  if (!browserPath) {
    unclear('игра в браузере', 'на компьютере нет Chrome, Edge или Chromium. Поставь браузер для проверки: pnpm install-browser');
  } else if (build()) {
    const port = await freePort();
    server = await serve(port);
    address = `http://127.0.0.1:${port}/`;
    // Каждому экрану свой браузер: Chrome на Mac с погасшим экраном падает, когда закрывают вкладку
    for (const check of [checkDesktop, checkPhone]) {
      const opened = await openBrowser(browserPath);
      if (!opened) {
        unclear('игра в браузере', `браузер не умеет WebGL 2: ${browserPath}. Поставь другой: pnpm install-browser`);
        break;
      }
      ({ browser, hasVideoCard } = opened);
      if (check === checkDesktop) console.log(`Браузер: ${browserPath}\nРисует: ${opened.card}`);
      await check(browser);
      await browser.close();
    }
  }
} catch (error) {
  report(false, 'проверка дошла до конца', error.stack);
} finally {
  await browser?.close();
  server?.kill();
}
const failed = results.filter(({ isFine }) => isFine === false).length;
const unknown = results.filter(({ isFine }) => isFine === null).length;
writeFileSync(join(out, 'report.json'), JSON.stringify(results, null, 2));
if (toLookAt.length > 0) {
  console.log(`ПОСМОТРИ КАЖДЫЙ СНИМОК, красоту и ошибки в предметах видно только глазами:\n  ${toLookAt.join('\n  ')}`);
}
const verdict = failed
  ? `не прошло ${failed} из ${results.length}`
  : unknown
    ? `ошибок не найдено, но ${unknown} из ${results.length} проверить не вышло, причина выше`
    : `всё хорошо, проверок ${results.length}`;
console.log(`ИТОГ: ${verdict}. Снимки: ${relative(process.cwd(), out)}`);
process.exit(failed ? 1 : unknown ? 3 : 0);
