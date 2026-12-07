/**
 * 与 codex-web 后端通信：建线程、发消息、订阅 SSE。
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { emptyState, reduce, stateFromThread, type RawEvent, type ThreadState } from './reducer'

const BASE = '' // 与页面同源

export type Chat = {
  state: ThreadState
  sending: boolean
  error: string
  approvals: { id: string; method: string; params?: unknown }[]
  decide: (id: string, decision: 'approve' | 'deny') => Promise<void>
  send: (text: string) => Promise<void>
  stop: () => Promise<void>
  reset: (cwd?: string) => Promise<void>
  open: (threadId: string) => Promise<void>
}

export function useChat(initialCwd: string): Chat {
  const [state, setState] = useState<ThreadState>(() => emptyState('', initialCwd))
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [approvals, setApprovals] = useState<{ id: string; method: string; params?: unknown }[]>([])
  const threadRef = useRef('')

  // SSE：后端把 app-server 事件按线程推过来
  useEffect(() => {
    const source = new EventSource(`${BASE}/api/events`)
    source.addEventListener('thread', (message) => {
      try {
        const payload = JSON.parse((message as MessageEvent).data) as { threadId: string; event: RawEvent }
        const eventThread = payload.threadId || payload.event.threadId || ''
        if (eventThread && threadRef.current && eventThread !== threadRef.current) return
        if (eventThread && !threadRef.current) threadRef.current = eventThread
        setState((previous) => {
          if (!previous.threadId && payload.threadId) previous = { ...previous, threadId: payload.threadId }
          return reduce(previous, payload.event)
        })
      } catch {
        /* 忽略坏帧 */
      }
    })
    source.onmessage = (message) => {
      try {
        const payload = JSON.parse(message.data) as {
          kind?: string
          id?: string
          method?: string
          params?: unknown
        }
        if (payload.kind === 'approval' && payload.id) {
          setApprovals((previous) =>
            previous.some((item) => item.id === payload.id)
              ? previous
              : [...previous, { id: payload.id!, method: payload.method ?? '', params: payload.params }],
          )
        }
        if (payload.kind === 'approval-timeout' && payload.id) {
          setApprovals((previous) => previous.filter((item) => item.id !== payload.id))
        }
      } catch {
        /* 忽略 */
      }
    }
    source.onerror = () => {
      /* EventSource 会自动重连 */
    }
    return () => source.close()
  }, [])

  const ensureThread = useCallback(async (cwdOverride?: string): Promise<string> => {
    if (threadRef.current) return threadRef.current
    const response = await fetch(`${BASE}/api/threads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cwd: cwdOverride || state.cwd || initialCwd || undefined }),
    })
    if (!response.ok) throw new Error(`建线程失败：HTTP ${response.status}`)
    const data = (await response.json()) as { threadId: string; cwd: string }
    threadRef.current = data.threadId
    setState((previous) => ({ ...previous, threadId: data.threadId, cwd: data.cwd }))
    return data.threadId
  }, [state.cwd, initialCwd, threadRef])

  const send = useCallback(
    async (text: string) => {
      const trimmed = text.trim()
      if (!trimmed || sending) return
      setSending(true)
      setError('')
      try {
        const threadId = await ensureThread()
        const response = await fetch(`${BASE}/api/turns`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ threadId, text: trimmed }),
        })
        if (!response.ok) throw new Error(`发送失败：HTTP ${response.status}`)
      } catch (e) {
        setError((e as Error).message)
      } finally {
        setSending(false)
      }
    },
    [sending, ensureThread],
  )

  const stop = useCallback(async () => {
    const threadId = threadRef.current
    if (!threadId) return
    await fetch(`${BASE}/api/turns/interrupt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ threadId, turnId: state.activeTurnId }),
    }).catch(() => undefined)
  }, [state.activeTurnId])

  const reset = useCallback(
    async (cwd?: string) => {
      threadRef.current = ''
      setState(emptyState('', cwd || initialCwd))
      await ensureThread(cwd).catch(() => undefined)
    },
    [initialCwd, ensureThread],
  )

  /** 打开一条历史会话：从 app-server 读 turns 重建 */
  const open = useCallback(async (threadId: string) => {
    setError('')
    try {
      const response = await fetch(`${BASE}/api/thread?id=${encodeURIComponent(threadId)}`)
      if (!response.ok) throw new Error(`读取会话失败：HTTP ${response.status}`)
      const data = (await response.json()) as { thread?: Record<string, unknown> }
      const thread = data.thread as Parameters<typeof stateFromThread>[0] | undefined
      if (!thread) throw new Error('会话不存在')
      threadRef.current = threadId
      setState(stateFromThread(thread))
    } catch (e) {
      setError((e as Error).message)
    }
  }, [])

  const decide = useCallback(async (id: string, decision: 'approve' | 'deny') => {
    setApprovals((previous) => previous.filter((item) => item.id !== id))
    await fetch(`/api/approvals/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision }),
    }).catch(() => undefined)
  }, [])

  return { state, sending, error, approvals, decide, send, stop, reset, open }
}
