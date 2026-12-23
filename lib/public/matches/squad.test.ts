import { describe, expect, it } from 'vitest'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import { decodeMatchSummary, type MatchSummaryDataset, type MatchSummaryGoalTuple, type MatchSummaryLineupTuple, type MatchSummarySubTuple } from '@/lib/public/matches/summary'
import { matchFlow, type MatchFlow } from '@/lib/public/matches/results'
import {
  benchOf,
  benchResult,
  debutMap,
  EXPERIENCE_BUCKETS,
  experienceBucketOf,
  experienceMap,
  experiencePerPlayer,
  firstPolandSub,
  formationOf,
  keeperIds,
  keeperSubs,
  lineupLines,
  matchSquad,
  playersUsed,
  rotationMap,
  sameLineupRuns,
  squadRecordValue,
  subBucketOf,
  subLine,
  subStateOf,
} from '@/lib/public/matches/squad'

// Osoby: p0…p19 — Polacy (nazwiska A00…A19), r0 — rywal.
const people: MatchSummaryDataset['people'] = [
  ...Array.from({ length: 20 }, (_, index): MatchSummaryDataset['people'][number] => [`p${index}`, 'Jan', `A${String(index).padStart(2, '0')}`, null]),
  ['r0', 'John', 'Smith', null],
]
// Skład: bramkarz p[first], potem obrońcy, pomocnicy, napastnicy według formacji; kapitan — pierwszy obrońca.
function lineup(ids: readonly number[], shape: [number, number, number] = [4, 4, 2]): MatchSummaryLineupTuple[] {
  const positions = [1, ...Array<number>(shape[0]).fill(2), ...Array<number>(shape[1]).fill(3), ...Array<number>(shape[2]).fill(4)]
  return ids.map((id, index) => [id, positions[index] ?? 0, index === 1 ? 1 : 0])
}
// Zmiana Polski (strona 1): [minuta, doliczona, strona, kto zszedł, kolejność, zejście wchodzącego, zszedł, wszedł].
const sub = (minute: number | null, off: number, on: number, extra = 0): MatchSummarySubTuple => [minute, extra, 1, 0, 0, null, off, on]
const rivalSub = (minute: number): MatchSummarySubTuple => [minute, 0, 2, 0, 0, null]

const match = (idx: number, date: string, coach: string | null = 'Trener A', edition: Partial<Pick<PublicMatch, 'competitionKey' | 'stageKey' | 'editionYear'>> = {}): PublicMatch =>
  ({
    idx, id: `m${idx}`, date, year: Number(date.slice(0, 4)), status: 'FINISHED', resultType: 'REGULAR_TIME', polandSide: 1, homeGoals: 1, awayGoals: 0,
    homeTeamName: 'Polska', awayTeamName: `Rywal ${idx}`, polandCoach: coach, competitionKey: 'FRIENDLY', stageKey: 'TOURNAMENT', editionYear: null, ...edition,
  }) as PublicMatch

function flowsOf(rows: Array<{ match: PublicMatch; lineup: MatchSummaryLineupTuple[]; subs?: MatchSummarySubTuple[]; goals?: MatchSummaryGoalTuple[] }>): Map<number, MatchFlow> {
  const data: MatchSummaryDataset = {
    version: 1,
    people,
    countries: [],
    matches: rows.map((row) => [row.match.idx, null, null, row.goals ?? [], [], [], row.subs ?? [], [row.lineup.length, 11], null, row.lineup]),
  }
  const summaries = decodeMatchSummary(data)
  return new Map(rows.map((row) => [row.match.idx, matchFlow(row.match, summaries.get(row.match.idx))!]))
}

const XI = Array.from({ length: 11 }, (_, index) => index)

