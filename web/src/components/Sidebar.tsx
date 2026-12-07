/**
 * 左侧栏，结构对齐官方 Codex 桌面端：
 *   Codex 标题 + 图标行 → 项目（可折叠，项目下挂会话）→ 最近（扁平会话）
 * 底部是设置与用户。
 */
import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, MoreHorizontal, PanelLeftClose, Plus, Search, Settings, SquarePen } from 'lucide-react'

export type ThreadSummary = { id: string; title: string; cwd: string; updatedAt: number }
export type ProjectGroup = { path: string; name: string; threads: ThreadSummary[]; updatedAt: number }

type SidebarProps = {
  currentThreadId: string
  onNew: () => void
  onOpen: (threadId: string) => void
  onOpenSettings: () => void
  onCollapse: () => void
  onOpenProject: () => void
  refreshKey?: number
}

function when(timestamp: number): string {
  if (!timestamp) return ''
  const seconds = Math.floor(Date.now() / 1000 - timestamp)
  if (seconds < 60) return '刚刚'
  if (seconds < 3600) return `${Math.floor(seconds / 60)} 分钟前`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} 小时前`
  return `${Math.floor(seconds / 86400)} 天前`
}

const itemClass =
  'flex w-full items-center gap-2 rounded-md px-2 py-[5px] text-left text-[12.5px] leading-5 transition-colors text-[#c8c8c8] hover:bg-white/[0.07]'

export function Sidebar({
  currentThreadId,
  onNew,
  onOpen,
  onOpenSettings,
  onCollapse,
  onOpenProject,
  refreshKey,
}: SidebarProps) {
  const [projects, setProjects] = useState<ProjectGroup[]>([])
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [search, setSearch] = useState('')
  const [searching, setSearching] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetch('/api/threads')
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error('http'))))
      .then((data: { projects?: ProjectGroup[] }) => {
        if (!cancelled) setProjects(data.projects ?? [])
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [refreshKey])

  const recent = useMemo(() => {
    const all = projects.flatMap((project) => project.threads)
    return all.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 8)
  }, [projects])

  const [remoteResults, setRemoteResults] = useState<ThreadSummary[] | null>(null)

  // 搜索走后端（覆盖本地还没加载的历史）
  useEffect(() => {
    const keyword = search.trim()
    if (!keyword) {
      setRemoteResults(null)
      return
    }
    const timer = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(keyword)}&deep=1`)
        .then((response) => (response.ok ? response.json() : Promise.reject(new Error('http'))))
        .then((data: { threads?: ThreadSummary[] }) => setRemoteResults(data.threads ?? []))
        .catch(() => setRemoteResults([]))
    }, 200)
    return () => clearTimeout(timer)
  }, [search])

  const filtered = useMemo(() => {
    if (remoteResults) {
      return [
        {
          path: '__search__',
          name: `搜索结果 (${remoteResults.length})`,
          threads: remoteResults,
          updatedAt: 0,
        },
      ]
    }
    return projects
  }, [projects, remoteResults])

  const renderThread = (thread: ThreadSummary) => {
    const active = thread.id === currentThreadId
    return (
      <button
        key={thread.id}
        type="button"
        onClick={() => onOpen(thread.id)}
        className={`${itemClass} ${active ? 'bg-white/[0.09] text-[#ececec]' : ''}`}
        title={thread.title}
      >
        <span className="min-w-0 flex-1 truncate">{thread.title}</span>
        <span className="shrink-0 text-[10.5px] text-white/35">{when(thread.updatedAt)}</span>
      </button>
    )
  }

  return (
    <aside className="flex h-full w-[280px] shrink-0 flex-col bg-[#141414] text-[#c8c8c8]">
      {/* 顶部：标题 + 图标 */}
      <div className="flex items-center gap-1 px-3 pt-3 pb-1">
        <span className="text-[13px] font-semibold text-white">Codex</span>
        <div className="ml-auto flex items-center gap-0.5">
          <button type="button" onClick={onNew} className="rounded-md p-1.5 hover:bg-white/10" title="新对话">
            <SquarePen size={15} />
          </button>
          <button
            type="button"
            onClick={() => setSearching((value) => !value)}
            className="rounded-md p-1.5 hover:bg-white/10"
            title="搜索"
          >
            <Search size={15} />
          </button>
          <button type="button" className="rounded-md p-1.5 hover:bg-white/10" title="更多">
            <MoreHorizontal size={15} />
          </button>
        </div>
      </div>

      {searching ? (
        <div className="px-3 pt-2">
          <input
            autoFocus
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="搜索会话"
            className="w-full rounded-md bg-white/[0.07] px-2 py-1.5 text-[12px] text-white outline-none placeholder:text-white/35"
          />
        </div>
      ) : null}

      <div className="no-scrollbar mt-2 min-h-0 flex-1 overflow-y-auto px-2">
        {remoteResults ? (
          <>
            <div className="mt-2 mb-1 px-2 text-[11px] font-medium text-white/40">
              搜索结果（{remoteResults.length}）
            </div>
            <div className="space-y-0.5">{remoteResults.map(renderThread)}</div>
          </>
        ) : (
          <>
        {/* 最近 */}
        <div className="mt-2 mb-1 px-2 text-[11px] font-medium text-white/40">最近</div>
        <div className="space-y-0.5">{recent.map(renderThread)}</div>

        {/* 项目 */}
        <div className="mt-4 mb-1 flex items-center gap-1 px-2 text-[11px] font-medium text-white/40">
          项目
          <button
            type="button"
            onClick={onOpenProject}
            className="ml-auto rounded p-0.5 hover:bg-white/10"
            title="打开项目"
          >
            <Plus size={12} />
          </button>
        </div>
        {filtered.map((project) => {
          const open = !collapsed[project.path]
          return (
            <div key={project.path} className="mb-0.5">
              <button
                type="button"
                onClick={() => setCollapsed((prev) => ({ ...prev, [project.path]: open }))}
                className={itemClass}
                title={project.path}
              >
                <ChevronDown size={12} className={`shrink-0 text-white/40 transition ${open ? '' : '-rotate-90'}`} />
                <span className="min-w-0 flex-1 truncate">{project.name}</span>
                <span className="text-[10.5px] text-white/30">{project.threads.length}</span>
              </button>
              {open ? <div className="ml-4 space-y-0.5">{project.threads.map(renderThread)}</div> : null}
            </div>
          )
        })}
          </>
        )}
      </div>

      {/* 底部 */}
      <div className="border-t border-white/10 px-2 py-2">
        <button type="button" onClick={onOpenSettings} className={itemClass}>
          <Settings size={14} />
          设置
        </button>
        <button type="button" onClick={onCollapse} className={itemClass}>
          <PanelLeftClose size={14} />
          收起侧栏
        </button>
      </div>
    </aside>
  )
}
