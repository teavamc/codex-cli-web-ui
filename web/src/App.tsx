/**
 * 复刻官方 Codex 桌面端布局：
 *   左：Codex 侧栏（项目 / 最近 / 设置）
 *   中：会话标题栏 + 对话 + 底部 composer（"和 Codex 一起工作"）
 *   右：变更面板（本会话改过的文件 + diff）
 */
import { useEffect, useMemo, useRef, useState, type FC } from 'react'
import {
  AuiIf,
  ActionBarPrimitive,
  AssistantRuntimeProvider,
  ComposerPrimitive,
  ErrorPrimitive,
  MessagePrimitive,
  ThreadPrimitive,
} from '@assistant-ui/react'
import {
  ArrowUpIcon,
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  FileDiff,
  PanelLeft,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  Share2,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react'
import { useCodexRuntime } from './state/useCodexRuntime'
import { Sidebar, type ProjectGroup } from './components/Sidebar'
import { ProjectPicker } from './components/ProjectPicker'
import { ApprovalChip } from './components/ApprovalChip'
import { ApprovalCard } from './components/ApprovalCard'
import { SettingsPanel } from './components/SettingsPanel'
import { TooltipIconButton } from './components/TooltipIconButton'
import { MarkdownText } from './components/MarkdownText'
import { CodexTool } from './components/CodexTool'
import type { Item } from './state/reducer'

const CWD = new URLSearchParams(location.search).get('cwd') || ''

export function App() {
  const { runtime, chat } = useCodexRuntime(CWD)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [refreshKey, setRefreshKey] = useState(0)
  const [projects, setProjects] = useState<ProjectGroup[]>([])
  const [changesOpen, setChangesOpen] = useState(true)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [hideContext, setHideContext] = useState(false)
  const [changeFilter, setChangeFilter] = useState('')
  const [pinnedIds, setPinnedIds] = useState<string[]>([])

  // 深色为主，和官方一致
  useEffect(() => {
    document.documentElement.classList.add('dark')
  }, [])

  // 快捷键：Cmd/Ctrl+N 新对话，Cmd/Ctrl+K 打开项目选择器
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const meta = event.metaKey || event.ctrlKey
      if (!meta) return
      if (event.key.toLowerCase() === 'n') {
        event.preventDefault()
        void newChatRef.current?.()
      }
      if (event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPickerOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    fetch('/api/settings')
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error('http'))))
      .then((data: { pinnedThreadIds?: string[] }) => setPinnedIds(data.pinnedThreadIds ?? []))
      .catch(() => undefined)
  }, [])

  const togglePin = (threadId: string) => {
    setPinnedIds((previous) => {
      const next = previous.includes(threadId)
        ? previous.filter((id) => id !== threadId)
        : [...previous, threadId]
      void fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pinnedThreadIds: next }),
      }).catch(() => undefined)
      return next
    })
  }

  useEffect(() => {
    fetch('/api/threads')
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error('http'))))
      .then((data: { projects?: ProjectGroup[] }) => setProjects(data.projects ?? []))
      .catch(() => undefined)
  }, [refreshKey, chat.state.threadId])

  const title = useMemo(() => {
    const all = projects.flatMap((project) => project.threads)
    const thread = all.find((item) => item.id === chat.state.threadId)
    return thread?.title || (chat.state.threadId ? '新会话' : '新会话')
  }, [projects, chat.state.threadId])

  // 本会话的改动文件（右栏）
  const changes = useMemo(() => {
    const items = chat.state.turns.flatMap((turn) => turn.items)
    return items.filter((item: Item) => item.kind === 'fileChange').flatMap((item) => item.changes ?? [])
  }, [chat.state.turns])

  const newChatRef = useRef<(() => Promise<void>) | null>(null)

  const newChat = async (cwd?: string) => {
    await chat.reset(cwd)
    setRefreshKey((key) => key + 1)
  }

  newChatRef.current = () => newChat()

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <div className="flex h-full bg-[#0d0d0d] text-[#ececec]">
        {sidebarOpen ? (
          <Sidebar
            currentThreadId={chat.state.threadId}
            pinnedIds={pinnedIds}
            onNew={() => void newChat()}
            onOpen={(id) => void chat.open(id)}
            onTogglePin={togglePin}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenProject={() => setPickerOpen(true)}
            onCollapse={() => setSidebarOpen(false)}
            refreshKey={refreshKey}
          />
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col">
          {/* 标题栏 */}
          <header className="flex h-11 shrink-0 items-center gap-2 border-b border-white/[0.08] px-3">
            {!sidebarOpen ? (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="rounded-md p-1.5 text-white/60 hover:bg-white/10"
                title="展开侧栏"
              >
                <PanelLeft size={16} />
              </button>
            ) : null}
            <span className="truncate text-[13px] font-medium text-[#ececec]">{title}</span>
            {chat.state.busy ? (
              <span className="flex items-center gap-1 text-[11px] text-[#10a37f]">
                <span className="size-1.5 animate-pulse rounded-full bg-[#10a37f]" />
                运行中
              </span>
            ) : null}
            {chat.state.tokens?.total ? (
              <span className="text-[11px] text-white/30">{chat.state.tokens.total.toLocaleString()} tok</span>
            ) : null}
            <div className="ml-auto flex items-center gap-0.5 text-white/50">
              <button type="button" className="rounded-md p-1.5 hover:bg-white/10" title="分享">
                <Share2 size={15} />
              </button>
              <button
                type="button"
                onClick={() => setChangesOpen((value) => !value)}
                className={`rounded-md p-1.5 hover:bg-white/10 ${changesOpen && changes.length ? 'text-white' : ''}`}
                title="变更"
              >
                <FileDiff size={15} />
              </button>
            </div>
          </header>

          <div className="flex min-h-0 flex-1">
            {/* 对话 */}
            <main className="flex min-w-0 flex-1 flex-col">
              <div className="min-h-0 flex-1">
                <ChatGPT model={chat.state.model} />
              </div>
              {chat.approvals.length > 0 ? (
                <div className="shrink-0 border-t border-white/[0.06] bg-[#141414] px-4 py-2">
                  {chat.approvals.map((approval) => (
                    <ApprovalCard key={approval.id} approval={approval} onDecide={(id, decision) => void chat.decide(id, decision)} />
                  ))}
                </div>
              ) : null}
            </main>

            {/* 右侧变更面板 */}
            {changesOpen ? (
              <aside className="flex w-[380px] shrink-0 flex-col overflow-hidden border-l border-white/[0.08] bg-[#141414]">
                <div className="flex items-center gap-2 border-b border-white/[0.06] px-3 py-2">
                  <span className="text-[12px] font-medium text-white/70">变更</span>
                  <span className="text-[11px] text-white/35">
                    {changes.length ? `${changes.length} 个文件` : '暂无改动'}
                  </span>
                  <div className="ml-auto flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setHideContext((value) => !value)}
                      className={`rounded px-1.5 py-0.5 text-[10.5px] ${hideContext ? 'bg-white/15 text-white' : 'text-white/40 hover:bg-white/10'}`}
                      title="只看改动行"
                    >
                      只看改动
                    </button>
                  </div>
                </div>
                <div className="border-b border-white/[0.06] px-3 py-2">
                  <input
                    value={changeFilter}
                    onChange={(event) => setChangeFilter(event.target.value)}
                    placeholder="过滤文件路径"
                    className="w-full rounded-md bg-white/[0.06] px-2 py-1 font-mono text-[11px] text-white/80 outline-none placeholder:text-white/30"
                  />
                </div>
                <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto">
                  {changes.length === 0 ? (
                    <p className="px-3 py-4 text-[12px] text-white/35">这个会话还没有改过文件</p>
                  ) : (
                    changes
                      .filter((change) => (change.path ?? '').toLowerCase().includes(changeFilter.trim().toLowerCase()))
                      .map((change, index) => (
                        <ChangeBlock key={`${change.path}-${index}`} change={change} hideContext={hideContext} />
                      ))
                  )}
                </div>
              </aside>
            ) : null}
          </div>
        </div>

        <SettingsPanel open={settingsOpen} onClose={() => setSettingsOpen(false)} />
        <ProjectPicker
          open={pickerOpen}
          onClose={() => setPickerOpen(false)}
          onPick={(dir) => {
            void fetch('/api/settings', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ defaultCwd: dir }),
            }).catch(() => undefined)
            void newChat(dir)
          }}
        />
      </div>
    </AssistantRuntimeProvider>
  )
}

