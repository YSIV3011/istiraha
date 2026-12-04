// @vitest-environment node
import { beforeEach, expect, it } from 'vitest'
import { makeDb, type TestDb } from './pglite'

const five = JSON.stringify(['الكابتن', 'الدكتور', 'المهندس', 'الشيف', 'الحكم'].map(name => ({ name, emoji: '🙂' })))
let t: TestDb
let code: string
let memberIds: string[]
let phone: string

beforeEach(async () => {
  t = await makeDb()
  await t.as(t.newUid())
  code = await t.rpc<string>('setup_group', [five])
  memberIds = (await t.db.query<{ id: string }>(`select id from public.list_join_members($1)`, [code])).rows.map(r => r.id)
  phone = t.newUid()
  await t.as(phone)
  expect(await t.rpc('claim_member', [code, memberIds[0], '1234'])).toBe('ok')
}, 60_000)

const subs = async () => {
  await t.as(null)
  const rows = (await t.db.query<{ endpoint: string; member_id: string }>(`select endpoint, member_id from public.push_subscriptions`)).rows
  await t.as(phone)
  return rows
}

it('saves a subscription for the current member; members cannot read subscriptions', async () => {
  await t.rpc('save_push_subscription', ['https://push.example/abc', 'p256', 'auth'])
  expect(await subs()).toEqual([{ endpoint: 'https://push.example/abc', member_id: memberIds[0] }])
  await expect(t.db.query(`select * from public.push_subscriptions`)).rejects.toThrow(/permission denied/)
  await expect(t.rpc('save_push_subscription', ['http://insecure', 'p', 'a'])).rejects.toThrow()
})

it('the same phone joining as someone else moves its subscription; signing out removes it', async () => {
  await t.rpc('save_push_subscription', ['https://push.example/abc', 'p256', 'auth'])
  await t.rpc('release_device')
  expect(await subs()).toEqual([])
  expect(await t.rpc('claim_member', [code, memberIds[1], '1234'])).toBe('ok')
  await t.rpc('save_push_subscription', ['https://push.example/abc', 'p256', 'auth'])
  expect(await subs()).toEqual([{ endpoint: 'https://push.example/abc', member_id: memberIds[1] }])
})

it('mutes are per member and per kind, and each member reads only their own', async () => {
  await t.rpc('set_notification_pref', ['expense', false])
  await t.rpc('set_notification_pref', ['expense', true])
  await t.rpc('set_notification_pref', ['vote', false])
  const mine = (await t.db.query<{ kind: string; enabled: boolean }>(`select kind, enabled from public.notification_prefs order by kind`)).rows
  expect(mine).toEqual([{ kind: 'expense', enabled: true }, { kind: 'vote', enabled: false }])
  await expect(t.rpc('set_notification_pref', ['spam', false])).rejects.toThrow()
  const other = t.newUid()
  await t.as(other)
  expect(await t.rpc('claim_member', [code, memberIds[2], '1234'])).toBe('ok')
  expect((await t.db.query(`select * from public.notification_prefs`)).rows).toHaveLength(0)
})
