# Project skills — Буквы

Project root: `/home/pmb/mahjong-project`.
Global skills are not duplicated here; project skills override global on the same ID.

## Project skills

| ID | Path | Purpose |
|----|------|---------|
| `project-docs` | `.opencode/skills/project-docs/` | docs layout, session notes, STATUS/log/HANDOFF rules |
| `core-loop-designer` | `.opencode/skills/core-loop-designer/` | core loop, sessions, decisions, attrition risks |
| `level-encounter-planner` | `.opencode/skills/level-encounter-planner/` | level pacing, difficulty ramps, variety |
| `game-balance-analyst` | `.opencode/skills/game-balance-analyst/` | hearts/hints/stars economy, difficulty presets |
| `player-experience-modeler` | `.opencode/skills/player-experience-modeler/` | MDA, SDT, flow, emotional arc |
| `ui-ux-systems-designer` | `.opencode/skills/ui-ux-systems-designer/` | HUD, touch targets, feedback, onboarding |
| `rules-formalizer` | `.opencode/skills/rules-formalizer/` | precise rules, edge cases, state machines |
| `game-detail-bar` | `.opencode/skills/game-detail-bar/` | presentation, feedback, sound, animation, mobile, QA |

## Global skills available in this workspace

Expected under `~/.config/opencode/skills`:

| ID | Use |
|----|-----|
| `project-orchestration` | PM loop, inventory, delegation, verification |
| `docs-packet` | brief for docs agent |
| `session-handoff` | STATUS/HANDOFF/session closeout |
| `technical-writing` | write/edit docs |
| `docs-sync-audit` | docs vs code drift |
| `documentation-strategy` | docs system planning |
| `api-documentation` | API/OpenAPI docs |
| `writing-plans` | multi-step implementation plans |
| `test-driven-development` | TDD when implementing |
| `systematic-debugging` | bug investigation |
| `verification-before-completion` | evidence gate |
| `subagent-driven-development` | multi-subagent execution pattern |

## Sources

- Game design pack: `baxatron-git/claude-game-design-suite`
  (`core-loop-designer`, `level-encounter-planner`, `game-balance-analyst`,
  `player-experience-modeler`, `ui-ux-systems-designer`, `rules-formalizer`).
- Quality bar: `Xyloforge/claude-game-skills` (`game-detail-bar`).
- Project docs skill: local adaptation of `/home/pmb/template-project`.

When updating a skill, keep its `SKILL.md` frontmatter `name` and `description`
intact, and record the source/date in `docs/guides/skills.md`.

Подробнее: `docs/guides/skills.md`.
