// Mecze → Skład (2026-12-22, propozycja zaakceptowana przez użytkownika): skład Polski w meczu — formacja, zmiany w meczu
// (Polska z nazwiskami, rywal — liczba i minuty), rotacja składu z meczu na mecz, debiutanci i zawodnicy użyci w meczu.
// Liczone w przeglądarce ze zbioru „podsumowanie meczu” w formacie 5 (migracja 100): wyjściowy skład Polski z pozycjami
// i opaską oraz nazwiska przy zmianach Polski (lib/public/matches/summary.ts → MatchFlow).
//
// Zasady (decyzje użytkownika 2026-12-22):
// - Rotacja składu = ilu zawodników 1. składu nie zaczynało poprzedniego meczu (oba mecze z pełną jedenastką). Dwa tryby
//   (decyzje użytkownika 2026-12-22, etap 2): „mecz po meczu” (domyślnie) — poprzedni mecz reprezentacji w ogóle;
//   „w edycji” — mecz MŚ / ME / LN porównujemy z poprzednim meczem tej samej edycji i fazy (eliminacje z barażami albo
//   turniej; pierwszy mecz fazy — bez porównania), towarzyski, IO i nieoficjalny — z poprzednim meczem
//   (lib/public/matches/editions.ts). Filtry i szukaj tylko ukrywają wiersze — nie zmieniają, z czym mecz jest
//   porównywany (dawny łańcuch z filtrów Rozgrywki / Etap zastąpiony trybem „w edycji”). Ta sama zasada u Trenerów
//   (tam dodatkowo w obrębie kadencji).
// - Debiutant = pierwszy mecz na boisku (1. skład albo wejście z ławki) ze wszystkich meczów liczonych do statystyk, bez
//   filtrów — jak Piłkarze → Debiuty.
// - Formacja = obrońcy-pomocnicy-napastnicy 1. składu (4 linie: 4-2-3-1 to 4-5-1) — tylko przy 11 zawodnikach, jednym
//   bramkarzu i znanych pozycjach (jak Jedenastka, lib/public/players/bestEleven.ts).
// - Zmiany w przerwie = zmiany zapisane w 46. minucie (bez doliczonego czasu).
// - Doświadczenie 1. składu (prośba użytkownika 2026-12-22) = suma występów w reprezentacji zawodników 1. składu przed
//   meczem (występ = mecz na boisku: 1. skład albo wejście z ławki), ze wszystkich meczów liczonych do statystyk, bez
//   filtrów — jak debiutanci; tylko mecze z pełną jedenastką. Obok — doświadczenie zmienników (wchodzących z ławki)
//   i przedziały po 100 występów (widok Wg doświadczenia).
// - Zmiana bramkarza (prośba użytkownika 2026-12-22) = zmiana Polski, w której zszedł bramkarz 1. składu albo wszedł
//   bramkarz — zawodnik, który w innym meczu zaczynał w bramce (bramkarz z ławki po czerwonej kartce wchodzi za gracza
//   z pola, np. P. Tytoń za R. Rybusa na ME 2012).
// - Zmiennicy (widok Zmiennicy zamiast Wg minut, decyzje użytkownika 2026-12-22): gol zmiennika = gol Polaka, który w tym
//   meczu wszedł z ławki (także z karnego, bez samobójczych) — jak Piłkarze → Gole → Z ławki; asysta zmiennika — asysta
//   takiego zawodnika. Punkty dzięki zmiennikom = punkty Polski w meczu minus punkty bez goli zmienników (wynik po
//   dogrywce; seria karnych = remis): remis → wygrana +2, porażka → remis +1, porażka → wygrana +3.

import { goalsOfSide, otherSide, type PublicMatch } from '@/lib/public/matches/catalog'
import type { FlowGoal, FlowSub, MatchFlow, ResultState } from '@/lib/public/matches/results'
import type { RecordValue } from '@/lib/public/matches/goals'
import { formatGoalMinute, type SummaryLineupPlayer, type SummaryPerson } from '@/lib/public/matches/summary'
import type { PlayerPosition } from '@/lib/public/players/players'
import { comparePeopleByName, shortDisplayName } from '@/lib/public/people'
import { editionPhaseLabel, rotationEditionKey } from '@/lib/public/matches/editions'

export const FULL_XI = 11

export function hasFullLineup(flow: MatchFlow): boolean {
  return flow.lineup.length === FULL_XI
}

// ---------------------------------------------------------------------------
// Formacja i linie
// ---------------------------------------------------------------------------

