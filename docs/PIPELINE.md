# Pipeline — Буквы

```yaml
approved: true
approved_on: 2026-12-02
mode: hybrid
docs_default_tier: L1
primary_agent: pm-orchestrator
project_agent_overlay: .opencode/agents/project-orchestrator.md
```

Проект собран из `/home/pmb/template-project` и адаптирован под детскую
офлайн-игру. Global constitution: `~/.config/opencode/AGENTS.md`.

## Modes

| Mode | Behavior |
|------|----------|
| `hybrid` | PM orchestrates multi-step work; small asks can be direct; explicit closeout |
| `pm-strict` | Almost all work through orchestrator + subagents |
| `build-closeout` | Implement freely; mandatory docs/handoff at session end |

**Выбран `hybrid`:** маленькие правки можно делать напрямую, но изменения
уровней, генератора, голоса и PWA проходят план → проверки → docs → deploy.

## Default loop

```
classify → plan → implement → tests → review (по риску) → verify → docs tier → handoff
```

- `fix` / `meta` / `ops`: plan for multi-step; evidence before completion.
- `research`: researcher → Research Brief → fit-check.
- `docs-only`: project-docs + docs-packet.
- `danger`: stop and ask (child data, production, secrets, destructive).

## Verification gate

For every accepted code change:

```bash
npm test
npm run build
```

For UI changes also:

- Playwright at 1280×800, 1024×600, 844×390, 390×844.
- No console errors, no horizontal overflow.
- Check the affected flow end-to-end (levels, hearts/hints, mini-games,
  fullscreen, update button).

## Deploy gate

- GitHub Pages deploy only on explicit user request.
- `npm test` + `npm run build` must pass before push.
- After deploy: wait for GitHub Actions, verify live version and the changed
  flow; report commit hash and live URL.
- Never commit `refs/`, `err/`, `node_modules/`, `dist/`, tokens or raw PII.

## Docs tiers

Default **L1**. Use **L2** for:

- voice/ASR and child privacy;
- PWA/update/caching;
- data model and progress migrations;
- public contract (levels, words, voice manifest).

Use **L3** for a new subsystem or breaking change (endless mode, new runtime).

Docs sinks: `docs/index.md`, `STATUS.md`, `log.md`, `sessions/`, `decisions/`,
`research/`, `guides/`, `architecture/`, `templates/`, `HANDOFF.md`.

## Subagents

Prefer global IDs:

| Role | Agent |
|------|-------|
| Explore | `code-explorer` |
| Implement | `implementer` |
| Review | `reviewer` |
| Docs | `docs-writer` + skill `project-docs` |
| Research | `researcher` |

Project overlay `project-orchestrator` is optional; default remains
`pm-orchestrator` in `opencode.jsonc`.

## Skills

Project skills: `.opencode/SKILLS.md` (game design pack + `project-docs`).
Global skills are expected from `~/.config/opencode/skills`; do not duplicate
them in the project unless a project-specific override is needed.

## Templates

Local templates: `docs/templates/`:

- `session.md` — session note;
- `docs-packet.md` — brief for docs agent;
- `research-brief.md` — research output.

## Approval

Approved by the project owner on 2026-12-02 as part of the template/pipeline
initialization request. Change mode only through a new explicit decision in
`docs/decisions/`.
