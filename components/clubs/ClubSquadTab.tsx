'use client'

// Kluby → Skład (2026-12-27, tabela 9 punktów zaakceptowana przez użytkownika): z ilu klubów składa się drużyna w meczu.
// Moduł zakładki karty Kluby (PublicClubsV2), zbudowany jak zakładki karty Mecze (MatchAgeTab, MatchSquadTab): stan
// w adresie (`parseSquadUi` / `writeSquadUi` — te same nazwy parametrów co Ogólne, zapisuje się tylko aktywna zakładka),
// pasek „Pokaż”, belki, tabele, ramka i wykresy. Filtry, szukaj, przełącznik Polska / Rywale i układ karty — PublicClubsV2.
// Dane — lib/public/clubs/squad.ts (zawodnicy, którzy zagrali; klub i jego kraj z dnia meczu, jak w Ogólnych).
//
// Widoki (pasek „Pokaż”; bez przełączników Polskie / Zagraniczne i „>1” — wiersz to mecz, nie klub):
// - Wszystkie — mecz · Kluby: Na boisku · 1. skład · Kraje · Zawodnicy: Z polskich · Z zagranicznych (Rywale: Spoza kraju
//   — klub spoza kraju rywala w dniu meczu) · Z jednego klubu (klub i zawodnicy w dymku; przy remisie wszystkie kluby);
//   na start ▼ data. Rozwinięcie — skład klub po klubie: flaga kraju klubu w dniu meczu, nazwa z dnia meczu, zawodnicy
//   (najpierw 1. skład, potem wchodzący ▲) i gole; kluby od największej liczby zawodników; „Strona meczu →”.
// - Rekordy — liczone z bieżącej listy, jak w Meczach: Rekord · Wartość · Mecz („+N” — tyle samo w innych meczach);
//   rozwinięcie — 10 meczów najbliżej rekordu, przy „pierwszy / ostatni” — wszystkie takie mecze. Bez najdłuższej serii
//   meczów z zawodnikiem klubu — ta będzie na karcie Serie (decyzja użytkownika 2026-12-27).
// - Wg lat / Wg dekad — Mecze i te same kolumny średnio na mecz; „Z jednego klubu” — najwięcej w meczu okresu (klub
//   i mecz w dymku); rozwinięcie — mecze okresu.
// Ramka: Mecze · Kluby na mecz · Z zagranicy (Rywale: Spoza kraju) na mecz; Rekordy — Z jednego klubu · Najwięcej
// klubów · Najwięcej krajów (Rywale: Najwięcej spoza kraju).
// Telefon: mecz, kolumna stała Kluby (na boisku) i zmienna z „Według” (na start Z zagranicznych / Spoza kraju); lata
// i dekady — Mecze i zmienna (na start Kluby).
// Wykresy (ikonka; nowy widok zaczyna się od tabeli): Wszystkie — Mecze wg liczby klubów (słupek — tabela tylko z tymi
// meczami, „Pokaż wszystkie”); Wg lat / Wg dekad — belka „Na wykresie”: Kluby w meczu (dwie linie: na boisku
// i w 1. składzie; Wg lat ze znacznikami turniejów) i Ligi (Polska — słupki 100% według kraju klubu: Polska, Niemcy
// z RFN, Włochy, Anglia, Francja, inne; ClubLeaguesChart) albo Spoza kraju (Rywale — słupki średniej). Kliknięcie okresu
// — tabela z rozwiniętym rokiem / dekadą. Wg lat — Kluby w meczu i Spoza kraju z polem „Wygładź” (rok ± 2 lata z sum:
// kluby / zawodnicy spoza kraju ÷ mecze; copilot-instructions §28; `smooth=1`); Ligi i Wg dekad — bez pola.

