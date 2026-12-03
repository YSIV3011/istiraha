import { createMemoryRepo } from './memoryRepo'

const five = ['الكابتن', 'الدكتور', 'المهندس', 'الشيف', 'الحكم'].map((name, i) => ({ name, emoji: ['😎', '🩺', '🛠️', '🍳', '🧑‍⚖️'][i] }))

it('setup → join with a new PIN', async () => {
  const r = createMemoryRepo({ seed: 'empty' })
  expect(await r.groupStatus()).toBe('empty')
  const { inviteCode } = await r.setupGroup(five)
  expect(inviteCode).toMatch(/^[A-HJ-NP-Z2-9]{6}$/)
  expect(await r.groupStatus()).toBe('ready')
  await expect(r.setupGroup(five)).rejects.toThrow('already_setup')
  expect(await r.listJoinMembers('WRONG1')).toBeNull()
  const list = (await r.listJoinMembers(` ${inviteCode.toLowerCase()} `))!
  expect(list).toHaveLength(5)
  expect(list[0]).toMatchObject({ name: 'الكابتن', hasPin: false })
  expect(await r.currentMemberId()).toBeNull()
  expect(await r.claimMember(inviteCode, list[0].id, '1234')).toBe('ok')
  expect(await r.currentMemberId()).toBe(list[0].id)
  expect((await r.listJoinMembers(inviteCode))![0].hasPin).toBe(true)
})

it('setup needs exactly five', async () => {
  const r = createMemoryRepo({ seed: 'empty' })
  await expect(r.setupGroup(five.slice(0, 4))).rejects.toThrow('need_five')
})

it('a bad code cannot claim', async () => {
  const r = createMemoryRepo({ seed: 'empty' })
  await r.setupGroup(five)
  const m = (await r.members())[0]
  expect(await r.claimMember('ZZZZZZ', m.id, '1234')).toBe('bad_code')
})

it('locks after 5 wrong PINs for 15 minutes', async () => {
  let now = new Date('2026-12-03T20:00:00Z')
  const r = createMemoryRepo({ seed: 'empty', now: () => now })
  const { inviteCode } = await r.setupGroup(five)
  const m = (await r.members())[1]
  expect(await r.claimMember(inviteCode, m.id, '4321')).toBe('ok') // sets the PIN
  await r.signOut()
  for (let i = 0; i < 5; i++) expect(await r.claimMember(inviteCode, m.id, '0000')).toBe('bad_pin')
  expect(await r.claimMember(inviteCode, m.id, '4321')).toBe('locked')
  now = new Date('2026-12-03T20:15:01Z')
  expect(await r.claimMember(inviteCode, m.id, '4321')).toBe('ok')
})

it('a new PIN must be 4 digits', async () => {
  const r = createMemoryRepo({ seed: 'empty' })
  const { inviteCode } = await r.setupGroup(five)
  const m = (await r.members())[0]
  expect(await r.claimMember(inviteCode, m.id, '12a4')).toBe('bad_pin')
})

it('demo seed is ready and signed in', async () => {
  const r = createMemoryRepo({ seed: 'demo' })
  expect(await r.groupStatus()).toBe('ready')
  expect(await r.members()).toHaveLength(5)
  expect(await r.currentMemberId()).toBe((await r.members())[0].id)
})

it('updateMe changes only my emoji and STC number, and notifies subscribers', async () => {
  const r = createMemoryRepo({ seed: 'demo' })
  const seen: string[] = []
  const off = r.subscribe(t => seen.push(t))
  await r.updateMe({ emoji: '🔥', stcPhone: '0551234567' })
  const me = (await r.members())[0]
  expect(me).toMatchObject({ emoji: '🔥', stcPhone: '0551234567' })
  expect(seen).toContain('members')
  off()
})

it('notify is recorded', async () => {
  const r = createMemoryRepo({ seed: 'demo' })
  await r.notify('expense', 'x1')
  expect(r.notified).toEqual([{ kind: 'expense', id: 'x1' }])
})
