# 2026-12-08 — v0.19.1: «Точки» — сохранение и загрузка шаблонов букв

## Goal

- Дать родителю резервную копию набора букв «Точек» в файл.
- Вернуть набор из файла на том же или другом устройстве без сети и аккаунтов.

## Class

fix (принятое изменение продукта) → docs L1.

## Changes

- `src/core/dots.ts` — `DOTS_EXPORT_FORMAT = 'bukvy-dots'`,
  `serializeDotsTemplates(templates, now?)`, `parseDotsTemplates(text)` →
  `{ templates, total, valid }`, `mergeDotsTemplates(current, imported)`.
- `src/core/dots.test.ts` — 4 новых теста: roundtrip с фиксированной датой,
  отказ для не-JSON / без `letters` / пустого / только невалидного набора,
  слияние с перезаписью одноимённой буквы, латинские ключи отброшены.
- `src/app.ts` — `downloadDotsTemplates` (`bukvy-dots-YYYY-MM-DD.json`),
  `openDotsImportPicker`, `importDotsFile`, модалка «Загрузить буквы?» с
  действиями «Заменить все» / «Добавить» / «Отмена»; строка файла в
  `dots-editor`; `APP_VERSION = '0.19.1'`.
- `src/styles/dots.css` — строка файла `dots-file-bar` и модалка импорта.
- `package.json` — 0.19.1.
- Docs sync: `docs/dots.md`, `docs/STATUS.md`, `README.md`, `HANDOFF.md`,
  `docs/architecture/overview.md`, `docs/log.md`, decision.

## Decisions

- Свой формат `{format, version, exportedAt, letters}`, а не обмен картинками
  или чужим форматом. Обоснование — `docs/decisions/2026-12-08-dots-files.md`.
- Экспорт выгружает весь сохранённый набор; черновик не попадает.
- Импорт — только с явным выбором «Заменить все» или «Добавить»; молчаливой
  перезаписи нет.
- В файле только буквы: звёзды, `progress.dots`, профили и другие игры не
  переносятся.
- Несохранённый черновик блокирует и экспорт, и импорт.

## Checks

- `npm test` — 11 файлов, **86 тестов passed**; `dots.test.ts` — 10 тестов.
- `npm run build` — успешно; precache **656 entries (7442.26 KiB)**.
- Playwright 1280×800, 1024×600, 844×390, 390×844: строка файла в редакторе;
  скачивание `bukvy-dots-2026-12-08.json`; импорт 33 букв → модалка «В файле
  33 буквы»; «Заменить все» 3→1; «Добавить» 1→2; `{oops` → тост без модалки;
  несохранённый черновик → импорт заблокирован; без overflow и ошибок консоли.
- Скриншоты: `docs/screens/dots-editor.webp` (обновлён),
  `docs/screens/dots-file.webp`.

## Docs tier

L1.

## Next

1. Задеплоить 0.19.1 (`npm test` → `npm run build` → commit → push).
2. Реальные шаблоны родителей: набор букв на планшете и перенос файлом.
3. При необходимости — шаблоны на профиль (сейчас общие).

## Links

- STATUS: `docs/STATUS.md`
- ТЗ: `docs/dots.md`
- decision: `docs/decisions/2026-12-08-dots-files.md`
- architecture: `docs/architecture/overview.md`