const ChatGPT: FC<{ model?: string }> = ({ model }) => (
  <ThreadPrimitive.Root className="flex h-full flex-col items-stretch bg-[#0d0d0d] px-4 text-[#ececec]">
    <AuiIf condition={(s) => s.thread.isEmpty}>
      <EmptyState />
    </AuiIf>

    <AuiIf condition={(s) => !s.thread.isEmpty}>
      <ThreadPrimitive.Viewport className="flex grow flex-col gap-8 overflow-y-scroll pt-8">
        <ThreadPrimitive.Messages>
          {({ message }) => {
            if (message.composer.isEditing) return <EditComposer />
            if (message.role === 'user') return <UserMessage />
            return <AssistantMessage />
          }}
        </ThreadPrimitive.Messages>

        <ThreadPrimitive.ViewportFooter className="sticky bottom-0 mx-auto mt-auto flex w-full max-w-3xl flex-col gap-2 overflow-visible bg-[#0d0d0d] pb-3">
          <ThreadScrollToBottom />
          <Composer placeholder="和 Codex 一起工作" />
        </ThreadPrimitive.ViewportFooter>
      </ThreadPrimitive.Viewport>
    </AuiIf>
  </ThreadPrimitive.Root>
)

const EmptyState: FC = () => {
  return (
    <div className="flex grow flex-col items-center justify-center px-4 pb-[16vh]">
      <div className="mx-auto flex w-full max-w-3xl flex-col items-stretch gap-5">
        <p className="text-center text-[22px] leading-7 font-normal text-[#ececec]">和 Codex 一起工作</p>
        <Composer placeholder="和 Codex 一起工作" />
      </div>
    </div>
  )
}

