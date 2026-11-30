/// <reference lib="dom" />
import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-24T12:00:00+08:00'))
  await page.goto('/')
})

test('month picker jumps across years, clamps day and supports cancel', async ({ page }) => {
  await page.getByRole('button', { name: '2026-11-30', exact: true }).click()
  await page.getByRole('button', { name: '切換年月' }).click()
  const dialog = page.getByRole('dialog', { name: '切換年月' })
  await dialog.getByLabel('年份').fill('2024')
  await dialog.getByLabel('月份', { exact: true }).selectOption('2')
  await dialog.getByRole('button', { name: '確定' }).click()
  await expect(page.getByRole('button', { name: '切換年月' })).toContainText('2024 年 2 月')
  await expect(page.getByRole('button', { name: '2024-02-29', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.getByRole('button', { name: '切換年月' }).click()
  await dialog.getByLabel('年份').fill('2025')
  await dialog.getByRole('button', { name: '關閉' }).click()
  await expect(page.getByRole('button', { name: '切換年月' })).toContainText('2024 年 2 月')
  await page.getByRole('button', { name: '今日', exact: true }).click()
  await expect(page.getByRole('button', { name: '2026-11-24', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test('compact calendar and records stay aligned on narrow phones', async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 740 })
  const calendar = page.getByRole('region', { name: '訓練日曆' })
  expect((await calendar.boundingBox())!.height).toBeLessThan(280)
  await expect(page.getByRole('button', { name: /展開紀錄|收回紀錄/ })).toHaveCount(0)
  const progress = (await page.locator('.records-summary-actions .progress').boundingBox())!
  const menu = (await page.getByRole('button', { name: '當日選單', exact: true }).boundingBox())!
  expect(progress.x + progress.width).toBeLessThanOrEqual(menu.x)
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: '快速紀錄' }).click()
    await page.getByRole('dialog').getByLabel('重量(kg)', { exact: true }).fill('10')
    await page.getByRole('dialog').getByRole('button', { name: '儲存', exact: true }).click()
  }
  await page.getByRole('button', { name: '關閉提示' }).click()
  const cards = page.getByTestId('workout-card')
  const geometry = await cards.first().evaluate((el) => {
    const box = (selector: string) => el.querySelector(selector)!.getBoundingClientRect()
    return {
      completion: box('.completion-toggle').left,
      details: box('.workout-details').left,
      category: box('.category-label').top,
      title: box('h3').top,
    }
  })
  expect(Math.abs(geometry.completion - geometry.details)).toBeLessThan(1)
  expect(Math.abs(geometry.category - geometry.title)).toBeLessThan(8)
  const first = (await cards.nth(0).boundingBox())!
  const second = (await cards.nth(1).boundingBox())!
  expect(second.y - first.y - first.height).toBeCloseTo(8, 0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
  await page.screenshot({ path: info.outputPath('compact-calendar.png'), fullPage: true })
})

test('recorded body parts replace today label and deduplicate per selected date', async ({
  page,
}) => {
  for (const category of ['胸', '肩', '背', '胸']) {
    await page.getByRole('button', { name: '快速紀錄' }).click()
    await page.getByRole('dialog').getByLabel('重量(kg)', { exact: true }).fill('10')
    const dialog = page.getByRole('dialog', { name: '新增紀錄' })
    await dialog
      .getByRole('group', { name: '分類', exact: true })
      .getByRole('button', { name: category, exact: true })
      .click()
    await dialog.getByRole('button', { name: '儲存', exact: true }).click()
  }
  const parts = page.getByRole('group', { name: '紀錄部位' })
  await expect(parts.locator('.day-part')).toHaveText(['胸', '肩', '背'])
  await expect(page.getByText('・今日', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: '啞鈴肩推選單' }).click()
  await page.getByRole('button', { name: '刪除', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: '刪除', exact: true }).click()
  await expect(parts.locator('.day-part')).toHaveText(['胸', '背'])
  await page.getByRole('button', { name: '2026-11-25', exact: true }).click()
  await expect(parts).toHaveCount(0)
  await page.getByRole('button', { name: '2026-11-24', exact: true }).click()
  await expect(parts.locator('.day-part')).toHaveText(['胸', '背'])
})
