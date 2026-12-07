/**
 * Codex Web 后端：起一个 `codex app-server`，把它的 JSON-RPC 事件流翻译成
 * 前端友好的 REST + SSE。
 *
 * 端口默认 3120（不占用站点已有的 3080/3103/3110/3113/3210 等）。
 */
import http from 'node:http'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { homedir } from 'node:os'
import { statSync } from 'node:fs'
import { CodexClient } from './codex-client.js'

const PORT = Number(process.env.CODEX_CLI_WEB_PORT || 3120)
const BIN = process.env.CODEX_BIN || 'codex'
const DEFAULT_CWD = process.env.CODEX_CLI_WEB_CWD || process.cwd()
const DATA_DIR = process.env.CODEX_CLI_WEB_DATA_DIR || join(homedir(), '.config', 'codex-cli-web')
const STATIC_DIR = process.env.CODEX_CLI_WEB_STATIC || join(process.cwd(), 'web', 'dist')
const PROJECT_ROOTS = (process.env.CODEX_CLI_WEB_ROOTS || `${DEFAULT_CWD}`)
  .split(':')
  .map((root) => root.trim())
  .filter(Boolean)

const client = new CodexClient()

const SETTINGS_FILE = join(DATA_DIR, 'settings.json')
type Settings = {
  model: string
  modelProvider: string
  approvalPolicy: string
  sandbox: string
  defaultCwd: string
  theme: 'system' | 'light' | 'dark'
  pinnedThreadIds: string[]
}
const DEFAULT_SETTINGS: Settings = {
  model: 'deepseek-v4-1-flash-261017',
  modelProvider: 'ark',
  approvalPolicy: 'never',
  sandbox: 'danger-full-access',
  defaultCwd: DEFAULT_CWD,
  theme: 'dark',
  pinnedThreadIds: [],
}
function readSettings(): Settings {
  try {
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(readFileSync(SETTINGS_FILE, 'utf8')) as Partial<Settings>) }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}
function writeSettings(next: Settings): void {
  mkdirSync(dirname(SETTINGS_FILE), { recursive: true })
  writeFileSync(SETTINGS_FILE, JSON.stringify(next, null, 2))
}

/** 挂起的审批：id → resolve（前端回传 decide 后放行） */
const pendingApprovals = new Map<
  string,
  { resolve: (decision: 'approve' | 'deny') => void; timer: NodeJS.Timeout }
>()

/** 每个 SSE 连接对应一个订阅者 */
const subscribers = new Set<http.ServerResponse>()

/** 内存里保留最近的会话事件，刷新页面能恢复 */
const history = new Map<string, unknown[]>()
const MAX_HISTORY = 2000

function push(threadId: string, event: unknown): void {
  const list = history.get(threadId) ?? []
  list.push(event)
  if (list.length > MAX_HISTORY) list.splice(0, list.length - MAX_HISTORY)
  history.set(threadId, list)
  for (const res of subscribers) {
    res.write(`event: thread\ndata: ${JSON.stringify({ threadId, event })}\n\n`)
  }
}

function broadcastGlobal(event: unknown): void {
  for (const res of subscribers) {
    res.write(`data: ${JSON.stringify(event)}\n\n`)
  }
}