// „4-4-2”; null — skład niepełny, bez jednego bramkarza albo z zawodnikiem bez pozycji.
export function formationOf(lineup: readonly SummaryLineupPlayer[]): string | null {
  if (lineup.length !== FULL_XI) return null
  const counts: Record<PlayerPosition, number> = { GK: 0, DEF: 0, MID: 0, ATT: 0 }
  for (const player of lineup) {
    if (!player.position) return null
    counts[player.position] += 1
  }
  if (counts.GK !== 1 || counts.DEF + counts.MID + counts.ATT !== FULL_XI - 1) return null
  return `${counts.DEF}-${counts.MID}-${counts.ATT}`
}

export const LINE_ORDER: readonly (PlayerPosition | null)[] = ['GK', 'DEF', 'MID', 'ATT', null]
export type LineupLine = { position: PlayerPosition | null; players: SummaryLineupPlayer[] }

// Linie 1. składu (bramkarz, obrońcy, pomocnicy, napastnicy, bez pozycji) — tylko niepuste; w linii po nazwisku.
export function lineupLines(lineup: readonly SummaryLineupPlayer[]): LineupLine[] {
  return LINE_ORDER.map((position) => ({
    position,
    players: lineup.filter((player) => player.position === position).sort((a, b) => comparePeopleByName(a.person, b.person)),
  })).filter((line) => line.players.length > 0)
}

export function captainOf(lineup: readonly SummaryLineupPlayer[]): SummaryPerson | null {
  return lineup.find((player) => player.captain)?.person ?? null
}

// ---------------------------------------------------------------------------
// Zmiany
// ---------------------------------------------------------------------------

export function polandSubs(flow: MatchFlow): FlowSub[] {
  return flow.subs.filter((sub) => sub.polish)
}

export function rivalSubs(flow: MatchFlow): FlowSub[] {
  return flow.subs.filter((sub) => !sub.polish)
}

export const HALFTIME_MINUTE = 46

export function isHalftimeSub(sub: { minute: number | null; extra: number }): boolean {
  return sub.minute === HALFTIME_MINUTE && sub.extra === 0
}

// Przedziały minut zmian: jak w Golach i Kartkach (po 15 minut, doliczony czas w ostatnim przedziale połowy, dogrywka
// osobno), a przerwa (46. minuta) — osobny przedział między połowami.
export type SubBucket = { key: string; label: string; title: string; order: number }
export const SUB_BUCKETS: readonly SubBucket[] = [
  { key: '1-15', label: '1–15', title: 'Od 1. do 15. minuty', order: 1 },
  { key: '16-30', label: '16–30', title: 'Od 16. do 30. minuty', order: 2 },
  { key: '31-45', label: '31–45+', title: 'Od 31. minuty do końca 1. połowy (z doliczonym czasem)', order: 3 },
  { key: 'ht', label: 'Przerwa', title: 'W przerwie — zmiany zapisane w 46. minucie', order: 4 },
  { key: '47-60', label: '47–60', title: 'Od 47. do 60. minuty', order: 5 },
  { key: '61-75', label: '61–75', title: 'Od 61. do 75. minuty', order: 6 },
  { key: '76-90', label: '76–90+', title: 'Od 76. minuty do końca 2. połowy (z doliczonym czasem)', order: 7 },
  { key: 'et', label: 'Dogrywka', title: 'Dogrywka (od 91. minuty, także w przerwie przed dogrywką)', order: 8 },
]

// Przedział zmiany; null — zmiana bez minuty w danych.
export function subBucketOf(sub: { minute: number | null; extra: number }): SubBucket | null {
  const minute = sub.minute
  if (minute === null) return null
  if (minute <= 15) return SUB_BUCKETS[0]
  if (minute <= 30) return SUB_BUCKETS[1]
  if (minute <= 45) return SUB_BUCKETS[2]
  if (isHalftimeSub(sub)) return SUB_BUCKETS[3]
  if (minute <= 60) return SUB_BUCKETS[4]
  if (minute <= 75) return SUB_BUCKETS[5]
  if (minute <= 90) return SUB_BUCKETS[6]
  return SUB_BUCKETS[7]
}

// Wynik w chwili zmiany (Zmiennicy → Wg minut, „Kiedy Polska zmienia”; 2026-12-22): stan meczu z perspektywy Polski
// z goli przed zmianą. Gol jest przed zmianą, gdy padł we wcześniejszej minucie (doliczony czas należy do swojej minuty:
// 45+2′ — przed zmianą w przerwie, 46′), a w tej samej minucie i doliczonej — gdy ma wcześniejszą kolejność zdarzeń
// (obie znane); bez kolejności — po zmianie (wejście i gol w tej samej minucie: zmiennik strzelił po wejściu). null —
// zmiana bez minuty albo przebieg niepewny (liczba goli w danych niezgodna z wynikiem, gol bez minuty).
export function subStateOf(flow: MatchFlow, sub: FlowSub): ResultState | null {
  if (sub.minute === null || !flow.complete) return null
  let diff = 0
  for (const goal of flow.goals) {
    if (goal.minute === null) return null
    const before = goal.minute < sub.minute
      || (goal.minute === sub.minute && (goal.extra < sub.extra || (goal.extra === sub.extra && goal.order > 0 && sub.order > 0 && goal.order < sub.order)))
    if (before) diff = goal.scoreFor - goal.scoreAgainst
  }
  return diff > 0 ? 'lead' : diff < 0 ? 'trail' : 'draw'
}

