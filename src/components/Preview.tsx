import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRightLeft,
  ChartNoAxesColumn,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Maximize2,
  Minimize2,
  Search,
  Table2,
  TriangleAlert,
} from 'lucide-react'
import { auditTables } from '../lib/export'
import { messages, type Issue } from '../lib/merger'
import { issueCounts } from '../lib/summary'
import { CopySummary } from './preview/CopySummary'
import { DataTable } from './preview/DataTable'
import { DuplicateView } from './preview/DuplicateView'
import { MappingView } from './preview/MappingView'
import { Placeholder } from './preview/Placeholder'
import type { PreviewProps } from './preview/types'

export function Preview(props: PreviewProps) {
  const { t, result, en, empty, tab, setTab } = props
  const [search, query] = useState('')
  const [full, expand] = useState(false)
  const [page, go] = useState(0)
  const [size, resize] = useState(50)
  const [issue, setIssue] = useState<Issue['code']>()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') expand(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => {
    go(0)
    query('')
    setIssue(undefined)
  }, [tab, empty])
  const counts = useMemo(() => (tab === 2 ? issueCounts(result) : []), [tab, result])
  const active = counts.some(([code]) => code === issue) ? issue : undefined
  const audit = useMemo(
    () => (tab === 2 || tab === 3 ? auditTables(result, en) : undefined),
    [tab, result, en],
  )
  const table = tab === 2 ? audit?.issues : audit?.sources
  const headers = table?.[0] ?? result.headers
  const found = useMemo(() => {
    if (tab === 1 || tab === 4) return []
    const term = search.toLowerCase().trim()
    const count = table ? table.length - 1 : result.rows.length
    const matches: number[] = []
    for (let i = 0; i < count; i++) {
      if (active && result.issues[i].code !== active) continue
      if (
        !term ||
        (table?.[i + 1] ?? result.values(result.rows[i])).some((v) =>
          String(v).toLowerCase().includes(term),
        )
      )
        matches.push(i)
    }
    return matches
  }, [result, search, table, tab, active])
  const pages = Math.max(1, Math.ceil(found.length / size))
  const current = Math.min(page, pages - 1)
  const visibleRows = found.slice(current * size, (current + 1) * size)
  const tabs = [
    [Table2, t('汇总预览', 'Preview')],
    [ArrowRightLeft, t('列映射', 'Mapping')],
    [TriangleAlert, t('异常明细', 'Issues')],
    [ChartNoAxesColumn, t('来源统计', 'Sources')],
    [Columns2, t('重复组对比', 'Duplicate groups')],
  ] as const
  return (
    <section className={'card preview' + (full ? ' fullscreen' : '')}>
      <div className="tabs">
        {tabs.map(([Icon, label], i) => (
          <button key={i} aria-pressed={tab === i} onClick={() => setTab(i)}>
            <Icon />
            {label}
            {i === 2 && !!result.issues.length && <small>{result.issues.length}</small>}
          </button>
        ))}
        <button
          className="icon right"
          aria-label={t('切换全屏', 'Toggle full screen')}
          aria-pressed={full}
          title={t('切换全屏', 'Toggle full screen')}
          onClick={() => expand(!full)}
        >
          {full ? <Minimize2 /> : <Maximize2 />}
        </button>
      </div>
      {tab !== 1 && tab !== 4 && (
        <div className="tools">
          <label>
            <Search />
            <input
              type="search"
              disabled={empty}
              value={search}
              placeholder={t('搜索当前表…', 'Search this table…')}
              onChange={(e) => {
                query(e.target.value)
                go(0)
              }}
            />
          </label>
          <small className="right">
            {found.length} {t('行', 'rows')}　{headers.length} {t('列', 'cols')}
          </small>
          {!empty && <CopySummary {...props} />}
        </div>
      )}
      {!!counts.length && (
        <div className="filters issueFilters" role="group" aria-label={t('异常类型', 'Issue type')}>
          <button
            aria-pressed={!active}
            onClick={() => {
              setIssue(undefined)
              go(0)
            }}
          >
            {t('全部', 'All')} <b>{result.issues.length}</b>
          </button>
          {counts.map(([code, count]) => (
            <button
              key={code}
              aria-pressed={active === code}
              onClick={() => {
                setIssue(code)
                go(0)
              }}
            >
              {messages[code][+en]} <b>{count}</b>
            </button>
          ))}
        </div>
      )}
      {empty ? (
        <Placeholder {...props} />
      ) : tab === 1 ? (
        <MappingView {...props} />
      ) : tab === 4 ? (
        <DuplicateView {...props} />
      ) : (
        <DataTable
          result={result}
          headers={headers}
          table={table}
          rows={visibleRows}
          en={en}
          t={t}
          scrollKey={tab + ':' + current + ':' + active}
        />
      )}
      {tab !== 1 && tab !== 4 && (
        <div className="pages">
          <span>
            {t('共 ', '')}
            {found.length} {t('条', 'records')}
          </span>
          <select
            aria-label={t('每页行数', 'Rows per page')}
            value={size}
            onChange={(e) => {
              resize(+e.target.value)
              go(0)
            }}
          >
            {[20, 50, 100].map((n) => (
              <option value={n} key={n}>
                {n}
                {t(' 条 / 页', ' / page')}
              </option>
            ))}
          </select>
          <button
            className="icon right"
            aria-label={t('上一页', 'Previous')}
            disabled={!current}
            onClick={() => go(current - 1)}
          >
            <ChevronLeft />
          </button>
          {current + 1} / {pages}
          <button
            className="icon"
            aria-label={t('下一页', 'Next')}
            disabled={current + 1 >= pages}
            onClick={() => go(current + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </section>
  )
}
