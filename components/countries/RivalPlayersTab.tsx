'use client'

// Rywale → Zawodnicy (2026-12-29, tabela 9 punktów zaakceptowana przez użytkownika: wiersze w widokach zawodników —
// zawodnicy, na start ▼ Gole, Jedenastka rywala bez klubów, bez kolumny Debiutanci). Moduł zakładki karty Rywale
// (PublicCountriesV2), zbudowany jak RivalCardsTab: stan w adresie (`parsePlayersUi` / `writePlayersUi`, zapisuje się
// tylko aktywna zakładka), pasek „Pokaż”, tabele, ramka i Jedenastka. Obliczenia — lib/public/countries/players.ts.
//
// - Liczą się mecze, w których zawodnik zagrał (sama ławka — nie); gole bez samobójczych i bez serii karnych.
//   Zbiory: piłkarze Polski (`players-poland`) od razu, piłkarze rywali (`players-rivals`) — po otwarciu ich widoku;
//   strzelcy rywala w widoku Wszyscy — z przebiegu meczów (`match-summary`, wspólny z Bramkami i Kartkami).
// - Wszyscy — wiersz = rywal: Mecze · Polacy (Zawodnicy · Strzelcy) · Rywal (Strzelcy); na start ▼ Zawodnicy.
//   Rozwinięcie: strzelcy rywala w jednej linijce i skrót „Jedenastka →”, niżej Polacy przeciw rywalowi (według
//   sortowania: Strzelcy — od goli, reszta — od meczów), na dole „Strona rywala →”.
// - Polacy / Zawodnicy rywali — wiersz = zawodnik przeciw rywalowi (para): Mecze · Gole · Asysty · Bilans Polski
//   (Z · R · P); na start ▼ Gole (przy tej samej liczbie wyżej mniej meczów). Rozwinięcie: mecze zawodnika z rywalem
//   z jego golami i asystami, na dole „Strona zawodnika →”.
//   „>1” / „>5” — więcej niż jeden / pięć meczów z tym rywalem; szukaj — rywal albo nazwisko.
// - Jedenastka (ikonka zamiast wykresu i mapy) — tylko Wszyscy (decyzja użytkownika 2026-12-31, jak w Miastach
//   i stadionach: w parach boiska nie ma), druga belka „Na boisku” (`eteam`): Polacy — najczęściej grający przeciw
//   rywalowi (z klubami) · Rywal — jedenastka rywala (szara koszulka, bez klubów); przełącznik rywali nad boiskiem
//   (`eg` — wiersz rywala).
// - Telefon: Wszyscy — Polacy (kolumna stała) + zmienna z „Według” (na start Strzelcy); zawodnicy — Gole (stała)
//   + zmienna (na start Mecze). Kolory dekad: tylko widoki zawodników (dekada, w której najczęściej grał z rywalem).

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
import type { KvElevenGroup, KvElevenGroups } from '@/components/kadra-v2/KvBestEleven'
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
  periodOf,
  readMinMatches,
  RIVAL_ROW_CLASS,
  RIVAL_WORDS,
  RivalName,
  RivalsTableFrame,
  rowMatchesQuery,
  writeMinMatches,
  type MinMatches,
} from '@/components/countries/countryParts'
import { outcomeForSide, type PublicMatch } from '@/lib/public/matches/catalog'
import type { PlayerClubs } from '@/lib/public/clubs/clubs'
import type { MatchFlow } from '@/lib/public/matches/results'
import type { PlayerRow, PublicPlayer } from '@/lib/public/players/players'
import { buildBestEleven, type ElevenTeam } from '@/lib/public/players/bestEleven'
import { careerDecade } from '@/lib/public/decades'
import { displayName, POLISH_COLLATOR, shortDisplayName } from '@/lib/public/people'
import { formatNumber, formatYearRange, normalizeText, pluralPl } from '@/lib/public/format'
import { buildCountryRows, type CountryRow } from '@/lib/public/countries/countries'
import {
  bestPairs,
  comparePairs,
  pairsByRow,
  pairValue,
  playerPairs,
  rivalScorers,
  type PairRecord,
  type PairSortKey,
  type PlayerPair,
  type ScorerCount,
} from '@/lib/public/countries/players'

// ---------------------------------------------------------------------------
// Stan w adresie
// ---------------------------------------------------------------------------

export type PlayersView = 'all' | 'poland' | 'rivals'
export const PLAYERS_VIEWS: readonly PlayersView[] = ['all', 'poland', 'rivals']

// Wszyscy: players / scorers — Polacy, rScorers — strzelcy rywala; widoki zawodników — PairSortKey (Mecze — wspólny klucz).
type AllKey = 'matches' | 'players' | 'scorers' | 'rScorers'
type SortKey = AllKey | PairSortKey