// Pierwsza zmiana Polski w meczu (najwcześniejsza z minutą; kolejność zmian w zbiorze — po minucie).
export function firstPolandSub(flow: MatchFlow): FlowSub | null {
  let best: FlowSub | null = null
  for (const sub of flow.subs) {
    if (!sub.polish || sub.minute === null) continue
    if (!best || sub.minute * 100 + sub.extra < (best.minute ?? 0) * 100 + best.extra) best = sub
  }
  return best
}

const nameOf = (person: SummaryPerson | null, unknown: string) => (person ? shortDisplayName(person) : unknown)

// „60' wszedł A. Nowak, zszedł B. Kowalski” (dymki); bez nazwisk w danych — „zawodnik nieznany”.
export function subLine(sub: FlowSub): string {
  const minute = sub.minute !== null ? `${formatGoalMinute(sub)} ` : ''
  if (!sub.polish) return `${minute}zmiana rywala`
  return `${minute}wszedł ${nameOf(sub.on, 'zawodnik nieznany')}, zszedł ${nameOf(sub.off, 'zawodnik nieznany')}`
}

// Polacy, którzy zagrali w meczu: 1. skład i wchodzący z ławki (bez powtórzeń).
export function playersUsed(flow: MatchFlow): SummaryPerson[] {
  const seen = new Map<string, SummaryPerson>()
  for (const player of flow.lineup) seen.set(player.person.id, player.person)
  for (const sub of flow.subs) {
    if (sub.polish && sub.on && !seen.has(sub.on.id)) seen.set(sub.on.id, sub.on)
  }
  return [...seen.values()]
}

// ---------------------------------------------------------------------------
// Debiutanci
// ---------------------------------------------------------------------------

// `start` — debiut w 1. składzie; inaczej wejście z ławki w minucie `minute` (null — bez minuty w danych).
export type DebutEntry = { person: SummaryPerson; start: boolean; minute: number | null; extra: number }

const chronological = (a: PublicMatch, b: PublicMatch) => (a.date !== b.date ? (a.date < b.date ? -1 : 1) : a.idx - b.idx)

// Debiutanci każdego meczu: pierwszy mecz na boisku ze wszystkich meczów z przebiegiem (bez filtrów). W meczu — najpierw
// 1. skład (po nazwisku), potem wchodzący w kolejności zmian.
export function debutMap(matches: readonly PublicMatch[], flows: ReadonlyMap<number, MatchFlow>): Map<number, DebutEntry[]> {
  const seen = new Set<string>()
  const result = new Map<number, DebutEntry[]>()
  const ordered = matches.filter((match) => flows.has(match.idx)).sort(chronological)
  for (const match of ordered) {
    const flow = flows.get(match.idx)
    if (!flow) continue
    const list: DebutEntry[] = []
    const starters = [...flow.lineup].sort((a, b) => comparePeopleByName(a.person, b.person))
    for (const player of starters) {
      if (seen.has(player.person.id)) continue
      seen.add(player.person.id)
      list.push({ person: player.person, start: true, minute: null, extra: 0 })
    }
    for (const sub of flow.subs) {
      if (!sub.polish || !sub.on || seen.has(sub.on.id)) continue
      seen.add(sub.on.id)
      list.push({ person: sub.on, start: false, minute: sub.minute, extra: sub.extra })
    }
    if (list.length > 0) result.set(match.idx, list)
  }
  return result
}

// ---------------------------------------------------------------------------
// Doświadczenie 1. składu
// ---------------------------------------------------------------------------

// `caps` — występy w reprezentacji przed meczem (debiutant — 0); zawodnicy od najwięcej występów, przy równych po nazwisku.
export type ExperiencePlayer = { person: SummaryPerson; caps: number }
// `bench` — zmiennicy Polski (weszli z ławki, spoza 1. składu): razem występów przed meczem i ilu ich było (wykres
// „1. skład i zmiennicy” Wg lat / Wg dekad — na zawodnika; prośba użytkownika 2026-12-22).
export type Experience = { total: number; players: ExperiencePlayer[]; bench: { caps: number; players: number } }

