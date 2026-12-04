// Runs every 30 minutes (GitHub Actions, .github/workflows/tick.yml). Sends what is due, once:
// event reminders, vote nudges and the monthly report push. Each item is claimed (flag set or row inserted)
// before anything is sent, so a repeated or overlapping call never sends twice. Anyone may call it; it only
// ever sends what is already due. The regular query also keeps the free project from pausing.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { messageFor, recipientsFor, type MessageInput, type NotifyKind, type RecipientContext } from '../_shared/recipients.ts'
import { dueReminders, dueVoteNudges, isReportDue, reportMonthFor, type NudgeVote, type ReminderEvent } from '../_shared/schedule.ts'
import { json, preflight } from '../_shared/http.ts'
import { getSender, type Subscription } from '../_shared/webpush.ts'

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return preflight()
  if (req.method !== 'POST') return json({ error: 'method' }, 405)

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const now = new Date()
  const { data: members, error } = await db.from('members').select('id')
  if (error) return json({ error: 'db', code: error.code ?? null, detail: error.message?.slice(0, 200) ?? null, hint: (error as { hint?: string }).hint ?? null }, 500)
  const allMemberIds = (members ?? []).map(m => m.id as string)

  const { data: prefs } = await db.from('notification_prefs').select('member_id, kind').eq('enabled', false)
  const muted: Record<string, NotifyKind[]> = {}
  for (const p of prefs ?? []) (muted[p.member_id] ??= []).push(p.kind as NotifyKind)

  const sending = getSender()
  const gone: string[] = []
  let sent = 0
  async function push(kind: NotifyKind, ctx: RecipientContext, msg: MessageInput) {
    if (!sending) return
    const sender = await sending
    const to = recipientsFor(kind, ctx, muted)
    if (to.length === 0) return
    const { data: subs } = await db.from('push_subscriptions').select('endpoint, member_id, p256dh, auth').in('member_id', to)
    await Promise.all((subs ?? []).map(async (s: Subscription) => {
      const r = await sender(s, messageFor(msg))
      if (r === 'ok') sent++
      if (r === 'gone') gone.push(s.endpoint)
    }))
  }

  // 1. Reminders: events in the next ~2 days that still owe one.
  const soon = new Date(now.getTime() + 2 * 86_400_000).toISOString()
  const events: (ReminderEvent & { title: string })[] = []
  for (const kind of ['night', 'outing'] as const) {
    const cols = kind === 'night' ? 'id, starts_at, created_at, reminded_eve, reminded_2h' : 'id, title, starts_at, created_at, reminded_eve, reminded_2h'
    const { data } = await db.from(kind === 'night' ? 'nights' : 'outings').select(cols)
      .gt('starts_at', now.toISOString()).lte('starts_at', soon).or('reminded_eve.eq.false,reminded_2h.eq.false')
    for (const r of (data ?? []) as Record<string, unknown>[]) {
      events.push({ kind, id: r.id as string, title: (r.title as string) ?? '', startsAt: r.starts_at as string, createdAt: r.created_at as string, remindedEve: !!r.reminded_eve, remindedTwoH: !!r.reminded_2h })
    }
  }
  let reminders = 0
  for (const due of dueReminders(events, now)) {
    const e = events.find(x => x.kind === due.kind && x.id === due.id)!
    const flag = due.slot === '2h' ? 'reminded_2h' : 'reminded_eve'
    const { data: claimed } = await db.from(due.kind === 'night' ? 'nights' : 'outings').update({ [flag]: true }).eq('id', due.id).eq(flag, false).select('id')
    if (!claimed?.length || due.slot === 'eve_skip') continue
    const { data: outs } = await db.from('rsvps').select('member_id').eq('kind', due.kind).eq('ref_id', due.id).eq('answer', 'out')
    await push('reminder', { actorId: null, allMemberIds, rsvpOutIds: (outs ?? []).map(o => o.member_id as string) },
      { kind: 'reminder', id: due.id, what: due.kind, title: e.title, startsAt: e.startsAt, slot: due.slot })
    reminders++
  }

  // 2. Vote nudges: open votes a day old, to the members who haven't voted.
  const { data: votes } = await db.from('votes').select('id, title, created_at, closes_at, nudged')
    .eq('nudged', false).gt('closes_at', now.toISOString()).lte('created_at', new Date(now.getTime() - 86_400_000).toISOString())
  const candidates: (NudgeVote & { title: string })[] = []
  for (const v of votes ?? []) {
    const { data: status } = await db.rpc('vote_status', { p_vote: v.id })
    candidates.push({ id: v.id, title: v.title, createdAt: v.created_at, closesAt: v.closes_at, nudged: v.nudged, status: (status ?? 'open') as NudgeVote['status'] })
  }
  let nudges = 0
  for (const id of dueVoteNudges(candidates, now)) {
    const { data: claimed } = await db.from('votes').update({ nudged: true }).eq('id', id).eq('nudged', false).select('id')
    if (!claimed?.length) continue
    const { data: ballots } = await db.from('vote_ballots').select('member_id').eq('vote_id', id)
    const voted = new Set((ballots ?? []).map(b => b.member_id as string))
    await push('vote', { actorId: null, allMemberIds, nonVoterIds: allMemberIds.filter(m => !voted.has(m)) },
      { kind: 'vote_nudge', id, title: candidates.find(c => c.id === id)!.title })
    nudges++
  }

  // 3. The monthly report, once, on Riyadh day 1 from 00:05.
  let report: string | null = null
  const month = reportMonthFor(now)
  const { data: pushed } = await db.from('report_pushes').select('month').eq('month', month).maybeSingle()
  if (isReportDue(now, !!pushed)) {
    const { error: dup } = await db.from('report_pushes').insert({ month })
    if (!dup) {
      await push('report', { actorId: null, allMemberIds }, { kind: 'report', month })
      report = month
    }
  }

  if (gone.length) await db.from('push_subscriptions').delete().in('endpoint', gone)
  return json({ ok: true, reminders, nudges, report, sent, removed: gone.length })
})
