import { test, expect } from '@playwright/test'

test('the doctor pays, I settle up, my balance reads zero', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(String(e)))
  await page.goto('/istiraha/')

  // Add an expense the doctor paid, split equally between everyone (nobody set attendance → all five).
  await page.getByRole('button', { name: 'مصروف جديد' }).click()
  const form = page.getByRole('dialog', { name: 'مصروف جديد' })
  await form.getByLabel('المبلغ').fill('100')
  await form.getByLabel('وش اشتريت؟').fill('عشا')
  await form.getByRole('group', { name: 'مين دفع؟' }).getByRole('button', { name: /الدكتور/ }).click()
  await form.getByRole('button', { name: 'احفظ' }).click()
  await expect(form).toBeHidden()

  // The dashboard says I owe 20.
  const card = page.getByRole('link', { name: /رصيدك/ })
  await expect(card).toContainText('عليك')
  await expect(card).toContainText('20.00')

  // Settle up.
  await card.click()
  await page.getByRole('listitem').filter({ hasText: 'أنت تحوّل لـ الدكتور' }).getByRole('button', { name: 'حوّلت' }).click()
  const sheet = page.getByRole('dialog', { name: 'تحويل لـ الدكتور' })
  await expect(sheet.getByLabel('المبلغ')).toHaveValue('20')
  await sheet.getByRole('button', { name: 'تم التحويل' }).click()
  await expect(sheet).toBeHidden()

  await expect(page.getByRole('region', { name: 'رصيدك' })).toContainText('صافي')
  await page.getByRole('link', { name: '→ الرئيسية' }).click()
  await expect(page.getByRole('link', { name: /رصيدك/ })).toContainText('صافي')
  expect(errors).toEqual([])
})
