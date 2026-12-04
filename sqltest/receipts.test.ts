// @vitest-environment node
import { beforeEach, expect, it } from 'vitest'
import { makeDb, type TestDb } from './pglite'

const five = JSON.stringify(['الكابتن', 'الدكتور', 'المهندس', 'الشيف', 'الحكم'].map(name => ({ name, emoji: '🙂' })))
let t: TestDb
let member: string

beforeEach(async () => {
  t = await makeDb()
  await t.as(t.newUid())
  const code = await t.rpc<string>('setup_group', [five])
  const ids = (await t.db.query<{ id: string }>(`select id from public.list_join_members($1)`, [code])).rows.map(r => r.id)
  member = t.newUid()
  await t.as(member)
  expect(await t.rpc('claim_member', [code, ids[0], '1234'])).toBe('ok')
}, 60_000)

const put = (name: string, bucket = 'receipts') =>
  t.db.query(`insert into storage.objects (bucket_id, name, owner) values ($1, $2, auth.uid())`, [bucket, name])
const count = async () => Number((await t.db.query<{ n: number }>(`select count(*)::int as n from storage.objects`)).rows[0].n)

it('the receipts bucket is private and takes photos only', async () => {
  await t.as(null)
  const b = (await t.db.query<{ public: boolean; allowed_mime_types: string[] }>(`select public, allowed_mime_types from storage.buckets where id = 'receipts'`)).rows[0]
  expect(b.public).toBe(false)
  expect(b.allowed_mime_types).toEqual(['image/jpeg', 'image/png', 'image/webp'])
})

it('members upload and see receipts; a stranger can do neither', async () => {
  await put('a.jpg')
  expect(await count()).toBe(1)
  await t.as(t.newUid())
  await expect(put('b.jpg')).rejects.toThrow()
  expect(await count()).toBe(0)
})
