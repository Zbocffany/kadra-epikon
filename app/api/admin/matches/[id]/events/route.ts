import { createHash } from 'node:crypto'
import { revalidatePath, revalidateTag } from 'next/cache'
import { getOptionalAdminAccess } from '@/lib/auth/admin'
import { getAdminMatchDetails, getAdminMatchParticipants, getAdminMatchEvents } from '@/lib/db/matches'
import { invalidatePublicCacheVersion } from '@/lib/db/publicCache'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { UUID, validateEvents } from './events'

export const runtime = 'nodejs'
type Context = { params: Promise<{ id: string }> }
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })

async function load(id: string) {
  const match = await getAdminMatchDetails(id)
  if (!match) return null
  const [squads, events] = await Promise.all([getAdminMatchParticipants(match), getAdminMatchEvents(id)])
  const players = [...squads.homeParticipants, ...squads.awayParticipants].filter(p => p.role === 'PLAYER')
  return { match, players, events }
}

export async function GET(_request: Request, context: Context) {
  if (!await getOptionalAdminAccess()) return json({ error: 'Unauthorized' }, 401)
  const { id: rawId } = await context.params
  const id = rawId.toLowerCase()
  if (!UUID.test(id)) return json({ error: 'Invalid match id' }, 400)
  try {
    const data = await load(id)
    return data ? json(data) : json({ error: 'Match not found' }, 404)
  } catch {
    return json({ error: 'Could not read match events' }, 500)
  }
}

export async function POST(request: Request, context: Context) {
  if (!await getOptionalAdminAccess()) return json({ error: 'Unauthorized' }, 401)
  // Cookie-authenticated writes must originate from the application itself.
  if (request.headers.get('origin') !== new URL(request.url).origin) return json({ error: 'Invalid origin' }, 403)
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') return json({ error: 'Expected application/json' }, 415)
  const { id: rawId } = await context.params
  const id = rawId.toLowerCase()
  if (!UUID.test(id)) return json({ error: 'Invalid match id' }, 400)
  let body: unknown
  try { body = await request.json() } catch { return json({ error: 'Invalid JSON' }, 400) }
  try {
    const data = await load(id)
    if (!data) return json({ error: 'Match not found' }, 404)
    if (data.events.length) return json({ error: 'Match already contains events. Existing events will not be overwritten.' }, 409)
    const { errors, events } = validateEvents(body, [data.match.home_team_id, data.match.away_team_id], data.players)
    if (errors.length) return json({ errors }, 422)
    if ((body as { dryRun?: boolean }).dryRun) return json({ valid: true, count: events.length, events })
    const inserts = events.map((event, index) => {
      // Stable IDs make concurrent/retried imports conflict instead of duplicating rows.
      const hash = createHash('sha256').update(`match-events-import:${id}:${index}`).digest('hex')
      const eventId = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-5${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`
      return { ...event, id: eventId, match_id: id, event_order: index + 1 }
    })
    // One database statement: no delete and no partial batch on insert failure.
    const { data: inserted, error } = await createServiceRoleClient().from('tbl_Match_Events').insert(inserts).select('id')
    if (error) return json({ error: error.code === '23505' ? 'Import conflicts with existing events.' : 'Could not save events' }, error.code === '23505' ? 409 : 500)
    try {
      for (const path of ['/', '/admin/matches', `/admin/matches/${id}`, '/matches', `/matches/${id}`, '/countries', '/statistics', '/stadiums', '/players', '/coaches', '/referees']) revalidatePath(path)
      for (const tag of ['public-matches', `public-match:${id}`, 'public-countries', 'public-statistics', 'public-stadiums', 'public-people']) revalidateTag(tag, 'max')
      for (const p of data.players) revalidateTag(`public-person:${p.person_id}`, 'max')
      invalidatePublicCacheVersion()
    } catch {
      return json({ saved: true, count: inserted?.length ?? events.length, warning: 'Events saved; cache refresh failed. Read GET before retrying.' }, 201)
    }
    return json({ saved: true, count: inserted?.length ?? events.length, ids: inserted?.map(e => e.id) }, 201)
  } catch {
    return json({ error: 'Import failed. Read GET to verify stored events before retrying.' }, 500)
  }
}
