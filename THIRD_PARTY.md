# Чужое в этом репозитории

Проект не связан с Roblox Corporation, не одобрен и не поддерживается ею. Файлов Roblox здесь нет.

Код репозитория — под лицензией MIT, текст в [LICENSE](LICENSE). Ниже то, что сделали другие.

## Лежит в репозитории

| Что | Где | Чьё | Лицензия |
|---|---|---|---|
| Модели питомцев: пчела, кот, собака, лиса, панда, пингвин | `engine/assets/pets` | Kenney, набор [Cube Pets](https://kenney.nl/assets/cube-pets) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/): можно всё, автора указывать не обязательно. Мы вшили текстуру набора внутрь каждого файла и убрали лишние анимации, вид моделей не меняли |
| Физика, собранная для браузера | `vendor/physics` | [rapier](https://github.com/dimforge/rapier.js) 0.19.2, © Dimforge EURL. Из файла `rapier.wasm` мы убрали функции, которые движку не нужны, загрузку написали свою, лицензия лежит рядом | Apache-2.0 |
| Правка физики | `patches/rapier3d.patch` | меняет несколько строк библиотеки [rapier](https://github.com/dimforge/rapier.js), чтобы файл физики загружался отдельно | Apache-2.0 |
| Правка движения героя | `patches/ecctrl.patch` | меняет несколько строк библиотеки [ecctrl](https://github.com/pmndrs/ecctrl), © Erdong Chen | MIT |
| Сборка персонажей | `vendor/blockrig` | часть библиотеки [blockrig](https://github.com/dimasma0305/blockrig) 0.5.0, © dimasma0305. Файлы в `src` не менялись, лицензия лежит рядом | MIT |
| Таблица имён и чисел цветов | `vendor/blockrig/src/brickcolor.js` | blockrig взял её из [rbx-dom](https://github.com/rojo-rbx/rbx-dom), © The Rojo Developers | MIT |
| Одежда, причёски и аксессуары | `engine/src/character/blockrigOutfits.ts`, `blockrigProps.ts` | переделаны из [blockrig](https://github.com/dimasma0305/blockrig), © dimasma0305 | MIT |
| Формула случайных чисел для рисунка камня и травы | `engine/src/scenery/craftMaterial.ts`, `worldMaterials.ts` | [Hash without Sine](https://www.shadertoy.com/view/4djSRW), © David Hoskins | MIT |
| Формула случайных чисел для расстановки островов и растений | `engine/src/scenery/seededRandom.ts` | [Mulberry32](https://gist.github.com/tommyettinger/46a874533244883189143505d203312c), Tommy Ettinger | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

Полный текст лицензии MIT для ecctrl, blockrig, rbx-dom и Hash without Sine:

> ecctrl: Copyright (c) 2023-2026 Erdong Chen
>
> blockrig: Copyright (c) 2026 dimasma0305
>
> rbx-dom: Copyright (c) 2018-2025 The Rojo Developers
>
> Hash without Sine: Copyright (c) 2014 David Hoskins
>
> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.

## Ставится при установке

Эти библиотеки в репозитории не лежат, их скачивает `pnpm install`. Первые шесть попадают в собранную игру вместе с тем, от чего зависят сами.

| Библиотека | Зачем | Лицензия |
|---|---|---|
| [three](https://github.com/mrdoob/three.js) | 3D в браузере | MIT |
| [react, react-dom](https://github.com/facebook/react) | экран игры | MIT |
| [@react-three/fiber](https://github.com/pmndrs/react-three-fiber), [drei](https://github.com/pmndrs/drei) | связывают three и React | MIT |
| [@react-three/rapier](https://github.com/pmndrs/react-three-rapier), [@dimforge/rapier3d](https://github.com/dimforge/rapier.js) | физика | MIT, Apache-2.0 |
| [ecctrl](https://github.com/pmndrs/ecctrl) | движение героя | MIT |
| [zustand](https://github.com/pmndrs/zustand) | хранение состояния | MIT |
| [vite](https://github.com/vitejs/vite), [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react), [vitest](https://github.com/vitest-dev/vitest) | сборка и тесты | MIT |
| [typescript](https://github.com/microsoft/TypeScript), [playwright-core](https://github.com/microsoft/playwright) | проверка кода и игры в браузере | Apache-2.0 |
| [@types/react, @types/react-dom, @types/three](https://github.com/DefinitelyTyped/DefinitelyTyped) | подсказки типов | MIT |
