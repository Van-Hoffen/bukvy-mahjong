# Детское главное меню — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the home accordion with an extensible child-friendly game-card grid and a separate bonus-games section.

**Architecture:** Keep `App.homeTemplate()` as the source of the screen and use two data-driven arrays of card descriptors (main games and bonus games). Existing `data-action` routes remain unchanged; CSS owns responsive grid layout and card presentation.

**Tech Stack:** TypeScript, template strings, existing CSS, Vitest/Playwright.

**Spec:** `docs/superpowers/specs/2026-12-12-child-home-grid-design.md`

## Global Constraints

- Main order: Азбука → Порядок → Маджонг → Точки → Слова.
- Красный шарик appears only under «Бонусные игры».
- Rules left/top; Settings right/top; remove `5–7 лет · без интернета`.
- Preserve existing routes, progress, offline behavior, and touch targets.
- No commit or push before user confirmation.

## Review Focus

- Main and bonus card order — assert DOM order in the home-screen test.
- Existing `data-action` routes — click smoke test for each enabled card.
- Bonus-only placement — assert no main-grid red-ball card.
- Narrow layouts — assert no horizontal overflow at all four required sizes.
- Hidden/disabled content — disabled «Слова» card must remain visibly non-actionable.

### Task 1: Replace home template with data-driven game cards

**Files:**
- Modify: `src/app.ts` (`homeTemplate`)
- Modify: `src/styles/home-accordion.css` or add home card styles in `src/styles/home-accordion.css`

- [ ] Define main-game and bonus-game descriptors inside `homeTemplate` with exact order and existing `data-action` values.
- [ ] Render the top navigation with Rules/profile on the left and Settings on the right.
- [ ] Render main cards and bonus cards from descriptor arrays; keep «Слова» disabled and «Красный шарик» in bonus only.
- [ ] Remove footer note and old accordion-only markup.
- [ ] Add responsive card-grid styles for tablet and phone.

### Task 2: Verify UI and routes

**Files:**
- Test: existing Vitest/Playwright QA flow; no product test fixture required unless an existing test needs extension.

- [ ] Run `npx tsc --noEmit`.
- [ ] Run `npm test -- --run`.
- [ ] Run `npm run build`.
- [ ] Use Playwright at 1280×800, 1024×600, 844×390, and 390×844 to assert card order, labels, no overflow, and no console/page errors.

### Task 3: Update project docs

**Files:**
- Modify: `docs/STATUS.md`, `docs/log.md`, `HANDOFF.md`

- [ ] Record the accepted local UI change and verification evidence.
- [ ] Explicitly note that commit/push/publication remain pending user confirmation.