/** 把 app-server 的通知翻译成前端事件 */
function wireNotifications(): void {
  // thread/started 的 threadId 藏在 thread 对象里
  client.on('thread/started', (params) => {
    const p = params as { thread?: { id?: string } }
    const threadId = p.thread?.id ?? ''
    push(threadId, { kind: 'thread/started', thread: p.thread })
  })

  const translate = (kind: string) => (params: unknown) => {
    const p = params as { threadId?: string; [key: string]: unknown }
    const threadId = p.threadId ?? ''
    push(threadId, { kind, ...p })
  }

  for (const method of [
    'item/agentMessage/delta',
    'item/started',
    'item/completed',
    'turn/started',
    'turn/completed',
    'error',
    'thread/started',
    'thread/status/changed',
    'thread/tokenUsage/updated',
    'item/commandExecution/outputDelta',
    'item/commandExecution/terminalInteraction',
    'item/fileChange/patchUpdated',
    'item/plan/delta',
    'item/reasoning/summaryDelta',
    'item/reasoning/contentDelta',
  ]) {
    client.on(method, translate(method))
  }

  // 通配：把没显式处理的通知也转给前端，方便调试
  client.on('*', (payload) => {
    const { method, params } = payload as { method: string; params: { threadId?: string } }
    const known = [
      'item/agentMessage/delta',
      'item/started',
      'item/completed',
      'turn/started',
      'turn/completed',
      'thread/status/changed',
      'thread/tokenUsage/updated',
    ]
    if (known.includes(method)) return
    const threadId = params?.threadId || ''
    if (threadId) push(threadId, { kind: method, ...params })
  })

  // 审批：approvalPolicy=never 直接放行；其它策略挂起等前端点。
  // 各 method 的返回结构不同：v2 用 accept/decline，旧版用 approved/denied。
  const respond = (method: string, decision: 'approve' | 'deny') => {
    if (method === 'item/commandExecution/requestApproval' || method === 'item/fileChange/requestApproval' || method === 'item/permissions/requestApproval') {
      return { decision: decision === 'approve' ? 'accept' : 'decline' }
    }
    if (method === 'execCommandApproval' || method === 'applyPatchApproval') {
      return decision === 'approve' ? { decision: 'approved' } : { decision: { denied: { rejection: '用户拒绝' } } }
    }
    return { decision: decision === 'approve' ? 'accept' : 'decline' }
  }

  const handleApproval = (method: string) =>
    client.onRequest(method, async (params) => {
      const settings = readSettings()
      console.log(`[approval] ${method} policy=${settings.approvalPolicy}`, JSON.stringify(params).slice(0, 160))
      if (settings.approvalPolicy === 'never') return respond(method, 'approve')
      const id = randomUUID()
      const decision = await new Promise<'approve' | 'deny'>((resolve) => {
        const timer = setTimeout(() => {
          pendingApprovals.delete(id)
          broadcastGlobal({ kind: 'approval-timeout', id })
          resolve('deny')
        }, 300_000)
        pendingApprovals.set(id, { resolve, timer })
        broadcastGlobal({ kind: 'approval', id, method, params })
      })
      return respond(method, decision)
    })

  for (const method of [
    'execCommandApproval',
    'applyPatchApproval',
    'item/commandExecution/requestApproval',
    'item/fileChange/requestApproval',
    'item/permissions/requestApproval',
  ]) {
    handleApproval(method)
  }
}

function json(res: http.ServerResponse, status: number, body: unknown): void {
  const data = Buffer.from(JSON.stringify(body), 'utf8')
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': data.length,
    'Cache-Control': 'no-store',
  })
  res.end(data)
}

