# 2026-12-12 — v0.21.0: учебный прогресс и родительский экран

## Goal

- Заменить алфавитную таблицу «попытки/правильные» расширяемым учебным
  прогрессом по буквам, слогам и словам.
- Показать родителю статусы букв и разбивку по играм, не теряя старый прогресс.

## Class

feature (принятое изменение продукта) → docs L1.

## Changes

- `src/core/learning-progress.ts` — контракт `LearningEvidence`, агрегаты,
  `directSuccesses`, `readingSuccesses`, контекст слогов/слов, статусы,
  нормализация и границы.
- `src/core/parent-progress.ts` — карточки 33 букв, фильтры, итоги, освоенные
  токены, порядок источников с будущими ключами.
- `src/core/storage.ts` — поле `learning`, нормализация, миграция старого
  `alphabet.stats` только в `letter`-токены.
- `src/app.ts` — адаптеры азбуки, маджонга, «Порядка» и «Точек»; новый блок
  «Что уже получается»; настройки в сворачиваемых секциях; старая таблица
  удалена.
- `src/styles/parent-progress.css` — сводка, карточки, деталь, настройки.
- Docs sync: `docs/learning-progress.md`, `docs/STATUS.md`, `README.md`,
  `HANDOFF.md`, `docs/architecture/overview.md`, `docs/index.md`, `docs/log.md`,
  decision и эта сессия.

## Decisions

- Прямое узнавание буквы — только режимы 2/3 азбуки. «Порядок», «Точки»,
  слоги и слова дают контекст и сами по себе не поднимают статус.
- Маджонг классифицируется по лицам пары; «картинка + картинка» не даёт события.
- `readingSuccesses` — только `word-pair` и `word-picture-match` при
  `kind = 'word'`.
- Старая таблица мигрирует только в прямое узнавание букв, не в слоги/слова.
- Обоснование — `docs/decisions/2026-12-12-learning-progress-contract.md`.

## Checks

- `npm test` — **15 файлов / 147 тестов passed**.
- `npm run build` — успешно; precache **688 entries (8885.32 KiB)**.
- Playwright 1280×800, 1024×600, 844×390, 390×844: сводка, карточки, фильтр,
  деталь буквы, сворачиваемые настройки; горизонтального overflow и ошибок
  консоли нет.
- Скриншоты: `docs/screens/parent-progress.webp`,
  `docs/screens/parent-letter.webp`.
- Ветка `learning-progress`, версия 0.21.0. Живой `main` — 0.20.0; 0.21.0 **не
  смержена и не опубликована**. Предпросмотр — `http://192.168.1.107:5174/`
  (dev-сервер из worktree, локальная сеть).

## Docs tier

L1.

## Next

1. Проверить родительский экран на планшете вместе с пользователем.
2. После подтверждения — merge в `main` и публикация 0.21.0 на GitHub Pages.
3. Отложено: событие для «картинка + картинка» не добавлять; калибровка порогов
   статусов по реальным детям; режим 4 азбуки остаётся выключенным.

## Links

- `docs/learning-progress.md`
- `docs/STATUS.md`
- `docs/decisions/2026-12-12-learning-progress-contract.md`
- `docs/architecture/overview.md`