import { Fragment, useMemo, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import dynamic from 'next/dynamic'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import CountryFlag from '@/components/CountryFlag'
import { GoalIcon } from '@/components/icons'
import { kvPresentationLabel, KvPresentationSwitch, type KvPresentation } from '@/components/kadra-v2/KadraV2Presentation'
import { KvDivider, type KvStatsItem } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvPanelMessage, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
import { KvExpandChevron, KvExpansionLink, kvGroupRowClass } from '@/components/kadra-v2/KadraV2Expand'
import { KvDecadeLegend, kvDecadeAttr, kvDecadesReason } from '@/components/kadra-v2/KadraV2Decades'
import {
  KV_ORDER_DATE,
  kvGridStyle,
  KvHeadCount,
  KvHeadGroup,
  KvMobileSort,
  type KvHeadColumn,
  type KvMobileSortOption,
} from '@/components/kadra-v2/KadraV2Table'
import { infoTooltip } from '@/components/kadra-v2/KadraV2Tooltip'
import type { CardsChartSeries, CardsChartSlot } from '@/components/matches/CardsCharts'
import type { ClubLeaguesChartGroup } from '@/components/clubs/ClubLeaguesChart'
import type { ClubsDataStatus, ClubsMode, ClubsModeData } from '@/components/clubs/PublicClubsV2'
import {
  dateValue,
  formatPerMatch,
  GROUP_ROW_CLASS,
  groupRem,
  groupWidth,
  keyboardToggle,
  MatchLeadCells,
  MatchTable,
  matchTooltip,
  MOBILE_BALANCE_COL,
  MOBILE_COL,
  MOBILE_DATE_COL,
  MOBILE_SCORE_COL,
  MOBILE_WIDE_COL,
  rem,
  ROW_BASE,
  toneClass,
  ValueCells,
  type StatColumn,
} from '@/components/matches/matchTableParts'
import { formatDate } from '@/lib/matches/display'
import { clubCountryOn } from '@/lib/public/clubs/clubs'
import {
  buildSquadMatches,
  groupSquadByPeriod,
  newerFirst,
  SQUAD_RECORD_RULES,
  squadRecord,
  type SquadClub,
  type SquadMatch,
  type SquadPeriod,
  type SquadPlayer,
  type SquadRecordKey,
  type SquadRecordResult,
  type SquadSums,
  type SquadTop,
} from '@/lib/public/clubs/squad'
import { decadeOfYear } from '@/lib/public/decades'
import { formatNumber, normalizeText, pluralPl } from '@/lib/public/format'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import { formatGoalMinute } from '@/lib/public/matches/summary'
import type { TournamentMarks } from '@/lib/public/matches/tournaments'
import { shortDisplayName } from '@/lib/public/people'
import { pooledSums, SMOOTH_LABEL, SMOOTH_RADIUS, SMOOTH_TITLE_SUFFIX, smoothToggleTitle, smoothYears } from '@/lib/public/smoothing'

// ---------------------------------------------------------------------------
// Stan w adresie
// ---------------------------------------------------------------------------

export type SquadView = 'all' | 'records' | 'years' | 'decades'
export const SQUAD_VIEWS: readonly SquadView[] = ['all', 'records', 'years', 'decades']
// Na wykresie (Wg lat / Wg dekad): kluby w meczu, kluby i kraje 1. składu, trzon 1. składu (zawodnicy z największego
// klubu i z trzech największych); Polska — ligi, Rywale — zawodnicy spoza kraju.
type SquadChartShow = 'clubs' | 'countries' | 'core' | 'leagues' | 'outside'
const CHART_SHOW_KEYS: readonly SquadChartShow[] = ['clubs', 'countries', 'core', 'leagues', 'outside']
type SortDir = 'asc' | 'desc'
// `date` — pierwsza kolumna widoku (data meczu, rok, dekada).
type SquadSortKey = 'date' | 'matches' | 'clubs' | 'starterClubs' | 'countries' | 'polish' | 'foreign' | 'outside' | 'top'
const SORT_KEYS: readonly SquadSortKey[] = ['date', 'matches', 'clubs', 'starterClubs', 'countries', 'polish', 'foreign', 'outside', 'top']

export type SquadUi = {
  view: SquadView
  sort: SquadSortKey | null
  dir: SortDir
  // Telefon: statystyka w kolumnie zmiennej, gdy „Według” wskazuje kolumnę stałą albo datę (ostatnio wybrana).
  show: SquadSortKey | null
  as: 'table' | 'chart'
  cshow: SquadChartShow | null
  // ☑ Wygładź (Wg lat: wszystkie wykresy poza Ligami).
  smooth: boolean
}

export const DEFAULT_SQUAD_UI: SquadUi = { view: 'all', sort: null, dir: 'desc', show: null, as: 'table', cshow: null, smooth: false }

function asSortKey(value: string | null): SquadSortKey | null {
  return value && (SORT_KEYS as readonly string[]).includes(value) ? (value as SquadSortKey) : null
}

export function parseSquadUi(params: URLSearchParams): SquadUi {
  const rawView = params.get('view')
  const cshow = params.get('cshow')
  return {
    view: SQUAD_VIEWS.find((view) => view === rawView) ?? 'all',
    sort: asSortKey(params.get('sort')),
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
    show: asSortKey(params.get('show')),
    as: params.get('as') === 'chart' ? 'chart' : 'table',
    cshow: CHART_SHOW_KEYS.find((key) => key === cshow) ?? null,
    smooth: params.get('smooth') === '1',
  }
}

export function writeSquadUi(params: URLSearchParams, state: SquadUi) {
  if (state.view !== 'all') params.set('view', state.view)
  if (state.sort) params.set('sort', state.sort)
  if (state.sort && state.dir === 'asc') params.set('dir', 'asc')
  if (state.show) params.set('show', state.show)
  const chart = state.as === 'chart' && state.view !== 'records'
  if (chart) params.set('as', 'chart')
  // Pierwszy wykres okresu (Kluby w meczu) — bez parametru.
  if (chart && isPeriodView(state.view) && state.cshow && state.cshow !== 'clubs') params.set('cshow', state.cshow)
  if (chart && state.smooth && state.view === 'years' && state.cshow !== 'leagues') params.set('smooth', '1')
}

// ---------------------------------------------------------------------------
// Kolumny (stałe szerokości: kreski w belce i w wierszach stoją w tych samych miejscach)
// ---------------------------------------------------------------------------

type PeriodView = 'years' | 'decades'
const isPeriodView = (view: SquadView): view is PeriodView => view === 'years' || view === 'decades'
type Column = StatColumn<SquadSortKey>
type Section = { label?: string; columns: Column[] }

const DATE_NOTE = 'klub z dnia meczu'
const COUNTRY_NOTE = 'kraj klubu w dniu meczu (Pogoń Lwów w 1921 r. — Polska, Dynamo Kijów w 1985 r. — ZSRR)'

// Kolumny meczu: Kluby (dwie) · Kraje · Zawodnicy (trzy) — jedna ścieżka siatki, kreski między grupami jak między
// kolumnami (tabela mieści się na ekranie 1366 px jak zakładki meczów).
function matchSections(mode: ClubsMode, period: boolean): Section[] {
  const poland = mode === 'poland'
  const who = poland ? 'Zawodnicy' : 'Zawodnicy rywala'
  const avg = period ? ' — średnio na mecz (mecz w rozwinięciu — jego liczba)' : ''
  return [
    {
      label: 'Kluby',
      columns: [
        { key: 'clubs', label: 'Na boisku', title: `Kluby zawodników, którzy zagrali (1. skład i wchodzący z ławki; ${DATE_NOTE})${avg}`, width: '4rem' },
        { key: 'starterClubs', label: '1. skład', title: `Kluby zawodników 1. składu${avg}`, width: '3.5rem' },
      ],
    },
    {
      columns: [{ key: 'countries', label: 'Kraje', title: `Kraje klubów zawodników, którzy zagrali — ${COUNTRY_NOTE}${avg}`, width: '3.25rem' }],
    },
    {
      label: 'Zawodnicy',
      columns: [
        { key: 'polish', label: 'Z polskich', title: `${who} z klubów polskich (${COUNTRY_NOTE})${avg}`, width: '4rem' },
        poland
          ? { key: 'foreign', label: 'Z zagranicznych', title: `Zawodnicy z klubów zagranicznych (kraj klubu w dniu meczu)${avg}`, width: '5.5rem' }
          : {
            key: 'outside',
            label: 'Spoza kraju',
            title: `Zawodnicy rywala z klubów spoza jego kraju — kraj klubu w dniu meczu inny niż kraj rywala w dniu meczu (Dynamo Kijów w 1985 r. to dla ZSRR klub własny)${avg}`,
            width: '5.5rem',
          },
        {
          key: 'top',
          label: 'Z jednego klubu',
          title: period
            ? 'Najwięcej zawodników jednego klubu w jednym meczu roku / dekady (klub i mecz — w dymku)'
            : 'Najwięcej zawodników jednego klubu na boisku (klub i zawodnicy — w dymku; przy remisie wszystkie kluby)',
          width: '5.5rem',
        },
      ],
    },
  ]
}

const MATCHES_COLUMNS: Column[] = [{ key: 'matches', label: 'Mecze', title: 'Mecze rozegrane (bez walkowerów)', width: '4rem' }]

const PHONE_LABELS: Partial<Record<SquadSortKey, string>> = { clubs: 'Kluby', starterClubs: '1. skład', foreign: 'Z zagr.', outside: 'Spoza', top: 'Z klubu', polish: 'Z pol.' }
// „Według” (telefon) — zaczyna się od napisu z nagłówka kolumny.
const SORT_LABELS: Record<SquadSortKey, string> = {
  date: 'Data',
  matches: 'Mecze',
  clubs: 'Kluby na boisku',
  starterClubs: 'Kluby w 1. składzie',
  countries: 'Kraje klubów',
  polish: 'Z polskich klubów',
  foreign: 'Z zagranicznych klubów',
  outside: 'Spoza kraju rywala',
  top: 'Z jednego klubu (najwięcej)',
}
const FIRST_LABELS: Record<SquadView, string> = { all: 'Data', records: 'Rekord', years: 'Rok', decades: 'Dekada' }

function sortKeysOf(view: SquadView, mode: ClubsMode): readonly SquadSortKey[] {
  const players: SquadSortKey[] = ['polish', mode === 'poland' ? 'foreign' : 'outside', 'top']
  if (view === 'records') return []
  if (isPeriodView(view)) return ['date', 'matches', 'clubs', 'starterClubs', 'countries', ...players]
  return ['date', 'clubs', 'starterClubs', 'countries', ...players]
}

// Siatki: mecz (pozycja, data, mecz, wynik) i kolumny — jak w zakładkach meczów; nazwa meczu najmniej 11,5rem, żeby
// tabela zmieściła się na ekranie 1366 px (mecz w otwartym roku / dekadzie — 10,25rem: wcięcie o 1,25rem).
const LEAD = '2.25rem 6.5rem minmax(11.5rem,1fr) 9.5rem'
const LEAD_TRACKS = [2.25, 6.5, 11.5, 9.5]
const NESTED_LEAD = '2.25rem 6.5rem minmax(10.25rem,1fr) 9.5rem'
const NESTED_LEAD_TRACKS = [2.25, 6.5, 10.25, 9.5]
const RECORD_VALUE_WIDTH = '15rem'
const PHONE_PAIR = `calc(${MOBILE_COL} + ${MOBILE_WIDE_COL} + 1px)`
const PHONE_ROW = `${MOBILE_DATE_COL} minmax(0,1fr) ${MOBILE_SCORE_COL} ${PHONE_PAIR}`
const PHONE_ROW_ONE = `${MOBILE_DATE_COL} minmax(0,1fr) ${MOBILE_SCORE_COL} ${MOBILE_WIDE_COL}`
const PHONE_GROUP = `minmax(0,1fr) calc(${MOBILE_COL} + ${MOBILE_BALANCE_COL} + 1px)`

function minRem(tracks: readonly number[]): number {
  return Math.ceil(tracks.reduce((sum, width) => sum + width, 0) + 0.75 * (tracks.length - 1) + 1.75)
}

const flatColumns = (sections: readonly Section[]) => sections.flatMap((section) => section.columns)
// Obie wersje (Polska / Rywale) mają te same szerokości.
const STATS_COLUMNS = flatColumns(matchSections('poland', false))
const STATS_WIDTH = groupWidth(STATS_COLUMNS)
const STATS_REM = groupRem(STATS_COLUMNS)

type RowKind = { kind: 'all' } | { kind: 'period' } | { kind: 'record'; def: RecordDef; result: SquadRecordResult }

const ALL_GRID = kvGridStyle(`${LEAD} ${STATS_WIDTH}`, PHONE_ROW)
const ALL_MIN_REM = minRem([...LEAD_TRACKS, STATS_REM])
const NESTED_GRID = kvGridStyle(`${NESTED_LEAD} ${STATS_WIDTH}`, PHONE_ROW_ONE)
const RECORD_ROW_GRID = kvGridStyle(`${NESTED_LEAD} ${RECORD_VALUE_WIDTH}`, PHONE_ROW_ONE)
const PERIOD_GRID = kvGridStyle(`minmax(8rem,1fr) ${groupWidth(MATCHES_COLUMNS)} ${STATS_WIDTH}`, PHONE_GROUP)
const PERIOD_MIN_REM = Math.max(minRem([8, groupRem(MATCHES_COLUMNS), STATS_REM]), minRem([...NESTED_LEAD_TRACKS, STATS_REM]) + 1.25)
const RECORD_GRID = kvGridStyle('minmax(13rem,1fr) 6.5rem minmax(18rem,1.6fr)', `minmax(0,1fr) ${MOBILE_BALANCE_COL}`)
const RECORD_MIN_REM = Math.max(minRem([13, 6.5, 18]), minRem([...NESTED_LEAD_TRACKS, rem(RECORD_VALUE_WIDTH)]) + 1.25)

function rowGrid(kind: RowKind, nested: boolean): CSSProperties {
  if (kind.kind === 'record') return RECORD_ROW_GRID
  return nested ? NESTED_GRID : ALL_GRID
}

// ---------------------------------------------------------------------------
// Liczby
// ---------------------------------------------------------------------------

const MATCH_WORDS = ['mecz', 'mecze', 'meczów'] as const
const CLUB_WORDS = ['klub', 'kluby', 'klubów'] as const
const COUNTRY_WORDS = ['kraj', 'kraje', 'krajów'] as const
const PLAYER_WORDS = ['zawodnik', 'zawodników', 'zawodników'] as const
const count = (n: number, words: readonly [string, string, string]) => `${formatNumber(n)} ${pluralPl(n, ...words)}`
const matchesText = (n: number) => count(n, MATCH_WORDS)
const clubsText = (n: number) => count(n, CLUB_WORDS)
const playersText = (n: number) => count(n, PLAYER_WORDS)
const average = (sum: number, n: number) => (n > 0 ? sum / n : null)
const opponentOf = (match: PublicMatch) => (match.polandSide === 1 ? match.awayTeamName : match.homeTeamName)
const starterCount = (entry: SquadMatch) => entry.squad.reduce((sum, club) => sum + club.starters, 0) + entry.noClubPlayers.filter((item) => item.row.isStarting).length

type MatchKey = Exclude<SquadSortKey, 'date' | 'matches'>

function entryValue(entry: SquadMatch, key: SquadSortKey): number {
  switch (key) {
    case 'clubs': return entry.clubs
    case 'starterClubs': return entry.starterClubs
    case 'countries': return entry.countries
    case 'polish': return entry.polish
    case 'foreign': return entry.foreign
    case 'outside': return entry.outside
    case 'top': return entry.top.value
    default: return dateValue(entry.match)
  }
}

function periodValue(period: SquadPeriod, key: SquadSortKey): number {
  const n = period.entries.length
  switch (key) {
    case 'date': return period.start
    case 'matches': return n
    case 'top': return period.best.top.value
    default: return n > 0 ? period.sums[key] / n : 0
  }
}

// Kluby z największą liczbą (przy remisie wszystkie) i ich zawodnicy.
function topText(top: SquadTop, what: 'players' | 'starters' | 'goals'): string {
  return top.clubs
    .map((club) => {
      const list = what === 'goals'
        ? club.players.filter((item) => item.row.goals > 0).map((item) => `${shortDisplayName(item.player)}${item.row.goals > 1 ? ` ${item.row.goals}` : ''}`)
        : club.players.filter((item) => what === 'players' || item.row.isStarting).map((item) => shortDisplayName(item.player))
      return `${club.name} (${list.join(', ')})`
    })
    .join('; ')
}

// Kraje klubów meczu z liczbą zawodników (od największej).
function countryList(entry: SquadMatch): string {
  const byCountry = new Map<string, number>()
  for (const club of entry.squad) {
    const country = clubCountryOn(club.club, entry.match.date)
    const name = country.name ?? country.fifa
    if (!name) continue
    byCountry.set(name, (byCountry.get(name) ?? 0) + club.players.length)
  }
  return [...byCountry].sort((a, b) => b[1] - a[1]).map(([name, n]) => `${name} ${n}`).join(', ')
}

function rivalCountry(match: PublicMatch): string {
  return match.opponentCountryName ?? opponentOf(match)
}

// ---------------------------------------------------------------------------
// Rekordy
// ---------------------------------------------------------------------------

type RecordDef = { key: SquadRecordKey; label: string; title: string; tile?: string }

const POLAND_RECORDS: readonly RecordDef[] = [
  { key: 'topPitch', label: 'Najwięcej z jednego klubu', tile: 'Z jednego klubu', title: 'Mecz z największą liczbą zawodników jednego klubu na boisku (1. skład i wchodzący z ławki); w dopisku klub' },
  { key: 'topStart', label: 'Najwięcej z jednego klubu w 1. składzie', title: 'Mecz z największą liczbą zawodników jednego klubu w 1. składzie; w dopisku klub' },
  { key: 'topGoals', label: 'Najwięcej goli z jednego klubu', title: 'Mecz, w którym zawodnicy jednego klubu strzelili najwięcej goli (także z karnych; bez serii rzutów karnych); w dopisku klub i strzelcy' },
  { key: 'mostClubs', label: 'Najwięcej klubów', title: 'Mecz z największą liczbą klubów zawodników, którzy zagrali (klub z dnia meczu)' },
  { key: 'fewestClubs', label: 'Najmniej klubów', title: 'Mecz z najmniejszą liczbą klubów zawodników, którzy zagrali (klub z dnia meczu)' },
  { key: 'mostCountries', label: 'Najwięcej krajów klubów', tile: 'Najwięcej krajów', title: `Mecz z największą liczbą krajów klubów zawodników, którzy zagrali — ${COUNTRY_NOTE}` },
  { key: 'mostForeign', label: 'Najwięcej z klubów zagranicznych', title: 'Mecz z największą liczbą zawodników z klubów zagranicznych na boisku (kraj klubu w dniu meczu)' },
  { key: 'mostPolish', label: 'Najwięcej z klubów polskich', title: 'Mecz z największą liczbą zawodników z klubów polskich na boisku (kraj klubu w dniu meczu)' },
  {
    key: 'xiNoPolish',
    label: '1. skład bez klubu polskiego',
    title: 'Pierwszy mecz, w którym w pełnym 1. składzie nie było nikogo z klubu polskiego. Wartość — ile takich meczów jest na liście; rozwinięcie — wszystkie, od pierwszego',
  },
  {
    key: 'pitchNoPolish',
    label: 'Pierwszy mecz bez klubu polskiego',
    title: 'Pierwszy mecz, w którym na boisku (1. skład i wchodzący z ławki) nie było nikogo z klubu polskiego. Wartość — ile takich meczów jest na liście; rozwinięcie — wszystkie, od pierwszego',
  },
  {
    key: 'noForeign',
    label: 'Ostatni mecz bez klubu zagranicznego',
    title: 'Ostatni mecz, w którym na boisku nie było nikogo z klubu zagranicznego. Wartość — ile takich meczów jest na liście; rozwinięcie — wszystkie, od ostatniego',
  },
]

const RIVAL_RECORDS: readonly RecordDef[] = [
  { key: 'topPitch', label: 'Najwięcej z jednego klubu', tile: 'Z jednego klubu', title: 'Mecz z największą liczbą zawodników rywala z jednego klubu na boisku (1. skład i wchodzący z ławki); w dopisku klub' },
  { key: 'mostClubs', label: 'Najwięcej klubów', title: 'Mecz z największą liczbą klubów zawodników rywala, którzy zagrali (klub z dnia meczu)' },
  { key: 'fewestClubs', label: 'Najmniej klubów', title: 'Mecz z najmniejszą liczbą klubów zawodników rywala, którzy zagrali (klub z dnia meczu)' },
  {
    key: 'mostOutside',
    label: 'Najwięcej spoza kraju',
    tile: 'Najwięcej spoza kraju',
    title: 'Mecz z największą liczbą zawodników rywala z klubów spoza jego kraju (kraj klubu i kraj rywala w dniu meczu)',
  },
  { key: 'mostPolish', label: 'Najwięcej z klubów polskich', title: 'Mecz z największą liczbą zawodników rywala z klubów polskich (kraj klubu w dniu meczu)' },
]

const recordsOf = (mode: ClubsMode) => (mode === 'poland' ? POLAND_RECORDS : RIVAL_RECORDS)
const isCountRecord = (key: SquadRecordKey) => SQUAD_RECORD_RULES[key].kind === 'count'

// Wartość meczu w rekordzie i dopisek (wiersz Rekordów i mecze w rozwinięciu).
function recordValue(def: RecordDef, entry: SquadMatch): { value: number; detail: string; phone: string } {
  const onPitch = `z ${formatNumber(entry.onPitch)} na boisku`
  switch (def.key) {
    case 'topPitch': return { value: entry.top.value, detail: entry.top.clubs.map((club) => club.name).join(', '), phone: formatNumber(entry.top.value) }
    case 'topStart': return { value: entry.topStart.value, detail: entry.topStart.clubs.map((club) => club.name).join(', '), phone: formatNumber(entry.topStart.value) }
    case 'topGoals': return { value: entry.topGoals.value, detail: topText(entry.topGoals, 'goals'), phone: formatNumber(entry.topGoals.value) }
    case 'mostClubs':
    case 'fewestClubs':
      return { value: entry.clubs, detail: `${playersText(entry.onPitch)}, ${count(entry.countries, COUNTRY_WORDS)}`, phone: formatNumber(entry.clubs) }
    case 'mostCountries': return { value: entry.countries, detail: `${clubsText(entry.clubs)}: ${countryList(entry)}`, phone: formatNumber(entry.countries) }
    case 'mostForeign': return { value: entry.foreign, detail: onPitch, phone: formatNumber(entry.foreign) }
    case 'mostOutside': return { value: entry.outside, detail: onPitch, phone: formatNumber(entry.outside) }
    case 'mostPolish': return { value: entry.polish, detail: onPitch, phone: formatNumber(entry.polish) }
    case 'xiNoPolish': {
      const clubs = entry.squad.filter((club) => club.starters > 0).length
      return { value: clubs, detail: `1. skład z ${clubsText(clubs)} zagranicznych`, phone: clubsText(clubs) }
    }
    case 'pitchNoPolish': return { value: entry.clubs, detail: `${clubsText(entry.clubs)} zagranicznych z ${count(entry.countries, COUNTRY_WORDS)}`, phone: clubsText(entry.clubs) }
    case 'noForeign': return { value: entry.clubs, detail: `${clubsText(entry.clubs)} polskich`, phone: clubsText(entry.clubs) }
  }
}

type RecordRow = { def: RecordDef; result: SquadRecordResult }

// ---------------------------------------------------------------------------
// Widoki i wykresy
// ---------------------------------------------------------------------------

function viewOptions(mode: ClubsMode): ReadonlyArray<{ key: SquadView; label: string; title: string }> {
  const foreign = mode === 'poland' ? 'z klubów polskich i zagranicznych' : 'z klubów polskich i spoza kraju rywala'
  return [
    { key: 'all', label: 'Wszystkie', title: `Mecze: z ilu klubów i krajów byli zawodnicy, którzy zagrali, ilu ${foreign}, najwięcej z jednego klubu; rozwinięcie — skład klub po klubie` },
    { key: 'records', label: 'Rekordy', title: mode === 'poland'
      ? 'Rekordy z listy meczów: najwięcej z jednego klubu (na boisku, w 1. składzie, gole), najwięcej i najmniej klubów, najwięcej krajów, najwięcej z klubów zagranicznych i polskich, pierwszy skład bez klubu polskiego, ostatni bez zagranicznego'
      : 'Rekordy z listy meczów: najwięcej z jednego klubu, najwięcej i najmniej klubów, najwięcej spoza kraju rywala, najwięcej z klubów polskich' },
    { key: 'years', label: 'Wg lat', title: 'Kluby, kraje i zawodnicy średnio na mecz w kolejnych latach; rozwinięcie — mecze z tego roku' },
    { key: 'decades', label: 'Wg dekad', title: 'Kluby, kraje i zawodnicy średnio na mecz w kolejnych dekadach; rozwinięcie — mecze z tej dekady' },
  ]
}

const VIEW_LABELS: Record<SquadView, string> = { all: 'Wszystkie', records: 'Rekordy', years: 'Wg lat', decades: 'Wg dekad' }

function chartOptions(mode: ClubsMode): ReadonlyArray<{ key: SquadChartShow; label: string; title: string }> {
  return [
    { key: 'clubs', label: 'Kluby w meczu', title: 'Kluby na mecz: zawodników, którzy zagrali (linia ciągła), i 1. składu (przerywana)' },
    { key: 'countries', label: 'Kluby i kraje', title: 'Z ilu klubów i z ilu krajów (kraj klubu w dniu meczu) był 1. skład — kluby (linia ciągła) i kraje (przerywana), średnio na mecz' },
    { key: 'core', label: 'Trzon składu', title: 'Ilu zawodników 1. składu było z klubu, który dał ich najwięcej (linia ciągła), i z trzech takich klubów razem (przerywana) — średnio na mecz' },
    mode === 'poland'
      ? { key: 'leagues', label: 'Ligi', title: 'Występy reprezentantów według kraju klubu w dniu meczu: Polska, Niemcy (z RFN), Włochy, Anglia, Francja i inne — słupki 100%' }
      : { key: 'outside', label: 'Spoza kraju', title: 'Zawodnicy rywala z klubów spoza jego kraju — średnio na mecz' },
  ]
}

function chartTitleOf(view: SquadView, mode: ClubsMode): string {
  if (view === 'all') return 'mecze według liczby klubów zawodników, którzy zagrali'
  const unit = view === 'years' ? 'latach' : 'dekadach'
  return mode === 'poland'
    ? `kluby i kraje w meczu, trzon 1. składu i ligi (kraje klubów) w kolejnych ${unit}`
    : `kluby i kraje w meczu, trzon 1. składu i zawodnicy spoza kraju rywala w kolejnych ${unit}`
}

// Wykresy z liniami (Wg lat / Wg dekad): sumy okresu na linię ciągłą i przerywaną (null — jedna linia).
const PERIOD_CHART_SUMS: Record<Exclude<SquadChartShow, 'leagues'>, readonly [keyof SquadSums, keyof SquadSums | null]> = {
  clubs: ['clubs', 'starterClubs'],
  countries: ['starterClubs', 'starterCountries'],
  core: ['topStart', 'startTop3'],
  outside: ['outside', null],
}

// Pierwsza linia dymku przy ☑ Wygładź: liczby z pięciu lat.
function smoothText(show: SquadChartShow, a: number, b: number | null): string {
  if (show === 'outside') return `${formatPerMatch(a)} zawodnika spoza kraju na mecz`
  if (show === 'countries') return `w 1. składzie ${formatPerMatch(a)} klubu z ${formatPerMatch(b)} kraju na mecz`
  if (show === 'core') return `z największego klubu ${formatPerMatch(a)} · z 3 największych ${formatPerMatch(b)} zawodnika 1. składu na mecz`
  return `na boisku ${formatPerMatch(a)} · w 1. składzie ${formatPerMatch(b)} klubu na mecz`
}

// Tytuł wykresu z liniami i jego legenda (kolory par linii z Meczów → Skład).
function periodChartTitle(show: SquadChartShow, years: boolean): string {
  const unit = years ? 'latach' : 'dekadach'
  if (show === 'outside') return `Zawodnicy rywala spoza jego kraju — średnio na mecz w kolejnych ${unit}`
  if (show === 'countries') return `Z ilu klubów i z ilu krajów był 1. skład — średnio na mecz w kolejnych ${unit}`
  if (show === 'core') return `Trzon 1. składu — zawodnicy z największego klubu i z trzech największych, średnio na mecz w kolejnych ${unit}`
  return `Kluby w meczu — na boisku i w 1. składzie, średnio w kolejnych ${unit}`
}

// Kluby na boisku i w 1. składzie — para kolorów linii z Meczów → Skład (sprawdzona dla daltonistów).
const CLUB_SERIES: CardsChartSeries[] = [
  { label: 'Na boisku', color: 'var(--kv-chart-home)' },
  { label: 'W 1. składzie', color: 'var(--kv-chart-away)' },
]
const COUNTRY_SERIES: CardsChartSeries[] = [
  { label: 'Kluby w 1. składzie', color: 'var(--kv-chart-home)' },
  { label: 'Kraje tych klubów', color: 'var(--kv-chart-away)' },
]
const CORE_SERIES: CardsChartSeries[] = [
  { label: 'Z największego klubu', color: 'var(--kv-chart-home)' },
  { label: 'Z 3 największych klubów', color: 'var(--kv-chart-away)' },
]
const SINGLE_COLOR = 'var(--kv-chart-mark)'

const CHART_LOADING = () => (
  <div className="flex h-[22rem] items-center justify-center rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] text-[15px] text-[var(--kv-text-muted)]">
    Wczytywanie wykresu…
  </div>
)
const CardsBarsChart = dynamic(() => import('@/components/matches/CardsCharts').then((module) => module.CardsBarsChart), { ssr: false, loading: CHART_LOADING })
const ClubLeaguesChart = dynamic(() => import('@/components/clubs/ClubLeaguesChart'), { ssr: false, loading: CHART_LOADING })

// ---------------------------------------------------------------------------
// Rozwinięcie meczu
// ---------------------------------------------------------------------------

const DASH = <span className="text-[var(--kv-text-subtle)]">–</span>

function PlayerName({ item, basePath }: { item: SquadPlayer; basePath: string }) {
  const { player, row } = item
  return (
    <span className="whitespace-nowrap">
      {row.isStarting ? null : (
        <span className="mr-0.5 text-[var(--kv-green-bright)]" aria-label="wszedł z ławki" data-tooltip={`Wszedł z ławki${row.subOn ? ` (${formatGoalMinute(row.subOn)})` : ''}`}>▲</span>
      )}
      <SmartPrefetchLink href={`${basePath}/${player.id}`} className="font-semibold text-[var(--kv-text)] hover:text-[var(--kv-green-bright)]">
        {shortDisplayName(player)}
      </SmartPrefetchLink>
      {row.goals > 0 ? (
        <span className="ml-1 inline-flex items-center gap-0.5 align-[-2px] text-[13px] font-semibold tabular-nums text-[var(--kv-text-muted)]" data-tooltip={`Gole: ${row.goals}`}>
          <GoalIcon className="h-3.5 w-3.5 shrink-0" aria-label="gol" />
          {row.goals > 1 ? row.goals : null}
        </span>
      ) : null}
    </span>
  )
}

function PlayerList({ players, basePath }: { players: readonly SquadPlayer[]; basePath: string }) {
  return (
    <span className="min-w-0 leading-relaxed">
      {players.map((item, index) => (
        <Fragment key={item.player.id}>
          {index > 0 ? <span className="text-[var(--kv-text-subtle)]">, </span> : null}
          <PlayerName item={item} basePath={basePath} />
        </Fragment>
      ))}
    </span>
  )
}

function clubCountTitle(club: SquadClub): string {
  const subs = club.players.length - club.starters
  return `${playersText(club.players.length)}: ${club.starters} w 1. składzie${subs > 0 ? `, ${subs} z ławki` : ''}${club.goals > 0 ? `; gole: ${club.goals}` : ''}`
}

// Skład klub po klubie: flaga kraju klubu w dniu meczu, nazwa z dnia meczu (odnośnik do strony klubu), liczba
// zawodników i zawodnicy (1. skład od bramkarza, potem wchodzący ▲) z golami; na końcu zawodnicy bez klubu. Telefon —
// nad składem liczby z kolumn, których nie ma w wierszu.
function SquadDetails({ entry, mode, href, nested, basePath, summary }: { entry: SquadMatch; mode: ClubsMode; href: string; nested: boolean; basePath: string; summary: ReadonlyArray<[string, string]> }) {
  const rival = mode === 'rivals'
  return (
    <div
      className={`border-t border-[var(--kv-row-border)] ${nested ? 'pl-6 md:pl-14' : 'pl-3 md:pl-8'} pr-2`}
      style={{ backgroundColor: 'var(--kv-row-bg)', backgroundImage: 'linear-gradient(var(--kv-marked-shade), var(--kv-marked-shade))' }}
    >
      <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-[var(--kv-row-border)] py-2 text-[13px] md:hidden">
        {summary.map(([label, value]) => (
          <span key={label} className="inline-flex items-center gap-1 text-[var(--kv-text-muted)]">
            {label}
            <span className="font-bold tabular-nums text-[var(--kv-text)]">{value}</span>
          </span>
        ))}
      </div>
      <div className="max-w-[60rem] py-2.5 text-[14px]">
        <div className="mb-1 text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">
          {clubsText(entry.clubs)} · {playersText(entry.onPitch)} na boisku
        </div>
        {entry.squad.map((club) => {
          const country = clubCountryOn(club.club, entry.match.date)
          const countryName = country.name ?? 'Kraj nieznany'
          const today = club.club.countryName && club.club.countryName !== country.name ? ` (dziś: ${club.club.countryName})` : ''
          const own = rival ? (club.own ? ' — kraj rywala' : ' — spoza kraju rywala') : ''
          return (
            <div key={club.club.id} className="grid gap-x-3 py-1 md:grid-cols-[minmax(12rem,16rem)_minmax(0,1fr)] md:py-0.5">
              <span className="flex min-w-0 items-center gap-2">
                <CountryFlag
                  fifaCode={country.fifa}
                  countryName={countryName}
                  tooltip={`Kraj klubu w dniu meczu: ${countryName}${today}${own}`}
                  glossy
                  className="h-[12px] w-[18px] shrink-0"
                />
                <SmartPrefetchLink href={`/clubs/${club.club.id}`} className="min-w-0 truncate font-bold text-[var(--kv-text)] hover:text-[var(--kv-green-bright)]" data-tooltip={club.name !== club.club.name ? `Dziś: ${club.club.name}` : undefined}>
                  {club.name}
                </SmartPrefetchLink>
                <span className="shrink-0 font-bold tabular-nums text-[var(--kv-text-muted)]" data-tooltip={clubCountTitle(club)}>{club.players.length}</span>
              </span>
              <span className="min-w-0 pl-[26px] md:pl-0">
                <PlayerList players={club.players} basePath={basePath} />
              </span>
            </div>
          )
        })}
        {entry.noClubPlayers.length > 0 ? (
          <div className="grid gap-x-3 py-1 md:grid-cols-[minmax(12rem,16rem)_minmax(0,1fr)] md:py-0.5">
            <span className="flex min-w-0 items-center gap-2 pl-[26px] font-bold text-[var(--kv-text-muted)]" data-tooltip="Zawodnik bez klubu w dniu meczu albo bez wpisanego klubu — liczy się do zawodników na boisku, nie do klubów i krajów">
              Bez klubu
              <span className="tabular-nums">{entry.noClubPlayers.length}</span>
            </span>
            <span className="min-w-0 pl-[26px] md:pl-0">
              <PlayerList players={entry.noClubPlayers} basePath={basePath} />
            </span>
          </div>
        ) : null}
      </div>
      <KvExpansionLink href={href}>Strona meczu</KvExpansionLink>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Zakładka
// ---------------------------------------------------------------------------

type SquadStats = [KvStatsItem, KvStatsItem, KvStatsItem]
// Wszystkie z kliknięcia wykresu: lista tylko z meczami z tą liczbą klubów (stan tylko na stronie).
type ListFocus = { clubs: number }

type SquadTabProps = {
  active: boolean
  mode: ClubsMode
  data: ClubsModeData | null
  status: ClubsDataStatus
  // Mecze zestawu (rozegrane, bez walkowerów) i maska filtrów karty.
  statsMatches: readonly PublicMatch[]
  allowed: Uint8Array
  // Szukaj (znormalizowane): mecze z zawodnikiem klubu o tej nazwie (także dawnej).
  query: string
  state: SquadUi
  onChange: (patch: Partial<SquadUi>, push?: boolean) => void
  decades: boolean
  // Lata turniejów (Polska) — znaczniki pod osią wykresów Wg lat.
  marks: TournamentMarks | null
  numbers: ReadonlyMap<number, number>
  matchHref: (match: PublicMatch) => string
  // Strony zawodników.
  basePath: string
  resetKey: string
}

export function useClubSquadTab({
  active,
  mode,
  data,
  status,
  statsMatches,
  allowed,
  query,
  state,
  onChange,
  decades,
  marks,
  numbers,
  matchHref,
  basePath,
  resetKey,
}: SquadTabProps): { stats: SquadStats; label: string; isDefault: boolean; content: ReactNode; decadesReason: string | undefined; decadesMeaning: string } {
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set())
  const [openMatch, setOpenMatch] = useState<string | null>(null)
  const [listFocus, setListFocus] = useState<ListFocus | null>(null)
  const [page, setPage] = useState({ key: resetKey, count: KV_PAGE_SIZE })
  const visibleCount = page.key === resetKey ? page.count : KV_PAGE_SIZE

  const view = state.view
  const poland = mode === 'poland'
  const foreignKey: 'foreign' | 'outside' = poland ? 'foreign' : 'outside'

  const built = useMemo(
    () => (active && data ? buildSquadMatches(statsMatches, data.players, data.clubs, allowed) : []),
    [active, data, statsMatches, allowed]
  )
  // Szukaj: mecze z zawodnikiem klubu, którego obecna albo dawna nazwa zawiera wpisany tekst.
  const scope = useMemo(() => {
    const list = query
      ? built.filter((entry) => entry.squad.some((club) => club.club.searchNames.some((name) => normalizeText(name).includes(query))))
      : built
    return [...list].sort(newerFirst)
  }, [built, query])

  const sortKeys = sortKeysOf(view, mode)
  const sortValid = state.sort !== null && sortKeys.includes(state.sort)
  const sortKey: SquadSortKey = sortValid && state.sort ? state.sort : 'date'
  const sortDir: SortDir = sortValid ? state.dir : 'desc'
  const periodView = isPeriodView(view)
  const fixedKeys: readonly SquadSortKey[] = periodView ? ['date', 'matches'] : ['date', 'clubs']
  const defaultVariable: SquadSortKey = periodView ? 'clubs' : foreignKey
  const phoneVariable: SquadSortKey = fixedKeys.includes(sortKey)
    ? state.show && sortKeys.includes(state.show) && !fixedKeys.includes(state.show) ? state.show : defaultVariable
    : sortKey

  const presentationAvailable = view !== 'records'
  const presentation: KvPresentation = presentationAvailable && state.as === 'chart' ? 'chart' : 'table'
  const chartShows: readonly SquadChartShow[] = poland ? ['clubs', 'countries', 'core', 'leagues'] : ['clubs', 'countries', 'core', 'outside']
  const chartShow: SquadChartShow = chartShows.find((key) => key === state.cshow) ?? 'clubs'
  const smoothAvailable = presentation === 'chart' && view === 'years' && chartShow !== 'leagues'
  const smoothOn = smoothAvailable && state.smooth
  const decadesReason = kvDecadesReason(presentation)
  const decadesOn = decades && !decadesReason
  const decadesMeaning = view === 'records'
    ? 'dekada meczu z rekordem; w rozwinięciu — dekada każdego meczu'
    : periodView ? `${view === 'years' ? 'dekada roku wiersza' : 'dekada wiersza'}; mecze w rozwinięciu — dekada meczu` : 'dekada, w której rozegrano mecz'
  const decadeLegend = decadesOn ? <KvDecadeLegend meaning={decadesMeaning} /> : null

  const sections = matchSections(mode, false)
  const periodSections = matchSections(mode, true)
  const statColumns = flatColumns(sections)
  const periodColumns = flatColumns(periodSections)

  // Wszystkie: mecze w kolejności sortowania (przy tej samej wartości — nowsze wyżej); z kliknięcia wykresu — tylko mecze
  // z tą liczbą klubów.
  const listEntries = useMemo(() => {
    if (view !== 'all') return []
    const base = listFocus ? scope.filter((entry) => entry.clubs === listFocus.clubs) : scope
    const factor = sortDir === 'asc' ? 1 : -1
    return [...base].sort((a, b) => factor * (entryValue(a, sortKey) - entryValue(b, sortKey)) || newerFirst(a, b))
  }, [view, scope, listFocus, sortKey, sortDir])

  const periods = useMemo<SquadPeriod[]>(() => {
    if (!periodView) return []
    const factor = sortDir === 'asc' ? 1 : -1
    return groupSquadByPeriod(scope, view === 'decades' ? 'decade' : 'year')
      .sort((a, b) => factor * (periodValue(a, sortKey) - periodValue(b, sortKey)) || b.start - a.start)
  }, [periodView, scope, view, sortKey, sortDir])

  const recordRows = useMemo<RecordRow[]>(
    () => (view === 'records' ? recordsOf(mode).map((def) => ({ def, result: squadRecord(scope, SQUAD_RECORD_RULES[def.key]) })) : []),
    [view, mode, scope]
  )

  const totals = useMemo(() => {
    let clubs = 0
    let foreign = 0
    for (const entry of scope) {
      clubs += entry.clubs
      foreign += poland ? entry.foreign : entry.outside
    }
    return { n: scope.length, clubs: average(clubs, scope.length), foreign: average(foreign, scope.length) }
  }, [scope, poland])

  const stats = useMemo<SquadStats>(() => {
    const dash = (label: string, title: string): KvStatsItem => ({ value: '–', label, title, filters: 'applied' })
    // „Z zagranicy” jak kolumna „% z zagranicy” w Ogólnych — krótszy podpis mieści się w ramce na telefonie.
    const foreignLabel = poland ? 'Z zagranicy na mecz' : 'Spoza kraju na mecz'
    if (!active || scope.length === 0) {
      return [dash('Mecze', 'Mecze rozegrane (bez walkowerów)'), dash('Kluby na mecz', 'Kluby zawodników, którzy zagrali — średnio na mecz'), dash(foreignLabel, foreignLabel)]
    }
    if (view === 'records') {
      const keys: SquadRecordKey[] = poland ? ['topPitch', 'mostClubs', 'mostCountries'] : ['topPitch', 'mostClubs', 'mostOutside']
      return keys.map((key): KvStatsItem => {
        const def = recordsOf(mode).find((item) => item.key === key)
        const row = recordRows.find((item) => item.def.key === key)
        const label = def?.tile ?? def?.label ?? key
        if (!def || !row || !row.result.match || row.result.value === null) return dash(label, def?.title ?? label)
        const value = recordValue(def, row.result.match)
        const ties = row.result.ties.length
        return {
          value: formatNumber(row.result.value),
          label,
          title: `${def.label}: ${formatNumber(value.value)}${value.detail ? ` (${value.detail})` : ''} — ${matchTooltip(row.result.match.match)}${ties > 0 ? `; tyle samo — jeszcze ${matchesText(ties)}` : ''}`,
          filters: 'applied',
        }
      }) as SquadStats
    }
    return [
      { value: formatNumber(totals.n), label: 'Mecze', title: 'Mecze rozegrane (bez walkowerów) w zakresie filtrów i szukaj', filters: 'applied' },
      {
        value: formatPerMatch(totals.clubs),
        label: 'Kluby na mecz',
        title: `Kluby zawodników, którzy zagrali (1. skład i z ławki; klub z dnia meczu) — średnio ${formatPerMatch(totals.clubs)} na mecz (${matchesText(totals.n)})`,
        filters: 'applied',
      },
      {
        value: formatPerMatch(totals.foreign),
        label: foreignLabel,
        title: poland
          ? `Zawodnicy z klubów zagranicznych (kraj klubu w dniu meczu) — średnio ${formatPerMatch(totals.foreign)} na mecz`
          : `Zawodnicy rywala z klubów spoza jego kraju (kraj klubu i kraj rywala w dniu meczu) — średnio ${formatPerMatch(totals.foreign)} na mecz`,
        filters: 'applied',
      },
    ]
  }, [active, scope, view, poland, mode, recordRows, totals])

  // Wykres Wszystkie: mecze według liczby klubów (od najmniejszej do największej, liczby bez meczów — puste miejsce).
  const countChart = useMemo(() => {
    if (presentation !== 'chart' || view !== 'all' || scope.length === 0) return null
    const counts = new Map<number, number>()
    for (const entry of scope) counts.set(entry.clubs, (counts.get(entry.clubs) ?? 0) + 1)
    const keys = [...counts.keys()]
    const slots: CardsChartSlot[] = []
    for (let clubs = Math.min(...keys); clubs <= Math.max(...keys); clubs += 1) {
      const n = counts.get(clubs) ?? 0
      slots.push({
        id: String(clubs),
        label: String(clubs),
        heading: clubsText(clubs),
        a: n,
        b: null,
        lines: n
          ? [`${matchesText(n)} (${Math.round((n / scope.length) * 100)}% meczów z listy)`, `Zawodnicy, którzy zagrali, byli z ${clubsText(clubs)}`]
          : ['Brak meczów z tą liczbą klubów'],
        selectable: n > 0,
      })
    }
    return slots
  }, [presentation, view, scope])

  // Wykresy Wg lat / Wg dekad: ciągła oś od pierwszego do ostatniego okresu z meczami (bez meczów — puste miejsce).
  const periodChart = useMemo(() => {
    if (presentation !== 'chart' || !periodView || periods.length === 0) return null
    const decade = view === 'decades'
    const byStart = new Map(periods.map((period) => [period.start, period]))
    const starts = [...byStart.keys()]
    const step = decade ? 10 : 1
    const slots: CardsChartSlot[] = []
    let outsideSum = 0
    for (const period of periods) outsideSum += period.sums.outside
    // Linie wykresu: ciągła (`a`) i przerywana (`b`; Spoza kraju — jedna). Ligi — osobny wykres.
    const [keyA, keyB] = PERIOD_CHART_SUMS[chartShow === 'leagues' ? 'clubs' : chartShow]
    // ☑ Wygładź — sumy pięciu lat (mecze i sumy okresu), liczba na mecz z sum; skala — z liczb samych lat
    // (`scaleMax`), pole zmienia linie / słupki, nie oś.
    const pooled = smoothOn
      ? pooledSums(periods.map((period) => ({ at: period.start, sums: { n: period.entries.length, ...period.sums } })), SMOOTH_RADIUS)
      : null
    let scaleMax = 0
    for (let start = Math.min(...starts); start <= Math.max(...starts); start += step) {
      const period = byStart.get(start)
      const n = period?.entries.length ?? 0
      const per = (key: keyof SquadSums) => (period ? period.sums[key] / n : null)
      const a = per(keyA)
      const b = keyB ? per(keyB) : null
      scaleMax = Math.max(scaleMax, a ?? 0, b ?? 0)
      const window = period ? pooled?.get(start) : undefined
      const smoothOf = window && window.sums.n > 0 ? (key: keyof SquadSums) => window.sums[key] / window.sums.n : null
      const smoothA = smoothOf ? smoothOf(keyA) : null
      const smoothB = smoothOf && keyB ? smoothOf(keyB) : null
      const smoothHead = window ? `Wygładzone (${smoothYears(window.from, window.to)}, ${matchesText(window.sums.n)})` : ''
      const smoothLines = smoothA === null
        ? []
        : [`${smoothHead}: ${smoothText(chartShow, smoothA, smoothB)}`, 'W samym roku:']
      const lines = !period
        ? ['Brak meczów']
        : chartShow === 'outside'
          ? [...smoothLines, `Spoza kraju: ${formatPerMatch(a)} zawodnika na mecz (razem ${formatNumber(period.sums.outside)})`, `Kluby na boisku: ${formatPerMatch(per('clubs'))} na mecz`, matchesText(n)]
          : chartShow === 'countries'
            ? [...smoothLines, `Kluby w 1. składzie: ${formatPerMatch(a)} na mecz`, `Kraje tych klubów: ${formatPerMatch(b)} na mecz`, `Kraje klubów wszystkich, którzy zagrali: ${formatPerMatch(per('countries'))} na mecz`, matchesText(n)]
            : chartShow === 'core'
              ? [...smoothLines, `Z największego klubu: ${formatPerMatch(a)} zawodnika 1. składu na mecz`, `Z 3 największych klubów: ${formatPerMatch(b)} zawodnika na mecz`, `Kluby w 1. składzie: ${formatPerMatch(per('starterClubs'))} na mecz`, matchesText(n)]
              : [...smoothLines, `Na boisku: ${formatPerMatch(a)} klubu na mecz`, `W 1. składzie: ${formatPerMatch(b)} klubu na mecz`, `Kraje klubów: ${formatPerMatch(per('countries'))} na mecz`, matchesText(n)]
      slots.push({
        id: String(start),
        label: decade ? `${start}–${start + 9}` : String(start),
        short: decade ? `${String(start).slice(2)}–${String(start + 9).slice(2)}` : undefined,
        note: decade ? matchesText(n) : undefined,
        noteShort: decade ? formatNumber(n) : undefined,
        a: smoothA ?? a,
        b: keyB ? smoothB ?? b : null,
        lines,
      })
    }
    const leagues: ClubLeaguesChartGroup[] = periods.map((period) => ({ start: period.start, matches: period.entries.length, leagues: period.leagues }))
    return { slots, leagues, outsideAverage: average(outsideSum, scope.length), scaleMax }
  }, [presentation, periodView, periods, view, chartShow, scope.length, smoothOn])

  // -------------------------------------------------------------------------
  // Zmiany stanu
  // -------------------------------------------------------------------------

  function change(patch: Partial<SquadUi>, push = false) {
    onChange(patch, push)
  }

  function changeSort(key: SquadSortKey) {
    const nextDir: SortDir = sortKey !== key ? 'desc' : sortDir === 'desc' ? 'asc' : 'desc'
    if (key === sortKey && nextDir === sortDir) return
    const show = fixedKeys.includes(key) && phoneVariable !== defaultVariable ? phoneVariable : null
    if (key === 'date' && nextDir === 'desc') change({ sort: null, dir: 'desc', show })
    else change({ sort: key, dir: nextDir, show })
  }
  const headSort = (key: string) => changeSort(key as SquadSortKey)

  function toggleGroup(key: string) {
    setOpenGroups((previous) => {
      const next = new Set(previous)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function openFromChart(key: string) {
    setOpenGroups((previous) => new Set(previous).add(key))
    change({ as: 'table' }, true)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.querySelector(`[data-group="${key}"]`)?.scrollIntoView({ block: 'center' })
    }))
  }

  const headColumns = (columns: readonly Column[]): KvHeadColumn[] =>
    columns.map((column) => ({ ...column, sortable: sortKeys.includes(column.key), filters: 'applied' }))

  function phoneHead(key: SquadSortKey, width: string, columns: readonly Column[]): KvHeadColumn {
    const column = columns.find((item) => item.key === key)
    return {
      key,
      label: PHONE_LABELS[key] ?? column?.label ?? SORT_LABELS[key],
      title: column?.title ?? SORT_LABELS[key],
      width,
      sortable: sortKeys.includes(key),
      filters: 'applied',
    }
  }

  // Belka kolumn: grupy Kluby · Kraje · Zawodnicy w jednej ścieżce siatki, kreska między grupami jak między kolumnami.
  function statsHead(list: readonly Section[]) {
    return (
      <div className="flex items-end max-md:hidden">
        {list.map((section, index) => (
          <Fragment key={index}>
            {index > 0 ? <KvDivider className="mb-[3px] h-4 self-end" /> : null}
            <KvHeadGroup label={section.label} columns={headColumns(section.columns)} activeKey={sortKey} dir={sortDir} onSort={headSort} />
          </Fragment>
        ))}
      </div>
    )
  }

  // -------------------------------------------------------------------------
  // Komórki
  // -------------------------------------------------------------------------

  function matchCell(entry: SquadMatch, key: MatchKey): ReactNode {
    const { match } = entry
    const known = entry.onPitch - entry.noClub
    switch (key) {
      case 'clubs':
        return <span data-tooltip={`${playersText(entry.onPitch)} na boisku z ${clubsText(entry.clubs)}${entry.noClub ? ` (bez klubu: ${entry.noClub})` : ''}`}>{entry.clubs}</span>
      case 'starterClubs':
        return <span data-tooltip={`1. skład: ${playersText(starterCount(entry))} z ${clubsText(entry.starterClubs)}`}>{entry.starterClubs}</span>
      case 'countries':
        return <span data-tooltip={`Kraje klubów (w dniu meczu): ${countryList(entry) || '–'}`}>{entry.countries}</span>
      case 'polish':
        return <span data-tooltip={`Z klubów polskich: ${entry.polish} z ${known} na boisku (z klubem)`}>{entry.polish}</span>
      case 'foreign':
        return <span data-tooltip={`Z klubów zagranicznych: ${entry.foreign} z ${known} na boisku (z klubem)`}>{entry.foreign}</span>
      case 'outside':
        return <span data-tooltip={`Spoza kraju rywala (${rivalCountry(match)} w dniu meczu): ${entry.outside} z ${known} na boisku (z klubem)`}>{entry.outside}</span>
      case 'top':
        if (entry.top.value === 0) return DASH
        return (
          <span data-tooltip={`Najwięcej z jednego klubu — ${entry.top.value}${entry.top.clubs.length > 1 ? ` (${entry.top.clubs.length} kluby po tyle samo)` : ''}: ${topText(entry.top, 'players')}`}>
            {entry.top.value}
          </span>
        )
    }
  }

  function periodCell(period: SquadPeriod, key: SquadSortKey): ReactNode {
    const n = period.entries.length
    if (key === 'matches') return formatNumber(n)
    if (key === 'date') return null
    if (key === 'top') {
      const best = period.best
      if (best.top.value === 0) return DASH
      return <span data-tooltip={`Najwięcej z jednego klubu w meczu: ${best.top.value} — ${topText(best.top, 'players')}; ${matchTooltip(best.match)}`}>{best.top.value}</span>
    }
    const sum = period.sums[key]
    return <span data-tooltip={`Średnio ${formatPerMatch(sum / n)} na mecz (razem ${formatNumber(sum)} w ${matchesText(n)})`}>{formatPerMatch(sum / n)}</span>
  }

  // Telefon: liczby z kolumn, których nie ma w wierszu (nad składem w rozwinięciu).
  function phoneSummary(entry: SquadMatch, shown: readonly SquadSortKey[]): Array<[string, string]> {
    return statColumns
      .filter((column) => !shown.includes(column.key))
      .map((column): [string, string] => [column.key === 'clubs' ? 'Kluby na boisku' : column.key === 'starterClubs' ? 'Kluby w 1. składzie' : column.label, formatNumber(entryValue(entry, column.key))])
  }

  // -------------------------------------------------------------------------
  // Wiersz meczu
  // -------------------------------------------------------------------------

  function renderMatchRow(entry: SquadMatch, index: number, kind: RowKind, place: string, nested: boolean) {
    const { match } = entry
    const openKey = `${place}:${match.idx}`
    const isOpen = openMatch === openKey
    const toggle = () => setOpenMatch((current) => (current === openKey ? null : openKey))
    let cells: ReactNode = null
    let phone: ReactNode = null
    let shown: SquadSortKey[] = []
    // Telefon w roku / dekadzie i w rekordach — jedna liczba (kolumna zmienna okresu; Mecze — kluby).
    const single: MatchKey = phoneVariable === 'date' || phoneVariable === 'matches' ? 'clubs' : phoneVariable
    if (kind.kind === 'record') {
      const value = recordValue(kind.def, entry)
      const countKind = isCountRecord(kind.def.key)
      cells = (
        <span className="min-w-0 truncate text-[14px] max-md:hidden" data-tooltip={value.detail || undefined}>
          {countKind ? null : <span className="text-[16px] font-bold tabular-nums text-[var(--kv-text)]">{formatNumber(value.value)}</span>}
          {value.detail ? <span className="text-[var(--kv-text-muted)]">{countKind ? '' : ' · '}{value.detail}</span> : null}
        </span>
      )
      phone = <span className="text-[13px] font-bold" data-tooltip={value.detail || undefined}>{value.phone}</span>
    } else {
      cells = <ValueCells columns={statColumns} activeKey={nested ? '' : sortKey} values={statColumns.map((column) => matchCell(entry, column.key as MatchKey))} className="max-md:hidden" />
      if (nested) {
        shown = [single]
        phone = matchCell(entry, single)
      } else {
        const variable = phoneVariable === 'date' || phoneVariable === 'clubs' || phoneVariable === 'matches' ? foreignKey : phoneVariable
        shown = ['clubs', variable]
        phone = (
          <span className="flex">
            <span className={`shrink-0 text-center ${sortKey === 'clubs' ? 'font-bold' : 'font-semibold'} ${toneClass(undefined, sortKey === 'clubs')}`} style={{ width: MOBILE_COL }}>
              {matchCell(entry, 'clubs')}
            </span>
            <KvDivider className="h-5 self-center" />
            <span className={`shrink-0 text-center ${sortKey === variable ? 'font-bold' : 'font-semibold'} ${toneClass(undefined, sortKey === variable)}`} style={{ width: MOBILE_WIDE_COL }}>
              {matchCell(entry, variable as MatchKey)}
            </span>
          </span>
        )
      }
    }
    return (
      <Fragment key={openKey}>
        <div
          role="button"
          tabIndex={0}
          aria-expanded={isOpen}
          aria-label={`${match.homeTeamName} – ${match.awayTeamName}, ${formatDate(match.date)}: ${isOpen ? 'zwiń' : 'rozwiń'} kluby zawodników`}
          onClick={toggle}
          onKeyDown={keyboardToggle(toggle)}
          className={`${ROW_BASE} cursor-pointer pl-1 ${nested ? 'md:pl-7' : 'md:pl-2'} ${kvGroupRowClass(isOpen)}`}
          style={rowGrid(kind, nested)}
          {...kvDecadeAttr(decadesOn && !isOpen, decadeOfYear(match.year))}
        >
          <MatchLeadCells match={match} index={index} number={numbers.get(match.idx) ?? null} expandable open={isOpen} />
          {cells}
          <span className="flex items-center justify-center text-center text-[16px] font-semibold tabular-nums md:hidden">{phone}</span>
        </div>
        {isOpen ? (
          <SquadDetails entry={entry} mode={mode} href={matchHref(match)} nested={nested} basePath={basePath} summary={phoneSummary(entry, kind.kind === 'record' ? [] : shown)} />
        ) : null}
      </Fragment>
    )
  }

  // -------------------------------------------------------------------------
  // Tabele
  // -------------------------------------------------------------------------

  function mobileSort() {
    if (sortKeys.length === 0) return null
    const options: KvMobileSortOption<SquadSortKey>[] = sortKeys.map((key) => ({
      key,
      label: key === 'date' ? FIRST_LABELS[view] : SORT_LABELS[key],
      order: key === 'date' ? KV_ORDER_DATE : undefined,
    }))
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

  function renderList() {
    const visible = listEntries.slice(0, visibleCount)
    const variable = phoneVariable === 'date' || phoneVariable === 'clubs' || phoneVariable === 'matches' ? foreignKey : phoneVariable
    const header = (
      <>
        <span className="max-md:hidden" />
        <KvHeadGroup columns={[{ key: 'date', label: 'Data', title: 'Data meczu' }]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="justify-self-start" />
        <span className="@container min-w-0 self-end pb-0.5" {...infoTooltip('Mecze rozegrane (bez walkowerów)', undefined, null)}>
          <KvHeadCount count={listEntries.length} words={MATCH_WORDS} className="hidden truncate text-[12px] @min-[3.75rem]:block" />
          <span className="block truncate text-[12px] font-semibold text-[var(--kv-text-muted)] @min-[3.75rem]:hidden">{formatNumber(listEntries.length)}</span>
        </span>
        <KvHeadGroup columns={[{ key: 'score', label: 'Wynik', title: 'Wynik meczu (ramka: zielona — zwycięstwo Polski, czerwona — porażka)', sortable: false }]} activeKey={sortKey} dir={sortDir} onSort={headSort} />
        {statsHead(sections)}
        <KvHeadGroup columns={[phoneHead('clubs', MOBILE_COL, statColumns), phoneHead(variable, MOBILE_WIDE_COL, statColumns)]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="md:hidden" sortHint />
      </>
    )
    // Z kliknięcia wykresu — pasek nad meczami z przyciskiem powrotu do całej listy.
    const focusBar = listFocus ? (
      <div key="focus" className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--kv-row-border)] py-2 pl-3 pr-2 text-[14px] md:pl-4" style={{ backgroundColor: 'var(--kv-row-bg)' }}>
        <span className="text-[var(--kv-text-muted)]">
          Z wykresu: <span className="font-semibold text-[var(--kv-text)]">{clubsText(listFocus.clubs)} na boisku</span> — {matchesText(listEntries.length)} z {formatNumber(scope.length)}
        </span>
        <button type="button" onClick={() => setListFocus(null)} className="kv-chip rounded-md px-2 py-0.5 text-[13px] font-semibold">
          Pokaż wszystkie
        </button>
      </div>
    ) : null
    return (
      <>
        {mobileSort()}
        {decadeLegend}
        <MatchTable
          gridStyle={ALL_GRID}
          minRem={ALL_MIN_REM}
          header={header}
          rows={[focusBar, ...visible.map((entry, index) => renderMatchRow(entry, index, { kind: 'all' }, 'list', false))]}
          remaining={listEntries.length - visible.length}
          onMore={() => setPage({ key: resetKey, count: visibleCount + KV_PAGE_SIZE })}
        />
      </>
    )
  }

  function renderRecords() {
    const valueTitle = 'Wartość rekordu: liczba zawodników, goli, klubów albo krajów w meczu; przy „pierwszy / ostatni” — ile takich meczów jest na liście'
    const header = (
      <>
        <KvHeadGroup columns={[{ key: 'record', label: 'Rekord', title: 'Rekordy z listy meczów (te same filtry i szukaj) w stałej kolejności; rozwinięcie — mecze najbliżej rekordu', sortable: false, filters: 'applied' }]} activeKey={null} dir="desc" onSort={headSort} className="justify-self-start" />
        <KvHeadGroup columns={[{ key: 'value', label: 'Wartość', title: valueTitle, width: '6.5rem', sortable: false }]} activeKey={null} dir="desc" onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={[{ key: 'match', label: 'Mecz', title: 'Mecz z rekordem — przy kilku z tą samą wartością najnowszy; „+2” — tyle samo jeszcze w innych meczach. Przy „pierwszy / ostatni” — ten mecz', sortable: false }]} activeKey={null} dir="desc" onSort={headSort} className="justify-self-start max-md:hidden" />
        <KvHeadGroup columns={[{ key: 'value', label: 'Wartość', title: valueTitle, width: MOBILE_BALANCE_COL, sortable: false }]} activeKey={null} dir="desc" onSort={headSort} className="md:hidden" />
      </>
    )
    const rows = recordRows.map(({ def, result }) => {
      const key = `records-${def.key}`
      const holder = result.match
      const expandable = result.list.length > 0
      const isOpen = expandable && openGroups.has(key)
      const toggle = () => toggleGroup(key)
      const countKind = isCountRecord(def.key)
      const value = holder ? recordValue(def, holder) : null
      const match = holder?.match ?? null
      const more = result.ties.length
      const moreTitle = more > 0 ? `Tyle samo także: ${result.ties.slice(0, 8).map((entry) => matchTooltip(entry.match)).join('; ')}${more > 8 ? '…' : ''}` : undefined
      const valueText = result.value === null || (countKind && result.value === 0) ? null : countKind ? matchesText(result.value) : formatNumber(result.value)
      return (
        <Fragment key={key}>
          <div
            role={expandable ? 'button' : undefined}
            tabIndex={expandable ? 0 : undefined}
            aria-expanded={expandable ? isOpen : undefined}
            onClick={expandable ? toggle : undefined}
            onKeyDown={expandable ? keyboardToggle(toggle) : undefined}
            className={`${ROW_BASE} pl-1 md:pl-2 ${expandable ? 'cursor-pointer' : ''} ${kvGroupRowClass(isOpen)}`}
            style={RECORD_GRID}
            data-group={key}
            {...kvDecadeAttr(decadesOn && !isOpen, match ? decadeOfYear(match.year) : null)}
          >
            <span className="min-w-0 pl-1 leading-tight">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-[16px] font-bold" {...infoTooltip(def.title, undefined, null)}>{def.label}</span>
                {expandable ? <KvExpandChevron open={isOpen} /> : null}
              </span>
              {match && value ? (
                <span className="block truncate text-[12px] text-[var(--kv-text-muted)] md:hidden">
                  {opponentOf(match)}, {match.year}{more > 0 ? ` (+${more})` : ''}
                </span>
              ) : null}
            </span>
            <span className="flex justify-center whitespace-nowrap text-[18px] font-bold tabular-nums">
              {valueText ? <><span className="max-md:hidden">{valueText}</span><span className="text-[15px] md:hidden">{countKind ? formatNumber(result.value ?? 0) : valueText}</span></> : DASH}
            </span>
            <span className="flex min-w-0 items-center gap-2 max-md:hidden">
              {match && value ? (
                <>
                  <span className="kv-chip inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(match.date)}</span>
                  <span className="min-w-0 truncate text-[15px]" data-tooltip={`${matchTooltip(match)}${value.detail ? ` — ${value.detail}` : ''}`}>
                    <span className="font-semibold">{match.homeTeamName} – {match.awayTeamName}</span>
                    {value.detail ? <span className="text-[var(--kv-text-muted)]"> · {value.detail}</span> : null}
                  </span>
                  {more > 0 ? <span className="shrink-0 text-[13px] font-semibold text-[var(--kv-text-muted)]" data-tooltip={moreTitle}>+{more}</span> : null}
                </>
              ) : (
                <span className="min-w-0 truncate text-[14px] text-[var(--kv-text-subtle)]">Brak takiego meczu w zakresie filtrów</span>
              )}
            </span>
          </div>
          {isOpen ? result.list.map((entry, index) => renderMatchRow(entry, index, { kind: 'record', def, result }, `${key}-${index}`, true)) : null}
        </Fragment>
      )
    })
    return (
      <>
        {decadeLegend}
        <MatchTable gridStyle={RECORD_GRID} minRem={RECORD_MIN_REM} header={header} rows={rows} />
      </>
    )
  }

  function renderPeriods() {
    const first = view === 'years' ? { label: 'Rok', title: 'Rok rozegrania meczów' } : { label: 'Dekada', title: 'Dekada rozegrania meczów (1921–1930, 1931–1940…)' }
    const variableActive = sortKey === phoneVariable
    const variable = phoneVariable === 'date' || phoneVariable === 'matches' ? 'clubs' : phoneVariable
    const all = [...MATCHES_COLUMNS, ...periodColumns]
    const header = (
      <>
        <KvHeadGroup columns={[{ key: 'date', ...first, filters: 'applied' }]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="justify-self-start" />
        <KvHeadGroup columns={headColumns(MATCHES_COLUMNS)} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        {statsHead(periodSections)}
        <KvHeadGroup columns={[phoneHead('matches', MOBILE_COL, all), phoneHead(variable, MOBILE_BALANCE_COL, all)]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="md:hidden" sortHint />
      </>
    )
    const rows = periods.map((period) => {
      const isOpen = openGroups.has(period.key)
      const toggle = () => toggleGroup(period.key)
      const label = view === 'decades' ? `${period.start}–${period.start + 9}` : String(period.start)
      return (
        <Fragment key={period.key}>
          <div
            role="button"
            tabIndex={0}
            aria-expanded={isOpen}
            onClick={toggle}
            onKeyDown={keyboardToggle(toggle)}
            className={`${GROUP_ROW_CLASS} ${kvGroupRowClass(isOpen)}`}
            style={PERIOD_GRID}
            data-group={period.key}
            {...kvDecadeAttr(decadesOn && !isOpen, decadeOfYear(period.start))}
          >
            <span className="flex min-w-0 items-center gap-1.5 whitespace-nowrap pl-1 text-[17px] font-bold tabular-nums">
              <span className="min-w-0 truncate">{label}</span>
              <KvExpandChevron open={isOpen} />
            </span>
            <ValueCells columns={MATCHES_COLUMNS} activeKey={sortKey} values={[periodCell(period, 'matches')]} className="max-md:hidden" />
            <ValueCells columns={periodColumns} activeKey={sortKey} values={periodColumns.map((column) => periodCell(period, column.key))} className="max-md:hidden" />
            <div className="flex md:hidden">
              <span className={`shrink-0 text-center text-[16px] tabular-nums ${sortKey === 'matches' ? 'font-bold' : 'font-semibold'} ${toneClass(undefined, sortKey === 'matches')}`} style={{ width: MOBILE_COL }}>
                {periodCell(period, 'matches')}
              </span>
              <KvDivider className="h-5 self-center" />
              <span className={`shrink-0 text-center text-[16px] tabular-nums ${variableActive ? 'font-bold' : 'font-semibold'} ${toneClass(undefined, variableActive)}`} style={{ width: MOBILE_BALANCE_COL }}>
                {periodCell(period, variable)}
              </span>
            </div>
          </div>
          {isOpen ? period.entries.map((entry, index) => renderMatchRow(entry, index, { kind: 'period' }, period.key, true)) : null}
        </Fragment>
      )
    })
    return (
      <>
        {mobileSort()}
        {decadeLegend}
        <MatchTable gridStyle={PERIOD_GRID} minRem={PERIOD_MIN_REM} header={header} rows={rows} />
      </>
    )
  }

  function renderChart() {
    if (view === 'all') {
      if (!countChart) return null
      const title = 'Mecze według liczby klubów — z ilu klubów byli zawodnicy, którzy zagrali'
      return (
        <CardsBarsChart
          title={title}
          mode="total"
          slots={countChart}
          series={[{ label: 'Mecze', color: SINGLE_COLOR }]}
          decimals={0}
          time={false}
          touchWord="słupka"
          selectWhat="te mecze na liście"
          onSelect={(id) => {
            setListFocus({ clubs: Number(id) })
            change({ as: 'table' }, true)
          }}
          ariaLabel={title}
        />
      )
    }
    if (!periodChart) return null
    const years = view === 'years'
    const unit = years ? 'year' : 'decade'
    const selectWhat = years ? 'mecze z tego roku' : 'mecze z tej dekady'
    const open = (id: string | number) => openFromChart(`${unit}:${id}`)
    if (chartShow === 'leagues') {
      return <ClubLeaguesChart grouping={unit} groups={periodChart.leagues} onSelect={open} marks={years ? marks : null} />
    }
    if (chartShow === 'outside') {
      const title = `${periodChartTitle(chartShow, years)}${smoothOn ? SMOOTH_TITLE_SUFFIX : ''}`
      return (
        <CardsBarsChart
          title={title}
          mode="total"
          slots={periodChart.slots}
          series={[{ label: 'Spoza kraju na mecz', color: SINGLE_COLOR }]}
          decimals={1}
          average={periodChart.outsideAverage}
          scaleMax={periodChart.scaleMax}
          time={years}
          marks={years ? marks : null}
          touchWord={years ? 'roku' : 'dekady'}
          selectWhat={selectWhat}
          onSelect={open}
          ariaLabel={title}
        />
      )
    }
    const title = `${periodChartTitle(chartShow, years)}${smoothOn ? SMOOTH_TITLE_SUFFIX : ''}`
    return (
      <CardsBarsChart
        title={title}
        mode="lines"
        slots={periodChart.slots}
        series={chartShow === 'countries' ? COUNTRY_SERIES : chartShow === 'core' ? CORE_SERIES : CLUB_SERIES}
        decimals={1}
        scaleMax={periodChart.scaleMax}
        time={years}
        marks={years ? marks : null}
        touchWord={years ? 'roku' : 'dekady'}
        selectWhat={selectWhat}
        onSelect={open}
        ariaLabel={title}
      />
    )
  }

  function renderBody() {
    if (!data) return <KvPanelMessage>{status === 'error' ? 'Nie udało się wczytać danych. Odśwież stronę.' : 'Wczytywanie składów…'}</KvPanelMessage>
    if (scope.length === 0) return <KvPanelMessage>Brak meczów pasujących do filtrów.</KvPanelMessage>
    if (presentation === 'chart') return renderChart()
    if (view === 'records') return renderRecords()
    if (periodView) return renderPeriods()
    return renderList()
  }

  // -------------------------------------------------------------------------
  // Paski
  // -------------------------------------------------------------------------

  const viewBar = (
    <KvViewBar<SquadView>
      ariaLabel="Pokaż — kluby w składzie"
      active={view}
      onChange={(next) => {
        if (next === view) return
        setListFocus(null)
        setOpenGroups(new Set())
        setOpenMatch(null)
        // Nowy widok zaczyna się od tabeli (zasada serwisu).
        change({ view: next, as: 'table', cshow: null, sort: null, dir: 'desc', show: null, smooth: false })
      }}
      options={viewOptions(mode)}
      presentation={presentationAvailable ? (
        <KvPresentationSwitch
          active={presentation}
          options={[{ key: 'chart', title: chartTitleOf(view, mode) }]}
          onChange={(next) => {
            if (next === 'chart') setListFocus(null)
            change(next === 'chart' ? { as: 'chart', cshow: null, smooth: false } : { as: 'table' })
          }}
        />
      ) : undefined}
    />
  )
  const chartBar = presentation === 'chart' && periodView ? (
    <KvViewBar<SquadChartShow>
      label="Na wykresie"
      ariaLabel="Na wykresie — co pokazać"
      active={chartShow}
      onChange={(next) => {
        if (next !== chartShow) change({ cshow: next })
      }}
      options={chartOptions(mode)}
      toggles={smoothAvailable ? [{
        key: 'smooth',
        label: SMOOTH_LABEL,
        title: smoothToggleTitle(chartShow === 'outside' ? 'zawodnicy spoza kraju i mecze' : chartShow === 'countries' ? 'kluby, kraje i mecze' : chartShow === 'core' ? 'zawodnicy 1. składu i mecze' : 'kluby i mecze'),
        active: state.smooth,
        onToggle: () => change({ smooth: !state.smooth }),
      }] : undefined}
    />
  ) : null

  const label = [VIEW_LABELS[view], kvPresentationLabel(presentation)].filter(Boolean).join(' · ')

  return {
    stats,
    label,
    isDefault: view === 'all' && presentation === 'table',
    decadesReason,
    decadesMeaning,
    content: active ? (
      <>
        {viewBar}
        {chartBar}
        {renderBody()}
      </>
    ) : null,
  }
}
