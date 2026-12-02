# Docs Packet — Буквы

## Project
- Name: Буквы (`bukvy-mahjong`)
- Root: `/home/pmb/mahjong-project`
- Docs root: `docs`
- Live: https://van-hoffen.github.io/bukvy-mahjong/
- Repo: https://github.com/Van-Hoffen/bukvy-mahjong

## Session
- Date:
- Slug:
- Tier: L1 | L2 | L3

## Changes
-

## Decisions
-

## Checks
- `npm test`
- `npm run build`
- Playwright: sizes, flows, console errors, overflow
- Voice/ASR: measured evidence, if applicable

## Known limits / open questions
-

## Likely affected pages
- `docs/STATUS.md`
- `docs/log.md`
- `docs/sessions/…`
- `docs/words.md` / `docs/minigames.md` / `docs/voice-plan.md` — if content changed
- `docs/run-mode.md` — if generator/run rules changed

## Constraints
- No secrets, tokens, raw PII, absolute machine paths.
- No child data, accounts, ads, analytics or cloud runtime calls.
- Append-only `log.md`.
- Do not edit code, `.opencode/` agents/skills or `AGENTS.md`.
