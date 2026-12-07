/**
 * 极简 Markdown 渲染：不引额外依赖，覆盖 Codex 常用的那些语法
 * （标题、列表、代码块、行内代码、粗体、链接、表格、引用）。
 */
import { useMemo, useState } from 'react'

type Block =
  | { type: 'code'; lang: string; content: string }
  | { type: 'heading'; level: number; content: string }
  | { type: 'list'; ordered: boolean; items: string[] }
  | { type: 'quote'; content: string }
  | { type: 'table'; header: string[]; rows: string[][] }
  | { type: 'paragraph'; content: string }
  | { type: 'hr' }

function parse(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  const blocks: Block[] = []
  let index = 0

  while (index < lines.length) {
    const line = lines[index]

    if (line.trimStart().startsWith('```')) {
      const lang = line.trim().slice(3).trim()
      const body: string[] = []
      index += 1
      while (index < lines.length && !lines[index].trimStart().startsWith('```')) {
        body.push(lines[index])
        index += 1
      }
      index += 1
      blocks.push({ type: 'code', lang, content: body.join('\n') })
      continue
    }

    const heading = /^(#{1,6})\s+(.*)$/.exec(line)
    if (heading) {
      blocks.push({ type: 'heading', level: heading[1].length, content: heading[2] })
      index += 1
      continue
    }

    if (/^\s*(---|\*\*\*)\s*$/.test(line)) {
      blocks.push({ type: 'hr' })
      index += 1
      continue
    }

    if (/^\s*>\s?/.test(line)) {
      const body: string[] = []
      while (index < lines.length && /^\s*>\s?/.test(lines[index])) {
        body.push(lines[index].replace(/^\s*>\s?/, ''))
        index += 1
      }
      blocks.push({ type: 'quote', content: body.join('\n') })
      continue
    }

    if (/^\s*\|.*\|\s*$/.test(line) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[index + 1] ?? '')) {
      const split = (row: string) =>
        row
          .trim()
          .replace(/^\||\|$/g, '')
          .split('|')
          .map((cell) => cell.trim())
      const header = split(line)
      index += 2
      const rows: string[][] = []
      while (index < lines.length && /^\s*\|.*\|\s*$/.test(lines[index])) {
        rows.push(split(lines[index]))
        index += 1
      }
      blocks.push({ type: 'table', header, rows })
      continue
    }

    if (/^\s*([-*+]|\d+[.)])\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]\s+/.test(line)
      const items: string[] = []
      while (index < lines.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*([-*+]|\d+[.)])\s+/, ''))
        index += 1
      }
      blocks.push({ type: 'list', ordered, items })
      continue
    }

    if (!line.trim()) {
      index += 1
      continue
    }

    const body: string[] = []
    while (
      index < lines.length &&
      lines[index].trim() &&
      !/^\s*(#{1,6}\s|```|>|\||([-*+]|\d+[.)])\s+)/.test(lines[index])
    ) {
      body.push(lines[index])
      index += 1
    }
    blocks.push({ type: 'paragraph', content: body.join('\n') })
  }

  return blocks
}

/** 行内语法：`code`、**bold**、*italic*、[text](url) */
function inline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = []
  const pattern = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*]+\*)|(\[[^\]]+\]\([^)]+\))/g
  let last = 0
  let match: RegExpExecArray | null
  let key = 0

  while ((match = pattern.exec(text))) {
    if (match.index > last) nodes.push(text.slice(last, match.index))
    const token = match[0]
    const k = `${keyPrefix}-${key++}`
    if (token.startsWith('`')) {
      nodes.push(<code key={k}>{token.slice(1, -1)}</code>)
    } else if (token.startsWith('**')) {
      nodes.push(<strong key={k}>{token.slice(2, -2)}</strong>)
    } else if (token.startsWith('*')) {
      nodes.push(<em key={k}>{token.slice(1, -1)}</em>)
    } else {
      const link = /\[([^\]]+)\]\(([^)]+)\)/.exec(token)
      if (link) {
        nodes.push(
          <a key={k} href={link[2]} target="_blank" rel="noreferrer">
            {link[1]}
          </a>,
        )
      }
    }
    last = match.index + token.length
  }
  if (last < text.length) nodes.push(text.slice(last))
  return nodes
}

function CodeBlock({ lang, content }: { lang: string; content: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="group/code relative mb-3 overflow-hidden rounded-xl border border-white/10 bg-[#0d1117]">
      <div className="flex items-center gap-2 border-b border-white/[0.07] px-3 py-1.5">
        <span className="font-mono text-[10.5px] text-white/35">{lang || 'text'}</span>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(content)
            setCopied(true)
            setTimeout(() => setCopied(false), 1200)
          }}
          className="ml-auto rounded px-1.5 py-0.5 text-[10.5px] text-white/35 hover:bg-white/10 hover:text-white/70"
        >
          {copied ? '已复制' : '复制'}
        </button>
      </div>
      <pre className="max-h-[420px] overflow-auto px-3 py-2 font-mono text-[12px] leading-relaxed">
        <code className="text-[#e6edf3]">{content}</code>
      </pre>
    </div>
  )
}

export function Markdown({ children }: { children: string }) {
  const blocks = useMemo(() => parse(children), [children])
  return (
    <div className="md">
      {blocks.map((block, index) => {
        const key = `b-${index}`
        switch (block.type) {
          case 'code':
            return <CodeBlock key={key} lang={block.lang} content={block.content} />
          case 'heading': {
            const content = inline(block.content, key)
            if (block.level === 1) return <h1 key={key}>{content}</h1>
            if (block.level === 2) return <h2 key={key}>{content}</h2>
            return <h3 key={key}>{content}</h3>
          }
          case 'list':
            return block.ordered ? (
              <ol key={key}>
                {block.items.map((item, i) => (
                  <li key={i}>{inline(item, `${key}-${i}`)}</li>
                ))}
              </ol>
            ) : (
              <ul key={key}>
                {block.items.map((item, i) => (
                  <li key={i}>{inline(item, `${key}-${i}`)}</li>
                ))}
              </ul>
            )
          case 'quote':
            return <blockquote key={key}>{inline(block.content, key)}</blockquote>
          case 'table':
            return (
              <table key={key}>
                <thead>
                  <tr>
                    {block.header.map((cell, i) => (
                      <th key={i}>{inline(cell, `${key}-h-${i}`)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, r) => (
                    <tr key={r}>
                      {row.map((cell, c) => (
                        <td key={c}>{inline(cell, `${key}-${r}-${c}`)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          case 'hr':
            return <hr key={key} />
          default:
            return (
              <p key={key}>
                {inline(block.content, key)}
              </p>
            )
        }
      })}
    </div>
  )
}