const Composer: FC<{ placeholder: string }> = ({ placeholder }) => {
  return (
    <ComposerPrimitive.Root className="flex w-full flex-col rounded-3xl border border-white/10 bg-[#1c1c1c] px-3 pt-3 pb-2">
      <ComposerPrimitive.Input
        autoFocus
        placeholder={placeholder}
        rows={1}
        className="max-h-52 min-h-9 w-full resize-none bg-transparent px-1 text-[15px] text-[#ececec] outline-none placeholder:text-white/35"
      />

      <div className="flex items-center gap-1.5 pt-2">
        <ComposerPrimitive.AddAttachment asChild>
          <button
            type="button"
            className="flex size-8 items-center justify-center rounded-full text-white/60 hover:bg-white/10"
            title="添加图片和文件"
          >
            <PlusIcon size={17} />
          </button>
        </ComposerPrimitive.AddAttachment>

        <span className="flex items-center gap-1 rounded-full px-2 py-1 text-[11.5px] text-white/55">
          <span className="size-1.5 rounded-full bg-[#10a37f]" />
          {placeholder === '和 Codex 一起工作' ? 'deepseek-v4-1-flash' : 'Codex'}
        </span>

        <ApprovalChip />

        <div className="ml-auto flex items-center gap-1.5">
          <ComposerPrimaryAction />
        </div>
      </div>
    </ComposerPrimitive.Root>
  )
}

const ComposerPrimaryAction: FC = () => {
  return (
    <>
      <AuiIf condition={(s) => s.thread.isRunning}>
        <ComposerPrimitive.Cancel className="flex size-8 items-center justify-center rounded-full bg-[#ececec] text-[#0d0d0d]">
          <span className="size-2.5 rounded-[2px] bg-current" />
        </ComposerPrimitive.Cancel>
      </AuiIf>
      <AuiIf condition={(s) => !s.thread.isRunning && !s.composer.isEmpty}>
        <ComposerPrimitive.Send className="flex size-8 items-center justify-center rounded-full bg-[#ececec] text-[#0d0d0d] transition-opacity disabled:opacity-30">
          <ArrowUpIcon size={17} />
        </ComposerPrimitive.Send>
      </AuiIf>
    </>
  )
}

const ThreadScrollToBottom: FC = () => {
  return (
    <ThreadPrimitive.ScrollToBottom asChild>
      <button
        type="button"
        className="absolute -top-11 self-center rounded-full border border-white/10 bg-[#2a2a2a] p-2 text-white/70 disabled:invisible"
        title="回到底部"
      >
        <ChevronDownIcon size={16} />
      </button>
    </ThreadPrimitive.ScrollToBottom>
  )
}

const UserMessage: FC = () => {
  return (
    <MessagePrimitive.Root className="relative mx-auto flex w-full max-w-3xl flex-col items-end gap-1">
      <div className="max-w-[75%] rounded-[20px] bg-[#2f2f2f] px-4 py-2.5 text-[15px] leading-6 text-[#ececec]">
        <MessagePrimitive.Parts />
      </div>

      <div className="flex items-center gap-0.5">
        <ActionBarPrimitive.Root hideWhenRunning autohide="always" className="flex items-center">
          <ActionBarPrimitive.Copy asChild>
            <TooltipIconButton tooltip="复制" side="top" className={actionClassName}>
              <AuiIf condition={(s) => s.message.isCopied}>
                <CheckIcon className="size-4" />
              </AuiIf>
              <AuiIf condition={(s) => !s.message.isCopied}>
                <CopyIcon className="size-4" />
              </AuiIf>
            </TooltipIconButton>
          </ActionBarPrimitive.Copy>
          <ActionBarPrimitive.Edit asChild>
            <TooltipIconButton tooltip="编辑" side="top" className={actionClassName}>
              <PencilIcon className="size-4" />
            </TooltipIconButton>
          </ActionBarPrimitive.Edit>
        </ActionBarPrimitive.Root>
      </div>
    </MessagePrimitive.Root>
  )
}

