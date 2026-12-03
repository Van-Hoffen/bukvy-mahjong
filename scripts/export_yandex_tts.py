#!/usr/bin/env python3
"""Собирает все TTS-строки игры в отдельный каталог для Yandex SpeechKit."""
from __future__ import annotations

import csv
import json
import unicodedata
from collections import defaultdict
from datetime import date
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "tts-export" / "yandex-speechkit"
VOICE_CSV = ROOT / "docs" / "voice-lines.csv"
PUBLIC_VOICE = ROOT / "public" / "voice"

STRESS_MAP: dict[str, str] = {}
OPTIONAL_PHRASES = [
    ("praise-well-done", "Молодец!"),
    ("praise-smart", "Умница!"),
    ("praise-coped", "Ты справился!"),
    ("praise-super", "Супер!"),
]


def read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def upper(value: str) -> str:
    return value.strip().upper()


def stress_from_note(note: str) -> str | None:
    """Превращает «ударение: за́мок» в «з+амок» для TTS-разметки Яндекса."""
    marker = "ударение:"
    if marker not in note:
        if "(ё)" in note:
            return None
        return None
    tail = note.split(marker, 1)[1].strip()
    token = tail.split()[0].strip(".,;()")
    if not token:
        return None
    # Ищем комбинирующее ударение и ставим + перед его гласной.
    for index, char in enumerate(token):
        if char == "\u0301" and index > 0:
            base_index = index - 1
            base = token[base_index]
            if base.lower() in "аеёиоуыэюя":
                plain = token.replace("\u0301", "")
                # индекс в строке без combining mark
                before = len(token[:index].replace("\u0301", ""))
                insert_at = max(0, before - 1)
                return plain[:insert_at] + "+" + plain[insert_at:]
    return None


def stress_text(text: str, note: str) -> str:
    if text.upper() in {"ЗАМОК"}:
        return "з+амок"
    stressed = stress_from_note(note)
    if stressed:
        return stressed
    if "(ё)" in note:
        return text.replace("ё", "+ё", 1)
    return text


def build_maps() -> tuple[dict[str, dict[str, Any]], dict[str, set[str]]]:
    words: dict[str, dict[str, Any]] = {}
    sources: dict[str, set[str]] = defaultdict(set)

    def add(word: str, source: str, **extra: Any) -> None:
        key = upper(word)
        sources[key].add(source)
        item = words.setdefault(key, {"word": key, "emoji": "", "letter": "", "audio": ""})
        for field in ("emoji", "letter", "audio"):
            if extra.get(field):
                item[field] = extra[field]

    alphabet = read_json(ROOT / "src" / "core" / "alphabet-data.json")["letters"]
    for letter_item in alphabet:
        letter = letter_item["letter"]
        for word_item in letter_item["words"]:
            add(
                word_item["word"],
                "alphabet",
                emoji=word_item.get("emoji", ""),
                letter=letter,
                audio=word_item.get("audio", ""),
            )

    picture = read_json(ROOT / "src" / "core" / "picture-words.json")["groups"]
    for group in picture:
        for word_item in group["words"]:
            add(
                word_item["word"],
                "reading",
                emoji=word_item.get("emoji", ""),
            )

    hints = read_json(ROOT / "src" / "core" / "picture-hints.json")
    for key, hint in hints.items():
        add(key, "reading-hint", emoji=hint.get("emoji", ""), audio=hint.get("audio", ""))

    word_hints = read_json(ROOT / "src" / "core" / "word-hints.json")
    for _letter, hint in word_hints.items():
        add(hint["word"], "alphabet-hint", audio=hint.get("audio", ""))

    variants = read_json(ROOT / "src" / "core" / "word-variants.json")
    for _letter, items in variants.items():
        for item in items:
            add(item["word"], "alphabet-variant", audio=item.get("audio", ""))

    manifest = read_json(ROOT / "src" / "core" / "voice-manifest.json")
    for token, path in manifest.items():
        if path.startswith("words/"):
            add(token, "manifest", audio=Path(path).stem)

    return words, sources


