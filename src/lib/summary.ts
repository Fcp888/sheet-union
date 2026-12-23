import { messages, type Issue, type Result } from './merger'

export function duplicateGroups(result: Result) {
  return result.collisions.map((group, i) => ({
    id: i + 1,
    // Compare mapped values before provenance is appended. Sparse and explicit blanks export alike.
    differingColumns: result.columns.filter((_, j) =>
      group.some((row) => (row.cells[j] ?? '') !== (group[0].cells[j] ?? '')),
    ),
    rows: group.map(({ cells, source, row, flags }) => ({
      cells,
      _source_file: source.file,
      _source_sheet: source.sheet,
      _source_row: row,
      status: flags.includes('dropped') ? 'dropped' as const
        : result.strategy === 'all' ? 'kept' as const : 'winner' as const,
    })),
  }))
}

export function issueCounts(result: Result) {
  const counts = new Map<Issue['code'], number>()
  for (const { code } of result.issues) counts.set(code, (counts.get(code) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1])
}

function escapeCell(label: string) {
  return label
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/[\\|`*_[\]~]/g, '\\$&')
}

export function markdownSummary(result: Result, zh: boolean) {
  const t = (cn: string, en: string) => zh ? cn : en
  const groups = duplicateGroups(result)
  const conflicts = groups.filter((g) => g.differingColumns.length).length
  const strategy = {
    all: t('全部保留', 'Keep all'),
    first: t('保留首条', 'Keep first'),
    last: t('保留末条', 'Keep last'),
  }[result.strategy]
  const lines = [
    '# Sheet Union · ' + t('审计汇总', 'Audit summary'),
    '',
    t('保留行', 'Kept rows') + ' · ' + result.rows.length,
    '',
    '## ' + t('来源统计', 'Sources'),
    '',
  ]
  function table(headers: string[], rows: (string | number)[][]) {
    const line = (cells: (string | number)[]) => '| ' + cells.join(' | ') + ' |'
    lines.push(line(headers), line(headers.map(() => '---')))
    for (const row of rows) lines.push(line(row))
    lines.push('')
  }
  table(
    zh ? ['源文件', '工作表', '读取行', '保留行', '警告行'] : ['File', 'Sheet', 'Input', 'Kept', 'Warning rows'],
    result.sources.map((s) => [
      escapeCell(s.file.split(/[\\/]/).pop()!), escapeCell(s.sheet), s.count, s.kept, s.warnings,
    ]),
  )
  lines.push(
    '## ' + t('重复组', 'Duplicate groups') + ' · ' + groups.length,
    '',
    t('存在差异', 'Values differ') + ' · ' + conflicts + ' / ' + groups.length +
      (groups.length ? ' · ' + strategy : ''),
    '',
  )
  // Stable group numbers link back to the comparison without revealing key values.
  if (groups.length) table(
    zh ? ['组号', '行数', '保留行', '差异列'] : ['Group', 'Rows', 'Kept', 'Differing columns'],
    groups.map(({ id, rows, differingColumns }) => [
      id, rows.length, rows.filter((row) => row.status !== 'dropped').length,
      differingColumns.map(escapeCell).join(zh ? '、' : ', ') || t('完全一致', 'Identical'),
    ]),
  )
  lines.push('## ' + t('异常与跳过', 'Issues & skips') + ' · ' + result.issues.length, '')
  if (result.issues.length) table(
    zh ? ['类型', '次数'] : ['Issue type', 'Count'],
    issueCounts(result).map(([code, count]) => [messages[code][zh ? 0 : 1], count]),
  )
  return lines.join('\n')
}
