import { describe, it, expect } from 'vitest'
import { validateEvents } from './events'

const home = '11111111-1111-4111-a111-111111111111'
const away = '22222222-2222-4222-a222-222222222222'
const scorer = '33333333-3333-4333-a333-333333333333'
const other = '44444444-4444-4444-a444-444444444444'
const players = [{ person_id: scorer, team_id: home, role: 'PLAYER' }, { person_id: other, team_id: away, role: 'PLAYER' }]
const goal = { event_type: 'GOAL', minute: 18, team_id: home, primary_person_id: scorer }
const check = (events: unknown[], extra = {}) => validateEvents({ events, ...extra }, [home, away], players)

describe('match events import validation', () => {
  it('accepts a goal without a known assist and preserves added time', () => {
    const result = check([{ ...goal, minute: 45, minute_extra: 2 }])
    expect(result.errors).toEqual([])
    expect(result.events[0]).toMatchObject({ minute: 45, minute_extra: 2, secondary_person_id: null })
  })
  it('requires a squad player, not a coach or a player of the other team', () => {
    expect(check([{ ...goal, primary_person_id: other }]).errors.length).toBeGreaterThan(0)
    expect(validateEvents({ events: [goal] }, [home, away], [{ ...players[0], role: 'COACH' }]).errors.length).toBeGreaterThan(0)
  })
  it('credits own goals to the opposing team and rejects an assist', () => {
    expect(check([{ ...goal, event_type: 'OWN_GOAL', primary_person_id: other }]).errors).toEqual([])
    expect(check([{ ...goal, event_type: 'OWN_GOAL', primary_person_id: scorer }]).errors.length).toBeGreaterThan(0)
    expect(check([{ ...goal, event_type: 'OWN_GOAL', primary_person_id: other, secondary_person_id: scorer }]).errors.length).toBeGreaterThan(0)
  })
  it('requires explicit confirmation for a departure without replacement', () => {
    const sub = { ...goal, event_type: 'SUBSTITUTION' }
    expect(check([sub]).errors.length).toBeGreaterThan(0)
    expect(check([sub], { confirmWithoutReplacement: true }).errors).toEqual([])
  })
  it('rejects duplicate goals but permits repeated shootout attempts', () => {
    expect(check([goal, goal]).errors.length).toBeGreaterThan(0)
    const penalty = { ...goal, event_type: 'PENALTY_SHOOTOUT_SCORED', minute: 121 }
    expect(check([penalty, penalty]).errors).toEqual([])
  })
  it('rejects malformed values instead of coercing them', () => {
    for (const patch of [{ minute: '18' }, { minute: null }, { event_type: 'UNKNOWN' }, { minute_extra: 2 }, { team_id: 'unknown' }, { notes: 4 }]) {
      expect(check([{ ...goal, ...patch }]).errors.length).toBeGreaterThan(0)
    }
    expect(check([], { dryRun: 'false' }).errors.length).toBeGreaterThan(0)
  })
  it('allows an unknown minute only for a yellow card', () => {
    expect(check([{ ...goal, event_type: 'YELLOW_CARD', minute: null }]).errors).toEqual([])
    expect(check([{ ...goal, event_type: 'SECOND_YELLOW_CARD', minute: null }]).errors.length).toBeGreaterThan(0)
    expect(check([{ ...goal, event_type: 'YELLOW_CARD', minute: null, minute_extra: 2 }]).errors.length).toBeGreaterThan(0)
  })
  it('allows the saved penalty goalkeeper only from the opposing squad', () => {
    expect(check([{ ...goal, event_type: 'MATCH_PENALTY_SAVED', secondary_person_id: other }]).errors).toEqual([])
    expect(check([{ ...goal, event_type: 'MATCH_PENALTY_SAVED', secondary_person_id: scorer }]).errors.length).toBeGreaterThan(0)
  })
})
