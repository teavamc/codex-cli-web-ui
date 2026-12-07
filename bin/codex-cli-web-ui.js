#!/usr/bin/env node
/**
 * codex-cli-web-ui CLI
 *
 *   npx codex-cli-web-ui            # 首次会自动安装到 ~/.codex-cli-web-ui 并构建
 *   npx codex-cli-web-ui --update   # 拉取最新代码并重建
 *   npx codex-cli-web-ui --port 3120 --cwd ~/work --no-build
 *
 * 说明：从 GitHub 直接运行（npx github:teavamc/codex-cli-web-ui），
 * 首次会 clone 到安装目录，之后启动沿用本地副本。
 */
import { spawnSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const REPO = 'https://github.com/teavamc/codex-cli-web-ui.git'
const INSTALL_DIR = process.env.CODEX_CLI_WEB_HOME || join(homedir(), '.codex-cli-web-ui')

const argv = process.argv.slice(2)
const flag = (name, fallback) => {
  const index = argv.indexOf(name)
  return index >= 0 && argv[index + 1] ? argv[index + 1] : fallback
}
const has = (name) => argv.includes(name)

if (has('--help') || has('-h')) {
  console.log(`codex-cli-web-ui — a Codex-shaped web UI for the OpenAI Codex CLI

Usage:
  codex-cli-web-ui [options]

Options:
  --port <n>      HTTP port (default 3120, env CODEX_CLI_WEB_PORT)
  --cwd <dir>     default working directory for new threads
  --host <host>   bind host (default 127.0.0.1)
  --update        git pull + reinstall + rebuild before starting
  --no-build      skip build (assumes web/dist exists)
  --data-dir <d>  where settings.json lives (default ~/.config/codex-cli-web)
  -h, --help      show this help

Env: CODEX_CLI_WEB_PORT, CODEX_CLI_WEB_CWD, CODEX_CLI_WEB_ROOTS,
     CODEX_CLI_WEB_DATA_DIR, CODEX_CLI_WEB_STATIC, CODEX_BIN
`)
  process.exit(0)
}

function run(command, args, cwd, env = process.env) {
  console.log(`$ ${command} ${args.join(' ')}`)
  const result = spawnSync(command, args, { cwd, stdio: 'inherit', env })
  if (result.status !== 0) {
    console.error(`命令失败：${command} ${args.join(' ')}`)
    process.exit(result.status ?? 1)
  }
}

function ensureInstall() {
  if (!existsSync(join(INSTALL_DIR, 'package.json'))) {
    console.log(`首次运行：安装到 ${INSTALL_DIR}`)
    mkdirSync(INSTALL_DIR, { recursive: true })
    run('git', ['clone', '--depth', '1', REPO, INSTALL_DIR], undefined)
  } else if (has('--update')) {
    run('git', ['pull', '--ff-only'], INSTALL_DIR)
  }

  const needsInstall = !existsSync(join(INSTALL_DIR, 'node_modules'))
  if (needsInstall || has('--update')) {
    run('npm', ['install', '--no-audit', '--no-fund'], INSTALL_DIR)
  }

  const needsBuild = !existsSync(join(INSTALL_DIR, 'web', 'dist', 'index.html'))
  if ((needsBuild || has('--update')) && !has('--no-build')) {
    run('npm', ['run', 'build'], INSTALL_DIR)
  }
}

function start() {
  const env = { ...process.env }
  const port = flag('--port', process.env.CODEX_CLI_WEB_PORT || '3120')
  const cwd = flag('--cwd', process.env.CODEX_CLI_WEB_CWD || process.cwd())
  const host = flag('--host', process.env.CODEX_CLI_WEB_HOST || '127.0.0.1')
  const dataDir = flag('--data-dir', process.env.CODEX_CLI_WEB_DATA_DIR || '')

  env.CODEX_CLI_WEB_PORT = port
  env.CODEX_CLI_WEB_CWD = cwd
  env.CODEX_CLI_WEB_HOST = host
  if (dataDir) env.CODEX_CLI_WEB_DATA_DIR = dataDir

  console.log(`\n  codex-cli-web-ui  →  http://${host}:${port}\n`)
  const child = spawn(process.execPath, [join(INSTALL_DIR, 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'server/index.ts'], {
    cwd: INSTALL_DIR,
    stdio: 'inherit',
    env,
  })
  const stop = () => child.kill('SIGTERM')
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
  child.on('exit', (code) => process.exit(code ?? 0))
}

ensureInstall()
start()
