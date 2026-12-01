/// <reference lib="dom" />
import { expect, test, type Page } from '@playwright/test'

async function add(page: Page, date: string, category: string, notes: string) {
  await page.getByRole('button', { name: '快速紀錄' }).click()
  const dialog = page.getByRole('dialog', { name: '新增紀錄' })
  await dialog.getByLabel('日期', { exact: true }).fill(date)
  await dialog
    .getByRole('group', { name: '分類', exact: true })
    .getByRole('button', { name: category, exact: true })
    .click()
  await dialog.getByLabel('重量(kg)', { exact: true }).fill('12')
  await dialog.getByLabel('備註', { exact: true }).fill(notes)
  await dialog.getByRole('button', { name: '儲存', exact: true }).click()
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-01T12:00:00+08:00'))
  await page.goto('/')
  await add(page, '2026-10-15', '胸', '肩胛收緊\nRPE 8')
  await add(page, '2026-11-30', '胸', '注意呼吸')
  await add(page, '2026-12-01', '背', '控制速度')
})

test('search covers all dates, names, notes and body parts without numeric matching', async ({
  page,
}) => {
  const beforeCalendar = (await page.locator('.calendar').boundingBox())!
  const beforeTrigger = (await page
    .getByRole('button', { name: '搜尋紀錄', exact: true })
    .boundingBox())!
  const beforeTitle = (await page
    .getByRole('heading', { name: '訓練日誌', exact: true })
    .boundingBox())!
  await page.getByRole('button', { name: '搜尋紀錄', exact: true }).click()
  const dialog = page.getByRole('region', { name: '搜尋紀錄' })
  const input = page.getByRole('searchbox', { name: '搜尋關鍵字' })
  await expect(dialog.locator('.search-result')).toHaveCount(0)
  await expect(input).not.toBeFocused()
  expect(await page.locator('.calendar').boundingBox()).toEqual(beforeCalendar)
  expect(await page.getByRole('button', { name: '搜尋紀錄', exact: true }).boundingBox()).toEqual(
    beforeTrigger,
  )
  expect(await page.getByRole('heading', { name: '訓練日誌', exact: true }).boundingBox()).toEqual(
    beforeTitle,
  )
  const inputBounds = (await page.getByRole('searchbox').boundingBox())!
  expect(inputBounds.x).toBeGreaterThanOrEqual(beforeTitle.x + beforeTitle.width)
  expect(inputBounds.height).toBeLessThanOrEqual(beforeTrigger.height + 4)
  await input.fill('臥推')
  await expect(dialog.getByRole('status')).toHaveText('2 筆紀錄')
  await expect(dialog.locator('.result-date')).toHaveText(['2026-11-30 · 胸', '2026-10-15 · 胸'])
  await expect(dialog.locator('.search-result').first()).toContainText('總重 12 kg / 3 組')
  await input.fill('  ｒｐｅ  ')
  await expect(dialog.locator('.search-result')).toHaveCount(1)
  await expect(dialog.locator('.result-date')).toHaveText('2026-10-15 · 胸')
  await input.fill('背')
  await expect(dialog.locator('.search-result')).toContainText('滑輪下拉')
  await input.fill('12')
  await expect(dialog.getByRole('status')).toHaveText('沒有符合的紀錄')
  await input.fill('胸 收緊')
  await dialog.locator('.search-result').click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button', { name: '2026-10-15', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  const card = page.getByTestId('workout-card')
  await expect(card).toContainText('肩胛收緊')
  await expect(card).toBeFocused()
  await expect(card.getByRole('button', { name: /^完成 / })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  await expect(card).toBeInViewport()
})

test('clearing inline search collapses results without changing records or date', async ({
  page,
}) => {
  const before = await page.evaluate(() => localStorage.getItem('fitness-log:v1'))
  await page.setViewportSize({ width: 320, height: 740 })
  const beforeCalendar = (await page.locator('.calendar').boundingBox())!
  const beforeTrigger = (await page
    .getByRole('button', { name: '搜尋紀錄', exact: true })
    .boundingBox())!
  const beforeTitle = (await page
    .getByRole('heading', { name: '訓練日誌', exact: true })
    .boundingBox())!
  await page.getByRole('button', { name: '搜尋紀錄', exact: true }).click()
  const dialog = page.getByRole('region', { name: '搜尋紀錄' })
  await page.getByRole('searchbox').fill('不存在的動作')
  await expect(dialog.getByRole('status')).toHaveText('沒有符合的紀錄')
  expect(await dialog.evaluate((el) => el.scrollWidth <= window.innerWidth)).toBe(true)
  await page.getByRole('searchbox').fill('')
  await expect(page.getByRole('searchbox')).toHaveValue('')
  await expect(dialog.locator('.search-result')).toHaveCount(0)
  expect(await page.locator('.calendar').boundingBox()).toEqual(beforeCalendar)
  expect(await page.getByRole('button', { name: '搜尋紀錄', exact: true }).boundingBox()).toEqual(
    beforeTrigger,
  )
  expect(await page.getByRole('heading', { name: '訓練日誌', exact: true }).boundingBox()).toEqual(
    beforeTitle,
  )
  const inputBounds = (await page.getByRole('searchbox').boundingBox())!
  expect(inputBounds.x).toBeGreaterThanOrEqual(beforeTitle.x + beforeTitle.width)
  expect(inputBounds.height).toBeLessThanOrEqual(beforeTrigger.height + 4)
  await page.getByRole('button', { name: '搜尋紀錄', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button', { name: '2026-12-01', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(await page.evaluate(() => localStorage.getItem('fitness-log:v1'))).toBe(before)
  await page.getByRole('button', { name: '搜尋紀錄', exact: true }).click()
  await expect(page.getByRole('searchbox')).toHaveValue('')
})
