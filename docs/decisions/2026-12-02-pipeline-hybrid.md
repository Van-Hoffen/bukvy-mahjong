# ADR: hybrid pipeline and project scaffold

- Date: 2026-12-02
- Status: accepted
- Context: project already has product docs and game-design skills; adding the
  template skeleton must not break the existing workflow.

## Decision

- Use `hybrid` pipeline: PM orchestrates multi-step work; small asks can be
  direct; explicit closeout and evidence.
- Default agent remains `pm-orchestrator`; `project-orchestrator` is an optional
  overlay, not default.
- Docs default tier L1; L2 for voice/privacy/PWA/public contracts; L3 for new
  subsystems.
- Keep game-design skills in `.opencode/skills`; add `project-docs`.
- Global skills stay in `~/.config/opencode/skills`; do not duplicate.

## Consequences

- No change to app runtime or child privacy gates.
- Product work uses existing tests/build/Playwright gates.
- Deploy still requires explicit request.
- Future template updates are merged manually; see
  `docs/guides/project-template.md`.