// Doświadczenie 1. składu każdego meczu z pełną jedenastką: kolejność meczów jak u debiutantów (data, potem numer meczu),
// występ liczy się po meczu — także zawodnikom spoza listy wyjściowej, którzy weszli z ławki.
export function experienceMap(matches: readonly PublicMatch[], flows: ReadonlyMap<number, MatchFlow>): Map<number, Experience> {
  const caps = new Map<string, number>()
  const result = new Map<number, Experience>()
  const ordered = matches.filter((match) => flows.has(match.idx)).sort(chronological)
  for (const match of ordered) {
    const flow = flows.get(match.idx)
    if (!flow) continue
    if (hasFullLineup(flow)) {
      const players = flow.lineup
        .map((player) => ({ person: player.person, caps: caps.get(player.person.id) ?? 0 }))
        .sort((a, b) => b.caps - a.caps || comparePeopleByName(a.person, b.person))
      const starters = new Set(players.map((player) => player.person.id))
      const bench = new Set<string>()
      let benchCaps = 0
      for (const sub of polandSubs(flow)) {
        if (!sub.on || starters.has(sub.on.id) || bench.has(sub.on.id)) continue
        bench.add(sub.on.id)
        benchCaps += caps.get(sub.on.id) ?? 0
      }
      result.set(match.idx, { total: players.reduce((sum, player) => sum + player.caps, 0), players, bench: { caps: benchCaps, players: bench.size } })
    }
    for (const person of playersUsed(flow)) caps.set(person.id, (caps.get(person.id) ?? 0) + 1)
  }
  return result
}

// Średnio na zawodnika 1. składu, z jednym miejscem po przecinku („37,5”).
export function experiencePerPlayer(total: number): string {
  return (total / FULL_XI).toFixed(1).replace('.', ',')
}

// Przedziały doświadczenia — widok Wg doświadczenia (prośba użytkownika 2026-12-22): średnio na zawodnika 1. składu
// co 10 występów („poniżej 10”, „10–19”, …), od 50 — jeden przedział (rekord to 60,2). Najpierw były po 100 występów
// razem — użytkownik wolał średnią na piłkarza (ten sam dzień). Przedział z liczb całkowitych: 10–19 = razem 110–219
// (średnio od 10,0 do 19,9). `order` — miejsce na liście (od najmniej ogranych).
export type ExperienceBucket = { key: string; order: number; from: number; to: number | null; label: string; short: string; title: string }

const EXPERIENCE_STEP = 10
const EXPERIENCE_LAST_FROM = 50

export const EXPERIENCE_BUCKETS: readonly ExperienceBucket[] = Array.from({ length: EXPERIENCE_LAST_FROM / EXPERIENCE_STEP + 1 }, (_, order) => {
  const from = order * EXPERIENCE_STEP
  const to = from >= EXPERIENCE_LAST_FROM ? null : from + EXPERIENCE_STEP - 1
  const label = from === 0 ? `poniżej ${EXPERIENCE_STEP}` : to === null ? `${from} i więcej` : `${from}–${to}`
  const totals = from === 0
    ? `do ${EXPERIENCE_STEP * FULL_XI - 1}`
    : to === null ? `od ${from * FULL_XI}` : `${from * FULL_XI}–${(to + 1) * FULL_XI - 1}`
  return {
    key: String(from),
    order,
    from,
    to,
    label,
    short: from === 0 ? `<${EXPERIENCE_STEP}` : to === null ? `${from}+` : label,
    title: `Zawodnicy 1. składu mieli przed meczem średnio ${label} występów w reprezentacji (razem ${totals})`,
  }
})

// Przedział meczu z sumy występów 1. składu (`Experience.total`).
export function experienceBucketOf(total: number): ExperienceBucket {
  const order = Math.floor(total / (EXPERIENCE_STEP * FULL_XI))
  return EXPERIENCE_BUCKETS[Math.min(EXPERIENCE_BUCKETS.length - 1, Math.max(0, order))]
}

// „R. Lewandowski 158, W. Szczęsny 84, …” (dymki).
export function experienceLine(experience: Experience): string {
  return experience.players.map((player) => `${shortDisplayName(player.person)} ${player.caps}`).join(', ')
}

// ---------------------------------------------------------------------------
// Zmiana bramkarza
// ---------------------------------------------------------------------------

// Bramkarze: zawodnicy, którzy w którymkolwiek meczu zaczynali w bramce (pozycja w 1. składzie).
export function keeperIds(flows: ReadonlyMap<number, MatchFlow>): Set<string> {
  const ids = new Set<string>()
  for (const flow of flows.values()) {
    for (const player of flow.lineup) if (player.position === 'GK') ids.add(player.person.id)
  }
  return ids
}

// Zmiany bramkarza Polski w meczu: zszedł bramkarz 1. składu albo wszedł bramkarz (`keepers`).
export function keeperSubs(flow: MatchFlow, keepers: ReadonlySet<string>): FlowSub[] {
  const starter = flow.lineup.find((player) => player.position === 'GK')?.person.id ?? null
  return polandSubs(flow).filter((sub) => (sub.off !== null && sub.off.id === starter) || (sub.on !== null && keepers.has(sub.on.id)))
}

