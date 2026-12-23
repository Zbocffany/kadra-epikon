// Podsumowanie meczu (`match-summary`, get_public_match_summary, migracje 093–096, 100, 102) — gole po kolei z asystami,
// wynik do przerwy, niewykorzystane rzuty karne, kartki zawodników, zmiany (Polski — z nazwiskami), liczba zawodników
// wyjściowego składu, sędzia główny, wyjściowy skład Polski i średni wiek 1. składu rywala. Zakładki Meczów Wyniki, Gole,
// Kartki, Skład i Wiek. Mecz wskazany numerem z katalogu (idx); mecze liczone do statystyk, bez walkowerów.

import type { Side } from '@/lib/public/matches/catalog'
import type { PlayerPosition } from '@/lib/public/players/players'

// [id, first_name, last_name, nickname] — strzelcy goli obu drużyn (także samobójczych), asystenci, wykonawcy
// i bramkarze niewykorzystanych karnych, ukarani zawodnicy, sędziowie, wyjściowy skład Polski i obaj uczestnicy jej zmian.
export type MatchSummaryPersonTuple = [string, string | null, string | null, string | null]
// [nazwa, kod FIFA] — kraje sędziów w dniu meczu.
export type MatchSummaryCountryTuple = [string, string | null]
// [minuta, doliczona (0 = brak), strona drużyny, której gol się liczy (1 gospodarz, 2 gość), rodzaj (0 gol, 1 z karnego,
//  2 samobójczy), strzelec (numer w `people`, -1 = bez strzelca w danych), asystent (-1 = bez asysty; tylko zwykły gol),
//  kolejność (event_order w całym meczu, 0 = brak)].
export type MatchSummaryGoalTuple = [number | null, number, Side, number, number, number, number]
// Niewykorzystany rzut karny w meczu (bez serii karnych): [minuta, doliczona, strona drużyny wykonawcy, rodzaj
//  (0 obroniony, 1 chybiony), wykonawca, bramkarz (-1 = nie wpisany), kolejność].
export type MatchSummaryMissTuple = [number | null, number, Side, number, number, number, number]
// Kartka zawodnika (format 3, 095): [minuta, doliczona, strona drużyny ukaranego, rodzaj (0 żółta, 1 druga żółta,
//  2 czerwona), zawodnik, na boisku (0 z wyjściowego składu, 1 zmiennik, który już wszedł, 2 poza boiskiem, 3 brak
//  w składzie), kolejność, minuta i doliczona minuta wejścia ukaranego zmiennika (format 4, 096; null — nie zmiennik)].
export type MatchSummaryCardTuple = [number | null, number, Side, number, number, number, number, number | null, number | null]
// Zmiana (format 3): [minuta, doliczona, strona, kto zszedł (0 z wyjściowego składu, 1 zmiennik, 2 nieznany), kolejność,
//  minuta zejścia wchodzącego — zmieniony albo z czerwoną kartką (format 4, 096; null — grał do końca), zszedł, wszedł
//  (format 5, 100 — numery w `people`, -1 = nie wpisany; tylko zmiany Polski, zmiana rywala ma 6 pól)].
export type MatchSummarySubTuple = [number | null, number, Side, number, number, number | null, number?, number?]
// Zawodnik wyjściowego składu Polski (format 5, 100): [osoba, pozycja (1 bramkarz, 2 obrońca, 3 pomocnik, 4 napastnik,
//  0 brak), kapitan (1 = opaska)].
export type MatchSummaryLineupTuple = [number, number, number]
// [matchIdx, do przerwy gospodarz, do przerwy gość (null = nie wpisany), gole po kolei, niewykorzystane karne po kolei,
//  kartki po kolei, zmiany, [wyjściowy skład gospodarza, gościa], [sędzia, kraj sędziego (-1 = nieznany)] | null,
//  wyjściowy skład Polski, średni wiek 1. składu rywala (dni; null — brak)].
// Format 2 (094): asystent przy golu i niewykorzystane karne. Format 3 (095): kolejność zdarzeń, kartki, zmiany,
// wyjściowe składy i sędzia. Format 4 (096): minuta (z doliczoną) wejścia ukaranego zmiennika i minuta zejścia
// wchodzącego. Format 5 (100): wyjściowy skład Polski (pozycje, kapitan) i nazwiska przy zmianach Polski. Format 6
// (102): średni wiek 1. składu rywala w dniu meczu — tylko pełna jedenastka i co najmniej 9 zawodników z datą urodzenia
// (jak Polski — lib/public/matches/age.ts), średnia z tych, którzy ją mają.
export type MatchSummaryTuple = [
  number,
  number | null,
  number | null,
  MatchSummaryGoalTuple[],
  MatchSummaryMissTuple[],
  MatchSummaryCardTuple[],
  MatchSummarySubTuple[],
  [number, number],
  [number, number] | null,
  MatchSummaryLineupTuple[],
  (number | null)?,
]