describe('formacja i linie', () => {
  it('formacja z pozycji 1. składu; niepełny skład albo bez pozycji — brak', () => {
    const m = match(0, '2020-01-01')
    const flows = flowsOf([{ match: m, lineup: lineup(XI, [3, 5, 2]) }])
    expect(formationOf(flows.get(0)!.lineup)).toBe('3-5-2')
    expect(formationOf(flows.get(0)!.lineup.slice(0, 10))).toBeNull()
    const noPosition = flowsOf([{ match: m, lineup: lineup(XI).map(([id, position, captain], index): MatchSummaryLineupTuple => [id, index === 5 ? 0 : position, captain]) }])
    expect(formationOf(noPosition.get(0)!.lineup)).toBeNull()
  })

  it('linie po kolei, w linii po nazwisku; kapitan z opaską', () => {
    const m = match(0, '2020-01-01')
    const flows = flowsOf([{ match: m, lineup: lineup([10, 4, 3, 2, 1, 9, 8, 7, 6, 5, 0]) }])
    const lines = lineupLines(flows.get(0)!.lineup)
    expect(lines.map((line) => line.position)).toEqual(['GK', 'DEF', 'MID', 'ATT'])
    expect(lines[1].players.map((player) => player.person.last_name)).toEqual(['A01', 'A02', 'A03', 'A04'])
    expect(matchSquad(flows.get(0)!, undefined, null).captain?.id).toBe('p4')
  })
})

describe('zmiany', () => {
  it('zmiany Polski z nazwiskami, rywala bez; przerwa = 46. minuta; zawodnicy użyci', () => {
    const m = match(0, '2020-01-01')
    const flows = flowsOf([{ match: m, lineup: lineup(XI), subs: [sub(46, 3, 11), sub(46, 4, 12), sub(70, 11, 13), rivalSub(60), sub(null, 5, 14)] }])
    const flow = flows.get(0)!
    const squad = matchSquad(flow, undefined, null)
    expect([squad.poland.length, squad.rival.length, squad.halftime]).toEqual([4, 1, 2])
    expect(playersUsed(flow).length).toBe(15)
    expect(subLine(squad.poland[2])).toBe("70' wszedł J. A13, zszedł J. A11")
    expect(firstPolandSub(flow)?.on?.id).toBe('p11')
  })

  it('przedziały minut: przerwa osobno, doliczony czas w swojej połowie, dogrywka', () => {
    expect([subBucketOf({ minute: 45, extra: 2 })?.key, subBucketOf({ minute: 46, extra: 0 })?.key, subBucketOf({ minute: 47, extra: 0 })?.key]).toEqual(['31-45', 'ht', '47-60'])
    expect([subBucketOf({ minute: 90, extra: 3 })?.key, subBucketOf({ minute: 91, extra: 0 })?.key, subBucketOf({ minute: null, extra: 0 })]).toEqual(['76-90', 'et', null])
  })
})

describe('debiutanci', () => {
  it('pierwszy mecz na boisku ze wszystkich meczów (kolejność dat, nie listy); w meczu 1. skład, potem z ławki', () => {
    const first = match(0, '2020-01-01')
    const second = match(1, '2020-02-01')
    const flows = flowsOf([
      { match: second, lineup: lineup([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 12]), subs: [sub(60, 12, 13), sub(70, 9, 11)] },
      { match: first, lineup: lineup(XI), subs: [sub(80, 10, 15)] },
    ])
    const debuts = debutMap([second, first], flows)
    expect(debuts.get(0)?.map((debut) => debut.person.id)).toEqual(['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9', 'p10', 'p15'])
    expect(debuts.get(1)?.map((debut) => [debut.person.id, debut.start, debut.minute])).toEqual([['p12', true, null], ['p13', false, 60], ['p11', false, 70]])
  })
})

