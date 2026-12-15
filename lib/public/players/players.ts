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

// [personIdx, matchIdx (katalog), side, flags, goals, assists, yellow, red, minutes, secondYellow, pitchFor, pitchAgainst]
// pitchFor / pitchAgainst — gole drużyny zawodnika / przeciwnika, gdy był na boisku (migracja 079; brak = 0).
export type PlayerFactTuple = [number, number, number, number, number, number, number, number, number, number, number?, number?]

// Liczby rzadkie (migracja 076, dogrywka — 078) — tylko występy, przy których któraś nie jest zerem:
// [personIdx, matchIdx, ownGoals, penGoals, penSaved, penMissed, soScored, soSaved, soMissed,
//  gkConceded, gkPenConceded, gkPenSaved, gkPenMissed, gkSoConceded, gkSoSaved, gkSoMissed, etGoals, etMinutes]
// Brakujące pola na końcu (dane sprzed migracji) = 0.
export type PlayerExtraTuple = number[]

export type PlayersDataset = {
  version: number
  countries: PublicCountryTuple[]
  people: PublicPersonTuple[]
  facts: PlayerFactTuple[]
  // Brak (dane sprzed migracji 076) = same zera.
  extras?: PlayerExtraTuple[]
  // Występy z klasycznym hat-trickiem (migracja 085): [personIdx, matchIdx]. Brak (dane sprzed migracji) = żadnego.
  hatTricks?: Array<[number, number]>
  // Minuty goli w czasie gry strzelca (migracja 088, tylko Polska): [personIdx, matchIdx, minuta1, minuta2, ...] —
  // minuta liczona od wejścia na boisko, w kolejności goli. Brak albo pusta lista (dane sprzed migracji, Rywale) —
  // wiersze bez minut goli (goalMinutes: null).
  goalMinutes?: number[][]
  // Gole Polski po kolei w meczu (migracja 089, tylko Polska): [matchIdx, strzelec1, strzelec2, ...] — strzelec =
  // personIdx, -1 = samobójczy rywala, -2 = bez strzelca w danych. Dekoduje lib/public/milestones (strzelec N-tego
  // gola reprezentacji); brak albo pusta lista (dane sprzed migracji, Rywale) — strzelec nieznany.
  teamGoals?: number[][]
  // Wejścia z ławki (migracja 090, tylko Polska): [personIdx, matchIdx, minuta, doliczona] — minuta zmiany. Do numeru
  // debiutanta (ta sama minuta wejścia = ten sam numer, lib/public/players/debuts.ts). Brak albo pusta lista (dane
  // sprzed migracji, Rywale) — wejście bez minuty (subOn: null).
  subOn?: number[][]
}

// Karne / samobóje zawodnika i liczby bramkarza w jednym meczu (pen = karny w meczu, so = seria rzutów karnych;
// gk = bramkarz: zdarzenia drużyny przeciwnej w czasie, gdy był na boisku).
export type PlayerRowExtras = {
  ownGoals: number
  penGoals: number
  penSaved: number
  penMissed: number
  soScored: number
  soSaved: number
  soMissed: number
  gkConceded: number
  gkPenConceded: number
  gkPenSaved: number
  gkPenMissed: number
  gkSoConceded: number
  gkSoSaved: number
  gkSoMissed: number
  // Dogrywka (mecz z dogrywką, także złoty gol): gole po 90. minucie i minuty rozegrane w dogrywce.
  etGoals: number
  etMinutes: number
}
const EXTRA_KEYS: readonly (keyof PlayerRowExtras)[] = [
  'ownGoals', 'penGoals', 'penSaved', 'penMissed', 'soScored', 'soSaved', 'soMissed',
  'gkConceded', 'gkPenConceded', 'gkPenSaved', 'gkPenMissed', 'gkSoConceded', 'gkSoSaved', 'gkSoMissed', 'etGoals', 'etMinutes',
]
const NO_EXTRAS: PlayerRowExtras = Object.fromEntries(EXTRA_KEYS.map((key) => [key, 0])) as PlayerRowExtras

// Pozycja w meczu (migracja 075; starsze dane — null).
export type PlayerPosition = 'GK' | 'DEF' | 'MID' | 'ATT'
const POSITIONS: readonly (PlayerPosition | null)[] = [null, 'GK', 'DEF', 'MID', 'ATT']

export type PlayerRow = PlayerRowExtras & {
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
  // Bramki w czasie gry zawodnika: jego drużyny (także samobóje przeciwnika) / przeciwnika; bez serii rzutów karnych.
  pitchGoalsFor: number
  pitchGoalsAgainst: number
  // Klasyczny hat-trick (085): trzy gole z rzędu w jednej połowie, bez innego gola pomiędzy — liczy baza.
  classicHatTrick: boolean
  // Minuty goli w czasie gry zawodnika (088; od wejścia na boisko, kolejno). null — brak tych danych w zbiorze.
  goalMinutes: number[] | null
  // Wejście z ławki (090): minuta zmiany i doliczona. null — 1. skład, nie zagrał albo brak minuty w danych.
  subOn: SubOnTime | null
}

export type SubOnTime = { minute: number; extra: number }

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

const NO_GOAL_MINUTES: number[] = []

const decoded = new WeakMap<PlayersDataset, PublicPlayer[]>()

// `matches` = zdekodowany katalog z tej samej wersji danych (numery meczów muszą się zgadzać).
export function decodePlayers(dataset: PlayersDataset, matches: readonly PublicMatch[]): PublicPlayer[] {
  const cached = decoded.get(dataset)
  if (cached) return cached

  const rowsByPerson: PlayerRow[][] = dataset.people.map(() => [])
  const extrasByFact = new Map<number, PlayerRowExtras>()
  for (const extra of dataset.extras ?? []) {
    const values = { ...NO_EXTRAS }
    EXTRA_KEYS.forEach((key, index) => {
      values[key] = extra[index + 2] ?? 0
    })
    extrasByFact.set(extra[0] * 100000 + extra[1], values)
  }
  const hatTricks = new Set((dataset.hatTricks ?? []).map(([personIdx, matchIdx]) => personIdx * 100000 + matchIdx))
  const goalMinutes = new Map((dataset.goalMinutes ?? []).map(([personIdx, matchIdx, ...minutes]) => [personIdx * 100000 + matchIdx, minutes]))
  const hasGoalMinutes = goalMinutes.size > 0
  const subOn = new Map((dataset.subOn ?? []).map(([personIdx, matchIdx, minute, extra]): [number, SubOnTime] => [personIdx * 100000 + matchIdx, { minute, extra: extra ?? 0 }]))
  for (const fact of dataset.facts) {
    const [personIdx, matchIdx, rawSide, flags, goals, assists, yellow, red, minutes, secondYellow, pitchFor, pitchAgainst] = fact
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
      ...(extrasByFact.get(personIdx * 100000 + matchIdx) ?? NO_EXTRAS),
      goals,
      assists,
      yellow,
      red,
      secondYellow: secondYellow ?? 0,
      minutes,
      outcome: outcomeForSide(match, side || match.polandSide),
      pitchGoalsFor: pitchFor ?? 0,
      pitchGoalsAgainst: pitchAgainst ?? 0,
      classicHatTrick: hatTricks.has(personIdx * 100000 + matchIdx),
      goalMinutes: hasGoalMinutes ? goalMinutes.get(personIdx * 100000 + matchIdx) ?? NO_GOAL_MINUTES : null,
      subOn: subOn.get(personIdx * 100000 + matchIdx) ?? null,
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
