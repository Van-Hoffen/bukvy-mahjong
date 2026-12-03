#!/usr/bin/env python3
"""Проверяет, что для всех строк есть непустые OGG (и MP3)."""
from __future__ import annotations

import argparse
import json
from pathlib import Path

BASE = Path(__file__).resolve().parent


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--mp3", action="store_true", help="проверить и MP3")
    parser.add_argument("--min-bytes", type=int, default=500)
    args = parser.parse_args()

    lines = [
        json.loads(line)
        for line in (BASE / "lines.jsonl").read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    missing: list[str] = []
    small: list[str] = []
    for line in lines:
        for relative in ([line["out_ogg"], line["out_mp3"]] if args.mp3 else [line["out_ogg"]]):
            path = BASE / relative
            if not path.exists():
                missing.append(relative)
            elif path.stat().st_size < args.min_bytes:
                small.append(f"{relative} ({path.stat().st_size} B)")

    print(f"Проверено строк: {len(lines)}")
    print(f"Нет файлов: {len(missing)}")
    for item in missing[:40]:
        print("  -", item)
    print(f"Слишком маленьких: {len(small)}")
    for item in small[:20]:
        print("  -", item)
    return 1 if missing or small else 0


if __name__ == "__main__":
    raise SystemExit(main())
