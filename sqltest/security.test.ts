// @vitest-environment node
import { expect, it } from 'vitest'
import { makeDb } from './pglite'

const HELPERS = [
  `public.log_activity('expense', gen_random_uuid(), 'delete', '{"items":"x"}'::jsonb, null)`,
  `public.expense_snapshot(gen_random_uuid())`,
  `public.stock_snapshot(gen_random_uuid())`,
  `public.order_snapshot(gen_random_uuid())`,
  `public.order_expense_items(gen_random_uuid())`,
  `public.vote_status(gen_random_uuid())`,
]

it('internal helper functions cannot be called through the API, signed in or not', async () => {
  const t = await makeDb()
  for (const role of ['anon', 'authenticated']) {
    for (const call of HELPERS) {
      await t.as(null)
      if (role === 'authenticated') await t.as(t.newUid())
      else await t.db.exec('set role anon')
      await expect(t.db.query(`select ${call}`), `${role}: ${call}`).rejects.toThrow(/permission denied/)
    }
  }
}, 60_000)

it('locked tables refuse members outright', async () => {
  const t = await makeDb()
  await t.as(t.newUid())
  for (const table of ['member_secrets', 'push_subscriptions', 'report_pushes']) {
    await expect(t.db.query(`select * from public.${table}`), table).rejects.toThrow(/permission denied/)
  }
}, 60_000)

it('the server role (tick, send-push) can read members and work out a vote status', async () => {
  const t = await makeDb()
  await t.db.exec('set role service_role')
  await expect(t.db.query(`select id from public.members`)).resolves.toBeTruthy()
  await expect(t.db.query(`select month from public.report_pushes`)).resolves.toBeTruthy()
  await expect(t.db.query(`select public.vote_status(gen_random_uuid())`)).resolves.toBeTruthy()
}, 60_000)