export function debutLine(debut: DebutEntry): string {
  const name = shortDisplayName(debut.person)
  if (debut.start) return `${name} (1. skład)`
  return debut.minute !== null ? `${name} (wszedł ${formatGoalMinute(debut)})` : `${name} (z ławki)`
}

// ---------------------------------------------------------------------------
// Rotacja składu
// ---------------------------------------------------------------------------

// „mecz po meczu” (poprzedni mecz w ogóle) albo „w edycji” (poprzedni mecz tej samej edycji i fazy MŚ / ME / LN).
export type RotationMode = 'match' | 'edition'

// Względem poprzedniego meczu: nowi w 1. składzie i ci, którzy z niego wypadli (po nazwisku); `newCoach` — inny trener
// Polski niż w poprzednim meczu; `phase` — w trybie „w edycji” faza edycji, w której porównujemy („ME 2024 / eliminacje”;
// null — mecz bez edycji albo tryb mecz po meczu).
export type Rotation = { previous: PublicMatch; count: number; newcomers: SummaryPerson[]; dropped: SummaryPerson[]; newCoach: boolean; phase: string | null }

// Mecz bez porównania — powód do dymku „–”: pierwszy mecz (w trybie „w edycji” — pierwszy mecz fazy edycji, `phase`),
// mecz bez pełnej jedenastki w danych albo poprzedni mecz bez niej.
export type RotationGap = { kind: 'first'; phase: string | null } | { kind: 'noLineup' } | { kind: 'prevNoLineup'; previous: PublicMatch }
export type RotationIndex = { rotations: Map<number, Rotation>; gaps: Map<number, RotationGap> }

// `matches` — rozegrane mecze reprezentacji, w dowolnej kolejności; para liczy się, gdy oba mecze mają pełną jedenastkę
// w danych (inaczej mecz bez rotacji, a następny porównuje się z nim — też bez rotacji).
// Nowy trener — tylko gdy obaj są znani i się różnią (mecz bez wpisanego trenera to brak danych, nie zmiana trenera).
function newCoachBetween(previous: PublicMatch, match: PublicMatch): boolean {
  return previous.polandCoach !== null && match.polandCoach !== null && previous.polandCoach !== match.polandCoach
}

export function rotationMap(matches: readonly PublicMatch[], flows: ReadonlyMap<number, MatchFlow>, mode: RotationMode = 'match'): RotationIndex {
  const rotations = new Map<number, Rotation>()
  const gaps = new Map<number, RotationGap>()
  const ordered = matches.filter((match) => flows.has(match.idx)).sort(chronological)
  let lastMatch: PublicMatch | null = null
  const lastInPhase = new Map<string, PublicMatch>()
  for (const match of ordered) {
    const key = mode === 'edition' ? rotationEditionKey(match) : null
    const phase = key === null ? null : editionPhaseLabel(match)
    const previous = key === null ? lastMatch : lastInPhase.get(key) ?? null
    lastMatch = match
    if (key !== null) lastInPhase.set(key, match)
    const now = flows.get(match.idx)
    if (!now || !hasFullLineup(now)) {
      gaps.set(match.idx, { kind: 'noLineup' })
      continue
    }
    if (!previous) {
      gaps.set(match.idx, { kind: 'first', phase })
      continue
    }
    const before = flows.get(previous.idx)
    if (!before || !hasFullLineup(before)) {
      gaps.set(match.idx, { kind: 'prevNoLineup', previous })
      continue
    }
    const beforeIds = new Set(before.lineup.map((player) => player.person.id))
    const nowIds = new Set(now.lineup.map((player) => player.person.id))
    const newcomers = now.lineup.filter((player) => !beforeIds.has(player.person.id)).map((player) => player.person).sort(comparePeopleByName)
    const dropped = before.lineup.filter((player) => !nowIds.has(player.person.id)).map((player) => player.person).sort(comparePeopleByName)
    rotations.set(match.idx, { previous, count: newcomers.length, newcomers, dropped, newCoach: newCoachBetween(previous, match), phase })
  }
  return { rotations, gaps }
}

// ---------------------------------------------------------------------------
// Zmiennicy
// ---------------------------------------------------------------------------

