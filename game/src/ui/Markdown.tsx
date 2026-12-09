import { useEffect, useMemo, useRef } from 'react'
import { marked } from 'marked'

marked.setOptions({ gfm: true, breaks: false })

/** Renders trusted, repo-authored markdown. Adds copy buttons to code blocks. */
export function Markdown({ md, className = 'md' }: { md: string; className?: string }) {
  const html = useMemo(() => marked.parse(md) as string, [md])
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.querySelectorAll('a[href^="http"]').forEach((a) => {
      a.setAttribute('target', '_blank')
      a.setAttribute('rel', 'noopener noreferrer')
    })
    el.querySelectorAll('pre').forEach((pre) => {
      if (pre.querySelector('.copy-btn')) return
      const b = document.createElement('button')
      b.className = 'copy-btn'
      b.textContent = 'copy'
      b.onclick = () => {
        navigator.clipboard.writeText(pre.querySelector('code')?.textContent ?? pre.textContent ?? '')
        b.textContent = 'copied'
        setTimeout(() => (b.textContent = 'copy'), 1200)
      }
      pre.appendChild(b)
    })
  }, [html])
  return <div ref={ref} className={className} dangerouslySetInnerHTML={{ __html: html }} />
}
