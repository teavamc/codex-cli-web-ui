/**
 * Codex 的工具卡片：bash（命令 + 输出）和文件改动（diff）。
 * 官方 clone 用 ToolFallback 只显示参数，这里换成 Codex 自己的呈现。
 */
import { useState } from 'react'
import { Check, ChevronDown, Copy, FileDiff, SquareTerminal } from 'lucide-react'

type ToolProps = {
  toolName: string
  args?: Record<string, unknown>
  result?: unknown
  status?: { type?: string }
}

const COLLAPSE_LINES = 14

function CommandCard({ args, result, status }: ToolProps) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const command = String(args?.command ?? '')
  const output = String((result as { output?: string } | undefined)?.output ?? '')
  const running = status?.type === 'running'
  const lines = output.split('\n')
  const truncated = !open && lines.length > COLLAPSE_LINES
  const shown = truncated ? lines.slice(0, COLLAPSE_LINES).join('\n') : output

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[#e5e5e5] bg-[#f7f7f8] text-[13px] dark:border-[#3a3a3a] dark:bg-[#1a1a1a]">
      <div className="flex items-center gap-2 px-3 py-2">
        <span className="text-[#10a37f]">
          <SquareTerminal size={13} className={running ? 'animate-pulse' : ''} />
        </span>
        <code className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-[#0d0d0d] dark:text-[#ececec]">
          {command || '…'}
        </code>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(output)
            setCopied(true)
            setTimeout(() => setCopied(false), 1200)
          }}
          className="rounded-md p-1 text-[#5d5d5d] hover:bg-black/[0.07] dark:text-[#cdcdcd] dark:hover:bg-white/15"
          title="复制输出"
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
        </button>
        {lines.length > COLLAPSE_LINES ? (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="rounded-md p-1 text-[#5d5d5d] hover:bg-black/[0.07] dark:text-[#cdcdcd] dark:hover:bg-white/15"
            title={open ? '收起' : '展开'}
          >
            <ChevronDown size={13} className={open ? 'rotate-180 transition' : 'transition'} />
          </button>
        ) : null}
      </div>
      {output ? (
        <pre className="max-h-80 overflow-auto border-t border-[#e5e5e5] bg-white px-3 py-2 font-mono text-[12px] leading-relaxed whitespace-pre-wrap text-[#0d0d0d] dark:border-[#3a3a3a] dark:bg-[#0d0d0d] dark:text-[#ececec]">
          {shown}
          {truncated ? '\n…' : ''}
        </pre>
      ) : null}
    </div>
  )
}

function DiffCard({ args }: ToolProps) {
  const changes = (args?.changes as { path?: string; patch?: string }[] | undefined) ?? []
  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[#e5e5e5] bg-[#f7f7f8] text-[13px] dark:border-[#3a3a3a] dark:bg-[#1a1a1a]">
      <div className="flex items-center gap-2 px-3 py-2">
        <FileDiff size={13} className="text-[#10a37f]" />
        <span className="font-medium text-[#0d0d0d] dark:text-[#ececec]">文件改动</span>
        <span className="text-[11px] text-[#5d5d5d] dark:text-[#afafaf]">{changes.length} 个文件</span>
      </div>
      {changes.map((change, index) => (
        <div key={`${change.path}-${index}`} className="border-t border-[#e5e5e5] dark:border-[#3a3a3a]">
          <div className="px-3 py-1.5 font-mono text-[12px] text-[#0d0d0d] dark:text-[#ececec]">
            {change.path}
          </div>
          {change.patch ? (
            <pre className="max-h-64 overflow-auto bg-white px-3 pb-2 font-mono text-[11.5px] leading-relaxed dark:bg-[#0d0d0d]">
              {change.patch.split('\n').map((line, lineIndex) => (
                <div
                  key={lineIndex}
                  style={{
                    color: line.startsWith('+') ? '#2f9e44' : line.startsWith('-') ? '#e5484d' : '#8e8e8e',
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

export function CodexTool(props: ToolProps) {
  if (props.toolName === 'file_change') return <DiffCard {...props} />
  return <CommandCard {...props} />
}
