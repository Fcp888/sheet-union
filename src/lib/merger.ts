import { present, type Book, type Value } from './workbook'
import { validationMessages } from './validation'
import { normalize, loadPreset, savePreset, type Preset, type Rule } from './preset'
import {
  buildHeaderLabels,
  detectHeader,
  expandMerges,
  footerPattern,
  inspectColumns,
  reconcileColumns,
  type Column,
  type Status,
} from './schema'

export { normalize, loadPreset, savePreset, detectHeader }
export type { Preset, Rule, Column, Status }

export interface Options {
  all: boolean
  trim: boolean
  totals: boolean
  fillHeader: boolean
  fillData: boolean
  provenance: boolean
  keys: string[]
  strategy: 'first' | 'last' | 'all'
  scan: number
  preset: Preset
}

export const defaults: Options = {
  all: false,
  trim: true,
  totals: true,
  fillHeader: true,
  fillData: false,
  provenance: true,
  keys: [],
  strategy: 'all',
  scan: 10,
  preset: { columns: [], rules: [] },
}

export const messages = {
  ...validationMessages,
  failed: ['文件读取失败', 'Unreadable file'],
  empty: ['空表', 'Empty sheet'],
  noData: ['仅有表头', 'Header only'],
  unmatched: ['表头不匹配，已跳过', 'Unmatched sheet skipped'],
  noHeader: ['表头行为空', 'Blank header row'],
  missing: ['缺少基准列', 'Missing required column'],
  extra: ['保留额外列', 'Extra column retained'],
  duplicateHeader: ['重名或映射冲突，已分列', 'Duplicate or conflicting header split'],
  excluded: ['已排除列', 'Excluded column'],
  excludedRow: ['排除列后为空，已跳过', 'Empty after exclusions, skipped'],
  unavailable: ['错误单元格或公式无缓存', 'Cell error or uncached formula'],
  footer: ['跳过合计行', 'Total skipped'],
  repeated: ['跳过重复表头', 'Repeated header skipped'],
  blankKey: ['主键不完整，未去重', 'Incomplete key retained'],
  duplicate: ['重复主键', 'Duplicate key'],
  dropped: ['重复主键，已移除', 'Duplicate key removed'],
  number: ['应为数值', 'Expected number'],
  date: ['无效日期', 'Invalid date'],
  format: ['日期格式不一致', 'Inconsistent date format'],
  zero: ['前导零已按文本保留', 'Leading zeros kept as text'],
  precision: ['长数字可能已损失精度', 'Possible numeric precision loss'],
}
type Code = keyof typeof messages

export interface Source {
  file: string
  sheet: string
  header: number
  count: number
  kept: number
  duplicates: number
  warnings: number
  blank: boolean
  skipped: boolean
  columns: Column[]
  missing: string[]
}
export interface Issue {
  source: Source
  row: number
  code: Code
  column: string
}
export interface RecordRow {
  source: Source
  row: number
  cells: Value[]
  flags: Code[]
}

const provenance = ['_source_file', '_source_sheet', '_source_row']

function deduplicate(
  columns: string[],
  records: RecordRow[],
  opts: Options,
  flag: (r: RecordRow, code: Code, col: string) => void,
) {
  const keys = opts.keys.filter((k) => columns.includes(k))
  const groups = new Map<string, RecordRow[]>()
  if (keys.length && keys.length === opts.keys.length) {
    const indices = keys.map((k) => columns.indexOf(k))
    for (const r of records) {
      const values = indices.map((i) => String(r.cells[i] ?? ''))
      if (!values.every(present)) {
        flag(r, 'blankKey', keys.join(' + '))
        continue
      }
      const key = JSON.stringify(values)
      const group = groups.get(key) ?? []
      group.push(r)
      groups.set(key, group)
    }
  }
  let duplicates = 0
  // Keep only collisions, including rows that won't appear in the merged export.
  const collisions: RecordRow[][] = []
  for (const group of groups.values()) {
    if (group.length < 2) continue
    collisions.push(group)
    duplicates += group.length - 1
    const winner = opts.strategy === 'first' ? group[0] : group.at(-1)
    for (const r of group) {
      r.source.duplicates++
      flag(r, opts.strategy === 'all' || r === winner ? 'duplicate' : 'dropped', keys.join(' + '))
    }
  }
  return { keys, duplicates, collisions }
}

function uniqueLabel(x: string, names: string[]) {
  while (names.includes(x)) x += '_input'
  return x
}

