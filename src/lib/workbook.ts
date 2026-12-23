import * as XLSX from 'xlsx'

export type Value = string | number | boolean
export interface Line {
  row: number
  cells: Value[]
}
export interface Sheet {
  name: string
  lines: Line[]
  merges: XLSX.Range[]
  header?: number
  unavailable: number[]
}
export interface Book {
  file: string
  sheets: Sheet[]
  selected: number
  failure?: boolean
}

export const present = (x: unknown) => x != null && String(x).trim() !== ''

export function supported(path: string) {
  return (
    !/(^|[\\/])(~\$|\._|__MACOSX[\\/]|\.DS_Store|Thumbs\.db)/i.test(path) &&
    /\.(xlsx?|csv|tsv)$/i.test(path)
  )
}

function value(cell: XLSX.CellObject): Value {
  if (cell.t === 'd') return (cell.v as Date).toISOString().replace(/T00:00:00.000Z$/, '')
  if (cell.t === 'e') return cell.w ?? '#ERROR!'
  // Retain a numeric identifier's custom zero-padding without rounding currency.
  if (cell.t === 'n' && cell.w && /^0\d+$/.test(cell.w)) return cell.w
  return cell.v instanceof Date ? cell.v.toISOString() : (cell.v ?? '')
}

function extract(name: string, ws: XLSX.WorkSheet): Sheet {
  const rows = new Map<number, Value[]>()
  const unavailable = new Set<number>()
  // Iterate populated cells only. A formatted worksheet can advertise 1M empty rows.
  for (const address of Object.keys(ws)) {
    if (!/^[A-Z]+\d+$/.test(address)) continue
    const { r, c } = XLSX.utils.decode_cell(address)
    const cell = ws[address] as XLSX.CellObject
    if ((cell.f && cell.v == null) || cell.t === 'e') unavailable.add(r + 1)
    if (!present(cell.v)) continue
    if (c >= 16384 || r >= 1048576) throw new Error('Invalid range')
    const cells = rows.get(r + 1) ?? []
    cells[c] = value(cell)
    rows.set(r + 1, cells)
  }
  const lines = Array.from(rows, ([row, cells]) => ({ row, cells })).sort((a, b) => a.row - b.row)
  return { name, lines, merges: ws['!merges'] ?? [], unavailable: [...unavailable] }
}

function decodeDelimited(input: ArrayBuffer): string {
  const bytes = new Uint8Array(input)
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe)
    return new TextDecoder('utf-16le').decode(input)
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff)
    return new TextDecoder('utf-16be').decode(input)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(input)
  } catch {
    try {
      return new TextDecoder('gb18030', { fatal: true }).decode(input)
    } catch {
      throw new Error('Unsupported text encoding (expected UTF-8, UTF-16, or GB18030)')
    }
  }
}

export function readBook(file: string, input: ArrayBuffer): Book {
  const text = /\.(csv|tsv)$/i.test(file)
  // SheetJS can fall back to reading damaged ZIP input as delimited text.
  const signature = new Uint8Array(input, 0, Math.min(input.byteLength, 4))
  if (/\.xlsx$/i.test(file) && !(signature[0] === 0x50 && signature[1] === 0x4b))
    throw new Error('Invalid XLSX container')
  const wb = XLSX.read(text ? decodeDelimited(input) : input, {
    type: text ? 'string' : 'array',
    raw: true,
    cellDates: true,
    cellHTML: false,
    sheetStubs: true,
    ...(text && { FS: /\.tsv$/i.test(file) ? '\t' : ',' }),
  })
  const sheets = wb.SheetNames.map((name) => extract(name, wb.Sheets[name]))
  if (!sheets.length) throw new Error('No worksheet')
  return {
    file,
    sheets,
    selected: Math.max(
      0,
      sheets.findIndex((s) => s.lines.length),
    ),
  }
}

export function xlsxBytes(wb: XLSX.WorkBook): ArrayBuffer {
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true })
}

export function demoBooks() {
  const header = ['员工编号', '姓名', '部门', '手机号', '入职日期', '报销金额']
  const samples: [string, Value[][]][] = [
    [
      '上海',
      [
        header,
        ['00101', '林晓雨', '产品部', '13800001001', '2025-03-12', 1280],
        ['00102', '陈子安', '研发部', '13800001002', '2024-09-06', 860.5],
        ['00103', '周可欣', '设计部', '13800001003', '2025-01-18', 2340],
        ['合计', '', '', '', '', 4480.5],
      ],
    ],
    [
      '北京',
      [
        ['北区费用报销明细'],
        ['说明：仅填写本月已审批记录'],
        header,
        ['00201', '许明远', '市场部', '13800002001', '2024-05-20', 1750],
        ['00202', '苏清禾', '研发部', '13800002002', '2025-02-08', 620],
      ],
    ],
    [
      '杭州',
      [
        ['姓名', '员工编号*', '联系电话', '部门', '报销金额', '入职日期', '备注'],
        ['沈星野', '00301', '13800003001', '财务部', 950, '2025/04/12', '差旅'],
        ['姜宁', '00302', '13800003002', '市场部', 1020, '2024-12-05', '活动'],
      ],
    ],
    [
      '深圳',
      [
        ['员工编号', '姓名', '手机号', '入职日期', '报销金额'],
        ['00102', '陈子安', '13800001002', '2024-09-06', 860.5],
        ['00402', '唐若溪', '13800004002', '2025-02-30', '待确认'],
      ],
    ],
    ['成都', [header]],
  ]
  return samples.map(([city, rows], i) => {
    const wb = XLSX.utils.book_new()
    const sheet = XLSX.utils.aoa_to_sheet(rows)
    if (i === 1) sheet['!merges'] = ['A1:F1', 'A2:F2'].map((a) => XLSX.utils.decode_range(a))
    XLSX.utils.book_append_sheet(wb, sheet, '报销明细')
    return readBook(city + '_费用报销.xlsx', xlsxBytes(wb))
  })
}
