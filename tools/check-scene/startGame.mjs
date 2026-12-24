// Доводит игру до управления героем: нажимает кнопки стартового экрана, пока игра не отдаст управление.
const POLL_MS = 100;
/** Столько картинка стоит без управления, прежде чем считать это стартовым экраном: он может закрыться и сам. */
const MENU_AFTER_MS = 1500;
/** Игре нужно время, чтобы ответить на нажатие. */
const PRESS_EVERY_MS = 1200;

/** Видимые и включённые кнопки страницы, самые большие впереди: главная кнопка экрана обычно крупнее прочих. */
function buttonsOnPage() {
  const shown = (element) => {
    const { width, height, left, top } = element.getBoundingClientRect();
    const [x, y] = [left + width / 2, top + height / 2];
    const onTop = width * height > 0 && document.elementFromPoint(x, y);
    return onTop && (element.contains(onTop) || onTop.contains(element)) ? { x, y, area: width * height } : null;
  };
  return [...document.querySelectorAll('button, [role=button], input[type=button], input[type=submit]')]
    .filter((element) => !element.disabled && element.getAttribute('aria-disabled') !== 'true')
    .flatMap((element) => {
      const place = shown(element);
      const name = (element.innerText || element.value || element.getAttribute('aria-label') || 'без надписи').trim().replace(/\s+/g, ' ').slice(0, 40);
      return place ? [{ ...place, name }] : [];
    })
    .sort((a, b) => b.area - a.area);
}

/** То, что видно на странице сейчас. */
export const readPage = (page) => ({
  problems: () => page.locator('[role=alert] li').allTextContents(),
  hero: () => page.evaluate(() => window.__BRICK_ENGINE__ ?? null),
  buttons: () => page.evaluate(buttonsOnPage),
  click: (x, y) => page.mouse.click(x, y),
  key: (name) => page.keyboard.press(name),
  middle: () => {
    const { width, height } = page.viewportSize();
    return [width / 2, height / 2];
  },
});

/**
 * Ждёт, пока герой не послушается игрока. Стартовый экран проходит как игрок: сначала кнопки, которых ещё не
 * нажимал, потом Enter, пробел и щелчок по середине. `onMenu` зовёт один раз, перед первым нажатием.
 */
export async function startGame(page, { limitMs, onMenu = async () => {}, now = Date.now, pause = (ms) => new Promise((done) => setTimeout(done, ms)) }) {
  const start = now();
  const pressed = [];
  const tried = new Set();
  let waitsSince = null;
  let nextPressAt = 0;
  while (now() - start < limitMs) {
    const problems = await page.problems();
    if (problems.length > 0) return { problems, pressed };
    const hero = await page.hero();
    if (hero?.isLed) return { seconds: ((now() - start) / 1000).toFixed(1), pressed };
    // Мир может ждать нажатия и сам: тогда движка на странице ещё нет, а кнопка уже есть
    const buttons = !hero || hero.isShown ? await page.buttons() : [];
    const isWaiting = hero ? hero.isShown : buttons.length > 0;
    waitsSince = isWaiting ? (waitsSince ?? now()) : null;
    if (isWaiting && now() - waitsSince >= MENU_AFTER_MS && now() >= nextPressAt) {
      if (pressed.length === 0) await onMenu();
      pressed.push(await pressNext(page, buttons, tried));
      nextPressAt = now() + PRESS_EVERY_MS;
    }
    await pause(POLL_MS);
  }
  const how = pressed.length > 0 ? `. Нажато: ${[...new Set(pressed)].join(', ')}` : '';
  return { problems: [`за ${limitMs / 1000} с игра не показалась или не отдала управление${how}`], isTooLate: true, pressed };
}

async function pressNext(page, buttons, tried) {
  const button = buttons.find(({ name }) => !tried.has(name));
  if (button) {
    tried.add(button.name);
    await page.click(button.x, button.y);
    return `«${button.name}»`;
  }
  for (const key of ['Enter', 'Space']) {
    if (tried.has(key)) continue;
    tried.add(key);
    await page.key(key);
    return key === 'Space' ? 'пробел' : key;
  }
  // По кругу: выбор на одном экране открывает другой, где кнопки могут зваться так же
  tried.clear();
  await page.click(...page.middle());
  return 'середина экрана';
}
