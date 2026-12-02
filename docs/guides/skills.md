# Скиллы проекта

Inventory: `.opencode/SKILLS.md`.

## Project skills

| ID | Source | Use |
|----|--------|-----|
| `project-docs` | local adaptation of template | docs layout, sessions, STATUS/log/HANDOFF |
| `core-loop-designer` | `baxatron-git/claude-game-design-suite` | core loop and session structure |
| `level-encounter-planner` | same | level pacing and difficulty |
| `game-balance-analyst` | same | hearts/hints/stars, run balance |
| `player-experience-modeler` | same | MDA/SDT/flow for 5–7 years |
| `ui-ux-systems-designer` | same | HUD, touch, onboarding, feedback |
| `rules-formalizer` | same | precise rules and edge cases |
| `game-detail-bar` | `Xyloforge/claude-game-skills` | presentation, sound, animation, QA |

## Global skills

Expected in `~/.config/opencode/skills`:

`project-orchestration`, `docs-packet`, `session-handoff`,
`technical-writing`, `docs-sync-audit`, `documentation-strategy`,
`api-documentation`, `writing-plans`, `test-driven-development`,
`systematic-debugging`, `verification-before-completion`,
`subagent-driven-development`.

Do not duplicate global skills in `.opencode/skills` unless the project needs
an override. Project skill with the same ID wins.

## Update rules

1. Keep `SKILL.md` frontmatter `name` and `description`.
2. Record source and date here.
3. Do not add secrets, tokens, personal data or absolute machine paths.
4. If a skill changes project behavior, add a decision in `docs/decisions/`.
5. Verify with `npm test`/`npm run build` only if the skill touches code paths;
   skills themselves are docs/meta.

## Checks

```bash
find .opencode/skills -maxdepth 2 -name SKILL.md -print | sort
sed -n '1,20p' .opencode/skills/<id>/SKILL.md
```

## Licensing

Game-design skills are third-party. Before redistributing the repository, check
the upstream license for `baxatron-git/claude-game-design-suite` and
`Xyloforge/claude-game-skills`, and keep attribution in `.opencode/SKILLS.md`.
If a license is missing or unclear, use the skill locally and do not publish it
as part of the project.
