import { messages, type Result } from '../../lib/merger'
import type { Value } from '../../lib/workbook'
import type { T } from '../../types'

export function DataTable({
  result,
  headers,
  table,
  rows,
  en,
  t,
  scrollKey,
}: {
  result: Result
  headers: (string | number)[]
  table?: (string | number)[][] | Value[][]
  rows: number[]
  en: boolean
  t: T
  scrollKey: string
}) {
  return (
    <div className="scroll" key={scrollKey}>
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
          {rows.map((i) => {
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
      {!rows.length && <p className="none">{t('暂无记录', 'No records')}</p>}
    </div>
  )
}
