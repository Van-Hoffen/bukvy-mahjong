# Контракт успеваемости по буквам, слогам и словам — план внедрения

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ввести расширяемую систему учебного прогресса, которая учитывает прямое узнавание букв, слоги, короткие слова и word-picture-пары маджонга, а затем показывает эти данные в новом родительском разделе.

**Architecture:** Игры отправляют типизированное `LearningEvidence` в центральный агрегатор `learning-progress`. Агрегатор хранит компактные агрегаты по токенам и источникам, создаёт контекстные связи составных токенов с буквами и вычисляет статус буквы. Родительский UI читает только агрегаты/вычисленные представления и не знает деталей конкретных игр.

**Tech Stack:** TypeScript, Vitest, существующий `Progress`/localStorage, DOM-шаблоны `src/app.ts`, CSS в `src/styles/`.

**Spec:** `docs/superpowers/specs/2026-12-12-learning-progress-design.md`

## Global Constraints

- Сохранить офлайн-работу: без сетевых вызовов и внешних зависимостей.
- Не смешивать `word + picture` с прямым `letter-recognition`.
- `picture + picture` не создаёт доказательство чтения.
- Составные токены не увеличивают напрямую прямой счётчик узнавания буквы.
- Не ломать существующие `progress.alphabet.stats`, очки, звёзды и профили; нужна безопасная нормализация старого прогресса.
- После принятых кодовых изменений: `npm test` → `npm run build` → commit → push в `main`; для UI проверить 1280×800, 1024×600, 844×390, 390×844.

## Review Focus

- `mixed`: в агрегат попадают только фактические `word-picture-match`, а `picture-match` не считается чтением; тест адаптера маджонга.
- Слоги и слова: `МА`/`МАК` дают контекстные связи, но не `letterRecognition.correct`; тест производных связей.
- Повторные события: повтор не должен создавать новые уникальные достижения, но должен корректно отражать attempts; тест идемпотентности/агрегации.
- Старый `alphabet.stats`: старые attempts/correct сохраняются при миграции; тест нормализации старой и новой схемы.
- Будущий источник: неизвестные `source`/`activity` принимаются без изменения схемы и видны в агрегате; тест расширяемости.

---

## Карта файлов

- Create: `src/core/learning-progress.ts` — типы события, агрегаты, производные связи, статусы и сериализация.
- Create: `src/core/learning-progress.test.ts` — контрактные тесты и тесты миграции/статусов.
- Modify: `src/core/types.ts` — новые поля `Progress` и типы агрегатов.
- Modify: `src/core/storage.ts` — нормализация новой схемы с сохранением старого `alphabet.stats`.
- Modify: `src/app.ts` — отправка evidence из текущих игр и новый родительский экран/представления.
- Modify: `src/styles/` — стили карточек прогресса, фильтров и деталей токена.
- Modify: `src/core/board.ts` или точка разрешения пары — адаптер фактического типа пары маджонга.
- Modify: `src/core/order.ts`/`src/app.ts` — evidence для успешного размещения/завершения «Порядка».
- Modify: `src/core/dots.ts`/`src/app.ts` — evidence для оценки начертания в «Точках».
- Modify: `src/core/home.ts` и родительская навигация — вход в обновлённый экран.
- Modify: `docs/STATUS.md`, `docs/log.md`, `HANDOFF.md`, `docs/architecture/overview.md` — L1 docs sync после принятия.

## Task 1: Контракт и агрегатор учебных результатов

**Files:**
- Create: `src/core/learning-progress.ts`
- Test: `src/core/learning-progress.test.ts`
- Modify: `src/core/types.ts`

**Interfaces:**
- `LearningEvidence { token, kind, source, activity, outcome, quality?, metadata?, occurredAt }`.
- `LearningTokenProgress { token, kind, attempts, successes, mistakes, bestQuality, lastSeen, bySource }`.
- `recordLearningEvidence(progress, evidence): LearningProgress` — чистая операция над агрегатом.
- `deriveLetterContext(progress, token, kind): LetterContext[]` — производные связи для слогов/слов.
- `getLetterStatus(progress, letter): LetterStatus`.
- `getLearningOverview(progress): LearningOverview`.

- [ ] **Step 1: Write failing contract tests**
  - letter recognition success/mistake updates direct source counters;
  - `МА` creates syllable aggregate and context for М/А;
  - `МАК` creates word aggregate and context for М/А/К;
  - `word-picture-match` marks reading success;
  - `picture-match` does not mark reading;
  - unknown source/activity is accepted.
- [ ] **Step 2: Run `npm test -- src/core/learning-progress.test.ts` and confirm failure.**
- [ ] **Step 3: Implement types, token decomposition and aggregation.** Keep direct recognition separate from contextual evidence; clamp `quality` to 0..1; normalize dates/tokens.
- [ ] **Step 4: Add status calculation with explicit provisional thresholds.** Store thresholds in one exported policy object so later playtest can tune them without changing adapters.
- [ ] **Step 5: Run the focused tests, then `npm test`; expected existing tests plus new contract tests pass.**

## Task 2: Storage schema and migration

**Files:**
- Modify: `src/core/types.ts`
- Modify: `src/core/storage.ts`
- Test: `src/core/learning-progress.test.ts` or a storage test file