async function readBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk as Buffer)
  if (!chunks.length) return {}
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>
  } catch {
    return {}
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const path = url.pathname

  // CORS：开发时前端跑在 3121
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'content-type')
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
    return
  }

  try {
    if (path === '/api/health') {
      return json(res, 200, { ok: true, appServer: client.alive, cwd: DEFAULT_CWD })
    }

    if (path === '/api/config' && req.method === 'GET') {
      return json(res, 200, { cwd: DEFAULT_CWD, exists: existsSync(DEFAULT_CWD) })
    }

    // 建线程
    if (path === '/api/threads' && req.method === 'POST') {
      const body = await readBody(req)
      const cwd = String(body.cwd || DEFAULT_CWD)
      const settings = readSettings()
      const result = (await client.request('thread/start', {
        cwd,
        model: settings.model || null,
        modelProvider: settings.modelProvider || null,
        approvalPolicy: settings.approvalPolicy || 'never',
        sandbox: settings.sandbox || 'danger-full-access',
      })) as { thread?: { id: string }; threadId?: string; id?: string }
      const threadId = result.thread?.id ?? result.threadId ?? result.id ?? randomUUID()
      return json(res, 200, { threadId, cwd })
    }

    // 列线程：按项目（cwd）分组返回
    if (path === '/api/threads' && req.method === 'GET') {
      const result = (await client.request('thread/list', { limit: 200 })) as {
        data?: {
          id: string
          preview?: string
          name?: string | null
          updatedAt?: number
          createdAt?: number
          environments?: { cwd?: string }[]
          cwd?: string
        }[]
        nextCursor?: string
      }
      const threads = (result.data ?? []).map((thread) => {
        const cwd = thread.cwd ?? thread.environments?.[0]?.cwd ?? ''
        return {
          id: thread.id,
          title: (thread.name || thread.preview || '未命名会话').slice(0, 80),
          cwd,
          updatedAt: thread.updatedAt ?? thread.createdAt ?? 0,
        }
      })
      const projects = new Map<string, { path: string; name: string; threads: typeof threads; updatedAt: number }>()
      for (const thread of threads) {
        const key = thread.cwd || '(未指定目录)'
        const project = projects.get(key) ?? {
          path: key,
          name: key.split('/').filter(Boolean).pop() ?? key,
          threads: [],
          updatedAt: 0,
        }
        project.threads.push(thread)
        project.updatedAt = Math.max(project.updatedAt, thread.updatedAt)
        projects.set(key, project)
      }
      const list = [...projects.values()].sort((a, b) => b.updatedAt - a.updatedAt)
      return json(res, 200, { projects: list, threads })
    }

    // 可选项目目录：扫描常用根目录 + 已有会话的 cwd
    if (path === '/api/projects/suggest' && req.method === 'GET') {
      const roots = PROJECT_ROOTS
      const seen = new Set<string>()
      const dirs: { path: string; name: string }[] = []
      const add = (dir: string) => {
        if (!dir || seen.has(dir) || !existsSync(dir)) return
        seen.add(dir)
        dirs.push({ path: dir, name: dir.split('/').filter(Boolean).pop() ?? dir })
      }
      for (const root of roots) {
        add(root)
        try {
          for (const entry of readdirSync(root, { withFileTypes: true })) {
            if (!entry.isDirectory() || entry.name.startsWith('.')) continue
            add(`${root}/${entry.name}`)
          }
        } catch {
          /* 目录不可读就跳过 */
        }
      }
      return json(res, 200, { dirs: dirs.slice(0, 60) })
    }

    // 搜索：标题 + 目录 +（必要时）会话内容
    if (path === '/api/search' && req.method === 'GET') {
      const keyword = (url.searchParams.get('q') || '').trim().toLowerCase()
      const deep = url.searchParams.get('deep') === '1'
      const result = (await client.request('thread/list', { limit: 300 })) as {
        data?: {
          id: string
          preview?: string
          name?: string | null
          updatedAt?: number
          environments?: { cwd?: string }[]
        }[]
      }
      const all = (result.data ?? []).map((thread) => ({
        id: thread.id,
        title: (thread.name || thread.preview || '未命名会话').slice(0, 80),
        cwd: thread.environments?.[0]?.cwd ?? '',
        updatedAt: thread.updatedAt ?? 0,
      }))
      const matched = all.filter(
        (thread) =>
          !keyword ||
          thread.title.toLowerCase().includes(keyword) ||
          thread.cwd.toLowerCase().includes(keyword),
      )

      // 深度搜索：标题/目录没命中时，翻最近 30 个会话的内容
      let contentHits: typeof all = []
      if (deep && keyword) {
        const candidates = all.filter((thread) => !matched.includes(thread)).slice(0, 30)
        const found: typeof all = []
        for (const thread of candidates) {
          try {
            const read = (await client.request(
              'thread/read',
              { threadId: thread.id, includeTurns: true },
              // 单个会读取失败不影响整体
            )) as { thread?: { turns?: { items?: Record<string, unknown>[] }[] } }
            const turns = read.thread?.turns ?? []
            const hit = turns.some((turn) =>
              (turn.items ?? []).some((item) => {
                const text = JSON.stringify(item).toLowerCase()
                return text.includes(keyword)
              }),
            )
            if (hit) found.push({ ...thread, snippet: `内容命中：${keyword}` } as (typeof all)[number])
          } catch {
            /* 忽略单条失败 */
          }
        }
        contentHits = found
      }

      return json(res, 200, { threads: [...matched, ...contentHits].slice(0, 50) })
    }

    // 设置：存在 ~/.config/harness/codex-web.json，用于新建线程时的默认值
    if (path === '/api/settings' && req.method === 'GET') {
      return json(res, 200, readSettings())
    }
    if (path === '/api/settings' && req.method === 'POST') {
      const body = await readBody(req)
      const next = { ...readSettings(), ...body }
      writeSettings(next)
      return json(res, 200, next)
    }

    // 读线程（历史）
    if (path === '/api/thread' && req.method === 'GET') {
      const threadId = url.searchParams.get('id') || ''
      const result = await client.request('thread/read', { threadId, includeTurns: true })
      return json(res, 200, result)
    }

    // 发消息
    if (path === '/api/turns' && req.method === 'POST') {
      const body = await readBody(req)
      const threadId = String(body.threadId || '')
      const text = String(body.text || '')
      if (!threadId || !text) return json(res, 400, { error: '需要 threadId 和 text' })
      const result = await client.request('turn/start', {
        threadId,
        input: [{ type: 'text', text, text_elements: [] }],
      })
      return json(res, 200, { ok: true, result })
    }

    // 中断
    if (path === '/api/turns/interrupt' && req.method === 'POST') {
      const body = await readBody(req)
      const result = await client.request('turn/interrupt', {
        threadId: String(body.threadId || ''),
        turnId: body.turnId ? String(body.turnId) : null,
      })
      return json(res, 200, result)
    }

    // 前端回传审批决定
    const approvalMatch = /^\/api\/approvals\/([a-zA-Z0-9-]+)$/.exec(path)
    if (approvalMatch && req.method === 'POST') {
      const body = await readBody(req)
      const pending = pendingApprovals.get(approvalMatch[1])
      if (!pending) return json(res, 404, { error: '审批已过期' })
      pendingApprovals.delete(approvalMatch[1])
      clearTimeout(pending.timer)
      const decision = body.decision === 'approve' ? 'approve' : 'deny'
      pending.resolve(decision)
      return json(res, 200, { ok: true, decision })
    }

    // 历史事件（刷新恢复）
    if (path === '/api/history' && req.method === 'GET') {
      const threadId = url.searchParams.get('id') || ''
      return json(res, 200, { events: history.get(threadId) ?? [] })
    }

    // 静态资源：web/dist 存在时由同一个端口托管
    if (req.method === 'GET' && !path.startsWith('/api/')) {
      const rootDir = STATIC_DIR
      if (existsSync(rootDir)) {
        const relative = path === '/' ? '/index.html' : path
        const file = join(rootDir, relative)
        if (existsSync(file) && statSync(file).isFile()) {
          const ext = relative.split('.').pop() ?? ''
          const types: Record<string, string> = {
            html: 'text/html; charset=utf-8',
            js: 'text/javascript; charset=utf-8',
            css: 'text/css; charset=utf-8',
            svg: 'image/svg+xml',
            png: 'image/png',
            json: 'application/json; charset=utf-8',
            woff2: 'font/woff2',
          }
          res.writeHead(200, { 'Content-Type': types[ext] ?? 'application/octet-stream' })
          res.end(readFileSync(file))
          return
        }
      }
    }

    // SSE 事件流
    if (path === '/api/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      })
      res.write(': connected\n\n')
      subscribers.add(res)
      const ping = setInterval(() => res.write(': ping\n\n'), 15_000)
      req.on('close', () => {
        clearInterval(ping)
        subscribers.delete(res)
      })
      return
    }

    json(res, 404, { error: 'not found', path })
  } catch (error) {
    json(res, 500, { error: (error as Error).message })
  }
})

async function main(): Promise<void> {
  wireNotifications()
  await client.start(BIN)
  console.log(`[codex-web] app-server ready (cwd=${DEFAULT_CWD})`)
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`[codex-web] http://127.0.0.1:${PORT}`)
  })
}

main().catch((error: Error) => {
  if (/ENOENT/.test(error.message)) {
    console.error(
      [
        '[codex-cli-web-ui] 找不到 codex 可执行文件。',
        '',
        '请先安装并配置 Codex CLI：',
        '  npm install -g @openai/codex',
        '  codex --version           # 确认在 PATH 里',
        '  codex login               # 或配置 ~/.codex/config.toml 使用自定义模型端点',
        '',
        '如果 codex 装在自定义路径，用 CODEX_BIN=/path/to/codex 指定。',
      ].join('\n'),
    )
  } else {
    console.error('[codex-cli-web-ui] 启动失败:', error.message)
  }
  process.exit(1)
})
