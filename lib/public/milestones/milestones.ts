// Okrągłe liczby (karta /milestones): jubileusze reprezentacji — 500. mecz, 1000. gol, 50. zwycięstwo, 1000.
// reprezentant, 10. trener Polski, 50. trener rywali, 50. sędzia, 50. rywal, 100. stadion… — co wybrany krok (co 10,
// co 50, co 100), zawsze z pierwszą pozycją (1.), na życzenie z ostatnią (stan na dziś).
//
// Dwa rodzaje liczb:
//   * kolejne jednostki (`countMilestones`): mecze idą chronologicznie (data, potem numer w katalogu), licznik rośnie
//     o liczbę jednostek w meczu (mecz = 1, zwycięstwo = 1 albo 0, gole = liczba goli); jeden mecz może dać kilka liczb;
//   * kolejni nowi (`countNewGroups`): pierwsze pojawienie się rywala, stadionu, reprezentanta, trenera, sędziego…
//     Kilku nowych w tym samym momencie (debiutanci w 1. składzie albo w tej samej minucie, wspólne prowadzenie) —
//     zasada serwisu (lib/public/numbering.ts): ten sam numer ex aequo, jak w Debiutach i Nr trenera / sędziego;
//     okrągła liczba w środku takiej grupy wskazuje całą grupę (na karcie: numer grupy, „ex aequo”, pierwszy
//     alfabetycznie i „+X”) — np. 500. miejsce wypada w grupie z numerem 499.
// Liczy się mecz rozegrany i liczony do statystyk, bez walkowerów (`isMilestoneMatch` — jak „Mecze” na kartach Kraje
// i Miasta i stadiony).
//
// Zakres meczów podaje karta: numeracja w zakresie filtrów Rozgrywki / Rywal / Miejsce („10. mecz z Niemcami”),
// a Okres tylko zawęża, które liczby widać (numer zawsze od pierwszego meczu w danych).

import { clubNameOn } from '@/lib/clubs/clubName'
import { UNKNOWN_CLUB_ID } from '@/lib/constants/pseudoClub'
import { cardsCount } from '@/lib/public/cards'
import { clubCountryOn, clubLocationOn, type ClubCountry, type ClubLocation, type PlayerClubs, type PublicClub } from '@/lib/public/clubs/clubs'
import { compareSquadPlayers, type SquadPlayer } from '@/lib/public/clubs/squad'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import type { MatchSummary, SummaryCard } from '@/lib/public/matches/summary'
import { comparePeopleByName, POLISH_COLLATOR } from '@/lib/public/people'
import type { PlayersDataset, PublicPlayer } from '@/lib/public/players/players'

// Kroki „Co ile” — to, co się sprawdza (10., 50., 100.), nie równe odstępy (2026-12-15: bez co 5 i co 25).
export const MILESTONE_STEPS = [10, 50, 100] as const
export type MilestoneStep = (typeof MILESTONE_STEPS)[number]

export function isMilestoneStep(value: number): value is MilestoneStep {
  return (MILESTONE_STEPS as readonly number[]).includes(value)
}

// Mecz, który liczy się do okrągłych liczb.
export function isMilestoneMatch(match: PublicMatch): boolean {
  return match.status === 'FINISHED' && match.isStatsMatch && match.resultType !== 'WALKOVER' && match.polandSide !== 0
}

export function compareMatchesChronologically(a: PublicMatch, b: PublicMatch): number {
  return a.date.localeCompare(b.date) || a.idx - b.idx
}

// ---------------------------------------------------------------------------
// Prognoza (ramka karty: kiedy padnie kolejna okrągła liczba; decyzja użytkownika 2026-12-15)
// ---------------------------------------------------------------------------

// Tempo z ostatnich lat przed ostatnim meczem w danych — nie od dzisiejszej daty: w grudniu, po ostatnim meczu roku,
// prognoza „na zaraz” wskazuje rok, w którym są jeszcze mecze.
export const FORECAST_YEARS = 5

// Początek okna tempa: ta sama data `years` lat wcześniej; okno = mecze po tej dacie, do `anchor` włącznie.
export function forecastWindowStart(anchor: string, years = FORECAST_YEARS): string {
  return `${Number(anchor.slice(0, 4)) - years}${anchor.slice(4)}`
}

export type MilestoneForecast = {
  // Rok, w którym w tym tempie padnie liczba; null — w oknie nic nie przybyło (brak tempa).
  year: number | null
  // Ile przybyło w oknie i średnio na rok.
  recent: number
  perYear: number
}

function fractionalYear(date: string): number {
  const year = Number(date.slice(0, 4))
  const start = Date.UTC(year, 0, 1)
  const day = Date.UTC(year, Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)))
  return year + (day - start) / (365.2425 * 86_400_000)
}

