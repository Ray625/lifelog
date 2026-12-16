/// <reference lib="dom" />
import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

async function open(page: Page) {
  await page.getByRole('button', { name: '當日選單', exact: true }).click()
  await page.getByRole('button', { name: '輸入體重', exact: true }).click()
  return page.getByRole('dialog', { name: '輸入體重', exact: true })
}
async function save(page: Page, value: string) {
  const dialog = await open(page)
  await dialog.getByLabel('體重（kg）', { exact: true }).fill(value)
  await dialog.getByRole('button', { name: '儲存', exact: true }).click()
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-15T12:00:00+08:00'))
  await page.goto('/')
})

test('body weight is optional, date specific, overwriteable and retained on reload', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await expect(page.locator('.body-weight')).toHaveCount(0)
  await save(page, '65.5')
  await expect(page.locator('.body-weight')).toHaveText('65.5 kg')
  await expect(page.getByText('0 / 0 項完成')).toBeVisible()
  await page.reload()
  await expect(page.locator('.body-weight')).toHaveText('65.5 kg')
  let dialog = await open(page)
  await expect(dialog.getByLabel('體重（kg）', { exact: true })).toHaveValue('65.5')
  await dialog.getByLabel('體重（kg）', { exact: true }).fill('66.2')
  await dialog.getByRole('button', { name: '關閉', exact: true }).click()
  await expect(page.locator('.body-weight')).toHaveText('65.5 kg')
  await save(page, '66.2')
  await page.getByRole('button', { name: '2026-12-14', exact: true }).click()
  await expect(page.locator('.body-weight')).toHaveCount(0)
  await save(page, '64')
  await page.getByRole('button', { name: '2026-12-15', exact: true }).click()
  await expect(page.locator('.body-weight')).toHaveText('66.2 kg')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  dialog = await open(page)
  await dialog.getByLabel('體重（kg）', { exact: true }).fill('0')
  await dialog.getByRole('button', { name: '儲存', exact: true }).click()
  await expect(dialog).toBeVisible()
})

test('weight is exported and validated while older backups remain readable', async ({ page }) => {
  await save(page, '65.5')
  const original = await page.evaluate(() => localStorage.getItem('fitness-log:v1')!)
  await page.getByRole('link', { name: '設定', exact: true }).click()
  const downloaded = page.waitForEvent('download')
  await page.getByRole('button', { name: '匯出', exact: true }).click()
  const path = await (await downloaded).path()
  expect(JSON.parse(await readFile(path!, 'utf8')).bodyWeights).toEqual({ '2026-12-15': 65.5 })
  const data = JSON.parse(original)
  data.bodyWeights['2026-12-15'] = -1
  await page.getByLabel('匯入備份').setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data)),
  })
  await expect(page.getByRole('alert')).toContainText('體重紀錄不正確')
  expect(await page.evaluate(() => localStorage.getItem('fitness-log:v1'))).toBe(original)
  delete data.bodyWeights
  await page.getByLabel('匯入備份').setInputFiles({
    name: 'old.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data)),
  })
  await page.getByRole('dialog').getByRole('button', { name: '匯入', exact: true }).click()
  await page.getByRole('link', { name: '日曆', exact: true }).click()
  await expect(page.locator('.body-weight')).toHaveCount(0)
})

test('failed local save keeps weight draft and the previous value', async ({ page }) => {
  await save(page, '65.5')
  const dialog = await open(page)
  await dialog.getByLabel('體重（kg）', { exact: true }).fill('66')
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Full', 'QuotaExceededError')
    }
  })
  await dialog.getByRole('button', { name: '儲存', exact: true }).click()
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('alert')).toContainText('儲存失敗')
  await expect(dialog.getByLabel('體重（kg）', { exact: true })).toHaveValue('66')
  await dialog.getByRole('button', { name: '關閉', exact: true }).click()
  await expect(page.locator('.body-weight')).toHaveText('65.5 kg')
})

test('weight badge opens editor and deletion requires confirmation for the selected date', async ({
  page,
}) => {
  let dialog = await open(page)
  await expect(dialog.getByRole('button', { name: '刪除', exact: true })).toHaveCount(0)
  await dialog.getByRole('button', { name: '關閉', exact: true }).click()
  await save(page, '65.5')
  await page.getByRole('button', { name: '2026-12-14', exact: true }).click()
  await save(page, '64')
  await page.getByRole('button', { name: '2026-12-15', exact: true }).click()
  await page.getByRole('button', { name: '體重 65.5 公斤', exact: true }).click()
  dialog = page.getByRole('dialog', { name: '輸入體重', exact: true })
  await expect(dialog.getByLabel('體重（kg）', { exact: true })).toHaveValue('65.5')
  await dialog.getByRole('button', { name: '刪除', exact: true }).click()
  const confirmation = page.getByRole('dialog', { name: '刪除體重', exact: true })
  await expect(confirmation).toBeVisible()
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem('fitness-log:v1')!).bodyWeights['2026-12-15'],
    ),
  ).toBe(65.5)
  await confirmation.getByRole('button', { name: '取消', exact: true }).click()
  await expect(dialog).toBeVisible()
  await expect(dialog.getByLabel('體重（kg）', { exact: true })).toHaveValue('65.5')
  await dialog.getByLabel('體重（kg）', { exact: true }).fill('')
  await dialog.getByRole('button', { name: '刪除', exact: true }).click()
  await confirmation.getByRole('button', { name: '刪除', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.locator('.body-weight')).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.body-weight')).toHaveCount(0)
  await page.getByRole('button', { name: '2026-12-14', exact: true }).click()
  await expect(page.locator('.body-weight')).toHaveText('64 kg')
})

test('failed confirmed deletion keeps the saved weight and open editor', async ({ page }) => {
  await save(page, '65.5')
  const dialog = await open(page)
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Full', 'QuotaExceededError')
    }
  })
  await dialog.getByRole('button', { name: '刪除', exact: true }).click()
  const confirmation = page.getByRole('dialog', { name: '刪除體重', exact: true })
  await confirmation.getByRole('button', { name: '刪除', exact: true }).click()
  await expect(confirmation).toHaveCount(0)
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('alert')).toContainText('儲存失敗')
  await dialog.getByRole('button', { name: '關閉', exact: true }).click()
  await expect(page.locator('.body-weight')).toHaveText('65.5 kg')
})
