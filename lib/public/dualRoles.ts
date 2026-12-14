// Osoby w dwóch rolach (2026-12-14): piłkarz, który był też trenerem, i trener, który był też piłkarzem — zawsze po tej
// samej stronie: Polska — grał dla Polski i prowadził Polskę; Rywale — grał przeciw Polsce i prowadził rywala Polski
// (przypadków „grał dla Polski, prowadził rywala” w danych nie ma). Karty Piłkarze (Ogólne → „Też trener”, znaczek T
// przy nazwisku) i Trenerzy (Ogólne → „Też piłkarz”, znaczek P).
//
// Znaczki — z ról osoby (rola z publicznych meczów + kraje reprezentowane / prowadzone), bez pobierania drugiego
// zbioru; sprawdzone 2026-12-14: zgodne co do osoby z dokładnym wyliczeniem z wierszy meczów na obu kartach.
import type { PublicPersonBase } from '@/lib/public/people'

export type DualSide = 'poland' | 'rivals'
export type DualCountry = { name: string; fifa: string | null }

function isPolandCountry(name: string, fifa: string | null): boolean {
  return fifa === 'POL' || name === 'Polska'
}

function sideCountries(names: readonly string[], fifas: readonly (string | null)[], side: DualSide): DualCountry[] {
  return names
    .map((name, index) => ({ name, fifa: fifas[index] ?? null }))
    .filter((country) => isPolandCountry(country.name, country.fifa) === (side === 'poland'))
}

// Piłkarz, który był też trenerem po tej samej stronie — reprezentacje, które prowadził (puste = nie był).
export function alsoCoachCountries(person: PublicPersonBase, side: DualSide): DualCountry[] {
  if (!person.roles.includes('COACH')) return []
  return sideCountries(person.coached_country_names, person.coached_country_fifa_codes, side)
}

// Trener, który był też piłkarzem po tej samej stronie — kraje, które reprezentował (puste = nie był).
export function alsoPlayerCountries(person: PublicPersonBase, side: DualSide): DualCountry[] {
  if (!person.roles.includes('PLAYER')) return []
  return sideCountries(person.represented_country_names, person.represented_country_fifa_codes, side)
}

// Dymki znaczków przy nazwisku.
export function alsoCoachTooltip(countries: readonly DualCountry[], side: DualSide): string {
  return side === 'poland'
    ? 'Był też trenerem reprezentacji Polski (Ogólne → Też trener)'
    : `Był też trenerem rywala Polski: ${countries.map((country) => country.name).join(', ')} (Ogólne → Też trener)`
}

export function alsoPlayerTooltip(countries: readonly DualCountry[], side: DualSide): string {
  return side === 'poland'
    ? 'Grał też w reprezentacji Polski (Ogólne → Też piłkarz)'
    : `Grał też przeciw Polsce: ${countries.map((country) => country.name).join(', ')} (Ogólne → Też piłkarz)`
}

// Mecze, gole i wyniki w jednej roli. Pkt/mecz: 3 za zwycięstwo, 1 za remis (seria karnych = remis), z meczów z wynikiem.
export type RoleTally = { matches: number; goals: number; wins: number; draws: number; losses: number; pointsPerMatch: number | null }
export type DualTally = { player: RoleTally; coach: RoleTally; total: RoleTally }

type Outcome = 'W' | 'D' | 'L' | null
type ResultRow = { match: { idx: number }; outcome: Outcome }
type PlayerResultRow = ResultRow & { played: boolean; goals: number }

function emptyTally(): RoleTally {
  return { matches: 0, goals: 0, wins: 0, draws: 0, losses: 0, pointsPerMatch: null }
}

function addResult(tally: RoleTally, outcome: Outcome) {
  tally.matches += 1
  if (outcome === 'W') tally.wins += 1
  else if (outcome === 'D') tally.draws += 1
  else if (outcome === 'L') tally.losses += 1
}

function finish(tally: RoleTally): RoleTally {
  const decided = tally.wins + tally.draws + tally.losses
  tally.pointsPerMatch = decided > 0 ? (tally.wins * 3 + tally.draws) / decided : null
  return tally
}

// Piłkarz — tylko mecze, w których zagrał (sama ławka się nie liczy, jak Mecze na karcie Piłkarze); trener — każdy mecz.
// Łącznie — każdy mecz raz (piłkarz-trener w jednym meczu: jeden mecz), gole — jako piłkarz.
export function dualTally(playerRows: readonly PlayerResultRow[], coachRows: readonly ResultRow[]): DualTally {
  const player = emptyTally()
  const coach = emptyTally()
  const total = emptyTally()
  const seen = new Set<number>()
  for (const row of playerRows) {
    if (!row.played) continue
    addResult(player, row.outcome)
    player.goals += row.goals
    total.goals += row.goals
    if (seen.has(row.match.idx)) continue
    seen.add(row.match.idx)
    addResult(total, row.outcome)
  }
  for (const row of coachRows) {
    addResult(coach, row.outcome)
    if (seen.has(row.match.idx)) continue
    seen.add(row.match.idx)
    addResult(total, row.outcome)
  }
  return { player: finish(player), coach: finish(coach), total: finish(total) }
}
