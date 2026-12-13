import { expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { STORAGE_KEY } from '../../src/storage/local'
import { test, button, designs, library } from './helpers'

test('preserves corrupt raw storage, retries quota failures and pauses writes across tabs', async ({ page, context }) => {
  const corrupt = '{"version":100,"saved":"keep this"}'
  await page.addInitScript(({ key, corrupt }) => {
    if (!sessionStorage.getItem('did-test-injection')) {
      sessionStorage.setItem('did-test-injection', 'yes')
      if (localStorage.getItem(key) === null) localStorage.setItem(key, corrupt)
    }
  }, { key: STORAGE_KEY, corrupt })
  await page.goto('/#lower')
  await expect(button(page, 'Saved data needs attention')).toBeVisible()
  await button(page, 'Saved data needs attention').click()
  const raw = page.waitForEvent('download')
  await button(page, 'Download raw data').click()
  expect(await readFile((await (await raw).path())!, 'utf8')).toBe(corrupt)
  await button(page, 'Reset saved data').click()
  await button(page, 'Cancel').click()
  expect(await page.evaluate(key => localStorage.getItem(key), STORAGE_KEY)).toBe(corrupt)
  await button(page, 'Reset saved data').click()
  await button(page, 'Reset saved data').click()
  expect((await library(page))?.designs).toEqual([])

  await page.evaluate(key => {
    const set = Storage.prototype.setItem
    Object.defineProperty(window, 'allowSaves', { value: () => { Storage.prototype.setItem = set } })
    Storage.prototype.setItem = function (name, value) {
      if (name === key) throw new DOMException('Storage full', 'QuotaExceededError')
      return set.call(this, name, value)
    }
  }, STORAGE_KEY)
  await button(page, 'New design').click()
  await page.getByLabel('Design name').fill('Retry layout')
  await button(page, 'Create copy').click()
  await button(page, 'Unsaved changes').click()
  expect((await library(page))?.designs).toEqual([])
  await page.evaluate(() => Reflect.get(window, 'allowSaves')())
  await button(page, 'Retry').click()
  await expect(page.getByRole('status').filter({ hasText: 'Saved on this device' })).toBeVisible()
  const saved = (await library(page))!
  expect(saved.designs[0].name).toBe('Retry layout')
  await button(page, 'Close').click()

  const other = await context.newPage()
  try {
    await other.goto('/404.html')
    await other.evaluate(key => {
      const saved = JSON.parse(localStorage.getItem(key)!)
      saved.widthCm = 440
      localStorage.setItem(key, JSON.stringify(saved))
    }, STORAGE_KEY)
    await expect(button(page, 'Storage changed in another tab')).toBeVisible()
    await designs(page).click()
    await page.getByRole('group', { name: 'Actions for Retry layout' }).getByRole('button', { name: 'Rename' }).click()
    await page.getByLabel('Design name').fill('Same tab')
    await button(page, 'Save name').click()
    expect((await library(page))?.designs[0].name).toBe('Retry layout')
    await button(page, 'Overwrite saved data').click()
    await button(page, 'Overwrite saved data').click()
    expect((await library(page))?.designs[0].name).toBe('Same tab')
  } finally {
    await other.close()
  }
})