export function merge(books: Book[], input: Partial<Options> = {}) {
  const opts = { ...defaults, ...input }
  const sources: Source[] = []
  const issues: Issue[] = []
  const records: RecordRow[] = []
  const baseline = [...opts.preset.columns]
  const columns = [...baseline]
  const extras = new Map<string, number>()
  const issue = (source: Source, row: number, code: Code, column = '') =>
    issues.push({ source, row, code, column })
  const flag = (r: RecordRow, code: Code, name: string) => {
    issue(r.source, r.row, code, name)
    r.flags.push(code)
  }

  for (const book of books) {
    const selected = book.sheets[book.selected]
    const sheets = selected
      ? [selected, ...(opts.all ? book.sheets.filter((s) => s !== selected) : [])]
      : [undefined]
    for (const sheet of sheets) {
      const header = sheet ? detectHeader(sheet, baseline, opts.scan) : 0
      const src: Source = {
        file: book.file,
        sheet: sheet?.name ?? '',
        header,
        count: 0,
        kept: 0,
        duplicates: 0,
        warnings: 0,
        blank: false,
        skipped: false,
        columns: [],
        missing: [],
      }
      sources.push(src)
      for (const row of sheet?.unavailable ?? []) issue(src, row, 'unavailable')
      if (!sheet || !sheet.lines.length) {
        src.blank = !!sheet
        src.skipped = true
        issue(src, 0, sheet ? 'empty' : 'failed')
        continue
      }
      const lines = expandMerges(sheet, header, opts.fillHeader, opts.fillData)
      const head = lines.find((l) => l.row === header)?.cells
      if (!head) {
        issue(src, header, 'noHeader')
        src.skipped = true
        continue
      }
      const data = lines.filter((l) => l.row > header)
      const labels = buildHeaderLabels(head, data)
      const reconciled = reconcileColumns({
        head,
        labels,
        baseline,
        columns,
        extras,
        rules: opts.preset.rules,
        requireHalfMatch: opts.all,
      })
      if (reconciled.unmatched) {
        src.skipped = true
        issue(src, header, 'unmatched')
        continue
      }
      src.columns = reconciled.mapped
      src.missing = reconciled.missing
      for (const col of src.columns) {
        if (col.status === 'excluded' || col.status === 'duplicateHeader' || col.status === 'extra')
          issue(src, header, col.status, col.from)
      }
      for (const name of src.missing) issue(src, header, 'missing', name)
      if (!data.length) {
        src.blank = true
        issue(src, header, 'noData')
      }
      const repeatedHeaderPossible = head.filter(present).length > 1
      for (const { row, cells } of data) {
        if (!cells.some(present)) continue
        src.count++
        if (opts.totals && footerPattern.test(String(cells.find(present)).trim())) {
          issue(src, row, 'footer')
          continue
        }
        if (
          repeatedHeaderPossible &&
          labels.every((l) => normalize(cells[l.index]) === normalize(head[l.index]))
        ) {
          issue(src, row, 'repeated')
          continue
        }
        const out: Value[] = []
        for (const { target, index } of src.columns) {
          if (target < 0) continue
          const v = cells[index] ?? ''
          out[target] = opts.trim && typeof v === 'string' ? v.trim() : v
        }
        if (out.some(present)) records.push({ source: src, row, cells: out, flags: [] })
        else issue(src, row, 'excludedRow')
      }
    }
  }

  inspectColumns(columns, records, flag, opts.preset.validations)
  const { keys, duplicates, collisions } = deduplicate(columns, records, opts, flag)
  const rows = records.filter((r) => !r.flags.includes('dropped'))
  for (const r of rows) r.source.kept++
  const warned = new Map<Source, Set<number>>()
  for (const i of issues) {
    if (['footer', 'repeated', 'excluded'].includes(i.code)) continue
    const set = warned.get(i.source) ?? new Set()
    set.add(i.row)
    warned.set(i.source, set)
    i.source.warnings = set.size
  }
  // Protect reserved provenance names even when users re-import a previous export.
  const headers = columns.map((x) =>
    provenance.includes(x) && opts.provenance ? uniqueLabel(x, columns) : x,
  )
  if (opts.provenance) headers.push(...provenance)
  const values = (r: RecordRow) => {
    const cells = Array.from({ length: columns.length }, (_, i) => r.cells[i] ?? '')
    if (opts.provenance) cells.push(r.source.file, r.source.sheet, r.row)
    return cells
  }
  return {
    columns,
    baseline,
    rows,
    headers,
    values,
    issues,
    sources,
    duplicates,
    collisions,
    keys,
    strategy: opts.strategy,
  }
}

export type Result = ReturnType<typeof merge>
