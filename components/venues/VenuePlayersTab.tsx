'use client'

// Miasta i stadiony → Zawodnicy (2026-12-31, układ i tabela 9 punktów zaakceptowane przez użytkownika; wzór — Rywale →
// Zawodnicy, RivalPlayersTab). Moduł zakładki karty PublicVenuesV2 (oba tryby: wiersz = miasto albo stadion): stan
// w adresie (`parseVenuePlayersUi` / `writeVenuePlayersUi`, zapisuje się tylko przy otwartej zakładce), pasek „Pokaż”,
// tabele, ramka i Jedenastka. Pary zawodnik × miejsce — lib/public/countries/players.ts (wspólne z Rywalami).
//
// - Te same mecze co w Ogólnych; liczą się mecze, w których zawodnik zagrał (sama ławka — nie), gole bez samobójczych
//   i serii karnych. Zbiory: piłkarze Polski (`players-poland`) po otwarciu zakładki, piłkarze rywali (`players-rivals`)
//   — w ich widoku, strzelcy rywali w Wszyscy — z przebiegu meczów (`match-summary`), kluby Polaków — Jedenastka.
// - Wszyscy — wiersz = miejsce: Mecze · Polacy (Zawodnicy · Strzelcy) · Rywale (Strzelcy); na start ▼ Zawodnicy.
//   Rozwinięcie: strzelcy rywali w jednej linijce (w Stadionach ze skrótem „Jedenastka →”), niżej Polacy w tym
//   miejscu, w Miastach na dole „Strona miasta →”.
// - Polacy / Zawodnicy rywali — wiersz = para zawodnik i miejsce (rekord w wierszu miejsca miałby ex aequo w 184 z 201
//   miast): Mecze · Gole · Asysty · Bilans Polski; na start ▼ Gole (przy tej samej liczbie wyżej mniej meczów).
//   Zawodnik rywala — flaga reprezentacji z dnia meczu. Rozwinięcie: mecze zawodnika w tym miejscu, „Strona zawodnika →”.
// - Polskie / Zagraniczne (kraj miejsca w dniu meczu, jak w Ogólnych) i „>1” / „>5” — w Wszyscy mecze w miejscu,
//   w parach mecze zawodnika w tym miejscu.
// - Jedenastka (ikonka zamiast wykresu i mapy) — tylko Stadiony → Wszyscy (decyzja użytkownika 2026-12-31: w Miastach
//   boisko niepotrzebne — miasto to kilka stadionów; w parach boiska nie ma), druga belka „Na boisku”: Polacy (z klubami)
//   · Rywale — jedenastka rywali (szara koszulka, bez klubów) z flagą reprezentacji przy każdym nazwisku (na stadionie
//   grały różne drużyny — na Narodowym 38 — flaga zawsze, także przy jednym rywalu, żeby układ nie skakał).

