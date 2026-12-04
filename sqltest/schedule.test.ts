// @vitest-environment node
import { expect, it } from 'vitest'
import { makeDb } from './pglite'

it('report_pushes holds one row per month and members cannot touch it', async () => {
  const t = await makeDb()
  await t.as(null)
  await t.db.query(`insert into public.report_pushes (month) values ('2026-11')`)
  await expect(t.db.query(`insert into public.report_pushes (month) values ('2026-11')`)).rejects.toThrow()
  await expect(t.db.query(`insert into public.report_pushes (month) values ('2026-13')`)).rejects.toThrow()
  await t.as(t.newUid())
  await expect(t.db.query(`select * from public.report_pushes`)).rejects.toThrow(/permission denied/)
}, 60_000)
