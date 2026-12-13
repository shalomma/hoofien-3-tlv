import { createHash } from 'node:crypto'
import { expect, test as base, type Page } from '@playwright/test'
import { FLOOR_END, PLAN_LEFT, PLAN_RIGHT, PLAN_TOP, type Floor, type Point } from '../../src/model/plan'
import type { Item, Library } from '../../src/model/types'
import { STORAGE_KEY } from '../../src/storage/local'

export const test = base.extend({
  page: async ({ page }, use) => {
    const failures: string[] = []
    page.on('pageerror', error => failures.push(error.message))
    page.on('console', message => {
      if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) failures.push(message.text())
    })
    await use(page)
    expect(failures).toEqual([])
  },
})

export const canvas = (page: Page) => page.locator('#stage canvas')
export const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' })
export const designs = (page: Page) => button(page, /^Designs\. Active design /)
export async function canvasPixels(page: Page) {
  await frames(page)
  const bounds = (await canvas(page).boundingBox())!
  const shot = await page.screenshot({ clip: {
    x: Math.floor(bounds.x + bounds.width * .15), y: Math.floor(bounds.y + bounds.height * .15),
    width: Math.floor(bounds.width * .7), height: Math.floor(bounds.height * .7),
  } })
  return page.evaluate(async bytes => {
    const image = new Image()
    image.src = 'data:image/png;base64,' + bytes
    await image.decode()
    const surface = document.createElement('canvas')
    surface.width = 96
    surface.height = 96
    const context = surface.getContext('2d')!
    context.drawImage(image, 0, 0, 96, 96)
    return Array.from(context.getImageData(0, 0, 96, 96).data)
  }, shot.toString('base64'))
}

export function pixelDifference(a: number[], b: number[]) {
  return a.reduce((sum, channel, index) => sum + Math.abs(channel - b[index]), 0) / (a.length * 255)
}

export async function canvasDigest(page: Page) {
  return createHash('sha256').update(Buffer.from(await canvasPixels(page))).digest('hex')
}
export const inspector = (page: Page) => page.locator('.inspector')
export const library = (page: Page): Promise<Library | null> =>
  page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? 'null'), STORAGE_KEY)

export async function items(page: Page): Promise<readonly Item[]> {
  const saved = await library(page)
  return saved?.designs.find(design => design.id === saved.activeId)?.items ?? []
}

export async function item(page: Page, id: string) {
  const found = (await items(page)).find(candidate => candidate.id === id)
  expect(found, id).toBeDefined()
  return found!
}

export async function frames(page: Page) {
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
}

export async function rendered(page: Page, path?: string) {
  await expect(page.locator('.graphics-error')).toHaveCount(0)
  expect(await canvas(page).evaluate(node => {
    const c = node as HTMLCanvasElement
    const gl = c.getContext('webgl2')
    return !!gl && !gl.isContextLost() && c.width > 100 && c.height > 100
  })).toBe(true)
  // Sample the rendered pixels as well as verifying the context.
  const pixels = await canvasPixels(page)
  const unique = new Set<number>()
  for (let i = 0; i < pixels.length; i += 4) unique.add((pixels[i] << 16) + (pixels[i + 1] << 8) + pixels[i + 2])
  expect(unique.size).toBeGreaterThan(180)
  if (path) await page.screenshot({ path })
}

export function newCopy(page: Page, name: string) {
  return (async () => {
    await button(page, 'Edit furniture').click()
    await expect(page.getByRole('dialog', { name: 'Create editable copy' })).toBeVisible()
    await page.getByLabel('Design name').fill(name)
    await button(page, 'Create copy').click()
    await expect(canvas(page)).toHaveAccessibleName(/Overhead furniture plan/)
    await frames(page)
  })()
}

export async function selectItem(page: Page, label: string) {
  if (await button(page, 'Items').getAttribute('aria-pressed') !== 'true') await button(page, 'Items').click()
  await page.getByRole('complementary', { name: 'Items', exact: true }).getByRole('button', { name: label, exact: true }).click()
  await expect(inspector(page)).toBeVisible()
}

export async function project(page: Page, point: Point, floor: Floor = 'lower', zoom = 1, widthCm = 420) {
  const rect = (await canvas(page).boundingBox())!
  const scale = widthCm / 420
  const center = { x: (PLAN_LEFT + PLAN_RIGHT) / 2, z: (PLAN_TOP + FLOOR_END[floor]) / 2 }
  const padX = rect.width / Math.max(rect.width - 70, rect.width * .59)
  const padY = rect.height / Math.max(rect.height - 62, rect.height * .59)
  const span = Math.max((FLOOR_END[floor] - PLAN_TOP) * scale * padY,
    (PLAN_RIGHT - PLAN_LEFT) * scale * padX * rect.height / rect.width)
  const unitsPerPixel = span / rect.height / zoom / scale
  return {
    x: rect.x + rect.width / 2 + (point.x - center.x) / unitsPerPixel,
    y: rect.y + rect.height / 2 + (point.z - center.z) / unitsPerPixel,
    unitsPerPixel,
  }
}

export async function drag(page: Page, at: { x: number; y: number }, dx: number, dy: number) {
  await page.mouse.move(at.x, at.y)
  await page.mouse.down()
  await page.mouse.move(at.x + dx, at.y + dy, { steps: 9 })
  await page.mouse.up()
}
