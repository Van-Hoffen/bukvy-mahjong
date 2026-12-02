# Шаблон проекта и как его обновлять

Проект собран из `/home/pmb/template-project` и адаптирован под «Буквы».
Шаблон — каркас, а не источник продуктовых правил.

## Что взято из шаблона

| Путь | Что сделано |
|------|-------------|
| `opencode.jsonc` | project default `pm-orchestrator`; global default не меняется |
| `.opencode/SKILLS.md` | inventory project/global skills |
| `.opencode/skills/project-docs/` | docs layout и session rules |
| `.opencode/agents/project-orchestrator.md` | optional thin overlay, не default |
| `docs/PIPELINE.md` | approved `hybrid`, L1, verification/deploy gates |
| `docs/index.md` | карта документации |
| `docs/templates/` | session, docs packet, research brief |
| `docs/sessions/`, `decisions/`, `research/`, `guides/`, `architecture/` | knowledge sinks |

## Что осталось проектным

- `AGENTS.md` — domain gates (приватность ребёнка, офлайн, голос, git).
- `README.md` — продукт, уровни, голос, запуск.
- `HANDOFF.md` — точка возврата и следующий шаг.
- `docs/STATUS.md`, `docs/log.md` — текущая правда и история.
- `docs/words.md`, `docs/minigames.md`, `docs/voice-plan.md`,
  `docs/voice-script.md`, `docs/run-mode.md`,
  `docs/game-design-audit.md`.
- Код и тесты: `src/`, `scripts/`, `public/voice/`.

## Как переносить будущие изменения шаблона

1. Сравнить `/home/pmb/template-project` с проектом, не копировать вслепую.
2. Переносить только инфраструктурные файлы: docs layout, templates,
   pipeline fields, skills inventory.
3. Не перезаписывать `AGENTS.md`, `HANDOFF.md`, `STATUS`, `log`, продуктовые
   docs и код.
4. Не менять global `~/.config/opencode` и default agent у других проектов.
5. После переноса: `npm test`, `npm run build`, обновить `docs/log.md` и
   `HANDOFF.md`.

## Чего шаблон не делает

- Не добавляет MCP, токены и секреты.
- Не копирует domain skills (1С, деньги, sysadmin).
- Не включает аналитику, аккаунты или сетевые вызовы.
- Не заменяет проектные gates и Definition of Done.
