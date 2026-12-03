// One-off: render public/icons/icon.svg to PNGs using the locally installed Edge.
import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const svg = readFileSync('public/icons/icon.svg', 'utf8')
const font = pathToFileURL(resolve('node_modules/@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-700-normal.woff2')).href
const browser = await chromium.launch({ channel: 'msedge' })
for (const [name, size, bleed] of [['icon-192.png', 192, false], ['icon-512.png', 512, false], ['apple-touch-icon.png', 180, true]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  const body = bleed ? svg.replace('rx="112"', 'rx="0"') : svg
  await page.setContent(`<style>@font-face{font-family:'IBM Plex Sans Arabic';font-weight:700;src:url(${font})}html,body{margin:0;background:transparent}svg{width:${size}px;height:${size}px;display:block}</style>${body}`)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: `public/icons/${name}`, omitBackground: !bleed })
  await page.close()
}
await browser.close()
console.log('icons written')
