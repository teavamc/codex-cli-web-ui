#!/usr/bin/env bash
# 一键安装脚本（适合国内网络；走 gh-proxy 兜底）
#
#   curl -fsSL https://raw.githubusercontent.com/teavamc/codex-cli-web-ui/main/install.sh | bash
#
set -euo pipefail

REPO_SSH="git@github.com:teavamc/codex-cli-web-ui.git"
REPO_HTTPS="https://github.com/teavamc/codex-cli-web-ui.git"
REPO_PROXY="https://gh-proxy.com/https://github.com/teavamc/codex-cli-web-ui.git"
DIR="${CODEX_CLI_WEB_HOME:-$HOME/.codex-cli-web-ui}"

need() { command -v "$1" >/dev/null 2>&1 || { echo "缺少依赖：$1"; exit 1; }; }
need git
need node
need npm

node -e 'const v=process.versions.node.split(".").map(Number);if(v[0]<20){console.error("需要 Node.js >= 20（当前 "+process.versions.node+"）");process.exit(1)}'

if [ -d "$DIR/.git" ]; then
  echo "更新 $DIR"
  git -C "$DIR" pull --ff-only || true
else
  echo "安装到 $DIR"
  git clone --depth 1 "$REPO_HTTPS" "$DIR" || git clone --depth 1 "$REPO_PROXY" "$DIR" || git clone --depth 1 "$REPO_SSH" "$DIR"
fi

cd "$DIR"
echo "安装依赖…"
npm install --no-audit --no-fund
echo "构建前端…"
npm run build

cat <<TXT

✅ 安装完成：$DIR

  启动：  cd $DIR && npm start
  或者：  npx github:teavamc/codex-cli-web-ui

  默认地址： http://127.0.0.1:3120

TXT
