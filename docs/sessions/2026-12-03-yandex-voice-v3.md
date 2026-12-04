# 2026-12-03 — озвучка Yandex SpeechKit v3

## Goal

Заменить неразборчивую озвучку на новую: Yandex SpeechKit API v3, женский
голос, амплуа friendly/good, буквы с восклицанием, пауза в конце.

## Class

fix

## Changes

- `tts-export/yandex-speechkit/` — v3-экспорт, `request_v3.py`,
  `pad_and_encode.py`, `lines-v3.txt`, `letters-phonemes.csv`.
- `public/voice/` — все 240 OGG + 240 MP3 заменены.
- `src/app.ts`, `package.json` — версия 0.15.0.
- README, STATUS, HANDOFF, voice-plan, voice-script, alphabet-content, log.

## Decisions

- Голос: `dasha`, амплуа `friendly`, скорость 0.9, API v3.
- 0.15.1: по итогам прослушивания выбран `alena` / `good`; все 240 строк
  перегенерированы повторно.
- Буквы: «А!», «Б!», «В!» … вместо фонемных блоков.
- В конце каждого клипа — 300 мс тишины (ffmpeg apad).
- Старые файлы — в git-истории; резервная копия создана вне репозитория.
- Альтернативы: dasha/good, masha/friendly, masha/good, lera/friendly,
  marina/friendly, alena/good, jane/good — сэмплы в `output-v3/voice-samples.html`.

## Checks

- 240 строк: 33 буквы, 39 слогов, 165 слов, 3 фразы.
- 240 OGG + 240 MP3; все ffprobe-валидны.
- `npm test` — 58/58.
- `npm run build` — успешно, precache 504 entries (~4,37 MiB).

## Docs tier

L1

## Next

1. Прослушать живую версию и при необходимости перегенерировать другим голосом.
2. Плейтест на планшете.
