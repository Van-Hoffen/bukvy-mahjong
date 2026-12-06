# Буквы — правила проекта

Глобальная конституция: `~/.config/opencode/AGENTS.md`.
Этот файл уточняет доменные правила и Definition of Done.

## Назначение

**Буквы** (`bukvy-mahjong`) — детская маджонг-игра для изучения русского
алфавита, 5–7 лет. Целевое устройство — Android-планшет, PWA, офлайн.

## Не цель

- Не онлайн-игра, не социальная сеть, не сбор детских данных.
- Не «логопедический тренажёр» с обещанием идеального произношения.
- Не замена родителю и не бесконечная сессия без ограничений.

## Domain gates

- **Приватность ребёнка:** никаких аккаунтов, рекламы и аналитики по умолчанию.
  Голос — только локально, без загрузки аудио. Не добавлять сетевые вызовы в
  рантайме без явного решения.
- **Сеть:** игра работает офлайн после установки. Обновления — через GitHub
  Pages. Не добавлять CDN/шрифты/иконки из сети.
- **Голос:** не заявлять, что распознавание работает, пока нет evidence спайка.
  Критерии — `docs/voice-plan.md`.
- **Прогресс:** сброс только через родительский экран с подтверждением.
- **Git:** после принятых изменений сразу: `npm test` → `npm run build` →
  commit → push в `main` (публикация GitHub Pages). Не пушить только по явной
  просьбе пользователя. Секреты, `refs/`, `node_modules/`, `dist/` не коммитить.
- **Секреты:** не коммитить токены, `refs/`, `node_modules/`, `dist/`.

## Definition of Done

1. Acceptance из задачи выполнен.
2. `npm test` и `npm run build` проходят; для UI — Playwright-проверка.
3. Docs tier L1+ обновлён (`STATUS`, `log` при значимой сессии).
4. Нет секретов и лишних файлов в diff.
5. Для голоса — есть измеренные цифры, а не «кажется, работает».

## Роли

Primary: **`pm-orchestrator`** (global). Optional project overlay:
`.opencode/agents/project-orchestrator.md` — не default, используется только
если нужен project-named primary.

| Role | Agent |
|------|-------|
| Explore | `code-explorer` |
| Implement | `implementer` |
| Review | `reviewer` |
| Docs | `docs-writer` + skill `project-docs` |
| Research | `researcher` |
| Mockups / UI variants | `mockup-designer` (global) |

## Pipeline

Утверждён: `docs/PIPELINE.md` (`approved: true`, `mode: hybrid`, docs L1).
Цикл: classify → plan → implement → tests → review (по риску) → verify →
docs tier → handoff → deploy (только по явному заданию).

Для рискованных изменений (ASR, приватность, платежи) — остановиться и
согласовать с пользователем.

## Документация и шаблоны

- Карта docs: `docs/index.md`.
- Текущая правда: `docs/STATUS.md`; история: `docs/log.md`.
- Сессии: `docs/sessions/`; решения: `docs/decisions/`; research:
  `docs/research/`; how-to: `docs/guides/`.
- Шаблоны: `docs/templates/` (session, docs packet, research brief).
- Шаблон проекта и правила обновления: `docs/guides/project-template.md`.
- Skills inventory: `.opencode/SKILLS.md`; источники и обновление:
  `docs/guides/skills.md`.
- Project docs skill: `project-docs`; game-design pack — в `.opencode/skills`.

## Проверки

- `npm test` и `npm run build` — обязательны для кода.
- UI: Playwright на 1280×800, 1024×600, 844×390, 390×844; без ошибок консоли
  и горизонтального overflow.
- Голос/ASR: только измеренные цифры, не «кажется, работает».
