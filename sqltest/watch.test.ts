// @vitest-environment node
import { beforeEach, expect, it } from 'vitest'
import { makeDb, type TestDb } from './pglite'

const five = JSON.stringify(['الكابتن', 'الدكتور', 'المهندس', 'الشيف', 'الحكم'].map(name => ({ name, emoji: '🙂' })))
let t: TestDb
let memberIds: string[]

beforeEach(async () => {
  t = await makeDb()
  await t.as(t.newUid())
  const code = await t.rpc<string>('setup_group', [five])
  memberIds = (await t.db.query<{ id: string }>(`select id from public.list_join_members($1)`, [code])).rows.map(r => r.id)
  const uid = t.newUid()
  await t.as(uid)
  expect(await t.rpc('claim_member', [code, memberIds[0], '1234'])).toBe('ok')
}, 60_000)

const add = (title: string, kind = 'movie', url: string | null = null) => t.rpc<string>('add_watch_item', [JSON.stringify({ title, kind, url })])

it('votes toggle until the item is watched; ratings need it watched and replace my old one', async () => {
  const id = await add('الدحيح', 'youtube', 'https://youtu.be/dQw4w9WgXcQ')
  await t.rpc('toggle_watch_vote', [id])
  expect((await t.db.query(`select member_id from public.watch_votes`)).rows).toEqual([{ member_id: memberIds[0] }])
  await expect(t.rpc('rate_watch', [id, 4])).rejects.toThrow('not_watched')
  await t.rpc('mark_watched', [id])
  await t.rpc('mark_watched', [id])
  await expect(t.rpc('toggle_watch_vote', [id])).rejects.toThrow('watched')
  await t.rpc('rate_watch', [id, 4])
  await t.rpc('rate_watch', [id, 2])
  expect((await t.db.query(`select stars from public.watch_ratings`)).rows).toEqual([{ stars: 2 }])
  await expect(t.rpc('rate_watch', [id, 0])).rejects.toThrow('bad_stars')
  expect((await t.db.query(`select count(*)::int as n from public.activity_log where entity = 'watch'`)).rows[0]).toEqual({ n: 2 })
})

it('bad input is refused and a night-in can point at an item', async () => {
  await expect(add('', 'movie')).rejects.toThrow('bad_title')
  await expect(add('x', 'podcast')).rejects.toThrow('bad_kind')
  const id = await add('باب الحارة', 'show', 'javascript:alert(1)')
  expect((await t.db.query(`select url from public.watch_items where id = $1`, [id])).rows).toEqual([{ url: null }])
  const night = await t.rpc<string>('save_night', [JSON.stringify({ startsAt: '2026-12-04T18:00:00Z', food: '', orderId: null, watchItemId: id, notes: '' })])
  expect((await t.db.query(`select watch_item_id from public.nights where id = $1`, [night])).rows).toEqual([{ watch_item_id: id }])
})
