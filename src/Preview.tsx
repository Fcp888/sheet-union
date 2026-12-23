import { useEffect, useMemo, useState } from 'react'
import {
  Table2,
  ArrowRightLeft,
  TriangleAlert,
  ChartNoAxesColumn,
  Search,
  Maximize2,
  Minimize2,
  ChevronLeft,
  ChevronRight,
  Play,
  ArrowRight,
  Columns2,
  ClipboardCopy,
} from 'lucide-react'
import { auditTables, download } from './lib/export'
import { messages, type Options, type Result, type Column, type Issue } from './lib/merger'
import { duplicateGroups, issueCounts, markdownSummary } from './lib/summary'
import type { T } from './main'

interface Props {
  result: Result
  t: T
  en: boolean
  empty: boolean
  tab: number
  setTab: (i: number) => void
  options: Options
  patch: (opts: Partial<Options>) => void
  tryDemo?: () => void
}
const statuses = {
  exact: ['一致', 'Exact'],
  normalized: ['已规范', 'Normalized'],
  alias: ['已映射', 'Alias'],
  extra: ['额外列', 'Extra'],
  excluded: ['已排除', 'Excluded'],
  duplicateHeader: ['重名冲突', 'Conflict'],
}

function Mapping({ result, options, patch, t, en }: Props) {
  function select(c: Column) {
    const same = (r: { from: string; occurrence: number }) =>
      r.from === c.from && r.occurrence === c.occurrence
    const rule = options.preset.rules.find(same)
    const value = !rule
      ? 'auto'
      : rule.to === null
        ? 'exclude'
        : !rule.to
          ? 'keep'
          : String(result.baseline.indexOf(rule.to))
    return (
      <select
        aria-label={c.from}
        value={value}
        onChange={(e) => {
          const choice = e.target.value
          const rules = options.preset.rules.filter((r) => !same(r))
          if (choice !== 'auto')
            rules.push({
              from: c.from,
              occurrence: c.occurrence,
              to: choice === 'exclude' ? null : choice === 'keep' ? '' : result.baseline[+choice],
            })
          patch({ preset: { ...options.preset, rules } })
        }}
      >
        <option value="auto">{t('自动匹配', 'Auto')}</option>
        {result.baseline.map((name, i) => (
          <option key={i} value={i}>
            {name}
          </option>
        ))}
        <option value="keep">{t('保留为额外列', 'Keep extra')}</option>
        <option value="exclude">{t('排除此列', 'Exclude')}</option>
      </select>
    )
  }
  return (
    <div className="mapping">
      <p>
        {t('同名且出现顺序相同的列共用映射。基准列', 'Shared by header and occurrence. Required columns')} ·{' '}
        {result.baseline.join(' / ')}
      </p>
      {result.sources.map((s, i) => (
        <div className="group" key={i}>
          <h3>
            {s.file} / {s.sheet}
          </h3>
          {s.skipped && (
            <p>
              {t(
                '已跳过，请在左侧检查工作表或表头行。',
                'Skipped. Check the sheet or header in file settings.',
              )}
            </p>
          )}
          {!!s.missing.length && (
            <p className="missing">
              {t('缺少', 'Missing')} · {s.missing.join(' / ')}
            </p>
          )}
          {s.columns.map((c) => (
            <div key={c.index} className="mappingRow">
              <span>
                {c.from}
                {c.occurrence > 1 && ' #' + c.occurrence}
              </span>
              <small className={c.status}>{statuses[c.status][+en]}</small>
              <ArrowRight />
              {select(c)}
              <span>{result.columns[c.target] ?? '—'}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

const indices = Array.from({ length: 10 }, (_, i) => i)
function Placeholder({ t, tryDemo }: Props) {
  return (
    <div className="placeholder">
      <table aria-hidden="true">
        <thead>
          <tr>
            <th>#</th>
            {indices.map((i) => (
              <th key={i}>{String.fromCharCode(65 + i)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {indices.map((i) => (
            <tr key={i}>
              <td>{i + 1}</td>
              {indices.map((j) => (
                <td key={j} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="empty">
        <img src="./preview.svg" alt="" />
        <h2>{t('等待导入数据', 'Ready for your spreadsheets')}</h2>
        <p>{t('导入文件后，汇总结果将在这里实时显示', 'Import files to see the merged data here.')}</p>
        <button onClick={tryDemo} disabled={!tryDemo}>
          <Play />
          {t('体验示例文件', 'Try Demo Files')}
        </button>
      </div>
    </div>
  )
}

function CopySummary({ result, en, t }: Props) {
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
    <button className="copySummary" onClick={copy} title={t('完整审计汇总 · Markdown', 'Full audit summary · Markdown')}>
      <ClipboardCopy />
      <span aria-live="polite">{status || t('复制汇总', 'Copy summary')}</span>
    </button>
  )
}

function DuplicateView(props: Props) {
  const { result, t } = props
  const [onlyDiff, filter] = useState(false)
  const [index, select] = useState(0)
  const groups = useMemo(() => duplicateGroups(result), [result])
  const conflicts = useMemo(() => groups.filter((g) => g.differingColumns.length), [groups])
  const visible = onlyDiff ? conflicts : groups
  const current = Math.min(index, visible.length - 1)
  const group = visible[current]
  const changed = new Set(group?.differingColumns)
  const labels = {
    kept: t('保留', 'Kept'),
    winner: t('选中保留', 'Winner'),
    dropped: t('已移除', 'Dropped'),
  }
  const keys = result.keys.map((name) => result.columns.indexOf(name))
  return (
    <>
      <div className="tools">
        <div className="filters">
          {[false, true].map((diff) => (
            <button key={+diff} aria-pressed={onlyDiff === diff} onClick={() => {
              filter(diff)
              select(0)
            }}>
              {diff ? t('仅看差异', 'Values differ only') : t('全部重复组', 'All duplicates')}
              <b>{diff ? conflicts.length : groups.length}</b>
            </button>
          ))}
        </div>
        <CopySummary {...props} />
      </div>
      {!group ? (
        <p className="none">
          {!result.keys.length ? t('请先设置去重主键', 'Choose key columns to compare rows')
            : onlyDiff ? t('没有存在差异的重复组', 'No groups with differing values')
            : t('未发现重复组', 'No duplicate groups')}
        </p>
      ) : (
        <>
          <div className="scroll comparison" key={group.id}>
            <table>
              <thead>
                <tr>
                  <th scope="col">
                    #{group.id}
                    <small>{changed.size ? changed.size + t(' 列差异', ' differing') : t('完全一致', 'Identical')}</small>
                  </th>
                  {group.rows.map((row, i) => (
                    <th scope="col" key={i}>
                      <span className={row.status}>{labels[row.status]}</span>
                      {row._source_file}
                      <small>{row._source_sheet} · {t('行', 'Row')} {row._source_row}</small>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.columns.map((name, i) => (
                  <tr key={i} className={changed.has(name) ? 'different' : ''}>
                    <th scope="row">
                      {name}
                      {keys.includes(i) && <small>{t('主键', 'Key')}</small>}
                    </th>
                    {group.rows.map(({ cells }, j) => (
                      <td key={j}>
                        {String(cells[i] ?? '') || <small>{t('空白', 'Blank')}</small>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pages">
            <select aria-label={t('选择重复组', 'Select group')} value={current} onChange={(e) => select(+e.target.value)}>
              {visible.map((g, i) => (
                <option key={g.id} value={i}>
                  #{g.id} · {keys.map((j) => g.rows[0].cells[j]).join(' / ')} · {g.rows.length} {t('行', 'rows')}
                </option>
              ))}
            </select>
            <button className="icon right" aria-label={t('上一组', 'Previous group')}
              disabled={!current} onClick={() => select(current - 1)}>
              <ChevronLeft />
            </button>
            {current + 1} / {visible.length}
            <button className="icon" aria-label={t('下一组', 'Next group')}
              disabled={current + 1 >= visible.length} onClick={() => select(current + 1)}>
              <ChevronRight />
            </button>
          </div>
        </>
      )}
    </>
  )
}

export function Preview(props: Props) {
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
  const counts = useMemo(() => tab === 2 ? issueCounts(result) : [], [tab, result])
  const active = counts.some(([code]) => code === issue) ? issue : undefined
  const audit = useMemo(() => (tab === 2 || tab === 3 ? auditTables(result, en) : undefined), [tab, result, en])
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
          <button aria-pressed={!active} onClick={() => { setIssue(undefined); go(0) }}>
            {t('全部', 'All')} <b>{result.issues.length}</b>
          </button>
          {counts.map(([code, count]) => (
            <button key={code} aria-pressed={active === code} onClick={() => { setIssue(code); go(0) }}>
              {messages[code][+en]} <b>{count}</b>
            </button>
          ))}
        </div>
      )}
      {empty ? (
        <Placeholder {...props} />
      ) : tab === 1 ? (
        <Mapping {...props} />
      ) : tab === 4 ? (
        <DuplicateView {...props} />
      ) : (
        <div className="scroll" key={tab + ':' + current + ':' + active}>
          <table>
            <thead>
              <tr>
                <th>#</th>
                {headers.map((h, i) => (
                  <th key={i}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {found.slice(current * size, (current + 1) * size).map((i) => {
                const row = result.rows[i]
                const cells = table?.[i + 1] ?? result.values(row)
                const flags = table ? [] : row.flags.filter((f) => f !== 'zero')
                const hint = flags.map((f) => messages[f][+en]).join(' · ')
                return (
                  <tr
                    key={i}
                    title={hint}
                    className={flags.includes('duplicate') ? 'dup' : flags.length ? 'warn' : ''}
                  >
                    <td>{i + 1}</td>
                    {cells.map((v, j) => (
                      <td key={j}>{String(v)}</td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
          {!found.length && <p className="none">{t('暂无记录', 'No records')}</p>}
        </div>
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
