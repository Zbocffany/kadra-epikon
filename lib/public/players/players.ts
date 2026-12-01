// Piłkarze Polski / rywali (get_public_players_data, migracja 063) — dekodowanie zbioru.
// Wiersz występu wskazuje wspólny obiekt meczu z katalogu (row.match) zamiast kopiować jego opis.

import { outcomeForSide, type PublicMatch, type Side } from '@/lib/public/matches/catalog'
import {
  decodePersonBase,
  displayName,
  POLISH_COLLATOR,
  type PublicCountryTuple,
  type PublicPersonBase,
  type PublicPersonTuple,
} from '@/lib/public/people'

export type PlayersMode = 'poland' | 'rivals'

// [personIdx, matchIdx (katalog), side, flags, goals, assists, yellow, red, minutes, secondYellow]
export type PlayerFactTuple = [number, number, number, number, number, number, number, number, number, number]

export type PlayersDataset = {
  version: number
  countries: PublicCountryTuple[]
  people: PublicPersonTuple[]
  facts: PlayerFactTuple[]
}

// Pozycja w meczu (migracja 075; starsze dane — null).
export type PlayerPosition = 'GK' | 'DEF' | 'MID' | 'ATT'
const POSITIONS: readonly (PlayerPosition | null)[] = [null, 'GK', 'DEF', 'MID', 'ATT']

export type PlayerRow = {
  match: PublicMatch
  // Strona drużyny zawodnika w meczu: 1 = gospodarz, 2 = gość, 0 = nieznana.
  side: Side
  isPolandPlayer: boolean
  isStarting: boolean | null
  played: boolean
  bench: boolean
  isCaptain: boolean
  position: PlayerPosition | null
  goals: number
  assists: number
  yellow: number
  red: number
  secondYellow: number
  minutes: number
  // Wynik z perspektywy drużyny zawodnika.
  outcome: 'W' | 'D' | 'L' | null
}

export type PublicPlayer = PublicPersonBase & {
  has_represented_poland: boolean
  has_played_against_poland: boolean
  is_active: boolean
  rows: PlayerRow[]
}

const FLAG_STARTING = 1
const FLAG_STARTING_NULL = 2
const FLAG_PLAYED = 4
const FLAG_POLAND_PLAYER = 8
const FLAG_CAPTAIN = 16
// (flags >> 5) & 7 = pozycja: 1 bramkarz, 2 obrońca, 3 pomocnik, 4 napastnik, 0 brak.
const POSITION_SHIFT = 5

const POLAND_REPRESENTED = 1
const POLAND_PLAYED_AGAINST = 2
const PERSON_IS_ACTIVE = 4

const decoded = new WeakMap<PlayersDataset, PublicPlayer[]>()

// `matches` = zdekodowany katalog z tej samej wersji danych (numery meczów muszą się zgadzać).
export function decodePlayers(dataset: PlayersDataset, matches: readonly PublicMatch[]): PublicPlayer[] {
  const cached = decoded.get(dataset)
  if (cached) return cached

  const rowsByPerson: PlayerRow[][] = dataset.people.map(() => [])
  for (const fact of dataset.facts) {
    const [personIdx, matchIdx, rawSide, flags, goals, assists, yellow, red, minutes, secondYellow] = fact
    const match = matches[matchIdx]
    const rows = rowsByPerson[personIdx]
    if (!match || !rows) continue
    const side: Side = rawSide === 1 || rawSide === 2 ? rawSide : 0
    const played = (flags & FLAG_PLAYED) !== 0
    rows.push({
      match,
      side,
      isPolandPlayer: (flags & FLAG_POLAND_PLAYER) !== 0,
      isStarting: (flags & FLAG_STARTING) !== 0 ? true : (flags & FLAG_STARTING_NULL) !== 0 ? null : false,
      played,
      bench: !played,
      isCaptain: (flags & FLAG_CAPTAIN) !== 0,
      position: POSITIONS[(flags >> POSITION_SHIFT) & 7] ?? null,
      goals,
      assists,
      yellow,
      red,
      secondYellow: secondYellow ?? 0,
      minutes,
      outcome: outcomeForSide(match, side || match.polandSide),
    })
  }

  const players = dataset.people
    .map((person, index): PublicPlayer => {
      const contextBits = person[11]
      return {
        ...decodePersonBase(person, dataset.countries),
        has_represented_poland: (contextBits & POLAND_REPRESENTED) !== 0,
        has_played_against_poland: (contextBits & POLAND_PLAYED_AGAINST) !== 0,
        is_active: (contextBits & PERSON_IS_ACTIVE) !== 0,
        rows: rowsByPerson[index],
      }
    })
    .sort((a, b) => POLISH_COLLATOR.compare(displayName(a), displayName(b)))

  decoded.set(dataset, players)
  return players
}
