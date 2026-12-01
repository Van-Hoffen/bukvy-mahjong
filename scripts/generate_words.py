#!/usr/bin/env python3
"""Генерирует локальные записи слов для подсказок.

Читает src/core/word-hints.json, синтезирует уникальные слова через Piper
в public/voice/words/<slug>.ogg + .mp3.
"""

from __future__ import annotations

import json
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORDS_JSON = ROOT / "src" / "core" / "word-hints.json"
VARIANTS_JSON = ROOT / "src" / "core" / "word-variants.json"
PUBLIC = ROOT / "public" / "voice" / "words"
PIPER = Path("/tmp/opencode/piper-venv/bin/piper")
MODEL = Path("/tmp/opencode/piper-voices/ru_RU-irina-medium.onnx")


def synth(text: str, base: Path) -> None:
    base.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        wav = Path(tmp.name)
    try:
        subprocess.run(
            [
                str(PIPER),
                "-m", str(MODEL),
                "-f", str(wav),
                "--length-scale", "1.08",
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
    if not PIPER.exists() or not MODEL.exists():
        print("Нет Piper или модели", file=sys.stderr)
        return 1

    hints = json.loads(WORDS_JSON.read_text(encoding="utf-8"))
    variants = json.loads(VARIANTS_JSON.read_text(encoding="utf-8")) if VARIANTS_JSON.exists() else {}
    seen: dict[str, str] = {}
    for token, item in hints.items():
        slug = item.get("audio")
        if not slug:
            continue
        seen[slug] = item["word"]
    for items in variants.values():
        for item in items:
            slug = item.get("audio")
            if slug:
                seen[slug] = item["word"]

    for slug, word in seen.items():
        base = PUBLIC / slug
        if base.with_suffix(".ogg").exists():
            continue
        print("word", slug, word)
        synth(word, base)

    print(f"Готово: {len(seen)} слов")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
