#!/usr/bin/env python3
"""Генерирует локальные голосовые клипы через Piper.

Требуется:
  pip install piper-tts
  piper voice: ru_RU-irina-medium.onnx + .onnx.json
  ffmpeg

Запуск:
  python3 scripts/generate_voice.py

Скрипт создаёт public/voice/**.ogg + .mp3 и src/core/voice-manifest.json.
Сгенерированные файлы коммитятся; в CI Piper не нужен.
"""

from __future__ import annotations

import json
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public" / "voice"
MANIFEST = ROOT / "src" / "core" / "voice-manifest.json"

PIPER = Path("/tmp/opencode/piper-venv/bin/piper")
MODEL = Path("/tmp/opencode/piper-voices/ru_RU-irina-medium.onnx")

LETTERS = {
    "А": ("a", "а"),
    "Б": ("b", "бэ"),
    "В": ("v", "вэ"),
    "Г": ("g", "гэ"),
    "Д": ("d", "дэ"),
    "Е": ("e", "е"),
    "Ё": ("yo", "ё"),
    "Ж": ("zh", "жэ"),
    "З": ("z", "зэ"),
    "И": ("i", "и"),
    "Й": ("y", "и краткое"),
    "К": ("k", "ка"),
    "Л": ("l", "эль"),
    "М": ("m", "эм"),
    "Н": ("n", "эн"),
    "О": ("o", "о"),
    "П": ("p", "пэ"),
    "Р": ("r", "эр"),
    "С": ("s", "эс"),
    "Т": ("t", "тэ"),
    "У": ("u", "у"),
    "Ф": ("f", "эф"),
    "Х": ("kh", "ха"),
    "Ц": ("ts", "цэ"),
    "Ч": ("ch", "че"),
    "Ш": ("sh", "ша"),
    "Щ": ("shch", "ща"),
    "Ъ": ("hard", "твёрдый знак"),
    "Ы": ("yery", "ы"),
    "Ь": ("soft", "мягкий знак"),
    "Э": ("e2", "э"),
    "Ю": ("yu", "ю"),
    "Я": ("ya", "я"),
}

SYLLABLES = {
    "ОН": "on", "УН": "un", "АН": "an", "ИН": "in", "ЭН": "en", "ЫН": "yn",
    "ОМ": "om", "УМ": "um", "АМ": "am", "ИМ": "im", "ЭМ": "em", "ЫМ": "ym",
    "МА": "ma", "ПА": "pa", "БА": "ba", "ДА": "da", "НА": "na", "ТА": "ta",
    "НО": "no", "НУ": "nu", "НИ": "ni", "НЕ": "ne", "НЫ": "ny",
    "СА": "sa", "СО": "so", "СУ": "su", "СИ": "si",
    "КА": "ka", "КО": "ko", "КУ": "ku", "КИ": "ki",
    "АП": "ap", "ОП": "op", "УП": "up", "ИП": "ip",
    "АТ": "at", "ОТ": "ot", "УТ": "ut", "ИТ": "it",
}

WORDS = {
    "МАМА": "mama",
    "ПАПА": "papa",
    "БАБА": "baba",
    "ДЕДА": "deda",
}

PHRASES = {
    "МОЛОДЕЦ": ("well-done", "Молодец!"),
    "ПОВТОРИ": ("repeat", "Повтори."),
    "СЛУШАЙ": ("listen", "Слушай."),
}


def synth(text: str, base: Path, length_scale: float = 1.12) -> None:
    base.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        wav = Path(tmp.name)
    try:
        subprocess.run(
            [
                str(PIPER),
                "-m", str(MODEL),
                "-f", str(wav),
                "--length-scale", str(length_scale),
            ],
            input=text.encode("utf-8"),
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        subprocess.run(
            [
                "ffmpeg", "-y", "-loglevel", "error",
                "-i", str(wav),
                "-c:a", "libopus", "-b:a", "48k", "-ar", "48000", "-ac", "1",
                str(base.with_suffix(".ogg")),
            ],
            check=True,
        )
        subprocess.run(
            [
                "ffmpeg", "-y", "-loglevel", "error",
                "-i", str(wav),
                "-c:a", "libmp3lame", "-b:a", "64k", "-ar", "44100", "-ac", "1",
                str(base.with_suffix(".mp3")),
            ],
            check=True,
        )
    finally:
        wav.unlink(missing_ok=True)


def main() -> int:
    if not PIPER.exists():
        print(f"Нет Piper: {PIPER}", file=sys.stderr)
        return 1
    if not MODEL.exists():
        print(f"Нет модели: {MODEL}", file=sys.stderr)
        return 1

    manifest: dict[str, str] = {}

    for token, (slug, name) in LETTERS.items():
        base = PUBLIC / "letters" / slug
        if not base.with_suffix(".ogg").exists():
            print("letter", token, name)
            # Только название буквы, без фразы «Это буква».
            synth(name, base)
        manifest[token] = f"letters/{slug}"

    for token, slug in SYLLABLES.items():
        base = PUBLIC / "syllables" / slug
        if not base.with_suffix(".ogg").exists():
            print("syllable", token)
            synth(token.lower(), base)
        manifest[token] = f"syllables/{slug}"

    for token, slug in WORDS.items():
        base = PUBLIC / "words" / slug
        if not base.with_suffix(".ogg").exists():
            print("word", token)
            synth(token.lower(), base)
        manifest[token] = f"words/{slug}"

    for token, (slug, phrase) in PHRASES.items():
        base = PUBLIC / "phrases" / slug
        if not base.with_suffix(".ogg").exists():
            print("phrase", slug)
            synth(phrase, base)
        manifest[token] = f"phrases/{slug}"

    MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Готово: {len(manifest)} клипов, манифест {MANIFEST}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
