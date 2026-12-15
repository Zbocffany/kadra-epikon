import { describe, expect, it } from 'vitest'
import { decodeMatchCatalog, type MatchCatalogDataset, type MatchCatalogTuple } from '@/lib/public/matches/catalog'
import { coachStats, decodeCoaches, partnersOf, rowsOfMode, type CoachesDataset, type CoachFactTuple } from '@/lib/public/coaches/coaches'
import { buildPolandTenures, numberPolandCoaches, numberRivalCoaches, substituteOnlyCoaches, substitutedCoachByMatch } from '@/lib/public/coaches/tenures'
import { ageOn, type PublicPersonTuple } from '@/lib/public/people'

// Drużyny: 0 = Polska, 1 = Węgry, 2 = Szwecja, 3 = Anglia.
function match(id: string, date: string, home: number, away: number, homeGoals: number, awayGoals: number): MatchCatalogTuple {
  const polandSide = home === 0 ? 1 : away === 0 ? 2 : 0
  return [id, date, null, 'FINISHED', 'REGULAR_TIME', 'VERIFIED', null, null, home, away, polandSide, homeGoals, awayGoals, null, null, 0, null, null, null, 0, null, null, true]
}

const catalog: MatchCatalogDataset = {
  version: 1,
  countries: [],
  cities: [],
  stadiums: [],
  teams: [['Polska', 'POL'], ['Węgry', 'HUN'], ['Szwecja', 'SWE'], ['Anglia', 'ENG']],
  competitions: [],
  levels: [],
  matches: [
    match('m0', '1921-12-18', 1, 0, 1, 0), // Pozsonyi + Szkolnikowski (wspólnie)
    match('m1', '1991-08-14', 0, 2, 2, 0), // Strejlau
    match('m2', '1991-11-13', 0, 3, 1, 1), // Strejlau; Anglia: Taylor
    match('m3', '1991-12-03', 2, 0, 0, 1), // Ćmikiewicz w zastępstwie
    match('m4', '1991-12-09', 3, 0, 2, 2), // Ćmikiewicz w zastępstwie
    match('m5', '1992-05-07', 0, 1, 3, 0), // Strejlau
    match('m6', '1993-09-22', 0, 2, 0, 2), // Strejlau
    match('m7', '1993-10-13', 0, 3, 1, 0), // Ćmikiewicz (własna kadencja)
    match('m8', '1994-02-09', 0, 1, 2, 1), // Apostel; Węgry: Taylor (drugi kraj tego trenera)
    match('m9', '1994-03-01', 0, 2, 0, 0), // brak wpisanego trenera Polski (luka w danych)
    match('m10', '1994-05-01', 2, 0, 1, 1), // Apostel
  ],
}

// Kraje osób: 0 = Polska, 1 = Węgry, 2 = Anglia, 3 = Białoruś.
function person(id: string, lastName: string, birthDate: string | null, birthIdx: number, represented: number[], context: number): PublicPersonTuple {
  return [id, null, lastName, null, birthDate, null, birthIdx, birthIdx, represented, [], 2, context]
}

const people: PublicPersonTuple[] = [
  person('p-poz', 'Pozsonyi', '1880-01-01', 1, [1], 1),
  person('p-szk', 'Szkolnikowski', '1890-06-15', 0, [0], 1),
  person('p-str', 'Strejlau', '1940-02-19', 0, [0], 1),
  person('p-cmi', 'Ćmikiewicz', '1948-08-25', 0, [0], 1),
  // Urodzony na Białorusi, reprezentuje Polskę — liczy się jako Polak (jak Michniewicz).
  person('p-apo', 'Apostel', '1941-01-01', 3, [0], 1),
  person('p-tay', 'Taylor', null, 2, [2], 2),
]

const POL = 1
const SUB = 2

function dataset(substitutes: boolean): CoachesDataset {
  const cmiFlag = substitutes ? POL | SUB : POL
  const facts: CoachFactTuple[] = [
    [0, 0, 2, POL], [1, 0, 2, POL],
    [2, 1, 1, POL], [2, 2, 1, POL], [5, 2, 2, 0],
    [3, 3, 2, cmiFlag], [3, 4, 2, cmiFlag],
    [2, 5, 1, POL], [2, 6, 1, POL],
    [3, 7, 1, POL],
    [4, 8, 1, POL], [5, 8, 2, 0],
    [4, 10, 2, POL],
  ]
  return {
    version: 1,
    countries: [['Polska', 'POL'], ['Węgry', 'HUN'], ['Anglia', 'ENG'], ['Białoruś', 'BLR']],
    people,
    facts,
  }
}

const matches = decodeMatchCatalog(catalog)

