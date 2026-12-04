// @vitest-environment node
import { beforeEach, expect, it } from 'vitest'
import { makeDb, type TestDb } from './pglite'

const five = JSON.stringify(['أ', 'ب', 'ج', 'د', 'هـ'].map(name => ({ name, emoji: '🙂' })))
let t: TestDb

beforeEach(async () => {
  t = await makeDb()
  await t.as(t.newUid())
  const code = await t.rpc<string>('setup_group', [five])
  const ids = (await t.db.query<{ id: string }>(`select id from public.list_join_members($1)`, [code])).rows.map(r => r.id)
  await t.as(t.newUid())
  expect(await t.rpc('claim_member', [code, ids[0], '1234'])).toBe('ok')
}, 60_000)

it('members add and remove inside jokes; outsiders can neither read nor add them', async () => {
  const id = await t.rpc<string>('add_inside_joke', ['dashboard', '  نكتة داخلية  '])
  expect((await t.db.query(`select situation, text from public.inside_jokes`)).rows).toEqual([{ situation: 'dashboard', text: 'نكتة داخلية' }])
  await expect(t.rpc('add_inside_joke', ['nope', 'x'])).rejects.toThrow('bad_situation')
  await expect(t.rpc('add_inside_joke', ['dashboard', '   '])).rejects.toThrow('bad_text')
  await t.as(t.newUid())
  expect((await t.db.query(`select * from public.inside_jokes`)).rows).toEqual([])
  await expect(t.rpc('add_inside_joke', ['dashboard', 'x'])).rejects.toThrow()
  await expect(t.rpc('remove_inside_joke', [id])).rejects.toThrow()
})
