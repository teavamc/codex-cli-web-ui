/**
 * 左侧栏，结构对齐官方 Codex 桌面端：
 *   新会话 → 置顶 → 项目（分组，可展开）→ 最近（打散）
 */
import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, MoreHorizontal, PanelLeftClose, Pin, PinOff, Plus, Search, Settings, SquarePen } from 'lucide-react'

export type ThreadSummary = { id: string; title: string; cwd: string; updatedAt: number }
export type ProjectGroup = { path: string; name: string; threads: ThreadSummary[]; updatedAt: number }

type SidebarProps = {
  currentThreadId: string
  pinnedIds: string[]
  onNew: () => void
  onOpen: (threadId: string) => void
  onTogglePin: (threadId: string) => void
  onOpenSettings: () => void
  onOpenProject: () => void
  onCollapse: () => void
  refreshKey?: number
}

const PROJECT_PREVIEW = 4

function when(timestamp: number): string {
  if (!timestamp) return ''
  const seconds = Math.floor(Date.now() / 1000 - timestamp)
  if (seconds < 60) return '刚刚'
  if (seconds < 3600) return `${Math.floor(seconds / 60)} 分钟前`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} 小时前`
  return `${Math.floor(seconds / 86400)} 天前`
}

const rowClass =
  'group flex w-full items-center gap-2 rounded-lg px-2 py-[6px] text-left text-[12.5px] leading-5 transition-colors text-[#b9b9b9] hover:bg-white/[0.07]'

const sectionTitle = 'flex items-center gap-1 px-2 pt-3 pb-1 text-[11px] font-medium tracking-wide text-white/35'

export function Sidebar({
  currentThreadId,
  pinnedIds,
  onNew,
  onOpen,
  onTogglePin,
  onOpenSettings,
  onOpenProject,
  onCollapse,
  refreshKey,
}: SidebarProps) {
  const [projects, setProjects] = useState<ProjectGroup[]>([])
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [search, setSearch] = useState('')
  const [searching, setSearching] = useState(false)
  const [remoteResults, setRemoteResults] = useState<ThreadSummary[] | null>(null)

  useEffect(() => {
    fetch('/api/threads')
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error('http'))))
      .then((data: { projects?: ProjectGroup[] }) => setProjects(data.projects ?? []))
      .catch(() => undefined)
  }, [refreshKey])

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

  const allThreads = useMemo(() => {
    const map = new Map<string, ThreadSummary>()
    for (const project of projects) for (const thread of project.threads) map.set(thread.id, thread)
    return [...map.values()]
  }, [projects])

  const pinned = useMemo(
    () => pinnedIds.map((id) => allThreads.find((thread) => thread.id === id)).filter(Boolean) as ThreadSummary[],
    [pinnedIds, allThreads],
  )

  const recent = useMemo(() => [...allThreads].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 10), [allThreads])

  const renderThread = (thread: ThreadSummary) => {
    const active = thread.id === currentThreadId
    const isPinned = pinnedIds.includes(thread.id)
    return (
      <div key={thread.id} className="group/row relative">
        <button
          type="button"
          onClick={() => onOpen(thread.id)}
          className={`${rowClass} ${active ? 'bg-white/[0.10] text-[#f2f2f2]' : ''} pr-9`}
          title={`${thread.title}\n${thread.cwd}`}
        >
          <span className="min-w-0 flex-1 truncate">{thread.title}</span>
          <span className="shrink-0 text-[10.5px] text-white/25 group-hover/row:opacity-0">{when(thread.updatedAt)}</span>
        </button>
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation()
            onTogglePin(thread.id)
          }}
          className="absolute top-1/2 right-1 -translate-y-1/2 rounded p-1 text-white/30 opacity-0 transition hover:bg-white/10 hover:text-white/80 group-hover/row:opacity-100"
          title={isPinned ? '取消置顶' : '置顶'}
          data-pin="1"
        >
          {isPinned ? <PinOff size={12} /> : <Pin size={12} />}
        </button>
      </div>
    )
  }

  const searchingMode = remoteResults !== null

  return (
    <aside className="flex h-full w-[280px] shrink-0 flex-col bg-[#141414] text-[#b9b9b9]">
      {/* 顶部标题行 */}
      <div className="flex items-center gap-1 px-3 pt-3 pb-1">
        <span className="text-[13px] font-semibold text-white">Codex</span>
        <div className="ml-auto flex items-center gap-0.5">
          <button type="button" onClick={onCollapse} className="rounded-md p-1.5 hover:bg-white/10" title="收起侧栏">
            <PanelLeftClose size={15} />
          </button>
          <button type="button" onClick={onNew} className="rounded-md p-1.5 hover:bg-white/10" title="新会话">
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

      {/* 新会话 */}
      <div className="px-2 pt-1.5">
        <button
          type="button"
          onClick={onNew}
          className="flex w-full items-center gap-2 rounded-lg px-2 py-[7px] text-[13px] font-medium text-[#e8e8e8] hover:bg-white/[0.07]"
        >
          <Plus size={15} className="text-white/50" />
          新会话
        </button>
      </div>

      {searching ? (
        <div className="px-3 pt-2">
          <input
            autoFocus
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="搜索会话"
            className="w-full rounded-md bg-white/[0.07] px-2 py-1.5 text-[12px] text-white outline-none placeholder:text-white/30"
          />
        </div>
      ) : null}

      <div className="no-scrollbar mt-1 min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {searchingMode ? (
          <>
            <div className={sectionTitle}>搜索结果（{remoteResults?.length ?? 0}）</div>
            <div className="space-y-0.5">{(remoteResults ?? []).map(renderThread)}</div>
          </>
        ) : (
          <>
            {pinned.length > 0 ? (
              <>
                <div className={sectionTitle}>
                  置顶
                  <span className="ml-auto text-[10px] text-white/25">{pinned.length}</span>
                </div>
                <div className="space-y-0.5">{pinned.map(renderThread)}</div>
              </>
            ) : null}

            <div className={`${sectionTitle} ${pinned.length ? 'mt-2' : ''}`}>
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

            {projects.map((project) => {
              const open = !collapsed[project.path]
              const showAll = expanded[project.path]
              const visible = showAll ? project.threads : project.threads.slice(0, PROJECT_PREVIEW)
              const hidden = project.threads.length - visible.length
              return (
                <div key={project.path} className="mb-0.5">
                  <button
                    type="button"
                    onClick={() => setCollapsed((prev) => ({ ...prev, [project.path]: open }))}
                    className={rowClass}
                    title={project.path}
                  >
                    <ChevronDown
                      size={12}
                      className={`shrink-0 text-white/35 transition ${open ? '' : '-rotate-90'}`}
                    />
                    <span className="min-w-0 flex-1 truncate">{project.name}</span>
                    <span className="shrink-0 text-[10.5px] text-white/25">{project.threads.length}</span>
                  </button>
                  {open ? (
                    <div className="ml-3 space-y-0.5 border-l border-white/[0.06] pl-1.5">
                      {visible.map(renderThread)}
                      {hidden > 0 ? (
                        <button
                          type="button"
                          onClick={() => setExpanded((prev) => ({ ...prev, [project.path]: true }))}
                          className="w-full rounded-md px-2 py-1 text-left text-[11.5px] text-white/35 hover:bg-white/[0.05] hover:text-white/60"
                        >
                          展开显示（还有 {hidden} 条）
                        </button>
                      ) : null}
                      {showAll && project.threads.length > PROJECT_PREVIEW ? (
                        <button
                          type="button"
                          onClick={() => setExpanded((prev) => ({ ...prev, [project.path]: false }))}
                          className="w-full rounded-md px-2 py-1 text-left text-[11.5px] text-white/35 hover:bg-white/[0.05] hover:text-white/60"
                        >
                          收起
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              )
            })}

            <div className={`${sectionTitle} mt-3`}>最近</div>
            <div className="space-y-0.5">{recent.map(renderThread)}</div>
          </>
        )}
      </div>

      <div className="border-t border-white/[0.07] px-2 py-2">
        <button type="button" onClick={onOpenSettings} className={rowClass}>
          <Settings size={14} />
          设置
        </button>
      </div>
    </aside>
  )
}
