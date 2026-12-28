import { describe, expect, it } from 'vitest'
import { opponentHit, opponentTally, opponentValue } from '@/lib/public/players/opponents'
import type { PlayerRow } from '@/lib/public/players/players'

// Wiersz występu z tym, czego potrzebuje liczenie przeciwników (kraj z dnia meczu i następca).
function row(date: string, country: [string, string], successor: [string, string], extra: Partial<PlayerRow> = {}): PlayerRow {
  const match = {
    date,
    year: Number(date.slice(0, 4)),
    time: null,
    opponentCountryId: country[0],
    opponentCountryName: country[1],
    opponentCountryFifa: null,
    opponentSuccessorId: successor[0],
    opponentSuccessorName: successor[1],
    opponentSuccessorFifa: null,
  }
  return { match, played: true, goals: 0, assists: 0, outcome: 'D', ...extra } as unknown as PlayerRow
}

const RUSSIA: [string, string] = ['rus', 'Rosja']
const USSR: [string, string] = ['ussr', 'ZSRR']
const ROMANIA: [string, string] = ['rou', 'Rumunia']
const MALTA: [string, string] = ['mlt', 'Malta']

describe('Piłkarze → Przeciwnicy', () => {
  const rows = [
    row('1988-04-20', USSR, RUSSIA, { outcome: 'L' }),
    row('2012-06-12', RUSSIA, RUSSIA, { goals: 1, outcome: 'D' }),
    row('2016-11-11', ROMANIA, ROMANIA, { assists: 1, outcome: 'W' }),
    row('2017-06-10', ROMANIA, ROMANIA, { outcome: 'W' }),
    row('2019-03-21', MALTA, MALTA, { outcome: 'L' }),
    // Sama ławka — nie liczy się.
    row('2020-09-04', MALTA, MALTA, { played: false, goals: 3 }),
  ]
  const tally = opponentTally(rows)

  it('dawne państwo u następcy, sama ławka się nie liczy', () => {
    expect(tally.opponents).toBe(3)
    const russia = tally.lines.find((line) => line.id === 'rus')!
    expect(russia).toMatchObject({ matches: 2, goals: 1, losses: 1, draws: 1, firstYear: 1988, lastYear: 2012, former: ['ZSRR'] })
    expect(tally.lines.find((line) => line.id === 'mlt')).toMatchObject({ matches: 1, goals: 0 })
  })

  it('z golem, z golem lub asystą, pokonani', () => {
    expect(tally.goal).toBe(1)
    expect(tally.involved).toBe(2)
    expect(tally.beaten).toBe(1)
    const romania = tally.lines.find((line) => line.id === 'rou')!
    expect(opponentHit(romania, 'goal')).toBe(false)
    expect(opponentHit(romania, 'involved')).toBe(true)
    expect(opponentValue(romania, 'beaten')).toBe(2)
  })

  it('kolejność: więcej meczów, potem więcej goli, potem nowszy mecz', () => {
    expect(tally.lines.map((line) => line.id)).toEqual(['rus', 'rou', 'mlt'])
  })
})
