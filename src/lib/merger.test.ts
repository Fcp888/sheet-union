import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { merge, loadPreset, normalize, type Result } from './merger'
import { demoBooks, readBook, supported, xlsxBytes, type Value } from './workbook'
import { csv, workbook } from './export'
import { dropped, parseFiles } from './files'

function book(rows: Value[][], merges: string[] = [], name = 'source.xlsx') {
  const wb = XLSX.utils.book_new()
  const ws = XLSX.utils.aoa_to_sheet(rows)
  ws['!merges'] = merges.map((m) => XLSX.utils.decode_range(m))
  XLSX.utils.book_append_sheet(wb, ws, 'Sales')
  return readBook(name, xlsxBytes(wb))
}
const codes = (result: Result) => result.issues.map((i) => i.code)
const bytes = (s: string) => new TextEncoder().encode(s).buffer

describe('Import and physical coordinates', () => {
  it('filters OS files and Office locks, accepting supported paths', () => {
    expect(
      ['x/~$1.xlsx', '__MACOSX/books/a.xls', 'a/._a.csv', 'a.pdf', 'Thumbs.db', 'x.xlsx.tmp'].filter(
        supported,
      ),
    ).toEqual([])
    expect(['X.XLSX', 'a.xls', 'one/a.csv', 'b.tsv'].every(supported)).toBe(true)
  })
  it.each(['csv', 'tsv'])('keeps raw UTF-8 %s identifiers and quoted values', (ext) => {
    const sep = ext === 'csv' ? ',' : '\t'
    const b = readBook(
      'a.' + ext,
      bytes('\uFEFFID' + sep + '城市\r\n000012345678901234' + sep + '"上海,区"'),
    )
    expect(merge([b]).rows[0].cells).toEqual(['000012345678901234', '上海,区'])
  })
  it('accepts legacy BIFF8 and chooses the first nonempty sheet', () => {
    const wb = XLSX.utils.book_new()
    for (const [name, rows] of Object.entries({
      Blank: [],
      Data: [['编号'], ['007']],
      Other: [['编号'], ['008']],
      Notes: [['memo'], ['hello']],
    }))
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name)
    const b = readBook('old.xls', XLSX.write(wb, { type: 'array', bookType: 'biff8' }))
    expect(b.selected).toBe(1)
    expect(merge([b]).rows).toHaveLength(1)
    const r = merge([b], { all: true })
    expect(r.rows.map((x) => x.cells[0])).toEqual(['007', '008'])
    expect(codes(r)).toEqual(expect.arrayContaining(['empty', 'unmatched']))
  })
  it('does not merge an unrelated primary sheet in matching mode', () => {
    const a = book([
      ['Name', 'Age', 'City'],
      ['Lin', 22, 'Suzhou'],
    ])
    const b = book([
      ['Year', 'GDP'],
      [2025, 30],
    ])
    expect(merge([a, b]).rows).toHaveLength(2)
    const r = merge([a, b], { all: true })
    expect(r.rows).toHaveLength(1)
    expect(r.sources[1].skipped).toBe(true)
    expect(codes(r)).toContain('unmatched')
  })
  it('drains folder batches past the first 100 files and skips locks', async () => {
    const entry = (name: string) => ({
      isFile: true,
      fullPath: '/A/' + name,
      file: (resolve: (file: File) => void) => resolve(new File(['ID'], 'x.csv')),
    })
    const batches = [
      Array.from({ length: 100 }, (_, i) => entry(i + '.csv')),
      [entry('~$tmp.xlsx'), entry('last.csv')],
      [],
    ]
    const folder = {
      isFile: false,
      createReader: () => ({ readEntries: (cb: (x: unknown) => void) => cb(batches.shift()) }),
    }
    const dt = { items: [{ webkitGetAsEntry: () => folder }] } as unknown as DataTransfer
    const files = await dropped(dt)
    expect(files).toHaveLength(101)
    expect(files[100].path).toBe('A/last.csv')
  })
  it('keeps same-name imports distinct and isolates invalid UTF-8', async () => {
    const files = ['ID\n01', 'ID\n02', new Uint8Array([255])].map((v) => ({
      path: 'a.csv',
      file: new File([v], 'a.csv'),
    }))
    const r = merge(await parseFiles(files, [], () => {}))
    expect(r.sources.map((s) => s.file)).toEqual(['a.csv', 'a (2).csv', 'a (3).csv'])
    expect(r.rows.map((row) => row.cells[0])).toEqual(['01', '02'])
    expect(codes(r)).toContain('failed')
  })
  it('skips banners, instructions, and blank rows without shifting provenance', () => {
    const b = book(
      [['Monthly'], [], ['Read first'], ['id', 'Name', 'Age'], [], ['001', '  Ada ', 0]],
      ['A1:C1'],
    )
    const r = merge([b])
    expect(r.sources[0].header).toBe(4)
    expect(r.values(r.rows[0])).toEqual(['001', 'Ada', 0, 'source.xlsx', 'Sales', 6])
    const raw = merge([b], { provenance: false, trim: false })
    expect(raw.values(raw.rows[0])).toEqual(['001', '  Ada ', 0])
  })
  it('supports manual header beyond the scan range and reports a blank override', () => {
    const b = book([['report'], ...Array(10).fill([]), ['Name', 'Age'], ['Lee', 30]])
    b.sheets[0].header = 12
    expect(merge([b]).baseline).toEqual(['Name', 'Age'])
    b.sheets[0].header = 8
    expect(codes(merge([b]))).toContain('noHeader')
  })
  it('rejects disguised text with an XLSX extension', () => {
    expect(() => readBook('corrupt.xlsx', bytes('ID,Name'))).toThrow('Invalid XLSX')
  })
  it('uses cached values and flags uncached formulas without recalculation', () => {
    const wb = XLSX.utils.book_new()
    const ws = XLSX.utils.aoa_to_sheet([
      ['ID', 'Amount'],
      ['A', 2],
      ['B', 3],
    ])
    ws.B2.f = '1+1'
    ws.B3 = { t: 'n', f: '2+1' }
    XLSX.utils.book_append_sheet(wb, ws, 'Sheet')
    const r = merge([readBook('raw.xlsx', xlsxBytes(wb))])
    expect(r.rows.map((row) => row.cells[1])).toEqual([2, ''])
    expect(r.issues).toContainEqual(expect.objectContaining({ row: 3, code: 'unavailable' }))
  })
  it('preserves custom zero formatting and converts Excel dates to ISO', () => {
    const wb = XLSX.utils.book_new()
    const ws = XLSX.utils.aoa_to_sheet([
      ['ID', 'Date'],
      [23, 45292],
    ])
    ws.A2.z = '00000'
    ws.B2.z = 'yyyy-mm-dd'
    XLSX.utils.book_append_sheet(wb, ws, 'Data')
    const r = merge([readBook('ids.xlsx', xlsxBytes(wb))])
    expect(r.rows[0].cells).toEqual(['00023', '2024-01-01'])
    expect(codes(r)).toEqual(['zero'])
  })
  it('expands merged headers and data independently without modifying the source', () => {
    const b = book(
      [
        ['Team', 'Score', '', 'ID'],
        ['A', 5, '', 'a'],
        ['', 8, 7, 'b'],
      ],
      ['B1:C1', 'A2:A3', 'B2:C2'],
    )
    const r = merge([b], { fillData: true })
    expect(codes(r)).toContain('duplicateHeader')
    expect(r.rows.map((x) => r.values(x).slice(0, 4))).toEqual([
      ['A', 5, 'a', 5],
      ['A', 8, 'b', 7],
    ])
    const raw = merge([b], { fillHeader: false })
    expect(raw.rows[1].cells[0]).toBe('')
    expect(raw.columns).toContain('Column 3')
  })
  it('accounts for header-only sheets, empty sheets and parse failures', () => {
    const r = merge([book([['ID']]), book([]), { file: 'bad.xls', sheets: [], selected: 0, failure: true }])
    expect(r.sources.map((s) => s.blank)).toEqual([true, true, false])
    expect(codes(r)).toEqual(['noData', 'empty', 'failed'])
  })
})

