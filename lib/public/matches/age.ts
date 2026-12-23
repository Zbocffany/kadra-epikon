// Mecze → Wiek (2026-12-22, propozycja zaakceptowana przez użytkownika; uwagi testerów: „zależność śr. punktów od wieku
// składu”, „wiek 1. jedenastki i wiek po zmianach”, „Wg lat i Wg dekad z wykresami — także wiek strzelców”, „Rekordy —
// najmłodszy i najstarszy strzelec, z żółtą, z czerwoną”): wiek Polaków w meczu, liczony w przeglądarce z przebiegów
// (zbiór „podsumowanie meczu”, 1. skład i zmiany — lib/public/matches/summary.ts) i dat urodzenia ze zbioru piłkarzy
// (`players-poland`, ten sam co karta Piłkarze).
//
// Zasady (decyzje użytkownika 2026-12-22):
// - Wiek w dniu meczu — lata i dni jak na kartach osób (`ageOn`); średnie — w dniach, pokazywane w latach z jednym
//   miejscem po przecinku („26,9 l.”).
// - Wiek 1. składu = średni wiek zawodników wyjściowej jedenastki; tylko pełna jedenastka i co najmniej 9 zawodników
//   z datą urodzenia (jak Trenerzy → Zawodnicy → Wiek składu) — średnia z tych, którzy ją mają.
// - Zmiennicy (zamiast „wieku po zmianach” — decyzja użytkownika) = średni wiek Polaków, którzy weszli z ławki (każdy raz).
// - Najmłodszy / najstarszy w meczu — spośród wszystkich, którzy zagrali (1. skład i z ławki); ktoś bez daty urodzenia —
//   brak (nie wiadomo, kto był najmłodszy; jak Piłkarze → Wiek → Najmłodszy / najstarszy).
// - Strzelcy — gole Polaków (także z karnych, bez samobójczych rywali); kartki — Polaków (czerwona — także za dwie żółte).
// - Rywal (Polska a rywale, decyzja użytkownika 2026-12-23) — średni wiek 1. składu rywala liczony w SQL (migracja 102,
//   ta sama zasada: pełna jedenastka, co najmniej 9 dat urodzenia; bez zmienników); różnica = Polska − rywal (plus —
//   Polska starsza).

import type { PublicMatch } from '@/lib/public/matches/catalog'
import type { FlowCard, FlowGoal, MatchFlow } from '@/lib/public/matches/results'
import type { SummaryPerson } from '@/lib/public/matches/summary'
import { FULL_XI, playersUsed } from '@/lib/public/matches/squad'
import type { PlayersDataset } from '@/lib/public/players/players'
import { ageOn, type PersonAge } from '@/lib/public/people'

export const DAYS_PER_YEAR = 365.2425
// Najmniej zawodników 1. składu z datą urodzenia, żeby liczyć jego średni wiek (jak Trenerzy → Wiek składu).
export const MIN_AGED_STARTERS = 9

export type AgedPerson = { person: SummaryPerson; age: PersonAge }
export type AgedGoal = { goal: FlowGoal; aged: AgedPerson }
export type AgedCard = { card: FlowCard; aged: AgedPerson }

export type MatchAge = {
  // Zawodnicy 1. składu z datą urodzenia — od najstarszego.
  starters: AgedPerson[]
  // Średni wiek 1. składu w dniach; null — niepełny skład albo mniej niż MIN_AGED_STARTERS dat urodzenia.
  xi: number | null
  // Różnica wieku najstarszego i najmłodszego z 1. składu (dni); null — ktoś z 1. składu bez daty albo niepełny skład.
  spread: number | null
  // Polacy, którzy weszli z ławki (każdy raz), z datą urodzenia — od najstarszego; `subsUsed` — ilu weszło w ogóle.
  subs: AgedPerson[]
  subsUsed: number
  // Średni wiek zmienników (dni); null — nikt nie wszedł albo żaden nie ma daty urodzenia.
  subsAvg: number | null
  // Najmłodszy i najstarszy spośród grających; null — ktoś bez daty urodzenia.
  youngest: AgedPerson | null
  oldest: AgedPerson | null
  captain: AgedPerson | null
  // Gole i kartki Polaków z wiekiem (strzelec / ukarany z datą urodzenia), w kolejności meczu.
  goals: AgedGoal[]
  cards: AgedCard[]
  // Średni wiek 1. składu rywala (dni; migracja 102) i różnica Polska − rywal (dni; plus — Polska starsza); null — brak
  // wieku którejś jedenastki.
  rival: number | null
  gap: number | null
}

