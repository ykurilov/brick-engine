// Убирает снимки прошлой проверки: снимок неудачи, которой больше нет, сбивает с толку.
import { readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

/** Имена, которые даёт снимкам сама проверка. */
const OUR_SHOTS = /^(?:desktop-(?:0-menu|1-start|2-turned-90|3-turned-180|4-turned-270|problem)|phone-(?:menu|start|problem)|(?:whole|place)-\d+)\.png$/;

export function removeOldShots(folder) {
  for (const file of readdirSync(folder, { withFileTypes: true })) {
    if (file.isFile() && OUR_SHOTS.test(file.name)) rmSync(join(folder, file.name));
  }
}
