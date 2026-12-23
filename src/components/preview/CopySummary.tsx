import { useEffect, useState } from 'react'
import { ClipboardCopy } from 'lucide-react'
import { download } from '../../lib/export'
import { markdownSummary } from '../../lib/summary'
import type { PreviewProps } from './types'

export function CopySummary({ result, en, t }: PreviewProps) {
  const [status, setStatus] = useState('')
  useEffect(() => {
    if (!status) return
    const timer = setTimeout(() => setStatus(''), 2500)
    return () => clearTimeout(timer)
  }, [status])
  async function copy() {
    const report = markdownSummary(result, !en)
    try {
      await navigator.clipboard.writeText(report)
      setStatus(t('已复制', 'Copied'))
    } catch {
      try {
        download('sheet-union.md', report, 'text/markdown;charset=utf-8')
        setStatus(t('已下载 .md', 'Downloaded .md'))
      } catch {
        setStatus(t('导出失败', 'Export failed'))
      }
    }
  }
  return (
    <button
      className="copySummary"
      onClick={copy}
      title={t('完整审计汇总 · Markdown', 'Full audit summary · Markdown')}
    >
      <ClipboardCopy />
      <span aria-live="polite">{status || t('复制汇总', 'Copy summary')}</span>
    </button>
  )
}
