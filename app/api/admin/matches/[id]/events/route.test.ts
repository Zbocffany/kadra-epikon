import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  auth: vi.fn(), details: vi.fn(), participants: vi.fn(), events: vi.fn(),
  from: vi.fn(), insert: vi.fn(), select: vi.fn(), path: vi.fn(), tag: vi.fn(), invalidate: vi.fn(),
}))
vi.mock('@/lib/auth/admin', () => ({ getOptionalAdminAccess: m.auth }))
vi.mock('@/lib/db/matches', () => ({ getAdminMatchDetails: m.details, getAdminMatchParticipants: m.participants, getAdminMatchEvents: m.events }))
vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => ({ from: m.from }) }))
vi.mock('next/cache', () => ({ revalidatePath: m.path, revalidateTag: m.tag }))
vi.mock('@/lib/db/publicCache', () => ({ invalidatePublicCacheVersion: m.invalidate }))
import { GET, POST } from './route'

const id = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'
const home = '11111111-1111-4111-a111-111111111111'
const away = '22222222-2222-4222-a222-222222222222'
const person = '33333333-3333-4333-a333-333333333333'
const origin = 'http://localhost:3000'
const payload = { events: [{ event_type: 'GOAL', minute: 18, team_id: home, primary_person_id: person }] }
const context = (matchId = id) => ({ params: Promise.resolve({ id: matchId }) })
const request = (body: unknown = payload, headers = {}) => new Request(`${origin}/api/admin/matches/${id}/events`, { method: 'POST', headers: { origin, 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) })

beforeEach(() => {
  vi.resetAllMocks()
  m.auth.mockResolvedValue({ authUserId: 'user', role: 'EDITOR' })
  m.details.mockResolvedValue({ id, home_team_id: home, away_team_id: away, match_date: '1998-10-10' })
  m.participants.mockResolvedValue({ homeParticipants: [{ person_id: person, team_id: home, role: 'PLAYER', person_name: 'Player', birth_date: '1970-01-01' }, { person_id: 'coach', team_id: home, role: 'COACH' }], awayParticipants: [] })
  m.events.mockResolvedValue([])
  m.from.mockReturnValue({ insert: m.insert })
  m.insert.mockReturnValue({ select: m.select })
  m.select.mockResolvedValue({ data: [{ id: 'saved-id' }], error: null })
})

describe('match events HTTP handlers (mocked database and session)', () => {
  it('denies both methods without authentication before reading the database', async () => {
    m.auth.mockResolvedValue(null)
    expect((await GET(new Request(origin), context())).status).toBe(401)
    expect((await POST(request(), context())).status).toBe(401)
    expect(m.details).not.toHaveBeenCalled()
    expect(m.from).not.toHaveBeenCalled()
  })
  it('returns match, squad identity data and existing events without coaches', async () => {
    const response = await GET(new Request(origin), context())
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect((await response.json()).players).toHaveLength(1)
    expect(m.from).not.toHaveBeenCalled()
  })
  it('rejects invalid ids and missing matches', async () => {
    expect((await GET(new Request(origin), context('bad'))).status).toBe(400)
    m.details.mockResolvedValue(null)
    expect((await POST(request(), context())).status).toBe(404)
    expect(m.insert).not.toHaveBeenCalled()
  })
  it('rejects cross-origin writes and non-JSON requests', async () => {
    expect((await POST(request(payload, { origin: 'https://other.example' }), context())).status).toBe(403)
    expect((await POST(request(payload, { 'content-type': 'text/plain' }), context())).status).toBe(415)
    expect(m.details).not.toHaveBeenCalled()
  })
  it('rejects malformed JSON before loading match data', async () => {
    const bad = new Request(`${origin}/api`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: '{' })
    expect((await POST(bad, context())).status).toBe(400)
    expect(m.details).not.toHaveBeenCalled()
  })
  it('does not overwrite existing events, including on dryRun', async () => {
    m.events.mockResolvedValue([{ id: 'existing' }])
    expect((await POST(request({ ...payload, dryRun: true }), context())).status).toBe(409)
    expect(m.insert).not.toHaveBeenCalled()
  })
  it('validates dryRun without any write or cache mutation', async () => {
    const response = await POST(request({ ...payload, dryRun: true }), context())
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ valid: true, count: 1 })
    expect(m.from).not.toHaveBeenCalled()
    expect(m.path).not.toHaveBeenCalled()
  })
  it('rejects a person absent from the match squad without writing', async () => {
    const response = await POST(request({ events: [{ ...payload.events[0], primary_person_id: away }] }), context())
    expect(response.status).toBe(422)
    expect(m.insert).not.toHaveBeenCalled()
  })
  it('writes one complete batch and refreshes caches', async () => {
    const response = await POST(request(), context())
    expect(response.status).toBe(201)
    expect(m.insert).toHaveBeenCalledTimes(1)
    expect(m.insert.mock.calls[0][0][0]).toMatchObject({ match_id: id, event_order: 1, minute: 18 })
    expect(m.tag).toHaveBeenCalledWith('public-matches', 'max')
    expect(m.invalidate).toHaveBeenCalledTimes(1)
  })
  it('uses the same event ids for uppercase match UUIDs and repeat requests', async () => {
    await POST(request(), context(id.toUpperCase()))
    await POST(request(), context(id))
    expect(m.insert.mock.calls[0][0][0].id).toBe(m.insert.mock.calls[1][0][0].id)
    expect(m.details).toHaveBeenCalledWith(id)
  })
  it('reports an insert conflict without cache invalidation', async () => {
    m.select.mockResolvedValue({ data: null, error: { code: '23505' } })
    expect((await POST(request(), context())).status).toBe(409)
    expect(m.invalidate).not.toHaveBeenCalled()
  })
  it('reports a successful write even when cache refresh fails', async () => {
    m.path.mockImplementation(() => { throw new Error('cache failed') })
    const response = await POST(request(), context())
    expect(response.status).toBe(201)
    expect(await response.json()).toMatchObject({ saved: true, count: 1, warning: expect.any(String) })
    expect(m.insert).toHaveBeenCalledTimes(1)
  })
})