import { Fragment, useMemo, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import dynamic from 'next/dynamic'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import CountryFlag from '@/components/CountryFlag'
import { AssistIcon, GoalIcon, OwnGoalIcon, PenaltyGoalIcon } from '@/components/icons'
import { kvPresentationLabel, KvPresentationSwitch, type KvPresentation, type KvPresentationOption } from '@/components/kadra-v2/KadraV2Presentation'
import { KvDivider, type KvStatsItem } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvPanelMessage, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
import {
  KvElevenLoading,
  KvElevenShortcut,
  KvExpandChevron,
  KvExpansion,
  KvExpansionLink,
  KvMatchLine,
  kvOrderExpansion,
  kvScrollToEleven,
} from '@/components/kadra-v2/KadraV2Expand'
import { KvDecadeLegend, kvDecadeAttr, kvDecadesReason, kvDecadesRowsReason, useKvDecades } from '@/components/kadra-v2/KadraV2Decades'
import type { KvElevenGroup, KvElevenGroups, KvElevenTeamOf } from '@/components/kadra-v2/KvBestEleven'
import {
  KV_TONE_CLASS,
  kvGridStyle,
  KvHeadCount,
  KvHeadGroup,
  KvMobileSort,
  type KvHeadColumn,
  type KvMobileSortOption,
  type KvSortDir,
} from '@/components/kadra-v2/KadraV2Table'
import { keyboardToggle } from '@/components/matches/matchTableParts'
import { PhoneSummary } from '@/components/clubs/clubParts'
import type { GoalsDataStatus } from '@/components/countries/RivalGoalsTab'
import {
  compareNullable,
  datesText,
  matchesText,
  MatchScore,
  passesMin,
  readMinMatches,
  RIVAL_ROW_CLASS,
  RivalsTableFrame,
  writeMinMatches,
  type MinMatches,
  type Period,
} from '@/components/countries/countryParts'
import { placeWords, VenueFlags, VenueName, venueMatchesQuery } from '@/components/venues/venueParts'
import { outcomeForSide, type PublicMatch } from '@/lib/public/matches/catalog'
import type { PlayerClubs } from '@/lib/public/clubs/clubs'
import type { MatchFlow } from '@/lib/public/matches/results'
import type { PlayerRow, PublicPlayer } from '@/lib/public/players/players'
import { buildBestEleven, type ElevenTeam } from '@/lib/public/players/bestEleven'
import { careerDecade } from '@/lib/public/decades'
import { displayName, POLISH_COLLATOR, shortDisplayName } from '@/lib/public/people'
import { formatNumber, formatYearRange, normalizeText, pluralPl } from '@/lib/public/format'
import { buildVenueRows, venueLocationOf, type VenueKind, type VenueLocation, type VenueRow } from '@/lib/public/venues/venues'
import {
  bestPairs,
  comparePairs,
  pairsByRow,
  pairValue,
  playerPairs,
  rivalScorers,
  rivalTeamOf,
  type PairRecord,
  type PairSortKey,
  type PlayerPair,
  type ScorerCount,
} from '@/lib/public/countries/players'

// ---------------------------------------------------------------------------
// Stan w adresie
// ---------------------------------------------------------------------------

export type VenuePlayersView = 'all' | 'poland' | 'rivals'
export const VENUE_PLAYERS_VIEWS: readonly VenuePlayersView[] = ['all', 'poland', 'rivals']

// Wszyscy: players / scorers — Polacy, rScorers — strzelcy rywali; pary — PairSortKey (Mecze — wspólny klucz).
type AllKey = 'matches' | 'players' | 'scorers' | 'rScorers'
type SortKey = AllKey | PairSortKey

const ALL_KEYS: readonly SortKey[] = ['matches', 'players', 'scorers', 'rScorers']
const PAIR_KEYS: readonly SortKey[] = ['matches', 'goals', 'assists', 'wins', 'draws', 'losses']
const EVERY_KEY: readonly SortKey[] = [...ALL_KEYS, ...PAIR_KEYS.filter((key) => key !== 'matches')]

export type VenuePlayersUi = {
  view: VenuePlayersView
  sort: SortKey | null
  dir: KvSortDir
  // Telefon: kolumna zmienna, gdy „Według” wskazuje kolumnę stałą — ostatnio wybrana.
  show: SortKey | null
  min: MinMatches
  // „Polskie” / „Zagraniczne” (kraj miejsca w dniu meczu; w adresie loc=pl / loc=foreign).
  loc: VenueLocation | 'all'
  // Jedenastka (Stadiony → Wszyscy), wybrany stadion na przełączniku i belka „Na boisku” (Polacy / Rywale; w adresie
  // eteam=rival — tylko przy otwartym boisku, na start zawsze Polacy).
  as: 'table' | 'eleven'
  eg: string | null
  eteam: ElevenTeam
}

export const DEFAULT_VENUE_PLAYERS_UI: VenuePlayersUi = { view: 'all', sort: null, dir: 'desc', show: null, min: 'all', loc: 'all', as: 'table', eg: null, eteam: 'poland' }

const asSortKey = (value: string | null): SortKey | null => EVERY_KEY.find((key) => key === value) ?? null

export function parseVenuePlayersUi(params: URLSearchParams): VenuePlayersUi {
  const loc = params.get('loc')
  return {
    view: VENUE_PLAYERS_VIEWS.find((key) => key === params.get('view')) ?? 'all',
    sort: asSortKey(params.get('sort')),
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
    show: asSortKey(params.get('show')),
    min: readMinMatches(params.get('min')),
    loc: loc === 'pl' ? 'polish' : loc === 'foreign' ? 'foreign' : 'all',
    as: params.get('as') === 'eleven' ? 'eleven' : 'table',
    eg: params.get('eg'),
    eteam: params.get('eteam') === 'rival' ? 'rival' : 'poland',
  }
}

export function writeVenuePlayersUi(params: URLSearchParams, state: VenuePlayersUi) {
  if (state.view !== 'all') params.set('view', state.view)
  if (state.sort) {
    params.set('sort', state.sort)
    params.set('dir', state.dir)
  }
  if (state.loc !== 'all') params.set('loc', state.loc === 'polish' ? 'pl' : 'foreign')
  writeMinMatches(params, state.min)
  if (state.show) params.set('show', state.show)
  if (state.as === 'eleven') {
    params.set('as', 'eleven')
    if (state.eg) params.set('eg', state.eg)
    if (state.eteam === 'rival') params.set('eteam', 'rival')
  }
}

// Klucz „Pokaż więcej” bez formy, miejsca i drużyny Jedenastki.
function listKeyOf(key: string): string {
  const [path, search = ''] = key.split('?')
  const params = new URLSearchParams(search)
  for (const name of ['as', 'eg', 'eteam']) params.delete(name)
  const rest = params.toString()
  return rest ? `${path}?${rest}` : path
}

// ---------------------------------------------------------------------------
// Słowa trybu (miasto / stadion)
// ---------------------------------------------------------------------------

type KindWords = {
  // „w tym mieście” / „na tym stadionie”
  where: string
  // „w mieście” / „na stadionie”
  at: string
  // „miasta” / „stadiony” (mianownik l.mn.)
  places: string
  // „w miastach” / „na stadionach”
  atPlaces: string
  // „zawodnik i miasto” / „zawodnik i stadion”
  pair: string
  prevLabel: string
  nextLabel: string
  placeholder: string
  // „miasto po mieście” / „stadion po stadionie”
  oneByOne: string
}

const WORDS: Record<VenueKind, KindWords> = {
  cities: {
    where: 'w tym mieście',
    at: 'w mieście',
    places: 'miasta',
    atPlaces: 'w miastach',
    pair: 'zawodnik i miasto',
    prevLabel: 'Poprzednie miasto',
    nextLabel: 'Następne miasto',
    placeholder: 'Wpisz miasto…',
    oneByOne: 'miasto po mieście',
  },
  stadiums: {
    where: 'na tym stadionie',
    at: 'na stadionie',
    places: 'stadiony',
    atPlaces: 'na stadionach',
    pair: 'zawodnik i stadion',
    prevLabel: 'Poprzedni stadion',
    nextLabel: 'Następny stadion',
    placeholder: 'Wpisz stadion…',
    oneByOne: 'stadion po stadionie',
  },
}

// Miejsce w tekście (dymki, linijka na telefonie, przełącznik Jedenastki): miasto — nazwa; stadion — krótka nazwa z miastem.
function placeText(row: VenueRow, kind: VenueKind): string {
  return kind === 'cities' || !row.cityName ? row.shortName : `${row.shortName} (${row.cityName})`
}

// ---------------------------------------------------------------------------
// Kolumny
// ---------------------------------------------------------------------------

// summary — nazwa w linijce nad listą w rozwinięciu na telefonie; phone — napis w nagłówku kolumny na telefonie.
type PlayersColumn = KvHeadColumn & { key: SortKey; width: string; summary?: string; phone?: string }
type ColumnGroup = { label: string; columns: PlayersColumn[] }

function allGroups(kind: VenueKind): ColumnGroup[] {
  const { where } = WORDS[kind]
  const matches: PlayersColumn = { key: 'matches', label: 'Mecze', title: `Mecze Polski ${where} (rozegrane, bez walkowerów)`, width: '4rem', filters: 'applied' }
  const players: PlayersColumn = { key: 'players', label: 'Zawodnicy', title: `Polacy, którzy zagrali ${where} (sama ławka się nie liczy); w dymku — najwięcej meczów`, width: '5.75rem', filters: 'applied', summary: 'Polacy', phone: 'Polacy' }
  const scorers: PlayersColumn = { key: 'scorers', label: 'Strzelcy', title: `Polacy, którzy strzelili gola ${where} (bez samobójczych i serii rzutów karnych); w dymku — najwięcej goli`, width: '5rem', filters: 'applied', summary: 'Strzelcy Polski', phone: 'Strz. PL' }
  const rScorers: PlayersColumn = { key: 'rScorers', label: 'Strzelcy', title: `Zawodnicy rywali, którzy strzelili Polsce gola ${where} (bez samobójczych i serii rzutów karnych); w dymku — najwięcej goli`, width: '5rem', filters: 'applied', summary: 'Strzelcy rywali', phone: 'Strz. ryw.' }
  return [
    { label: '', columns: [matches] },
    { label: 'Polacy', columns: [players, scorers] },
    { label: 'Rywale', columns: [rScorers] },
  ]
}

function pairGroups(kind: VenueKind, polish: boolean): ColumnGroup[] {
  const { where } = WORDS[kind]
  const who = polish ? where : `przeciw Polsce ${where}`
  const balance = polish ? `w meczach zawodnika ${where}` : `w meczach z tym zawodnikiem ${where}`
  return [
    {
      label: '',
      columns: [
        { key: 'matches', label: 'Mecze', title: `Mecze zawodnika ${who} — te, w których zagrał (sama ławka się nie liczy)`, width: '4rem', filters: 'applied' },
        { key: 'goals', label: 'Gole', title: `Gole zawodnika ${who} (bez samobójczych i serii rzutów karnych); przy tej samej liczbie wyżej ten z mniejszą liczbą meczów`, width: '4rem', filters: 'applied' },
        { key: 'assists', label: 'Asysty', title: `Asysty zawodnika ${who}; przy tej samej liczbie wyżej ten z mniejszą liczbą meczów`, width: '4.25rem', filters: 'applied' },
      ],
    },
    {
      label: 'Bilans Polski',
      columns: [
        { key: 'wins', label: 'Z', title: `Zwycięstwa Polski ${balance}`, width: '2.75rem', tone: 'win', filters: 'applied', summary: 'Zwycięstwa Polski' },
        { key: 'draws', label: 'R', title: `Remisy ${balance} (także mecze rozstrzygnięte w karnych)`, width: '2.75rem', tone: 'draw', filters: 'applied', summary: 'Remisy' },
        { key: 'losses', label: 'P', title: `Porażki Polski ${balance}`, width: '2.75rem', tone: 'loss', filters: 'applied', summary: 'Porażki Polski' },
      ],
    },
  ]
}

const GROUPS: Record<VenueKind, Record<VenuePlayersView, ColumnGroup[]>> = {
  cities: { all: allGroups('cities'), poland: pairGroups('cities', true), rivals: pairGroups('cities', false) },
  stadiums: { all: allGroups('stadiums'), poland: pairGroups('stadiums', true), rivals: pairGroups('stadiums', false) },
}

// Sortowanie na start i telefon: kolumna stała i zmienna na start.
type LayoutSpec = { keys: readonly SortKey[]; sort: SortKey; fixed: SortKey; variable: SortKey }
const SPECS: Record<VenuePlayersView, LayoutSpec> = {
  all: { keys: ALL_KEYS, sort: 'players', fixed: 'players', variable: 'scorers' },
  poland: { keys: PAIR_KEYS, sort: 'goals', fixed: 'goals', variable: 'matches' },
  rivals: { keys: PAIR_KEYS, sort: 'goals', fixed: 'goals', variable: 'matches' },
}

const sortAllowed = (view: VenuePlayersView, key: SortKey | null): key is SortKey => key !== null && SPECS[view].keys.includes(key)

function sortLabels(kind: VenueKind, view: VenuePlayersView): Partial<Record<SortKey, string>> {
  if (view === 'all') return { matches: 'Mecze', players: 'Polacy (zawodnicy)', scorers: 'Strzelcy Polski', rScorers: 'Strzelcy rywali' }
  const at = WORDS[kind].at
  return { matches: `Mecze ${at}`, goals: 'Gole', assists: 'Asysty', wins: 'Z (zwycięstwa Polski)', draws: 'R (remisy)', losses: 'P (porażki Polski)' }
}

// Telefon: kolumny liczb — w parach wąskie (małe liczby; nazwisko i miejsce potrzebują miejsca).
const MOBILE_COL: Record<VenuePlayersView, string> = { all: '4rem', poland: '3.25rem', rivals: '3.25rem' }
const rem = (width: string) => Number.parseFloat(width)
const groupWidth = (columns: readonly PlayersColumn[]) => `${columns.reduce((sum, column) => sum + rem(column.width), 0)}rem`

function viewOptions(kind: VenueKind): ReadonlyArray<{ key: VenuePlayersView; label: string; title?: string }> {
  const words = WORDS[kind]
  const name = kind === 'cities' ? 'Miasta' : 'Stadiony'
  return [
    { key: 'all', label: 'Wszyscy', title: `${name}: ilu Polaków w nich grało i ilu strzelało gole — obu stron` },
    { key: 'poland', label: 'Polacy', title: `Polacy ${words.atPlaces} — wiersz to ${words.pair} (ten sam zawodnik bywa w kilku wierszach)` },
    { key: 'rivals', label: 'Zawodnicy rywali', title: `Zawodnicy rywali w meczach z Polską — wiersz to ${words.pair} (z flagą reprezentacji); bilans jest bilansem Polski` },
  ]
}
const VIEW_LABELS: Record<VenuePlayersView, string> = { all: 'Wszyscy', poland: 'Polacy', rivals: 'Zawodnicy rywali' }
// Belka „Na boisku” (Stadiony → Wszyscy → Jedenastka).
const ELEVEN_TEAM_OPTIONS: ReadonlyArray<{ key: ElevenTeam; label: string; title?: string }> = [
  { key: 'poland', label: 'Polacy', title: 'Najczęściej grający Polacy na stadionie, z klubami z dni meczów' },
  { key: 'rival', label: 'Rywale', title: 'Najczęściej grający przeciw Polsce zawodnicy rywali na stadionie — z flagą reprezentacji (na jednym stadionie grały różne drużyny)' },
]
const LOCATION_LABELS: Record<VenueLocation, string> = { polish: 'Polskie', foreign: 'Zagraniczne' }

const KvBestEleven = dynamic(() => import('@/components/kadra-v2/KvBestEleven').then((module) => module.KvBestEleven), { ssr: false, loading: KvElevenLoading })

// Jedenastka rywali: flaga reprezentacji z ostatniego meczu zawodnika w zestawie (ZSRR, potem Rosja — Rosja).
const rivalTeamFlag: KvElevenTeamOf = (entry) => rivalTeamOf(entry.last)

// ---------------------------------------------------------------------------
// Pomocnicze
// ---------------------------------------------------------------------------

type VenuePair = PlayerPair<VenueRow>

const PAIR_WORDS = ['para', 'pary', 'par'] as const
const goalsText = (count: number) => `${formatNumber(count)} ${pluralPl(count, 'gol', 'gole', 'goli')}`
const MATCH_WORDS = ['mecz', 'mecze', 'meczów'] as const
const GOAL_WORDS = ['gol', 'gole', 'goli'] as const

// Wiersz Wszyscy: miejsce, jego Polacy (pary) i strzelcy rywali.
type AllRow = { row: VenueRow; pairs: VenuePair[]; scorers: ScorerCount[]; players: number; polScorers: number }

function allValue(item: AllRow, key: SortKey): number {
  switch (key) {
    case 'players': return item.players
    case 'scorers': return item.polScorers
    case 'rScorers': return item.scorers.length
    default: return item.row.stats.matches
  }
}

// Przy równej wartości — więcej meczów, potem nazwa.
function compareAllRows(key: SortKey, dir: KvSortDir) {
  return (a: AllRow, b: AllRow) =>
    compareNullable(allValue(a, key), allValue(b, key), dir)
    || b.row.stats.matches - a.row.stats.matches
    || POLISH_COLLATOR.compare(a.row.name, b.row.name)
}

function playerMatchesQuery(player: PublicPlayer, query: string): boolean {
  return normalizeText(displayName(player)).includes(query)
}

// Dymek: kilku najlepszych w jednej liczbie (jedna osoba w linijce).
function topLines(head: string, items: ReadonlyArray<{ name: string; value: number; words: readonly [string, string, string] }>, limit = 5): string | undefined {
  const best = items.filter((item) => item.value > 0).slice(0, limit)
  if (best.length === 0) return undefined
  return [head, ...best.map((item) => `   ${item.name} — ${formatNumber(item.value)} ${pluralPl(item.value, ...item.words)}`)].join('\n')
}

function allTooltip(item: AllRow, key: SortKey, where: string): string | undefined {
  if (key === 'players') {
    const list = [...item.pairs].sort(comparePairs('matches', 'desc'))
    return topLines(`Najwięcej meczów ${where}:`, list.map((pair) => ({ name: shortDisplayName(pair.player), value: pair.rows.length, words: MATCH_WORDS })))
  }
  if (key === 'scorers') {
    const list = [...item.pairs].sort(comparePairs('goals', 'desc'))
    return topLines('Najwięcej goli:', list.map((pair) => ({ name: shortDisplayName(pair.player), value: pair.goals, words: GOAL_WORDS })))
  }
  if (key === 'rScorers') {
    return topLines('Najwięcej goli Polsce:', item.scorers.map((entry) => ({ name: shortDisplayName(entry.person), value: entry.goals, words: GOAL_WORDS })))
  }
  return undefined
}

// Okres miejsca w nawiasie (Wszyscy): lata meczów, w dymku daty pierwszego i ostatniego.
function placePeriod(row: VenueRow, where: string, scope: string): Period | null {
  const first = row.matches[0]
  const last = row.matches[row.matches.length - 1]
  if (!first || !last) return null
  return {
    text: formatYearRange(first.year, last.year),
    title: `${row.matches.length === 1 ? 'Mecz' : 'Pierwszy i ostatni mecz'} ${where} (${scope}):\n${datesText(first, last)}`,
  }
}

// Lata pary: „2008–2021”; dymek — daty pierwszego i ostatniego meczu.
function pairPeriod(pair: VenuePair, where: string): { text: string; title: string } {
  const first = pair.rows[0].match
  const last = pair.rows[pair.rows.length - 1].match
  return {
    text: formatYearRange(first.year, last.year),
    title: `${pair.rows.length === 1 ? 'Mecz' : 'Pierwszy i ostatni mecz'} zawodnika ${where}:\n${datesText(first, last)}`,
  }
}

const teamsText = (pair: VenuePair) => pair.teams.map((team) => team.name).join(', ')

// Rekord listy w ramce (dymek: pary z tą wartością, najwyżej 8).
function recordTooltip(head: string, record: PairRecord<VenuePair> | null, unit: (pair: VenuePair) => string, kind: VenueKind, rivals: boolean): string {
  if (!record) return head
  const lines = record.pairs.slice(0, 8).map((pair) => {
    const who = rivals ? `${displayName(pair.player)} (${teamsText(pair)})` : displayName(pair.player)
    return `   ${who} — ${placeText(pair.row, kind)}: ${unit(pair)} (${formatYearRange(pair.rows[0].match.year, pair.rows[pair.rows.length - 1].match.year)})`
  })
  if (record.pairs.length > 8) lines.push(`   i ${record.pairs.length - 8} ${pluralPl(record.pairs.length - 8, 'inny', 'innych', 'innych')}`)
  return [`${head}: ${formatNumber(record.value)}`, ...lines].join('\n')
}

const pairUnit = (pair: VenuePair) => `${goalsText(pair.goals)} w ${formatNumber(pair.rows.length)} ${pair.rows.length === 1 ? 'meczu' : 'meczach'}`
const pairMatchesUnit = (pair: VenuePair) => `${matchesText(pair.rows.length)}, ${goalsText(pair.goals)}`

// Ikona zdarzenia zawsze z liczbą (wspólna zasada kart V2).
function Counted({ count, icon, title }: { count: number; icon: ReactNode; title: string }) {
  if (count <= 0) return null
  return (
    <span className="inline-flex items-center gap-0.5" data-tooltip={title}>
      {icon}
      <span>{count}</span>
    </span>
  )
}

// Gole (z karnego — osobna ikona), asysty i samobóje zawodnika w meczu.
function GoalMarks({ row }: { row: PlayerRow }) {
  const regular = row.goals - row.penGoals
  return (
    <>
      <Counted count={regular} icon={<GoalIcon className="h-4 w-4" />} title={`Gole: ${regular}`} />
      <Counted count={row.penGoals} icon={<PenaltyGoalIcon className="h-4 w-4" />} title={`Gole z karnego: ${row.penGoals}`} />
      <Counted count={row.assists} icon={<AssistIcon className="h-4 w-4" />} title={`Asysty: ${row.assists}`} />
      <Counted count={row.ownGoals} icon={<OwnGoalIcon className="h-4 w-4" />} title={`Gole samobójcze: ${row.ownGoals}`} />
    </>
  )
}

// Rozwinięcie pary: na górze mecze z największą wartością sortowanej kolumny (Mecze — od najnowszego); bilans — Polski.
function rowValueOf(key: SortKey): ((row: PlayerRow) => number) | null {
  const outcome = (row: PlayerRow) => outcomeForSide(row.match, row.match.polandSide)
  switch (key) {
    case 'goals': return (row) => row.goals
    case 'assists': return (row) => row.assists
    case 'wins': return (row) => (outcome(row) === 'W' ? 1 : 0)
    case 'draws': return (row) => (outcome(row) === 'D' ? 1 : 0)
    case 'losses': return (row) => (outcome(row) === 'L' ? 1 : 0)
    default: return null
  }
}

// Nazwa w wierszu pary: zawodnik (odnośnik; telefon — inicjał), przy zawodniku rywala flaga reprezentacji z dni meczów
// (nazwa w dymku), potem miejsce — flaga kraju z dnia meczu i nazwa (stadion: krótka, szary dopisek z miastem), lata
// (komputer). Telefon: miejsce w drugiej linijce (w jednej nazwisko z miejscem się nie mieściło).
function PairName({ pair, kind, open, rivals, where }: { pair: VenuePair; kind: VenueKind; open: boolean; rivals: boolean; where: string }) {
  const { player, row } = pair
  const period = pairPeriod(pair, where)
  const city = kind === 'stadiums' ? row.cityName : null
  return (
    <span className="flex min-w-0 flex-col md:flex-row md:items-center md:gap-2">
      <span className="flex min-w-0 items-center gap-2 md:shrink-0">
        <SmartPrefetchLink
          href={`/people/${player.id}`}
          onClick={(event) => event.stopPropagation()}
          className="kv-name truncate text-[16px] font-bold hover:text-[var(--kv-green-bright)]"
        >
          <span className="md:hidden">{shortDisplayName(player)}</span>
          <span className="max-md:hidden">{displayName(player)}</span>
          {player.death_date ? <span className="ml-1 font-black text-[var(--kv-text-subtle)]">†</span> : null}
        </SmartPrefetchLink>
        {rivals
          ? pair.teams.map((team) => (
              <CountryFlag key={team.name} fifaCode={team.fifa} countryName={team.name} glossy className="h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px]" />
            ))
          : null}
        <span className="md:hidden"><KvExpandChevron open={open} /></span>
      </span>
      <span className="flex min-w-0 items-center gap-1.5 text-[13px] font-semibold text-[var(--kv-text-muted)] max-md:leading-tight">
        <span className="text-[var(--kv-text-subtle)] max-md:hidden">·</span>
        <span className="flex shrink-0 items-center gap-1 max-md:hidden"><VenueFlags flags={row.flags} /></span>
        <span className="min-w-0 truncate whitespace-nowrap text-[var(--kv-text)] md:text-[14px]" data-tooltip={city ? `${row.name}, ${city}` : undefined}>{row.shortName}</span>
        {city ? <span className="min-w-0 shrink-[100000] truncate whitespace-nowrap">{city}</span> : null}
        <span className="shrink-0 whitespace-nowrap tabular-nums text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip={period.title}>
          ({period.text})
        </span>
        <span className="max-md:hidden"><KvExpandChevron open={open} /></span>
      </span>
    </span>
  )
}

// Polak w rozwinięciu miejsca (Wszyscy): nazwisko, lata, mecze, gole, asysty — telefon: liczba sortowania.
function PairLine({ pair, stat, where }: { pair: VenuePair; stat: 'matches' | 'goals'; where: string }) {
  const { player } = pair
  const period = pairPeriod(pair, where)
  const count = (value: number, words: readonly [string, string, string], key: 'matches' | 'goals' | 'assists') => (
    <span className={`text-right tabular-nums ${key === stat ? 'font-semibold text-[var(--kv-text)]' : 'text-[var(--kv-text-muted)] max-md:hidden'}`}>
      {formatNumber(value)} {pluralPl(value, ...words)}
    </span>
  )
  return (
    <SmartPrefetchLink
      href={`/people/${player.id}`}
      className="kv-row grid grid-cols-[minmax(0,1fr)_6.5rem_6.5rem_5.5rem_6rem] items-center gap-3 py-2 pl-6 pr-4 text-[14px] max-md:grid-cols-[minmax(0,1fr)_auto_5.5rem] max-md:gap-2 max-md:px-2"
    >
      <span className="truncate font-semibold">
        <span className="md:hidden">{shortDisplayName(player)}</span>
        <span className="max-md:hidden">{displayName(player)}</span>
        {player.death_date ? <span className="ml-1 font-black text-[var(--kv-text-subtle)]">†</span> : null}
      </span>
      <span className="text-[13px] font-semibold tabular-nums text-[var(--kv-text-subtle)]" data-tooltip={period.title}>({period.text})</span>
      {count(pair.rows.length, MATCH_WORDS, 'matches')}
      {count(pair.goals, GOAL_WORDS, 'goals')}
      {count(pair.assists, ['asysta', 'asysty', 'asyst'], 'assists')}
    </SmartPrefetchLink>
  )
}

// ---------------------------------------------------------------------------
// Moduł zakładki
// ---------------------------------------------------------------------------

type PlayersTabStats = [KvStatsItem, KvStatsItem, KvStatsItem]
type Side<T> = { poland: T; rivals: T }

type VenuePlayersTabProps = {
  active: boolean
  kind: VenueKind
  // Mecze karty dozwolone przez filtry (isVenueStatsMatch); „Polskie” / „Zagraniczne” — w stanie zakładki.
  matches: readonly PublicMatch[]
  // Przebiegi meczów (strzelcy rywali w widoku Wszyscy) — zbiór „podsumowanie meczu”.
  flows: ReadonlyMap<number, MatchFlow> | null
  flowsStatus: GoalsDataStatus
  flowsError: string | null
  // Piłkarze Polski i rywali (zbiory `players-poland` / `players-rivals`); null — jeszcze nie ma.
  players: Side<readonly PublicPlayer[] | null>
  playersStatus: Side<GoalsDataStatus>
  playersError: Side<string | null>
  // Kluby Polaków z dni meczów (Jedenastka w Wszyscy, zbiór `player-clubs-poland`); null — jeszcze się wczytują.
  clubs: PlayerClubs | null
  // Szukaj (znormalizowane): miejsce (nazwa, miasto stadionu, kraj); w parach także nazwisko.
  query: string
  filtered: boolean
  state: VenuePlayersUi
  onChange: (patch: Partial<VenuePlayersUi>, push?: boolean) => void
  resetKey: string
  // Komunikat zamiast treści, póki karta wczytuje katalog meczów.
  loading: ReactNode | null
}

export function useVenuePlayersTab({
  active,
  kind,
  matches,
  flows,
  flowsStatus,
  flowsError,
  players,
  playersStatus,
  playersError,
  clubs,
  query,
  filtered,
  state,
  onChange,
  resetKey,
  loading,
}: VenuePlayersTabProps): { stats: PlayersTabStats; label: string; isDefault: boolean; content: ReactNode; decadesReason: string | undefined; decadesMeaning: string | undefined } {
  const [openRow, setOpenRow] = useState<string | null>(null)
  const listKey = listKeyOf(resetKey)
  const [page, setPage] = useState({ key: listKey, count: KV_PAGE_SIZE })
  const visibleCount = page.key === listKey ? page.count : KV_PAGE_SIZE

  const words = WORDS[kind]
  const isCities = kind === 'cities'
  const view = state.view
  const spec = SPECS[view]
  const min = state.min
  const location: VenueLocation | null = state.loc === 'all' ? null : state.loc
  const pairView = view !== 'all'
  // Boisko tylko w Stadionach → Wszyscy; belka „Na boisku” — Polacy albo rywale.
  const elevenAvailable = kind === 'stadiums' && view === 'all'
  const elevenOn = state.as === 'eleven' && elevenAvailable
  const elevenRival = elevenOn && state.eteam === 'rival'
  const presentation: KvPresentation = elevenOn ? 'eleven' : 'table'
  const polishPlayers = players.poland
  const rivalPlayers = players.rivals
  const pairDecadesMeaning = `dekada, w której zawodnik najczęściej grał ${words.where} (przy remisie — bliższa środkowi)`

  // Kolory dekad — tylko pary (wiersz = zawodnik w miejscu, lata jego meczów).
  const decadesSetting = useKvDecades()
  const decadesReason = kvDecadesReason(presentation) ?? (view === 'all' ? kvDecadesRowsReason(words.places) : undefined)
  const decadesOn = decadesSetting && !decadesReason

  // --- Sortowanie ---

  const requestedSort = sortAllowed(view, state.sort) ? state.sort : null
  const sortKey: SortKey = requestedSort ?? spec.sort
  const sortDir: KvSortDir = requestedSort ? state.dir : 'desc'
  const variableKey: SortKey = sortKey !== spec.fixed
    ? sortKey
    : state.show && sortAllowed(view, state.show) && state.show !== spec.fixed ? state.show : spec.variable

  function change(patch: Partial<VenuePlayersUi>, push = false) {
    onChange(patch, push)
  }

  // Dwa stany: nowa kolumna — od największej wartości, kolejne kliknięcie — odwrócenie. Stan na start nie trafia do URL.
  function changeSort(key: SortKey) {
    const nextDir: KvSortDir = sortKey !== key ? 'desc' : sortDir === 'desc' ? 'asc' : 'desc'
    const show = key === spec.fixed && variableKey !== spec.variable ? variableKey : null
    if (key === spec.sort && nextDir === 'desc') change({ sort: null, dir: 'desc', show })
    else change({ sort: key, dir: nextDir, show })
  }

  // --- Wiersze ---

  // Miejsca z meczów w zakresie filtrów i „Polskie” / „Zagraniczne” (kraj miejsca w dniu meczu, jak w Ogólnych).
  const placeRows = useMemo(() => {
    if (!active) return []
    const list = location === null ? matches : matches.filter((match) => venueLocationOf(match) === location)
    return buildVenueRows(list, kind)
  }, [active, matches, location, kind])
  const polishPairs = useMemo(
    () => (active && view !== 'rivals' && polishPlayers ? playerPairs(polishPlayers, placeRows, true) : []),
    [active, view, polishPlayers, placeRows]
  )
  const rivalPairs = useMemo(
    () => (active && view === 'rivals' && rivalPlayers ? playerPairs(rivalPlayers, placeRows, false) : []),
    [active, view, rivalPlayers, placeRows]
  )

  // Wszyscy: miejsca z listy (szukaj, „>1” / „>5” — mecze w miejscu), Polacy i strzelcy rywali.
  const allRows = useMemo<AllRow[]>(() => {
    if (!active || view !== 'all') return []
    const byPlace = pairsByRow(polishPairs)
    return placeRows
      .filter((row) => venueMatchesQuery(row, query) && passesMin(row.stats.matches, min))
      .map((row) => {
        const pairs = byPlace.get(row.key) ?? []
        return { row, pairs, scorers: rivalScorers(row.matches, flows), players: pairs.length, polScorers: pairs.filter((pair) => pair.goals > 0).length }
      })
      .sort(compareAllRows(sortKey, sortDir))
  }, [active, view, polishPairs, placeRows, flows, query, min, sortKey, sortDir])

  // Polacy / Zawodnicy rywali: pary z miejscami z listy (szukaj — miejsce albo nazwisko, „>1” / „>5” — mecze pary).
  const pairs = useMemo<VenuePair[]>(() => {
    if (!active || !pairView) return []
    const source = view === 'rivals' ? rivalPairs : polishPairs
    const sortBy: PairSortKey = sortKey === 'players' || sortKey === 'scorers' || sortKey === 'rScorers' ? 'goals' : sortKey
    return source
      .filter((pair) => (!query || venueMatchesQuery(pair.row, query) || playerMatchesQuery(pair.player, query)) && passesMin(pair.rows.length, min))
      .sort(comparePairs(sortBy, sortDir))
  }, [active, pairView, view, rivalPairs, polishPairs, query, min, sortKey, sortDir])

  const pairDecades = useMemo(() => {
    if (!decadesOn || !pairView) return null
    return new Map(pairs.map((pair) => [pair.key, careerDecade(pair.rows.map((row) => row.match.year))]))
  }, [decadesOn, pairView, pairs])

  // --- Gotowość danych ---

  const sideKey = view === 'rivals' ? 'rivals' : 'poland'
  const playersReady = (view === 'rivals' ? rivalPlayers : polishPlayers) !== null
  const flowsReady = view !== 'all' || flows !== null

  // --- Ramka ---

  const stats = useMemo<PlayersTabStats>(() => {
    const { atPlaces } = WORDS[kind]
    if (view === 'all') {
      const polish = new Set<string>()
      const polishScorers = new Set<string>()
      const scorerIds = new Set<string>()
      for (const item of allRows) {
        for (const pair of item.pairs) {
          polish.add(pair.player.id)
          if (pair.goals > 0) polishScorers.add(pair.player.id)
        }
        for (const entry of item.scorers) scorerIds.add(entry.person.id)
      }
      const value = (set: Set<string>, ok: boolean) => (ok ? formatNumber(set.size) : '–')
      return [
        { value: value(polish, playersReady), label: 'Polacy', title: `Polacy, którzy zagrali ${atPlaces} z listy (sama ławka się nie liczy)`, filters: 'applied' },
        { value: value(polishScorers, playersReady), label: 'Strzelcy Polski', title: `Polacy, którzy strzelili gola ${atPlaces} z listy (bez samobójczych i serii rzutów karnych)`, filters: 'applied' },
        { value: value(scorerIds, flows !== null), label: 'Strzelcy rywali', title: `Zawodnicy rywali, którzy strzelili Polsce gola ${atPlaces} z listy (bez samobójczych i serii rzutów karnych)`, filters: 'applied' },
      ]
    }
    const ids = new Set(pairs.map((pair) => pair.player.id))
    const countItem = { value: playersReady ? formatNumber(ids.size) : '–', label: 'Zawodnicy', filters: 'applied' as const }
    const goals = bestPairs(pairs, (pair) => pair.goals)
    if (view === 'poland') {
      const most = bestPairs(pairs, (pair) => pair.rows.length)
      return [
        { ...countItem, title: `Polacy na liście — każdy liczony raz, choć bywa w kilku wierszach (raz ${isCities ? 'z każdym miastem' : 'z każdym stadionem'})` },
        { value: most ? formatNumber(most.value) : '–', label: 'Najwięcej meczów', title: recordTooltip(`Najwięcej meczów Polaka ${isCities ? 'w jednym mieście' : 'na jednym stadionie'}`, most, pairMatchesUnit, kind, false), filters: 'applied' },
        { value: goals ? formatNumber(goals.value) : '–', label: 'Najwięcej goli', title: recordTooltip(`Najwięcej goli Polaka ${isCities ? 'w jednym mieście' : 'na jednym stadionie'}`, goals, pairUnit, kind, false), filters: 'applied' },
      ]
    }
    const scorers = new Set(pairs.filter((pair) => pair.goals > 0).map((pair) => pair.player.id))
    return [
      { ...countItem, title: `Zawodnicy rywali na liście, którzy zagrali przeciw Polsce ${atPlaces} z listy (sama ławka się nie liczy)` },
      { value: playersReady ? formatNumber(scorers.size) : '–', label: 'Strzelcy', title: `Zawodnicy rywali z listy, którzy strzelili Polsce gola (bez samobójczych i serii rzutów karnych)`, filters: 'applied' },
      { value: goals ? formatNumber(goals.value) : '–', label: 'Najwięcej goli Polsce', title: recordTooltip(`Najwięcej goli zawodnika rywala Polsce ${isCities ? 'w jednym mieście' : 'na jednym stadionie'}`, goals, pairUnit, kind, true), filters: 'applied' },
    ]
  }, [kind, isCities, view, allRows, pairs, playersReady, flows])

  // --- Jedenastka: przełącznik stadionów w kolejności tabeli (obie drużyny); na start rozwinięty stadion (`eg`) albo
  // pierwszy z listy ---

  const elevenPlaces = useMemo<VenueRow[]>(() => (elevenOn ? allRows.map((item) => item.row) : []), [elevenOn, allRows])
  const elevenPlace = elevenOn ? elevenPlaces.find((row) => row.key === state.eg) ?? elevenPlaces[0] ?? null : null
  // Przełącznik (17 rem): krótka nazwa stadionu, miasto w dopisku (nazwa z miastem w nawiasie się ucinała).
  const elevenGroupList = useMemo<KvElevenGroup[]>(() => elevenPlaces.map((row) => ({
    key: row.key,
    label: row.shortName,
    sub: row.cityName ?? formatYearRange(row.stats.fromYear, row.stats.toYear),
    search: [row.name, row.cityName ?? '', ...row.formerNames, ...row.flags.map((flag) => flag.name)].join(' '),
    matches: row.stats.matches,
    goals: elevenRival ? row.stats.conceded : row.stats.scored,
  })), [elevenPlaces, elevenRival])
  const elevenPlayers = elevenRival ? rivalPlayers : polishPlayers
  const eleven = useMemo(() => {
    if (!elevenPlace || !elevenPlayers) return null
    return buildBestEleven(elevenPlayers, new Set(elevenPlace.matches.map((match) => match.idx)), undefined, undefined, elevenRival ? 'rival' : 'poland')
  }, [elevenPlace, elevenPlayers, elevenRival])

  // Skrót z rozwinięcia — boisko tego stadionu, zawsze od Polaków.
  function openEleven(key: string) {
    change({ as: 'eleven', eg: key, eteam: 'poland' }, true)
    kvScrollToEleven()
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  const scope = filtered ? 'wg filtrów' : 'wszystkie mecze'
  const headSort = (key: string) => changeSort(key as SortKey)
  const mobileCol = MOBILE_COL[view]
  const columnGroups = GROUPS[kind][view]
  const allColumns = columnGroups.flatMap((group) => group.columns)
  const columnOf = (key: SortKey): PlayersColumn => allColumns.find((column) => column.key === key) ?? allColumns[0]
  const phoneColumn = (key: SortKey): PlayersColumn => {
    const column = columnOf(key)
    return { ...column, label: column.phone ?? column.label, width: mobileCol }
  }
  const mobileColumns: PlayersColumn[] = [phoneColumn(spec.fixed), phoneColumn(variableKey)]

  const toggle = (key: string) => setOpenRow((current) => (current === key ? null : key))
  const expandableRowProps = (key: string) =>
    ({ role: 'button', tabIndex: 0, 'aria-expanded': openRow === key, onClick: () => toggle(key), onKeyDown: keyboardToggle(() => toggle(key)) }) as const

  function mobileSort() {
    const labels = sortLabels(kind, view)
    const options: KvMobileSortOption<SortKey>[] = spec.keys.map((key) => ({ key, label: labels[key] ?? key }))
    return (
      <KvMobileSort
        options={options}
        active={sortKey}
        dir={sortDir}
        onSelect={(key) => {
          if (key !== sortKey) changeSort(key)
        }}
        onToggleDir={() => changeSort(sortKey)}
      />
    )
  }

  // Komórki liczb: grupy (komputer) i para kolumn telefonu.
  function valueCells(values: (key: SortKey) => ReactNode, tooltip: (key: SortKey) => string | undefined) {
    const toneOf = (column: PlayersColumn) => (column.tone ? KV_TONE_CLASS[column.tone] : column.key === sortKey ? 'text-[var(--kv-text)]' : 'text-[var(--kv-text-muted)]')
    const cell = (column: PlayersColumn, width: string, size: string) => (
      <span
        className={`shrink-0 whitespace-nowrap text-center ${size} tabular-nums ${column.key === sortKey ? 'font-bold' : 'font-semibold'} ${toneOf(column)}`}
        style={{ width }}
        data-tooltip={tooltip(column.key)}
      >
        {values(column.key)}
      </span>
    )
    return (
      <>
        {columnGroups.map((group, groupIndex) => (
          <div key={groupIndex} className="flex max-md:hidden">
            {group.columns.map((column, index) => (
              <Fragment key={column.key}>
                {index > 0 ? <KvDivider className="h-5 self-center" /> : null}
                {cell(column, column.width, 'text-[17px]')}
              </Fragment>
            ))}
          </div>
        ))}
        <div className="flex md:hidden">
          {mobileColumns.map((column, index) => (
            <Fragment key={index}>
              {index > 0 ? <KvDivider className="h-5 self-center" /> : null}
              {cell(column, mobileCol, 'text-[16px]')}
            </Fragment>
          ))}
        </div>
      </>
    )
  }

  // Telefon: nad listą okres i liczby z kolumn, które się nie mieszczą.
  function hiddenSummary(period: string, values: (key: SortKey) => ReactNode): Array<[string, ReactNode]> {
    const shown = new Set<SortKey>([spec.fixed, variableKey])
    return [
      ['Okres', period],
      ...allColumns.filter((column) => !shown.has(column.key)).map((column): [string, ReactNode] => [column.summary ?? column.label, values(column.key)]),
    ]
  }

  function tableGrid(nameMin: number) {
    const desktop = `2.25rem minmax(${nameMin}rem,1fr) ${columnGroups.map((group) => groupWidth(group.columns)).join(' ')}`
    const gridStyle: CSSProperties = kvGridStyle(desktop, `2rem minmax(0,1fr) calc(${mobileCol} + ${mobileCol} + 1px)`)
    const minRem = Math.ceil(2.25 + nameMin + allColumns.reduce((sum, column) => sum + rem(column.width), 0) + 0.75 * (columnGroups.length + 1) + 2)
    return { gridStyle, minRem }
  }

  function header(count: ReactNode) {
    return (
      <>
        <span />
        {count}
        {columnGroups.map((group, index) => (
          <KvHeadGroup key={index} label={group.label} columns={group.columns} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        ))}
        <KvHeadGroup columns={mobileColumns} activeKey={sortKey} dir={sortDir} onSort={headSort} className="md:hidden" sortHint />
      </>
    )
  }

  const onMore = () => setPage({ key: listKey, count: visibleCount + KV_PAGE_SIZE })

  // --- Wszyscy ---

  // Strzelcy rywali w jednej linijce (pierwszych 6, reszta w dymku) i skrót do Jedenastki tego miejsca.
  function scorersTop(item: AllRow): ReactNode {
    const { row, scorers } = item
    const shown = scorers.slice(0, 6)
    const rest = scorers.slice(6)
    return (
      <div className="kv-row flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-[var(--kv-row-border)] px-2 py-2 text-[13px] md:px-4">
        <span className="min-w-0 text-[var(--kv-text-muted)]" data-tooltip-info={`Zawodnicy rywali, którzy strzelili Polsce gola ${words.where} w meczach z listy (bez samobójczych i serii rzutów karnych)`}>
          {scorers.length === 0 ? `${placeText(row, kind)}: rywale bez gola strzelonego Polsce` : (
            <>
              Strzelcy rywali:{' '}
              {shown.map((entry, index) => (
                <Fragment key={entry.person.id}>
                  {index > 0 ? ', ' : ''}
                  <span className="text-[var(--kv-text)]">{shortDisplayName(entry.person)}</span>{' '}
                  <span className="font-bold tabular-nums text-[var(--kv-text)]">{entry.goals}</span>
                </Fragment>
              ))}
              {rest.length > 0 ? (
                <span data-tooltip={rest.slice(0, 30).map((entry) => `${shortDisplayName(entry.person)} — ${goalsText(entry.goals)}`).join('\n') + (rest.length > 30 ? `\ni ${rest.length - 30} innych` : '')}>
                  {' '}i {rest.length} {pluralPl(rest.length, 'inny', 'innych', 'innych')}
                </span>
              ) : null}
            </>
          )}
        </span>
        {elevenAvailable ? (
          <KvElevenShortcut
            title={`Jedenastka: najczęściej grający Polacy ${words.at} ${placeText(row, kind)}, w najczęstszej formacji (na boisku także rywale)`}
            onClick={() => openEleven(row.key)}
          />
        ) : null}
      </div>
    )
  }

  function renderAllTable() {
    if (allRows.length === 0) return <KvPanelMessage>{`Brak ${isCities ? 'miast' : 'stadionów'} pasujących do filtrów.`}</KvPanelMessage>
    const { gridStyle, minRem } = tableGrid(16)
    const visible = allRows.slice(0, visibleCount)
    const body = visible.map((item, index) => {
      const { row } = item
      const key = `r:${row.key}`
      const open = openRow === key
      const values = (column: SortKey): ReactNode => formatNumber(allValue(item, column))
      const listStat = sortKey === 'scorers' ? 'goals' : 'matches'
      const list = [...item.pairs].sort(comparePairs(listStat, 'desc'))
      return (
        <Fragment key={key}>
          <div {...expandableRowProps(key)} className={RIVAL_ROW_CLASS} style={gridStyle}>
            <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{index + 1}</span>
            <VenueName row={row} kind={kind} open={open} period={placePeriod(row, words.where, scope)} />
            {valueCells(values, (column) => allTooltip(item, column, words.where))}
          </div>
          {open ? (
            <KvExpansion
              key={`all:${listStat}`}
              items={list}
              itemKey={(pair) => pair.key}
              renderItem={(pair) => <PairLine pair={pair} stat={listStat} where={words.where} />}
              top={scorersTop(item)}
              summary={<PhoneSummary items={hiddenSummary(formatYearRange(row.stats.fromYear, row.stats.toYear), values)} />}
              footer={isCities ? <KvExpansionLink href={`/cities/${row.key}`}>Strona miasta</KvExpansionLink> : null}
              emptyText={`Brak Polaków w składach meczów ${words.where}.`}
            />
          ) : null}
        </Fragment>
      )
    })
    return (
      <>
        {mobileSort()}
        <RivalsTableFrame
          gridStyle={gridStyle}
          minRem={minRem}
          header={header(<KvHeadCount count={allRows.length} words={placeWords(kind)} />)}
          rows={body}
          remaining={allRows.length - visible.length}
          onMore={onMore}
        />
      </>
    )
  }

  // --- Polacy / Zawodnicy rywali ---

  function renderPairTable() {
    if (pairs.length === 0) return <KvPanelMessage>Brak zawodników pasujących do filtrów.</KvPanelMessage>
    const { gridStyle, minRem } = tableGrid(20)
    const visible = pairs.slice(0, visibleCount)
    const rivalsView = view === 'rivals'
    const body = visible.map((pair, index) => {
      const key = `p:${pair.key}`
      const open = openRow === key
      const values = (column: SortKey): ReactNode => {
        const value = pairValue(pair, column as PairSortKey)
        return value > 0 || column === 'matches' ? formatNumber(value) : <span className="text-[var(--kv-text-subtle)]">0</span>
      }
      const period = pairPeriod(pair, words.where)
      const place = kind === 'stadiums' && pair.row.cityName ? `${pair.row.name}, ${pair.row.cityName}` : pair.row.name
      return (
        <Fragment key={key}>
          <div {...expandableRowProps(key)} className={RIVAL_ROW_CLASS} style={gridStyle} {...kvDecadeAttr(decadesOn && !open, pairDecades?.get(pair.key) ?? null)}>
            <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{index + 1}</span>
            <PairName pair={pair} kind={kind} open={open} rivals={rivalsView} where={words.where} />
            {valueCells(values, () => undefined)}
          </div>
          {open ? (
            <KvExpansion
              key={`${view}:${sortKey}`}
              items={kvOrderExpansion([...pair.rows].reverse(), rowValueOf(sortKey))}
              itemKey={(row) => row.match.id}
              renderItem={(row) => <KvMatchLine match={row.match} score={<MatchScore match={row.match} />} cell={<GoalMarks row={row} />} />}
              summary={<PhoneSummary items={[[isCities ? 'Miasto' : 'Stadion', place], ...(rivalsView ? [['Reprezentacja', teamsText(pair)] as [string, ReactNode]] : []), ...hiddenSummary(period.text, values)]} />}
              footer={<KvExpansionLink href={`/people/${pair.player.id}`}>Strona zawodnika</KvExpansionLink>}
            />
          ) : null}
        </Fragment>
      )
    })
    return (
      <>
        {mobileSort()}
        {decadesOn ? <KvDecadeLegend meaning={pairDecadesMeaning} /> : null}
        <RivalsTableFrame
          gridStyle={gridStyle}
          minRem={minRem}
          header={header(
            <KvHeadCount count={pairs.length} words={PAIR_WORDS}>
              <span className="max-md:hidden"> · {words.pair}</span>
            </KvHeadCount>
          )}
          rows={body}
          remaining={pairs.length - visible.length}
          onMore={onMore}
        />
      </>
    )
  }

  function renderEleven() {
    if (!elevenPlace) return <KvPanelMessage>{`Brak ${isCities ? 'miast' : 'stadionów'} pasujących do filtrów.`}</KvPanelMessage>
    const rivalsView = elevenRival
    const groups: KvElevenGroups = {
      list: elevenGroupList,
      active: elevenPlace.key,
      onChange: (eg) => change({ eg }),
      chronological: false,
      prevLabel: words.prevLabel,
      nextLabel: words.nextLabel,
      placeholder: words.placeholder,
      matchesTitle: `mecze ${words.at}`,
      ...(rivalsView ? { goalsOf: 'rywali', goalsTitle: 'gole strzelone Polsce przez rywali' } : {}),
    }
    return (
      <KvBestEleven
        eleven={eleven}
        loading={rivalsView && rivalPlayers === null}
        error={rivalsView && playersStatus.rivals === 'error' ? playersError.rivals ?? 'błąd' : null}
        title={rivalsView ? `Najczęściej grający zawodnicy rywali ${words.where}` : `Najczęściej grający Polacy ${words.where}`}
        emptyNote={`Brak meczów ze składami ${words.where} (w zakresie filtrów).`}
        groups={groups}
        team={rivalsView ? 'rival' : 'poland'}
        clubs={rivalsView ? undefined : clubs}
        teamOf={rivalsView ? rivalTeamFlag : undefined}
        singles={{ many: `Każdy ${rivalsView ? 'zawodnik rywali' : 'Polak'} zagrał ${words.where} tylko raz`, one: `Jeden mecz ${words.where}` }}
      />
    )
  }

  function renderBody() {
    if (loading) return loading
    if (!playersReady) {
      const status = playersStatus[sideKey]
      return <KvPanelMessage>{status === 'error' ? `Nie udało się wczytać zawodników (${playersError[sideKey] ?? 'błąd'}). Odśwież stronę.` : 'Wczytywanie zawodników…'}</KvPanelMessage>
    }
    if (!flowsReady) {
      return <KvPanelMessage>{flowsStatus === 'error' ? `Nie udało się wczytać przebiegu meczów (${flowsError ?? 'błąd'}). Odśwież stronę.` : 'Wczytywanie strzelców…'}</KvPanelMessage>
    }
    if (elevenOn) return renderEleven()
    return view === 'all' ? renderAllTable() : renderPairTable()
  }

  // --- Pasek „Pokaż” ---

  const minTitle = (count: string) => (view === 'all'
    ? `Tylko ${words.places} z więcej niż ${count} (z uwzględnieniem filtrów). Łączy się z każdym wyborem w „Pokaż”.`
    : `Tylko zawodnicy z więcej niż ${count} ${words.where} (z uwzględnieniem filtrów). Łączy się z każdym wyborem w „Pokaż”.`)
  const locationTitle = (where: string) => `Tylko ${words.places} ${where} — kraj w dniu meczu, jak flaga w wierszu. Działa też w Jedenastce. Łączy się z każdym wyborem w „Pokaż”.`
  const toggles = [
    { key: 'polish', label: 'Polskie', title: locationTitle('w Polsce'), active: location === 'polish', onToggle: () => change({ loc: location === 'polish' ? 'all' : 'polish' }) },
    { key: 'foreign', label: 'Zagraniczne', title: locationTitle('za granicą'), active: location === 'foreign', onToggle: () => change({ loc: location === 'foreign' ? 'all' : 'foreign' }) },
    { key: 'gt1', label: '>1', title: minTitle('jednym meczem'), active: min === 'gt1', onToggle: () => change({ min: min === 'gt1' ? 'all' : 'gt1' }) },
    { key: 'gt5', label: '>5', title: minTitle('pięcioma meczami'), active: min === 'gt5', onToggle: () => change({ min: min === 'gt5' ? 'all' : 'gt5' }) },
  ]
  const presentationOptions: KvPresentationOption[] = elevenAvailable
    ? [{ key: 'eleven', title: `najczęściej grający ${words.at}, w najczęstszej formacji — Polacy albo rywale (belka „Na boisku”), ${words.oneByOne} (przełącznik nad boiskiem)` }]
    : []
  const toggleOn = min !== 'all' || location !== null
  const viewLabel = [
    view !== 'all' || !toggleOn ? VIEW_LABELS[view] : null,
    location ? LOCATION_LABELS[location] : null,
    toggleOn && min !== 'all' ? (min === 'gt5' ? '>5' : '>1') : null,
  ].filter(Boolean).join(' · ')

  // Jedenastka rozwiniętego stadionu; bez rozwiniętego — pierwszy z listy.
  function expandedPlace(): string | null {
    return openRow?.startsWith('r:') ? openRow.slice(2) : null
  }

  const content = active ? (
    <>
      <KvViewBar<VenuePlayersView>
        ariaLabel={`Pokaż — zawodnicy ${words.atPlaces}`}
        active={view}
        onChange={(next) => {
          if (next === view) return
          setOpenRow(null)
          // Nowy widok zaczyna się od tabeli (zasada serwisu 2026-12-16).
          change({ view: next, sort: null, dir: 'desc', show: null, as: 'table', eg: null, eteam: 'poland' })
        }}
        options={viewOptions(kind)}
        toggles={toggles}
        presentation={presentationOptions.length > 0 ? (
          <KvPresentationSwitch
            active={presentation}
            options={presentationOptions}
            onChange={(next) => change(next === 'eleven' ? { as: 'eleven', eg: expandedPlace(), eteam: 'poland' } : { as: 'table' })}
          />
        ) : undefined}
      />
      {elevenOn ? (
        <KvViewBar<ElevenTeam>
          label="Na boisku"
          ariaLabel="Na boisku — czyja jedenastka"
          active={state.eteam}
          onChange={(eteam) => change({ eteam })}
          options={ELEVEN_TEAM_OPTIONS}
        />
      ) : null}
      {renderBody()}
    </>
  ) : null

  return {
    stats,
    label: [viewLabel, kvPresentationLabel(presentation), elevenRival ? 'Rywale' : null].filter(Boolean).join(' · '),
    isDefault: view === 'all' && !toggleOn && presentation === 'table',
    content,
    decadesReason,
    decadesMeaning: pairView ? pairDecadesMeaning : undefined,
  }
}