describe('Reconciliation', () => {
  it.each([
    ['  ＩＤ ＊ ', 'id'],
    ['Contact   Name（必填）*', 'contact name'],
    ['备注 必填', '备注'],
    ['姓名【必填】', '姓名'],
  ])('normalizes %s', (a, b) => {
    expect(normalize(a)).toBe(b)
  })
  const a = book([
    ['ID', '手机号', 'Name'],
    ['001', '100', 'Ana'],
  ])
  const b = book(
    [
      ['Name', 'ｉｄ*', '联系电话', 'Notes'],
      ['Bo', '002', '200', 'ok'],
    ],
    [],
    'b.xlsx',
  )
  it('distinguishes exact, normalized, extra, and missing columns', () => {
    const r = merge([a, b])
    expect(r.sources[1].columns.map((c) => c.status)).toEqual(['exact', 'normalized', 'extra', 'extra'])
    expect(r.sources[1].missing).toEqual(['手机号'])
    expect(r.values(r.rows[1]).slice(0, 5)).toEqual(['002', '', 'Bo', '200', 'ok'])
  })
  it('uses aliases and exclusions across batches', () => {
    const preset = {
      columns: ['ID', '手机号', 'Name'],
      rules: [
        { from: '联系电话', occurrence: 1, to: '手机号' },
        { from: 'Notes', occurrence: 1, to: null },
      ],
    }
    const r = merge([b], { preset })
    expect(r.rows[0].cells).toEqual(['002', '200', 'Bo'])
    expect(r.sources[0].columns.map((c) => c.status)).toEqual(['exact', 'normalized', 'alias', 'excluded'])
  })
  it('does not silently overwrite repeated text headers', () => {
    const r = merge([
      book([
        ['Name', 'Name'],
        ['Ada', 'Lee'],
      ]),
    ])
    expect(r.columns).toEqual(['Name', 'Name (2)'])
    expect(r.rows[0].cells).toEqual(['Ada', 'Lee'])
    expect(codes(r)).toContain('duplicateHeader')
  })
  it('keeps colliding aliases in separate columns', () => {
    const r = merge(
      [
        book([
          ['ID', 'Office'],
          ['007', 'xyz'],
        ]),
      ],
      { preset: { columns: ['ID'], rules: [{ from: 'Office', occurrence: 1, to: 'ID' }] } },
    )
    expect(r.rows[0].cells).toEqual(['007', 'xyz'])
    expect(codes(r)).toContain('duplicateHeader')
  })
  it('reports data dropped when all populated fields are excluded', () => {
    const r = merge(
      [
        book([
          ['ID', 'memo'],
          ['', 'a'],
        ]),
      ],
      { preset: { columns: ['ID'], rules: [{ from: 'memo', occurrence: 1, to: null }] } },
    )
    expect(codes(r)).toContain('excludedRow')
    expect(r.rows).toHaveLength(0)
  })
  it('rejects invalid mappings and strips unrelated JSON content', () => {
    const p = { columns: ['ID'], rules: [{ from: 'Number', to: 'ID', occurrence: 1 }] }
    expect(loadPreset(JSON.stringify({ ...p, rows: [['secret']] }))).toEqual(p)
    for (const columns of [[], ['ID', 'id*'], ['X'], [3]])
      expect(() => loadPreset(JSON.stringify({ ...p, columns }))).toThrow()
  })
  it('disambiguates imported provenance columns', () => {
    const r = merge([
      book([
        ['_source_file', 'ID'],
        ['a', 1],
      ]),
    ])
    expect(new Set(r.headers).size).toBe(5)
    expect(r.headers.slice(-3)).toEqual(['_source_file', '_source_sheet', '_source_row'])
  })
})

