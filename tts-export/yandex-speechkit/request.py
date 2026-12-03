#!/usr/bin/env python3
"""Пакетная генерация озвучки «Букв» через Yandex SpeechKit API v1.

Ключи не хранятся в файле:
  export YANDEX_API_KEY=...
  export YANDEX_FOLDER_ID=...
  python3 request.py
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

BASE = Path(__file__).resolve().parent
ENDPOINT = "https://tts.api.cloud.yandex.net/speech/v1/tts:synthesize"


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--api-key", default=os.environ.get("YANDEX_API_KEY", ""))
    parser.add_argument("--folder-id", default=os.environ.get("YANDEX_FOLDER_ID", ""))
    parser.add_argument("--voice", default="jane")
    parser.add_argument("--emotion", default="good")
    parser.add_argument("--speed", type=float, default=0.9)
    parser.add_argument("--lang", default="ru-RU")
    parser.add_argument("--format", default="oggopus")
    parser.add_argument("--sample-rate", type=int, default=48000)
    parser.add_argument("--out", default=str(BASE / "output" / "ogg"))
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument(
        "--only",
        action="append",
        default=[],
        help="генерировать только строки, в пути которых есть подстрока; можно несколько раз",
    )
    parser.add_argument("--sleep", type=float, default=0.2)
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    return parser.parse_args()


def load_lines() -> list[dict]:
    path = BASE / "lines.jsonl"
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def synthesize(args: argparse.Namespace, text: str, ssml: str) -> bytes:
    data = {
        "lang": args.lang,
        "voice": args.voice,
        "emotion": args.emotion,
        "speed": str(args.speed),
        "format": args.format,
        "sampleRateHertz": str(args.sample_rate),
        "folderId": args.folder_id,
    }
    if ssml:
        data["ssml"] = ssml
    else:
        data["text"] = text
    body = urllib.parse.urlencode(data).encode("utf-8")
    request = urllib.request.Request(
        ENDPOINT,
        data=body,
        method="POST",
        headers={
            "Authorization": f"Api-Key {args.api_key}",
            "Content-Type": "application/x-www-form-urlencoded",
        },
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        return response.read()


def main() -> int:
    args = parse_args()
    lines = load_lines()
    if args.only:
        lines = [
            line
            for line in lines
            if any(token in line["file"] for token in args.only)
        ]
    if args.limit:
        lines = lines[: args.limit]

    if args.dry_run:
        for line in lines[:5]:
            print(f"{line['out_ogg']}: {line['tts_text']}")
        print(f"dry-run: {len(lines)} строк")
        return 0

    if not args.api_key or not args.folder_id:
        print("Нужны YANDEX_API_KEY и YANDEX_FOLDER_ID (env или аргументы).", file=sys.stderr)
        return 2

    out_root = Path(args.out)
    done = 0
    skipped = 0
    for index, line in enumerate(lines, 1):
        target = BASE / line["out_ogg"] if args.out == str(BASE / "output" / "ogg") else out_root / f"{line['file']}.ogg"
        target.parent.mkdir(parents=True, exist_ok=True)
        if target.exists() and target.stat().st_size > 0 and not args.force:
            skipped += 1
            continue

        text = str(line.get("tts_text", "")).strip()
        if not text:
            print(f"[{index}/{len(lines)}] пустой текст: {line['file']}", file=sys.stderr)
            continue

        for attempt in range(1, 4):
            try:
                audio = synthesize(args, text, str(line.get("ssml", "")))
                if not audio:
                    raise RuntimeError("пустой ответ")
                target.write_bytes(audio)
                done += 1
                print(f"[{index}/{len(lines)}] {line['file']} — {target.stat().st_size} байт")
                break
            except urllib.error.HTTPError as error:
                detail = error.read().decode("utf-8", "replace")[:500]
                print(
                    f"[{index}/{len(lines)}] HTTP {error.code} {line['file']}: {detail}",
                    file=sys.stderr,
                )
                if error.code in (400, 401, 403, 404):
                    return 3
                time.sleep(1.5 * attempt)
            except Exception as error:  # noqa: BLE001
                print(f"[{index}/{len(lines)}] ошибка {line['file']}: {error}", file=sys.stderr)
                time.sleep(1.5 * attempt)
        else:
            print(f"Не удалось: {line['file']}", file=sys.stderr)
            return 4

        time.sleep(max(0.0, args.sleep))

    print(f"Готово: сгенерировано {done}, пропущено {skipped}, всего {len(lines)}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
