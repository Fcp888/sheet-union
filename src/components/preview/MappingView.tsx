import { ArrowRight } from 'lucide-react'
import type { Column } from '../../lib/merger'
import { columnStatuses, type PreviewProps } from './types'

export function MappingView({ result, options, patch, t, en }: PreviewProps) {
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
        aria-label={c.occurrence > 1 ? `${c.from} #${c.occurrence}` : c.from}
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

  const totals = {
    exact: 0,
    normalized: 0,
    alias: 0,
    extra: 0,
    duplicateHeader: 0,
    excluded: 0,
    missing: 0,
  }
  for (const s of result.sources) {
    totals.missing += s.missing.length
    for (const c of s.columns) totals[c.status]++
  }

  return (
    <div className="mapping">
      <div className="mappingSummary" aria-label={t('列对齐概览', 'Column alignment summary')}>
        <span className="pill ok">{t(`一致 ${totals.exact}`, `Exact ${totals.exact}`)}</span>
        {!!totals.normalized && (
          <span className="pill ok">{t(`已规范 ${totals.normalized}`, `Normalized ${totals.normalized}`)}</span>
        )}
        {!!totals.alias && (
          <span className="pill base">{t(`已映射 ${totals.alias}`, `Aliased ${totals.alias}`)}</span>
        )}
        {!!totals.extra && (
          <span className="pill amber">{t(`额外列 ${totals.extra}`, `Extra ${totals.extra}`)}</span>
        )}
        {!!totals.missing && (
          <span className="pill warn">{t(`缺列 ${totals.missing}`, `Missing ${totals.missing}`)}</span>
        )}
        {!!totals.duplicateHeader && (
          <span className="pill danger">
            {t(`重名冲突 ${totals.duplicateHeader}`, `Conflicts ${totals.duplicateHeader}`)}
          </span>
        )}
        {!!totals.excluded && (
          <span className="pill muted">{t(`已排除 ${totals.excluded}`, `Excluded ${totals.excluded}`)}</span>
        )}
      </div>
      <p>
        {t('同名且出现顺序相同的列共用映射。基准列', 'Shared by header and occurrence. Required columns')} ·{' '}
        {result.baseline.join(' / ')}
      </p>
      {result.sources.map((s, i) => (
        <div className="group" key={i}>
          <h3>
            <span className="ellipsis">
              {s.file} / {s.sheet}
            </span>
            <span className="filePills right">
              {s.skipped && <span className="pill danger">{t('已跳过', 'Skipped')}</span>}
              {!s.skipped && !!s.missing.length && (
                <span className="pill warn">{t(`缺 ${s.missing.length} 列`, `${s.missing.length} missing`)}</span>
              )}
              {!s.skipped && !s.missing.length && !!s.columns.length && (
                <span className="pill ok">{t('基准齐全', 'Complete')}</span>
              )}
            </span>
          </h3>
          {s.skipped && (
            <p className="missing">
              {t(
                '已跳过，请在左侧检查工作表或表头行。',
                'Skipped. Check the sheet or header in file settings.',
              )}
            </p>
          )}
          {!!s.missing.length && (
            <div className="missingList">
              <span className="pill warn">{t('缺少', 'Missing')}</span>
              {s.missing.map((name) => (
                <span className="pill warnOutline" key={name}>
                  {name}
                </span>
              ))}
            </div>
          )}
          {s.columns.map((c) => (
            <div key={c.index} className="mappingRow">
              <span>
                {c.from}
                {c.occurrence > 1 && ' #' + c.occurrence}
              </span>
              <small className={c.status}>{columnStatuses[c.status][+en]}</small>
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
