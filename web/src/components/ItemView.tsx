import { useEffect, useMemo, useState } from 'react'
import { Check, ChevronDown, Loader2, SquareTerminal, FileDiff, ListChecks, Brain, Copy, AlertTriangle } from 'lucide-react'
import type { Item } from '../state/reducer'
import { Markdown } from './Markdown'

const COLLAPSE_LINES = 12

function useCopy(): [boolean, (text: string) => void] {
  const [copied, setCopied] = useState(false)
  const copy = (text: string) => {
    void navigator.clipboard?.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1200)
  }
  return [copied, copy]
}

function CommandCard({ item }: { item: Item }) {
  const [open, setOpen] = useState(false)
  const [copied, copy] = useCopy()
  const output = item.output ?? ''
  const lines = output.split('\n')
  const truncated = !open && lines.length > COLLAPSE_LINES
  const shown = truncated ? lines.slice(0, COLLAPSE_LINES).join('\n') : output
  const failed = item.status?.toLowerCase().includes('fail')

  return (
    <div
      className="my-3 overflow-hidden rounded-xl border text-[13px]"
      style={{ borderColor: 'var(--border)', background: 'var(--panel)' }}
    >
      <div className="flex items-center gap-2 px-3 py-2">
        <span
          className="flex size-6 shrink-0 items-center justify-center rounded-md"
          style={{ background: 'var(--panel-2)', color: failed ? '#e5484d' : 'var(--accent)' }}
        >
          {item.streaming ? <Loader2 size={13} className="animate-spin" /> : <SquareTerminal size={13} />}
        </span>
        <code className="min-w-0 flex-1 truncate font-mono text-[12.5px]" style={{ color: 'var(--text)' }}>
          {item.command || '…'}
        </code>
        <span className="shrink-0 text-[11px]" style={{ color: 'var(--muted)' }}>
          {item.cwd?.split('/').slice(-1)[0]}
        </span>
        <button
          type="button"
          onClick={() => copy(output)}
          className="shrink-0 rounded-md p-1 hover:bg-black/5 dark:hover:bg-white/10"
          title="复制输出"
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
        </button>
        {lines.length > COLLAPSE_LINES ? (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="shrink-0 rounded-md p-1 hover:bg-black/5 dark:hover:bg-white/10"
            title={open ? '收起' : '展开'}
          >
            <ChevronDown size={13} className={open ? 'rotate-180 transition' : 'transition'} />
          </button>
        ) : null}
      </div>
      {output ? (
        <pre
          className="max-h-72 overflow-auto border-t px-3 py-2 font-mono text-[12px] leading-relaxed whitespace-pre-wrap"
          style={{ borderColor: 'var(--border)', background: 'var(--code-bg)', color: 'var(--text)' }}
        >
          {shown}
          {truncated ? '\n…' : ''}
        </pre>
      ) : null}
    </div>
  )
}

function DiffCard({ item }: { item: Item }) {
  const changes = item.changes ?? []
  return (
    <div
      className="my-3 overflow-hidden rounded-xl border text-[13px]"
      style={{ borderColor: 'var(--border)', background: 'var(--panel)' }}
    >
      <div className="flex items-center gap-2 px-3 py-2">
        <FileDiff size={13} style={{ color: 'var(--accent)' }} />
        <span className="font-medium">文件改动</span>
        <span className="text-[11px]" style={{ color: 'var(--muted)' }}>
          {changes.length} 个文件
        </span>
      </div>
      {changes.map((change, index) => (
        <div key={`${change.path}-${index}`} className="border-t" style={{ borderColor: 'var(--border)' }}>
          <div className="px-3 py-1.5 font-mono text-[12px]" style={{ color: 'var(--text)' }}>
            {change.path}
          </div>
          {change.patch ? (
            <pre
              className="max-h-64 overflow-auto px-3 pb-2 font-mono text-[11.5px] leading-relaxed"
              style={{ background: 'var(--code-bg)' }}
            >
              {change.patch.split('\n').map((line, lineIndex) => (
                <div
                  key={lineIndex}
                  style={{
                    color: line.startsWith('+')
                      ? '#2f9e44'
                      : line.startsWith('-')
                        ? '#e5484d'
                        : 'var(--muted)',
                  }}
                >
                  {line || ' '}
                </div>
              ))}
            </pre>
          ) : null}
        </div>
      ))}
    </div>
  )
}

function PlanCard({ item }: { item: Item }) {
  const steps = useMemo(() => (item.text ?? '').split('\n').filter(Boolean), [item.text])
  return (
    <div
      className="my-3 rounded-xl border px-3 py-2 text-[13px]"
      style={{ borderColor: 'var(--border)', background: 'var(--panel)' }}
    >
      <div className="mb-1.5 flex items-center gap-2 font-medium">
        <ListChecks size={13} style={{ color: 'var(--accent)' }} />
        执行计划
      </div>
      <ol className="list-decimal space-y-0.5 pl-5" style={{ color: 'var(--text)' }}>
        {steps.map((step, index) => (
          <li key={index}>{step.replace(/^[-*]\s*/, '')}</li>
        ))}
      </ol>
    </div>
  )
}

function ReasoningCard({ item }: { item: Item }) {
  const [open, setOpen] = useState(false)
  const text = item.text ?? ''
  if (!text.trim()) return null
  return (
    <div className="my-2 text-[13px]" style={{ color: 'var(--muted)' }}>
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex items-center gap-1.5 hover:underline">
        <Brain size={13} />
        思考过程
        <ChevronDown size={12} className={open ? 'rotate-180 transition' : 'transition'} />
      </button>
      {open ? (
        <pre className="mt-1.5 max-h-60 overflow-auto border-l-2 pl-3 font-mono text-[11.5px] whitespace-pre-wrap" style={{ borderColor: 'var(--border)' }}>
          {text}
        </pre>
      ) : null}
    </div>
  )
}

export function ItemView({ item }: { item: Item }) {
  switch (item.kind) {
    case 'userMessage':
      return (
        <div className="flex justify-end">
          <div
            className="max-w-[85%] rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap"
            style={{ background: 'var(--user-bubble)', color: 'var(--text)' }}
          >
            {item.text}
          </div>
        </div>
      )
    case 'agentMessage':
      return (
        <div className={`md ${item.streaming ? 'streaming-cursor' : ''}`}>
          <Markdown>{item.text ?? ''}</Markdown>
        </div>
      )
    case 'commandExecution':
      return <CommandCard item={item} />
    case 'fileChange':
      return <DiffCard item={item} />
    case 'plan':
      return <PlanCard item={item} />
    case 'reasoning':
      return <ReasoningCard item={item} />
    default:
      return (
        <div className="my-2 flex items-center gap-2 text-[12px]" style={{ color: 'var(--muted)' }}>
          <AlertTriangle size={12} />
          未识别事件：{(item.raw as { type?: string })?.type ?? item.kind}
        </div>
      )
  }
}

export function useDarkMode(): [boolean, () => void] {
  const [dark, setDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches)
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])
  return [dark, () => setDark((value) => !value)]
}