const indexes = new WeakMap<PlayersDataset, Map<string, string | null>>()

// Data urodzenia osoby (id) ze zbioru piłkarzy; brak w zbiorze albo w bazie — null.
export function birthDateIndex(dataset: PlayersDataset): ReadonlyMap<string, string | null> {
  const cached = indexes.get(dataset)
  if (cached) return cached
  const index = new Map<string, string | null>()
  for (const tuple of dataset.people) index.set(tuple[0], tuple[4] ?? null)
  indexes.set(dataset, index)
  return index
}

const byOldest = (a: AgedPerson, b: AgedPerson) => b.age.totalDays - a.age.totalDays

export function matchAge(match: PublicMatch, flow: MatchFlow, births: ReadonlyMap<string, string | null>): MatchAge {
  const aged = (person: SummaryPerson): AgedPerson | null => {
    const age = ageOn(births.get(person.id) ?? null, match.date)
    return age ? { person, age } : null
  }
  const known = <T>(list: ReadonlyArray<T | null>): T[] => list.filter((item): item is T => item !== null)

  const full = flow.lineup.length === FULL_XI
  const startersAll = flow.lineup.map((player) => aged(player.person))
  const starters = known(startersAll).sort(byOldest)
  const xi = full && starters.length >= MIN_AGED_STARTERS ? starters.reduce((sum, item) => sum + item.age.totalDays, 0) / starters.length : null
  const spread = full && starters.length === FULL_XI ? starters[0].age.totalDays - starters[starters.length - 1].age.totalDays : null

  const starterIds = new Set(flow.lineup.map((player) => player.person.id))
  const subPeople = playersUsed(flow).filter((person) => !starterIds.has(person.id))
  const subs = known(subPeople.map(aged)).sort(byOldest)
  const subsAvg = subs.length ? subs.reduce((sum, item) => sum + item.age.totalDays, 0) / subs.length : null

  const everyone = [...startersAll, ...subPeople.map(aged)]
  const complete = everyone.length > 0 && everyone.every((item) => item !== null)
  const ordered = complete ? known(everyone).sort(byOldest) : []
  const captainPlayer = flow.lineup.find((player) => player.captain)

  const goals: AgedGoal[] = []
  for (const goal of flow.goals) {
    if (!goal.polish || goal.kind === 'own' || !goal.scorer) continue
    const person = aged(goal.scorer)
    if (person) goals.push({ goal, aged: person })
  }
  const cards: AgedCard[] = []
  for (const card of flow.cards) {
    if (!card.polish || !card.player) continue
    const person = aged(card.player)
    if (person) cards.push({ card, aged: person })
  }

  const rival = flow.rivalXi
  return {
    starters,
    xi,
    spread,
    subs,
    subsUsed: subPeople.length,
    subsAvg,
    youngest: ordered.length ? ordered[ordered.length - 1] : null,
    oldest: ordered.length ? ordered[0] : null,
    captain: captainPlayer ? aged(captainPlayer.person) : null,
    goals,
    cards,
    rival,
    gap: xi !== null && rival !== null ? xi - rival : null,
  }
}

// Średni wiek strzelców meczu (dni, na gola); null — bez gola Polaka ze znanym strzelcem.
export function scorersAverage(age: MatchAge): number | null {
  return age.goals.length ? age.goals.reduce((sum, item) => sum + item.aged.age.totalDays, 0) / age.goals.length : null
}

// „26,9” — wiek w latach z jednym miejscem po przecinku (z dni).
export function formatAgeYears(days: number | null, digits = 1): string {
  return days === null ? '–' : (days / DAYS_PER_YEAR).toFixed(digits).replace('.', ',')
}

// ---------------------------------------------------------------------------
// Przedziały wieku 1. składu (widok Wg wieku i mapy; decyzja użytkownika 2026-12-22: co rok, końce połączone)
// ---------------------------------------------------------------------------

export type AgeBucket = { key: string; order: number; label: string; short: string; title: string; from: number; to: number }

const bucket = (order: number, from: number, to: number): AgeBucket => {
  const key = from <= 0 ? `lt${to}` : to >= 99 ? `${from}plus` : `${from}`
  const label = from <= 0 ? `poniżej ${to}` : to >= 99 ? `${from} i więcej` : `${from}–${to}`
  const short = from <= 0 ? `<${to}` : to >= 99 ? `${from}+` : `${from}–${to}`
  const title = from <= 0
    ? `Średni wiek 1. składu poniżej ${to} lat`
    : to >= 99 ? `Średni wiek 1. składu ${from} lat i więcej` : `Średni wiek 1. składu od ${from} do ${to} lat (bez ${to})`
  return { key, order, label, short, title, from, to }
}

