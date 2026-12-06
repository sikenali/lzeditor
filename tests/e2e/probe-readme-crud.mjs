import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const port = await new Promise((res) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)) }) })
const server = spawn('npx', ['vite', 'preview', '--port', String(port), '--host', '127.0.0.1', '--strictPort'], { cwd: ROOT, stdio: 'ignore' })
for (let i = 0; i < 80; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/`)).ok) break } catch {} await sleep(500) }
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] })

async function openLibrary(page) {
  await page.keyboard.press('Control+n'); await sleep(1200)
  await page.locator('.toolbar-btn', { has: page.locator('.ri-archive-2-line') }).click(); await sleep(700)
}
async function readmeRow(page) {
  return page.locator('.library-tree-item.doc-item', { hasText: 'README' }).first()
}
async function reload(page) {
  await page.reload({ waitUntil: 'networkidle' }); await sleep(900)
}

// A: delete builtin README, reload, ensure gone
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' }); await sleep(1000)
  await openLibrary(page)
  const row = await readmeRow(page)
  await row.hover(); await sleep(200)
  console.log('A delete button count', await row.locator('.tree-delete-btn').count())
  await row.locator('.tree-delete-btn').click(); await sleep(400)
  await page.locator('.ui-modal').getByRole('button', { name: '确认删除' }).click(); await sleep(600)
  console.log('A after delete rows', await page.locator('.library-tree-item.doc-item').allInnerTexts())
  await reload(page)
  await page.locator('.toolbar-btn', { has: page.locator('.ri-archive-2-line') }).click(); await sleep(700)
  console.log('A after reload rows', await page.locator('.library-tree-item.doc-item').allInnerTexts())
  console.log('A catalog', await page.evaluate(() => localStorage.getItem('lzeditor-catalog')))
  await page.close()
}

// B: rename README, reload, ensure persisted; delete then reload ensure gone
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' }); await sleep(1000)
  await openLibrary(page)
  const row = await readmeRow(page)
  await row.hover(); await sleep(200)
  await row.locator('.tree-rename-btn').click(); await sleep(300)
  const input = page.locator('.library-tree-item.doc-item .library-folder-rename-input').first()
  await input.fill('README-test.md'); await input.press('Enter'); await sleep(600)
  console.log('B after rename rows', await page.locator('.library-tree-item.doc-item').allInnerTexts())
  await reload(page)
  await page.locator('.toolbar-btn', { has: page.locator('.ri-archive-2-line') }).click(); await sleep(700)
  console.log('B after reload rows', await page.locator('.library-tree-item.doc-item').allInnerTexts())
  console.log('B catalog', await page.evaluate(() => localStorage.getItem('lzeditor-catalog')))
  const row2 = page.locator('.library-tree-item.doc-item', { hasText: 'README-test.md' }).first()
  await row2.hover(); await sleep(200)
  await row2.locator('.tree-delete-btn').click(); await sleep(400)
  await page.locator('.ui-modal').getByRole('button', { name: '确认删除' }).click(); await sleep(600)
  await reload(page)
  await page.locator('.toolbar-btn', { has: page.locator('.ri-archive-2-line') }).click(); await sleep(700)
  console.log('B after delete reload rows', await page.locator('.library-tree-item.doc-item').allInnerTexts())
  await page.close()
}

await browser.close(); server.kill()
