# Режим «Картинка → первая буква» — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make alphabet mode 3 a clear picture-to-first-letter game and exclude it from the coin economy.

**Architecture:** Keep the existing `answerAlphabetLetter` flow and learning statistics, but render mode 3 answer cards as letters only. Restrict coin streak advancement, hint toggle, and economy copy to mode 2 (`Найди букву`).

**Tech Stack:** TypeScript template rendering, existing CSS, Vitest and Playwright.

**Spec:** User-approved behavior in conversation: show a picture/word, answer with a letter-only card, and never award coins in mode 3.

## Global Constraints

- Mode 3 remains playable and is not removed.
- The question shows the target picture and word context.
- Answer cards in mode 3 contain letters only; no answer pictures or emoji.
- Mode 3 does not advance or reset the coin streak and does not show the coin hint toggle.
- Existing mode 2 coin behavior remains unchanged.
- No commit or push before user confirmation.

## Review Focus

- Mode 3 answer content: no `.alphabet-card-picture` or emoji in answer cards.
- Mode 3 correct answer: `ЁЖИК`-style target accepts `Ё` through the existing letter path.
- Mode 3 economy: three correct answers do not change `coins`, `econStars`, or `coinStreak`.
- Mode 2 regression: its hint toggle and coin streak behavior remain available.
- Responsive mode 3: no horizontal overflow and no console errors on required sizes.

### Task 1: Adjust mode 3 rendering and economy gates

**Files:**
- Modify: `src/app.ts` (`advanceCoinStreak`, `answerAlphabetLetter`, `alphabetTemplate`)
- Modify: `src/styles/base.css` only if letter-only mode 3 cards need a dedicated layout class

- [ ] Change `advanceCoinStreak()` to run only when `alphabetMode === 2`.
- [ ] Reset the coin streak on wrong answers only for mode 2.
- [ ] Render mode 3 answer cards with the existing letter-card visual and without picture/emoji markup; retain mode 2 cards unchanged.
- [ ] Change the mode 3 prompt copy to «Найди первую букву» and keep the target picture visible.
- [ ] Render the hint toggle only for mode 2.
- [ ] Keep mode 3 learning evidence/statistics and correct/wrong feedback intact.

### Task 2: Verify behavior

- [ ] Run `npx tsc --noEmit`.
- [ ] Run `npm test -- --run`.
- [ ] Run `npm run build`.
- [ ] Use Playwright with a fresh profile to inspect mode 3: answer cards are letter-only, prompt contains a target image, and mode 3 has no hint toggle.
- [ ] Exercise three correct mode 3 answers and verify coin fields are unchanged; verify mode 2 still exposes the coin/hint controls.
- [ ] Check 1280×800, 1024×600, 844×390, and 390×844 for no overflow or console/page errors.

### Task 3: Record local change

- [ ] Update `docs/STATUS.md`, `docs/log.md`, and `HANDOFF.md` with the local mode change and fresh verification evidence.
- [ ] Explicitly state that commit/push/publication remain pending user confirmation.