export type MatchSummaryDataset = {
  version: number
  people: MatchSummaryPersonTuple[]
  countries: MatchSummaryCountryTuple[]
  matches: MatchSummaryTuple[]
}

export type SummaryPerson = { id: string; first_name: string | null; last_name: string | null; nickname: string | null }
export type SummaryCountry = { name: string; fifa_code: string | null }
export type GoalKind = 'goal' | 'penalty' | 'own'
export type SummaryGoal = {
  minute: number | null
  extra: number
  // Drużyna, której gol się liczy (samobójczy — drużyna przeciwna strzelcowi).
  side: Side
  kind: GoalKind
  scorer: SummaryPerson | null
  // Asystent (tylko zwykły gol; przy karnym i samobójczym — null).
  assist: SummaryPerson | null
  // Kolejność zdarzenia w meczu (event_order; 0 = brak) — gol i kartka w tej samej minucie.
  order: number
}
export type MissKind = 'saved' | 'missed'
export type SummaryMiss = {
  minute: number | null
  extra: number
  // Drużyna wykonawcy.
  side: Side
  kind: MissKind
  taker: SummaryPerson | null
  // Bramkarz, który obronił (gdy wpisany).
  keeper: SummaryPerson | null
  order: number
}
export type CardKind = 'yellow' | 'second' | 'red'
// Gdzie był ukarany: z wyjściowego składu na boisku, zmiennik, który już wszedł, poza boiskiem (rezerwowy albo już
// zmieniony — czerwona nie osłabia drużyny), brak w składzie meczu.
export type CardOnPitch = 'starter' | 'sub' | 'off' | 'unknown'
export type SummaryCard = {
  minute: number | null
  extra: number
  // Drużyna ukaranego.
  side: Side
  kind: CardKind
  player: SummaryPerson | null
  onPitch: CardOnPitch
  order: number
  // Minuta i doliczona minuta wejścia ukaranego zmiennika (onPitch 'sub'); inaczej null i 0.
  entered: number | null
  enteredExtra: number
}
export type SubOffRole = 'starter' | 'sub' | 'unknown'
// `exit` — minuta, w której wchodzący opuścił boisko (zmieniony albo z czerwoną kartką); null — grał do końca meczu.
// `off` / `on` — kto zszedł i kto wszedł (tylko zmiany Polski; rywal i brak w danych — null).
export type SummarySub = {
  minute: number | null
  extra: number
  side: Side
  offRole: SubOffRole
  order: number
  exit: number | null
  off: SummaryPerson | null
  on: SummaryPerson | null
}
// Zawodnik wyjściowego składu Polski: pozycja (null — brak w danych) i opaska kapitana.
export type SummaryLineupPlayer = { person: SummaryPerson; position: PlayerPosition | null; captain: boolean }
export type SummaryReferee = { person: SummaryPerson; country: SummaryCountry | null }
export type MatchSummary = {
  htHome: number | null
  htAway: number | null
  goals: SummaryGoal[]
  misses: SummaryMiss[]
  cards: SummaryCard[]
  subs: SummarySub[]
  // Zawodnicy wyjściowego składu: [gospodarz, gość] (0 — brak składu w danych).
  starters: [number, number]
  referee: SummaryReferee | null
  // Wyjściowy skład Polski (pusta lista — brak składu w danych); kolejność: linia (bramkarz, obrońcy, pomocnicy,
  // napastnicy, bez pozycji), w linii — jak w zbiorze (lineupLines w squad.ts sortuje po nazwisku).
  lineup: SummaryLineupPlayer[]
  // Średni wiek 1. składu rywala w dniu meczu (dni; format 6, migracja 102); null — niepełny skład albo mniej niż
  // 9 dat urodzenia.
  rivalXi: number | null
}

