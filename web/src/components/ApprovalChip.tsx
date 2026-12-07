/** 审批策略 chip：点击切换，写入 settings（对新建线程生效） */
import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, SlidersHorizontal } from 'lucide-react'

const OPTIONS = [
  { value: 'never', label: '从不询问', hint: '工具直接执行' },
  { value: 'on-request', label: '按需询问', hint: '危险操作前确认' },
  { value: 'on-failure', label: '失败时询问', hint: '出错后再确认' },
  { value: 'untrusted', label: '仅白名单', hint: '只跑信任的命令' },
]

export function ApprovalChip() {
  const [value, setValue] = useState('never')
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    fetch('/api/settings')
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error('http'))))
      .then((data: { approvalPolicy?: string }) => setValue(data.approvalPolicy ?? 'never'))
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  const choose = async (next: string) => {
    setValue(next)
    setOpen(false)
    await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalPolicy: next }),
    }).catch(() => undefined)
  }

  const current = OPTIONS.find((option) => option.value === value) ?? OPTIONS[0]

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex items-center gap-1 rounded-full px-2 py-1 text-[11.5px] text-white/55 hover:bg-white/10"
        title="审批策略"
      >
        <SlidersHorizontal size={12} />
        {current.label}
        <ChevronDown size={11} />
      </button>
      {open ? (
        <div className="absolute bottom-8 left-0 z-30 w-52 rounded-lg border border-white/10 bg-[#242424] p-1 shadow-xl">
          {OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => void choose(option.value)}
              className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left hover:bg-white/10"
            >
              <span className="mt-0.5 w-4 shrink-0">
                {option.value === value ? <Check size={12} className="text-[#10a37f]" /> : null}
              </span>
              <span className="min-w-0">
                <span className="block text-[12px] text-white/90">{option.label}</span>
                <span className="block text-[10.5px] text-white/40">{option.hint}</span>
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