// `after` — minuty od wejścia do gola (doliczony czas liczony jak kolejne minuty; null — bez minuty w danych).
export type BenchGoal = { goal: FlowGoal; sub: FlowSub; after: number | null }
export type BenchAssist = { goal: FlowGoal; sub: FlowSub }
export type BenchOutcome = 'W' | 'D' | 'L'
// Co zmieniły gole zmienników: wynik bez nich → wynik meczu.
export type BenchEffect = 'lossToWin' | 'drawToWin' | 'lossToDraw' | 'winAnyway' | 'lossAnyway'
export type Bench = {
  goals: BenchGoal[]
  assists: BenchAssist[]
  // Wynik bez goli zmienników (gole gospodarza i gościa); null — bez goli zmienników albo bez wyniku meczu.
  without: { home: number; away: number } | null
  outcome: BenchOutcome | null
  outcomeWithout: BenchOutcome | null
  // Punkty dzięki golom zmienników (0 — bez goli albo gole nie zmieniły wyniku).
  points: number
  effect: BenchEffect | null
}

export const BENCH_EFFECTS: ReadonlyArray<{ key: BenchEffect; label: string; short: string; points: number; title: string }> = [
  { key: 'lossToWin', label: 'Porażka → wygrana', short: 'P → Z', points: 3, title: 'Bez goli zmienników Polska by przegrała, z nimi wygrała (+3 pkt)' },
  { key: 'drawToWin', label: 'Remis → wygrana', short: 'R → Z', points: 2, title: 'Bez goli zmienników byłby remis, z nimi Polska wygrała (+2 pkt)' },
  { key: 'lossToDraw', label: 'Porażka → remis', short: 'P → R', points: 1, title: 'Bez goli zmienników Polska by przegrała, z nimi zremisowała (+1 pkt)' },
  { key: 'winAnyway', label: 'Wygrana i bez nich', short: 'Z i tak', points: 0, title: 'Polska wygrałaby także bez goli zmienników' },
  { key: 'lossAnyway', label: 'Porażka mimo nich', short: 'P i tak', points: 0, title: 'Polska przegrała mimo goli zmienników' },
]

export const BENCH_OUTCOME_WORDS: Record<BenchOutcome, string> = { W: 'wygrana', D: 'remis', L: 'porażka' }

const outcomeOf = (own: number, other: number): BenchOutcome => (own > other ? 'W' : own === other ? 'D' : 'L')
const pointsOf = (outcome: BenchOutcome) => (outcome === 'W' ? 3 : outcome === 'D' ? 1 : 0)

// Wynik bez goli zmienników: `own` / `other` — bramki Polski i rywala (wynik meczu, karne = remis), `goals` — gole
// zmienników (> 0). Wspólne dla Mecze → Skład i Trenerzy → Zawodnicy → Zmiennicy (tam z rekordów piłkarzy).
export type BenchResult = { ownWithout: number; outcome: BenchOutcome; outcomeWithout: BenchOutcome; points: number; effect: BenchEffect }

export function benchResult(own: number, other: number, goals: number): BenchResult {
  const outcome = outcomeOf(own, other)
  const ownWithout = Math.max(0, own - goals)
  const outcomeWithout = outcomeOf(ownWithout, other)
  const effect: BenchEffect = outcome === 'W'
    ? outcomeWithout === 'W' ? 'winAnyway' : outcomeWithout === 'D' ? 'drawToWin' : 'lossToWin'
    : outcome === 'D' ? 'lossToDraw' : 'lossAnyway'
  return { ownWithout, outcome, outcomeWithout, points: pointsOf(outcome) - pointsOf(outcomeWithout), effect }
}

const elapsedOf = (event: { minute: number | null; extra: number }) => (event.minute === null ? null : event.minute + event.extra)

// Gole i asysty zmienników Polski w meczu; `match` — wynik (bez niego: bez wyniku bez goli i punktów).
export function benchOf(flow: MatchFlow, match: PublicMatch | null): Bench {
  const starters = new Set(flow.lineup.map((player) => player.person.id))
  const entered = new Map<string, FlowSub>()
  for (const sub of flow.subs) {
    if (sub.polish && sub.on && !starters.has(sub.on.id) && !entered.has(sub.on.id)) entered.set(sub.on.id, sub)
  }
  const goals: BenchGoal[] = []
  const assists: BenchAssist[] = []
  for (const goal of flow.goals) {
    if (!goal.polish) continue
    const scorerSub = goal.kind !== 'own' && goal.scorer ? entered.get(goal.scorer.id) : undefined
    if (scorerSub) {
      const at = elapsedOf(goal)
      const on = elapsedOf(scorerSub)
      goals.push({ goal, sub: scorerSub, after: at !== null && on !== null ? Math.max(0, at - on) : null })
    }
    const assistSub = goal.assist ? entered.get(goal.assist.id) : undefined
    if (assistSub) assists.push({ goal, sub: assistSub })
  }
  const empty: Bench = { goals, assists, without: null, outcome: null, outcomeWithout: null, points: 0, effect: null }
  if (!match || match.homeGoals === null || match.awayGoals === null || match.polandSide === 0) return empty
  const own = goalsOfSide(match, match.polandSide)
  const other = goalsOfSide(match, otherSide(match.polandSide))
  if (goals.length === 0) return { ...empty, outcome: outcomeOf(own, other) }
  const { ownWithout, outcome, outcomeWithout, points, effect } = benchResult(own, other, goals.length)
  return {
    goals,
    assists,
    without: match.polandSide === 1 ? { home: ownWithout, away: other } : { home: other, away: ownWithout },
    outcome,
    outcomeWithout,
    points,
    effect,
  }
}

