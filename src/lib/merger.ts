import { present, type Book, type Sheet, type Line, type Value } from './workbook'
import { cleanValidations, numeric, validationMessages, validator, type Validation } from './validation'

export type Rule = { from: string; occurrence: number; to: string | null }
export type Preset = { columns: string[]; rules: Rule[]; validations?: Validation[] }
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
export const normalize = (x: unknown) =>
  String(x ?? '')
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/(?:\s*(?:\*|\(?必填\)?|【必填】|\[必填\]))+$/u, '')
    .trim()

export function loadPreset(json: string): Preset {
  const p = JSON.parse(json)
  const label = (s: unknown) => typeof s === 'string' && normalize(s) && s.length <= 32767
  if (
    !p ||
    !Array.isArray(p.columns) ||
    !p.columns.length ||
    !p.columns.every(label) ||
    new Set(p.columns.map(normalize)).size !== p.columns.length ||
    !Array.isArray(p.rules) ||
    !p.rules.every(
      (r: Rule) =>
        r &&
        label(r.from) &&
        Number.isInteger(r.occurrence) &&
        r.occurrence > 0 &&
        (r.to === null || r.to === '' || p.columns.includes(r.to)),
    )
  )
    throw new Error('Invalid preset')
  const validations = cleanValidations(p.validations)
  return {
    columns: p.columns,
    rules: p.rules.map(({ from, occurrence, to }: Rule) => ({ from, occurrence, to })),
    ...(validations.length && { validations }),
  }
}

export function savePreset(columns: string[], preset: Preset) {
  const validations = cleanValidations(preset.validations)
  const rules = preset.rules
    .filter((r) => !r.to || columns.includes(r.to))
    .map(({ from, occurrence, to }) => ({ from, occurrence, to }))
  return JSON.stringify({ columns, rules, ...(validations.length && { validations }) }, null, 2)
}

const datePattern = /^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})(?:T\d\d:\d\d:\d\d\.\d{3}Z)?$/
const footer = /^(合计|总计|小计|total|subtotal|grand total)\s*[:：]?$/i

function headerScore({ cells, row }: Line, known: Set<string>) {
  const labels = cells.filter(present).map(normalize)
  // Duplicate labels are valid headers. Favor the earlier row when text density ties.
  const words = labels.filter((x) => !numeric.test(x) && !datePattern.test(x) && x.length <= 60)
  const hits = labels.filter((x) => known.has(x)).length
  return (
    hits * 8 +
    words.length +
    labels.length * 1.5 -
    (labels.length - words.length) * 2 -
    row * 0.15 -
    (footer.test(labels[0]) ? 6 : 0)
  )
}

export function detectHeader(sheet: Sheet, known: string[] = [], scan = 10) {
  if (sheet.header) return sheet.header
  const names = new Set(known.map(normalize))
  const top = sheet.lines.filter((l) => l.row <= scan)
  top.sort((a, b) => headerScore(b, names) - headerScore(a, names))
  return top[0]?.row ?? sheet.lines[0]?.row ?? 1
}

