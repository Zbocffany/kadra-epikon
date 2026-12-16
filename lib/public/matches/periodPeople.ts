// Ludzie okresu (Mecze → Wg lat / Wg dekad, belka „W tabeli”; decyzje użytkownika 2026-12-10): strzelcy, występy,
// bramkarze i trenerzy Polski w meczach roku / dekady (te same mecze co wiersz tabeli — filtry i szukaj, bez
// walkowerów). Zawodnicy — ze zbioru `players-poland` (gole bez samobójczych, występ = zagrał, bramkarz = pozycja
// w meczu), trenerzy — z katalogu meczów (`polandCoach`; wspólnie prowadzący — każdy z pełnym meczem, jak u Trenerów).
// Kolejność (decyzja użytkownika): występy — więcej meczów, przy remisie więcej minut, potem alfabetycznie; bramkarze —
// tak samo (mecze i minuty w bramce); strzelcy — więcej goli, potem alfabetycznie (remis na górze — „+N” w wierszu
// okresu, `topTies`); trenerzy — chronologicznie (pierwszy mecz w okresie).
// Bramkarze meczu (Gole → Czyste konta, prośba użytkownika 2026-12-16 — czyste konto to zasługa bramkarza, nie
// strzelców): `matchKeepers` — z tego samego indeksu.

import { formatInitialsAndSurname } from '@/lib/matches/display'
import { outcomeForSide, type PublicMatch } from '@/lib/public/matches/catalog'
import { decodePersonBase, displayName, POLISH_COLLATOR } from '@/lib/public/people'
import type { PlayersDataset } from '@/lib/public/players/players'

export type PeriodPlayer = {
  id: string
  name: string
  // Kolejność alfabetyczna — po nazwisku („Lewandowski Robert”).
  sortName: string
  // Telefon: inicjał imienia i nazwisko.
  short: string
  // Wiersz meczu: pseudonim albo samo nazwisko („Szczęsny”, „Pelé”).
  surname: string
  // Mecze, w których zagrał, i minuty.
  apps: number
  minutes: number
  goals: number
  // Mecze i minuty w bramce (pozycja w meczu: bramkarz).
  keeper: number
  keeperMinutes: number
}

export type PeriodCoach = {
  name: string
  // Nazwisko (wiersz okresu: „Brzęczek 6 · Sousa 9”).
  surname: string
  sortName: string
  matches: number
  wins: number
  draws: number
  losses: number
  // Data pierwszego meczu w okresie (kolejność chronologiczna).
  first: string
}

export type PeriodPeople = {
  // Zawodnicy, którzy zagrali — od największej liczby występów.
  players: PeriodPlayer[]
  // Zawodnicy z golem — od największej liczby goli.
  scorers: PeriodPlayer[]
  // Zawodnicy w bramce — od największej liczby meczów w bramce.
  keepers: PeriodPlayer[]
  coaches: PeriodCoach[]
}

type MatchFact = { person: number; goals: number; minutes: number; keeper: boolean; starting: boolean }

// Występy zbioru zawodników według meczu (id meczu — odporne na inną numerację katalogu) i nazwiska osób.
export type PlayerFactsIndex = {
  byMatchId: Map<string, MatchFact[]>
  people: Array<{ id: string; name: string; sortName: string; short: string; surname: string }>
}

const FLAG_STARTING = 1
const FLAG_PLAYED = 4
const FLAG_POLAND_PLAYER = 8
const POSITION_SHIFT = 5
const POSITION_KEEPER = 1

const indexes = new WeakMap<PlayersDataset, PlayerFactsIndex>()

// `matches` — katalog z tej samej wersji co zbiór (numer meczu w fakcie = indeks w katalogu).
export function indexPlayerFacts(dataset: PlayersDataset, matches: readonly PublicMatch[]): PlayerFactsIndex {
  const cached = indexes.get(dataset)
  if (cached) return cached
  const byMatchId = new Map<string, MatchFact[]>()
  for (const fact of dataset.facts) {
    const [person, matchIdx, , flags, goals, , , , minutes] = fact
    if ((flags & FLAG_PLAYED) === 0 || (flags & FLAG_POLAND_PLAYER) === 0) continue
    const match = matches[matchIdx]
    if (!match) continue
    const list = byMatchId.get(match.id)
    const item = { person, goals, minutes, keeper: ((flags >> POSITION_SHIFT) & 7) === POSITION_KEEPER, starting: (flags & FLAG_STARTING) !== 0 }
    if (list) list.push(item)
    else byMatchId.set(match.id, [item])
  }
  const people = dataset.people.map((tuple) => {
    const person = decodePersonBase(tuple, dataset.countries)
    const name = displayName(person)
    const sortName = person.last_name ? `${person.last_name} ${person.first_name ?? ''}`.trim() : name
    const surname = person.nickname?.trim() || person.last_name?.trim() || name
    return { id: person.id, name, sortName, short: formatInitialsAndSurname(name), surname }
  })
  const index = { byMatchId, people }
  indexes.set(dataset, index)
  return index
}