// „J. Kamiński 72'” — strzelec gola zmiennika z minutą (karny — „(k.)”).
export function benchGoalLine(item: BenchGoal): string {
  const minute = item.goal.minute !== null ? ` ${formatGoalMinute(item.goal)}` : ''
  return `${nameOf(item.goal.scorer, 'zawodnik nieznany')}${minute}${item.goal.kind === 'penalty' ? ' (k.)' : ''}`
}

// ---------------------------------------------------------------------------
// Skład meczu
// ---------------------------------------------------------------------------

export type MatchSquad = {
  full: boolean
  formation: string | null
  captain: SummaryPerson | null
  poland: FlowSub[]
  rival: FlowSub[]
  // Zmiany Polski w przerwie (46. minuta).
  halftime: number
  // Polacy, którzy zagrali (1. skład i wchodzący).
  players: number
  debutants: DebutEntry[]
  rotation: Rotation | null
  // Doświadczenie 1. składu (null — skład niepełny); zmiany bramkarza Polski.
  experience: Experience | null
  keeperSubs: FlowSub[]
  // Gole i asysty zmienników, wynik bez ich goli i punkty, które dały (widok Zmiennicy).
  bench: Bench
}

// match — wynik meczu (punkty dzięki zmiennikom); bez niego — tylko gole i asysty zmienników.
export type MatchSquadExtras = { experience?: Experience | null; keepers?: ReadonlySet<string>; match?: PublicMatch | null }

export function matchSquad(flow: MatchFlow, debutants: readonly DebutEntry[] | undefined, rotation: Rotation | null, extras: MatchSquadExtras = {}): MatchSquad {
  const poland = polandSubs(flow)
  return {
    full: hasFullLineup(flow),
    formation: formationOf(flow.lineup),
    captain: captainOf(flow.lineup),
    poland,
    rival: rivalSubs(flow),
    halftime: poland.filter(isHalftimeSub).length,
    players: playersUsed(flow).length,
    debutants: debutants ? [...debutants] : [],
    rotation,
    experience: extras.experience ?? null,
    keeperSubs: keeperSubs(flow, extras.keepers ?? new Set()),
    bench: benchOf(flow, extras.match ?? null),
  }
}

// Serie meczów tym samym składem (Rekordy, prośba użytkownika 2026-12-22): mecze listy, z których każdy następny miał
// rotację 0 względem poprzedniego meczu serii — meczu, z którym go porównujemy (mecz po meczu: poprzedni mecz w ogóle;
// w edycji: poprzedni mecz tej samej fazy edycji, więc towarzyskie pomiędzy serii nie przerywają). Mecz porównania ukryty
// filtrem albo szukaj przerywa serię. Zwraca serie co najmniej dwóch meczów (od najstarszego), w kolejności końca serii;
// w trybie „w edycji” dwie serie mogą mieć wspólny początek (towarzyski i mecz edycji po tym samym meczu).
export function sameLineupRuns<T>(items: readonly T[], matchOf: (item: T) => PublicMatch, rotationOf: (item: T) => Rotation | null): T[][] {
  const ordered = [...items].sort((a, b) => chronological(matchOf(a), matchOf(b)))
  const runAt = new Map<number, T[]>()
  const extended = new Set<number>()
  for (const item of ordered) {
    const rotation = rotationOf(item)
    const prior = rotation && rotation.count === 0 ? runAt.get(rotation.previous.idx) : undefined
    if (prior && rotation) extended.add(rotation.previous.idx)
    runAt.set(matchOf(item).idx, prior ? [...prior, item] : [item])
  }
  return [...runAt].filter(([idx, run]) => run.length > 1 && !extended.has(idx)).map(([, run]) => run)
}

// ---------------------------------------------------------------------------
// Rekordy
// ---------------------------------------------------------------------------

export type SquadRecordKey =
  | 'subsTotal' | 'subsPoland' | 'subsRival' | 'fewestPoland' | 'halftime' | 'earliest' | 'keeper' | 'rotationMax' | 'rotationMin'
  | 'experienceMax' | 'experienceMin' | 'debutants' | 'benchGoals' | 'benchFastest'

const listNames = (people: readonly SummaryPerson[], max = 3) =>
  `${people.slice(0, max).map((person) => shortDisplayName(person)).join(', ')}${people.length > max ? ` i jeszcze ${people.length - max}` : ''}`

