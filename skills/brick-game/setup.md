# Подготовка компьютера

Нужны Node.js 22 или новее и pnpm 10.33.2. Версия pnpm записана в `package.json`, поле `packageManager`: более новый pnpm сам скачает и запустит нужную.

Сначала узнай, что уже есть: `node --version`, `pnpm --version`.

## Node.js подходит, pnpm нет

`npm install -g pnpm@10.33.2`

Не хватает прав — ничего не ставь, а пиши `npx -y pnpm@10.33.2` везде, где написано `pnpm`.

## Node.js нет или он старый

pnpm ставится без Node.js и без прав администратора, а потом сам ставит Node.js.

Mac и Linux:

```sh
curl -fsSL https://get.pnpm.io/install.sh | env PNPM_VERSION=10.33.2 sh -
```

Windows, PowerShell:

```powershell
$env:PNPM_VERSION = '10.33.2'
Invoke-WebRequest https://get.pnpm.io/install.ps1 -UseBasicParsing | Invoke-Expression
```

Открой новый терминал, чтобы команда нашлась, и выполни `pnpm env use --global 22`.

Если защита Windows не пустила этот способ, поставь Node.js командой `winget install OpenJS.NodeJS.LTS` и вернись к предыдущему разделу. Windows спросит у человека разрешение: предупреди его заранее.

## Репозиторий

`git clone https://github.com/ykurilov/brick-engine.git`. Git не обязателен: тот же код лежит в архиве https://github.com/ykurilov/brick-engine/archive/refs/heads/main.zip.

## Обновить движок

Игра в `games/<имя>` при этом остаётся. Мешает только файл-замок `pnpm-lock.yaml`: `pnpm install` записал в него игру. Его правку можно отбросить, он соберётся заново. В корне репозитория:

```sh
git restore pnpm-lock.yaml
git pull --no-rebase
pnpm install
```

- **Конфликт в `pnpm-lock.yaml`.** Бывает, если игра сохранена в Git. `git checkout --theirs pnpm-lock.yaml`, `pnpm install`, `git add pnpm-lock.yaml`, `git commit --no-edit`.
- **Репозиторий скачан архивом.** Распакуй новый архив в новую папку, перенеси в неё `games/<имя>` без `node_modules` и выполни `pnpm install`. Старую папку не удаляй, пока игра не заработала в новой.

Потом проверь игру: `pnpm check-scene games/<имя>`.

## Что может помешать

- **Windows пишет, что выполнение сценариев отключено.** Вызывай `pnpm.cmd` и `npx.cmd` вместо `pnpm` и `npx`.
- **`pnpm install` не может скачать пакет.** Нужен доступ к `registry.npmjs.org`. Файл-замок не удаляй: повтори команду, когда связь появится.
- **`check-scene` не нашла браузер.** `pnpm install-browser` скачает отдельный, только для проверок.
- **Скачанный браузер не запускается на Linux.** Ему не хватает системных библиотек. Их ставит `pnpm exec playwright-core install-deps chromium`, для этого нужны права администратора.
