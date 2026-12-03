import { test, expect } from '@playwright/test'

test('tab bar fits a phone', async ({ page }) => {
  await page.goto('/istiraha/')
  const tabs = page.getByRole('link', { name: /الرئيسية|المصاريف|الأغراض|الطلعات|المزيد/ })
  await expect(tabs).toHaveCount(5)
  for (const t of await tabs.all()) {
    const box = await t.boundingBox()
    expect(box!.height).toBeGreaterThanOrEqual(44)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