// Wartość rekordu meczu (większa = lepsza; „najmniej” i „najwcześniej” — wartość ujemna); null — mecz się nie liczy.
export function squadRecordValue(key: SquadRecordKey, squad: MatchSquad): RecordValue | null {
  switch (key) {
    case 'subsTotal': {
      const total = squad.poland.length + squad.rival.length
      return total ? { value: total, text: String(total), detail: `Polska ${squad.poland.length}, rywal ${squad.rival.length}` } : null
    }
    case 'subsPoland':
      return squad.poland.length ? { value: squad.poland.length, text: String(squad.poland.length), detail: null } : null
    case 'subsRival':
      return squad.rival.length ? { value: squad.rival.length, text: String(squad.rival.length), detail: null } : null
    case 'fewestPoland':
      // Tylko mecze z pełnym składem w danych (bez składu nie wiadomo, czy zmian nie było).
      return squad.full ? { value: -squad.poland.length, text: String(squad.poland.length), detail: null } : null
    case 'halftime':
      return squad.halftime ? { value: squad.halftime, text: String(squad.halftime), detail: listNames(squad.poland.filter(isHalftimeSub).flatMap((sub) => (sub.on ? [sub.on] : []))) } : null
    case 'earliest': {
      let first: FlowSub | null = null
      for (const sub of squad.poland) {
        if (sub.minute !== null && (!first || sub.minute * 100 + sub.extra < (first.minute ?? 0) * 100 + first.extra)) first = sub
      }
      if (!first || first.minute === null) return null
      return { value: -(first.minute * 100 + first.extra), text: formatGoalMinute(first), detail: `wszedł ${nameOf(first.on, 'zawodnik nieznany')}, zszedł ${nameOf(first.off, 'zawodnik nieznany')}` }
    }
    case 'keeper': {
      // Wiersze rozwinięcia rekordu „Zmiana bramkarza” (wiersz rekordu to liczba meczów — MatchSquadTab): minuta pierwszej
      // takiej zmiany, kto wszedł i kto zszedł.
      const first = squad.keeperSubs[0]
      if (!first) return null
      const more = squad.keeperSubs.length > 1 ? `; jeszcze ${squad.keeperSubs.length - 1}` : ''
      return { value: squad.keeperSubs.length, text: first.minute !== null ? formatGoalMinute(first) : '–', detail: `wszedł ${nameOf(first.on, 'zawodnik nieznany')}, zszedł ${nameOf(first.off, 'zawodnik nieznany')}${more}` }
    }
    case 'experienceMax':
    case 'experienceMin': {
      const experience = squad.experience
      if (!experience) return null
      const top = experience.players[0]
      // Sami debiutanci (pierwszy mecz w historii) — bez „najwięcej … (0)”.
      const detail = top.caps === 0
        ? 'cały 1. skład w debiucie'
        : `razem ${experience.total}; najwięcej ${shortDisplayName(top.person)} (${top.caps})`
      // Średnio na zawodnika 1. składu (decyzja użytkownika 2026-12-22: wszędzie na zawodnika), razem — w dopisku.
      return { value: key === 'experienceMax' ? experience.total : -experience.total, text: experiencePerPlayer(experience.total), detail }
    }
    case 'rotationMax':
    case 'rotationMin': {
      const rotation = squad.rotation
      if (!rotation) return null
      const detail = `względem meczu ${rotation.previous.homeTeamName} – ${rotation.previous.awayTeamName}${rotation.newCoach ? ' (nowy trener)' : ''}`
      return { value: key === 'rotationMax' ? rotation.count : -rotation.count, text: String(rotation.count), detail }
    }
    case 'debutants':
      return squad.debutants.length ? { value: squad.debutants.length, text: String(squad.debutants.length), detail: listNames(squad.debutants.map((debut) => debut.person)) } : null
    case 'benchGoals': {
      const goals = squad.bench.goals
      return goals.length ? { value: goals.length, text: String(goals.length), detail: goals.map(benchGoalLine).join(', ') } : null
    }
    case 'benchFastest': {
      // Najmniej minut od wejścia do gola; przy remisie — pierwszy taki gol w meczu.
      let best: BenchGoal | null = null
      for (const item of squad.bench.goals) {
        if (item.after !== null && (!best || item.after < (best.after ?? Infinity))) best = item
      }
      if (!best || best.after === null) return null
      const entered = best.sub.minute !== null ? formatGoalMinute(best.sub) : '–'
      const detail = best.after === 0
        ? `${benchGoalLine(best)} — gol w minucie wejścia`
        : `${nameOf(best.goal.scorer, 'zawodnik nieznany')} — wszedł ${entered}, gol ${best.goal.minute !== null ? formatGoalMinute(best.goal) : '–'}`
      return { value: -best.after, text: `${best.after} min`, detail }
    }
  }
}
