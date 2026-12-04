import { expect, test } from '@playwright/test'
import { receiptPng, zatcaText } from './fixtures/receipts'

async function openNewExpense(page: import('@playwright/test').Page) {
  await page.goto('/istiraha/#/')
  await page.getByText('رصيدك').waitFor()
  await page.getByRole('button', { name: 'مصروف جديد' }).click()
  return page.getByRole('dialog', { name: 'مصروف جديد' })
}

test('a ZATCA receipt photo fills the amount, the shop and the date, and the photo is kept', async ({ page }) => {
  const sheet = await openNewExpense(page)
  await expect(sheet.getByRole('button', { name: 'صوّر الفاتورة' })).toBeVisible()
  await sheet.locator('input[type=file]').setInputFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: await receiptPng(zatcaText()) })
  await expect(page.getByText('قريت الفاتورة من الباركود ✅')).toBeVisible()
  await expect(sheet.getByLabel('المبلغ')).toHaveValue('115')
  await expect(sheet.getByLabel('وش اشتريت؟')).toHaveValue('مطعم البيك')
  await expect(sheet.getByText('الفاتورة مرفقة')).toBeVisible()
  await sheet.getByRole('button', { name: 'احفظ' }).click()
  await expect(sheet).toBeHidden()

  await page.goto('/istiraha/#/expenses')
  await page.getByRole('link', { name: /مطعم البيك/ }).first().click()
  await expect(page.getByRole('img', { name: 'صورة الفاتورة' })).toBeVisible()
  await expect(page.getByText(/3 ديسمبر/).first()).toBeVisible()
})

test('a QR that is not a tax invoice says so and leaves the amount alone', async ({ page }) => {
  const sheet = await openNewExpense(page)
  await sheet.locator('input[type=file]').setInputFiles({ name: 'menu.png', mimeType: 'image/png', buffer: await receiptPng('https://menu.example.com') })
  await expect(page.getByText(/مو فاتورة ضريبية/)).toBeVisible()
  await expect(sheet.getByLabel('المبلغ')).toHaveValue('')
})
