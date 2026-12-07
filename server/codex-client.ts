/**
 * Codex app-server 客户端：把 JSON-RPC over stdio 包成 Promise 调用 + 事件流。
 *
 * 协议来自 `codex app-server generate-ts`（见 ../protocol）。这里只做最薄的一层：
 *   - request(method, params) → Promise<result>
 *   - on(method, handler) → 订阅服务端通知（流式 delta、工具卡片、审批请求）
 */
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'

type JsonRpcId = number | string

type Pending = {
  resolve: (value: unknown) => void
  reject: (error: Error) => void
  timer: NodeJS.Timeout
}

export type Notification = { method: string; params: unknown }

export type ServerRequest = { id: JsonRpcId; method: string; params: unknown }

export class CodexClient {
  private child: ChildProcessWithoutNullStreams | null = null
  private buffer = ''
  private nextId = 1
  private pending = new Map<JsonRpcId, Pending>()
  private handlers = new Map<string, Set<(params: unknown) => void>>()
  private requestHandlers = new Map<string, (params: unknown) => Promise<unknown>>()
  private ready: Promise<void> | null = null

  /** 启动 `codex app-server` 并完成 initialize 握手。 */
  start(bin = 'codex', args = ['app-server', '--listen', 'stdio://']): Promise<void> {
    if (this.ready) return this.ready
    this.ready = new Promise<void>((resolve, reject) => {
      const child = spawn(bin, args, { stdio: ['pipe', 'pipe', 'pipe'] })
      this.child = child
      let settled = false

      child.stdout.setEncoding('utf8')
      child.stdout.on('data', (chunk: string) => this.feed(chunk))
      child.stderr.setEncoding('utf8')
      child.stderr.on('data', (chunk: string) => {
        for (const line of chunk.split('\n')) {
          if (line.trim()) console.log('[app-server]', line.trim().slice(0, 300))
        }
      })
      child.on('exit', (code) => {
        console.log(`[app-server] exited code=${code}`)
        this.child = null
        this.ready = null
        for (const [, p] of this.pending) {
          clearTimeout(p.timer)
          p.reject(new Error('app-server exited'))
        }
        this.pending.clear()
      })
      child.on('error', (error) => {
        if (!settled) {
          settled = true
          reject(error)
        }
      })

      this.request('initialize', {
        clientInfo: { name: 'codex-web', title: 'Codex Web', version: '0.1.0' },
        capabilities: null,
      })
        .then(() => {
          // 有些版本要求显式发送 initialized 通知
          this.notify('initialized', {})
          settled = true
          resolve()
        })
        .catch((error: Error) => {
          settled = true
          reject(error)
        })
    })
    return this.ready
  }

  get alive(): boolean {
    return this.child !== null
  }

  /** 发一条 JSON-RPC 请求。 */
  request<T = unknown>(method: string, params: unknown, timeoutMs = 120_000): Promise<T> {
    const child = this.child
    if (!child) return Promise.reject(new Error('app-server 未启动'))
    const id = this.nextId++
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`请求超时：${method}`))
      }, timeoutMs)
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject, timer })
      this.send({ jsonrpc: '2.0', id, method, params })
    })
  }

  /** 发一条通知（无 id、无响应）。 */
  notify(method: string, params: unknown): void {
    this.send({ jsonrpc: '2.0', method, params })
  }

  /** 订阅服务端通知。 */
  on(method: string, handler: (params: unknown) => void): () => void {
    let set = this.handlers.get(method)
    if (!set) {
      set = new Set()
      this.handlers.set(method, set)
    }
    set.add(handler)
    return () => set?.delete(handler)
  }

  /** 注册处理服务端发来的请求（审批等）。 */
  onRequest(method: string, handler: (params: unknown) => Promise<unknown>): void {
    this.requestHandlers.set(method, handler)
  }

  stop(): void {
    this.child?.kill('SIGTERM')
    this.child = null
    this.ready = null
  }

  private send(message: unknown): void {
    const child = this.child
    if (!child) return
    child.stdin.write(JSON.stringify(message) + '\n')
  }

  private feed(chunk: string): void {
    this.buffer += chunk
    let index = this.buffer.indexOf('\n')
    while (index >= 0) {
      const line = this.buffer.slice(0, index).trim()
      this.buffer = this.buffer.slice(index + 1)
      if (line) this.dispatch(line)
      index = this.buffer.indexOf('\n')
    }
  }

  private dispatch(line: string): void {
    let message: Record<string, unknown>
    try {
      message = JSON.parse(line) as Record<string, unknown>
    } catch {
      console.log('[app-server] 非 JSON 输出:', line.slice(0, 200))
      return
    }

    const id = message.id as JsonRpcId | undefined
    const method = message.method as string | undefined

    // 服务端请求：带 id + method
    if (method && id !== undefined) {
      const handler = this.requestHandlers.get(method)
      if (!handler) {
        this.send({ jsonrpc: '2.0', id, error: { code: -32601, message: `unhandled: ${method}` } })
        return
      }
      handler(message.params)
        .then((result) => this.send({ jsonrpc: '2.0', id, result }))
        .catch((error: Error) =>
          this.send({ jsonrpc: '2.0', id, error: { code: -32000, message: error.message } }),
        )
      return
    }

    // 响应
    if (id !== undefined && this.pending.has(id)) {
      const pending = this.pending.get(id)!
      this.pending.delete(id)
      clearTimeout(pending.timer)
      if (message.error) {
        const error = message.error as { message?: string }
        pending.reject(new Error(`RPC 错误：${error.message ?? JSON.stringify(error)}`))
      } else {
        pending.resolve(message.result)
      }
      return
    }

    // 通知
    if (method) {
      const params = message.params as unknown
      for (const handler of this.handlers.get(method) ?? []) handler(params)
      for (const handler of this.handlers.get('*') ?? []) handler({ method, params })
    }
  }
}
