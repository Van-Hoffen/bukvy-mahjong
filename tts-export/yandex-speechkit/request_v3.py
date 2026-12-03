#!/usr/bin/env python3
"""Пакетная генерация через Yandex SpeechKit API v3 (роли, голоса, OGG/Opus)."""
from __future__ import annotations

import argparse
import base64
import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

BASE = Path(__file__).resolve().parent
ENDPOINT = "https://tts.api.cloud.yandex.net/tts/v3/utteranceSynthesis"


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--api-key", default=os.environ.get("YANDEX_API_KEY", ""))
    parser.add_argument("--voice", default="dasha")
    parser.add_argument("--role", default="friendly")
    parser.add_argument("--speed", type=float, default=0.9)
    parser.add_argument("--out", default=str(BASE / "output-v3" / "ogg"))
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument(
        "--only",
        action="append",
        default=[],
        help="только строки, в пути которых есть подстрока; можно несколько раз",
    )
    parser.add_argument("--sleep", type=float, default=0.25)
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    return parser.parse_args()


def load_lines() -> list[dict]:
    path = BASE / "lines.jsonl"
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def iter_json(text: str):
    decoder = json.JSONDecoder()
    index = 0
    while index < len(text):
        while index < len(text) and text[index].isspace():
            index += 1
        if index >= len(text):
            break
        value, end = decoder.raw_decode(text, index)
        yield value
        index = end


def parse_audio(body: bytes) -> bytes:
    text = body.decode("utf-8", "replace").strip()
    if not text:
        raise RuntimeError("пустой ответ")
    audio = bytearray()
    errors: list[str] = []
    for value in iter_json(text):
        if isinstance(value, list):
            values = value
        else:
            values = [value]
        for item in values:
            if not isinstance(item, dict):
                continue
            if "error" in item:
                errors.append(json.dumps(item["error"], ensure_ascii=False))
                continue
            result = item.get("result", item)
            chunk = result.get("audioChunk") or result.get("audio_chunk")
            if not chunk:
                continue
            data = chunk.get("data")
            if data:
                audio.extend(base64.b64decode(data))
    if not audio:
        raise RuntimeError("; ".join(errors) or "в ответе нет audioChunk.data")
    return bytes(audio)


def synthesize(args: argparse.Namespace, text: str) -> bytes:
    payload = {
        "text": text,
        "hints": [
            {"voice": args.voice},
            {"role": args.role},
            {"speed": str(args.speed)},
        ],
        "outputAudioSpec": {
            "containerAudio": {"containerAudioType": "OGG_OPUS"}
        },
        "loudnessNormalizationType": "LUFS",
    }
    request = urllib.request.Request(
        ENDPOINT,
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        method="POST",
        headers={
            "Authorization": f"Api-Key {args.api_key}",
            "Content-Type": "application/json",
        },
    )
    with urllib.request.urlopen(request, timeout=90) as response:
        return parse_audio(response.read())


def main() -> int:
    args = parse_args()
    lines = load_lines()
    if args.only:
        lines = [line for line in lines if any(token in line["file"] for token in args.only)]
    if args.limit:
        lines = lines[: args.limit]

    if args.dry_run:
        for line in lines[:5]:
            print(f"{line['out_ogg']}: {line.get('v3_text', line['tts_text'])}")
        print(f"dry-run: {len(lines)} строк; voice={args.voice}, role={args.role}, speed={args.speed}")
        return 0

    if not args.api_key:
        print("Нужен YANDEX_API_KEY.", file=sys.stderr)
        return 2

    out_root = Path(args.out)
    done = 0
    skipped = 0
    for index, line in enumerate(lines, 1):
        target = out_root / f"{line['file']}.ogg"
        target.parent.mkdir(parents=True, exist_ok=True)
        if target.exists() and target.stat().st_size > 0 and not args.force:
            skipped += 1
            continue
        text = str(line.get("v3_text") or line.get("tts_text") or "").strip()
        if not text:
            print(f"[{index}/{len(lines)}] пустой текст: {line['file']}", file=sys.stderr)
            continue

        for attempt in range(1, 4):
            try:
                audio = synthesize(args, text)
                target.write_bytes(audio)
                done += 1
                print(f"[{index}/{len(lines)}] {line['file']} — {len(audio)} байт")
                break
            except urllib.error.HTTPError as error:
                detail = error.read().decode("utf-8", "replace")[:500]
                print(f"[{index}/{len(lines)}] HTTP {error.code} {line['file']}: {detail}", file=sys.stderr)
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