describe('Audit and duplicate handling', () => {
  it('skips only whole footer labels and repeated headers', () => {
    const b = book([
      ['Name', 'Amount'],
      ['Total Energy', 32],
      ['Name', 'Amount'],
      ['小计', 32],
      ['Total:', 32],
      ['总计', 32],
      ['合计', 32],
    ])
    const r = merge([b])
    expect(r.rows).toHaveLength(1)
    expect(codes(r)).toEqual(['repeated', 'footer', 'footer', 'footer', 'footer'])
    expect(merge([b], { totals: false }).rows).toHaveLength(5)
  })
  const b = book([
    ['ID', 'Dept', 'Cost'],
    ['01', 'A', 10],
    ['01', 'B', 20],
    ['01', 'A', 30],
    ['', 'A', 40],
    ['', 'A', 50],
  ])
  it.each([
    ['first', [10, 20, 40, 50]],
    ['last', [20, 30, 40, 50]],
    ['all', [10, 20, 30, 40, 50]],
  ] as const)('handles composite keys with %s', (strategy, expected) => {
    const r = merge([b], { keys: ['ID', 'Dept'], strategy })
    expect(r.rows.map((x) => x.cells[2])).toEqual(expected)
    expect(r.duplicates).toBe(1)
    expect(r.sources[0].duplicates).toBe(2)
    expect(codes(r).filter((x) => x === 'blankKey')).toHaveLength(2)
    expect(codes(r).includes('dropped')).toBe(strategy !== 'all')
  })
  it('does not partially dedupe if a selected column is gone', () => {
    expect(merge([b], { keys: ['ID', 'gone'], strategy: 'first' }).rows).toHaveLength(5)
  })
  it('flags inferred numeric outliers, mixed dates, impossible dates and long numbers', () => {
    const r = merge([
      book([
        ['Cost', 'Start', 'ID'],
        [1, '2024-02-29', 1234567890123456],
        [2, '2024/01/02', 2],
        ['NaN', '2023-02-29', 3],
      ]),
    ])
    expect(codes(r)).toEqual(expect.arrayContaining(['number', 'format', 'date', 'precision']))
  })
  it('merges 200 independent small Excel workbooks', () => {
    const books = Array.from({ length: 200 }, (_, i) =>
      book(
        [
          ['ID', 'Count'],
          [i, 0],
        ],
        [],
        i + '.xlsx',
      ),
    )
    const r = merge(books, { keys: ['ID'] })
    expect(r.rows).toHaveLength(200)
    expect(r.sources[199].kept).toBe(1)
    expect(r.duplicates).toBe(0)
  }, 20000)
})

