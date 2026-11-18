import type { MatchEventType } from '@/lib/db/matches'

const TYPES: MatchEventType[] = ['GOAL', 'OWN_GOAL', 'PENALTY_GOAL', 'YELLOW_CARD', 'SECOND_YELLOW_CARD', 'RED_CARD', 'PENALTY_SHOOTOUT_SCORED', 'PENALTY_SHOOTOUT_MISSED', 'PENALTY_SHOOTOUT_SAVED', 'MATCH_PENALTY_SAVED', 'MATCH_PENALTY_MISSED', 'SUBSTITUTION']
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
type Player = { person_id: string; team_id: string | null; role: string }
export type EventInput = {
  event_type: MatchEventType; minute: number | null; minute_extra: number | null
  team_id: string; primary_person_id: string; secondary_person_id: string | null
  notes: string | null
}

export function validateEvents(body: unknown, teamIds: string[], players: Player[]) {
  const errors: string[] = []
  const events: EventInput[] = []
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { errors: ['Expected an object.'], events }
  const input = body as Record<string, unknown>
  if (Object.keys(input).some(k => !['events', 'dryRun', 'confirmWithoutReplacement'].includes(k))) errors.push('Unknown request field.')
  if (input.dryRun !== undefined && typeof input.dryRun !== 'boolean') errors.push('dryRun must be boolean.')
  if (input.confirmWithoutReplacement !== undefined && typeof input.confirmWithoutReplacement !== 'boolean') errors.push('confirmWithoutReplacement must be boolean.')
  if (!Array.isArray(input.events) || input.events.length < 1 || input.events.length > 500) return { errors: [...errors, 'Expected 1–500 events.'], events }
  const seen = new Set<string>()
  const belongs = (id: unknown, team: string) => typeof id === 'string' && UUID.test(id) && players.some(p => p.role === 'PLAYER' && p.person_id === id && p.team_id === team)
  input.events.forEach((value, index) => {
    const rowErrors: string[] = []
    if (!value || typeof value !== 'object' || Array.isArray(value)) { errors.push(`Event ${index + 1}: expected an object.`); return }
    const row = value as Record<string, unknown>
    if (Object.keys(row).some(k => !['event_type', 'minute', 'minute_extra', 'team_id', 'primary_person_id', 'secondary_person_id', 'notes'].includes(k))) rowErrors.push('Unknown event field.')
    const type = row.event_type as MatchEventType
    const shootout = typeof type === 'string' && type.startsWith('PENALTY_SHOOTOUT_')
    if (!TYPES.includes(type)) rowErrors.push('Invalid event_type.')
    const unknownMinute = row.minute === null && type === 'YELLOW_CARD'
    if (!unknownMinute && (!Number.isInteger(row.minute) || (row.minute as number) < 0 || (row.minute as number) > 130 || (shootout && row.minute !== 121))) rowErrors.push('Invalid minute (shootouts use 121; null allowed only for YELLOW_CARD).')
    const extra = row.minute_extra ?? null
    if (extra !== null && (!Number.isInteger(extra) || (extra as number) < 0 || (extra as number) > 30 || ![45, 90, 105, 120].includes(row.minute as number) || shootout)) rowErrors.push('Invalid minute_extra.')
    const team = row.team_id as string
    if (!teamIds.includes(team)) rowErrors.push('Team does not belong to this match.')
    const primaryTeam = type === 'OWN_GOAL' ? teamIds.find(t => t !== team) : team
    if (!belongs(row.primary_person_id, primaryTeam ?? '')) rowErrors.push('Primary person must be a player in the appropriate match squad.')
    const secondary = row.secondary_person_id ?? null
    if (secondary !== null) {
      if (!['GOAL', 'SUBSTITUTION', 'MATCH_PENALTY_SAVED'].includes(type)) rowErrors.push('Secondary person is not allowed for this event.')
      const secondaryTeam = type === 'MATCH_PENALTY_SAVED' ? teamIds.find(t => t !== team) : team
      if (!belongs(secondary, secondaryTeam ?? '')) rowErrors.push('Secondary person must be a player in the appropriate match squad.')
      if (secondary === row.primary_person_id) rowErrors.push('Primary and secondary person must differ.')
    }
    if (type === 'SUBSTITUTION' && secondary === null && input.confirmWithoutReplacement !== true) rowErrors.push('Departure without replacement requires confirmWithoutReplacement: true.')
    if (row.notes != null && (typeof row.notes !== 'string' || row.notes.length > 4000)) rowErrors.push('Invalid notes (maximum 4000 characters).')
    const event = { event_type: type, minute: row.minute as number | null, minute_extra: extra as number | null, team_id: team, primary_person_id: row.primary_person_id as string, secondary_person_id: secondary as string | null, notes: row.notes as string ?? null }
    const key = JSON.stringify([type, event.minute, extra, team, event.primary_person_id, secondary])
    // Shootout attempts can legitimately have identical participants and outcomes.
    if (!shootout && seen.has(key)) rowErrors.push('Duplicate event.')
    seen.add(key)
    if (rowErrors.length) errors.push(...rowErrors.map(e => `Event ${index + 1}: ${e}`))
    events.push(event)
  })
  return { errors, events }
}