describe('doświadczenie 1. składu', () => {
  it('występy przed meczem (1. skład i z ławki, kolejność dat); tylko pełna jedenastka; od najwięcej występów', () => {
    const a = match(0, '2020-01-01')
    const b = match(1, '2020-02-01')
    const c = match(2, '2020-03-01')
    const d = match(3, '2020-04-01')
    const flows = flowsOf([
      { match: a, lineup: lineup(XI), subs: [sub(60, 10, 11)] },
      { match: b, lineup: lineup([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11]) },
      { match: c, lineup: lineup(XI.slice(0, 10)) },
      { match: d, lineup: lineup(XI) },
    ])
    const experiences = experienceMap([d, b, c, a], flows)
    expect([experiences.get(0)?.total, experiences.get(1)?.total, experiences.has(2), experiences.get(3)?.total]).toEqual([0, 11, false, 31])
    const players = experiences.get(3)?.players ?? []
    expect([players[0].person.id, players[0].caps, players[10].person.id, players[10].caps]).toEqual(['p0', 3, 'p10', 1])
    expect(experiencePerPlayer(31)).toBe('2,8')
    const squad = matchSquad(flows.get(3)!, undefined, null, { experience: experiences.get(3) })
    expect(squadRecordValue('experienceMax', squad)).toEqual({ value: 31, text: '2,8', detail: 'razem 31; najwięcej J. A00 (3)' })
    expect(squadRecordValue('experienceMin', squad)?.value).toBe(-31)
    expect(squadRecordValue('experienceMax', matchSquad(flows.get(2)!, undefined, null))).toBeNull()
  })

  it('zmiennicy: występy przed meczem wchodzących z ławki (bez 1. składu, każdy raz)', () => {
    const a = match(0, '2020-01-01')
    const b = match(1, '2020-02-01')
    const c = match(2, '2020-03-01')
    const flows = flowsOf([
      { match: a, lineup: lineup(XI), subs: [sub(60, 10, 11)] },
      { match: b, lineup: lineup([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11]) },
      { match: c, lineup: lineup(XI), subs: [sub(70, 1, 11), sub(80, 2, 12), sub(85, 11, 1)] },
    ])
    const experiences = experienceMap([a, b, c], flows)
    expect([experiences.get(0)?.bench, experiences.get(1)?.bench, experiences.get(2)?.bench]).toEqual([
      { caps: 0, players: 1 },
      { caps: 0, players: 0 },
      { caps: 2, players: 2 },
    ])
  })

  it('przedziały co 10 występów na zawodnika (z sumy), od 50 — jeden', () => {
    expect([0, 109, 110, 219, 549, 550, 662].map((total) => experienceBucketOf(total).label)).toEqual(['poniżej 10', 'poniżej 10', '10–19', '10–19', '40–49', '50 i więcej', '50 i więcej'])
    expect(EXPERIENCE_BUCKETS.map((bucket) => bucket.short)).toEqual(['<10', '10–19', '20–29', '30–39', '40–49', '50+'])
    expect(experienceBucketOf(150).title).toBe('Zawodnicy 1. składu mieli przed meczem średnio 10–19 występów w reprezentacji (razem 110–219)')
    expect(EXPERIENCE_BUCKETS[0].title).toContain('średnio poniżej 10 występów w reprezentacji (razem do 109)')
    expect(EXPERIENCE_BUCKETS[5].title).toContain('średnio 50 i więcej występów w reprezentacji (razem od 550)')
  })
})

