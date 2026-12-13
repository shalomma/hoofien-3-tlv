import { expect, test } from '@playwright/test'
import { readdir } from 'node:fs/promises'

const references = ['apt.jpeg', 'floor-1-kitchen.jpeg', 'floor-1-window.jpeg', 'floor-2-parents.jpeg', 'floor-2-room-1.jpeg', 'floor-2-room-2.jpeg']
const brand = ['apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon.svg', 'share-card.jpg']
const originals = ['404.html', '_headers', 'favicon.ico', 'site.webmanifest',
  ...references.map(name => 'assets/images/' + name), ...brand.map(name => 'assets/brand/' + name)]

test('static production or preview artifact contains only published assets', async ({ request }) => {
  const origin = process.env.EXPECTED_ORIGIN ?? 'https://hoofien-3.netlify.app'
  const response = await request.get('/')
  expect(response.ok()).toBe(true)
  const html = await response.text()
  expect(html).toContain('rel="canonical" href="' + origin + '/"')
  expect(html).toContain('property="og:url" content="' + origin + '/"')
  for (const key of ['property="og:image"', 'name="twitter:image"']) {
    expect(html).toContain(key + ' content="' + origin + '/assets/brand/share-card.jpg"')
  }
  const hashed = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+-[\w-]{8}\.(?:js|css))"/g)].map(result => result[1])
  expect(hashed.some(name => name.endsWith('.js'))).toBe(true)
  expect(hashed.some(name => name.endsWith('.css'))).toBe(true)
  const files = (await readdir('dist', { recursive: true, withFileTypes: true }))
    .filter(entry => entry.isFile()).map(entry => entry.parentPath.replace(/^dist\/?/, '') + '/' + entry.name)
    .map(name => name.replace(/^\//, '')).sort()
  expect(files).toEqual(['index.html', ...originals, ...hashed].sort())
  for (const asset of [...originals, ...hashed]) {
    const result = await request.get('/' + asset)
    expect(result.ok(), asset).toBe(true)
    expect(await result.body(), asset).not.toHaveLength(0)
  }
})
