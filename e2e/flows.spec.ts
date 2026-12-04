import { expect, test, type Page } from '@playwright/test'

/** Acts as another demo member through the dev-only window.__demoRepo, then switches back to me. */
async function castAs(page: Page, memberIndex: number, voteTitle: string, choice: boolean) {
  await page.evaluate(async ([i, title, yes]) => {
    type R = { state: { meId: string; members: { id: string }[]; votes: { id: string; title: string }[] }; castBallot(id: string, c: boolean): Promise<void> }
    const repo = (globalThis as unknown as { __demoRepo: R }).__demoRepo
    const me = repo.state.meId
    repo.state.meId = repo.state.members[i as number].id
    try { await repo.castBallot(repo.state.votes.find(v => v.title === title)!.id, yes as boolean) } finally { repo.state.meId = me }
  }, [memberIndex, voteTitle, choice] as const)
}

function trackErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(String(e)))
  return errors
}

test('ice runs out, then I buy it: it leaves the shopping list and the expense is logged', async ({ page }) => {
  const errors = trackErrors(page)
  await page.goto('/istiraha/#/stock')
  await page.getByRole('button', { name: 'ثلج: متوفر' }).click()
  await page.getByRole('button', { name: 'ثلج: قليل' }).click()
  await expect(page.getByRole('button', { name: 'ثلج: خلص' })).toBeVisible()
  await expect(page.getByRole('list', { name: 'الناقص' })).toContainText('ثلج')

  await page.getByRole('button', { name: 'اشتريتها' }).click()
  const sheet = page.getByRole('dialog', { name: 'وش اشتريت؟' })
  await expect(sheet.getByRole('checkbox', { name: /ثلج/ })).toBeChecked()
  await sheet.getByLabel('المبلغ').fill('12')
  await sheet.getByRole('button', { name: 'سجّلها' }).click()
  await expect(sheet).toBeHidden()
  await expect(page.getByRole('button', { name: 'ثلج: متوفر' })).toBeVisible()

  await page.goto('/istiraha/#/expenses')
  await expect(page.getByRole('link', { name: /ثلج/ }).first()).toContainText('12.00')
  expect(errors).toEqual([])
})

test('a vote gets three yeses, is approved, and the purchase is logged against it', async ({ page }) => {
  const errors = trackErrors(page)
  await page.goto('/istiraha/#/votes')
  await page.getByRole('button', { name: 'اطلب تصويت' }).click()
  const sheet = page.getByRole('dialog', { name: 'اطلب تصويت' })
  await sheet.getByLabel('وش تبي تشتري؟').fill('مكيف جديد')
  await sheet.getByLabel('كم تقريباً؟').fill('1200')
  await sheet.getByLabel('ليش؟').fill('الحر')
  await sheet.getByRole('button', { name: 'أرسل للشباب' }).click()
  await expect(sheet).toBeHidden()

  const card = page.getByRole('article', { name: 'مكيف جديد' })
  await expect(card.getByRole('button', { name: 'موافق' })).toHaveAttribute('aria-pressed', 'true')
  await castAs(page, 1, 'مكيف جديد', true)
  await castAs(page, 2, 'مكيف جديد', true)
  await card.getByRole('button', { name: 'سجّل الشراء' }).click()

  const form = page.getByRole('dialog', { name: 'مصروف جديد' })
  await expect(form.getByLabel('المبلغ')).toHaveValue('1200')
  await form.getByRole('button', { name: 'احفظ' }).click()
  await expect(form).toBeHidden()
  await expect(card.getByRole('button', { name: 'سجّل الشراء' })).toBeHidden()

  await page.goto('/istiraha/#/expenses')
  await expect(page.getByRole('link', { name: /مكيف جديد/ }).first()).toContainText('1,200.00')
  expect(errors).toEqual([])
})

test('a group order: I start it, add my item, close it with delivery, and it becomes an expense', async ({ page }) => {
  const errors = trackErrors(page)
  await page.goto('/istiraha/#/orders')
  await page.getByRole('button', { name: /ابدأ طلب جماعي/ }).click()
  const start = page.getByRole('dialog', { name: 'طلب جماعي جديد' })
  await start.getByLabel('من وين؟').fill('البيك')
  await start.getByRole('button', { name: 'ابدأ الطلب' }).click()
  await expect(page.getByRole('heading', { name: 'البيك' })).toBeVisible()

  const add = page.getByRole('form', { name: 'ضيف طلبك' })
  await add.getByLabel('وش طلبت؟').fill('مسحب')
  await add.getByLabel('السعر').fill('20')
  await add.getByRole('button', { name: 'أضف' }).click()
  await expect(page.getByText('مسحب')).toBeVisible()

  await page.getByRole('button', { name: 'سكّر الطلب' }).click()
  const close = page.getByRole('dialog', { name: 'سكّر الطلب' })
  await close.getByLabel('التوصيل والخدمة').fill('5')
  await close.getByRole('button', { name: 'سجّلها' }).click()
  await expect(close).toBeHidden()

  await page.goto('/istiraha/#/expenses')
  await expect(page.getByRole('link', { name: /طلب البيك/ }).first()).toContainText('25.00')
  expect(errors).toEqual([])
})