export const AGE_BUCKETS: readonly AgeBucket[] = [bucket(0, 0, 25), bucket(1, 25, 26), bucket(2, 26, 27), bucket(3, 27, 28), bucket(4, 28, 29), bucket(5, 29, 99)]

export function ageBucketOf(days: number): AgeBucket {
  const years = days / DAYS_PER_YEAR
  return AGE_BUCKETS.find((item) => years < item.to) ?? AGE_BUCKETS[AGE_BUCKETS.length - 1]
}

// ---------------------------------------------------------------------------
// Polska a rywale — różnica wieku 1. składów (propozycja zaakceptowana przez użytkownika 2026-12-23)
// ---------------------------------------------------------------------------

// Różnica w latach z jednym miejscem, jak na ekranie („−1,0” to już „młodsi o 1–2 lata”).
export function gapYears(days: number): number {
  return Math.round((days / DAYS_PER_YEAR) * 10) / 10
}

// „+1,8” / „−2,3” / „0,0” — różnica Polska − rywal w latach (minus — Polska młodsza).
export function formatGap(days: number | null): string {
  if (days === null) return '–'
  const years = gapYears(days)
  const text = Math.abs(years).toFixed(1).replace('.', ',')
  return years > 0 ? `+${text}` : years < 0 ? `−${text}` : text
}

// „Polska starsza o 1,8 roku” / „Polska młodsza o 2,3 roku” / „Polska i rywal — ten sam średni wiek” (poniżej 0,1 roku).
export function gapSentence(days: number): string {
  const years = gapYears(days)
  const text = Math.abs(years).toFixed(1).replace('.', ',')
  return years > 0 ? `Polska starsza o ${text} roku` : years < 0 ? `Polska młodsza o ${text} roku` : 'Polska i rywal — ten sam średni wiek'
}

// Przedziały różnicy (lata, po zaokrągleniu do 0,1): młodsi o 2 i więcej (≤ −2), o 1–2 (−2 < r ≤ −1), podobny wiek
// (|r| < 1), starsi o 1–2 (1 ≤ r < 2), o 2 i więcej (≥ 2). Na dane z 2026-12-23: 67 · 104 · 246 · 90 · 60 meczów.
export type GapBucket = { key: string; order: number; label: string; short: string; title: string }
export const GAP_BUCKETS: readonly GapBucket[] = [
  { key: 'young2', order: 0, label: 'Młodsi o 2 lata i więcej', short: 'mł. 2+', title: 'Średni wiek 1. składu Polski niższy niż rywala o 2 lata i więcej' },
  { key: 'young1', order: 1, label: 'Młodsi o 1–2 lata', short: 'mł. 1–2', title: 'Średni wiek 1. składu Polski niższy niż rywala o rok do 2 lat (bez 2)' },
  { key: 'even', order: 2, label: 'Podobny wiek (±1 rok)', short: '±1', title: 'Średni wiek 1. składów Polski i rywala różny o mniej niż rok' },
  { key: 'old1', order: 3, label: 'Starsi o 1–2 lata', short: 'st. 1–2', title: 'Średni wiek 1. składu Polski wyższy niż rywala o rok do 2 lat (bez 2)' },
  { key: 'old2', order: 4, label: 'Starsi o 2 lata i więcej', short: 'st. 2+', title: 'Średni wiek 1. składu Polski wyższy niż rywala o 2 lata i więcej' },
]

export function gapBucketOf(days: number): GapBucket {
  const years = gapYears(days)
  const order = years <= -2 ? 0 : years <= -1 ? 1 : years < 1 ? 2 : years < 2 ? 3 : 4
  return GAP_BUCKETS[order]
}

// ---------------------------------------------------------------------------
// Rekordy
// ---------------------------------------------------------------------------

