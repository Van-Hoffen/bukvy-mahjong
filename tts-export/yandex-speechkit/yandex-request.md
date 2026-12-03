# Запрос для Yandex SpeechKit

## Текущая версия — API v3

Рабочий вариант: голос `dasha`, амплуа `friendly`, скорость `0.9`, OGG/Opus.
Для сервисного аккаунта — `Authorization: Api-Key ...`, `x-folder-id` не нужен.

```bash
curl -X POST \
  -H "Authorization: Api-Key ${YANDEX_API_KEY}" \
  -H "Content-Type: application/json" \
  --data '{
    "text": "А!",
    "hints": [
      {"voice": "dasha"},
      {"role": "friendly"},
      {"speed": "0.9"}
    ],
    "outputAudioSpec": {
      "containerAudio": {"containerAudioType": "OGG_OPUS"}
    },
    "loudnessNormalizationType": "LUFS"
  }' \
  https://tts.api.cloud.yandex.net/tts/v3/utteranceSynthesis \
  -o letter-a.json
```

Ответ v3 — поток JSON-объектов; `audioChunk.data` — base64. `request_v3.py`
уже склеивает чанки и сохраняет OGG. В конце `pad_and_encode.py` добавляет
300 мс паузы и делает MP3.

## Важно

У SpeechKit **нет свободного текстового style prompt**, как у языковой модели.
Стиль задаётся голосом, эмоцией, скоростью и разметкой текста. Ниже —
готовый API-запрос и голосовой бриф для Playground.

## Голосовой бриф

```text
Тёплый, спокойный женский голос на русском языке, 30–40 лет. Говорит с
ребёнком 5–7 лет: мягко, доброжелательно, без сюсюканья, театральности и
лишних слов. Чистая дикция, темп чуть медленнее обычного, пауза в конце
150–250 мс. Никогда не добавляет вступление, пояснение, название файла или
фразу «это буква». Произносит только текст из строки. Буквы — коротко и
чисто; слоги — слитно; слова — целиком с правильным ударением; фразы
«Молодец!», «Повтори.», «Слушай.» — тепло и подбадривающе. Без музыки, эха,
реверберации и шума.
```

## API v1

```bash
curl -X POST \
  -H "Authorization: Api-Key ${YANDEX_API_KEY}" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  --data-urlencode "text=з+амок" \
  --data "lang=ru-RU" \
  --data "voice=jane" \
  --data "emotion=good" \
  --data "speed=0.9" \
  --data "format=oggopus" \
  --data "sampleRateHertz=48000" \
  --data "folderId=${YANDEX_FOLDER_ID}" \
  "https://tts.api.cloud.yandex.net/speech/v1/tts:synthesize" \
  --output output/ogg/words/zamok.ogg
```

| Параметр | Значение | Зачем |
|---|---|---|
| `lang` | `ru-RU` | русский язык |
| `voice` | `jane` | тёплый женский голос |
| `emotion` | `good` | доброжелательная интонация |
| `speed` | `0.9` | чуть медленнее обычного |
| `format` | `oggopus` | OGG/Opus для игры |
| `sampleRateHertz` | `48000` | частота проекта |
| `folderId` | из Yandex Cloud | каталог Cloud |
| `text` | `tts_text` из CSV | что произносить |

Если `emotion=good` недоступен для выбранного голоса, используйте
`emotion=neutral`. Если голос `jane` недоступен в каталоге, проверьте
`alena`, `marina`, `filipp` и выберите один женский голос на всю игру.

## Пакетная генерация

```bash
export YANDEX_API_KEY="..."
export YANDEX_FOLDER_ID="..."
cd tts-export/yandex-speechkit
./request.sh
```

Скрипт читает `lines.jsonl`, отправляет `tts_text`, сохраняет OGG с путями
из `out_ogg`. Повторный запуск пропускает уже готовые файлы; для перезаписи:

```bash
./request.sh --force
```

## Проверка на 5 строках

Сначала сгенерируйте:

- `letters/a` — «а»;
- `letters/b` — «б» (не «бэ»);
- `words/zamok` — «з+амок»;
- `words/apelsin` — «апельс+ин»;
- `phrases/well-done` — «Молодец!».

Проверьте: нет вступления, нет названия файла, `+` не слышно, ударения
верные, нет музыки и эха, длительность короткая.

## SSML

Для этих строк SSML не нужен. Если понадобится пауза, используйте поле
`ssml` и теги `<speak><p><s>…</s></p></speak>` или TTS-разметку с
`sil<[200]>`. Не смешивайте SSML и `+` в одном поле.

Документация:
- https://aistudio.yandex.ru/docs/ru/speechkit/tts/request
- https://aistudio.yandex.ru/docs/ru/speechkit/tts/voices
- https://aistudio.yandex.ru/docs/ru/speechkit/tts/markup/tts-markup
