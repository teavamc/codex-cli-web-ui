/** 审批卡片：按命令 / 文件改动 / 通用 三种形态展示，避免直接糊 JSON */
import { useState } from 'react'
import { Check, ChevronDown, FileDiff, ShieldAlert, SquareTerminal, X } from 'lucide-react'

type Approval = { id: string; method: string; params?: unknown }

type Parsed =
  | { kind: 'command'; command: string; cwd?: string; reason?: string; raw: unknown }
  | { kind: 'files'; files: string[]; patch?: string; reason?: string; raw: unknown }
  | { kind: 'generic'; title: string; reason?: string; raw: unknown }

function parse(method: string, params: unknown): Parsed {
  const p = (params ?? {}) as Record<string, unknown>
  const command =
    typeof p.command === 'string'
      ? p.command
      : Array.isArray(p.command)
        ? (p.command as string[]).join(' ')
        : typeof p.cmd === 'string'
          ? p.cmd
          : ''
  if (command) {
    return {
      kind: 'command',
      command,
      cwd: typeof p.cwd === 'string' ? p.cwd : undefined,
      reason: typeof p.reason === 'string' ? p.reason : undefined,
      raw: params,
    }
  }

  const rawFiles = p.files ?? p.paths ?? p.path
  const files = Array.isArray(rawFiles)
    ? rawFiles.map((file) => (typeof file === 'string' ? file : JSON.stringify(file)))
    : typeof rawFiles === 'string'
      ? [rawFiles]
      : []
  if (files.length) {
    return {
      kind: 'files',
      files,
      patch: typeof p.patch === 'string' ? p.patch : undefined,
      reason: typeof p.reason === 'string' ? p.reason : undefined,
      raw: params,
    }
  }

  return {
    kind: 'generic',
    title: typeof p.reason === 'string' ? p.reason : method,
    reason: typeof p.reason === 'string' ? p.reason : undefined,
    raw: params,
  }
}

export function ApprovalCard({
  approval,
  onDecide,
}: {
  approval: Approval
  onDecide: (id: string, decision: 'approve' | 'deny') => void
}) {
  const [rawOpen, setRawOpen] = useState(false)
  const parsed = parse(approval.method, approval.params)

  return (
    <div className="mx-auto mb-2 w-full max-w-3xl rounded-xl border border-amber-500/35 bg-amber-500/[0.06] px-3 py-2.5">
      <div className="flex items-start gap-2">
        <ShieldAlert size={15} className="mt-0.5 shrink-0 text-amber-400" />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-amber-200">需要你确认</p>

          {parsed.kind === 'command' ? (
            <div className="mt-1 overflow-hidden rounded-lg border border-white/10 bg-black/40">
              <div className="flex items-center gap-2 px-2.5 py-1.5">
                <SquareTerminal size={12} className="shrink-0 text-[#10a37f]" />
                <code className="min-w-0 flex-1 truncate font-mono text-[12px] text-white/85">
                  {parsed.command}
                </code>
              </div>
              {parsed.cwd ? (
                <div className="border-t border-white/[0.07] px-2.5 py-1 font-mono text-[10.5px] text-white/40">
                  {parsed.cwd}
                </div>
              ) : null}
            </div>
          ) : null}

          {parsed.kind === 'files' ? (
            <div className="mt-1 overflow-hidden rounded-lg border border-white/10 bg-black/40">
              <div className="flex items-center gap-2 px-2.5 py-1.5">
                <FileDiff size={12} className="shrink-0 text-[#10a37f]" />
                <span className="text-[12px] text-white/80">{parsed.files.length} 个文件</span>
              </div>
              {parsed.files.slice(0, 8).map((file, index) => (
                <div key={index} className="border-t border-white/[0.07] px-2.5 py-1 font-mono text-[10.5px] text-white/55">
                  {file}
                </div>
              ))}
            </div>
          ) : null}

          {parsed.kind === 'generic' ? (
            <p className="mt-0.5 truncate font-mono text-[12px] text-white/70">{parsed.title}</p>
          ) : null}

          {parsed.reason ? <p className="mt-1 text-[11.5px] text-white/45">{parsed.reason}</p> : null}

          <button
            type="button"
            onClick={() => setRawOpen((value) => !value)}
            className="mt-1 flex items-center gap-1 text-[10.5px] text-white/35 hover:text-white/60"
          >
            <ChevronDown size={10} className={rawOpen ? 'rotate-180 transition' : 'transition'} />
            原始参数
          </button>
          {rawOpen ? (
            <pre className="mt-1 max-h-32 overflow-auto rounded bg-black/40 p-2 font-mono text-[10px] text-white/40">
              {JSON.stringify(parsed.raw, null, 2)}
            </pre>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => onDecide(approval.id, 'approve')}
            className="flex items-center gap-1 rounded-lg bg-[#10a37f] px-2.5 py-1.5 text-[12px] font-medium text-white hover:bg-[#0e8f70]"
          >
            <Check size={13} /> 允许
          </button>
          <button
            type="button"
            onClick={() => onDecide(approval.id, 'deny')}
            className="flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-[12px] text-white/70 hover:bg-white/10"
          >
            <X size={13} /> 拒绝
          </button>
        </div>
      </div>
    </div>
  )
}
