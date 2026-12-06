# 2026-12-06 — v0.17.0: главная-аккордеон «Корешки»

## Goal

- Заменить главную-хаб на аккордеон «Корешки» (вариант 05 из
  `design/home-accordion/`): 6 строк-мини-хабов, «Продолжить» внутри строки.
- Научить «Продолжить» помнить последний уровень маджонга и «Красного шарика».

## Class

fix (принятое изменение продукта) → docs L1.

## Changes

- `src/app.ts` — экран `home-hub` переписан на аккордеон; рендер строк и кнопок
  «Продолжить» — проверено Playwright.
- `src/core/home.ts` — `HomeRowId`, `homeRowForGame`, `defaultHomeOpen`,
  `toggleHomeRow`, `resolveMahjongTarget`, `resolveOrderTarget`,
  `resolveRedBallTarget`.
- `src/core/home.test.ts` — 10 тестов: маппинг строк, дефолт по `lastGame`,
  toggle, последний/первый уровень маджонга, переход в следующий раздел,
  сохранённая партия «Порядка», первый уровень без звёзд, last/next шарика.
- `src/core/storage.ts` — `lastMahjongLevel: { mode, index } | null`,
  `lastRedBallLevel: number | null` и миграция.
- `src/styles/home-accordion.css` — корешки, 56/172 px, знаки А/БА/А→Я/✏/М/★.
- `docs/screens/home.webp` — новый аккордеон с открытым «Маджонгом».
- `docs/STATUS.md`, `docs/log.md`, `README.md`, `docs/architecture/overview.md`,
  `docs/alphabet.md`, `docs/order.md`, `HANDOFF.md` — docs sync.

## Decisions

- «Продолжить» больше не живёт на главной отдельной карточкой: каждая строка —
  мини-хаб своей игры, кнопки появляются только в раскрытой строке.
- Открыта ровно одна строка; по умолчанию — последняя игра, а при выключенном
  шарике — «Азбука».
- «Точки» и «Слова» показываются сразу как teaser с disabled «Скоро», чтобы
  карта игр была видна ребёнку и родителю.

## Checks

- `npm test` — 10 файлов, 76 тестов passed.
- `npm run build` — успешно; PWA precache 504 entries (4515.85 KiB).
- Playwright 1280×800, 1024×600, 844×390, 390×844: 6 строк, ровно одна открыта,
  без горизонтального overflow и ошибок консоли; на 1024×600 главная ровно
  600 px.
- Сценарии: «Продолжить» маджонга → игра, `lastMahjongLevel={mode:'letters',
  index:0}`, возврат → строка «Маджонг» открыта, кнопка «Уровень 1»;
  «Продолжить» «Порядка» → `order-game`, `order.current=order1`, возврат →
  «Первый шаг»; шарик → 5 звёзд списаны (12→7), `lastRedBallLevel=0`; азбука →
  режимы 2 и 3; «Скоро» у «Точек» и «Слов» disabled.

## Docs tier

L1.

## Next

1. Плейтест аккордеона на планшете: калибровка высоты строки 56 px под детские
   кнопки.
2. «Точки» и «Слова» — пока teaser; нужны правила, контент и экраны.
3. Механики «Красного шарика», затем микрофон/ASR по `docs/voice-plan.md`.

## Links

- STATUS: `docs/STATUS.md`
- decisions: —
- research: —
- live URL: https://van-hoffen.github.io/bukvy-mahjong/
