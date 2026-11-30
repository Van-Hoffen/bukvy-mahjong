# Журнал

## 2026-11-30 — M1: играбельный прототип

- Создан проект `bukvy-mahjong`: Vite + TypeScript + PWA, без фреймворка.
- Собрана тема «зелёный стол» по референсам: тёмно-зелёный фон, ivory-кубики
  с зелёной кромкой, деревянные кнопки, золотые звёзды.
- Реализованы 8 раскладок и 12 уровней; покрыты все 33 буквы.
- Генерация поля обратным ходом guarantees решение; есть тесты.
- Добавлены подсказки, звёзды, прогресс в `localStorage`, звуки Web Audio.
- Добавлены простой и классический режимы, настройки для родителей.
- PWA: manifest, иконки, service worker, `autoUpdate`; проверен офлайн-режим.
- Проверки: `npm test` 13/13, `npm run build`, Playwright smoke + offline.
- Подготовлена документация: README, STATUS, voice plan, HANDOFF.
- Опубликовано на GitHub Pages: https://van-hoffen.github.io/bukvy-mahjong/
  (репозиторий `Van-Hoffen/bukvy-mahjong`, деплой в ветку `gh-pages`).

### Команды

```bash
npm run dev
npm test
npm run build
npm run preview
```