function byName(list: ReturnType<typeof decodeCoaches>, lastName: string) {
  const coach = list.find((item) => item.last_name === lastName)
  if (!coach) throw new Error(lastName)
  return coach
}

describe('decodeCoaches', () => {
  const coaches = decodeCoaches(dataset(true), matches)

  it('dekoduje osoby, tryby i narodowość z krajów reprezentowanych', () => {
    expect(coaches.map((coach) => coach.last_name)).toEqual(['Apostel', 'Ćmikiewicz', 'Pozsonyi', 'Strejlau', 'Szkolnikowski', 'Taylor'])
    expect(byName(coaches, 'Apostel')).toMatchObject({ isPolish: true, coachedPoland: true, coachedAgainstPoland: false, birth_country_name: 'Białoruś' })
    expect(byName(coaches, 'Pozsonyi').isPolish).toBe(false)
    expect(byName(coaches, 'Taylor')).toMatchObject({ isPolish: false, coachedPoland: false, coachedAgainstPoland: true })
  })

  it('zna wspólne prowadzenie i wynik z perspektywy drużyny trenera', () => {
    const [row] = byName(coaches, 'Pozsonyi').rows
    expect(row.partners).toEqual([{ id: 'p-szk', name: 'Szkolnikowski' }])
    expect(row).toMatchObject({ side: 2, isPoland: true, outcome: 'L', goalsFor: 0, goalsAgainst: 1 })
    expect(partnersOf(byName(coaches, 'Strejlau').rows)).toEqual([])

    const taylor = rowsOfMode(byName(coaches, 'Taylor'), 'rivals')
    expect(taylor.map((r) => [r.match.awayTeamName, r.outcome, r.goalsFor, r.goalsAgainst])).toEqual([
      ['Anglia', 'D', 1, 1],
      ['Węgry', 'L', 1, 2],
    ])
    expect(rowsOfMode(byName(coaches, 'Taylor'), 'poland')).toEqual([])
  })

  it('bilans: każdy wspólny trener dostaje cały mecz; zastępstwa liczą się prowadzącemu', () => {
    expect(coachStats(byName(coaches, 'Szkolnikowski').rows)).toMatchObject({ matches: 1, losses: 1, joint: 1 })
    const strejlau = coachStats(byName(coaches, 'Strejlau').rows)
    expect(strejlau).toMatchObject({ matches: 4, wins: 2, draws: 1, losses: 1, scored: 6, conceded: 3, joint: 0, substitute: 0 })
    expect(strejlau.pointsPerMatch).toBeCloseTo(7 / 4)
    expect(coachStats(byName(coaches, 'Ćmikiewicz').rows)).toMatchObject({ matches: 3, wins: 2, draws: 1, substitute: 2 })
    expect(coachStats([]).pointsPerMatch).toBeNull()
  })
})