describe('Demo and exports', () => {
  const books = demoBooks()
  const r = merge(books, { keys: ['员工编号'] })
  it('covers all five demo scenarios', () => {
    expect(books).toHaveLength(5)
    expect(r.rows).toHaveLength(9)
    expect(r.duplicates).toBe(1)
    expect(r.sources[1].header).toBe(3)
    expect(codes(r)).toEqual(
      expect.arrayContaining([
        'noData',
        'missing',
        'extra',
        'footer',
        'number',
        'date',
        'format',
        'duplicate',
        'zero',
      ]),
    )
  })
  it.each([true, false])('round trips all three sheets, text IDs and exact row origins (en=%s)', (en) => {
    const wb = XLSX.read(workbook(r, en), { type: 'array', cellStyles: true })
    expect(wb.SheetNames).toEqual(
      en ? ['Merged', 'Issues', 'Sources'] : ['汇总数据', '异常与跳过明细', '来源文件统计'],
    )
    const [data, issues, sources] = wb.SheetNames.map((n) => wb.Sheets[n])
    expect(data.A2).toMatchObject({ t: 's', v: '00101' })
    expect(data['!cols']?.[0].wch).toBeGreaterThan(5)
    expect(XLSX.utils.sheet_to_json<Value[]>(data, { header: 1 })[4].slice(-3)).toEqual([
      '北京_费用报销.xlsx',
      '报销明细',
      4,
    ])
    expect(XLSX.utils.sheet_to_json(issues)).toHaveLength(r.issues.length)
    expect(XLSX.utils.sheet_to_json(sources)).toHaveLength(5)
  })
  it('quotes CSV, escapes formulas, preserves Unicode with BOM and CRLF', () => {
    const data = merge(
      [
        book([
          ['ID', 'Memo', 'Value'],
          ['001', '王,"一"\n行', '=1+1'],
          ['002', '@test', -1],
        ]),
      ],
      { provenance: false },
    )
    const out = csv(data)
    expect(Array.from(new TextEncoder().encode(out).slice(0, 3))).toEqual([239, 187, 191])
    expect(out).toContain('"001","王,""一""\n行","\'=1+1"\r\n')
    expect(out).toContain('"\'@test","-1"')
    expect(XLSX.read(workbook(data, true)).Sheets.Merged.C2).toMatchObject({ t: 's', v: '=1+1' })
  })
})
