import * as XLSX from 'xlsx'
import { messages, type Result } from './merger'
import { xlsxBytes, type Value } from './workbook'

function csvCell(v: Value) {
  let str = String(v)
  // CSV has no cell types. Neutralize formula-like text including leading whitespace.
  if (typeof v === 'string' && /^[\s\uFEFF]*[=+@\-＝＋＠－]/u.test(str)) str = "'" + str
  return '"' + str.replace(/"/g, '""') + '"'
}

export function csv(result: Result) {
  const lines = [result.headers.map(csvCell).join(',')]
  for (const row of result.rows) lines.push(result.values(row).map(csvCell).join(','))
  return '\uFEFF' + lines.join('\r\n') + '\r\n'
}

export function auditTables(result: Result, en: boolean) {
  return {
    issues: [
      en ? ['File', 'Sheet', 'Row', 'Column', 'Issue'] : ['源文件', '工作表', '行号', '列名', '异常与处理'],
      ...result.issues.map((i) => [
        i.source.file,
        i.source.sheet,
        i.row || '',
        i.column,
        messages[i.code][+en],
      ]),
    ],
    sources: [
      en
        ? ['File', 'Sheet', 'Header', 'Input', 'Kept', 'Duplicate rows', 'Warning rows', 'Blank', 'Skipped']
        : ['源文件', '工作表', '表头行', '读取行', '保留行', '重复涉及行', '警告行', '空表', '已跳过'],
      ...result.sources.map((s) => [
        s.file,
        s.sheet,
        s.header || '',
        s.count,
        s.kept,
        s.duplicates,
        s.warnings,
        +s.blank,
        +s.skipped,
      ]),
    ],
  }
}

export function workbook(result: Result, en = false) {
  const wb = XLSX.utils.book_new()
  function append(name: string, rows: Value[][]) {
    if (rows.length > 1048576 || rows[0].length > 16384) throw new Error('Excel limits')
    const ws = XLSX.utils.aoa_to_sheet(rows)
    ws['!cols'] = rows[0].map((_, i) => ({
      wch: Math.min(
        56,
        Math.max(
          10,
          ...rows
            .slice(0, 500)
            .map((row) => String(row[i] ?? '').replace(/[^\x00-\x7F]/g, 'xx').length + 3),
        ),
      ),
    }))
    if (ws['!ref']) ws['!autofilter'] = { ref: ws['!ref'] }
    XLSX.utils.book_append_sheet(wb, ws, name)
  }
  const tables = auditTables(result, en)
  append(en ? 'Merged' : '汇总数据', [result.headers, ...result.rows.map(result.values)])
  append(en ? 'Issues' : '异常与跳过明细', tables.issues)
  append(en ? 'Sources' : '来源文件统计', tables.sources)
  return xlsxBytes(wb)
}

export function download(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