describe('zmiana bramkarza', () => {
  it('zszedł bramkarz 1. składu albo wszedł bramkarz z innego meczu (po czerwonej kartce — za gracza z pola)', () => {
    const a = match(0, '2020-01-01')
    const b = match(1, '2020-02-01')
    const c = match(2, '2020-03-01')
    const d = match(3, '2020-04-01')
    const flows = flowsOf([
      { match: a, lineup: lineup([15, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) },
      { match: b, lineup: lineup(XI), subs: [sub(46, 0, 15), sub(70, 5, 16)] },
      { match: c, lineup: lineup(XI), subs: [sub(30, 7, 15)] },
      { match: d, lineup: lineup(XI), subs: [sub(60, 3, 12)] },
    ])
    const keepers = keeperIds(flows)
    expect([...keepers].sort()).toEqual(['p0', 'p15'])
    expect([1, 2, 3].map((idx) => keeperSubs(flows.get(idx)!, keepers).map(subLine))).toEqual([
      ["46' wszedł J. A15, zszedł J. A00"],
      ["30' wszedł J. A15, zszedł J. A07"],
      [],
    ])
    const squad = matchSquad(flows.get(1)!, undefined, null, { keepers })
    expect(squadRecordValue('keeper', squad)).toEqual({ value: 1, text: "46'", detail: 'wszedł J. A15, zszedł J. A00' })
    expect(squadRecordValue('keeper', matchSquad(flows.get(3)!, undefined, null, { keepers }))).toBeNull()
  })
})

describe('rotacja składu', () => {
  it('nowi i wypadli względem poprzedniego meczu łańcucha; nowy trener; mecz bez pełnego składu przerywa parę', () => {
    const a = match(0, '2020-01-01')
    const b = match(1, '2020-02-01')
    const c = match(2, '2020-03-01', 'Trener B')
    const d = match(3, '2020-04-01', 'Trener B')
    const e = match(4, '2020-05-01', 'Trener B')
    const flows = flowsOf([
      { match: a, lineup: lineup(XI) },
      { match: b, lineup: lineup([0, 1, 2, 3, 4, 5, 6, 7, 8, 11, 12]) },
      { match: c, lineup: lineup([0, 1, 2, 3, 4, 5, 6, 7, 8, 11, 12]) },
      { match: d, lineup: lineup([0, 1, 2, 3, 4, 5, 6, 7, 8, 11]) },
      { match: e, lineup: lineup(XI) },
    ])
    const { rotations: all, gaps } = rotationMap([e, d, c, b, a], flows)
    expect(all.get(1)?.count).toBe(2)
    expect(all.get(1)?.newcomers.map((person) => person.id)).toEqual(['p11', 'p12'])
    expect(all.get(1)?.dropped.map((person) => person.id)).toEqual(['p9', 'p10'])
    expect([all.get(1)?.newCoach, all.get(2)?.newCoach, all.get(2)?.count]).toEqual([false, true, 0])
    expect([all.has(0), all.has(3), all.has(4)]).toEqual([false, false, false])
    expect([gaps.get(0), gaps.get(3), gaps.get(4)]).toEqual([{ kind: 'first', phase: null }, { kind: 'noLineup' }, { kind: 'prevNoLineup', previous: d }])
  })

  it('w edycji: mecz MŚ / ME / LN z poprzednim meczem tej samej fazy edycji, towarzyski — z poprzednim meczem', () => {
    const q = (idx: number, date: string, stageKey: PublicMatch['stageKey'] = 'QUALIFIERS') => match(idx, date, 'Trener A', { competitionKey: 'EURO', stageKey, editionYear: 2024 })
    const a = q(0, '2023-09-01')
    const f = match(1, '2023-10-01')
    const b = q(2, '2023-11-01')
    const p = q(3, '2024-03-21', 'PLAYOFFS')
    const t = q(4, '2024-06-16', 'TOURNAMENT')
    const XI2 = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 12]
    const flows = flowsOf([
      { match: a, lineup: lineup(XI) },
      { match: f, lineup: lineup([0, 1, 2, 3, 4, 13, 14, 15, 16, 17, 18]) },
      { match: b, lineup: lineup(XI) },
      { match: p, lineup: lineup(XI2) },
      { match: t, lineup: lineup(XI2) },
    ])
    const byMatch = rotationMap([a, f, b, p, t], flows)
    expect([byMatch.rotations.get(2)?.previous.idx, byMatch.rotations.get(2)?.count, byMatch.rotations.get(4)?.previous.idx]).toEqual([1, 6, 3])
    const { rotations, gaps } = rotationMap([a, f, b, p, t], flows, 'edition')
    // Eliminacje: b porównuje się z a (towarzyski pomiędzy się nie liczy); baraż — ta sama faza co eliminacje.
    expect([rotations.get(2)?.previous.idx, rotations.get(2)?.count, rotations.get(2)?.phase]).toEqual([0, 0, 'ME 2024 / eliminacje'])
    expect([rotations.get(3)?.previous.idx, rotations.get(3)?.count]).toEqual([2, 1])
    // Towarzyski — z poprzednim meczem w ogóle; pierwszy mecz turnieju — bez porównania.
    expect([rotations.get(1)?.previous.idx, rotations.get(1)?.phase]).toEqual([0, null])
    expect([rotations.has(4), gaps.get(4), gaps.get(0)]).toEqual([false, { kind: 'first', phase: 'ME 2024 / turniej' }, { kind: 'first', phase: 'ME 2024 / eliminacje' }])
  })

  it('mecz bez wpisanego trenera to nie nowy trener', () => {
    const a = match(0, '2020-01-01')
    const b = match(1, '2020-02-01', null)
    const c = match(2, '2020-03-01')
    const flows = flowsOf([{ match: a, lineup: lineup(XI) }, { match: b, lineup: lineup(XI) }, { match: c, lineup: lineup(XI) }])
    const all = rotationMap([a, b, c], flows).rotations
    expect([all.get(1)?.newCoach, all.get(2)?.newCoach]).toEqual([false, false])
  })
})

