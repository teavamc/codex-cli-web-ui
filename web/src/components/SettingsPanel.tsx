/** 设置面板：模型 / provider / 审批策略 / 默认目录 / 主题（存到服务端） */
import { useEffect, useState } from 'react'
import { X } from 'lucide-react'

export type Settings = {
  model: string
  modelProvider: string
  approvalPolicy: string
  sandbox: string
  defaultCwd: string
  theme: 'system' | 'light' | 'dark'
}

const FALLBACK: Settings = {
  model: 'deepseek-v4-1-flash-261017',
  modelProvider: 'ark',
  approvalPolicy: 'never',
  sandbox: 'danger-full-access',
  defaultCwd: '',
  theme: 'system',
}

const fieldClass =
  'w-full rounded-lg border px-3 py-2 text-[13px] outline-none focus:border-[#10a37f]'

export function SettingsPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [settings, setSettings] = useState<Settings>(FALLBACK)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (!open) return
    fetch('/api/settings')
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
      .then((data: Settings) => setSettings({ ...FALLBACK, ...data }))
      .catch(() => undefined)
  }, [open])

  if (!open) return null

  const update = (patch: Partial<Settings>) => {
    setSettings((previous) => ({ ...previous, ...patch }))
    setSaved(false)
  }

  const save = async () => {
    setSaving(true)
    try {
      await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      })
      setSaved(true)
      setTimeout(() => setSaved(false), 1500)
    } finally {
      setSaving(false)
    }
  }

  const field = 'text-[12px] font-medium'
  const muted = { color: 'var(--muted)' }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        className="w-full max-w-lg rounded-2xl border p-5 shadow-xl"
        style={{ borderColor: 'var(--border)', background: 'var(--bg)', color: 'var(--text)' }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[15px] font-semibold">设置</h2>
          <button type="button" onClick={onClose} className="rounded-md p-1 hover:bg-black/[0.06] dark:hover:bg-white/10">
            <X size={16} />
          </button>
        </div>

        <div className="space-y-3.5">
          <label className="block">
            <span className={field}>模型</span>
            <input
              value={settings.model}
              onChange={(event) => update({ model: event.target.value })}
              className={`${fieldClass} mt-1`}
              style={{ borderColor: 'var(--border)', background: 'var(--panel-2)', color: 'var(--text)' }}
            />
            <span className="mt-1 block text-[11px]" style={muted}>
              走 ~/.codex/config.toml 里配的 provider，这里是模型 id
            </span>
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className={field}>Provider</span>
              <input
                value={settings.modelProvider}
                onChange={(event) => update({ modelProvider: event.target.value })}
                className={`${fieldClass} mt-1`}
                style={{ borderColor: 'var(--border)', background: 'var(--panel-2)', color: 'var(--text)' }}
              />
            </label>
            <label className="block">
              <span className={field}>审批策略</span>
              <select
                value={settings.approvalPolicy}
                onChange={(event) => update({ approvalPolicy: event.target.value })}
                className={`${fieldClass} mt-1`}
                style={{ borderColor: 'var(--border)', background: 'var(--panel-2)', color: 'var(--text)' }}
              >
                <option value="never">never（不询问）</option>
                <option value="on-request">on-request（工具前询问）</option>
                <option value="on-failure">on-failure（失败时询问）</option>
                <option value="untrusted">untrusted（只信白名单）</option>
              </select>
            </label>
          </div>

          <label className="block">
            <span className={field}>默认工作目录</span>
            <input
              value={settings.defaultCwd}
              onChange={(event) => update({ defaultCwd: event.target.value })}
              className={`${fieldClass} mt-1 font-mono text-[12px]`}
              style={{ borderColor: 'var(--border)', background: 'var(--panel-2)', color: 'var(--text)' }}
            />
          </label>

          <label className="block">
            <span className={field}>主题</span>
            <select
              value={settings.theme}
              onChange={(event) => update({ theme: event.target.value as Settings['theme'] })}
              className={`${fieldClass} mt-1`}
              style={{ borderColor: 'var(--border)', background: 'var(--panel-2)', color: 'var(--text)' }}
            >
              <option value="system">跟随系统</option>
              <option value="light">浅色</option>
              <option value="dark">深色</option>
            </select>
          </label>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          {saved ? <span className="text-[12px] text-[#10a37f]">已保存</span> : null}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border px-3 py-1.5 text-[12.5px]"
            style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
          >
            关闭
          </button>
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="rounded-lg bg-[#0d0d0d] px-3 py-1.5 text-[12.5px] text-white disabled:opacity-40 dark:bg-white dark:text-black"
          >
            {saving ? '保存中…' : '保存'}
          </button>
        </div>
      </div>
    </div>
  )
}