const ALL_KEYS: readonly SortKey[] = ['matches', 'players', 'scorers', 'rScorers']
const PAIR_KEYS: readonly SortKey[] = ['matches', 'goals', 'assists', 'wins', 'draws', 'losses']
const EVERY_KEY: readonly SortKey[] = [...ALL_KEYS, ...PAIR_KEYS.filter((key) => key !== 'matches')]

export type PlayersUi = {
  view: PlayersView
  sort: SortKey | null
  dir: KvSortDir
  // Telefon: kolumna zmienna, gdy „Według” wskazuje kolumnę stałą — ostatnio wybrana.
  show: SortKey | null
  min: MinMatches
  // Jedenastka (tylko Wszyscy), wybrany rywal na przełączniku (klucz wiersza rywala) i belka „Na boisku” (eteam=rival
  // — tylko przy otwartym boisku, na start zawsze Polacy).
  as: 'table' | 'eleven'
  eg: string | null
  eteam: ElevenTeam
}

export const DEFAULT_PLAYERS_UI: PlayersUi = { view: 'all', sort: null, dir: 'desc', show: null, min: 'all', as: 'table', eg: null, eteam: 'poland' }

const asSortKey = (value: string | null): SortKey | null => EVERY_KEY.find((key) => key === value) ?? null

export function parsePlayersUi(params: URLSearchParams): PlayersUi {
  return {
    view: PLAYERS_VIEWS.find((key) => key === params.get('view')) ?? 'all',
    sort: asSortKey(params.get('sort')),
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
    show: asSortKey(params.get('show')),
    min: readMinMatches(params.get('min')),
    as: params.get('as') === 'eleven' ? 'eleven' : 'table',
    eg: params.get('eg'),
    eteam: params.get('eteam') === 'rival' ? 'rival' : 'poland',
  }
}

export function writePlayersUi(params: URLSearchParams, state: PlayersUi) {
  if (state.view !== 'all') params.set('view', state.view)
  if (state.sort) {
    params.set('sort', state.sort)
    params.set('dir', state.dir)
  }
  writeMinMatches(params, state.min)
  if (state.show) params.set('show', state.show)
  if (state.as === 'eleven') {
    params.set('as', 'eleven')
    if (state.eg) params.set('eg', state.eg)
    if (state.eteam === 'rival') params.set('eteam', 'rival')
  }
}

// Klucz „Pokaż więcej” bez formy, rywala i drużyny Jedenastki.
function listKeyOf(key: string): string {
  const [path, search = ''] = key.split('?')
  const params = new URLSearchParams(search)
  for (const name of ['as', 'eg', 'eteam']) params.delete(name)
  const rest = params.toString()
  return rest ? `${path}?${rest}` : path
}

// ---------------------------------------------------------------------------
// Kolumny
// ---------------------------------------------------------------------------

// summary — nazwa w linijce nad listą w rozwinięciu na telefonie; phone — napis w nagłówku kolumny na telefonie.
type PlayersColumn = KvHeadColumn & { key: SortKey; width: string; summary?: string; phone?: string }
type ColumnGroup = { label: string; columns: PlayersColumn[] }

const ALL_COL: Record<AllKey, PlayersColumn> = {
  matches: { key: 'matches', label: 'Mecze', title: 'Mecze Polski z rywalem (z dawnymi państwami, np. ZSRR w wierszu Rosji)', width: '4rem', filters: 'applied' },
  players: { key: 'players', label: 'Zawodnicy', title: 'Polacy, którzy zagrali z rywalem (sama ławka się nie liczy); w dymku — najwięcej meczów z nim', width: '5.75rem', filters: 'applied', summary: 'Polacy', phone: 'Polacy' },
  scorers: { key: 'scorers', label: 'Strzelcy', title: 'Polacy, którzy strzelili rywalowi gola (bez samobójczych i serii rzutów karnych); w dymku — najwięcej goli', width: '5rem', filters: 'applied', summary: 'Strzelcy Polski', phone: 'Strz. PL' },
  rScorers: { key: 'rScorers', label: 'Strzelcy', title: 'Zawodnicy rywala, którzy strzelili Polsce gola (bez samobójczych i serii rzutów karnych); w dymku — najwięcej goli', width: '5rem', filters: 'applied', summary: 'Strzelcy rywala', phone: 'Strz. ryw.' },
}
const ALL_GROUPS: ColumnGroup[] = [
  { label: '', columns: [ALL_COL.matches] },
  { label: 'Polacy', columns: [ALL_COL.players, ALL_COL.scorers] },
  { label: 'Rywal', columns: [ALL_COL.rScorers] },
]

