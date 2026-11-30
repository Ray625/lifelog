/// <reference lib="dom" />
import { expect, test, type Page } from '@playwright/test'

async function create(page: Page, weight: string, date?: string) {
  await page.getByRole('button', { name: '快速紀錄' }).click()
  const dialog = page.getByRole('dialog', { name: '新增紀錄' })
  if (date) await dialog.getByLabel('日期', { exact: true }).fill(date)
  await dialog.getByLabel('重量(kg)', { exact: true }).fill(weight)
  await dialog.getByRole('button', { name: '儲存', exact: true }).click()
}
async function start(page: Page) {
  await page.getByRole('button', { name: '當日選單', exact: true }).click()
  await page.getByRole('button', { name: '編輯順序', exact: true }).click()
  await expect(page.getByRole('group', { name: '編輯順序', exact: true })).toBeVisible()
}
async function weights(page: Page) {
  return page
    .getByTestId('workout-card')
    .evaluateAll((cards) =>
      cards.map((card) =>
        Number(card.querySelector('.workout-details p')!.textContent!.match(/\d+/)![0]),
      ),
    )
}
async function dragFirstToLast(page: Page) {
  await page.locator('#daily-records-list').evaluate((el) => el.scrollIntoView({ block: 'start' }))
  const cards = page.getByTestId('workout-card')
  const from = (await cards.first().boundingBox())!
  const to = (await cards.last().boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(from.x + from.width / 2 + 10, from.y + from.height / 2 + 10, { steps: 3 })
  await page.mouse.move(to.x + to.width / 2, to.y + to.height * 0.8, { steps: 20 })
  await expect.poll(() => page.locator('.workout--ghost').count()).toBeGreaterThan(0)
  await expect
    .poll(() =>
      page
        .locator('#daily-records-list [data-testid="workout-card"]')
        .evaluateAll((cards) =>
          cards.map((card) =>
            Number(card.querySelector('.workout-details p')!.textContent!.match(/\d+/)![0]),
          ),
        ),
    )
    .toEqual([20, 30, 10])
  await page.mouse.up()
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-24T12:00:00+08:00'))
  await page.goto('/')
  for (const weight of ['10', '20', '30']) await create(page, weight)
})

test('drag order is a draft until saved, persists after reload and keeps other days', async ({
  page,
}) => {
  await create(page, '88', '2026-11-23')
  await page.getByRole('button', { name: '今日', exact: true }).click()
  await start(page)
  await expect(page.getByRole('navigation', { name: '主要導覽' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '快速紀錄' })).toHaveCount(0)
  await page.getByTestId('workout-card').first().click()
  await dragFirstToLast(page)
  await expect.poll(() => weights(page)).toEqual([20, 30, 10])
  await page
    .getByRole('group', { name: '編輯順序' })
    .getByRole('button', { name: '取消', exact: true })
    .click()
  await expect.poll(() => weights(page)).toEqual([10, 20, 30])
  await start(page)
  await dragFirstToLast(page)
  await expect.poll(() => weights(page)).toEqual([20, 30, 10])
  await page
    .getByRole('group', { name: '編輯順序' })
    .getByRole('button', { name: '儲存', exact: true })
    .click()
  await page.reload()
  await expect.poll(() => weights(page)).toEqual([20, 30, 10])
  await page.getByRole('button', { name: '當日選單', exact: true }).click()
  await page.getByRole('button', { name: '複製課表', exact: true }).click()
  await page.getByRole('dialog').getByLabel('日期', { exact: true }).fill('2026-11-25')
  await page.getByRole('dialog').getByRole('button', { name: '複製', exact: true }).click()
  await expect.poll(() => weights(page)).toEqual([20, 30, 10])
  for (const button of await page
    .getByTestId('workout-card')
    .getByRole('button', { name: /^完成 / })
    .all()) {
    await expect(button).toHaveAttribute('aria-pressed', 'false')
  }
  await page.getByRole('button', { name: '2026-11-23', exact: true }).click()
  await expect.poll(() => weights(page)).toEqual([88])
})

test('keyboard sorting preserves draft on storage failure', async ({ page }) => {
  await start(page)
  await page.getByRole('button', { name: '拖曳 啞鈴臥推' }).first().press('ArrowDown')
  await expect.poll(() => weights(page)).toEqual([20, 10, 30])
  await page.evaluate(() => {
    const setItem = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === 'fitness-log:v1') throw new DOMException('Full', 'QuotaExceededError')
      return setItem.call(this, key, value)
    }
  })
  await page
    .getByRole('group', { name: '編輯順序' })
    .getByRole('button', { name: '儲存', exact: true })
    .click()
  await expect(page.getByRole('group', { name: '編輯順序' })).toBeVisible()
  await expect.poll(() => weights(page)).toEqual([20, 10, 30])
  await page
    .getByRole('group', { name: '編輯順序' })
    .getByRole('button', { name: '取消', exact: true })
    .click()
  await expect.poll(() => weights(page)).toEqual([10, 20, 30])
})

test('touch long press drags a record on mobile', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'CDP touch input requires Chromium')
  await start(page)
  await page.locator('#daily-records-list').evaluate((el) => el.scrollIntoView({ block: 'start' }))
  const cards = page.getByTestId('workout-card')
  const from = (await cards.first().boundingBox())!
  const to = (await cards.last().boundingBox())!
  const client = await context.newCDPSession(page)
  const x = from.x + from.width / 2
  const y = from.y + from.height / 2
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  await expect.poll(() => page.locator('.sortable-chosen').count()).toBe(1)
  for (let i = 1; i <= 12; i++) {
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x, y: y + ((to.y + to.height * 0.8 - y) * i) / 12 }],
    })
  }
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect.poll(() => weights(page)).toEqual([20, 30, 10])
})

test('dragging sideways cannot widen or horizontally scroll the page', async ({ page }) => {
  await start(page)
  await page.locator('#daily-records-list').evaluate((el) => el.scrollIntoView({ block: 'start' }))
  const first = (await page.getByTestId('workout-card').first().boundingBox())!
  await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2)
  await page.mouse.down()
  await page.mouse.move(first.x + first.width / 2 + 12, first.y + first.height / 2 + 8, {
    steps: 3,
  })
  await expect.poll(() => page.locator('.workout--ghost').count()).toBe(1)
  for (const x of [page.viewportSize()!.width - 2, 2]) {
    await page.mouse.move(x, first.y + first.height / 2, { steps: 12 })
    await expect
      .poll(() =>
        page.evaluate(() => {
          window.scrollTo({ left: 1000, top: window.scrollY })
          return {
            x: window.scrollX,
            width: document.documentElement.scrollWidth,
            viewport: window.innerWidth,
          }
        }),
      )
      .toEqual({ x: 0, width: page.viewportSize()!.width, viewport: page.viewportSize()!.width })
  }
  await page.mouse.up()
  await page
    .getByRole('group', { name: '編輯順序', exact: true })
    .getByRole('button', { name: '取消', exact: true })
    .click()
})