const GOAL_KINDS: readonly GoalKind[] = ['goal', 'penalty', 'own']
const MISS_KINDS: readonly MissKind[] = ['saved', 'missed']
const CARD_KINDS: readonly CardKind[] = ['yellow', 'second', 'red']
const ON_PITCH: readonly CardOnPitch[] = ['starter', 'sub', 'off', 'unknown']
const OFF_ROLES: readonly SubOffRole[] = ['starter', 'sub', 'unknown']
const LINEUP_POSITIONS: readonly (PlayerPosition | null)[] = [null, 'GK', 'DEF', 'MID', 'ATT']
const decoded = new WeakMap<MatchSummaryDataset, Map<number, MatchSummary>>()

// Podsumowania po numerze meczu z katalogu (dekodowanie raz na obiekt zbioru).
export function decodeMatchSummary(dataset: MatchSummaryDataset): Map<number, MatchSummary> {
  const cached = decoded.get(dataset)
  if (cached) return cached
  const people = dataset.people.map(([id, first_name, last_name, nickname]): SummaryPerson => ({ id, first_name, last_name, nickname }))
  const countries = dataset.countries.map(([name, fifa_code]): SummaryCountry => ({ name, fifa_code }))
  const summaries = new Map<number, MatchSummary>()
  const person = (index: number) => (index >= 0 ? people[index] ?? null : null)
  for (const [matchIdx, htHome, htAway, goals, misses, cards, subs, starters, referee, lineup, rivalXi] of dataset.matches) {
    const refereePerson = referee ? person(referee[0]) : null
    summaries.set(matchIdx, {
      htHome,
      htAway,
      goals: goals.map(([minute, extra, side, kind, scorer, assist, order]): SummaryGoal => ({
        minute,
        extra,
        side,
        kind: GOAL_KINDS[kind] ?? 'goal',
        scorer: person(scorer),
        assist: person(assist),
        order,
      })),
      misses: misses.map(([minute, extra, side, kind, taker, keeper, order]): SummaryMiss => ({
        minute,
        extra,
        side,
        kind: MISS_KINDS[kind] ?? 'missed',
        taker: person(taker),
        keeper: person(keeper),
        order,
      })),
      cards: cards.map(([minute, extra, side, kind, player, onPitch, order, entered, enteredExtra]): SummaryCard => ({
        minute,
        extra,
        side,
        kind: CARD_KINDS[kind] ?? 'yellow',
        player: person(player),
        onPitch: ON_PITCH[onPitch] ?? 'unknown',
        order,
        entered: entered ?? null,
        enteredExtra: enteredExtra ?? 0,
      })),
      subs: subs.map(([minute, extra, side, offRole, order, exit, off, on]): SummarySub => ({
        minute,
        extra,
        side,
        offRole: OFF_ROLES[offRole] ?? 'unknown',
        order,
        exit: exit ?? null,
        off: person(off ?? -1),
        on: person(on ?? -1),
      })),
      starters,
      referee: referee && refereePerson ? { person: refereePerson, country: referee[1] >= 0 ? countries[referee[1]] ?? null : null } : null,
      lineup: (lineup ?? []).flatMap(([index, position, captain]): SummaryLineupPlayer[] => {
        const player = person(index)
        return player ? [{ person: player, position: LINEUP_POSITIONS[position] ?? null, captain: captain === 1 }] : []
      }),
      rivalXi: rivalXi ?? null,
    })
  }
  decoded.set(dataset, summaries)
  return summaries
}

// Minuta jak w relacjach: „45+2'”, „90'”; bez minuty w danych — „–”.
export function formatGoalMinute(goal: { minute: number | null; extra: number }): string {
  if (goal.minute === null) return '–'
  return goal.extra > 0 ? `${goal.minute}+${goal.extra}'` : `${goal.minute}'`
}
