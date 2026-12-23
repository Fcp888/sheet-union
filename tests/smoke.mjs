import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { preview } from 'vite'
import * as XLSX from 'xlsx'

const server = await preview({ preview: { host: '127.0.0.1', port: 4173 } })
let browser
try {
  browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 } })
  page.setDefaultTimeout(8000)
  const errors = []
  const origin = new URL(server.resolvedUrls.local[0]).origin
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (request) => {
    if (new URL(request.url()).origin !== origin || request.method() !== 'GET') errors.push(request.url())
  })
  await page.goto(origin)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const download = async (menu, name) => {
    await click(menu)
    const [file] = await Promise.all([page.waitForEvent('download'), click(name)])
    return readFile(await file.path())
  }
  await expect(page.getByRole('heading', { name: '多表汇总校验台' })).toBeVisible()
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute(
    'content',
    /connect-src 'none'/,
  )
  await click('EN')
  await click('Try Demo Files')
  await expect(page.locator('.file')).toHaveCount(5)
  await expect(page.locator('.scroll tbody tr')).toHaveCount(9)
  await click('Mapping')
  await page.getByLabel('联系电话', { exact: true }).selectOption({ label: '手机号' })
  await expect(page.locator('.mapping .alias')).toHaveText('Alias')
  await page.locator('.key').click()
  await page.locator('dialog select').selectOption('first')
  await click('Done')
  await click('Preview')
  await expect(page.locator('.scroll tbody tr')).toHaveCount(8)
  const preset = await download('Presets', 'Save preset · JSON')
  assert.deepEqual(Object.keys(JSON.parse(preset)), ['columns', 'rules'])
  assert(!preset.toString().includes('00101'))
  await click('Validation')
  await page.getByLabel('Regex pattern').fill('[')
  await expect(page.getByRole('alert')).toContainText('Invalid regex')
  await expect(page.getByRole('button', { name: 'Apply changes' })).toBeDisabled()
  await page.getByLabel('Regex pattern').fill('^00[1-3]\\d{2}$')
  await page.getByLabel('Output column').selectOption('报销金额')
  await page.getByLabel('Required', { exact: true }).check()
  await page.getByLabel('Minimum').fill('0')
  await page.getByLabel('Maximum').fill('1500')
  if (process.env.VALIDATION_SCREENSHOT === '1') {
    await page.screenshot({ path: 'docs/validation.png' })
  }
  await click('Apply changes')
  await expect(page.locator('tr.warn[title*="Outside numeric range"]')).toHaveCount(2)
  await page.getByRole('button', { name: /^Issues/ }).click()
  await expect(page.locator('.scroll')).toContainText('Regex mismatch')
  const data = await download('Export', 'Audit workbook · XLSX')
  const wb = XLSX.read(data)
  assert.deepEqual(wb.SheetNames, ['Merged', 'Issues', 'Sources'])
  assert.equal(wb.Sheets.Merged.A2.v, '00101')
  assert(XLSX.utils.sheet_to_csv(wb.Sheets.Issues).includes('Outside numeric range'))
  const csv = await download('Export', 'Merged rows · CSV')
  assert.deepEqual([...csv.slice(0, 3)], [239, 187, 191])
  await page.locator('input[accept*=".xlsx"]').setInputFiles({
    name: 'local.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('ID,City\n009,Shanghai'),
  })
  await expect(page.locator('.file')).toHaveCount(1)
  await expect(page.locator('.scroll tbody')).toContainText('009')
  await page.setViewportSize({ width: 390, height: 844 })
  await click('Validation')
  await expect(page.getByLabel('Regex pattern')).toHaveValue('')
  await page.getByLabel('Allowed values').fill('a, b')
  assert(await page.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth))
  await click('Apply changes')
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.reload()
  await expect(page.locator('.file')).toHaveCount(0)
  assert(await page.evaluate(() => !localStorage.length && !sessionStorage.length))
  assert.deepEqual(errors, [])
  console.log(
    'Chromium smoke passed: demo, mapping, validation, deduplication, 3 downloads, local import, narrow viewport and reset.',
  )
} finally {
  await browser?.close()
  await server.close()
}