def main() -> None:
    rows = list(csv.DictReader(VOICE_CSV.open(encoding="utf-8")))
    words, sources = build_maps()
    word_rows = {row["text"].upper(): row for row in rows if row["category"] == "word"}

    missing_words = sorted(set(words) - set(word_rows))
    if missing_words:
        raise SystemExit(f"Нет TTS-строк для слов: {missing_words}")

    OUT.mkdir(parents=True, exist_ok=True)
    for sub in ("output/ogg", "output/mp3"):
        (OUT / sub).mkdir(parents=True, exist_ok=True)
        (OUT / sub / ".gitkeep").touch()

    lines: list[dict[str, Any]] = []
    letters: list[dict[str, Any]] = []
    syllables: list[dict[str, Any]] = []
    phrases: list[dict[str, Any]] = []

    for row in rows:
        file = row["file"].removeprefix("public/voice/")
        category = row["category"]
        text = row["text"]
        sound = row.get("sound", "") or ""
        note = row.get("note", "")

        if category == "letter":
            tts_text = sound or text
            text_name = text
            text_sound = sound or text
        else:
            tts_text = stress_text(text, note) if category == "word" else text
            text_name = text
            text_sound = ""

        # Для API v3: буквы — самой буквой с восклицанием, как ты выбрал.
        v3_text = tts_text
        if category == "letter":
            letter = note.split("буква ", 1)[1][:1] if "буква " in note else text_name[:1]
            if letter == "Ъ":
                v3_text = "Твёрдый знак!"
            elif letter == "Ь":
                v3_text = "Мягкий знак!"
            else:
                v3_text = f"{letter}!"

        line = {
            "id": f"{category}-{Path(file).stem}",
            "file": file,
            "out_ogg": f"output/ogg/{file}.ogg",
            "out_mp3": f"output/mp3/{file}.mp3",
            "category": category,
            "text": text,
            "text_name": text_name,
            "text_sound": text_sound,
            "tts_text": tts_text,
            "v3_text": v3_text,
            "ssml": "",
            "note": note,
            "required": True,
        }
        lines.append(line)
        if category == "letter":
            letters.append(line)
        elif category == "syllable":
            syllables.append(line)
        elif category == "phrase":
            phrases.append(line)

    # Все слова: из CSV, чтобы сохранить канонический audio-slug.
    word_list: list[dict[str, Any]] = []
    for key, row in sorted(word_rows.items(), key=lambda item: item[0].lower()):
        info = words.get(key, {})
        file = row["file"].removeprefix("public/voice/")
        ogg = PUBLIC_VOICE / f"{file}.ogg"
        mp3 = PUBLIC_VOICE / f"{file}.mp3"
        word_list.append(
            {
                "word": row["text"],
                "letter": info.get("letter") or row["text"][:1].upper(),
                "emoji": info.get("emoji", ""),
                "has_picture": bool(info.get("emoji")),
                "audio_file": file,
                "tts_text": stress_text(row["text"], row.get("note", "")),
                "sources": ", ".join(sorted(sources.get(key, {"manifest"}))),
                "existing_ogg": ogg.exists(),
                "existing_mp3": mp3.exists(),
            }
        )

    def write_csv(path: Path, items: list[dict[str, Any]], fields: list[str]) -> None:
        with path.open("w", encoding="utf-8-sig", newline="") as handle:
            writer = csv.DictWriter(
                handle, fieldnames=fields, extrasaction="ignore", lineterminator="\n"
            )
            writer.writeheader()
            writer.writerows(items)

    line_fields = [
        "id", "file", "out_ogg", "out_mp3", "category", "text", "text_name",
        "text_sound", "tts_text", "v3_text", "ssml", "note", "required",
    ]
    write_csv(OUT / "lines.csv", lines, line_fields)
    write_csv(OUT / "letters.csv", letters, line_fields)
    write_csv(OUT / "syllables.csv", syllables, line_fields)
    write_csv(OUT / "phrases.csv", phrases, line_fields)
    write_csv(
        OUT / "words.csv",
        word_list,
        ["word", "letter", "emoji", "has_picture", "audio_file", "tts_text", "sources", "existing_ogg", "existing_mp3"],
    )

    optional = [
        {
            "id": f"phrase-{slug}",
            "file": f"phrases/{slug}",
            "out_ogg": f"output/ogg/phrases/{slug}.ogg",
            "out_mp3": f"output/mp3/phrases/{slug}.mp3",
            "category": "optional-phrase",
            "text": text,
            "text_name": text,
            "text_sound": "",
            "tts_text": text,
            "ssml": "",
            "note": "Не используется текущей сборкой; запас для локального поощрения.",
            "required": False,
        }
        for slug, text in OPTIONAL_PHRASES
    ]
    write_csv(OUT / "optional-phrases.csv", optional, line_fields)

    with (OUT / "lines.jsonl").open("w", encoding="utf-8") as handle:
        for line in lines:
            handle.write(json.dumps(line, ensure_ascii=False) + "\n")

    (OUT / "all-words.txt").write_text(
        "\n".join(item["word"] for item in word_list) + "\n",
        encoding="utf-8",
    )
    (OUT / "lines.txt").write_text(
        "\n".join(f"{line['file']}\t{line['tts_text']}" for line in lines) + "\n",
        encoding="utf-8",
    )
    (OUT / "lines-v3.txt").write_text(
        "\n".join(f"{line['file']}\t{line['v3_text']}" for line in lines) + "\n",
        encoding="utf-8",
    )

    manifest = read_json(ROOT / "src" / "core" / "voice-manifest.json")
    export_manifest = {
        "generated": date.today().isoformat(),
        "source": "docs/voice-lines.csv + src/core/*",
        "counts": {
            "letters": len(letters),
            "syllables": len(syllables),
            "words": len(word_list),
            "phrases": len(phrases),
            "lines": len(lines),
            "optional_phrases": len(optional),
        },
        "yandex": {
            "endpoint": "https://tts.api.cloud.yandex.net/speech/v1/tts:synthesize",
            "lang": "ru-RU",
            "voice": "jane",
            "emotion": "good",
            "speed": 0.9,
            "format": "oggopus",
            "sampleRateHertz": 48000,
        },
        "manifest": manifest,
    }
    (OUT / "manifest.json").write_text(
        json.dumps(export_manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    audit = {
        "lines": len(lines),
        "words": len(word_list),
        "missing_words_from_csv": missing_words,
        "existing_audio": {
            "ogg": sum(1 for item in word_list if item["existing_ogg"]),
            "mp3": sum(1 for item in word_list if item["existing_mp3"]),
        },
    }
    (OUT / "audit.json").write_text(
        json.dumps(audit, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(json.dumps(audit, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
