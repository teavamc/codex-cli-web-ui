/**
 * 极小的 Runtime：把 codex-web 后端的 SSE 事件喂进 assistant-ui。
 *
 * 为什么不用 AI SDK：Codex 的流不是"一个 token 流"，而是
 * 助手文本 + 工具调用（bash/diff/计划）交织的事件流，直接写一个轻量 runtime 更直观。
 * 消息格式仍是 assistant-ui 的 ThreadMessageLike，UI 侧零改动。
 */
import {
  useExternalStoreRuntime,
  type AppendMessage,
  type ThreadMessageLike,
} from '@assistant-ui/react'
import { useMemo, useRef, useState } from 'react'
import { useChat } from './useChat'
import type { Item } from './reducer'

function itemToMessage(item: Item, messageId: string): ThreadMessageLike | null {
  switch (item.kind) {
    case 'userMessage':
      return { id: `${messageId}-user`, role: 'user', content: [{ type: 'text', text: item.text ?? '' }] }
    case 'agentMessage':
      return { id: messageId, role: 'assistant', content: [{ type: 'text', text: item.text ?? '' }] }
    case 'commandExecution':
      return {
        id: messageId,
        role: 'assistant',
        content: [
          {
            type: 'tool-call',
            toolCallId: item.id,
            toolName: 'bash',
            args: { command: item.command ?? '', cwd: item.cwd ?? '' },
            argsText: JSON.stringify({ command: item.command ?? '' }, null, 2),
            result: { output: item.output ?? '', status: item.status ?? '' },
            status: item.streaming ? { type: 'running' } : { type: 'complete' },
          } as never,
        ],
      }
    case 'fileChange':
      return {
        id: messageId,
        role: 'assistant',
        content: [
          {
            type: 'tool-call',
            toolCallId: item.id,
            toolName: 'file_change',
            args: { changes: item.changes ?? [] },
            argsText: JSON.stringify({ changes: item.changes ?? [] }, null, 2),
            result: { status: item.status ?? '' },
            status: item.streaming ? { type: 'running' } : { type: 'complete' },
          } as never,
        ],
      }
    case 'plan':
      return { id: messageId, role: 'assistant', content: [{ type: 'text', text: item.text ?? '' }] }
    case 'reasoning':
      return {
        id: messageId,
        role: 'assistant',
        content: [{ type: 'reasoning', text: item.text ?? '' } as never],
      }
    default:
      return null
  }
}

export function useCodexRuntime(initialCwd: string) {
  const chat = useChat(initialCwd)
  const [running, setRunning] = useState(false)
  const pending = useRef<string | null>(null)

  const messages = useMemo<(ThreadMessageLike & { id: string })[]>(() => {
    const out: (ThreadMessageLike & { id: string })[] = []
    for (const [turnIndex, turn] of chat.state.turns.entries()) {
      for (const [itemIndex, item] of turn.items.entries()) {
        // 助手文本合并到同一条消息里，避免一句一个气泡
        const messageId = `t${turnIndex}-i${itemIndex}`
        const message = itemToMessage(item, messageId)
        if (!message) continue
        const previous = out[out.length - 1]
        if (
          message.role === 'assistant' &&
          previous?.role === 'assistant' &&
          item.kind === 'agentMessage' &&
          message.content.length === 1 &&
          previous.content.length === 1 &&
          (previous.content[0] as { type?: string })?.type === 'text'
        ) {
          const prevText = (previous.content[0] as { text: string }).text
          out[out.length - 1] = {
            ...previous,
            content: [{ type: 'text', text: prevText + '\n\n' + (item.text ?? '') }],
          }
          continue
        }
        out.push(message as ThreadMessageLike & { id: string })
      }
    }
    return out
  }, [chat.state.turns])

  const onNew = async (message: AppendMessage) => {
    const text = message.content
      .filter((part): part is { type: 'text'; text: string } => part.type === 'text')
      .map((part) => part.text)
      .join('\n')
    if (!text.trim()) return
    setRunning(true)
    try {
      await chat.send(text)
    } finally {
      // 交给 SSE 事件判断真正结束；这里只解除输入框的阻塞
      setTimeout(() => setRunning(false), 300)
    }
  }

  const onCancel = async () => {
    await chat.stop()
    setRunning(false)
  }

  const runtime = useExternalStoreRuntime({
    messages,
    isRunning: chat.state.busy || running,
    convertMessage: (message: ThreadMessageLike & { id?: string }, index: number) => ({
      ...message,
      id: message.id ?? `m-${index}`,
    }),
    onNew,
    onCancel,
  })

  return { runtime, chat, pending }
}