function byName(a: { sortName: string }, b: { sortName: string }): number {
  return POLISH_COLLATOR.compare(a.sortName, b.sortName)
}

// Ostatnie słowo nazwy („Fernando Santos” → „Santos”).
function surnameOf(name: string): string {
  const parts = name.trim().split(/\s+/)
  return parts[parts.length - 1] ?? name
}

// `matches` — mecze okresu bez walkowerów; `index` null — zbiór zawodników jeszcze niewczytany (puste listy zawodników).
export function periodPeople(matches: readonly PublicMatch[], index: PlayerFactsIndex | null): PeriodPeople {
  const players = new Map<number, PeriodPlayer>()
  const coaches = new Map<string, PeriodCoach>()
  for (const match of matches) {
    for (const fact of index?.byMatchId.get(match.id) ?? []) {
      let player = players.get(fact.person)
      if (!player) {
        const person = index?.people[fact.person]
        if (!person) continue
        player = { ...person, apps: 0, minutes: 0, goals: 0, keeper: 0, keeperMinutes: 0 }
        players.set(fact.person, player)
      }
      player.apps += 1
      player.minutes += fact.minutes
      player.goals += fact.goals
      if (fact.keeper) {
        player.keeper += 1
        player.keeperMinutes += fact.minutes
      }
    }
    const outcome = match.finalScore && match.polandSide ? outcomeForSide(match, match.polandSide) : null
    for (const name of (match.polandCoach ?? '').split(',').map((part) => part.trim()).filter(Boolean)) {
      let coach = coaches.get(name)
      if (!coach) {
        coach = { name, surname: surnameOf(name), sortName: `${surnameOf(name)} ${name}`, matches: 0, wins: 0, draws: 0, losses: 0, first: match.date }
        coaches.set(name, coach)
      }
      coach.matches += 1
      if (outcome === 'W') coach.wins += 1
      else if (outcome === 'D') coach.draws += 1
      else if (outcome === 'L') coach.losses += 1
      if (match.date < coach.first) coach.first = match.date
    }
  }
  const all = [...players.values()]
  return {
    players: [...all].sort((a, b) => b.apps - a.apps || b.minutes - a.minutes || byName(a, b)),
    scorers: all.filter((player) => player.goals > 0).sort((a, b) => b.goals - a.goals || byName(a, b)),
    keepers: all.filter((player) => player.keeper > 0).sort((a, b) => b.keeper - a.keeper || b.keeperMinutes - a.keeperMinutes || byName(a, b)),
    coaches: [...coaches.values()].sort((a, b) => a.first.localeCompare(b.first) || byName(a, b)),
  }
}

export type MatchKeeper = { name: string; surname: string; minutes: number; starting: boolean }

// Bramkarze Polski w meczu: najpierw z wyjściowego składu, potem zmiennicy (więcej minut wyżej). Pusta lista — brak
// danych o składzie (albo bez bramkarza z pozycją w meczu).
export function matchKeepers(index: PlayerFactsIndex, matchId: string): MatchKeeper[] {
  const keepers: MatchKeeper[] = []
  for (const fact of index.byMatchId.get(matchId) ?? []) {
    const person = fact.keeper ? index.people[fact.person] : undefined
    if (person) keepers.push({ name: person.name, surname: person.surname, minutes: fact.minutes, starting: fact.starting })
  }
  return keepers.sort((a, b) => Number(b.starting) - Number(a.starting) || b.minutes - a.minutes)
}

// Ilu zawodników ma tyle samo goli co najlepszy strzelec (poza nim) — „+N” w wierszu okresu.
export function topTies(scorers: readonly PeriodPlayer[]): number {
  const top = scorers[0]
  if (!top) return 0
  return scorers.filter((player) => player.goals === top.goals).length - 1
}

// Miejsce na liście z remisami (1, 2, 2, 4 — jak miejsca ex aequo): `same` — czy dwie pozycje mają ten sam wynik.
export function sharedRanks<T>(list: readonly T[], same: (a: T, b: T) => boolean): number[] {
  const ranks: number[] = []
  list.forEach((item, index) => {
    ranks.push(index > 0 && same(list[index - 1], item) ? ranks[index - 1] : index + 1)
  })
  return ranks
}
