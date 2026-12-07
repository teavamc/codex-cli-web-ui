#!/usr/bin/env bash
# 启动 Codex CLI Web UI（默认 3120，API + 静态页面同端口）。
set -euo pipefail
cd "$(dirname "$0")"
exec npx tsx server/index.ts
