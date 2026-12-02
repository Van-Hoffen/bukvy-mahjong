# 2026-12-02 — шаблон, пайплайн и скиллы

## Goal

Дополнить проект каркасом из `/home/pmb/template-project`, инициализировать
project skills и актуализировать информацию о шаблонах и пайплайне.

## Class

meta / docs-only

## Changes

- `opencode.jsonc` — project default `pm-orchestrator`.
- `.opencode/SKILLS.md` — inventory project/global skills.
- `.opencode/skills/project-docs/SKILL.md` — project docs skill.
- `.opencode/agents/project-orchestrator.md` — optional overlay, not default.
- `docs/PIPELINE.md` — approved `hybrid`, L1, verification/deploy gates.
- `docs/index.md` — docs map.
- `docs/templates/` — session, docs packet, research brief.
- `docs/guides/project-template.md`, `docs/guides/skills.md`.
- `docs/sessions/`, `docs/decisions/`, `docs/research/`, `docs/architecture/`.
- `AGENTS.md`, `HANDOFF.md`, `README.md`, `docs/STATUS.md`, `docs/log.md` —
  ссылки и актуализация.

## Decisions

- Pipeline mode: `hybrid`; docs default L1.
- Default agent remains `pm-orchestrator`; `project-orchestrator` is optional.
- Project game-design skills stay; `project-docs` added.
- Commit/push remains only on explicit request.

## Checks

- `find .opencode/skills -name SKILL.md` — all project skills present.
- `npm test` — 28/28.
- `npm run build` — success.
- No secrets or child data added.

## Docs tier

L1 (meta/docs); no product code changed.

## Next

1. Endless mode generator/UI (product next step).
2. Playtest 150 levels and five mini-games.
3. TTS asset replacement using `docs/voice-script.md`.

## Links

- `docs/PIPELINE.md`
- `docs/index.md`
- `.opencode/SKILLS.md`
- `HANDOFF.md`