function pairColumns(polish: boolean): Record<PairSortKey, PlayersColumn> {
  const who = polish ? 'z rywalem' : 'przeciw Polsce'
  const balance = polish ? 'w meczach zawodnika z rywalem' : 'w meczach z tym zawodnikiem'
  return {
    matches: { key: 'matches', label: 'Mecze', title: `Mecze zawodnika ${who} — te, w których zagrał (sama ławka się nie liczy)`, width: '4rem', filters: 'applied' },
    goals: { key: 'goals', label: 'Gole', title: `Gole zawodnika ${who} (bez samobójczych i serii rzutów karnych); przy tej samej liczbie wyżej ten z mniejszą liczbą meczów`, width: '4rem', filters: 'applied' },
    assists: { key: 'assists', label: 'Asysty', title: `Asysty zawodnika ${who}; przy tej samej liczbie wyżej ten z mniejszą liczbą meczów`, width: '4.25rem', filters: 'applied' },
    wins: { key: 'wins', label: 'Z', title: `Zwycięstwa Polski ${balance}`, width: '2.75rem', tone: 'win', filters: 'applied', summary: 'Zwycięstwa Polski' },
    draws: { key: 'draws', label: 'R', title: `Remisy ${balance} (także mecze rozstrzygnięte w karnych)`, width: '2.75rem', tone: 'draw', filters: 'applied', summary: 'Remisy' },
    losses: { key: 'losses', label: 'P', title: `Porażki Polski ${balance}`, width: '2.75rem', tone: 'loss', filters: 'applied', summary: 'Porażki Polski' },
  }
}
const PAIR_COL = { poland: pairColumns(true), rivals: pairColumns(false) }

function pairGroups(columns: Record<PairSortKey, PlayersColumn>): ColumnGroup[] {
  return [
    { label: '', columns: [columns.matches, columns.goals, columns.assists] },
    { label: 'Bilans Polski', columns: [columns.wins, columns.draws, columns.losses] },
  ]
}
const PAIR_GROUPS = { poland: pairGroups(PAIR_COL.poland), rivals: pairGroups(PAIR_COL.rivals) }

// Sortowanie na start i telefon: kolumna stała i zmienna na start.
type LayoutSpec = { keys: readonly SortKey[]; sort: SortKey; fixed: SortKey; variable: SortKey }
const SPECS: Record<PlayersView, LayoutSpec> = {
  all: { keys: ALL_KEYS, sort: 'players', fixed: 'players', variable: 'scorers' },
  poland: { keys: PAIR_KEYS, sort: 'goals', fixed: 'goals', variable: 'matches' },
  rivals: { keys: PAIR_KEYS, sort: 'goals', fixed: 'goals', variable: 'matches' },
}

const sortAllowed = (view: PlayersView, key: SortKey | null): key is SortKey => key !== null && SPECS[view].keys.includes(key)

const SORT_LABELS: Record<PlayersView, Partial<Record<SortKey, string>>> = {
  all: { matches: 'Mecze', players: 'Polacy (zawodnicy)', scorers: 'Strzelcy Polski', rScorers: 'Strzelcy rywala' },
  poland: { matches: 'Mecze z rywalem', goals: 'Gole', assists: 'Asysty', wins: 'Z (zwycięstwa Polski)', draws: 'R (remisy)', losses: 'P (porażki Polski)' },
  rivals: { matches: 'Mecze przeciw Polsce', goals: 'Gole', assists: 'Asysty', wins: 'Z (zwycięstwa Polski)', draws: 'R (remisy)', losses: 'P (porażki Polski)' },
}

// Telefon: kolumny liczb — w widokach zawodników wąskie (małe liczby; nazwisko z flagą potrzebuje miejsca).
const MOBILE_COL: Record<PlayersView, string> = { all: '4rem', poland: '3.25rem', rivals: '3.25rem' }
const rem = (width: string) => Number.parseFloat(width)
const groupWidth = (columns: readonly PlayersColumn[]) => `${columns.reduce((sum, column) => sum + rem(column.width), 0)}rem`

const VIEW_OPTIONS: ReadonlyArray<{ key: PlayersView; label: string; title?: string }> = [
  { key: 'all', label: 'Wszyscy', title: 'Rywale: ilu Polaków z nimi grało i ilu strzelało gole — obu stron' },
  { key: 'poland', label: 'Polacy', title: 'Polacy przeciw rywalom — wiersz to zawodnik z jednym rywalem (ten sam zawodnik bywa w kilku wierszach)' },
  { key: 'rivals', label: 'Zawodnicy rywali', title: 'Zawodnicy rywali przeciw Polsce — wiersz to zawodnik i jego reprezentacja; bilans jest bilansem Polski' },
]
const VIEW_LABELS: Record<PlayersView, string> = { all: 'Wszyscy', poland: 'Polacy', rivals: 'Zawodnicy rywali' }

