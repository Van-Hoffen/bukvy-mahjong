#!/usr/bin/env python3
"""Собирает полный сценарий озвучки из текущих данных игры.

Пишет:
  docs/voice-script.md  — промт, правила и полная таблица
  docs/voice-lines.csv  — batch-файл для TTS (file,text,category,sound,note)

Запуск:
  python3 scripts/generate_voice_script.py
"""

from __future__ import annotations

import csv
import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs"
HINTS = ROOT / "src" / "core" / "word-hints.json"
VARIANTS = ROOT / "src" / "core" / "word-variants.json"
PICTURES = ROOT / "src" / "core" / "picture-hints.json"
MANIFEST = ROOT / "src" / "core" / "voice-manifest.json"
VOICE_SCRIPT = ROOT / "scripts" / "generate_voice.py"


def load_voice_constants():
    spec = importlib.util.spec_from_file_location("generate_voice", VOICE_SCRIPT)
    if spec is None or spec.loader is None:
        raise RuntimeError("Не удалось загрузить scripts/generate_voice.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


# Рекомендуемый «звук» для обучения чтению. Названия букв остаются в text.
LETTER_SOUNDS = {
    "А": "а",
    "Б": "б",
    "В": "в",
    "Г": "г",
    "Д": "д",
    "Е": "е",
    "Ё": "ё",
    "Ж": "ж",
    "З": "з",
    "И": "и",
    "Й": "й",
    "К": "к",
    "Л": "л",
    "М": "м",
    "Н": "н",
    "О": "о",
    "П": "п",
    "Р": "р",
    "С": "с",
    "Т": "т",
    "У": "у",
    "Ф": "ф",
    "Х": "х",
    "Ц": "ц",
    "Ч": "ч",
    "Ш": "ш",
    "Щ": "щ",
    "Ъ": "твёрдый знак",
    "Ы": "ы",
    "Ь": "мягкий знак",
    "Э": "э",
    "Ю": "ю",
    "Я": "я",
}

WORD_NOTES = {
    "ЗАМОК": "ударение: за́мок (дворец), не замо́к",
    "БАБУШКА": "ударение: ба́бушка",
    "ЧЕРЕПАХА": "ударение: черепа́ха",
    "КАРАНДАШ": "ударение: каранда́ш",
    "ТЕЛЕФОН": "ударение: телефо́н",
    "АПЕЛЬСИН": "ударение: апельси́н",
    "ЦЫПЛЁНОК": "ударение: цыплёнок (ё)",
}


def main() -> int:
    gv = load_voice_constants()
    hints = load_json(HINTS)
    variants = load_json(VARIANTS)
    pictures = load_json(PICTURES)
    manifest = load_json(MANIFEST)

    rows: list[dict[str, str]] = []

    # 1. Буквы
    for token, (slug, name) in gv.LETTERS.items():
        rows.append(
            {
                "file": f"public/voice/letters/{slug}",
                "text": name,
                "category": "letter",
                "sound": LETTER_SOUNDS.get(token, ""),
                "note": f"буква {token}; название: {name}; звук: {LETTER_SOUNDS.get(token, name)}",
            }
        )

    # 2. Слоги
    for token, slug in gv.SYLLABLES.items():
        rows.append(
            {
                "file": f"public/voice/syllables/{slug}",
                "text": token.lower(),
                "category": "syllable",
                "sound": "",
                "note": "слитно, одним слогом, не по буквам",
            }
        )

    # 3. Слова: все уникальные audio-файлы из подсказок, вариантов и картинок
    word_by_slug: dict[str, str] = {}
    for item in hints.values():
        if item.get("audio"):
            word_by_slug[item["audio"]] = item["word"]
    for items in variants.values():
        for item in items:
            if item.get("audio"):
                word_by_slug[item["audio"]] = item["word"]
    for item in pictures.values():
        if item.get("audio"):
            word_by_slug[item["audio"]] = item["word"]

    for slug, word in sorted(word_by_slug.items(), key=lambda pair: pair[1].lower()):
        upper = word.upper()
        rows.append(
            {
                "file": f"public/voice/words/{slug}",
                "text": word.lower(),
                "category": "word",
                "sound": "",
                "note": WORD_NOTES.get(upper, "целое слово, естественное ударение"),
            }
        )

    # 4. Фразы
    for token, (slug, phrase) in gv.PHRASES.items():
        rows.append(
            {
                "file": f"public/voice/phrases/{slug}",
                "text": phrase,
                "category": "phrase",
                "sound": "",
                "note": "тепло и спокойно, без лишних слов",
            }
        )

    # Проверка: все записи манифеста покрыты
    manifest_paths = {
        f"public/voice/{slug}" for slug in manifest.values()
    }
    covered = {row["file"] for row in rows}
    missing_from_script = sorted(manifest_paths - covered)
    if missing_from_script:
        print("В манифесте есть файлы, которых нет в сценарии:")
        for path in missing_from_script:
            print(" ", path)

    # CSV
    DOCS.mkdir(parents=True, exist_ok=True)
    csv_path = DOCS / "voice-lines.csv"
    with csv_path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(
            handle,
            fieldnames=["file", "text", "category", "sound", "note"],
        )
        writer.writeheader()
        writer.writerows(rows)

    # Вариант, где у букв в text сразу стоит звук, а не название.
    phonics_rows = [
        {**row, "text": row["sound"] or row["text"]} for row in rows
    ]
    phonics_path = DOCS / "voice-lines-phonics.csv"
    with phonics_path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(
            handle,
            fieldnames=["file", "text", "category", "sound", "note"],
        )
        writer.writeheader()
        writer.writerows(phonics_rows)

    # Простой список file<TAB>text для сервисов без CSV.
    txt_path = DOCS / "voice-lines.txt"
    txt_path.write_text(
        "".join(f"{row['file']}\t{row['text']}\n" for row in rows),
        encoding="utf-8",
    )

    # Markdown
    md_path = DOCS / "voice-script.md"
    by_category = {
        "letter": [row for row in rows if row["category"] == "letter"],
        "syllable": [row for row in rows if row["category"] == "syllable"],
        "word": [row for row in rows if row["category"] == "word"],
        "phrase": [row for row in rows if row["category"] == "phrase"],
    }

    md: list[str] = []
    md.append("# Сценарий озвучки «Буквы»\n")
    md.append(
        "Полный список файлов, которые игра просит. "
        "Для пакетной генерации используйте **`docs/voice-lines.csv`**.\n"
    )
    md.append(
        f"Всего строк: **{len(rows)}** "
        f"(буквы — {len(by_category['letter'])}, "
        f"слоги — {len(by_category['syllable'])}, "
        f"слова — {len(by_category['word'])}, "
        f"фразы — {len(by_category['phrase'])}).\n"
    )
    md.append(
        "Файлы для работы: **`docs/voice-lines.csv`** (основной), "
        "**`docs/voice-lines-phonics.csv`** (у букв в `text` сразу звук), "
        "**`docs/voice-lines.txt`** (простой список `файл<TAB>текст`).\n"
    )
    md.append("## Промт для TTS\n")
    md.append(
        "```text\n"
        "Ты — тёплый, спокойный женский голос на русском языке, 30–40 лет. "
        "Говоришь с ребёнком 5–7 лет: мягко, доброжелательно, без сюсюканья, "
        "без театральности и без лишних слов. Дикция чистая, темп чуть медленнее "
        "обычного (0.85–0.95×), пауза в конце 150–250 мс.\n\n"
        "Никогда не добавляй вступление, пояснение, название файла или фразу "
        "«это буква». Произноси только текст из колонки text.\n\n"
        "Буквы: коротко и чисто. Если сервис умеет — произноси звук из колонки "
        "sound, а не название буквы. Для Ъ и Ь используй название.\n"
        "Слоги: слитно, одним слогом, не по буквам.\n"
        "Слова: целиком, с правильным ударением, естественно.\n"
        "Фразы «Молодец!», «Повтори.», «Слушай.» — тепло и подбадривающе.\n\n"
        "Без музыки, эха, реверберации и шума. Не читай знаки препинания.\n"
        "```\n"
    )
    md.append("### English voice prompt\n")
    md.append(
        "```text\n"
        "A warm, friendly Russian female voice, 30–40, speaking to a 5–7 year old "
        "child. Gentle, patient, clear articulation, slightly slower than normal "
        "(0.85–0.95×), 150–250 ms of silence at the end. Never add an intro, "
        "explanation, file name, or phrases like “this is a letter”. Speak only "
        "the text. For letters, prefer the pure sound from the `sound` column over "
        "the alphabet name. For syllables, say one smooth syllable. For words, say "
        "the whole word with correct stress. No music, no reverb, no echo, no noise.\n"
        "```\n"
    )
    md.append("## Формат файлов\n")
    md.append(
        "- Один файл — одна строка. Имя файла — из колонки `file`.\n"
        "- Нужны **оба** формата: `.ogg` (Opus, 48 кГц, mono, 48 kbps) и `.mp3` "
        "(44.1 кГц, mono, 64 kbps). Игра сначала пробует OGG, потом MP3.\n"
        "- Обрезать тишину в начале и конце, нормализовать до −16 LUFS, пик −1 dBFS.\n"
        "- Не менять имена файлов и не добавлять слова в аудио.\n"
    )
    md.append("### Конвертация из WAV\n")
    md.append(
        "```bash\n"
        "ffmpeg -i line.wav -c:a libopus -b:a 48k -ar 48000 -ac 1 file.ogg\n"
        "ffmpeg -i line.wav -c:a libmp3lame -b:a 64k -ar 44100 -ac 1 file.mp3\n"
        "```\n"
    )
    md.append(
        "Если пришлёте WAV/MP3, я сам разложу по `public/voice/` и проверю, "
        "что все файлы на месте.\n"
    )
    md.append("## Важно\n")
    md.append(
        "- Это только **голос**: буквы, слоги, слова и три фразы. Звуки интерфейса "
        "(щелчки, стук, рассыпание, победа) генерируются в коде, в TTS их не надо.\n"
        "- В CSV у букв есть колонка `sound` — рекомендуемый звук для обучения "
        "чтению. Если сервис не умеет звук, оставьте название из `text`.\n"
        "- `ЗАМОК` в игре — дворец (🏰), ударение **за́мок**.\n"
    )

    titles = {
        "letter": "Буквы",
        "syllable": "Слоги",
        "word": "Слова",
        "phrase": "Фразы",
    }
    for category in ["letter", "syllable", "word", "phrase"]:
        md.append(f"\n## {titles[category]}\n")
        md.append("| Файл | Что сказать | Подсказка |\n")
        md.append("|---|---|---|\n")
        for row in by_category[category]:
            note = row["note"].replace("|", "\\|")
            text = row["text"].replace("|", "\\|")
            md.append(f"| `{row['file']}` | {text} | {note} |\n")

    md_path.write_text("".join(md), encoding="utf-8")
    print(f"Готово: {csv_path} ({len(rows)} строк)")
    print(f"Готово: {phonics_path}")
    print(f"Готово: {txt_path}")
    print(f"Готово: {md_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
