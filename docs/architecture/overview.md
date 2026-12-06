# Архитектура — обзор

**Updated:** 2026-12-06, v0.17.0.

## Runtime

- **Vite + TypeScript + DOM/CSS**, PWA.
- Точка входа: `src/main.ts` → `App` (`src/app.ts`).
- Экраны: home-hub, mahjong, levels, game, settings, rules, run, alphabet,
  order, order-game, profiles, redball.
- Главная — аккордеон «Корешки»: 6 строк (Азбука, Маджонг, Порядок, Точки,
  Слова, Красный шарик), открыта ровно одна. По умолчанию — строка последней
  игры (`progress.lastGame`; если «Красный шарик» выключен — «Азбука»).
  «Продолжить» живёт внутри раскрытой строки, отдельной карточки нет.
- Логика строк и целей — `src/core/home.ts`: `homeRowForGame`,
  `defaultHomeOpen`, `toggleHomeRow`, `resolveMahjongTarget`,
  `resolveOrderTarget`, `resolveRedBallTarget`.
- PWA: `vite-plugin-pwa`, service worker, GitHub Pages.
- Никаких сетевых вызовов в рантайме: шрифты, иконки и голос — локально.

## Core

| Модуль | Ответственность |
|--------|-----------------|
| `src/core/letters.ts` | алфавит, названия, акценты, разбиение слов |
| `src/core/layouts.ts` | 42 раскладки, этажи, `floorsOf` |
| `src/core/levels.ts` | 150 уровней, разделы, пулы слов/слогов |
| `src/core/board.ts` | геометрия, свободный кубик, пары, решаемость |
| `src/core/game.ts` | лоток, пары, подсказки, звёзды |
| `src/core/storage.ts` | прогресс, звёзды, кошелёк подсказок, настройки |
| `src/core/endless.ts` | генератор забега |
| `src/core/voice.ts` | локальные OGG/MP3 + speechSynthesis fallback |
| `src/core/audio.ts` | Web Audio UI-звуки |
| `src/core/words.ts` | слова-подсказки, варианты, картинки |
| `src/core/rewards.ts` | очки за уровни чтения без фарма |
| `src/core/alphabet-order.ts` | перемешивание, обмен букв и счётчики «Порядка» |
| `src/core/order.ts` | 4 уровня «Порядка», генерация поля/окна 11, звёзды, валидация партии |
| `src/core/home.ts` | строки аккордеона, дефолтная открытая строка, цели «Продолжить» |
| `src/core/profiles.ts` | профили детей, активный ребёнок, списание очков |
| `src/games/redball/` | игра-награда: 30 уровней, Matter.js, частицы, звук |
| `src/games/redball/levels.ts` | детерминированный генератор 30 уровней |

### «Продолжить» и прогресс

- `progress.lastGame` (`alphabet` | `mahjong` | `order` | `redball`) задаёт
  строку, открытую по умолчанию.
- `progress.lastMahjongLevel: { mode, index } | null` — последний запущенный
  уровень маджонга; `progress.lastRedBallLevel: number | null` — последний
  уровень «Красного шарика»; миграция — `src/core/storage.ts`.
- Маджонг: последний уровень, иначе первый незакрытый; если раздел пройден —
  переход в следующий.
- «Порядок»: сохранённая доска `progress.order.current`, иначе первый уровень
  без звёзд.
- «Красный шарик»: последний или первый открытый уровень; вход стоит 5 звёзд,
  при нехватке — тост и экран уровней.

## UI

- `src/ui/board.ts` — отрисовка поля, лоток, полёт, столкновение, осколки,
  очередь ввода.
- `src/ui/icons.ts` — inline SVG.
- `src/styles/base.css`, `game.css`, `hub.css`, `home-accordion.css`,
  `redball.css` — тема, экраны, хаб и карточки выбора, аккордеон главной,
  heart/UI-анимации, игра-награда.

## Данные

- `src/core/word-hints.json`, `word-variants.json`, `picture-hints.json`,
  `picture-words.json` — слова и картинки.
- `src/core/voice-manifest.json` — буквы/слоги/фразы.
- `public/voice/` — OGG/MP3.
- `docs/voice-script.md` + `docs/voice-lines.csv` — сценарий для внешнего TTS.

## Проверки

- `npm test` — генерация всех 150 уровней, решаемость, правила, картинки,
  экономика, генератор забега.
- `npm run build` — `tsc --noEmit` + Vite + PWA.
- Playwright — UI на 4 размерах, без overflow и ошибок консоли.

## Ограничения

- Солвер использует 30-битную маску: **не больше 30 кубиков** на поле.
- Голос — только локальные файлы; ASR не реализован.
- Забег: MVP 0.9.0 — сложности, 3–5 полей, сердца, подсказки и счёт.
- Азбука: 0.16.0 — 33 буквы, режимы 1–3 и скрытый 4, очки, профили, таблица.
- «Порядок»: 0.16.0 — отдельная игра, 4 уровня, `progress.order`, сохранение
  партии; прогрессивная разблокировка уровней отложена.
- Хаб: 0.17.0 — аккордеон «Корешки», 6 строк; «Точки» и «Слова» — заглушки
  со «Скоро»; всё остальное открыто сразу.
- «Красный шарик»: 30 уровней, Matter.js, прогресс по уровням, конечные жизни;
  30-битная маска солвера к нему не относится.