// Jedenastki — mecz z najmłodszym / najstarszym 1. składem, z największą różnicą wieku w składzie, z najmłodszym /
// najstarszym 1. składem rywala i z największą różnicą wieku Polska − rywal (Polska młodsza / starsza; wartość — ile
// lat); osoby — najmłodszy / najstarszy zawodnik (każdy, kto zagrał), strzelec, z żółtą kartką, z czerwoną (także za
// dwie żółte), kapitan.
export type AgeTeamRecordKey = 'xiYoung' | 'xiOld' | 'spread' | 'rivalYoung' | 'rivalOld' | 'gapYoung' | 'gapOld'
export type AgeRecordKey =
  | AgeTeamRecordKey
  | 'playerYoung' | 'playerOld' | 'scorerYoung' | 'scorerOld' | 'yellowYoung' | 'yellowOld' | 'redYoung' | 'redOld' | 'captainYoung' | 'captainOld'

export type AgeRecordHit<T> = { entry: T; days: number; aged: AgedPerson | null }

// Rekord jedenastki: wartość meczu (null — mecz poza rekordem) i kierunek (`young` — od najmniejszej).
const TEAM_RECORDS: Record<AgeTeamRecordKey, { young: boolean; value: (age: MatchAge) => number | null }> = {
  xiYoung: { young: true, value: (age) => age.xi },
  xiOld: { young: false, value: (age) => age.xi },
  spread: { young: false, value: (age) => age.spread },
  rivalYoung: { young: true, value: (age) => age.rival },
  rivalOld: { young: false, value: (age) => age.rival },
  gapYoung: { young: false, value: (age) => (age.gap !== null && age.gap < 0 ? -age.gap : null) },
  gapOld: { young: false, value: (age) => (age.gap !== null && age.gap > 0 ? age.gap : null) },
}

export function isTeamRecordKey(key: AgeRecordKey): key is AgeTeamRecordKey {
  return key in TEAM_RECORDS
}

const PERSON_RECORDS: Record<Exclude<AgeRecordKey, AgeTeamRecordKey>, { young: boolean; pick: (age: MatchAge) => AgedPerson[] }> = {
  playerYoung: { young: true, pick: (age) => (age.youngest ? [age.youngest] : []) },
  playerOld: { young: false, pick: (age) => (age.oldest ? [age.oldest] : []) },
  scorerYoung: { young: true, pick: (age) => age.goals.map((item) => item.aged) },
  scorerOld: { young: false, pick: (age) => age.goals.map((item) => item.aged) },
  yellowYoung: { young: true, pick: (age) => age.cards.filter((item) => item.card.kind === 'yellow').map((item) => item.aged) },
  yellowOld: { young: false, pick: (age) => age.cards.filter((item) => item.card.kind === 'yellow').map((item) => item.aged) },
  redYoung: { young: true, pick: (age) => age.cards.filter((item) => item.card.kind !== 'yellow').map((item) => item.aged) },
  redOld: { young: false, pick: (age) => age.cards.filter((item) => item.card.kind !== 'yellow').map((item) => item.aged) },
  captainYoung: { young: true, pick: (age) => (age.captain ? [age.captain] : []) },
  captainOld: { young: false, pick: (age) => (age.captain ? [age.captain] : []) },
}

// Mecze do rekordu, od rekordu w dół. Jedenastki — mecz raz; osoby — każda raz, w meczu, w którym była najmłodsza
// (najstarsza) w tej roli — inaczej lista najmłodszych strzelców to kilka goli tego samego zawodnika. Przy równej
// wartości zostaje kolejność `entries` (lista jest od najnowszego meczu).
export function ageRecordHits<T>(key: AgeRecordKey, entries: readonly T[], ageOf: (entry: T) => MatchAge): AgeRecordHit<T>[] {
  if (isTeamRecordKey(key)) {
    const { young, value } = TEAM_RECORDS[key]
    const hits: AgeRecordHit<T>[] = []
    for (const entry of entries) {
      const days = value(ageOf(entry))
      if (days !== null) hits.push({ entry, days, aged: null })
    }
    return hits.sort((a, b) => (young ? a.days - b.days : b.days - a.days))
  }
  const { young, pick } = PERSON_RECORDS[key]
  const best = new Map<string, AgeRecordHit<T>>()
  for (const entry of entries) {
    for (const aged of pick(ageOf(entry))) {
      const days = aged.age.totalDays
      const current = best.get(aged.person.id)
      if (!current || (young ? days < current.days : days > current.days)) best.set(aged.person.id, { entry, days, aged })
    }
  }
  const order = new Map(entries.map((entry, index) => [entry, index]))
  return [...best.values()].sort((a, b) => (young ? a.days - b.days : b.days - a.days) || (order.get(a.entry) ?? 0) - (order.get(b.entry) ?? 0))
}
