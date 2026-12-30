import { chromium } from 'playwright-core'
const at = process.env.URL ?? 'http://localhost:5173', browser = await chromium.launch({ executablePath: process.env.CHROME })
const page = await browser.newPage({ viewport: { width: 512, height: 512 } })
for (const [name, size, scale] of [['icon-192', 192, 1], ['icon-512', 512, 1], ['icon-maskable-512', 512, 0.78], ['apple-touch-icon', 180, 1]]) {
  await page.goto(`${at}/icon.html?size=${size}&scale=${scale}`); await page.waitForFunction(() => document.title === 'ready')
  await page.locator('canvas').screenshot({ path: `public/icons/${name}.png` })
}
await browser.close()
