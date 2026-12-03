#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
: "${YANDEX_API_KEY:?Установите YANDEX_API_KEY}"
: "${YANDEX_FOLDER_ID:?Установите YANDEX_FOLDER_ID}"
python3 request.py --api-key "$YANDEX_API_KEY" --folder-id "$YANDEX_FOLDER_ID" "$@"