const ELEVEN_TITLE = 'najczęściej grający w meczach z rywalem, w najczęstszej formacji — Polacy albo zawodnicy rywala (belka „Na boisku”), rywal po rywalu (przełącznik nad boiskiem)'
// Belka „Na boisku” (Wszyscy → Jedenastka); wiersz to jeden rywal, więc „Rywal” w liczbie pojedynczej.
const ELEVEN_TEAM_OPTIONS: ReadonlyArray<{ key: ElevenTeam; label: string; title?: string }> = [
  { key: 'poland', label: 'Polacy', title: 'Najczęściej grający Polacy przeciw rywalowi, z klubami z dni meczów' },
  { key: 'rival', label: 'Rywal', title: 'Jedenastka rywala: najczęściej grający przeciw Polsce zawodnicy rywala, w jego najczęstszej formacji' },
]
const ELEVEN_WORDS = { prevLabel: 'Poprzedni rywal', nextLabel: 'Następny rywal', placeholder: 'Wpisz rywala…', matchesTitle: 'mecze z rywalem' }

const KvBestEleven = dynamic(() => import('@/components/kadra-v2/KvBestEleven').then((module) => module.KvBestEleven), { ssr: false, loading: KvElevenLoading })

// ---------------------------------------------------------------------------
// Pomocnicze
// ---------------------------------------------------------------------------

// Wiersz widoku zawodników — para „zawodnik i rywal” (ten sam zawodnik bywa w kilku wierszach), jak pary w Duetach.
const PAIR_WORDS = ['para', 'pary', 'par'] as const
const goalsText = (count: number) => `${formatNumber(count)} ${pluralPl(count, 'gol', 'gole', 'goli')}`
const PAIR_DECADES = 'dekada, w której zawodnik najczęściej grał z tym rywalem (przy remisie — bliższa środkowi)'

// Wiersz Wszyscy: rywal, jego Polacy (pary) i strzelcy rywala.
type AllRow = { row: CountryRow; pairs: PlayerPair[]; scorers: ScorerCount[]; players: number; polScorers: number }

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

// Dymek: kilku najlepszych w jednej liczbie (jedna osoba w linijce — dymek danych nie łamie wierszy).
function topLines(head: string, items: ReadonlyArray<{ name: string; value: number; words: readonly [string, string, string] }>, limit = 5): string | undefined {
  const best = items.filter((item) => item.value > 0).slice(0, limit)
  if (best.length === 0) return undefined
  return [head, ...best.map((item) => `   ${item.name} — ${formatNumber(item.value)} ${pluralPl(item.value, ...item.words)}`)].join('\n')
}

const MATCH_WORDS = ['mecz', 'mecze', 'meczów'] as const
const GOAL_WORDS = ['gol', 'gole', 'goli'] as const