describe('serie tym samym składem', () => {
  it('kolejne mecze z rotacją 0 względem poprzedniego meczu listy; ukryty mecz przerywa serię', () => {
    const a = match(0, '2020-01-01')
    const b = match(1, '2020-02-01')
    const c = match(2, '2020-03-01')
    const d = match(3, '2020-04-01')
    const e = match(4, '2020-05-01')
    const other = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 12]
    const flows = flowsOf([
      { match: a, lineup: lineup(XI) },
      { match: b, lineup: lineup(XI) },
      { match: c, lineup: lineup(XI) },
      { match: d, lineup: lineup(other) },
      { match: e, lineup: lineup(other) },
    ])
    const { rotations } = rotationMap([a, b, c, d, e], flows)
    const runs = (list: PublicMatch[]) => sameLineupRuns(list, (m) => m, (m) => rotations.get(m.idx) ?? null).map((run) => run.map((m) => m.idx))
    expect(runs([e, d, c, b, a])).toEqual([[0, 1, 2], [3, 4]])
    // Bez meczu b (np. szukaj): c porównuje się z b, którego nie ma na liście — seria się przerywa.
    expect(runs([a, c, d, e])).toEqual([[3, 4]])
  })

  it('w edycji towarzyski pomiędzy nie przerywa serii meczów edycji', () => {
    const q = (idx: number, date: string) => match(idx, date, 'Trener A', { competitionKey: 'WORLD_CUP', stageKey: 'QUALIFIERS', editionYear: 2022 })
    const a = q(0, '2021-03-25')
    const f = match(1, '2021-06-01')
    const b = q(2, '2021-09-02')
    const c = q(3, '2021-09-05')
    const flows = flowsOf([
      { match: a, lineup: lineup(XI) },
      { match: f, lineup: lineup([0, 1, 2, 3, 4, 13, 14, 15, 16, 17, 18]) },
      { match: b, lineup: lineup(XI) },
      { match: c, lineup: lineup(XI) },
    ])
    const { rotations } = rotationMap([a, f, b, c], flows, 'edition')
    const runs = sameLineupRuns([a, f, b, c], (m) => m, (m) => rotations.get(m.idx) ?? null).map((run) => run.map((m) => m.idx))
    expect(runs).toEqual([[0, 2, 3]])
  })
})

