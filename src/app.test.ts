// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { act } from 'react'
import * as XLSX from 'xlsx'

it('mounts the actual app, imports the demo, maps an alias, filters issues and switches language', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  document.body.innerHTML = '<div id="root"></div>'
  await act(async () => {
    await import('./main')
  })
  const click = async (name: string) => {
    const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes(name))
    expect(btn?.disabled).toBe(false)
    await act(async () => btn!.click())
  }
  expect(document.querySelector('h1')?.textContent).toBe('多表汇总校验台')
  expect(document.querySelector('input[webkitdirectory]')).toBeTruthy()
  await click('体验示例文件')
  expect(document.querySelectorAll('.file')).toHaveLength(5)
  expect(document.querySelectorAll('.scroll tbody tr')).toHaveLength(9)
  expect(document.querySelectorAll('.dup')).toHaveLength(2)
  await click('列映射')
  const phone = document.querySelector<HTMLSelectElement>('select[aria-label="联系电话"]')!
  await act(async () => {
    phone.value = '3'
    phone.dispatchEvent(new Event('change', { bubbles: true }))
  })
  expect(document.querySelector('.mapping .alias')?.textContent).toBe('已映射')
  await click('汇总预览')
  expect(document.querySelector('.scroll tbody tr:nth-child(6) td:nth-child(5)')?.textContent).toBe(
    '13800003001',
  )
  await click('异常明细')
  expect(document.querySelector('.scroll')?.textContent).toContain('无效日期')
  await click('EN')
  expect(document.querySelector('.scroll')?.textContent).toContain('Invalid date')
  const saved: Blob[] = []
  const capture = vi.fn((blob: Blob) => {
    saved.push(blob)
    return 'blob:local'
  })
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = capture
      static revokeObjectURL = vi.fn()
    },
  )
  const anchor = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  await click('Presets')
  await click('Save preset')
  await click('Export')
  await click('Audit workbook')
  await click('Export')
  await click('Merged rows')
  expect(anchor).toHaveBeenCalledTimes(3)
  const read = (blob: Blob) =>
    new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result as ArrayBuffer)
      reader.onerror = reject
      reader.readAsArrayBuffer(blob)
    })
  const json = new TextDecoder().decode(await read(saved[0]))
  expect(Object.keys(JSON.parse(json))).toEqual(['columns', 'rules'])
  expect(json).not.toContain('00101')
  expect(JSON.parse(json).rules).toEqual([{ from: '联系电话', occurrence: 1, to: '手机号' }])
  const exported = XLSX.read(await read(saved[1]))
  expect(exported.SheetNames).toEqual(['Merged', 'Issues', 'Sources'])
  expect(exported.Sheets.Merged.A2.v).toBe('00101')
  expect(new Uint8Array(await read(saved[2])).slice(0, 3)).toEqual(new Uint8Array([239, 187, 191]))
  await click('Presets')
  await click('Reset mapping')
  const input = document.querySelector<HTMLInputElement>('input[accept=".json"]')!
  Object.defineProperty(input, 'files', { value: [{ text: async () => json }] })
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
  expect(document.querySelector('.mapping .alias')?.textContent).toBe('Alias')
  anchor.mockRestore()
  await click('Sources')
  expect(document.querySelectorAll('.scroll tbody tr')).toHaveLength(5)
  await click('Exit demo')
  expect(document.querySelector('.empty')?.textContent).toContain('Try Demo Files')
  vi.unstubAllGlobals()
})
