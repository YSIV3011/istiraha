// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { messageFor, recipientsFor, sar, vapidToJwk } from './recipients'

const all = ['a', 'b', 'c', 'd', 'e']
const none = {}

describe('recipientsFor', () => {
  it('expense: the members in the split, minus the actor', () => {
    expect(recipientsFor('expense', { actorId: 'a', allMemberIds: all, shareMemberIds: ['a', 'b', 'c'] }, none)).toEqual(['b', 'c'])
  })

  it('transfer: only the receiver, never the actor', () => {
    expect(recipientsFor('transfer', { actorId: 'a', allMemberIds: all, toId: 'b' }, none)).toEqual(['b'])
    expect(recipientsFor('transfer', { actorId: 'b', allMemberIds: all, toId: 'b' }, none)).toEqual([])
  })

  it('vote: everyone minus the actor; a nudge goes to the non-voters only', () => {
    expect(recipientsFor('vote', { actorId: 'a', allMemberIds: all }, none)).toEqual(['b', 'c', 'd', 'e'])
    expect(recipientsFor('vote', { actorId: null, allMemberIds: all, nonVoterIds: ['c', 'd'] }, none)).toEqual(['c', 'd'])
  })

  it('stock_out: everyone minus the actor', () => {
    expect(recipientsFor('stock_out', { actorId: 'c', allMemberIds: all }, none)).toEqual(['a', 'b', 'd', 'e'])
  })

  it('reminder: everyone minus those who said they are not coming', () => {
    expect(recipientsFor('reminder', { actorId: null, allMemberIds: all, rsvpOutIds: ['b', 'e'] }, none)).toEqual(['a', 'c', 'd'])
  })

  it('report: everyone', () => {
    expect(recipientsFor('report', { actorId: null, allMemberIds: all }, none)).toEqual(all)
  })

  it('muted members are always removed, for that kind only', () => {
    const muted = { b: ['expense' as const], c: ['vote' as const] }
    expect(recipientsFor('expense', { actorId: 'a', allMemberIds: all, shareMemberIds: ['a', 'b', 'c'] }, muted)).toEqual(['c'])
    expect(recipientsFor('report', { actorId: null, allMemberIds: all }, { a: ['report'] })).toEqual(['b', 'c', 'd', 'e'])
  })
})

describe('messageFor', () => {
  it('uses the fixed copy and links to the right screen', () => {
    expect(messageFor({ kind: 'expense', id: 'e1', actor: 'الشيف', title: 'شاورما', shareH: 3000 }))
      .toEqual({ title: 'استراحة', body: 'الشيف سجّل شاورما — عليك 30.00 ر.س', url: '#/expenses/e1', tag: 'expense-e1' })
    expect(messageFor({ kind: 'vote', id: 'v1', actor: 'الدكتور', title: 'مكيف', estH: 240000 }).body)
      .toBe('الدكتور يبي يشتري مكيف (2,400.00 ر.س) — صوّت')
    expect(messageFor({ kind: 'transfer', id: 't1', actor: 'الحكم', amountH: 2050 }))
      .toMatchObject({ body: 'الحكم حوّل لك 20.50 ر.س', url: '#/balances' })
    expect(messageFor({ kind: 'stock_out', id: 's1', item: 'ثلج' }))
      .toMatchObject({ body: 'ثلج خلص! 😱 أحد يشتري', url: '#/stock' })
    expect(messageFor({ kind: 'vote', id: 'v1', actor: 'الدكتور', title: 'مكيف', estH: 240000 }).url).toBe('#/votes')
  })

  it('reminders, vote nudges and the report push', () => {
    // 2026-12-10 21:30 Riyadh
    expect(messageFor({ kind: 'reminder', id: 'n1', what: 'night', title: '', startsAt: '2026-12-10T18:30:00Z', slot: 'eve' }))
      .toEqual({ title: 'استراحة', body: 'بكرة سهرة الاستراحة الساعة 9:30 م — جاي؟', url: '#/plans', tag: 'reminder-n1' })
    expect(messageFor({ kind: 'reminder', id: 'o1', what: 'outing', title: 'بولينج', startsAt: '2026-12-10T09:00:00Z', slot: '2h' }).body)
      .toBe('بعد ساعتين: بولينج الساعة 12:00 م 🕘')
    expect(messageFor({ kind: 'vote_nudge', id: 'v1', title: 'مكيف' }))
      .toEqual({ title: 'استراحة', body: 'باقي صوتك على مكيف — لا تخلّينا معلّقين', url: '#/votes', tag: 'vote-v1' })
    expect(messageFor({ kind: 'report', month: '2026-11' }))
      .toEqual({ title: 'استراحة', body: 'تقرير الفضايح نزل 🔥 شوف مين فاز', url: '#/more/report/2026-11', tag: 'report-2026-11' })
  })

  it('formats halalas like the app', () => {
    expect(sar(123450)).toBe('1,234.50 ر.س')
    expect(sar(5)).toBe('0.05 ر.س')
  })
})

describe('vapidToJwk', () => {
  it('turns web-push base64url keys into P-256 JWKs that WebCrypto accepts', async () => {
    const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair
    const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
    const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey)
    const b64u = (u: Uint8Array) => Buffer.from(u).toString('base64url')
    const out = vapidToJwk(b64u(raw), jwk.d!)
    expect(out.publicKey).toMatchObject({ kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y })
    expect(out.privateKey).toMatchObject({ kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y, d: jwk.d })
    await expect(crypto.subtle.importKey('jwk', out.privateKey, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])).resolves.toBeTruthy()
  })
})
