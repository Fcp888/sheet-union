// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { Preview } from './components/Preview'
import { defaults, merge, type Result } from './lib/merger'
import { markdownSummary } from './lib/summary'
import { readBook } from './lib/workbook'
import * as exports from './lib/export'

const book = readBook('audit.csv', new TextEncoder().encode([
  'ID,Amount,Date',
  '001,100,2026-01-01',
  '001,100,2026-01-01',
  '002,250,2026-02-30',
  '002,350,2026-02-28',
].join('\n')).buffer)
const options = {
  ...defaults, keys: ['ID'],
  preset: {
    columns: ['ID', 'Amount', 'Date'], rules: [],
    validations: [{ column: 'Amount', max: 300 }],
  },
}
const result = merge([book], options)
let root: Root
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  document.body.innerHTML = '<div id="root"></div>'
  root = createRoot(document.querySelector('#root')!)
})
afterEach(() => {
  act(() => root.unmount())
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function Mounted({ data, en }: { data: Result; en: boolean }) {
  const [tab, setTab] = useState(0)
  return (
    <Preview result={data} t={(cn, english) => en ? english : cn} en={en} empty={false}
      tab={tab} setTab={setTab} options={options} patch={() => {}} />
  )
}
function render(data = result, en = true) {
  act(() => root.render(<Mounted data={data} en={en} />))
}
function button(name: string) {
  const target = Array.from(document.querySelectorAll('button')).find((b) =>
    (b.getAttribute('aria-label') ?? b.textContent)?.startsWith(name),
  )
  expect(target?.disabled, name).toBe(false)
  return target!
}
function click(name: string) {
  act(() => button(name).click())
}
const rows = () => Array.from(document.querySelectorAll('.scroll tbody tr'), (r) => r.textContent)
const different = () => Array.from(document.querySelectorAll('.different th'), (th) => th.textContent)

it('compares records side by side and switches groups, filters, language and strategy', () => {
  render()
  expect(rows()).toHaveLength(4)
  click('Duplicate groups')
  expect(document.querySelector('.comparison')?.textContent).toContain('Identical')
  expect(document.querySelectorAll('.kept')).toHaveLength(2)
  expect(different()).toEqual([])
  click('Next group')
  expect(different()).toEqual(['Amount', 'Date'])
  expect(document.querySelector('.comparison')?.textContent).toContain('audit.csv')
  expect(document.querySelector('.comparison')?.textContent).toContain('Row 4')
  expect(rows()[1]).toContain('250350')
  click('Previous group')
  click('Values differ only')
  expect(document.querySelectorAll('.pages option')).toHaveLength(1)
  expect(document.querySelector('.pages option')?.textContent).toContain('#2')
  expect(different()).toEqual(['Amount', 'Date'])
  render(merge([book], { ...options, strategy: 'last', provenance: false }), false)
  expect(document.querySelector('.dropped')?.parentElement?.textContent).toContain('行 4')
  expect(document.querySelector('.winner')?.parentElement?.textContent).toContain('行 5')
  click('全部重复组')
  expect(different()).toEqual([])
  click('汇总预览')
  expect(rows()).toHaveLength(2)
  click('重复组对比')
  render(merge([book]), false)
  expect(document.querySelector('.none')?.textContent).toContain('去重主键')
})

it('filters issues by code across languages, combines with search and resets on tab change', () => {
  render()
  click('Issues')
  expect(rows()).toHaveLength(result.issues.length)
  expect(button('Leading zeros').querySelector('b')?.textContent).toBe('4')
  click('Invalid date')
  expect(rows()).toEqual([expect.stringContaining('DateInvalid date')])
  click('Outside numeric range')
  expect(rows()).toEqual([expect.stringContaining('AmountOutside numeric range')])
  click('Leading zeros')
  expect(rows()).toHaveLength(4)
  render(result, false)
  expect(rows().every((r) => r?.includes('前导零'))).toBe(true)
  const search = document.querySelector<HTMLInputElement>('input[type=search]')!
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(search, '日期')
    search.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(rows()).toHaveLength(0)
  click('全部')
  expect(rows()).toHaveLength(1)
  click('无效日期')
  click('来源统计')
  expect(rows()).toHaveLength(1)
  click('异常明细')
  expect(rows()).toHaveLength(result.issues.length)
})

it('copies the full report from a filtered view without downloading', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  const download = vi.spyOn(exports, 'download').mockImplementation(() => {})
  render()
  click('Issues')
  click('Invalid date')
  await act(async () => button('Copy summary').click())
  expect(writeText).toHaveBeenCalledWith(markdownSummary(result, false))
  expect(download).not.toHaveBeenCalled()
  expect(document.querySelector('.copySummary')?.textContent).toBe('Copied')
})

it.each(['missing', 'denied'])('downloads localized Markdown when clipboard is %s', async (reason) => {
  vi.stubGlobal('navigator', reason === 'missing' ? {} : {
    clipboard: { writeText: vi.fn().mockRejectedValue(new Error('Denied')) },
  })
  const download = vi.spyOn(exports, 'download').mockImplementation(() => {})
  render(result, false)
  click('重复组对比')
  await act(async () => button('复制汇总').click())
  expect(download).toHaveBeenCalledWith('sheet-union.md', markdownSummary(result, true), 'text/markdown;charset=utf-8')
  expect(document.querySelector('.copySummary')?.textContent).toBe('已下载 .md')
})
