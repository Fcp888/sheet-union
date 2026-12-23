// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { App } from '../App'

let root: Root
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  document.body.innerHTML = '<div id="root"></div>'
  root = createRoot(document.querySelector('#root')!)
})
afterEach(() => {
  act(() => root.unmount())
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const clickText = (text: string) => {
  const btn = Array.from(document.querySelectorAll('button')).find((b) =>
    b.textContent?.includes(text),
  )
  expect(btn, text).toBeTruthy()
  act(() => btn!.click())
}

it('shows 3-step progress, file mismatch pills, mapping summary pills, and quick dedupe mode', () => {
  act(() => root.render(<App />))
  const steps = () => Array.from(document.querySelectorAll('.steps li'))
  expect(steps()).toHaveLength(3)
  expect(steps()[0].className).toBe('active')

  clickText('体验示例文件')
  expect(steps()[0].className).toBe('completed')
  expect(steps()[1].className).toBe('completed')
  expect(steps()[2].className).toBe('active')

  // File list pills expose base table, missing column, extra column, and header-only status
  const fileArea = document.querySelector('.filelist')?.textContent ?? ''
  expect(fileArea).toContain('基准表')
  expect(fileArea).toContain('缺 1 列')
  expect(fileArea).toContain('多 2 列')
  expect(fileArea).toContain('仅表头')

  // Caution banner surfaces header mismatches and jumps straight to column mapping
  expect(document.querySelector('.notice.caution')?.textContent).toContain('发现表头差异')
  clickText('去核对列')
  expect(document.querySelector('.mappingSummary')?.textContent).toContain('额外列')
  const missingText = Array.from(document.querySelectorAll('.missingList'), (el) => el.textContent).join('|')
  expect(missingText).toContain('手机号')
  expect(missingText).toContain('部门')

  // Quick mode switches demo from 9 rows (keep all) to 8 rows (dedupe keep first) with toast
  clickText('按唯一列去重合并')
  clickText('汇总预览')
  expect(document.querySelectorAll('.scroll tbody tr')).toHaveLength(8)
  expect(document.querySelector('.toast')?.textContent).toContain('去重保留首条')

  // Quick mode switches back to keeping all rows with source provenance
  clickText('合并所有行保留来源文件')
  expect(document.querySelectorAll('.scroll tbody tr')).toHaveLength(9)
  expect(document.querySelector('.toast')?.textContent).toContain('保留全部行')
})

it('shows download feedback toast and marks step 3 completed after XLSX export', () => {
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = vi.fn(() => 'blob:local')
      static revokeObjectURL = vi.fn()
    },
  )
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  act(() => root.render(<App />))
  clickText('体验示例文件')
  clickText('导出结果')
  clickText('审计工作簿')
  expect(document.querySelector('.toast')?.textContent).toContain('sheet-union.xlsx')
  expect(document.querySelectorAll('.steps li')[2].className).toBe('completed')
})
