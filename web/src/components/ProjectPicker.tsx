/** 选择/添加项目目录：列常用目录，或手填绝对路径 */
import { useEffect, useState } from 'react'
import { Folder, X } from 'lucide-react'

type Dir = { path: string; name: string }

export function ProjectPicker({
  open,
  onClose,
  onPick,
}: {
  open: boolean
  onClose: () => void
  onPick: (dir: string) => void
}) {
  const [dirs, setDirs] = useState<Dir[]>([])
  const [custom, setCustom] = useState('')
  const [filter, setFilter] = useState('')

  useEffect(() => {
    if (!open) return
    fetch('/api/projects/suggest')
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error('http'))))
      .then((data: { dirs?: Dir[] }) => setDirs(data.dirs ?? []))
      .catch(() => setDirs([]))
  }, [open])

  if (!open) return null

  const shown = dirs.filter((dir) => dir.path.toLowerCase().includes(filter.trim().toLowerCase()))

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        className="flex max-h-[70vh] w-full max-w-xl flex-col rounded-2xl border border-white/10 bg-[#1c1c1c] p-4 text-[#ececec] shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[14px] font-semibold">打开项目</h2>
          <button type="button" onClick={onClose} className="rounded-md p-1 hover:bg-white/10">
            <X size={15} />
          </button>
        </div>

        <input
          autoFocus
          value={custom}
          onChange={(event) => setCustom(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && custom.trim()) {
              onPick(custom.trim())
              onClose()
            }
          }}
          placeholder="输入绝对路径，回车确认（例如 ~/projects/my-app）"
          className="mb-3 w-full rounded-lg border border-white/10 bg-[#141414] px-3 py-2 font-mono text-[12px] outline-none placeholder:text-white/30"
        />

        <input
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder="筛选目录"
          className="mb-2 w-full rounded-lg border border-white/10 bg-[#141414] px-3 py-1.5 text-[12px] outline-none placeholder:text-white/30"
        />

        <div className="min-h-0 flex-1 overflow-y-auto">
          {shown.map((dir) => (
            <button
              key={dir.path}
              type="button"
              onClick={() => {
                onPick(dir.path)
                onClose()
              }}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12.5px] hover:bg-white/[0.08]"
            >
              <Folder size={13} className="shrink-0 text-white/40" />
              <span className="truncate">{dir.name}</span>
              <span className="ml-auto truncate font-mono text-[10.5px] text-white/35">{dir.path}</span>
            </button>
          ))}
          {shown.length === 0 ? (
            <p className="px-2 py-3 text-[12px] text-white/40">没有匹配的目录</p>
          ) : null}
        </div>
      </div>
    </div>
  )
}