**Interfaces:**
- `Progress.learning: LearningProgressState` (or project-approved equivalent).
- Existing `Progress.alphabet.stats` remains readable for compatibility during migration.

- [ ] **Step 1: Add failing normalization tests** for missing learning state, malformed token records, and old progress containing only `alphabet.stats`.
- [ ] **Step 2: Run focused storage tests and confirm failure.**
- [ ] **Step 3: Add default state and normalization.** Migrate old per-letter attempts/correct into `letter-recognition` aggregates without inventing syllable/word successes.
- [ ] **Step 4: Ensure round-trip save/load preserves arbitrary future `source` values and does not include raw unbounded event history.**
- [ ] **Step 5: Run `npm test`; verify old profile/progress tests still pass.**

## Task 3: Adapt the alphabet modes

**Files:**
- Modify: `src/app.ts`
- Test: `src/core/learning-progress.test.ts` and existing alphabet tests where appropriate

- [ ] **Step 1: Add failing adapter assertions** for mode 2 (`letter-recognition`) and mode 3 (`picture-letter-recognition`): success and mistake events update the central aggregator, while mode 1 view/open emits no success.
- [ ] **Step 2: Replace direct stats mutation in `answerAlphabetLetter` and `answerAlphabetPicture` with `recordLearningEvidence`; preserve points/bonus behavior.**
- [ ] **Step 3: Keep legacy UI compatibility by deriving old table fields from the new direct-recognition aggregate until the parent UI replacement is complete.**
- [ ] **Step 4: Run alphabet and aggregator tests.**

## Task 4: Adapt Mahjong, including syllables and word-picture

**Files:**
- Modify: `src/app.ts` at pair-resolution/after-match boundary
- Modify: `src/core/board.ts` only if pair face metadata is not available at resolution
- Test: `src/core/learning-progress.test.ts`, existing board tests

**Interfaces:**
- Adapter emits one event per successful pair with `kind` and exact `activity`.
- `faceMode` alone is not sufficient; determine the actual two face types of the resolved pair.

- [ ] **Step 1: Add failing tests/fixtures** for token-token letter pair, syllable pair, `picture-picture`, `word-word`, `word-picture` in `mixed`, and `word-picture` mode.
- [ ] **Step 2: Implement pair classification at the point where both tiles are successfully matched.** Emit:
  - letter pair → `letter-pair`;
  - syllable pair → `syllable-pair`;
  - picture-picture → `picture-match` with no reading evidence;
  - word-word → `word-pair`;
  - word-picture → `word-picture-match`.
- [ ] **Step 3: Ensure wrong attempts do not masquerade as successes and one mixed level does not emit word evidence for its picture-picture pairs.**
- [ ] **Step 4: Run board/learning tests and a Playwright smoke on a letters, syllables and reading level.**

## Task 5: Adapt «Порядок» and «Точки»

**Files:**
- Modify: `src/app.ts`
- Modify: `src/core/dots.ts` only for exported integration types if needed
- Test: `src/core/learning-progress.test.ts`, `src/core/dots.test.ts`, order tests

- [ ] **Step 1: Add failing tests** for a successful order placement/completion and dots results 1/2/3 stars.
- [ ] **Step 2: Emit `alphabet-sequence` evidence for a correctly locked letter in «Порядок» using the letter token.** Do not treat it as direct recognition.
- [ ] **Step 3: Emit `letter-drawing` evidence from the final dots result with quality `stars / 3`; retain existing dots star-wallet economy unchanged.**
- [ ] **Step 4: Verify repeated order/dots evidence updates source aggregates without changing their existing rewards.**

## Task 6: New parent progress screen

**Files:**
- Modify: `src/app.ts`
- Modify: `src/styles/` (new focused stylesheet preferred)
- Modify: parent navigation/action routing
- Test: Playwright smoke script or project UI test fixture

- [ ] **Step 1: Define the parent information hierarchy:** overview counts, filterable А–Я cards, selected-letter details, separate syllable/word reading section, existing settings and reset below.
- [ ] **Step 2: Implement overview from `getLearningOverview`, not from game-specific fields.** Show direct recognition separately from contextual reading, order, dots and Mahjong counts.
- [ ] **Step 3: Implement letter filters by status and a detail panel/card.** Include `word-picture` successes separately from picture-picture matches.
- [ ] **Step 4: Preserve parent gate/profile boundaries and reset semantics; ensure no child-facing navigation leaks into the screen.**
- [ ] **Step 5: Run Playwright at 1280×800, 1024×600, 844×390 and 390×844; verify no horizontal overflow, readable cards and no console errors.**

## Task 7: Review, docs, and verification

- [ ] **Step 1: Run `npm test`.** Expected: all existing tests plus new contract/adapters/migration tests pass.
- [ ] **Step 2: Run `npm run build`.** Confirm no TypeScript errors and PWA build succeeds.
- [ ] **Step 3: Run the full UI smoke matrix and manually inspect mixed word-picture evidence.**
- [ ] **Step 4: Request independent diff review focused on contract boundaries and migration.**
- [ ] **Step 5: Update `docs/STATUS.md`, `docs/log.md`, `HANDOFF.md`, `docs/architecture/overview.md` and this spec if implementation decisions differ.**
- [ ] **Step 6: Only after accepted verification, commit and push according to project rules.**