// Gol: [minuta, doliczona, strona drużyny gola, rodzaj (0 gol, 1 karny, 2 samobójczy), strzelec, asystent, kolejność];
// osoby — numery w `people` (p0…p19 = 0…19, rywal r0 = 20).
const goal = (minute: number, side: 1 | 2, scorer: number, assist = -1, kind = 0, extra = 0): MatchSummaryGoalTuple => [minute, extra, side, kind, scorer, assist, 0]

describe('zmiennicy', () => {
  it('gole i asysty zmienników, wynik bez ich goli i punkty (porażka → wygrana)', () => {
    const m = { ...match(0, '2022-06-01'), homeGoals: 2, awayGoals: 1 }
    const flows = flowsOf([{
      match: m,
      lineup: lineup(XI),
      subs: [sub(61, 9, 11), sub(64, 10, 12)],
      goals: [goal(30, 2, 20), goal(72, 1, 11, 12), goal(85, 1, 12, -1, 1)],
    }])
    const bench = benchOf(flows.get(0)!, m)
    expect(bench.goals.map((item) => [item.goal.scorer?.id, item.after])).toEqual([['p11', 11], ['p12', 21]])
    expect(bench.assists.map((item) => item.sub.on?.id)).toEqual(['p12'])
    expect([bench.without, bench.outcome, bench.outcomeWithout, bench.points, bench.effect]).toEqual([{ home: 0, away: 1 }, 'W', 'L', 3, 'lossToWin'])
    const squad = matchSquad(flows.get(0)!, undefined, null, { match: m })
    expect(squadRecordValue('benchGoals', squad)).toEqual({ value: 2, text: '2', detail: "J. A11 72', J. A12 85' (k.)" })
    expect(squadRecordValue('benchFastest', squad)).toEqual({ value: -11, text: '11 min', detail: "J. A11 — wszedł 61', gol 72'" })
    // Bez wyniku meczu — tylko gole i asysty.
    expect(matchSquad(flows.get(0)!, undefined, null).bench.points).toBe(0)
  })

  it('gol z 1. składu i samobójczy rywala to nie gol zmiennika; wyjazd — wynik bez nich w kolejności gospodarz : gość', () => {
    const m = { ...match(1, '2021-06-08'), polandSide: 2, homeTeamName: 'Rywal 1', awayTeamName: 'Polska', homeGoals: 2, awayGoals: 2 } as PublicMatch
    const flows = flowsOf([{
      match: m,
      lineup: lineup(XI),
      subs: [[80, 0, 2, 0, 0, null, 10, 11]],
      goals: [goal(10, 1, 20), goal(20, 2, 3), goal(50, 1, 20), goal(88, 2, 11, -1, 0, 0)],
    }])
    const bench = benchOf(flows.get(1)!, m)
    expect([bench.goals.length, bench.without, bench.points, bench.effect]).toEqual([1, { home: 2, away: 1 }, 1, 'lossToDraw'])
    const own = { ...match(2, '2021-09-08'), homeGoals: 1, awayGoals: 0 }
    const ownFlows = flowsOf([{ match: own, lineup: lineup(XI), subs: [sub(60, 10, 11)], goals: [goal(70, 1, 20, -1, 2)] }])
    expect(benchOf(ownFlows.get(2)!, own).goals).toEqual([])
    // Zmiennik w minucie wejścia — 0 min.
    const fast = { ...match(3, '2019-10-13'), homeGoals: 2, awayGoals: 1 }
    const fastFlows = flowsOf([{ match: fast, lineup: lineup(XI), subs: [sub(74, 10, 11)], goals: [goal(30, 2, 20), goal(74, 1, 11), goal(80, 1, 9)] }])
    const fastSquad = matchSquad(fastFlows.get(3)!, undefined, null, { match: fast })
    expect(squadRecordValue('benchFastest', fastSquad)).toEqual({ value: -0, text: '0 min', detail: "J. A11 74' — gol w minucie wejścia" })
    expect([fastSquad.bench.points, fastSquad.bench.effect]).toEqual([2, 'drawToWin'])
  })
})

