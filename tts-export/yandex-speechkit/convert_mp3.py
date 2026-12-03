#!/usr/bin/env python3
"""Конвертирует все OGG из output/ogg в MP3 для fallback игры."""
from __future__ import annotations

import argparse
import shutil
import subprocess
from pathlib import Path

BASE = Path(__file__).resolve().parent


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()
    if not shutil.which("ffmpeg"):
        print("Нужен ffmpeg в PATH.")
        return 2

    source = BASE / "output" / "ogg"
    target = BASE / "output" / "mp3"
    files = sorted(source.rglob("*.ogg"))
    if not files:
        print(f"Нет OGG в {source}")
        return 1

    converted = 0
    for ogg in files:
        relative = ogg.relative_to(source).with_suffix(".mp3")
        mp3 = target / relative
        if mp3.exists() and not args.force:
            continue
        mp3.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            [
                "ffmpeg", "-y", "-loglevel", "error",
                "-i", str(ogg),
                "-c:a", "libmp3lame", "-b:a", "64k",
                "-ar", "44100", "-ac", "1",
                str(mp3),
            ],
            check=True,
        )
        converted += 1
        print(relative)
    print(f"Готово: {converted} файлов, всего OGG: {len(files)}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
