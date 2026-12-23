import { present, type Line, type Sheet, type Value } from './workbook'
import { numeric, validator, type Validation } from './validation'
import { normalize, type Rule } from './preset'

export const datePattern = /^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})(?:T\d\d:\d\d:\d\d\.\d{3}Z)?$/
export const footerPattern = /^(合计|总计|小计|total|subtotal|grand total)\s*[:：]?$/i

export type Status = 'exact' | 'normalized' | 'alias' | 'extra' | 'duplicateHeader' | 'excluded'
export interface Column {
  from: string
  occurrence: number
  status: Status
  target: number
  index: number
}

export interface HeaderLabel {
  from: string
  key: string
  occurrence: number
  index: number
}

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
    (footerPattern.test(labels[0]) ? 6 : 0)
  )
}

export function detectHeader(sheet: Sheet, known: string[] = [], scan = 10) {
  if (sheet.header) return sheet.header
  const names = new Set(known.map(normalize))
  const top = sheet.lines.filter((l) => l.row <= scan)
  top.sort((a, b) => headerScore(b, names) - headerScore(a, names))
  return top[0]?.row ?? sheet.lines[0]?.row ?? 1
}

export function expandMerges(
  sheet: Sheet,
  header: number,
  fillHeader: boolean,
  fillData: boolean,
) {
  const map = new Map(sheet.lines.map((l) => [l.row, l.cells]))
  let budget = 2_000_000
  for (const { s, e } of sheet.merges) {
    const start = s.r + 1
    if (start < header || (start === header ? !fillHeader : !fillData)) continue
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

export function buildHeaderLabels(head: Value[], data: Line[]): HeaderLabel[] {
  const width = data.reduce((w, l) => Math.max(w, l.cells.length), head.length)
  const seen = new Map<string, number>()
  return Array.from({ length: width }, (_, index) => {
    const from = normalize(head[index]) ? String(head[index]) : 'Column ' + (index + 1)
    const key = normalize(from)
    const occurrence = (seen.get(key) ?? 0) + 1
    seen.set(key, occurrence)
    return { from, key, occurrence, index }
  })
}

export function reconcileColumns({
  head,
  labels,
  baseline,
  columns,
  extras,
  rules,
  requireHalfMatch,
}: {
  head: Value[]
  labels: HeaderLabel[]
  baseline: string[]
  columns: string[]
  extras: Map<string, number>
  rules: Rule[]
  requireHalfMatch: boolean
}): { unmatched: true } | { unmatched: false; mapped: Column[]; missing: string[] } {
  const establishesBaseline = !baseline.length
  if (establishesBaseline) {
    for (const l of labels)
      if (l.occurrence === 1 && present(head[l.index])) baseline.push(l.from.trim())
    columns.push(...baseline)
  }
  const lookup = new Map(baseline.map((v, i) => [normalize(v), i]))
  const plans = labels.map((l) => {
    const rule = rules.find((r) => r.from === l.from && r.occurrence === l.occurrence)
    const target = rule ? baseline.indexOf(rule.to ?? '') : (lookup.get(l.key) ?? -1)
    return { ...l, target, rule }
  })
  const hits = new Set(plans.filter((l) => l.target >= 0).map((l) => l.target))
  if (requireHalfMatch && !establishesBaseline && hits.size < Math.ceil(baseline.length / 2)) {
    return { unmatched: true }
  }
  const used = new Set<number>()
  const mapped: Column[] = []
  for (const p of plans) {
    let target = p.target
    let status: Status
    if (p.rule?.to === null) {
      status = 'excluded'
    } else if (target >= 0 && !used.has(target)) {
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
        let name = p.from.trim()
        let n = 2
        while (columns.some((x) => normalize(x) === normalize(name)))
          name = p.from.trim() + ' (' + n++ + ')'
        target = columns.push(name) - 1
        extras.set(key, target)
      }
      used.add(target)
    }
    mapped.push({ from: p.from, occurrence: p.occurrence, index: p.index, target, status })
  }
  return {
    unmatched: false,
    mapped,
    missing: baseline.filter((_, i) => !used.has(i)),
  }
}

export type QualityCode =
  | 'required'
  | 'range'
  | 'allowed'
  | 'pattern'
  | 'patternLimit'
  | 'number'
  | 'date'
  | 'format'
  | 'zero'
  | 'precision'

export function inspectColumns<R extends { cells: Value[] }>(
  columns: string[],
  rows: R[],
  flag: (r: R, code: QualityCode, col: string) => void,
  validations: Validation[] = [],
) {
  const rules = new Map(validations.map((rule) => [rule.column, rule]))
  columns.forEach((name, i) => {
    const rule = rules.get(name)
    const validate = rule && validator(rule)
    const hasRange = rule?.min !== undefined || rule?.max !== undefined
    let count = 0
    let numbers = 0
    let dates = 0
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
