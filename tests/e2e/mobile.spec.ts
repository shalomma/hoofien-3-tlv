import { expect } from '@playwright/test'
import { test, button, designs, inspector, library, item, items, selectItem, newCopy, rendered, canvasDigest, canvas, project, frames } from './helpers'

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true })
const sofaKey = 'lower-sofa'

test('mobile furniture editing, touch cancellation and narrow layouts', async ({ page }, info) => {
  await page.goto('/#lower')
  await rendered(page)
  await newCopy(page, 'Touch layout')
  const cdp = await page.context().newCDPSession(page)
  type Touch = { x: number; y: number; id: number }
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', ...touchPoints: Touch[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  const start = await project(page, { x: 416, z: 445 })
  const tip = { x: start.x, y: start.y, id: 1 }
  const baseline = await library(page)
  const fitted = await canvasDigest(page)

  await touch('touchStart', tip)
  await touch('touchMove', { ...tip, x: tip.x - 18 })
  await expect(button(page, 'Undo')).toBeDisabled()
  expect(await library(page)).toEqual(baseline)

  const second = { x: tip.x - 80, y: tip.y + 120, id: 2 }
  const first = { ...tip, x: tip.x - 18 }
  await touch('touchStart', first, second)
  const near = { ...first, x: first.x + 27, y: first.y - 22 }
  const far = { ...second, x: second.x - 22, y: second.y + 36 }
  await touch('touchMove', near, far)
  await touch('touchEnd', far)
  await touch('touchMove', { ...near, x: near.x - 45 })
  await touch('touchEnd')
  expect(await library(page)).toEqual(baseline)
  await expect(button(page, 'Undo')).toBeDisabled()
  expect(await canvasDigest(page)).not.toEqual(fitted)

  await button(page, 'Fit floor').tap()
  await frames(page)
  await touch('touchStart', tip)
  await touch('touchMove', { ...tip, x: tip.x - 14, y: tip.y - 6 })
  await touch('touchEnd')
  await expect(inspector(page)).toBeVisible()
  const moved = await item(page, sofaKey)
  expect(moved.x).toBeLessThan(427.5)
  await button(page, 'Undo').tap()
  expect((await item(page, sofaKey)).x).toBe(427.5)
  await button(page, 'Redo').tap()
  expect(await item(page, sofaKey)).toEqual(moved)

  await selectItem(page, 'Patterned rug')
  await expect(page.getByRole('complementary', { name: 'Patterned rug' })).toBeVisible()
  const stage = page.locator('#stage')
  const beforeScroll = await canvasDigest(page)
  const sheet = page.locator('.furniture-scroll')
  const scrollRect = (await sheet.boundingBox())!
  const scrollTip = { id: 5, x: scrollRect.x + 32, y: scrollRect.y + scrollRect.height - 20 }
  await touch('touchStart', scrollTip)
  for (const delta of [20, 50, 80, 110]) await touch('touchMove', { ...scrollTip, y: scrollTip.y - delta })
  await touch('touchEnd')
  await expect.poll(() => sheet.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
  expect(await canvasDigest(page)).toEqual(beforeScroll)
  await selectItem(page, 'Linen sofa')
  await inspector(page).getByRole('textbox', { name: 'Width (cm)' }).fill('210')
  await inspector(page).getByRole('textbox', { name: 'Width (cm)' }).press('Enter')
  await button(page, 'Rotate counterclockwise 15 degrees').tap()
  expect((await item(page, sofaKey)).yawDeg).toBe(255)
  await page.screenshot({ path: info.outputPath('mobile-editor.png') })

  await inspector(page).getByRole('button', { name: 'Duplicate' }).tap()
  const duplicate = (await items(page)).at(-1)!
  expect(duplicate.id).not.toBe(sofaKey)
  await inspector(page).getByRole('button', { name: 'Delete', exact: true }).tap()
  expect((await items(page)).some(candidate => candidate.id === duplicate.id)).toBe(false)
  await button(page, 'Undo').tap()
  expect(await item(page, duplicate.id)).toEqual(duplicate)

  await selectItem(page, 'Linen sofa 2')
  await button(page, 'Fit floor').tap()
  await page.setViewportSize({ width: 844, height: 390 })
  await frames(page)
  await expect(stage).toBeVisible()
  expect((await canvas(page).boundingBox())!.height).toBeGreaterThan(180)
  await page.screenshot({ path: info.outputPath('mobile-landscape-editor.png') })
  await page.setViewportSize({ width: 320, height: 568 })
  await frames(page)
  expect(await page.evaluate(() => window.innerWidth)).toBe(320)
  for (const label of ['Add furniture', 'Items', 'Undo', 'Redo', 'Done']) {
    const rect = (await button(page, label).boundingBox())!
    expect(Math.round(rect.width)).toBeGreaterThanOrEqual(44)
    expect(Math.round(rect.x + rect.width)).toBeLessThanOrEqual(320)
    expect(Math.round(rect.height)).toBeGreaterThanOrEqual(44)
  }
  await button(page, 'Done').tap()
  await page.reload()
  await expect(designs(page)).toHaveAccessibleName(/Touch layout/)
  expect(await item(page, duplicate.id)).toEqual(duplicate)
})
