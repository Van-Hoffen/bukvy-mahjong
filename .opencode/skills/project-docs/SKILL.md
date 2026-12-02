---
name: Буквы docs
description: Project documentation layout and session update rules for bukvy-mahjong. Use when updating docs/, STATUS, log, sessions, PIPELINE, decisions or HANDOFF (project-docs, STATUS, session note).
---

# project-docs — Буквы

## Layout

- `docs/index.md` — map
- `docs/STATUS.md` — current truth (short)
- `docs/log.md` — append-only
- `docs/PIPELINE.md` — approved pipeline
- `docs/sessions/` — session notes
- `docs/decisions/` — decisions/ADR
- `docs/research/` — research briefs
- `docs/guides/` — how-to, template and skills notes
- `docs/architecture/` — how the system works
- `docs/templates/` — local templates
- `docs/screens/` — UI screenshots
- `docs/voice-plan.md`, `docs/voice-script.md`, `docs/voice-lines.csv`
- `docs/words.md`, `docs/minigames.md`, `docs/run-mode.md`,
  `docs/game-design-audit.md`
- `HANDOFF.md` — resume point (may stay outside git)
- `AGENTS.md` — project rules and domain gates

## Workflow

1. Expect a **Docs Packet** from the orchestrator (skill `docs-packet`).
2. Load `technical-writing` for style; tier from packet (L0–L3).
3. Update only affected pages; do not rewrite the whole vault.
4. `log.md` — append only. `STATUS.md` — current truth, not history.
5. No secrets, tokens, raw PII, or absolute machine paths in docs.
6. Do not edit code, `.opencode/` agents/skills, `AGENTS.md`, or commit.

## Project checks to cite

- `npm test` — generation/solvability and game rules.
- `npm run build` — TypeScript + Vite + PWA.
- Playwright — UI at 1280×800, 1024×600, 844×390, 390×844.
- For voice: measured evidence, not “sounds fine”.

## Domain gates

- Child privacy: no accounts, ads, analytics, cloud runtime calls.
- Offline: no CDN/fonts/icons/network at runtime.
- Voice: never claim ASR works without measured evidence.
- Git: commit/push only on explicit request.

## Session note minimum

- Goal / class of work
- Changes + file paths
- Evidence (commands, exit codes, screenshots)
- Decisions
- Next steps
- Links to STATUS / decisions / research