function allTooltip(item: AllRow, key: SortKey): string | undefined {
  if (key === 'players') {
    const list = [...item.pairs].sort(comparePairs('matches', 'desc'))
    return topLines('Najwięcej meczów z rywalem:', list.map((pair) => ({ name: shortDisplayName(pair.player), value: pair.rows.length, words: MATCH_WORDS })))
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

// Lata par: „2008–2021”; dymek — daty pierwszego i ostatniego meczu.
function pairPeriod(pair: PlayerPair): { text: string; title: string } {
  const first = pair.rows[0].match
  const last = pair.rows[pair.rows.length - 1].match
  return {
    text: formatYearRange(first.year, last.year),
    title: `${pair.rows.length === 1 ? 'Mecz' : 'Pierwszy i ostatni mecz'} zawodnika z rywalem:\n${datesText(first, last)}`,
  }
}

// Rekord listy w ramce (dymek: pary z tą wartością, najwyżej 8).
function recordTooltip(head: string, record: PairRecord | null, unit: (pair: PlayerPair) => string): string {
  if (!record) return head
  const lines = record.pairs.slice(0, 8).map((pair) => `   ${displayName(pair.player)} — ${pair.teams.map((team) => team.name).join(', ')}: ${unit(pair)} (${formatYearRange(pair.rows[0].match.year, pair.rows[pair.rows.length - 1].match.year)})`)
  if (record.pairs.length > 8) lines.push(`   i ${record.pairs.length - 8} ${pluralPl(record.pairs.length - 8, 'inny', 'innych', 'innych')}`)
  return [`${head}: ${formatNumber(record.value)}`, ...lines].join('\n')
}

const pairUnit = (pair: PlayerPair) => `${goalsText(pair.goals)} w ${formatNumber(pair.rows.length)} ${pair.rows.length === 1 ? 'meczu' : 'meczach'}`
const pairMatchesUnit = (pair: PlayerPair) => `${matchesText(pair.rows.length)}, ${goalsText(pair.goals)}`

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

// Nazwa w wierszu pary: zawodnik (odnośnik; telefon — inicjał), flaga i reprezentacja z dni meczów, lata (komputer).
function PairName({ pair, open }: { pair: PlayerPair; open: boolean }) {
  const { player } = pair
  const period = pairPeriod(pair)
  const teams = pair.teams.map((team) => team.name).join(', ')
  return (
    <span className="flex min-w-0 items-center gap-2">
      <SmartPrefetchLink
        href={`/people/${player.id}`}
        onClick={(event) => event.stopPropagation()}
        className="kv-name truncate text-[16px] font-bold hover:text-[var(--kv-green-bright)] md:shrink-0"
      >
        <span className="md:hidden">{shortDisplayName(player)}</span>
        <span className="max-md:hidden">{displayName(player)}</span>
        {player.death_date ? <span className="ml-1 font-black text-[var(--kv-text-subtle)]">†</span> : null}
      </SmartPrefetchLink>
      {pair.teams.map((team) => (
        <CountryFlag key={team.name} fifaCode={team.fifa} countryName={team.name} glossy className="h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px]" />
      ))}
      <span className="min-w-0 truncate whitespace-nowrap text-[13px] font-semibold text-[var(--kv-text-muted)] max-md:hidden">{teams}</span>
      <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip={period.title}>
        ({period.text})
      </span>
      <KvExpandChevron open={open} />
    </span>
  )
}

// Polak w rozwinięciu rywala (Wszyscy): nazwisko, lata, mecze, gole, asysty — telefon: liczba sortowania.
function PairLine({ pair, stat }: { pair: PlayerPair; stat: 'matches' | 'goals' }) {
  const { player } = pair
  const period = pairPeriod(pair)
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

type PlayersTabProps = {
  active: boolean
  // Mecze z rywalami w zakresie filtrów karty (isCountryStatsMatch).
  matches: readonly PublicMatch[]
  // Przebiegi meczów (strzelcy rywala w widoku Wszyscy) — zbiór „podsumowanie meczu”.
  flows: ReadonlyMap<number, MatchFlow> | null
  flowsStatus: GoalsDataStatus
  flowsError: string | null
  // Piłkarze Polski i rywali (zbiory `players-poland` / `players-rivals`); null — jeszcze nie ma.
  players: Side<readonly PublicPlayer[] | null>
  playersStatus: Side<GoalsDataStatus>
  playersError: Side<string | null>
  // Kluby Polaków z dni meczów (Jedenastka w Wszyscy, zbiór `player-clubs-poland`); null — jeszcze się wczytują.
  clubs: PlayerClubs | null
  // Szukaj (znormalizowane): rywal (także dawne państwo); w widokach zawodników także nazwisko.
  query: string
  filtered: boolean
  state: PlayersUi
  onChange: (patch: Partial<PlayersUi>, push?: boolean) => void
  resetKey: string
  // Komunikat zamiast treści, póki karta wczytuje katalog meczów.
  loading: ReactNode | null
}

export function useRivalPlayersTab({
  active,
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
}: PlayersTabProps): { stats: PlayersTabStats; label: string; isDefault: boolean; content: ReactNode; decadesReason: string | undefined; decadesMeaning: string | undefined } {
  const [openRow, setOpenRow] = useState<string | null>(null)
  const listKey = listKeyOf(resetKey)
  const [page, setPage] = useState({ key: listKey, count: KV_PAGE_SIZE })
  const visibleCount = page.key === listKey ? page.count : KV_PAGE_SIZE

  const view = state.view
  const spec = SPECS[view]
  const min = state.min
  const pairView = view !== 'all'
  const elevenAvailable = view === 'all'
  const elevenOn = state.as === 'eleven' && elevenAvailable
  const elevenRival = elevenOn && state.eteam === 'rival'
  const presentation: KvPresentation = elevenOn ? 'eleven' : 'table'
  const polishPlayers = players.poland
  const rivalPlayers = players.rivals

  // Kolory dekad — tylko widoki zawodników (wiersz = zawodnik z rywalem, lata jego meczów).
  const decadesSetting = useKvDecades()
  const decadesReason = kvDecadesReason(presentation) ?? (view === 'all' ? kvDecadesRowsReason('rywale') : undefined)
  const decadesOn = decadesSetting && !decadesReason

  // --- Sortowanie ---

  const requestedSort = sortAllowed(view, state.sort) ? state.sort : null
  const sortKey: SortKey = requestedSort ?? spec.sort
  const sortDir: KvSortDir = requestedSort ? state.dir : 'desc'
  const variableKey: SortKey = sortKey !== spec.fixed
    ? sortKey
    : state.show && sortAllowed(view, state.show) && state.show !== spec.fixed ? state.show : spec.variable

  function change(patch: Partial<PlayersUi>, push = false) {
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

  const countryRows = useMemo(() => (active ? buildCountryRows(matches) : []), [active, matches])
  const polishPairs = useMemo(
    () => (active && view !== 'rivals' && polishPlayers ? playerPairs(polishPlayers, countryRows, true) : []),
    [active, view, polishPlayers, countryRows]
  )
  const rivalPairs = useMemo(
    () => (active && view === 'rivals' && rivalPlayers ? playerPairs(rivalPlayers, countryRows, false) : []),
    [active, view, rivalPlayers, countryRows]
  )

  // Wszyscy: rywale z listy (szukaj, „>1” / „>5” — mecze z rywalem), Polacy i strzelcy rywala.
  const allRows = useMemo<AllRow[]>(() => {
    if (!active || view !== 'all') return []
    const byRival = pairsByRow(polishPairs)
    return countryRows
      .filter((row) => rowMatchesQuery(row, query) && passesMin(row.stats.matches, min))
      .map((row) => {
        const pairs = byRival.get(row.key) ?? []
        return { row, pairs, scorers: rivalScorers(row.matches, flows), players: pairs.length, polScorers: pairs.filter((pair) => pair.goals > 0).length }
      })
      .sort(compareAllRows(sortKey, sortDir))
  }, [active, view, polishPairs, countryRows, flows, query, min, sortKey, sortDir])

  // Polacy / Zawodnicy rywali: pary z rywalami z listy (szukaj — rywal albo nazwisko, „>1” / „>5” — mecze pary).
  const pairs = useMemo<PlayerPair[]>(() => {
    if (!active || !pairView) return []
    const source = view === 'rivals' ? rivalPairs : polishPairs
    const sortBy: PairSortKey = sortKey === 'players' || sortKey === 'scorers' || sortKey === 'rScorers' ? 'goals' : sortKey
    return source
      .filter((pair) => (!query || rowMatchesQuery(pair.row, query) || playerMatchesQuery(pair.player, query)) && passesMin(pair.rows.length, min))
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
        { value: value(polish, playersReady), label: 'Polacy', title: 'Polacy, którzy zagrali z rywalami z listy (sama ławka się nie liczy)', filters: 'applied' },
        { value: value(polishScorers, playersReady), label: 'Strzelcy Polski', title: 'Polacy, którzy strzelili gola rywalom z listy (bez samobójczych i serii rzutów karnych)', filters: 'applied' },
        { value: value(scorerIds, flows !== null), label: 'Strzelcy rywali', title: 'Zawodnicy rywali z listy, którzy strzelili Polsce gola (bez samobójczych i serii rzutów karnych)', filters: 'applied' },
      ]
    }
    const ids = new Set(pairs.map((pair) => pair.player.id))
    const countItem = { value: playersReady ? formatNumber(ids.size) : '–', label: 'Zawodnicy', filters: 'applied' as const }
    const goals = bestPairs(pairs, (pair) => pair.goals)
    if (view === 'poland') {
      const most = bestPairs(pairs, (pair) => pair.rows.length)
      return [
        { ...countItem, title: 'Polacy na liście — każdy liczony raz, choć bywa w kilku wierszach (raz z każdym rywalem)' },
        { value: most ? formatNumber(most.value) : '–', label: 'Najwięcej meczów', title: recordTooltip('Najwięcej meczów Polaka z jednym rywalem', most, pairMatchesUnit), filters: 'applied' },
        { value: goals ? formatNumber(goals.value) : '–', label: 'Najwięcej goli', title: recordTooltip('Najwięcej goli Polaka jednemu rywalowi', goals, pairUnit), filters: 'applied' },
      ]
    }
    const scorers = new Set(pairs.filter((pair) => pair.goals > 0).map((pair) => pair.player.id))
    return [
      { ...countItem, title: 'Zawodnicy rywali na liście, którzy zagrali przeciw Polsce (sama ławka się nie liczy)' },
      { value: playersReady ? formatNumber(scorers.size) : '–', label: 'Strzelcy', title: 'Zawodnicy rywali z listy, którzy strzelili Polsce gola (bez samobójczych i serii rzutów karnych)', filters: 'applied' },
      { value: goals ? formatNumber(goals.value) : '–', label: 'Najwięcej goli Polsce', title: recordTooltip('Najwięcej goli zawodnika rywala Polsce', goals, pairUnit), filters: 'applied' },
    ]
  }, [view, allRows, pairs, playersReady, flows])

  // --- Jedenastka (Wszyscy): przełącznik rywali w kolejności tabeli; na start rozwinięty rywal (`eg`) albo pierwszy
  // z listy; „Na boisku”: Polacy albo zawodnicy rywala ---

  const elevenRows = useMemo<CountryRow[]>(() => (elevenOn ? allRows.map((item) => item.row) : []), [elevenOn, allRows])
  const elevenRow = elevenOn ? elevenRows.find((row) => row.key === state.eg) ?? elevenRows[0] ?? null : null
  const elevenGroupList = useMemo<KvElevenGroup[]>(() => elevenRows.map((row) => ({
    key: row.key,
    label: row.name,
    sub: formatYearRange(row.stats.fromYear, row.stats.toYear),
    search: row.predecessors.join(' '),
    matches: row.stats.matches,
    goals: elevenRival ? row.stats.conceded : row.stats.scored,
  })), [elevenRows, elevenRival])
  const elevenPlayers = elevenRival ? rivalPlayers : polishPlayers
  const eleven = useMemo(() => {
    if (!elevenRow || !elevenPlayers) return null
    return buildBestEleven(elevenPlayers, new Set(elevenRow.matches.map((match) => match.idx)), undefined, undefined, elevenRival ? 'rival' : 'poland')
  }, [elevenRow, elevenPlayers, elevenRival])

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
  const columnGroups = view === 'all' ? ALL_GROUPS : PAIR_GROUPS[view]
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
    const labels = SORT_LABELS[view]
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

  // Strzelcy rywala w jednej linijce (pierwszych 6, reszta w dymku) i skrót do Jedenastki tego rywala.
  function scorersTop(item: AllRow): ReactNode {
    const { row, scorers } = item
    const shown = scorers.slice(0, 6)
    const rest = scorers.slice(6)
    return (
      <div className="kv-row flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-[var(--kv-row-border)] px-2 py-2 text-[13px] md:px-4">
        <span className="min-w-0 text-[var(--kv-text-muted)]" data-tooltip-info="Zawodnicy rywala, którzy strzelili Polsce gola w meczach z listy (bez samobójczych i serii rzutów karnych)">
          {scorers.length === 0 ? `${row.name}: bez gola strzelonego Polsce` : (
            <>
              Strzelcy rywala:{' '}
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
        <KvElevenShortcut
          title={`Jedenastka: najczęściej grający Polacy przeciw rywalowi ${row.name}, w najczęstszej formacji`}
          onClick={() => openEleven(row.key)}
        />
      </div>
    )
  }

  function renderAllTable() {
    if (allRows.length === 0) return <KvPanelMessage>Brak rywali pasujących do filtrów.</KvPanelMessage>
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
            <RivalName row={row} open={open} period={periodOf(row, scope)} />
            {valueCells(values, (column) => allTooltip(item, column))}
          </div>
          {open ? (
            <KvExpansion
              key={`all:${listStat}`}
              items={list}
              itemKey={(pair) => pair.key}
              renderItem={(pair) => <PairLine pair={pair} stat={listStat} />}
              top={scorersTop(item)}
              summary={<PhoneSummary items={hiddenSummary(formatYearRange(row.stats.fromYear, row.stats.toYear), values)} />}
              footer={<KvExpansionLink href={`/countries/${row.key}`}>Strona rywala</KvExpansionLink>}
              emptyText="Brak Polaków w składach meczów z tym rywalem."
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
          header={header(<KvHeadCount count={allRows.length} words={RIVAL_WORDS} />)}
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
    const { gridStyle, minRem } = tableGrid(18)
    const visible = pairs.slice(0, visibleCount)
    const body = visible.map((pair, index) => {
      const key = `p:${pair.key}`
      const open = openRow === key
      const values = (column: SortKey): ReactNode => {
        const value = pairValue(pair, column as PairSortKey)
        return value > 0 || column === 'matches' ? formatNumber(value) : <span className="text-[var(--kv-text-subtle)]">0</span>
      }
      const period = pairPeriod(pair)
      return (
        <Fragment key={key}>
          <div {...expandableRowProps(key)} className={RIVAL_ROW_CLASS} style={gridStyle} {...kvDecadeAttr(decadesOn && !open, pairDecades?.get(pair.key) ?? null)}>
            <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{index + 1}</span>
            <PairName pair={pair} open={open} />
            {valueCells(values, () => undefined)}
          </div>
          {open ? (
            <KvExpansion
              key={`${view}:${sortKey}`}
              items={kvOrderExpansion([...pair.rows].reverse(), rowValueOf(sortKey))}
              itemKey={(row) => row.match.id}
              renderItem={(row) => <KvMatchLine match={row.match} score={<MatchScore match={row.match} />} cell={<GoalMarks row={row} />} />}
              summary={<PhoneSummary items={[['Rywal', pair.teams.map((team) => team.name).join(', ')], ...hiddenSummary(period.text, values)]} />}
              footer={<KvExpansionLink href={`/people/${pair.player.id}`}>Strona zawodnika</KvExpansionLink>}
            />
          ) : null}
        </Fragment>
      )
    })
    return (
      <>
        {mobileSort()}
        {decadesOn ? <KvDecadeLegend meaning={PAIR_DECADES} /> : null}
        <RivalsTableFrame
          gridStyle={gridStyle}
          minRem={minRem}
          header={header(
            <KvHeadCount count={pairs.length} words={PAIR_WORDS}>
              <span className="max-md:hidden"> · zawodnik i rywal</span>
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
    if (!elevenRow) return <KvPanelMessage>Brak rywali pasujących do filtrów.</KvPanelMessage>
    const rivalsView = elevenRival
    const groups: KvElevenGroups = {
      list: elevenGroupList,
      active: elevenRow.key,
      onChange: (eg) => change({ eg }),
      chronological: false,
      ...ELEVEN_WORDS,
      ...(rivalsView ? { goalsOf: 'rywala', goalsTitle: 'gole strzelone Polsce przez rywala' } : {}),
    }
    return (
      <KvBestEleven
        eleven={eleven}
        loading={rivalsView && rivalPlayers === null}
        error={rivalsView && playersStatus.rivals === 'error' ? playersError.rivals ?? 'błąd' : null}
        title={rivalsView ? 'Najczęściej grający zawodnicy rywala przeciw Polsce' : 'Najczęściej grający Polacy przeciw rywalowi'}
        emptyNote="Brak meczów ze składami z tym rywalem (w zakresie filtrów)."
        groups={groups}
        team={rivalsView ? 'rival' : 'poland'}
        clubs={rivalsView ? undefined : clubs}
        singles={{ many: rivalsView ? 'Każdy zawodnik rywala zagrał z Polską tylko raz' : 'Każdy Polak zagrał z tym rywalem tylko raz', one: 'Jeden mecz z tym rywalem' }}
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
    ? `Tylko rywale z więcej niż ${count} (z uwzględnieniem filtrów). Łączy się z każdym wyborem w „Pokaż”.`
    : `Tylko zawodnicy z więcej niż ${count} z tym rywalem (z uwzględnieniem filtrów). Łączy się z każdym wyborem w „Pokaż”.`)
  const toggles = [
    { key: 'gt1', label: '>1', title: minTitle('jednym meczem'), active: min === 'gt1', onToggle: () => change({ min: min === 'gt1' ? 'all' : 'gt1' }) },
    { key: 'gt5', label: '>5', title: minTitle('pięcioma meczami'), active: min === 'gt5', onToggle: () => change({ min: min === 'gt5' ? 'all' : 'gt5' }) },
  ]
  const presentationOptions: KvPresentationOption[] = elevenAvailable ? [{ key: 'eleven', title: ELEVEN_TITLE }] : []
  const toggleOn = min !== 'all'
  const viewLabel = [view !== 'all' || !toggleOn ? VIEW_LABELS[view] : null, toggleOn ? (min === 'gt5' ? '>5' : '>1') : null].filter(Boolean).join(' · ')

  // Jedenastka rozwiniętego rywala; bez rozwiniętego — pierwszy z listy.
  function expandedRival(): string | null {
    return openRow?.startsWith('r:') ? openRow.slice(2) : null
  }

  const content = active ? (
    <>
      <KvViewBar<PlayersView>
        ariaLabel="Pokaż — zawodnicy w meczach z rywalami"
        active={view}
        onChange={(next) => {
          if (next === view) return
          setOpenRow(null)
          // Nowy widok zaczyna się od tabeli (zasada serwisu 2026-12-16).
          change({ view: next, sort: null, dir: 'desc', show: null, as: 'table', eg: null, eteam: 'poland' })
        }}
        options={VIEW_OPTIONS}
        toggles={toggles}
        presentation={presentationOptions.length > 0 ? (
          <KvPresentationSwitch
            active={presentation}
            options={presentationOptions}
            onChange={(next) => change(next === 'eleven' ? { as: 'eleven', eg: expandedRival(), eteam: 'poland' } : { as: 'table' })}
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
    label: [viewLabel, kvPresentationLabel(presentation), elevenRival ? 'Rywal' : null].filter(Boolean).join(' · '),
    isDefault: view === 'all' && !toggleOn && presentation === 'table',
    content,
    decadesReason,
    decadesMeaning: pairView ? PAIR_DECADES : undefined,
  }
}