// Kiedy padnie liczba `next` (przy stanie `total`): od daty ostatniego meczu w danych (`anchor`), w tempie z okna
// `forecastWindowStart(anchor)` — `recent` jednostek / nowych w meczach z okna.
export function forecastMilestone(total: number, recent: number, next: number, anchor: string, years = FORECAST_YEARS): MilestoneForecast {
  const perYear = recent / years
  if (perYear <= 0) return { year: null, recent, perYear }
  return { year: Math.floor(fractionalYear(anchor) + Math.max(0, next - total) / perYear), recent, perYear }
}

// Numery na liście w przedziale (before, after]: pierwszy (1.) i podzielne przez krok.
export function listedNumbers(before: number, after: number, step: number): number[] {
  const numbers: number[] = []
  if (before < 1 && after >= 1) numbers.push(1)
  for (let n = (Math.floor(before / step) + 1) * step; n <= after; n += step) if (n !== 1) numbers.push(n)
  return numbers
}

// ---------------------------------------------------------------------------
// Kolejne jednostki (mecze, zwycięstwa, gole)
// ---------------------------------------------------------------------------

// Liczba: numer (n), mecz, w którym padła, i która to jednostka w tym meczu (np. 2. gol Polski w meczu — do wskazania
// strzelca; przy meczach zawsze 1).
export type Milestone<T> = { n: number; match: PublicMatch; inMatch: number; item: T }

// `last` — ostatnia jednostka (n = total), do „Pokaż ostatni”; null — brak jednostek.
export type MilestoneCount<T> = { milestones: Milestone<T>[]; total: number; last: Milestone<T> | null }

// Jedna seria: pozycje chronologicznie, każda wnosi `unitsOf` jednostek.
export function countMilestones<T>(
  items: readonly T[],
  matchOf: (item: T) => PublicMatch,
  unitsOf: (item: T) => number,
  step: number,
): MilestoneCount<T> {
  const milestones: Milestone<T>[] = []
  let total = 0
  let last: Milestone<T> | null = null
  for (const item of items) {
    const units = unitsOf(item)
    if (units <= 0) continue
    const match = matchOf(item)
    for (const n of listedNumbers(total, total + units, step)) milestones.push({ n, match, inMatch: n - total, item })
    total += units
    last = { n: total, match, inMatch: units, item }
  }
  return { milestones, total, last }
}

// ---------------------------------------------------------------------------
// Kolejni nowi (rywale, miejsca, osoby)
// ---------------------------------------------------------------------------

// Nowi w tym samym momencie: wspólny numer `from` (ex aequo), miejsca from..to, pozycje w kolejności podanej przez
// wywołującego.
export type NewGroup<T> = { from: number; to: number; match: PublicMatch; items: T[] }
// Grupa na liście i miejsca z listy, które w niej wypadają (1. i 10. reprezentant — ta sama jedenastka z 1921).
export type GroupMilestone<T> = { places: number[]; group: NewGroup<T> }
export type NewGroupCount<T> = { milestones: GroupMilestone<T>[]; total: number; last: GroupMilestone<T> | null }

// Kandydat: klucz (np. id osoby) i pozycja do pokazania.
export type NewCandidate<T> = { key: string; item: T }

// `roundsOf` — kandydaci meczu w turach (momentach): kolejność tur jest znana, w jednej turze — nie (debiutanci: 1. skład,
// potem wejścia według minuty — lib/public/players/debuts.ts; trenerzy i sędziowie — cały mecz; strzelcy przy znanej
// kolejności goli — tura na gol). `isNew` — czy klucz jeszcze się nie pojawił (do tur zależnych od tego, kto jest
// nowy — wyjątek debiutantów bez minuty wejścia). Klucz liczy się przy pierwszym pojawieniu; nowi jednej tury = grupa.
export function countNewGroups<T>(
  matches: readonly PublicMatch[],
  roundsOf: (match: PublicMatch, isNew: (key: string) => boolean) => ReadonlyArray<ReadonlyArray<NewCandidate<T>>>,
  step: number,
): NewGroupCount<T> {
  const seen = new Set<string>()
  const milestones: GroupMilestone<T>[] = []
  let total = 0
  let lastGroup: NewGroup<T> | null = null
  const isNew = (key: string) => !seen.has(key)
  for (const match of matches) {
    for (const round of roundsOf(match, isNew)) {
      const items: T[] = []
      for (const { key, item } of round) {
        if (seen.has(key)) continue
        seen.add(key)
        items.push(item)
      }
      if (items.length === 0) continue
      const group: NewGroup<T> = { from: total + 1, to: total + items.length, match, items }
      const places = listedNumbers(total, group.to, step)
      if (places.length > 0) milestones.push({ places, group })
      total = group.to
      lastGroup = group
    }
  }
  return { milestones, total, last: lastGroup ? { places: [total], group: lastGroup } : null }
}