function expand(sheet: Sheet, header: number, options: Options) {
  const map = new Map(sheet.lines.map((l) => [l.row, l.cells]))
  let budget = 2_000_000
  for (const { s, e } of sheet.merges) {
    const start = s.r + 1
    if (start < header || (start === header ? !options.fillHeader : !options.fillData)) continue
    const v = map.get(start)?.[s.c]
    if (!present(v)) continue
    const end = start === header ? header : e.r + 1
    budget -= (end - start + 1) * (e.c - s.c + 1)
    if (budget < 0 || e.c >= 16384 || end > 1048576) throw new Error('Merge too large')
    for (let r = start; r <= end; r++) {
      const cells = (map.get(r) ?? []).slice()
      for (let c = s.c; c <= e.c; c++) if (!present(cells[c])) cells[c] = v!
      map.set(r, cells)
    }
  }
  return Array.from(map, ([row, cells]) => ({ row, cells })).sort((a, b) => a.row - b.row)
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
type Status = 'exact' | 'normalized' | 'alias' | 'extra' | 'duplicateHeader' | 'excluded'
export interface Column {
  from: string
  occurrence: number
  status: Status
  target: number
  index: number
}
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
function inspect(
  columns: string[],
  rows: RecordRow[],
  flag: (r: RecordRow, code: Code, col: string) => void,
  validations: Validation[] = [],
) {
  const rules = new Map(validations.map((rule) => [rule.column, rule]))
  columns.forEach((name, i) => {
    const rule = rules.get(name)
    const validate = rule && validator(rule)
    const hasRange = rule?.min !== undefined || rule?.max !== undefined
    let count = 0,
      numbers = 0,
      dates = 0
    const formats = new Map<string, number>()
    for (const { cells } of rows) {
      if (!present(cells[i])) continue
      const v = String(cells[i]).trim()
      count++
      if (numeric.test(v)) numbers++
      const match = v.match(datePattern)
      if (match) {
        dates++
        const f = match[2] + match[3].length + match[4].length
        formats.set(f, (formats.get(f) ?? 0) + 1)
      }
    }
    const common = [...formats].sort((a, b) => b[1] - a[1])[0]?.[0]
    const id = /编号|证件|号码|手机|电话|编码|工号|\bid\b|_id$|phone|code/i.test(name)
    const date = /日期|\bdate\b|_date$/i.test(name) || dates > count / 2
    const number =
      !id && (/金额|数量|单价|工资|\b(amount|quantity|price)\b/i.test(name) || numbers > count / 2)
    for (const r of rows) {
      const raw = r.cells[i]
      validate?.(raw, (code) => flag(r, code, name))
      if (!present(raw)) continue
      const v = String(raw).trim()
      if (typeof raw === 'number' && Number.isInteger(raw) && Math.abs(raw) >= 1e15)
        flag(r, 'precision', name)
      if (/^0\d+$/.test(v)) flag(r, 'zero', name)
      if (date) {
        const m = v.match(datePattern)
        const d = m && new Date(Date.UTC(+m[1], +m[3] - 1, +m[4]))
        if (
          !m ||
          !d ||
          d.getUTCFullYear() !== +m[1] ||
          d.getUTCMonth() + 1 !== +m[3] ||
          d.getUTCDate() !== +m[4]
        )
          flag(r, 'date', name)
        else if (m[2] + m[3].length + m[4].length !== common) flag(r, 'format', name)
      } else if (!hasRange && number && !numeric.test(v)) flag(r, 'number', name)
    }
  })
}

export function merge(books: Book[], input: Partial<Options> = {}) {
  const opts = { ...defaults, ...input }
  const sources: Source[] = [],
    issues: Issue[] = [],
    records: RecordRow[] = []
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
      const lines = expand(sheet, header, opts)
      const head = lines.find((l) => l.row === header)?.cells
      if (!head) {
        issue(src, header, 'noHeader')
        src.skipped = true
        continue
      }
      const data = lines.filter((l) => l.row > header)
      const width = data.reduce((w, l) => Math.max(w, l.cells.length), head.length)
      const seen = new Map<string, number>()
      const labels = Array.from({ length: width }, (_, index) => {
        const from = normalize(head[index]) ? String(head[index]) : 'Column ' + (index + 1)
        const key = normalize(from)
        const occurrence = (seen.get(key) ?? 0) + 1
        seen.set(key, occurrence)
        return { from, key, occurrence, index }
      })
      const establishesBaseline = !baseline.length
      if (establishesBaseline) {
        for (const l of labels)
          if (l.occurrence === 1 && present(head[l.index])) baseline.push(l.from.trim())
        columns.push(...baseline)
      }
      const lookup = new Map(baseline.map((v, i) => [normalize(v), i]))
      const plans = labels.map((l) => {
        const rule = opts.preset.rules.find((r) => r.from === l.from && r.occurrence === l.occurrence)
        const target = rule ? baseline.indexOf(rule.to ?? '') : (lookup.get(l.key) ?? -1)
        return { ...l, target, rule }
      })
      const hits = new Set(plans.filter((l) => l.target >= 0).map((l) => l.target))
      if (opts.all && !establishesBaseline && hits.size < Math.ceil(baseline.length / 2)) {
        src.skipped = true
        issue(src, header, 'unmatched')
        continue
      }
      const used = new Set<number>()
      for (const p of plans) {
        let target = p.target
        let status: Status
        if (p.rule?.to === null) status = 'excluded'
        else if (target >= 0 && !used.has(target)) {
          status =
            baseline[target] === p.from
              ? 'exact'
              : normalize(baseline[target]) === p.key
                ? 'normalized'
                : 'alias'
          used.add(target)
        } else {
          status = target >= 0 || (p.occurrence > 1 && !p.rule) ? 'duplicateHeader' : 'extra'
          const key = JSON.stringify([p.key, p.occurrence])
          target = extras.get(key) ?? -1
          if (target < 0 || used.has(target)) {
            let name = p.from.trim(),
              n = 2
            while (columns.some((x) => normalize(x) === normalize(name)))
              name = p.from.trim() + ' (' + n++ + ')'
            target = columns.push(name) - 1
            extras.set(key, target)
          }
          used.add(target)
        }
        if (status === 'excluded' || status === 'duplicateHeader' || status === 'extra')
          issue(src, header, status, p.from)
        src.columns.push({ from: p.from, occurrence: p.occurrence, index: p.index, target, status })
      }
      src.missing = baseline.filter((_, i) => !used.has(i))
      for (const name of src.missing) issue(src, header, 'missing', name)
      if (!data.length) {
        src.blank = true
        issue(src, header, 'noData')
      }
      const repeatedHeaderPossible = head.filter(present).length > 1
      for (const { row, cells } of data) {
        if (!cells.some(present)) continue
        src.count++
        if (opts.totals && footer.test(String(cells.find(present)).trim())) {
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

  inspect(columns, records, flag, opts.preset.validations)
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
    columns, baseline, rows, headers, values, issues, sources, duplicates,
    collisions, keys, strategy: opts.strategy,
  }
}

function uniqueLabel(x: string, names: string[]) {
  while (names.includes(x)) x += '_input'
  return x
}
export type Result = ReturnType<typeof merge>
