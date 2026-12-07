/**
 * 事件状态机：把 app-server 的原始事件折叠成「一屏对话」需要的数据。
 *
 * 复刻官方 Codex 的呈现方式：
 *   用户消息 → 助手消息（流式）→ 工具卡片（bash / diff / plan）→ 结论
 */
export type ItemKind =
  | 'userMessage'
  | 'agentMessage'
  | 'commandExecution'
  | 'fileChange'
  | 'plan'
  | 'reasoning'
  | 'mcpToolCall'
  | 'other'

export type Item = {
  id: string
  kind: ItemKind
  /** 正在生成 */
  streaming?: boolean
  text?: string
  command?: string
  cwd?: string
  output?: string
  status?: string
  changes?: { path: string; patch?: string; kind?: string }[]
  raw?: unknown
}

export type Turn = {
  id: string
  status: 'inProgress' | 'completed' | 'failed'
  items: Item[]
  summary?: string
}

export type ThreadState = {
  threadId: string
  cwd: string
  turns: Turn[]
  activeTurnId?: string
  busy: boolean
  model?: string
  tokens?: { input?: number; output?: number; total?: number }
}

export type RawEvent = {
  kind: string
  threadId?: string
  turnId?: string
  [key: string]: unknown
}

function kindOf(type: string | undefined): ItemKind {
  switch (type) {
    case 'userMessage':
    case 'agentMessage':
    case 'commandExecution':
    case 'fileChange':
    case 'plan':
    case 'reasoning':
    case 'mcpToolCall':
      return type
    default:
      return 'other'
  }
}

function itemText(item: Record<string, unknown>): string {
  if (typeof item.text === 'string') return item.text
  const content = item.content as { type?: string; text?: string }[] | undefined
  if (Array.isArray(content)) {
    return content
      .filter((c) => c?.type === 'text' && typeof c.text === 'string')
      .map((c) => c.text)
      .join('\n')
  }
  return ''
}

function toItem(raw: Record<string, unknown>): Item {
  const type = String(raw.type ?? '')
  const item: Item = {
    id: String(raw.id ?? ''),
    kind: kindOf(type),
    raw,
  }
  if (type === 'userMessage' || type === 'agentMessage') {
    item.text = itemText(raw)
  } else if (type === 'commandExecution') {
    item.command = String(raw.command ?? '')
    item.cwd = String(raw.cwd ?? '')
    item.status = String(raw.status ?? '')
    const agg = raw.aggregatedOutput ?? raw.output
    if (typeof agg === 'string') item.output = agg
  } else if (type === 'fileChange') {
    const changes = raw.changes as { path?: string; patch?: string; kind?: unknown }[] | undefined
    item.changes = Array.isArray(changes)
      ? changes.map((c) => ({ path: String(c.path ?? ''), patch: c.patch, kind: JSON.stringify(c.kind ?? '') }))
      : []
    item.status = String(raw.status ?? '')
  } else if (type === 'plan' || type === 'reasoning') {
    item.text = String(raw.text ?? '')
    const summary = raw.summary as string[] | undefined
    if (!item.text && Array.isArray(summary)) item.text = summary.join('\n')
  }
  return item
}

/** 在状态里找 item，找不到就挂在当前 turn 上 */
function upsertItem(turn: Turn, item: Item, complete = false): void {
  const index = turn.items.findIndex((existing) => existing.id === item.id && item.id !== '')
  if (index >= 0) {
    const previous = turn.items[index]
    turn.items[index] = {
      ...previous,
      ...item,
      // 已累积的文字不要被空值覆盖
      text: item.text || previous.text,
      output: item.output ?? previous.output,
      streaming: !complete,
    }
  } else {
    turn.items.push({ ...item, streaming: !complete })
  }
}

export function reduce(state: ThreadState, event: RawEvent): ThreadState {
  const next: ThreadState = { ...state, turns: state.turns.map((t) => ({ ...t, items: [...t.items] })) }
  const turnId = event.turnId ?? ''
  const current = next.turns.find((t) => t.id === turnId) ?? next.turns[next.turns.length - 1]

  switch (event.kind) {
    case 'thread/started': {
      const thread = event.thread as { model?: string; cwd?: string } | undefined
      if (thread?.model) next.model = thread.model
      if (thread?.cwd) next.cwd = thread.cwd
      break
    }
    case 'turn/started': {
      const turn = event.turn as { id?: string } | undefined
      const id = turn?.id ?? turnId
      if (!next.turns.some((t) => t.id === id)) next.turns.push({ id, status: 'inProgress', items: [] })
      next.activeTurnId = id
      next.busy = true
      break
    }
    case 'item/started': {
      if (current) upsertItem(current, toItem(event.item as Record<string, unknown>), false)
      break
    }
    case 'item/completed': {
      if (current) upsertItem(current, toItem(event.item as Record<string, unknown>), true)
      break
    }
    case 'item/agentMessage/delta': {
      if (!current) break
      const id = String(event.itemId ?? '')
      const delta = String(event.delta ?? '')
      const existing = current.items.find((i) => i.id === id)
      if (existing) {
        existing.text = (existing.text ?? '') + delta
        existing.streaming = true
      } else {
        current.items.push({ id, kind: 'agentMessage', text: delta, streaming: true })
      }
      break
    }
    case 'item/commandExecution/outputDelta': {
      if (!current) break
      const id = String(event.itemId ?? '')
      const delta = String(event.delta ?? event.output ?? '')
      const existing = current.items.find((i) => i.id === id)
      if (existing) existing.output = (existing.output ?? '') + delta
      break
    }
    case 'item/reasoning/summaryDelta':
    case 'item/reasoning/contentDelta': {
      if (!current) break
      const id = String(event.itemId ?? '')
      const delta = String(event.delta ?? '')
      const existing = current.items.find((i) => i.id === id)
      if (existing) existing.text = (existing.text ?? '') + delta
      else current.items.push({ id, kind: 'reasoning', text: delta, streaming: true })
      break
    }
    case 'thread/tokenUsage/updated': {
      const usage = event.usage as { inputTokens?: number; outputTokens?: number; totalTokens?: number } | undefined
      if (usage) next.tokens = { input: usage.inputTokens, output: usage.outputTokens, total: usage.totalTokens }
      break
    }
    case 'turn/completed': {
      const turn = event.turn as { id?: string; status?: string } | undefined
      const id = turn?.id ?? turnId
      const target = next.turns.find((t) => t.id === id)
      if (target) {
        target.status = turn?.status === 'failed' ? 'failed' : 'completed'
        target.items = target.items.map((i) => ({ ...i, streaming: false }))
      }
      next.busy = false
      next.activeTurnId = undefined
      break
    }
    default:
      break
  }
  return next
}

export function emptyState(threadId = '', cwd = ''): ThreadState {
  return { threadId, cwd, turns: [], busy: false }
}


/** 用 thread/read 的历史重建状态（打开旧会话时用） */
export function stateFromThread(thread: {
  id: string
  cwd?: string
  model?: string
  turns?: { id: string; status?: string; items?: Record<string, unknown>[] }[]
}): ThreadState {
  const turns: Turn[] = (thread.turns ?? []).map((turn) => ({
    id: turn.id,
    status: turn.status === 'failed' ? 'failed' : 'completed',
    items: (turn.items ?? []).map((raw) => ({ ...toItem(raw), streaming: false })),
  }))
  return {
    threadId: thread.id,
    cwd: thread.cwd ?? '',
    model: thread.model,
    turns,
    busy: false,
  }
}
