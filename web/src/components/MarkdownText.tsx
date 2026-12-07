/** 助手正文：轻量 Markdown，配色对齐官方 clone */
import { useAuiState } from '@assistant-ui/react'
import { Markdown } from './Markdown'

export function MarkdownText() {
  // 直接读当前 part 的文本（useMessagePartText 在 0.15 的 render-part 回调里拿不到内容）
  const text = useAuiState((state) => {
    const part = (state as unknown as { part?: { type?: string; text?: string } }).part
    return part?.text ?? ''
  })
  return (
    <div className="text-base leading-7">
      <Markdown>{typeof text === 'string' ? text : ''}</Markdown>
    </div>
  )
}
