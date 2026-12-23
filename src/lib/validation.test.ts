import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { loadPreset, merge, savePreset } from './merger'
import { workbook } from './export'
import { compilePattern, inputLimit, patternLimit } from './pattern'
import type { Validation } from './validation'
import type { Book, Value } from './workbook'

const base = { columns: ['ID', 'Amount'], rules: [{ from: 'Cost', occurrence: 1, to: 'Amount' }] }
function source(values: Value[]): Book {
  return {
    file: 'private.xlsx',
    selected: 0,
    sheets: [{
      name: 'Payroll', header: 3, merges: [], unavailable: [],
      lines: [
        { row: 3, cells: ['ID', 'Cost'] },
        ...values.map((v, i) => ({ row: i + 4, cells: ['personal-' + i, v] })),
      ],
    }],
  }
}
function check(values: Value[], rule: Omit<Validation, 'column'>) {
  return merge([source(values)], {
    preset: { ...base, validations: [{ column: 'Amount', ...rule }] },
  })
}

describe('Mapped column validation', () => {
  it('treats whitespace and absent cells as blank, while zero and false are present', () => {
    const book = source([' ', '', 0, false])
    book.sheets[0].lines[2].cells.pop()
    const result = merge([book], {
      trim: false,
      preset: { ...base, validations: [{ column: 'Amount', required: true }] },
    })
    expect(result.issues.filter((i) => i.code === 'required').map((i) => i.row)).toEqual([4, 5])
    expect(result.rows[0].flags).toEqual(['required'])
    expect(result.rows[0].cells[1]).toBe(' ')
  })
  it('only reports required for blanks and skips all checks on optional blanks', () => {
    const rule = { min: 1, allowed: ['1'], pattern: '^1$' }
    expect(check([''], rule).issues).toEqual([])
    expect(check([''], { ...rule, required: true }).rows[0].flags).toEqual(['required'])
  })
  it('uses inclusive bounds and accepts decimal and exponent notation', () => {
    const r = check([-2, -1.5, '0', '2e1', 20.1], { min: -1.5, max: 20 })
    expect(r.rows.map((row) => row.flags)).toEqual([['range'], [], [], [], ['range']])
    expect(check([-1, 0, 1], { min: 0 }).issues.map((i) => i.row)).toEqual([4])
    expect(check([-1, 0, 1], { max: 0 }).issues.map((i) => i.row)).toEqual([6])
  })
  it('flags non-numeric and non-finite inputs once even with numeric inference', () => {
    const r = check(['1abc', false, '0x10', '1e999', 'NaN'], { min: 0 })
    expect(r.rows.map((row) => row.flags)).toEqual(Array(5).fill(['number']))
  })
  it('compares allowed values as exact case-sensitive text after merge trimming', () => {
    const r = check([' OK ', 'ok', 12, '120'], { allowed: ['OK', '12'] })
    expect(r.issues.filter((i) => i.code === 'allowed').map((i) => i.row)).toEqual([5, 7])
  })
  it('checks extra columns and reports missing baseline values after mapping', () => {
    const r = merge([source([12])], {
      preset: { ...base, rules: [], validations: [
        { column: 'Amount', required: true }, { column: 'Cost', max: 10 },
      ] },
    })
    expect(r.rows[0].flags).toEqual(['required', 'range'])
    expect(r.issues.slice(-2).map((i) => i.column)).toEqual(['Amount', 'Cost'])
  })
  it('preserves source coordinates and all violations in the three-sheet audit workbook', () => {
    const r = check(['', 9, 2], { required: true, max: 5, allowed: ['2'], pattern: '^2$' })
    expect(r.rows[1].flags).toEqual(['range', 'allowed', 'pattern'])
    expect(r.sources[0].warnings).toBe(2)
    const wb = XLSX.read(workbook(r, true))
    expect(wb.SheetNames).toEqual(['Merged', 'Issues', 'Sources'])
    const issues = XLSX.utils.sheet_to_json(wb.Sheets.Issues, { header: 1 })
    expect(issues.slice(1)).toEqual([
      ['private.xlsx', 'Payroll', 4, 'Amount', 'Required value missing'],
      ['private.xlsx', 'Payroll', 5, 'Amount', 'Outside numeric range'],
      ['private.xlsx', 'Payroll', 5, 'Amount', 'Value not allowed'],
      ['private.xlsx', 'Payroll', 5, 'Amount', 'Regex mismatch'],
    ])
    expect(wb.Sheets.Sources.G2.v).toBe(2)
    expect(wb.Sheets.Merged.B3.v).toBe(9)
    expect(XLSX.read(workbook(r)).Sheets['异常与跳过明细'].E2.v).toBe('必填值为空')
  })
})

