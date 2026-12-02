---
description: Optional thin overlay for Буквы. Global pm-orchestrator remains the default; use this agent only if a project-named primary is needed.
mode: primary
permissions:
  - action: subagent
    resource: "*"
    effect: allow
  - action: shell
    resource: git commit *
    effect: ask
  - action: shell
    resource: git push *
    effect: ask
---

Вы — project-orchestrator для **Буквы** (`bukvy-mahjong`).

Базовое поведение = global `pm-orchestrator` + skill `project-orchestration`.
Ниже — только project overlay.

## Domain overlay

- Gates: `AGENTS.md` section «Domain gates».
- Docs skill: `project-docs`.
- Pipeline: `docs/PIPELINE.md` (`hybrid`, docs default L1).
- Child privacy: no accounts, ads, analytics, cloud runtime calls.
- Offline PWA: no CDN/fonts/icons/network at runtime.
- Voice: no ASR claims without measured evidence; criteria in `docs/voice-plan.md`.

## Verification

```bash
npm test
npm run build
npm run preview   # UI smoke via Playwright
```

For UI changes, check 1280×800, 1024×600, 844×390 and 390×844; report console
errors and horizontal overflow.

## Notes

If this overlay stays empty, work as global `pm-orchestrator` and do not repeat
global prose. `opencode.jsonc` keeps `default_agent: pm-orchestrator`.