// ---------------------------------------------------------------------------
// Strzelcy goli reprezentacji (migracja 089) i jej rywali (091)
// ---------------------------------------------------------------------------

// Strzelec gola drużyny: zawodnik, 'own' — samobójczy (zawodnika drużyny przeciwnej), null — brak w danych.
export type TeamGoalScorer = PublicPlayer | 'own' | null

const OWN_GOAL = -1

const decodedTeamGoals = new WeakMap<PlayersDataset, Map<number, TeamGoalScorer[]>>()

// Gole drużyny po kolei w każdym meczu: numer meczu → strzelcy w kolejności goli. Część `players-poland` — gole Polski
// (089), `players-rivals` — gole rywali Polski (091). null — zbiór bez tych danych. `players` = zdekodowani piłkarze
// z tego samego zbioru (numer osoby → zawodnik przez id).
export function decodeTeamGoals(dataset: PlayersDataset, players: readonly PublicPlayer[]): Map<number, TeamGoalScorer[]> | null {
  if (!dataset.teamGoals || dataset.teamGoals.length === 0) return null
  const cached = decodedTeamGoals.get(dataset)
  if (cached) return cached
  const byId = new Map(players.map((player) => [player.id, player]))
  const goals = new Map<number, TeamGoalScorer[]>()
  for (const [matchIdx, ...codes] of dataset.teamGoals) {
    goals.set(matchIdx, codes.map((code): TeamGoalScorer => {
      if (code === OWN_GOAL) return 'own'
      const person = code >= 0 ? dataset.people[code] : undefined
      return person ? byId.get(person[0]) ?? null : null
    }))
  }
  decodedTeamGoals.set(dataset, goals)
  return goals
}

// Strzelec k-tego gola Polski w meczu (k od 1). null — brak danych albo w danych inna liczba goli niż w wyniku meczu
// (kolejność niepewna).
export function teamGoalScorer(goals: ReadonlyMap<number, readonly TeamGoalScorer[]> | null, match: PublicMatch, k: number, goalsInMatch: number): TeamGoalScorer {
  const scorers = goals?.get(match.idx)
  if (!scorers || scorers.length !== goalsInMatch) return null
  return scorers[k - 1] ?? null
}

// Strzelcy wszystkich goli Polski w meczu po kolei; null — brak danych albo inna liczba goli niż w wyniku.
export function teamGoalScorers(goals: ReadonlyMap<number, readonly TeamGoalScorer[]> | null, match: PublicMatch, goalsInMatch: number): readonly TeamGoalScorer[] | null {
  const scorers = goals?.get(match.idx)
  return scorers && scorers.length === goalsInMatch ? scorers : null
}

// ---------------------------------------------------------------------------
// Kartki Polski (Mecze → Żółte kartki / Czerwone kartki; prośba użytkownika 2026-12-23)
// ---------------------------------------------------------------------------

export type CardColor = 'yellow' | 'red'

// Kartki zawodników Polski w meczu po kolei (zbiór „podsumowanie meczu”, migracja 095: minuta, doliczona, kolejność
// zdarzeń; bez minuty — na końcu). Liczenie jak w Mecze → Kartki (lib/public/matches/cards.ts): żółte = żółta + druga
// żółta, czerwone = druga żółta + bezpośrednia czerwona — druga żółta jest więc i N-tą żółtą, i M-tą czerwoną. Tylko
// mecze od 31 maja 1970 r. (lib/public/cards.ts — zasada wszystkich kart).
export function polandCardsOf(match: PublicMatch, summary: MatchSummary | undefined, color: CardColor): SummaryCard[] {
  if (!summary || match.polandSide === 0 || !cardsCount(match.date)) return []
  return summary.cards.filter((card) => card.side === match.polandSide && (color === 'yellow' ? card.kind !== 'red' : card.kind !== 'yellow'))
}

// ---------------------------------------------------------------------------
// Kluby reprezentantów (zakładka Kluby; prośba użytkownika 2026-12-28 — tylko Polacy)
// ---------------------------------------------------------------------------

// Klub reprezentantów w meczu: nazwa i kraj z dnia meczu (Pogoń Lwów w 1921 r. — Polska, CWKS — dzisiejsza Legia),
// polski / zagraniczny (null — klub bez kraju w danych) i jego zawodnicy na boisku (1. skład od bramkarza, potem
// wchodzący według minuty — jak w Kluby → Skład).
export type MilestoneClub = { club: PublicClub; name: string; country: ClubCountry; location: ClubLocation | null; players: SquadPlayer[] }