const EditComposer: FC = () => {
  return (
    <ComposerPrimitive.Root className="mx-auto flex w-full max-w-3xl flex-col justify-end gap-1 rounded-3xl bg-[#323232]">
      <ComposerPrimitive.Input className="flex h-8 w-full resize-none bg-transparent p-5 pb-0 text-[15px] text-white outline-none" />
      <div className="m-3 mt-2 flex items-center justify-center gap-2 self-end">
        <ComposerPrimitive.Cancel className="rounded-full px-3 py-2 text-sm font-semibold text-white hover:bg-white/10">
          取消
        </ComposerPrimitive.Cancel>
        <ComposerPrimitive.Send className="rounded-full bg-white px-3 py-2 text-sm font-semibold text-black hover:bg-white/90">
          发送
        </ComposerPrimitive.Send>
      </div>
    </ComposerPrimitive.Root>
  )
}

const actionClassName =
  'flex size-7 items-center justify-center rounded-md text-white/45 transition-colors hover:bg-white/10 hover:text-white/70'

const AssistantMessage: FC = () => {
  return (
    <MessagePrimitive.Root className="relative mx-auto flex w-full max-w-3xl flex-col">
      <div className="text-[#ececec]">
        <MessagePrimitive.Parts>
          {({ part }) => {
            if (part.type === 'text') return <MarkdownText />
            if (part.type === 'tool-call') return part.toolUI ?? <CodexTool {...part} />
            return null
          }}
        </MessagePrimitive.Parts>
        <MessagePrimitive.Error>
          <ErrorPrimitive.Root className="mt-2 rounded-md border border-red-900/60 bg-red-950/30 px-3 py-2 text-sm text-red-200">
            <ErrorPrimitive.Message className="line-clamp-3" />
          </ErrorPrimitive.Root>
        </MessagePrimitive.Error>
      </div>

      <div className="-ml-1.5 flex items-center pt-1">
        <ActionBarPrimitive.Root hideWhenRunning className="flex items-center">
          <ActionBarPrimitive.Copy asChild>
            <TooltipIconButton tooltip="复制" side="top" className={actionClassName}>
              <AuiIf condition={(s) => s.message.isCopied}>
                <CheckIcon className="size-4" />
              </AuiIf>
              <AuiIf condition={(s) => !s.message.isCopied}>
                <CopyIcon className="size-4" />
              </AuiIf>
            </TooltipIconButton>
          </ActionBarPrimitive.Copy>
          <ActionBarPrimitive.FeedbackPositive asChild>
            <TooltipIconButton tooltip="回答不错" side="top" className={actionClassName}>
              <ThumbsUp className="size-4" />
            </TooltipIconButton>
          </ActionBarPrimitive.FeedbackPositive>
          <ActionBarPrimitive.FeedbackNegative asChild>
            <TooltipIconButton tooltip="回答不好" side="top" className={actionClassName}>
              <ThumbsDown className="size-4" />
            </TooltipIconButton>
          </ActionBarPrimitive.FeedbackNegative>
          <ActionBarPrimitive.Reload asChild>
            <TooltipIconButton tooltip="重新生成" side="top" className={actionClassName}>
              <RefreshCwIcon className="size-4" />
            </TooltipIconButton>
          </ActionBarPrimitive.Reload>
        </ActionBarPrimitive.Root>
      </div>
    </MessagePrimitive.Root>
  )
}


function ChangeBlock({
  change,
  hideContext,
}: {
  change: { path?: string; patch?: string }
  hideContext: boolean
}) {
  const [open, setOpen] = useState(true)
  const lines = (change.patch ?? '').split('\n')
  const shown = hideContext ? lines.filter((line) => line.startsWith('+') || line.startsWith('-')) : lines
  return (
    <div className="border-t border-white/[0.06]">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-1.5 px-3 py-1.5 text-left hover:bg-white/[0.04]"
      >
        <ChevronDownIcon size={12} className={`shrink-0 text-white/35 transition ${open ? '' : '-rotate-90'}`} />
        <span className="truncate font-mono text-[11.5px] text-white/80">{change.path}</span>
        <span className="ml-auto shrink-0 text-[10px] text-white/30">
          {lines.filter((line) => line.startsWith('+')).length}+
          {lines.filter((line) => line.startsWith('-')).length ? `/${lines.filter((line) => line.startsWith('-')).length}-` : ''}
        </span>
      </button>
      {open && change.patch ? (
        <pre className="max-h-72 overflow-auto px-3 pb-2 font-mono text-[11px] leading-relaxed">
          {shown.map((line, index) => (
            <div
              key={index}
              style={{
                color: line.startsWith('+') ? '#3fb950' : line.startsWith('-') ? '#f85149' : 'rgba(255,255,255,0.45)',
              }}
            >
              {line || ' '}
            </div>
          ))}
        </pre>
      ) : null}
    </div>
  )
}
