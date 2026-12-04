// @vitest-environment node
import { beforeEach, expect, it } from 'vitest'
import { makeDb, type TestDb } from './pglite'

const five = JSON.stringify(['الكابتن', 'الدكتور', 'المهندس', 'الشيف', 'الحكم'].map(name => ({ name, emoji: '🙂' })))
let t: TestDb
let memberIds: string[]
const uids: string[] = []

beforeEach(async () => {
  t = await makeDb()
  await t.as(t.newUid())
  const code = await t.rpc<string>('setup_group', [five])
  memberIds = (await t.db.query<{ id: string }>(`select id from public.list_join_members($1)`, [code])).rows.map(r => r.id)
  uids.length = 0
  for (let i = 0; i < 2; i++) {
    uids.push(t.newUid())
    await t.as(uids[i])
    expect(await t.rpc('claim_member', [code, memberIds[i], '1234'])).toBe('ok')
  }
  await t.as(uids[0])
}, 60_000)

async function asDoctor<T>(fn: () => Promise<T>): Promise<T> {
  await t.as(uids[1])
  try { return await fn() } finally { await t.as(uids[0]) }
}

const one = async <T>(sql: string, args: unknown[] = []) => (await t.db.query<T>(sql, args)).rows[0]

it('promoting an idea creates one outing linked both ways, and it cannot be promoted twice', async () => {
  const idea = await t.rpc<string>('add_idea', [JSON.stringify({ title: 'كارتينج', placeUrl: 'javascript:alert(1)', roughCostH: 8000 })])
  await asDoctor(() => t.rpc('toggle_idea_vote', [idea]))
  const outing = await t.rpc<string>('promote_idea', [idea, '2026-12-05T17:30:00Z'])
  expect(await one(`select title, place_url, idea_id, starts_at = '2026-12-05T17:30:00Z'::timestamptz as on_time from public.outings where id = $1`, [outing]))
    .toEqual({ title: 'كارتينج', place_url: null, idea_id: idea, on_time: true })
  expect(await one(`select outing_id from public.ideas where id = $1`, [idea])).toEqual({ outing_id: outing })
  await expect(t.rpc('promote_idea', [idea, '2026-12-06T17:30:00Z'])).rejects.toThrow('promoted')
  await expect(t.rpc('toggle_idea_vote', [idea])).rejects.toThrow('promoted')
})

it('an upvote toggles, and an RSVP is one answer per member that can change', async () => {
  const idea = await t.rpc<string>('add_idea', [JSON.stringify({ title: 'مخيم', placeUrl: null, roughCostH: null })])
  await t.rpc('toggle_idea_vote', [idea])
  expect(await one(`select count(*)::int as n from public.idea_votes`)).toEqual({ n: 1 })
  await t.rpc('toggle_idea_vote', [idea])
  expect(await one(`select count(*)::int as n from public.idea_votes`)).toEqual({ n: 0 })

  const night = await t.rpc<string>('save_night', [JSON.stringify({ startsAt: '2026-12-04T18:00:00Z', food: 'كبسة', orderId: null, watchItemId: null, notes: '' })])
  await t.rpc('set_rsvp', ['night', night, 'maybe'])
  await t.rpc('set_rsvp', ['night', night, 'in'])
  expect((await t.db.query(`select member_id, answer from public.rsvps`)).rows).toEqual([{ member_id: memberIds[0], answer: 'in' }])
  await expect(t.rpc('set_rsvp', ['outing', night, 'in'])).rejects.toThrow('not_found')
  await expect(t.rpc('set_rsvp', ['night', night, 'yes'])).rejects.toThrow('bad_answer')
})

it('moving a night-in re-arms its reminders; keeping the time does not', async () => {
  const night = await t.rpc<string>('save_night', [JSON.stringify({ startsAt: '2026-12-04T18:00:00Z', food: '', orderId: null, watchItemId: null, notes: '' })])
  await t.as(null)
  await t.db.query(`update public.nights set reminded_eve = true, reminded_2h = true`)
  await t.as(uids[0])
  await t.rpc('save_night', [JSON.stringify({ id: night, startsAt: '2026-12-04T18:00:00Z', food: 'شواء', orderId: null, watchItemId: null, notes: '' })])
  expect(await one(`select reminded_eve, reminded_2h from public.nights`)).toEqual({ reminded_eve: true, reminded_2h: true })
  await t.rpc('save_night', [JSON.stringify({ id: night, startsAt: '2026-12-05T18:00:00Z', food: 'شواء', orderId: null, watchItemId: null, notes: '' })])
  expect(await one(`select reminded_eve, reminded_2h from public.nights`)).toEqual({ reminded_eve: false, reminded_2h: false })
  await expect(t.rpc('save_night', [JSON.stringify({ startsAt: 'بكرة', food: '', notes: '' })])).rejects.toThrow('bad_time')
})

it('a place is rated only after we tried it, one rating per member', async () => {
  const place = await t.rpc<string>('save_place', [JSON.stringify({ name: 'كافيه الزاوية', kind: 'cafe', mapsUrl: 'https://maps.app.goo.gl/x', note: '' })])
  await expect(t.rpc('rate_place', [place, 4, 'حلو'])).rejects.toThrow('not_visited')
  await t.rpc('mark_visited', [place])
  await t.rpc('rate_place', [place, 4, 'حلو'])
  await t.rpc('rate_place', [place, 5, 'أحلى'])
  await asDoctor(() => t.rpc('rate_place', [place, 2, '']))
  expect((await t.db.query(`select stars, review from public.place_ratings order by stars`)).rows).toEqual([{ stars: 2, review: '' }, { stars: 5, review: 'أحلى' }])
  await expect(t.rpc('rate_place', [place, 6, ''])).rejects.toThrow('bad_stars')
  await expect(t.rpc('save_place', [JSON.stringify({ name: 'x', kind: 'bar', mapsUrl: null, note: '' })])).rejects.toThrow('bad_kind')
})

it('plans are hidden from someone who is not a member', async () => {
  await t.rpc('add_idea', [JSON.stringify({ title: 'بحر', placeUrl: null, roughCostH: null })])
  await t.as(t.newUid())
  expect((await t.db.query(`select * from public.ideas`)).rows).toEqual([])
  await expect(t.rpc('add_idea', [JSON.stringify({ title: 'بر', placeUrl: null, roughCostH: null })])).rejects.toThrow()
})