describe('kadencje i numer trenera', () => {
  it('zastępstwo nie przerywa kadencji; luka w danych też nie', () => {
    const tenures = buildPolandTenures(decodeCoaches(dataset(true), matches))
    expect(tenures.map((t) => [t.coach.last_name, t.substitute, t.rows.length, t.fromYear, t.toYear, t.days])).toEqual([
      ['Pozsonyi', false, 1, 1921, 1921, 1],
      ['Szkolnikowski', false, 1, 1921, 1921, 1],
      ['Strejlau', false, 4, 1991, 1993, 771],
      ['Ćmikiewicz', true, 2, 1991, 1991, 7],
      ['Ćmikiewicz', false, 1, 1993, 1993, 1],
      ['Apostel', false, 2, 1994, 1994, 82],
    ])
    expect(tenures[0].partners).toEqual([{ id: 'p-szk', name: 'Szkolnikowski' }])
  })

  it('zastępstwo wskazuje trenera, w którego kadencji się mieści', () => {
    const tenures = buildPolandTenures(decodeCoaches(dataset(true), matches))
    const [substitute] = tenures.filter((t) => t.substitute)
    const strejlau = tenures.find((t) => t.coach.last_name === 'Strejlau')
    expect(substitute.substituteFor).toEqual({ id: 'p-str', name: 'Strejlau' })
    expect(substitute.parentKey).toBe(strejlau?.key)
    expect(tenures.filter((t) => !t.substitute).every((t) => t.parentKey === null && t.substituteFor === null)).toBe(true)
    expect(Object.fromEntries(substitutedCoachByMatch(tenures))).toEqual({
      3: { id: 'p-str', name: 'Strejlau' },
      4: { id: 'p-str', name: 'Strejlau' },
    })
  })

  it('zastępstwo poza czyjąkolwiek kadencją zostaje bez wskazania', () => {
    // Ćmikiewicz w zastępstwie dopiero po ostatnim meczu Strejlaua (mecz 7), przed Apostelem.
    const data = dataset(true)
    const facts = data.facts
      .filter(([personIdx]) => personIdx !== 3)
      .concat([[3, 7, 1, POL | SUB]])
    const tenures = buildPolandTenures(decodeCoaches({ ...data, facts }, matches))
    const [substitute] = tenures.filter((t) => t.substitute)
    expect(substitute.first.match.id).toBe('m7')
    expect(substitute.substituteFor).toBeNull()
  })

  it('numer: wspólny debiut = wspólny numer (następny pomija miejsce, jak ex aequo); numer od pierwszego meczu, także zastępstwa', () => {
    const tenures = buildPolandTenures(decodeCoaches(dataset(true), matches))
    expect(Object.fromEntries(numberPolandCoaches(tenures))).toEqual({ 'p-poz': 1, 'p-szk': 1, 'p-str': 3, 'p-cmi': 4, 'p-apo': 5 })
    // Ćmikiewicz: zastępstwo i własna kadencja — nie jest „tylko w zastępstwie”.
    expect(substituteOnlyCoaches(tenures).size).toBe(0)
  })

  it('numer od zastępstwa: pierwszy mecz w zastępstwie wyprzedza późniejszy debiut innego trenera', () => {
    // Apostel debiutuje między zastępstwem Ćmikiewicza (1991) a jego własną kadencją (1993).
    const data = dataset(true)
    const facts = data.facts.concat([[4, 5, 1, POL]]).filter(([personIdx, matchIdx]) => !(personIdx === 2 && matchIdx === 5))
    const numbers = numberPolandCoaches(buildPolandTenures(decodeCoaches({ ...data, facts }, matches)))
    expect(Object.fromEntries(numbers)).toEqual({ 'p-poz': 1, 'p-szk': 1, 'p-str': 3, 'p-cmi': 4, 'p-apo': 5 })
  })

  it('bez flagi zastępstwa mecze Ćmikiewicza przerywają kadencję Strejlaua', () => {
    const tenures = buildPolandTenures(decodeCoaches(dataset(false), matches))
    expect(tenures.filter((t) => t.coach.last_name === 'Strejlau').map((t) => t.rows.length)).toEqual([2, 2])
    expect(tenures.filter((t) => t.coach.last_name === 'Ćmikiewicz').map((t) => [t.substitute, t.rows.length])).toEqual([[false, 2], [false, 1]])
  })

  it('numer trenera rywala: pierwszy mecz przeciw Polsce, osoba raz, wspólny debiut = wspólny numer', () => {
    const data = dataset(true)
    // 6 = trener Węgier w m0; 7 i 8 — wspólnie Szwecja w m1, potem 7 jeszcze Węgry w m5 (druga reprezentacja).
    const rivals: CoachesDataset = {
      ...data,
      people: [...people, person('p-hun', 'Kiss', null, 1, [1], 2), person('p-sw1', 'Lagerback', null, 2, [2], 2), person('p-sw2', 'Soderberg', null, 2, [2], 2)],
      facts: [...data.facts, [6, 0, 1, 0], [7, 1, 2, 0], [8, 1, 2, 0], [7, 5, 2, 0]],
    }
    const numbers = numberRivalCoaches(decodeCoaches(rivals, matches))
    expect(Object.fromEntries(numbers)).toEqual({ 'p-hun': 1, 'p-sw1': 2, 'p-sw2': 2, 'p-tay': 4 })
  })

  it('trener tylko w zastępstwie dostaje numer (jak Blaut), ale nie kadencję', () => {
    const data = dataset(true)
    const onlySubstitute: CoachesDataset = { ...data, facts: data.facts.filter(([personIdx, matchIdx]) => !(personIdx === 3 && matchIdx === 7)) }
    const tenures = buildPolandTenures(decodeCoaches(onlySubstitute, matches))
    const numbers = numberPolandCoaches(tenures)
    expect(numbers.get('p-cmi')).toBe(4)
    expect(numbers.get('p-apo')).toBe(5)
    expect([...substituteOnlyCoaches(tenures)]).toEqual(['p-cmi'])
    expect(tenures.filter((t) => t.coach.id === 'p-cmi').map((t) => t.substitute)).toEqual([true])
  })
})

describe('ageOn', () => {
  it('liczy pełne lata, dni od urodzin i wiek w dniach', () => {
    expect(ageOn('1940-02-19', '1991-08-14')).toEqual({ years: 51, days: 176, totalDays: 18_804 })
    expect(ageOn('2000-02-29', '2001-02-28')).toMatchObject({ years: 0, days: 365 })
    expect(ageOn(null, '2000-01-01')).toBeNull()
  })
})