// Kluby reprezentantów w każdym meczu: numer meczu → kluby alfabetycznie (nazwa z dnia meczu). Liczy się zawodnik
// Polski na boisku (sama ławka nie). „Brak klubu” i brak klubu w danych — pominięte: to nie klub ani kraj i nie liczy
// się ani do polskich, ani do zagranicznych (decyzja użytkownika 2026-12-28), więc nie przesuwa żadnego numeru.
export function milestoneClubsByMatch(players: readonly PublicPlayer[], playerClubs: PlayerClubs): Map<number, MilestoneClub[]> {
  const byMatch = new Map<number, Map<number, MilestoneClub>>()
  for (const player of players) {
    for (const row of player.rows) {
      if (!row.isPolandPlayer || !row.played) continue
      const club = playerClubs.clubOf(player.id, row.match.idx)
      if (!club || club.id === UNKNOWN_CLUB_ID) continue
      let clubs = byMatch.get(row.match.idx)
      if (!clubs) {
        clubs = new Map()
        byMatch.set(row.match.idx, clubs)
      }
      let entry = clubs.get(club.idx)
      if (!entry) {
        const date = row.match.date
        entry = { club, name: clubNameOn(club.name, club.periods, date), country: clubCountryOn(club, date), location: clubLocationOn(club, date), players: [] }
        clubs.set(club.idx, entry)
      }
      entry.players.push({ player, row })
    }
  }
  const result = new Map<number, MilestoneClub[]>()
  for (const [matchIdx, clubs] of byMatch) {
    const list = [...clubs.values()]
    for (const entry of list) entry.players.sort(compareSquadPlayers)
    list.sort((a, b) => POLISH_COLLATOR.compare(a.name, b.name))
    result.set(matchIdx, list)
  }
  return result
}

// Kraj klubów w meczu (kraj klubu w dniu meczu: RFN osobno od Niemiec, jak Miejsca → Kraje) i kluby z tego kraju.
export type MilestoneClubCountry = { key: string; country: ClubCountry; clubs: MilestoneClub[] }

export function clubCountryKey(country: ClubCountry): string | null {
  return country.fifa ?? (country.name ? `name:${country.name}` : null)
}

// Kraje klubów jednego meczu alfabetycznie; klub bez kraju w danych — pominięty.
export function milestoneClubCountries(clubs: readonly MilestoneClub[]): MilestoneClubCountry[] {
  const byKey = new Map<string, MilestoneClubCountry>()
  for (const club of clubs) {
    const key = clubCountryKey(club.country)
    if (!key) continue
    const entry = byKey.get(key)
    if (entry) entry.clubs.push(club)
    else byKey.set(key, { key, country: club.country, clubs: [club] })
  }
  return [...byKey.values()].sort((a, b) => POLISH_COLLATOR.compare(a.country.name ?? '', b.country.name ?? ''))
}

// Gol zawodnika klubu zagranicznego: strzelec i jego klub z dnia meczu.
export type ForeignGoal = { scorer: SquadPlayer; club: MilestoneClub }

// Gole zawodników klubów zagranicznych w meczu po kolei (jedna pozycja na gol; bez samobójczych). Kolejność goli
// z 089 (`ordered` — strzelcy wszystkich goli Polski), gdy zgadza się z golami tych zawodników; inaczej strzelcy
// alfabetycznie, każdy tyle razy, ile strzelił.
export function foreignGoalsInMatch(clubs: readonly MilestoneClub[], ordered: readonly TeamGoalScorer[] | null): ForeignGoal[] {
  const scorers: ForeignGoal[] = []
  for (const club of clubs) {
    if (club.location !== 'foreign') continue
    for (const scorer of club.players) if (scorer.row.goals > 0) scorers.push({ scorer, club })
  }
  if (scorers.length === 0) return []
  if (ordered) {
    const byId = new Map(scorers.map((goal) => [goal.scorer.player.id, goal]))
    const counts = new Map<string, number>()
    const inOrder: ForeignGoal[] = []
    for (const scorer of ordered) {
      if (!scorer || scorer === 'own') continue
      const goal = byId.get(scorer.id)
      if (!goal) continue
      inOrder.push(goal)
      counts.set(scorer.id, (counts.get(scorer.id) ?? 0) + 1)
    }
    if (scorers.every((goal) => counts.get(goal.scorer.player.id) === goal.scorer.row.goals)) return inOrder
  }
  scorers.sort((a, b) => comparePeopleByName(a.scorer.player, b.scorer.player))
  return scorers.flatMap((goal) => Array.from({ length: goal.scorer.row.goals }, () => goal))
}
