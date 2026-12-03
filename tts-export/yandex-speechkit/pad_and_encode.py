#!/usr/bin/env python3
"""Добавляет паузу в конце и делает OGG/MP3 для public/voice."""
from __future__ import annotations

import argparse
import shutil
import subprocess
from pathlib import Path

BASE = Path(__file__).resolve().parent


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", default=str(BASE / "output-v3" / "ogg"))
    parser.add_argument("--out", default=str(BASE / "output-v3" / "padded"))
    parser.add_argument("--pad", type=float, default=0.3)
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()

    if not shutil.which("ffmpeg"):
        print("Нужен ffmpeg в PATH.")
        return 2

    source = Path(args.input)
    out = Path(args.out)
    files = sorted(source.rglob("*.ogg"))
    if not files:
        print(f"Нет OGG в {source}")
        return 1

    done = 0
    for index, ogg in enumerate(files, 1):
        relative = ogg.relative_to(source)
        target_ogg = out / "ogg" / relative
        target_mp3 = out / "mp3" / relative.with_suffix(".mp3")
        if target_ogg.exists() and target_mp3.exists() and not args.force:
            continue
        target_ogg.parent.mkdir(parents=True, exist_ok=True)
        target_mp3.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            [
                "ffmpeg", "-y", "-loglevel", "error",
                "-i", str(ogg),
                "-af", f"apad=pad_dur={args.pad}",
                "-c:a", "libopus", "-b:a", "48k",
                "-ar", "48000", "-ac", "1",
                str(target_ogg),
            ],
            check=True,
        )
        subprocess.run(
            [
                "ffmpeg", "-y", "-loglevel", "error",
                "-i", str(target_ogg),
                "-c:a", "libmp3lame", "-b:a", "64k",
                "-ar", "44100", "-ac", "1",
                str(target_mp3),
            ],
            check=True,
        )
        done += 1
        print(f"[{index}/{len(files)}] {relative}")
    print(f"Готово: {done}; всего {len(files)}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
