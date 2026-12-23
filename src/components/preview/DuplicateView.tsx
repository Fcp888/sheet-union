import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { duplicateGroups } from '../../lib/summary'
import { CopySummary } from './CopySummary'
import type { PreviewProps } from './types'

export function DuplicateView(props: PreviewProps) {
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
            <button
              key={+diff}
              aria-pressed={onlyDiff === diff}
              onClick={() => {
                filter(diff)
                select(0)
              }}
            >
              {diff ? t('仅看差异', 'Values differ only') : t('全部重复组', 'All duplicates')}
              <b>{diff ? conflicts.length : groups.length}</b>
            </button>
          ))}
        </div>
        <CopySummary {...props} />
      </div>
      {!group ? (
        <p className="none">
          {!result.keys.length
            ? t('请先设置去重主键', 'Choose key columns to compare rows')
            : onlyDiff
              ? t('没有存在差异的重复组', 'No groups with differing values')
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
                    <small>
                      {changed.size
                        ? changed.size + t(' 列差异', ' differing')
                        : t('完全一致', 'Identical')}
                    </small>
                  </th>
                  {group.rows.map((row, i) => (
                    <th scope="col" key={i}>
                      <span className={row.status}>{labels[row.status]}</span>
                      {row._source_file}
                      <small>
                        {row._source_sheet} · {t('行', 'Row')} {row._source_row}
                      </small>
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
                      <td key={j}>{String(cells[i] ?? '') || <small>{t('空白', 'Blank')}</small>}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pages">
            <select
              aria-label={t('选择重复组', 'Select group')}
              value={current}
              onChange={(e) => select(+e.target.value)}
            >
              {visible.map((g, i) => (
                <option key={g.id} value={i}>
                  #{g.id} · {keys.map((j) => g.rows[0].cells[j]).join(' / ')} · {g.rows.length}{' '}
                  {t('行', 'rows')}
                </option>
              ))}
            </select>
            <button
              className="icon right"
              aria-label={t('上一组', 'Previous group')}
              disabled={!current}
              onClick={() => select(current - 1)}
            >
              <ChevronLeft />
            </button>
            {current + 1} / {visible.length}
            <button
              className="icon"
              aria-label={t('下一组', 'Next group')}
              disabled={current + 1 >= visible.length}
              onClick={() => select(current + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        </>
      )}
    </>
  )
}
