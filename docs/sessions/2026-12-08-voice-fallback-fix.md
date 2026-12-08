# 2026-12-08 — v0.19.3: озвучка победы больше не уходит в браузерный TTS

## Goal

- Вернуть локальную озвучку буквы после победы в «Точках»: игрок слышал
  роботизированный `speechSynthesis` вместо клипа Yandex, хотя файлы
  `public/voice/letters/*.ogg` были корректны.
- Убрать ту же ошибку в похвале «Порядка».
- Сделать стандартное поощрение «Молодец!» локальным.

## Class

fix (принятое изменение продукта) → docs L1.

## Причина

В `finishDots` клип запускался **до** `this.render()`: `render()` →
`destroyBoard()` → `closeAlphabetCard()` вызывал `voice.stop()`, только что
созданный `<audio>` ставился на паузу, `playUrl` ловил
`AbortError: The play() request was interrupted by a call to pause()` и уходил в
`speechSynthesis`. В `finishOrder` порядок был таким же — похвала обрывалась.

## Changes

- `src/app.ts` — `finishDots`: `this.render()` → затем
  `voice.speakToken(letter, 'letter')`; `finishOrder`: `this.render()` → затем
  `voice.playPraise(...)`.
- `src/app.ts` — `closeAlphabetCard()` вызывает `voice.stop()` только если в DOM
  есть `[data-alphabet-card]`; обычный `render()` больше не глушит звук.
- `src/core/voice.ts` — стандартное «Молодец!» (`praiseText` пустой или равен
  «Молодец!») играет локальный `phrases/well-done.ogg`; произвольная фраза
  родителя остаётся на `speechSynthesis`; своя запись важнее обоих.
- `src/core/voice.ts` — формат-фолбэк в `playUrl`: при `error`/отклонённом
  `play()` для `.ogg` тот же клип повторяется как `.mp3`
  (`allowFormatFallback: false` на повторе), и только потом — `speakFallback`.
- Docs sync: `docs/STATUS.md`, `README.md`, `HANDOFF.md`, `docs/dots.md`,
  `docs/voice-plan.md`, `docs/architecture/overview.md`, `docs/log.md`,
  decision и эта сессия.

## Decisions

- Голос запускается после рендера, а не до него: рендер — не повод глушить звук.
- `voice.stop()` привязан к реальной карточке азбуки, а не к любому `render()`.
- «Молодец!» — локальный клип; для произвольного родительского текста клипа нет,
  поэтому там остаётся TTS.
- OGG → MP3 → TTS: локальный резерв важнее браузерного синтеза.
- Обоснование — `docs/decisions/2026-12-08-voice-fallback-fix.md`.

## Checks

- `npm test` — 12 файлов, **95 тестов passed**.
- `npm run build` — успешно; precache **656 entries (7443.76 KiB)**.
- Playwright с инструментированием `HTMLMediaElement.play` и
  `speechSynthesis.speak`:
  - победа в «Точках» за Б → `voice/letters/b.ogg`, `play()` resolved,
    `speechSynthesis.speak` — **0** вызовов;
  - `voice.playPraise('Молодец!', null)` → `voice/phrases/well-done.ogg`,
    `play()` resolved, TTS — **0** вызовов;
  - принудительный сбой `voice/letters/b.ogg` → играет `voice/letters/b.mp3`,
    TTS — **0** вызовов.
- Живая версия — 0.19.2 (commit `9963489`); 0.19.3 не задеплоена.

## Docs tier

L1.

## Next

1. Выпустить 0.19.3 (`npm test` → `npm run build` → commit → push) и проверить
   на планшете: буква в «Точках» звучит локально, браузерного TTS нет.
2. Плейтест пяти голосовых клипов (Б/И/О/У/Ы) на планшете.

## Links

- STATUS: `docs/STATUS.md`
- ТЗ: `docs/dots.md`
- decision: `docs/decisions/2026-12-08-voice-fallback-fix.md`
- architecture: `docs/architecture/overview.md`
- voice: `docs/voice-plan.md`