describe('wynik bez goli zmienników (benchResult)', () => {
  it('punkty i co zmieniły — wspólne dla Mecze → Skład i Trenerów', () => {
    expect(benchResult(2, 1, 1)).toEqual({ ownWithout: 1, outcome: 'W', outcomeWithout: 'D', points: 2, effect: 'drawToWin' })
    expect(benchResult(1, 1, 1)).toMatchObject({ points: 1, effect: 'lossToDraw' })
    expect(benchResult(2, 1, 3)).toMatchObject({ ownWithout: 0, points: 3, effect: 'lossToWin' })
    expect(benchResult(3, 0, 2)).toMatchObject({ points: 0, effect: 'winAnyway' })
    expect(benchResult(1, 3, 1)).toMatchObject({ points: 0, effect: 'lossAnyway' })
  })
})

describe('wynik w chwili zmiany (subStateOf)', () => {
  it('gol w doliczonym czasie 1. połowy — przed zmianą w przerwie; ta sama minuta — wg kolejności, bez niej — gol po zmianie', () => {
    const m = { ...match(5, '2023-03-24'), homeGoals: 3, awayGoals: 1 }
    const flows = flowsOf([{
      match: m,
      lineup: lineup(XI),
      subs: [sub(46, 9, 11), [70, 0, 1, 0, 5, null, 10, 12], sub(80, 8, 13), sub(90, 7, 14, 1)],
      goals: [goal(45, 2, 20, -1, 0, 2), [70, 0, 1, 0, 3, -1, 4], goal(80, 1, 13), goal(90, 1, 2, -1, 0, 3)],
    }])
    const flow = flows.get(5)!
    expect(flow.subs.filter((item) => item.polish).map((item) => subStateOf(flow, item))).toEqual(['trail', 'draw', 'draw', 'lead'])
  })

  it('przebieg niepewny (gole w danych niezgodne z wynikiem) — bez wyniku', () => {
    const m = { ...match(6, '2023-06-20'), homeGoals: 2, awayGoals: 0 }
    const flow = flowsOf([{ match: m, lineup: lineup(XI), subs: [sub(60, 9, 11)], goals: [goal(30, 1, 9)] }]).get(6)!
    expect(subStateOf(flow, flow.subs[0])).toBeNull()
  })
})

describe('rekordy', () => {
  it('zmiany, przerwa, najwcześniejsza zmiana, rotacja i debiutanci', () => {
    const a = match(0, '2020-01-01')
    const b = match(1, '2020-02-01')
    const flows = flowsOf([
      { match: a, lineup: lineup(XI) },
      { match: b, lineup: lineup([0, 1, 2, 3, 4, 5, 6, 7, 8, 11, 12]), subs: [sub(46, 3, 13), sub(30, 4, 14, 0), rivalSub(80), rivalSub(85)] },
    ])
    const rotation = rotationMap([a, b], flows).rotations.get(1) ?? null
    const debuts = debutMap([a, b], flows)
    const squad = matchSquad(flows.get(1)!, debuts.get(1), rotation)
    expect(squadRecordValue('subsTotal', squad)).toEqual({ value: 4, text: '4', detail: 'Polska 2, rywal 2' })
    expect(squadRecordValue('halftime', squad)?.detail).toBe('J. A13')
    expect(squadRecordValue('earliest', squad)).toEqual({ value: -3000, text: "30'", detail: 'wszedł J. A14, zszedł J. A04' })
    expect([squadRecordValue('rotationMax', squad)?.value, squadRecordValue('rotationMin', squad)?.value]).toEqual([2, -2])
    expect(squadRecordValue('debutants', squad)?.text).toBe('4')
    expect(squadRecordValue('fewestPoland', matchSquad(flows.get(0)!, debuts.get(0), null))).toEqual({ value: -0, text: '0', detail: null })
    expect(squadRecordValue('subsPoland', matchSquad(flows.get(0)!, debuts.get(0), null))).toBeNull()
  })
})