describe('Bounded regex', () => {
  it.each([
    String.raw`^[A-Z]{2}\d{2,4}$`, 'a+b?c*', 'a{2,}b', '^a.*?b$', '^(red|blue)$', '(?:a|bc)[^x]+',
    String.raw`\p{Letter}+\.\w+`, '^.$', 'a|^b', '^[0-9]*$', '^\\uD83D\\uDE00$', '^a{0,2}b+$',
  ])('matches standard Unicode regex semantics for %s', (pattern) => {
    const match = compilePattern(pattern)
    const expected = new RegExp(pattern, 'u')
    for (const value of ['', 'AB12', 'AB12345', 'a', 'aab', 'abccc', 'bcX', 'red', 'blue', '中.a', '😀', '12']) {
      expect(!match(value), value).toBe(expected.test(value))
    }
  })
  it.each(['[', 'a{5,1}', '(', '*'])('rejects invalid syntax %s on import', (pattern) => {
    const json = JSON.stringify({ ...base, validations: [{ column: 'ID', pattern }] })
    expect(() => loadPreset(json)).toThrow(/Invalid regex pattern/)
  })
  it.each(['(a+)+$', '(a|aa)*', '(?=a)', '(a)\\1'])('rejects unsupported constructs %s', (pattern) => {
    expect(() => compilePattern(pattern)).toThrow(/Unsupported regex/)
  })
  it('bounds both pattern and input without silently passing skipped checks', () => {
    expect(() => compilePattern('a'.repeat(patternLimit + 1))).toThrow(/256/)
    const long = 'a'.repeat(inputLimit)
    const r = check([long, long + 'a'], { pattern: 'a*'.repeat(80) + 'z$' })
    expect(r.rows[0].flags).toContain('pattern')
    expect(r.rows[1].flags).toContain('patternLimit')
  })
})

describe('Validation presets', () => {
  it('round-trips only mappings and rule settings, stripping untrusted nested metadata', () => {
    const validations = [{ column: 'Amount', required: true, min: 0, max: 99, allowed: ['1', '2'], pattern: '^.$' }]
    const dirty = {
      ...base, rows: source([12345]), keys: ['personal-1'],
      rules: [{ ...base.rules[0], file: 'private.xlsx' }],
      validations: [{ ...validations[0], sample: 'secret', cells: ['name@example.org'] }],
    }
    const json = savePreset(base.columns, dirty)
    expect(JSON.parse(json)).toEqual({ ...base, validations })
    expect(loadPreset(JSON.stringify(dirty))).toEqual(loadPreset(json))
    expect(merge([source([1, 3])], { preset: loadPreset(json) }).rows[1].flags).toEqual(['allowed'])
  })
  it('retains the original JSON shape without rules', () => {
    expect(loadPreset(savePreset(base.columns, { ...base, validations: [] }))).toEqual(base)
  })
  it.each([
    null, {}, [null], [{ column: 'ID', required: 'yes' }], [{ column: 'ID', allowed: [1] }],
    [{ column: 'ID', min: 4, max: 2 }], [{ column: 'ID', min: '3' }],
    [{ column: 'ID', pattern: 42 }], [{ column: 'ID' }, { column: 'ID' }],
  ])('rejects malformed rule lists %#', (validations) => {
    expect(() => loadPreset(JSON.stringify({ ...base, validations }))).toThrow()
  })
})
