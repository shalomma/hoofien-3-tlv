import { expect } from '@playwright/test'
import { test, button, canvasDigest, designs, rendered, frames, newCopy } from './helpers'

const paths = {
  lower: 'apt.jpeg', upper: 'apt.jpeg', living: 'floor-1-window.jpeg', kitchen: 'floor-1-kitchen.jpeg',
  bedroom: 'floor-2-parents.jpeg', room1: 'floor-2-room-2.jpeg', room2: 'floor-2-room-1.jpeg',
}
for (const mobile of [false, true]) {
  test.describe(mobile ? 'mobile viewer' : 'desktop viewer', () => {
    test.use(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } : {})
    test('all presets, references, viewer settings and Walk', async ({ page }, info) => {
      for (const [route, file] of Object.entries(paths)) {
        await page.goto('/#' + route)
        await expect(page.locator('[data-view=' + route + ']')).toHaveAttribute('aria-pressed', 'true')
        await rendered(page)
        await page.screenshot({ path: info.outputPath(route + '.png') })
        await button(page, file === 'apt.jpeg' ? 'View plan' : 'View photo').click()
        await expect(page.locator('#photo')).toBeVisible()
        await expect(page.locator('#photo')).toHaveAttribute('src', '/assets/images/' + file)
        await button(page, 'Back to 3D').click()
      }
      await page.goto('/#unknown-view')
      await expect(page.locator('[data-view=lower]')).toHaveAttribute('aria-pressed', 'true')
      if (mobile) {
        await button(page, 'Expand view').tap()
        await expect(button(page, 'Restore view')).toBeVisible()
        await button(page, 'Restore view').tap()
        await button(page, 'Rooms').tap()
        await page.locator('[data-view=living]').tap()
        await button(page, 'Customize').tap()
      }
      const furnished = await canvasDigest(page)
      await button(page, 'Furniture').click()
      await expect(button(page, 'Furniture')).toHaveAttribute('aria-pressed', 'false')
      const less = await canvasDigest(page)
      expect(less).not.toEqual(furnished)
      await page.getByLabel('Floor finish').selectOption('2')
      expect(await canvasDigest(page)).not.toEqual(less)
      await button(page, 'Furniture').click()
      if (mobile) await button(page, 'Customize').tap()
      else {
        await button(page, 'Adjust scale').click()
        await page.getByLabel('Living room width in centimetres').fill('440')
        await button(page, 'Apply').click()
        await expect(page.locator('#dims')).toContainText('4.40 m')
      }
      await button(page, 'Walk').click()
      await expect(button(page, 'Drag to move')).toBeVisible()
      const stationary = await canvasDigest(page)
      if (mobile) {
        const cdp = await page.context().newCDPSession(page)
        const rect = (await button(page, 'Drag to move').boundingBox())!
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: rect.x + 50, y: rect.y + 15, id: 1 }] })
        await frames(page)
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      } else {
        await page.keyboard.down('KeyW')
        await frames(page)
        await page.keyboard.up('KeyW')
      }
      expect(await canvasDigest(page)).not.toEqual(stationary)
      await button(page, 'Explore').click()
      await expect(button(page, 'Walk')).toBeVisible()
    })
  })
}

test('hash navigation and switching to Original exit edit mode', async ({ page }) => {
  await page.goto('/#room1')
  await newCopy(page, 'Hash layout')
  await page.evaluate(() => { location.hash = 'kitchen' })
  await expect(page.locator('#spec h2')).toHaveText('Kitchen')
  await expect(designs(page)).toHaveAccessibleName(/Hash layout/)
  await button(page, 'Edit furniture').click()
  await button(page, 'Upper floor').click()
  await designs(page).click()
  await button(page, /^Original/).click()
  await expect(page.locator('#spec h2')).toHaveText('Upper floor')
  await expect(page).toHaveURL(/#upper$/)
})
