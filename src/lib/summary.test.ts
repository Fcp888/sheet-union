import { describe, expect, it } from 'vitest'
import { merge } from './merger'
import { duplicateGroups, issueCounts, markdownSummary } from './summary'
import { demoBooks, type Book, type Value } from './workbook'

function book(rows: Value[][], file = 'expenses.xlsx', name = 'Expenses'): Book {
  return {
    file,
    selected: 0,
    sheets: [{
      name, header: 1, merges: [], unavailable: [],
      lines: rows.map((cells, i) => ({ cells, row: i + 1 })),
    }],
  }
}

describe('duplicateGroups', () => {
  it.each([
    ['first', ['winner', 'dropped', 'dropped'], [2]],
    ['last', ['dropped', 'dropped', 'winner'], [5]],
    ['all', ['kept', 'kept', 'kept'], [2, 4, 5]],
  ] as const)('retains physical rows and reflects keep %s', (strategy, statuses, kept) => {
    const result = merge([book([
      ['ID', 'Amount', 'Note'],
      ['X', 20, 'travel'],
      [],
      ['X', 20, 'food'],
      ['X', 30, 'travel'],
    ])], { strategy, keys: ['ID'], provenance: false })
    const before = structuredClone(result.rows)
    const [group] = duplicateGroups(result)
    expect(group.differingColumns).toEqual(['Amount', 'Note'])
    expect(group.rows.map((r) => r.status)).toEqual(statuses)
    expect(group.rows.map((r) => r._source_row)).toEqual([2, 4, 5])
    expect(group.rows[1]).toMatchObject({
      _source_file: 'expenses.xlsx', _source_sheet: 'Expenses', cells: ['X', 20, 'food'],
    })
    expect(result.rows.map((r) => r.row)).toEqual(kept)
    expect(result.rows).toEqual(before)
    expect(result.duplicates).toBe(2)
  })

  it('matches composite keys without delimiter collisions and skips incomplete keys', () => {
    const source = book([
      ['Team', 'ID', 'Amount'],
      ['a|b', 'c', 1],
      ['a', 'b|c', 2],
      ['a', '', 3],
      ['a', 'b|c', 4],
      ['a', '', 5],
      ['a|b', 'c', 1],
      ['a', 'unique', 6],
    ])
    const result = merge([source], { keys: ['Team', 'ID'] })
    const groups = duplicateGroups(result)
    expect(groups.map((g) => g.rows.map((r) => r._source_row))).toEqual([[2, 7], [3, 5]])
    expect(groups.map((g) => g.differingColumns)).toEqual([[], ['Amount']])
    expect(issueCounts(result)).toEqual([['duplicate', 4], ['blankKey', 2]])
    expect(duplicateGroups(merge([source]))).toEqual([])
    expect(duplicateGroups(merge([source], { keys: ['ID', 'Missing'] }))).toEqual([])
  })

  it('compares mapped columns, treating missing and empty as equal and ignoring provenance', () => {
    const books = [
      book([['ID', 'Name', 'Extra'], ['A', ' Lin ', ''], ['B', 'Li', 'x']]),
      book([['Alias', 'ID'], ['Lin', 'A'], ['Li', 'B']], 'other.xlsx', 'Other'),
    ]
    const options = {
      keys: ['ID'],
      preset: {
        columns: ['ID', 'Name', 'Extra'],
        rules: [{ from: 'Alias', occurrence: 1, to: 'Name' }],
      },
    }
    const groups = duplicateGroups(merge(books, options))
    expect(groups.map((g) => g.differingColumns)).toEqual([[], ['Extra']])
    expect(groups[0].rows[1]).toMatchObject({ _source_file: 'other.xlsx', _source_sheet: 'Other' })
    expect(duplicateGroups(merge(books, { ...options, trim: false }))[0].differingColumns).toEqual(['Name'])
  })

  it('distinguishes typed values even when they have the same text', () => {
    const source = book([['ID', 'Amount', 'OK'], ['A', 0, false], ['A', '0', 'false']])
    expect(duplicateGroups(merge([source], { keys: ['ID'] }))[0].differingColumns)
      .toEqual(['Amount', 'OK'])
  })
})

describe('markdownSummary', () => {
  it.each([true, false])('escapes metadata and omits keys, paths, data and rule values (zh=%s)', (zh) => {
    const amount = 'Cost|`USD`'
    const source = book([
      ['ID', amount, 'Name'],
      ['private-key', 987654, 'Alice'],
      ['private-key', 456789, 'Bob'],
      ['single-key', 123456, 'Charlie'],
    ], 'secret-dir/sub/June|`Q2`.xlsx', 'Dept\r\n<x>&|`')
    const result = merge([source], {
      keys: ['ID'], strategy: 'last',
      preset: {
        columns: ['ID', amount, 'Name'], rules: [],
        validations: [{ column: 'Name', allowed: ['secret-rule'] }],
      },
    })
    const report = markdownSummary(result, zh)
    expect(report).toContain('June\\|\\`Q2\\`.xlsx | Dept &lt;x&gt;&amp;\\|\\` | 3 | 2 | 3 |')
    expect(report).toContain('| 1 | 2 | 1 | Cost\\|\\`USD\\`')
    expect(report).toContain(zh ? '保留末条' : 'Keep last')
    expect(report).toContain(zh ? '差异列' : 'Differing columns')
    expect(report).toContain(zh ? '重复主键，已移除 | 1' : 'Duplicate key removed | 1')
    expect(report).not.toMatch(/secret|sub\/|private-key|single-key|987654|456789|123456|Alice|Bob|Charlie/)
    expect(report).not.toContain('\r')
  })

  it('lists identical groups and orders issue counts by descending frequency', () => {
    const result = merge([book([['ID'], ['00102'], ['00102'], ['00103']])], { keys: ['ID'] })
    const report = markdownSummary(result, false)
    expect(report).toContain('Values differ · 0 / 1 · Keep all')
    expect(report).toContain('| 1 | 2 | 2 | Identical |')
    expect(report).toContain('| Leading zeros kept as text | 3 |\n| Duplicate key | 2 |')
    expect(report).not.toContain('00102')
  })

  it('reports the demo with its unchanged counts and no reimbursement data', () => {
    const result = merge(demoBooks(), { keys: ['员工编号'] })
    const report = markdownSummary(result, true)
    expect(report).toContain('保留行 · 9')
    expect(report).toContain('重复组 · 1')
    expect(report).toContain('| 1 | 2 | 2 | 部门 |')
    expect(report).not.toMatch(/00102|陈子安|研发部|860\.5|13800001002|2024-09-06/)
  })

  it('handles empty results without fictitious groups or issues', () => {
    const report = markdownSummary(merge([]), false)
    expect(report).toContain('Duplicate groups · 0')
    expect(report).toContain('Issues & skips · 0')
    expect(report).not.toMatch(/undefined|NaN/)
  })
})
