'use client'

// Kluby → Wiek (2026-12-27, tabela 9 punktów zaakceptowana przez użytkownika): wiek zawodników w dniu meczu według klubu
// z dnia meczu. Polska i Rywale. Moduł zakładki karty Kluby (PublicClubsV2), zbudowany jak ClubDebutsTab: stan w adresie
// (`parseAgeUi` / `writeAgeUi`, zapisuje się tylko aktywna zakładka), pasek „Pokaż”, belki, tabele, ramka i wykresy.
// Filtry, szukaj i układ karty — PublicClubsV2. Dane — lib/public/clubs/ages.ts.
//
// - Wiek z występów (każdy występ się liczy; średnia — z sum dni), klub z dnia meczu. Przełączniki: Polska — Polskie /
//   Zagraniczne (kraj klubu w dniu meczu; wykluczają się), Rywale — Polskie (zawodnicy rywali z klubów polskich); na
//   wykresach ich nie ma. „>1” — kluby z więcej niż jednym zawodnikiem (w latach / dekadach — w tym okresie). Szukaj —
//   nazwa klubu, także dawna.
// - Wszystkie — klub · W kadrze: Zawodnicy · Występy · Wiek: Średni · Najmłodszy · Najstarszy (wiek w latach „19,3”;
//   kto i kiedy — w dymku; na start ▼ Występy). Wg krajów (dzisiejszy kraj klubu) — te same kolumny i Kluby.
// - Wg lat / Wg dekad — W kadrze: Występy · Średni wiek: Wszyscy · Kluby polskie · Zagraniczne · Różnica (zagraniczne
//   − polskie) · Najmłodszy · Najstarszy; Rywale — Własny kraj · Spoza kraju (klub z kraju reprezentacji zawodnika /
//   spoza niego). Kluby w rozwinięciu z liczbami z tego okresu.
// - Rozwinięcie klubu — zawodnicy od najmłodszego w pierwszym występie jako gracz klubu: lata, występy, wiek w pierwszym
//   i ostatnim występie („19,3 → 24,1”); u rywali flaga reprezentacji; „Strona klubu →”.
// Ramka: Średni wiek · Kluby polskie · Kluby zagraniczne; Rywale — Średni wiek · Własny kraj · Spoza kraju.
// Telefon: klub, kolumna stała Średni wiek i zmienna z „Według” (na start Występy; w latach i dekadach — Różnica).
// Wykresy (ikonka; nowy widok zaczyna się od tabeli): Wg lat — dwie linie (kluby polskie / zagraniczne; Rywale: własny
// kraj / spoza kraju), ☑ Wygładź, znaczniki turniejów; Wg dekad — kropki z kreską różnicy; Wszystkie / Wg krajów —
// ClubAgeRangeChart (20 klubów / krajów z największą liczbą występów: kropka — średni wiek, kreska — od najmłodszego
// do najstarszego). Kliknięcie — tabela z tym okresem / klubem / krajem. Bez mapy.

import { Fragment, useMemo, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import dynamic from 'next/dynamic'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import CountryFlag from '@/components/CountryFlag'
import { kvPresentationLabel, KvPresentationSwitch, type KvPresentation } from '@/components/kadra-v2/KadraV2Presentation'
import { KvDivider, type KvStatsItem } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvPanelMessage, KvShowMore, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
import { KvExpandChevron, KvExpansion, KvExpansionLink, kvGroupRowClass } from '@/components/kadra-v2/KadraV2Expand'
import { KvDecadeLegend, kvDecadeAttr, kvDecadesReason, kvDecadesRowsReason, kvPersonDecades } from '@/components/kadra-v2/KadraV2Decades'
import {
  KV_HEAD_HEIGHT,
  KV_ORDER_AGE,
  KV_ORDER_DATE,
  KV_RESPONSIVE_GRID,
  kvGridStyle,
  KvHeadCount,
  KvHeadGroup,
  KvMobileSort,
  type KvHeadColumn,
  type KvMobileSortOption,
  type KvOrderLabels,
  type KvSortDir,
} from '@/components/kadra-v2/KadraV2Table'
import { keyboardToggle, matchTooltip } from '@/components/matches/matchTableParts'
import type { CardsChartSeries, CardsChartSlot } from '@/components/matches/CardsCharts'
import type { AgeRangeRow } from '@/components/clubs/ClubAgeRangeChart'
import { CLUB_WORDS, ClubNameCell, clubPlaceTooltip, countText, COUNTRY_WORDS, datesText, FormLoading, ofCountText, otherCountriesText, PhoneSummary } from '@/components/clubs/clubParts'
import type { ClubsDataStatus, ClubsModeData } from '@/components/clubs/PublicClubsV2'
import { clubNameOn } from '@/lib/clubs/clubName'
import { formatDate } from '@/lib/matches/display'
import { clubAppearanceYears, NO_CLUB_GROUP, type ClubLocation, type PublicClub } from '@/lib/public/clubs/clubs'
import {
  ageGap,
  averageAge,
  buildAgeRows,
  groupAgesByCountry,
  groupAgesByPeriod,
  narrowAgePeriod,
  partAverage,
  sumAgeStats,
  type AgeCountryGroup,
  type AgeExtreme,
  type AgeMode,
  type AgePeriodGroup,
  type AgeStats,
  type ClubAgeEntry,
  type ClubAgeRow,
} from '@/lib/public/clubs/ages'
import { careerDecade, decadeOfYear } from '@/lib/public/decades'
import { formatNumber, formatYearRange, normalizeText, pluralPl } from '@/lib/public/format'
import { DAYS_PER_YEAR, formatAgeYears } from '@/lib/public/matches/age'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import type { TournamentMarks } from '@/lib/public/matches/tournaments'
import { pooledSums, SMOOTH_LABEL, SMOOTH_RADIUS, SMOOTH_TITLE_SUFFIX, smoothToggleTitle, smoothYears } from '@/lib/public/smoothing'
import { ageOn, displayName, formatAge, POLISH_COLLATOR, shortDisplayName } from '@/lib/public/people'

// ---------------------------------------------------------------------------
// Stan w adresie
// ---------------------------------------------------------------------------

export type AgeView = 'all' | 'countries' | 'years' | 'decades'
export const AGE_VIEWS: readonly AgeView[] = ['all', 'countries', 'years', 'decades']
// a / b — średni wiek części podziału (Polska: kluby polskie / zagraniczne; Rywale: własny kraj / spoza kraju); gap —
// różnica b − a.
type StatKey = 'clubs' | 'players' | 'appearances' | 'average' | 'a' | 'b' | 'gap' | 'youngest' | 'oldest'
// period — rok / dekada (Wg lat / Wg dekad).
type SortKey = 'period' | StatKey
const STAT_KEYS: readonly StatKey[] = ['clubs', 'players', 'appearances', 'average', 'a', 'b', 'gap', 'youngest', 'oldest']
const SORT_KEYS: readonly SortKey[] = ['period', ...STAT_KEYS]
const AGE_KEYS: readonly StatKey[] = ['average', 'a', 'b', 'youngest', 'oldest']

export type AgeUi = {
  view: AgeView
  sort: SortKey | null
  dir: KvSortDir
  // Telefon: statystyka w kolumnie zmiennej, gdy „Według” wskazuje kolumnę stałą albo rok (ostatnio wybrana).
  show: SortKey | null
  // „>1” — więcej niż jeden zawodnik.
  gt1: boolean
  loc: 'all' | ClubLocation
  as: 'table' | 'chart'
  // ☑ Wygładź na wykresie Wg lat (copilot-instructions §28).
  smooth: boolean
}

export const DEFAULT_AGE_UI: AgeUi = { view: 'all', sort: null, dir: 'desc', show: null, gt1: false, loc: 'all', as: 'table', smooth: false }

function asSortKey(value: string | null): SortKey | null {
  return value && (SORT_KEYS as readonly string[]).includes(value) ? (value as SortKey) : null
}

const isPeriodView = (view: AgeView): view is 'years' | 'decades' => view === 'years' || view === 'decades'

export function parseAgeUi(params: URLSearchParams): AgeUi {
  const rawView = params.get('view')
  const loc = params.get('loc')
  return {
    view: AGE_VIEWS.find((view) => view === rawView) ?? 'all',
    sort: asSortKey(params.get('sort')),
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
    show: asSortKey(params.get('show')),
    gt1: params.get('min') === '1',
    loc: loc === 'pl' ? 'polish' : loc === 'foreign' ? 'foreign' : 'all',
    as: params.get('as') === 'chart' ? 'chart' : 'table',
    smooth: params.get('smooth') === '1',
  }
}

export function writeAgeUi(params: URLSearchParams, state: AgeUi) {
  if (state.view !== 'all') params.set('view', state.view)
  if (state.sort) params.set('sort', state.sort)
  if (state.sort && state.dir === 'asc') params.set('dir', 'asc')
  if (state.show) params.set('show', state.show)
  if (state.gt1) params.set('min', '1')
  // Polskie / Zagraniczne zostają w adresie także na wykresie (nie działają na nim, wracają z tabelą) — jak w Debiutach.
  if (state.loc !== 'all') params.set('loc', state.loc === 'polish' ? 'pl' : 'foreign')
  if (state.as === 'chart') {
    params.set('as', 'chart')
    if (state.smooth && state.view === 'years') params.set('smooth', '1')
  }
}

// ---------------------------------------------------------------------------
// Podział: Polska — kluby polskie / zagraniczne; Rywale — klub z kraju reprezentacji zawodnika / spoza kraju
// ---------------------------------------------------------------------------

type Parts = {
  // Nagłówki kolumn, ramka, telefon, „Według”, dymki i legenda wykresu.
  a: string
  b: string
  aStat: string
  bStat: string
  aPhone: string
  bPhone: string
  aSort: string
  bSort: string
  aTitle: string
  bTitle: string
  gapTitle: string
  aLine: string
  bLine: string
  gapSentence: (gap: number) => string
}

const POLAND_PARTS: Parts = {
  a: 'Kluby polskie',
  b: 'Zagraniczne',
  aStat: 'Kluby polskie',
  bStat: 'Kluby zagraniczne',
  aPhone: 'Kl. pol.',
  bPhone: 'Zagr.',
  aSort: 'Średni wiek — kluby polskie',
  bSort: 'Średni wiek — kluby zagraniczne',
  aTitle: 'Średni wiek w występach zawodników klubów polskich (kraj klubu w dniu meczu; Pogoń Lwów przed wojną — klub polski)',
  bTitle: 'Średni wiek w występach zawodników klubów zagranicznych (kraj klubu w dniu meczu)',
  gapTitle: 'Zagraniczne minus polskie, w latach: „+2,4” — zawodnicy klubów zagranicznych byli średnio o 2,4 roku starsi',
  aLine: 'Kluby polskie',
  bLine: 'Kluby zagraniczne',
  gapSentence: (gap) => (Math.abs(gap / DAYS_PER_YEAR) < 0.05
    ? 'Zawodnicy klubów polskich i zagranicznych — średnio w tym samym wieku'
    : `Zawodnicy klubów zagranicznych byli średnio o ${yearsText(Math.abs(gap))} roku ${gap > 0 ? 'starsi' : 'młodsi'} niż z klubów polskich`),
}

const RIVAL_PARTS: Parts = {
  a: 'Własny kraj',
  b: 'Spoza kraju',
  aStat: 'Własny kraj',
  bStat: 'Spoza kraju',
  aPhone: 'Wł. kraj',
  bPhone: 'Spoza',
  aSort: 'Średni wiek — własny kraj',
  bSort: 'Średni wiek — spoza kraju',
  aTitle: 'Średni wiek w występach zawodników z klubów z kraju ich reprezentacji (np. Niemiec z klubu niemieckiego; kraj klubu w dniu meczu)',
  bTitle: 'Średni wiek w występach zawodników z klubów spoza kraju ich reprezentacji (np. Niemiec z klubu angielskiego)',
  gapTitle: 'Spoza kraju minus własny kraj, w latach: „+0,8” — grający poza swoim krajem byli średnio o 0,8 roku starsi',
  aLine: 'Z klubów z własnego kraju',
  bLine: 'Z klubów spoza kraju',
  gapSentence: (gap) => (Math.abs(gap / DAYS_PER_YEAR) < 0.05
    ? 'Grający w swoim kraju i poza nim — średnio w tym samym wieku'
    : `Grający poza krajem swojej reprezentacji byli średnio o ${yearsText(Math.abs(gap))} roku ${gap > 0 ? 'starsi' : 'młodsi'} niż grający w swoim kraju`),
}

// ---------------------------------------------------------------------------
// Kolumny (stałe szerokości: kreski w belce i w wierszach stoją w tych samych miejscach)
// ---------------------------------------------------------------------------

type Column = KvHeadColumn & { key: StatKey; width: string }
type Section = { label?: string; columns: Column[] }

const AGE_NOTE = 'w latach, w dniu meczu — z występów (każdy występ się liczy; zawodnicy ze znaną datą urodzenia)'

// Grupy belki: (Kluby) · W kadrze · Wiek; w latach i dekadach — W kadrze · Średni wiek · najmłodszy i najstarszy.
function sectionsOf(view: AgeView, mode: AgeMode, parts: Parts): Section[] {
  const poland = mode === 'poland'
  const period = isPeriodView(view)
  const appearances: Column = {
    key: 'appearances',
    label: 'Występy',
    title: `Występy ${poland ? 'reprezentantów Polski' : 'zawodników rywali w meczach z Polską'} jako graczy klubu (klub z dnia meczu; zawodnik z trzema meczami to trzy występy) — z nich liczony jest wiek`,
    width: '4.75rem',
    filters: 'applied',
  }
  const extremes: Column[] = [
    { key: 'youngest', label: 'Najmłodszy', title: 'Najmłodszy zawodnik w dniu meczu, w latach (kto i w jakim meczu — w dymku liczby)', width: '5.75rem', filters: 'applied' },
    { key: 'oldest', label: 'Najstarszy', title: 'Najstarszy zawodnik w dniu meczu, w latach (kto i w jakim meczu — w dymku liczby)', width: '5.75rem', filters: 'applied' },
  ]
  if (period) {
    return [
      { label: 'W kadrze', columns: [appearances] },
      {
        label: 'Średni wiek',
        columns: [
          { key: 'average', label: 'Wszyscy', title: `Średni wiek wszystkich zawodników, ${AGE_NOTE}`, width: '4.75rem', filters: 'applied' },
          { key: 'a', label: parts.a, title: parts.aTitle, width: '6.5rem', filters: 'applied' },
          { key: 'b', label: parts.b, title: parts.bTitle, width: '6rem', filters: 'applied' },
          { key: 'gap', label: 'Różnica', title: parts.gapTitle, width: '5rem', filters: 'applied' },
        ],
      },
      { columns: extremes },
    ]
  }
  const clubs: Section[] = view === 'countries'
    ? [{ columns: [{ key: 'clubs', label: 'Kluby', title: 'Kluby z tego kraju na liście (z uwzględnieniem przełączników, „>1” i wyszukiwarki)', width: '4.25rem', filters: 'applied' }] }]
    : []
  return [
    ...clubs,
    {
      label: 'W kadrze',
      columns: [
        { key: 'players', label: 'Zawodnicy', title: `${poland ? 'Reprezentanci Polski' : 'Zawodnicy rywali Polski'} z klubu — z co najmniej jednym występem (bez powtórzeń; klub z dnia meczu)`, width: '5.5rem', filters: 'applied' },
        appearances,
      ],
    },
    {
      label: 'Wiek',
      columns: [
        { key: 'average', label: 'Średni', title: `Średni wiek zawodnika, ${AGE_NOTE}`, width: '4.75rem', filters: 'applied' },
        ...extremes,
      ],
    },
  ]
}

const MOBILE_COL = '4.25rem'
// Nazwa klubu: Wszystkie — 14rem; Wg krajów — 12rem; w latach i dekadach wiersz to rok, a kluby są w rozwinięciu —
// 11rem (siedem kolumn mieści się na ekranie 1280 px).
const nameMinOf = (view: AgeView) => (view === 'all' ? 14 : view === 'countries' ? 12 : 11)

function phoneLabels(parts: Parts): Record<StatKey, string> {
  return { clubs: 'Kluby', players: 'Zawodnicy', appearances: 'Występy', average: 'Śr. wiek', a: parts.aPhone, b: parts.bPhone, gap: 'Różnica', youngest: 'Najmł.', oldest: 'Najst.' }
}
// „Według” (telefon) i liczby nad rozwinięciem — pełne nazwy.
function sortLabels(parts: Parts): Record<StatKey, string> {
  return { clubs: 'Kluby', players: 'Zawodnicy', appearances: 'Występy', average: 'Średni wiek', a: parts.aSort, b: parts.bSort, gap: 'Różnica wieku', youngest: 'Najmłodszy', oldest: 'Najstarszy' }
}
const ORDER_GAP: KvOrderLabels = { desc: 'największa', asc: 'najmniejsza' }
const ROW_CLASS = `kv-row ${KV_RESPONSIVE_GRID} min-h-[42px] cursor-pointer items-center gap-x-1.5 px-2 py-1.5 md:gap-x-3 md:px-4`

// ---------------------------------------------------------------------------
// Liczby
// ---------------------------------------------------------------------------

const APPEARANCE_WORDS = ['występ', 'występy', 'występów'] as const
const PLAYER_WORDS = ['zawodnik', 'zawodnicy', 'zawodników'] as const
const OF_APPEARANCES = ['występu', 'występów'] as const

const yearsText = (days: number) => formatAgeYears(days)

// Różnica w latach ze znakiem: „+2,4”, „−0,7”, „0,0”.
function signedYears(days: number): string {
  const value = Math.round((days / DAYS_PER_YEAR) * 10) / 10
  if (value === 0) return '0,0'
  return `${value > 0 ? '+' : '−'}${Math.abs(value).toFixed(1).replace('.', ',')}`
}

function namesList(names: readonly string[], limit = 8): string {
  if (names.length <= limit) return names.join(', ')
  const rest = names.length - limit
  return `${names.slice(0, limit).join(', ')} i ${rest} ${pluralPl(rest, 'inny', 'inni', 'innych')}`
}

// Liczby wiersza: klub (jego zawodnicy) albo grupa — kraj, rok, dekada (kluby grupy). Kluby — tylko w wierszu grupy.
type Cells = {
  kind: 'club' | 'group'
  stats: AgeStats
  players: number
  clubs: number | null
  first: PublicMatch
  last: PublicMatch
  rows: readonly ClubAgeRow[]
  entries: readonly ClubAgeEntry[]
}
// Kolumny podziału w tabeli (lata, dekady) — wtedy dymek średniej nie powtarza podziału.
type Ctx = { parts: Parts; split: boolean }

const clubCells = (row: ClubAgeRow): Cells => ({ kind: 'club', stats: row.stats, players: row.playerIds.size, clubs: null, first: row.first, last: row.last, rows: [], entries: row.players })
const groupCells = (group: AgeCountryGroup | AgePeriodGroup): Cells => ({
  kind: 'group',
  stats: group.stats,
  players: group.players,
  clubs: group.rows.length,
  first: group.first,
  last: group.last,
  rows: group.rows,
  entries: [],
})

function cellValue(cells: Cells, key: StatKey): number | null {
  const { stats } = cells
  switch (key) {
    case 'clubs': return cells.clubs
    case 'players': return cells.players
    case 'appearances': return stats.appearances
    case 'average': return averageAge(stats)
    case 'a': return partAverage(stats.a)
    case 'b': return partAverage(stats.b)
    case 'gap': return ageGap(stats)
    case 'youngest': return stats.youngest?.ageDays ?? null
    case 'oldest': return stats.oldest?.ageDays ?? null
  }
}

// Bez wartości („–”, pusta komórka) — zawsze na końcu; równe — więcej występów wyżej.
function compareCells(a: Cells, b: Cells, key: StatKey, dir: KvSortDir): number {
  const va = cellValue(a, key)
  const vb = cellValue(b, key)
  if (va === null || vb === null) return va === vb ? b.stats.appearances - a.stats.appearances : va === null ? 1 : -1
  return (dir === 'desc' ? vb - va : va - vb) || b.stats.appearances - a.stats.appearances
}

function sortAgeRows(rows: ClubAgeRow[], key: StatKey, dir: KvSortDir): ClubAgeRow[] {
  return rows.sort((a, b) => compareCells(clubCells(a), clubCells(b), key, dir) || POLISH_COLLATOR.compare(a.club.name, b.club.name))
}

function cellText(cells: Cells, key: StatKey): string {
  if (key === 'clubs') return cells.clubs === null ? '' : formatNumber(cells.clubs)
  const value = cellValue(cells, key)
  // Klub bez jednej z części podziału (np. klub polski w kolumnie Zagraniczne) — pusta komórka; grupa — „–”.
  if (value === null) return cells.kind === 'club' && (key === 'a' || key === 'b' || key === 'gap') ? '' : '–'
  if (key === 'gap') return signedYears(value)
  if ((AGE_KEYS as readonly string[]).includes(key)) return formatAgeYears(value)
  return formatNumber(value)
}

function extremeLines(label: string, extreme: AgeExtreme, withClub: boolean): string {
  const age = ageOn(extreme.player.birth_date, extreme.match.date)
  return [
    `${label}: ${displayName(extreme.player)} — ${age ? formatAge(age) : formatAgeYears(extreme.ageDays)}`,
    matchTooltip(extreme.match),
    withClub ? `Jako gracz klubu: ${clubNameOn(extreme.club.name, extreme.club.periods, extreme.match.date)}` : null,
  ].filter(Boolean).join('\n')
}

function cellTooltip(cells: Cells, key: StatKey, ctx: Ctx): string | undefined {
  const { stats } = cells
  const { parts } = ctx
  switch (key) {
    case 'clubs': return cells.rows.length > 0 ? `Najwięcej występów: ${namesList(cells.rows.slice().sort((a, b) => b.stats.appearances - a.stats.appearances).map((row) => `${row.club.name} ${formatNumber(row.stats.appearances)}`), 5)}` : undefined
    case 'players': {
      if (cells.kind === 'club') {
        const top = [...cells.entries].sort((a, b) => b.appearances - a.appearances).slice(0, 8).map((entry) => `${shortDisplayName(entry.player)} ${entry.appearances}`)
        return top.length > 0 ? `Najwięcej występów: ${namesList(top)}` : undefined
      }
      const top = [...cells.rows].sort((a, b) => b.playerIds.size - a.playerIds.size).slice(0, 5).map((row) => `${row.club.name} ${row.playerIds.size}`)
      return `Zawodnicy bez powtórzeń: ${formatNumber(cells.players)}${top.length > 0 ? `\nNajwięcej w klubie: ${top.join(', ')}` : ''}`
    }
    case 'appearances':
      return [
        `Występy (wg filtrów): ${formatNumber(stats.appearances)} — ${datesText(cells.first, cells.last)}`,
        stats.aged < stats.appearances ? `Ze znaną datą urodzenia: ${formatNumber(stats.aged)}` : null,
      ].filter(Boolean).join('\n')
    case 'average': {
      const average = averageAge(stats)
      if (average === null) return undefined
      const a = partAverage(stats.a)
      const b = partAverage(stats.b)
      return [
        `Średni wiek w dniu meczu: ${yearsText(average)} roku — z ${ofCountText(stats.aged, OF_APPEARANCES)}`,
        !ctx.split && a !== null && b !== null ? `${parts.aLine}: ${yearsText(a)} · ${parts.bLine.toLocaleLowerCase('pl')}: ${yearsText(b)}` : null,
      ].filter(Boolean).join('\n')
    }
    case 'a':
    case 'b': {
      const part = stats[key]
      const value = partAverage(part)
      if (value === null) return undefined
      return `${key === 'a' ? parts.aLine : parts.bLine}: średnio ${yearsText(value)} roku — z ${ofCountText(part.n, OF_APPEARANCES)}`
    }
    case 'gap': {
      const gap = ageGap(stats)
      return gap === null ? undefined : parts.gapSentence(gap)
    }
    case 'youngest': return stats.youngest ? extremeLines('Najmłodszy', stats.youngest, cells.kind === 'group') : undefined
    case 'oldest': return stats.oldest ? extremeLines('Najstarszy', stats.oldest, cells.kind === 'group') : undefined
  }
}

function clubMatches(club: PublicClub, query: string): boolean {
  return !query || club.searchNames.some((name) => normalizeText(name).includes(query))
}

const keepRow = (row: ClubAgeRow, query: string, gt1: boolean) => clubMatches(row.club, query) && (!gt1 || row.playerIds.size > 1)

// Wykres zakresów: 20 z największą liczbą występów, od najmłodszego średniego wieku.
const RANGE_TOP = 20

// Klucz „Pokaż więcej” bez formy (as, smooth): po kliknięciu wykresu tabela pokazuje tyle wierszy, ile trzeba do
// otwartego klubu (adres z formą „Wykres” i bez niej to ta sama lista).
function listKeyOf(key: string): string {
  const [path, search = ''] = key.split('?')
  const params = new URLSearchParams(search)
  params.delete('as')
  params.delete('smooth')
  const rest = params.toString()
  return rest ? `${path}?${rest}` : path
}
const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text)

// ---------------------------------------------------------------------------
// Widoki, wykresy
// ---------------------------------------------------------------------------

function viewOptions(mode: AgeMode): ReadonlyArray<{ key: AgeView; label: string; title: string }> {
  const split = mode === 'poland' ? 'kluby polskie a zagraniczne' : 'zawodnicy z klubów z własnego kraju a spoza kraju'
  return [
    { key: 'all', label: 'Wszystkie', title: 'Kluby i wiek ich zawodników w dniu meczu: średni, najmłodszy i najstarszy; rozwinięcie — zawodnicy klubu od najmłodszego' },
    { key: 'countries', label: 'Wg krajów', title: 'Kraje klubów (obecny kraj miasta klubu) — po rozwinięciu kluby z tego kraju' },
    { key: 'years', label: 'Wg lat', title: `Średni wiek w kolejnych latach — ${split}; po rozwinięciu kluby z występami z tego roku (liczby klubu z tego roku)` },
    { key: 'decades', label: 'Wg dekad', title: `Średni wiek w kolejnych dekadach — ${split}; po rozwinięciu kluby z występami z tej dekady` },
  ]
}
const VIEW_LABELS: Record<AgeView, string> = { all: 'Wszystkie', countries: 'Wg krajów', years: 'Wg lat', decades: 'Wg dekad' }
const LOCATION_LABELS: Record<ClubLocation, string> = { polish: 'Polskie', foreign: 'Zagraniczne' }

const RANGE_CHART_TITLE = 'wiek zawodników w 20 klubach z największą liczbą występów: średni (kropka) i od najmłodszego do najstarszego (kreska)'
const COUNTRY_CHART_TITLE = 'wiek zawodników według krajów klubów (20 krajów z największą liczbą występów): średni (kropka) i od najmłodszego do najstarszego (kreska)'
const periodChartTitle = (mode: AgeMode) => (mode === 'poland'
  ? 'średni wiek zawodników klubów polskich i zagranicznych w kolejnych latach / dekadach'
  : 'średni wiek zawodników rywali z klubów z własnego kraju i spoza kraju w kolejnych latach / dekadach')

const A_COLOR = 'var(--kv-chart-home)'
const B_COLOR = 'var(--kv-chart-away)'
function seriesOf(mode: AgeMode, decade: boolean): CardsChartSeries[] {
  const [a, b] = mode === 'poland' ? ['Kluby polskie', 'Kluby zagraniczne'] : ['Klub z własnego kraju', 'Klub spoza kraju']
  return [{ label: decade ? `${a} (kreska — różnica)` : a, color: A_COLOR }, { label: b, color: B_COLOR }]
}

const CHART_LOADING = () => <FormLoading text="Wczytywanie wykresu…" />
const CardsBarsChart = dynamic(() => import('@/components/matches/CardsCharts').then((module) => module.CardsBarsChart), { ssr: false, loading: CHART_LOADING })
const ClubAgeRangeChart = dynamic(() => import('@/components/clubs/ClubAgeRangeChart'), { ssr: false, loading: CHART_LOADING })

// ---------------------------------------------------------------------------
// Rozwinięcie: zawodnicy klubu
// ---------------------------------------------------------------------------

// Wiek w pierwszym i ostatnim występie jako gracz klubu: „19,3 → 24,1” (jeden występ albo ten sam wiek — jedna liczba).
function agesText(entry: ClubAgeEntry): string {
  if (entry.firstAge === null || entry.lastAge === null) return '–'
  const first = formatAgeYears(entry.firstAge)
  const last = formatAgeYears(entry.lastAge)
  return first === last ? first : `${first} → ${last}`
}

function agesTooltip(entry: ClubAgeEntry): string | undefined {
  const firstAge = ageOn(entry.player.birth_date, entry.first.date)
  if (!firstAge) return 'Brak daty urodzenia'
  const lastAge = ageOn(entry.player.birth_date, entry.last.date)
  if (entry.first.idx === entry.last.idx || !lastAge) return `Wiek w jedynym występie jako gracz klubu: ${formatAge(firstAge)} (${formatDate(entry.first.date)})`
  return `Wiek w pierwszym występie jako gracz klubu: ${formatAge(firstAge)} (${formatDate(entry.first.date)})\nW ostatnim: ${formatAge(lastAge)} (${formatDate(entry.last.date)})`
}

// Zawodnik w rozwinięciu klubu: nazwisko (telefon: inicjał imienia), u rywali flaga reprezentacji, lata, występy (tylko
// komputer) i wiek w pierwszym → ostatnim występie.
function AgeLine({ entry, basePath, rivals }: { entry: ClubAgeEntry; basePath: string; rivals: boolean }) {
  const { player } = entry
  return (
    <SmartPrefetchLink
      href={`${basePath}/${player.id}`}
      className="kv-row grid grid-cols-[minmax(0,1fr)_6.5rem_7.5rem_9.5rem] items-center gap-3 py-2 pl-6 pr-4 text-[14px] max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-2 max-md:px-2"
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className="truncate font-semibold">
          <span className="md:hidden">{shortDisplayName(player)}</span>
          <span className="max-md:hidden">{displayName(player)}</span>
          {player.death_date ? <span className="ml-1 font-black text-[var(--kv-text-subtle)]">†</span> : null}
        </span>
        {rivals && entry.team ? (
          <span className="shrink-0" data-tooltip={`Reprezentacja: ${entry.team.name}`}>
            <CountryFlag fifaCode={entry.team.fifa} countryName={entry.team.name} glossy className="h-[12px] w-[18px] md:h-[14px] md:w-[21px]" />
          </span>
        ) : null}
      </span>
      <span className="text-right text-[13px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip={`Występy jako gracz klubu (wg filtrów):\n${datesText(entry.first, entry.last)}`}>
        ({formatYearRange(entry.first.year, entry.last.year)})
      </span>
      <span className="text-right tabular-nums text-[var(--kv-text-muted)] max-md:hidden">{countText(entry.appearances, APPEARANCE_WORDS)}</span>
      <span className="text-right font-semibold tabular-nums text-[var(--kv-text)]" data-tooltip={agesTooltip(entry)}>{agesText(entry)}</span>
    </SmartPrefetchLink>
  )
}

// ---------------------------------------------------------------------------
// Zakładka
// ---------------------------------------------------------------------------

type AgeTabStats = [KvStatsItem, KvStatsItem, KvStatsItem]
type CellsOf<G> = { group: G; cells: Cells }

type AgeTabProps = {
  active: boolean
  mode: AgeMode
  data: ClubsModeData | null
  status: ClubsDataStatus
  // Maska filtrów karty (mecze w zakresie).
  allowed: Uint8Array
  // Szukaj (znormalizowane): nazwa klubu, także dawna.
  query: string
  state: AgeUi
  onChange: (patch: Partial<AgeUi>, push?: boolean) => void
  decades: boolean
  // Lata turniejów — znaczniki pod osią wykresu Wg lat (tylko Polska).
  marks: TournamentMarks | null
  // Strony zawodników.
  basePath: string
  resetKey: string
}

export function useClubAgeTab({
  active,
  mode,
  data,
  status,
  allowed,
  query,
  state,
  onChange,
  decades,
  marks,
  basePath,
  resetKey,
}: AgeTabProps): { stats: AgeTabStats; label: string; isDefault: boolean; content: ReactNode; decadesReason: string | undefined; decadesMeaning: string } {
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set())
  const [openRow, setOpenRow] = useState<string | null>(null)
  const listKey = listKeyOf(resetKey)
  const [page, setPage] = useState({ key: listKey, count: KV_PAGE_SIZE })
  const visibleCount = page.key === listKey ? page.count : KV_PAGE_SIZE

  const poland = mode === 'poland'
  const parts = poland ? POLAND_PARTS : RIVAL_PARTS
  const view = state.view
  const periodView = isPeriodView(view)
  const unit = view === 'decades' ? 'decade' : 'year'
  const presentation: KvPresentation = state.as === 'chart' ? 'chart' : 'table'
  const chartOn = presentation === 'chart'
  // Polskie / Zagraniczne — Polska; Rywale — tylko Polskie. Na wykresie bez przełączników (wykres pokazuje obie części).
  const location: ClubLocation | null = chartOn || state.loc === 'all' ? null : poland ? state.loc : state.loc === 'polish' ? 'polish' : null
  const gt1 = state.gt1
  const toggleOn = gt1 || location !== null
  const smoothAvailable = chartOn && view === 'years'
  const smoothOn = smoothAvailable && state.smooth

  // --- Dane ---

  const allRows = useMemo(() => (active && data ? buildAgeRows(data.players, data.clubs, allowed, mode, location) : []), [active, data, allowed, mode, location])
  const listRows = useMemo(() => allRows.filter((row) => keepRow(row, query, gt1)), [allRows, query, gt1])
  const ctx = useMemo<Ctx>(() => ({ parts, split: periodView }), [parts, periodView])

  // --- Sortowanie ---

  const sections = sectionsOf(view, mode, parts)
  const columns = sections.flatMap((section) => section.columns)
  const sortKeys: readonly SortKey[] = periodView ? ['period', ...columns.map((column) => column.key)] : columns.map((column) => column.key)
  const defaultSort: SortKey = periodView ? 'period' : 'appearances'
  const requestedSort = state.sort && sortKeys.includes(state.sort) ? state.sort : null
  const sortKey: SortKey = requestedSort ?? defaultSort
  const sortDir: KvSortDir = requestedSort ? state.dir : 'desc'
  const statKey: StatKey = sortKey === 'period' ? 'appearances' : sortKey
  // Telefon: kolumna stała Średni wiek i zmienna (na start Występy; w latach i dekadach — Różnica).
  const fixedKey: StatKey = 'average'
  const defaultVariable: StatKey = periodView ? 'gap' : 'appearances'
  const variableKey: StatKey = sortKey !== fixedKey && sortKey !== 'period'
    ? sortKey
    : state.show && state.show !== 'period' && state.show !== fixedKey && sortKeys.includes(state.show) ? state.show : defaultVariable
  const mobileKeys: StatKey[] = [fixedKey, variableKey]
  const PHONE_LABELS = phoneLabels(parts)
  const SORT_LABELS = sortLabels(parts)

  // --- Wiersze ---

  const clubRows = useMemo(() => (view === 'all' ? sortAgeRows([...listRows], statKey, sortDir) : []), [view, listRows, statKey, sortDir])

  // „Bez klubu” zawsze na końcu — to nie kraj.
  const countryGroups = useMemo<Array<CellsOf<AgeCountryGroup>>>(() => {
    if (view !== 'countries') return []
    return groupAgesByCountry(listRows)
      .map((group) => {
        const rows = sortAgeRows([...group.rows], statKey, sortDir)
        return { group: { ...group, rows }, cells: groupCells(group) }
      })
      .sort((a, b) =>
        Number(a.group.key === NO_CLUB_GROUP) - Number(b.group.key === NO_CLUB_GROUP)
        || compareCells(a.cells, b.cells, statKey, sortDir)
        || POLISH_COLLATOR.compare(a.group.label, b.group.label))
  }, [view, listRows, statKey, sortDir])

  const periodGroups = useMemo<Array<CellsOf<AgePeriodGroup>>>(() => {
    if (!periodView || !active || !data) return []
    const result: Array<CellsOf<AgePeriodGroup>> = []
    for (const group of groupAgesByPeriod(data.players, data.clubs, allowed, mode, location, unit)) {
      const narrowed = narrowAgePeriod(group, (row) => keepRow(row, query, gt1))
      if (!narrowed) continue
      const rows = sortAgeRows([...narrowed.rows], statKey, sortDir)
      result.push({ group: { ...narrowed, rows }, cells: groupCells(narrowed) })
    }
    return result.sort((a, b) =>
      (sortKey === 'period' ? (sortDir === 'desc' ? b.group.start - a.group.start : a.group.start - b.group.start) : compareCells(a.cells, b.cells, statKey, sortDir))
      || b.group.start - a.group.start)
  }, [periodView, active, data, allowed, mode, location, unit, query, gt1, sortKey, statKey, sortDir])

  // --- Dekady: klub — dekada, w której jego zawodnicy rozegrali najwięcej meczów (wszystkie mecze, bez filtrów) ---

  const clubMeaning = kvPersonDecades(`zawodnicy klubu rozegrali najwięcej meczów ${poland ? 'w reprezentacji' : 'przeciw Polsce'}`)
  const decadesReason = kvDecadesReason(presentation) ?? (view === 'countries' ? kvDecadesRowsReason('kraje klubów') : undefined)
  const decadesMeaning = periodView ? `${view === 'years' ? 'dekada roku wiersza' : 'dekada wiersza'}; kluby w rozwinięciu — ${clubMeaning}` : clubMeaning
  const decadesOn = decades && !decadesReason
  const clubDecades = useMemo(() => {
    const result = new Map<string, number>()
    if (!decadesOn || !data) return result
    for (const [clubId, years] of clubAppearanceYears(data.players, data.clubs)) {
      const decade = careerDecade(years)
      if (decade !== null) result.set(clubId, decade)
    }
    return result
  }, [decadesOn, data])

  // --- Ramka ---

  const stats = useMemo<AgeTabStats>(() => {
    const { stats: sum } = sumAgeStats(listRows)
    const part = (key: 'a' | 'b', label: string, title: string): KvStatsItem => ({
      value: formatAgeYears(partAverage(sum[key])),
      label,
      title: `${title} — z ${ofCountText(sum[key].n, OF_APPEARANCES)}`,
      filters: 'applied',
    })
    return [
      {
        value: formatAgeYears(averageAge(sum)),
        label: 'Średni wiek',
        title: `Średni wiek zawodnika w dniu meczu — z ${ofCountText(sum.aged, OF_APPEARANCES)} (każdy występ się liczy; z uwzględnieniem przełączników i wyszukiwarki)`,
        filters: 'applied',
      },
      part('a', parts.aStat, parts.aTitle),
      part('b', parts.bStat, parts.bTitle),
    ]
  }, [listRows, parts])

  // --- Wykresy ---

  // Wg lat / Wg dekad: dwie części podziału; lata bez występów — puste miejsce. Oś z liczb samych okresów (Wygładź
  // zmienia linie, nie oś).
  const periodChart = useMemo(() => {
    if (!chartOn || !periodView || periodGroups.length === 0) return null
    const decade = unit === 'decade'
    const byStart = new Map(periodGroups.map(({ group }) => [group.start, group]))
    const starts = [...byStart.keys()]
    const pooled = smoothOn
      ? pooledSums(periodGroups.map(({ group }) => ({ at: group.start, sums: { a: group.stats.a.sum, an: group.stats.a.n, b: group.stats.b.sum, bn: group.stats.b.n } })), SMOOTH_RADIUS)
      : null
    const scale: number[] = []
    const slots: CardsChartSlot[] = []
    const toYears = (days: number | null) => (days === null ? null : days / DAYS_PER_YEAR)
    const partLine = (label: string, value: number | null, n: number) => `${label}: ${value === null ? '–' : `${yearsText(value)} (${countText(n, APPEARANCE_WORDS)})`}`
    for (let start = Math.min(...starts); start <= Math.max(...starts); start += decade ? 10 : 1) {
      const group = byStart.get(start)
      const ownA = group ? partAverage(group.stats.a) : null
      const ownB = group ? partAverage(group.stats.b) : null
      for (const value of [ownA, ownB]) if (value !== null) scale.push(value / DAYS_PER_YEAR)
      const window = group ? pooled?.get(start) : undefined
      const smooth = window
        ? {
            a: window.sums.an > 0 ? window.sums.a / window.sums.an : null,
            b: window.sums.bn > 0 ? window.sums.b / window.sums.bn : null,
            years: smoothYears(window.from, window.to),
          }
        : null
      const a = smooth ? smooth.a : ownA
      const b = smooth ? smooth.b : ownB
      const own = group
        ? [
            partLine(parts.aLine, ownA, group.stats.a.n),
            partLine(parts.bLine, ownB, group.stats.b.n),
            ownA !== null && ownB !== null ? `Różnica: ${signedYears(ownB - ownA)} roku` : null,
            `Wszyscy: ${formatAgeYears(averageAge(group.stats))} · ${countText(group.stats.appearances, APPEARANCE_WORDS)}`,
          ].filter((line): line is string => line !== null)
        : ['Brak występów']
      slots.push({
        id: String(start),
        label: decade ? `${start}–${start + 9}` : String(start),
        short: decade ? `${String(start).slice(2)}–${String(start + 9).slice(2)}` : undefined,
        note: decade ? countText(group?.stats.appearances ?? 0, APPEARANCE_WORDS) : undefined,
        noteShort: decade ? formatNumber(group?.stats.appearances ?? 0) : undefined,
        a: toYears(a),
        b: toYears(b),
        low: decade && a !== null && b !== null ? toYears(Math.min(a, b)) : null,
        high: decade && a !== null && b !== null ? toYears(Math.max(a, b)) : null,
        lines: smooth
          ? [`Wygładzone (${smooth.years}): ${parts.aLine.toLocaleLowerCase('pl')} ${smooth.a === null ? '–' : yearsText(smooth.a)} · ${parts.bLine.toLocaleLowerCase('pl')} ${smooth.b === null ? '–' : yearsText(smooth.b)}`, 'W samym roku:', ...own]
          : own,
        selectable: group !== undefined,
      })
    }
    return { decade, slots, scaleMin: scale.length ? Math.min(...scale) : null, scaleMax: scale.length ? Math.max(...scale) : null }
  }, [chartOn, periodView, periodGroups, unit, smoothOn, parts])

  // Wszystkie / Wg krajów: 20 z największą liczbą występów (ze znanym wiekiem), od najmłodszego średniego wieku.
  const rangeChart = useMemo(() => {
    if (!chartOn || periodView || !active || !data) return null
    const rowOf = (id: string, name: string, cells: Cells, extra: string): AgeRangeRow | null => {
      const average = averageAge(cells.stats)
      if (average === null) return null
      const { youngest, oldest } = cells.stats
      return {
        id,
        name: clip(name, 30),
        short: clip(name, 16),
        average,
        low: youngest?.ageDays ?? null,
        high: oldest?.ageDays ?? null,
        lines: [
          `Średni wiek: ${yearsText(average)} roku — z ${ofCountText(cells.stats.aged, OF_APPEARANCES)}`,
          youngest ? `Najmłodszy: ${shortDisplayName(youngest.player)} — ${yearsText(youngest.ageDays)} (${youngest.match.year})` : null,
          oldest ? `Najstarszy: ${shortDisplayName(oldest.player)} — ${yearsText(oldest.ageDays)} (${oldest.match.year})` : null,
          extra,
        ].filter((line): line is string => line !== null),
      }
    }
    const pick = <T,>(items: T[], appearances: (item: T) => number) => items.sort((a, b) => appearances(b) - appearances(a)).slice(0, RANGE_TOP)
    let rows: AgeRangeRow[]
    if (view === 'countries') {
      rows = pick(groupAgesByCountry(listRows).filter((group) => group.stats.aged > 0), (group) => group.stats.appearances)
        .map((group) => rowOf(`country:${group.key}`, group.label, groupCells(group), `${countText(group.rows.length, CLUB_WORDS)} · ${countText(group.players, PLAYER_WORDS)}`))
        .filter((row): row is AgeRangeRow => row !== null)
    } else {
      rows = pick(listRows.filter((row) => row.stats.aged > 0), (row) => row.stats.appearances)
        .map((row) => rowOf(row.key, row.club.name, clubCells(row), `${countText(row.playerIds.size, PLAYER_WORDS)} · ${formatYearRange(row.first.year, row.last.year)}`))
        .filter((row): row is AgeRangeRow => row !== null)
    }
    rows.sort((a, b) => a.average - b.average || POLISH_COLLATOR.compare(a.name, b.name))
    return { rows, average: averageAge(sumAgeStats(listRows).stats) }
  }, [chartOn, periodView, active, data, view, listRows])

  // -------------------------------------------------------------------------
  // Zmiany stanu
  // -------------------------------------------------------------------------

  function change(patch: Partial<AgeUi>, push = false) {
    onChange(patch, push)
  }

  // Dwa stany: nowa kolumna = malejąco, kolejne kliknięcia = odwrócenie; stan domyślny nie trafia do adresu.
  function changeSort(key: SortKey) {
    const nextDir: KvSortDir = sortKey !== key ? 'desc' : sortDir === 'desc' ? 'asc' : 'desc'
    // Sortowanie po kolumnie stałej albo roku: kolumna zmienna zostaje przy tym, co pokazywała.
    const show = (key === fixedKey || key === 'period') && variableKey !== defaultVariable ? variableKey : null
    if (key === defaultSort && nextDir === 'desc') change({ sort: null, dir: 'desc', show })
    else change({ sort: key, dir: nextDir, show })
  }
  const headSort = (key: string) => changeSort(key as SortKey)

  function toggleRow(key: string) {
    setOpenRow((current) => (current === key ? null : key))
  }

  function toggleGroup(key: string) {
    setOpenGroups((previous) => {
      const next = new Set(previous)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function scrollTo(selector: string) {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.querySelector(selector)?.scrollIntoView({ block: 'center' })
    }))
  }

  // Kliknięcie wykresu: tabela z rozwiniętym okresem / krajem, przewinięta do niego.
  function openFromChart(key: string) {
    setOpenGroups((previous) => new Set(previous).add(key))
    change({ as: 'table' }, true)
    scrollTo(`[data-group="${key}"]`)
  }

  // Wszystkie: tabela z rozwiniętym klubem (lista dłuższa, jeśli klub jest dalej niż pokazane wiersze).
  function openClubFromChart(key: string) {
    const index = clubRows.findIndex((row) => row.key === key)
    if (index >= visibleCount) setPage({ key: listKey, count: Math.ceil((index + 1) / KV_PAGE_SIZE) * KV_PAGE_SIZE })
    setOpenRow(key)
    change({ as: 'table' }, true)
    scrollTo(`[data-row="${key}"]`)
  }

  // -------------------------------------------------------------------------
  // Tabele: wspólne części
  // -------------------------------------------------------------------------

  const NAME_MIN = nameMinOf(view)
  const columnsWidth = columns.reduce((sum, column) => sum + Number.parseFloat(column.width), 0)
  // Lp | Klub (okres) | liczby. Telefon: Lp | Klub | Średni wiek | kolumna zmienna.
  const gridStyle = kvGridStyle(`2.25rem minmax(${NAME_MIN}rem,1fr) calc(${columnsWidth}rem + ${columns.length - 1}px)`, `1.75rem minmax(0,1fr) calc(${MOBILE_COL} + ${MOBILE_COL} + 1px)`)
  const minRem = Math.ceil(2.25 + NAME_MIN + columnsWidth + 0.75 * 3 + 2)
  const columnOf = (key: StatKey) => columns.find((column) => column.key === key) ?? columns[0]

  function valueCells(cells: Cells) {
    const cell = (key: StatKey, width: string, size: string) => (
      <span
        className={`shrink-0 text-center ${size} tabular-nums ${key === sortKey ? 'font-bold text-[var(--kv-text)]' : 'font-semibold text-[var(--kv-text-muted)]'}`}
        style={{ width }}
        data-tooltip={cellTooltip(cells, key, ctx)}
      >
        {cellText(cells, key)}
      </span>
    )
    return (
      <>
        <div className="flex max-md:hidden">
          {columns.map((column, index) => (
            <Fragment key={column.key}>
              {index > 0 ? <KvDivider className="h-5 self-center" /> : null}
              {cell(column.key, column.width, 'text-[17px]')}
            </Fragment>
          ))}
        </div>
        <div className="flex md:hidden">
          {mobileKeys.map((key, index) => (
            <Fragment key={key}>
              {index > 0 ? <KvDivider className="h-5 self-center" /> : null}
              {cell(key, MOBILE_COL, 'text-[16px]')}
            </Fragment>
          ))}
        </div>
      </>
    )
  }

  // Belka: grupy kolumn; telefon — Średni wiek i kolumna zmienna.
  function renderHeader(first: ReactNode) {
    return (
      <>
        <span />
        {first}
        <div className="flex items-end max-md:hidden">
          {sections.map((section, index) => (
            <Fragment key={index}>
              {index > 0 ? <KvDivider className="mb-[3px] h-4 self-end" /> : null}
              <KvHeadGroup label={section.label} columns={section.columns} activeKey={sortKey} dir={sortDir} onSort={headSort} />
            </Fragment>
          ))}
        </div>
        <KvHeadGroup
          columns={mobileKeys.map((key) => ({ ...columnOf(key), label: PHONE_LABELS[key], width: MOBILE_COL }))}
          activeKey={sortKey}
          dir={sortDir}
          onSort={headSort}
          className="md:hidden"
          sortHint
        />
      </>
    )
  }

  function renderTable(header: ReactNode, rows: ReactNode, remaining: number) {
    return (
      <>
        {decadesOn ? <KvDecadeLegend meaning={decadesMeaning} /> : null}
        <div className="kv-table-scroll kv-table-compact">
          <div className="md:min-w-[var(--kv-table-min)]" style={{ '--kv-table-min': `${minRem}rem` } as CSSProperties}>
            <div className="kv-table-clip rounded-xl">
              <div className={`kv-bar kv-sticky-head ${KV_RESPONSIVE_GRID} ${KV_HEAD_HEIGHT} items-end gap-x-1.5 rounded-t-xl pb-2 pl-2 pr-2 md:gap-x-3 md:pl-3 md:pr-4`} style={gridStyle}>
                {header}
              </div>
              <div className="overflow-hidden rounded-b-xl border-x border-b border-[var(--kv-bar-border)]">{rows}</div>
            </div>
            <KvShowMore remaining={remaining} onClick={() => setPage({ key: listKey, count: visibleCount + KV_PAGE_SIZE })} />
          </div>
        </div>
      </>
    )
  }

  function mobileSort() {
    const options: KvMobileSortOption<SortKey>[] = sortKeys.map((key) => ({
      key,
      label: key === 'period' ? (view === 'decades' ? 'Dekada' : 'Rok') : SORT_LABELS[key],
      order: key === 'period' ? KV_ORDER_DATE : key === 'gap' ? ORDER_GAP : (AGE_KEYS as readonly string[]).includes(key) ? KV_ORDER_AGE : undefined,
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

  // -------------------------------------------------------------------------
  // Wiersze klubów i grup
  // -------------------------------------------------------------------------

  // Rozwinięcie klubu: zawodnicy od najmłodszego w pierwszym występie; nad nimi na telefonie okres, dawne nazwy i liczby
  // z kolumn, których nie ma w wierszu.
  function renderPlayersExpansion(row: ClubAgeRow) {
    const cells = clubCells(row)
    const hidden: Array<readonly [string, ReactNode]> = [
      ['Okres', formatYearRange(row.first.year, row.last.year)],
      ...(row.formerNameYears.length > 0 ? [['Dawne nazwy', row.formerNameYears.map((entry) => entry.name).join(', ')] as const] : []),
      ...columns
        .filter((column) => !mobileKeys.includes(column.key) && cellText(cells, column.key) !== '')
        .map((column) => [SORT_LABELS[column.key], cellText(cells, column.key)] as const),
    ]
    return (
      <KvExpansion
        items={row.players}
        itemKey={(entry) => entry.player.id}
        renderItem={(entry) => <AgeLine entry={entry} basePath={basePath} rivals={!poland} />}
        summary={
          <>
            <PhoneSummary items={hidden} />
            <div className="kv-row px-3 pb-1 pt-2.5 text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)] md:px-4">
              Od najmłodszego · wiek w pierwszym → ostatnim występie jako gracz klubu
            </div>
          </>
        }
        footer={<KvExpansionLink href={`/clubs/${row.club.id}`}>Strona klubu</KvExpansionLink>}
        emptyText="Brak zawodników pasujących do filtrów."
      />
    )
  }

  function clubRow(row: ClubAgeRow, index: number, key: string, nested = false) {
    const open = openRow === key
    const showPeriod = !(nested && view === 'years')
    return (
      <Fragment key={key}>
        <div
          role="button"
          tabIndex={0}
          aria-expanded={open}
          data-row={key}
          onClick={() => toggleRow(key)}
          onKeyDown={keyboardToggle(() => toggleRow(key))}
          className={`${ROW_CLASS} ${nested ? 'md:pl-8' : ''}`}
          style={gridStyle}
          {...kvDecadeAttr(decadesOn, clubDecades.get(row.club.id))}
        >
          <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{nested ? '' : index + 1}</span>
          <ClubNameCell
            club={row.club}
            tooltip={clubPlaceTooltip(row.club, row.otherCountries, 'W dniu meczu')}
            formerNames={row.formerNameYears}
            formerTitle="Dawne nazwy w meczach na liście"
            period={showPeriod
              ? { text: formatYearRange(row.first.year, row.last.year), title: `Występy zawodników klubu (wg filtrów):\n${datesText(row.first, row.last)}` }
              : null}
            open={open}
          />
          {valueCells(clubCells(row))}
        </div>
        {open ? renderPlayersExpansion(row) : null}
      </Fragment>
    )
  }

  function groupRow(key: string, index: number, name: ReactNode, cells: Cells, content: () => ReactNode, decade: number | null) {
    const isOpen = openGroups.has(key)
    return (
      <Fragment key={key}>
        <div
          role="button"
          tabIndex={0}
          aria-expanded={isOpen}
          data-group={key}
          onClick={() => toggleGroup(key)}
          onKeyDown={keyboardToggle(() => toggleGroup(key))}
          className={`${ROW_CLASS} ${kvGroupRowClass(isOpen)}`}
          style={gridStyle}
          {...(isOpen ? {} : kvDecadeAttr(decadesOn, decade))}
        >
          <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{index + 1}</span>
          <span className="flex min-w-0 items-center gap-2">
            {name}
            <KvExpandChevron open={isOpen} />
          </span>
          {valueCells(cells)}
        </div>
        {isOpen ? content() : null}
      </Fragment>
    )
  }

  // -------------------------------------------------------------------------
  // Widoki
  // -------------------------------------------------------------------------

  const EMPTY = 'Brak występów pasujących do filtrów.'

  function renderAll() {
    if (clubRows.length === 0) return <KvPanelMessage>{EMPTY}</KvPanelMessage>
    const visible = clubRows.slice(0, visibleCount)
    return (
      <>
        {mobileSort()}
        {renderTable(renderHeader(<KvHeadCount count={clubRows.length} words={CLUB_WORDS} />), visible.map((row, index) => clubRow(row, index, row.key)), clubRows.length - visible.length)}
      </>
    )
  }

  function renderCountries() {
    if (countryGroups.length === 0) return <KvPanelMessage>{EMPTY}</KvPanelMessage>
    const rows = countryGroups.map(({ group, cells }, index) =>
      groupRow(
        `country:${group.key}`,
        index,
        <>
          {group.key === NO_CLUB_GROUP
            ? <span className="h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px]" aria-hidden />
            : <CountryFlag fifaCode={group.fifa} countryName={group.label} glossy className="h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px]" />}
          <span className="truncate text-[16px] font-bold" data-tooltip={otherCountriesText(group.otherCountryClubs, 8)}>{group.label}</span>
          <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip={`Występy zawodników klubów z tego kraju (wg filtrów):\n${datesText(group.first, group.last)}`}>
            ({formatYearRange(group.first.year, group.last.year)})
          </span>
        </>,
        cells,
        () => group.rows.map((row) => clubRow(row, 0, `country:${group.key}:${row.key}`, true)),
        null
      )
    )
    return (
      <>
        {mobileSort()}
        {renderTable(renderHeader(<KvHeadCount count={countryGroups.filter(({ group }) => group.key !== NO_CLUB_GROUP).length} words={COUNTRY_WORDS} />), rows, 0)}
      </>
    )
  }

  function renderPeriods() {
    if (periodGroups.length === 0) return <KvPanelMessage>{EMPTY}</KvPanelMessage>
    const periodColumn: KvHeadColumn = view === 'decades'
      ? { key: 'period', label: 'Dekada', title: 'Dekada meczów — w dekadzie kluby z występami z tych lat. Kolejność: ▼ od najnowszej, ▲ od najstarszej', filters: 'applied' }
      : { key: 'period', label: 'Rok', title: 'Rok meczów — w roku kluby z występami z tego roku. Kolejność: ▼ od najnowszego, ▲ od najstarszego', filters: 'applied' }
    const rows = periodGroups.map(({ group, cells }, index) =>
      groupRow(
        group.key,
        index,
        <span className="truncate text-[16px] font-bold tabular-nums">{group.label}</span>,
        cells,
        () => group.rows.map((row) => clubRow(row, 0, row.key, true)),
        decadeOfYear(group.start)
      )
    )
    return (
      <>
        {mobileSort()}
        {renderTable(renderHeader(<KvHeadGroup columns={[periodColumn]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="justify-self-start" />), rows, 0)}
      </>
    )
  }

  function renderChart() {
    if (periodView) {
      if (!periodChart) return <KvPanelMessage>{EMPTY}</KvPanelMessage>
      const { decade } = periodChart
      const split = poland ? 'kluby polskie i zagraniczne' : 'zawodnicy rywali z klubów z własnego kraju i spoza kraju'
      const title = decade
        ? `Średni wiek w dniu meczu — ${split} w kolejnych dekadach (kreska — różnica)`
        : `Średni wiek w dniu meczu — ${split} w kolejnych latach${smoothOn ? SMOOTH_TITLE_SUFFIX : ''}`
      return (
        <CardsBarsChart
          title={title}
          mode={decade ? 'dots' : 'lines'}
          slots={periodChart.slots}
          series={seriesOf(mode, decade)}
          decimals={decade ? 0 : 1}
          time={!decade}
          marks={decade ? null : marks}
          scaleMin={periodChart.scaleMin}
          scaleMax={periodChart.scaleMax}
          touchWord={decade ? 'dekady' : 'roku'}
          selectWhat={decade ? 'kluby z tej dekady w tabeli' : 'kluby z tego roku w tabeli'}
          onSelect={(id) => openFromChart(`${unit}:${id}`)}
          ariaLabel={title}
        />
      )
    }
    if (!rangeChart || rangeChart.rows.length === 0) return <KvPanelMessage>{EMPTY}</KvPanelMessage>
    const countries = view === 'countries'
    const count = rangeChart.rows.length
    const shownText = countries
      ? count < RANGE_TOP ? `${countText(count, COUNTRY_WORDS)} z listy` : `${RANGE_TOP} krajów z największą liczbą występów`
      : count < RANGE_TOP ? `${countText(count, CLUB_WORDS)} z listy` : `${RANGE_TOP} klubów z największą liczbą występów`
    return (
      <ClubAgeRangeChart
        rows={rangeChart.rows}
        title={countries ? 'Wiek zawodników według krajów klubów' : 'Wiek zawodników w klubach'}
        average={rangeChart.average}
        selectWhat={countries ? 'kraj w tabeli' : 'klub w tabeli'}
        note={`${shownText} — od najmłodszego średniego wieku; działają filtry, „>1” i wyszukiwarka.`}
        onSelect={(id) => (countries ? openFromChart(id) : openClubFromChart(id))}
        ariaLabel={countries
          ? `Wiek zawodników według krajów klubów: ${shownText}, kropka — średni wiek, kreska — od najmłodszego do najstarszego`
          : `Wiek zawodników w klubach: ${shownText}, kropka — średni wiek, kreska — od najmłodszego do najstarszego`}
      />
    )
  }

  function renderBody() {
    if (!data) return <KvPanelMessage>{status === 'error' ? 'Nie udało się wczytać danych. Odśwież stronę.' : 'Wczytywanie klubów…'}</KvPanelMessage>
    if (chartOn) return renderChart()
    if (view === 'countries') return renderCountries()
    if (periodView) return renderPeriods()
    return renderAll()
  }

  // -------------------------------------------------------------------------
  // Paski
  // -------------------------------------------------------------------------

  // Polska: Polskie / Zagraniczne (wykluczają się); Rywale: Polskie. Na wykresie ich nie ma — wykres pokazuje obie części.
  const toggles = [
    ...(!chartOn
      ? poland
        ? [
            {
              key: 'polish',
              label: 'Polskie',
              title: 'Liczą się tylko występy jako gracz klubu polskiego — kraj klubu w dniu meczu (np. Pogoń Lwów przed wojną). Łączy się z każdym wyborem w „Pokaż”.',
              active: location === 'polish',
              onToggle: () => change({ loc: location === 'polish' ? 'all' : 'polish' }),
            },
            {
              key: 'foreign',
              label: 'Zagraniczne',
              title: 'Liczą się tylko występy jako gracz klubu zagranicznego — kraj klubu w dniu meczu. Łączy się z każdym wyborem w „Pokaż”.',
              active: location === 'foreign',
              onToggle: () => change({ loc: location === 'foreign' ? 'all' : 'foreign' }),
            },
          ]
        : [
            {
              key: 'polish',
              label: 'Polskie',
              title: 'Tylko zawodnicy rywali z klubów polskich — kraj klubu w dniu meczu. Łączy się z każdym wyborem w „Pokaż”.',
              active: location === 'polish',
              onToggle: () => change({ loc: location === 'polish' ? 'all' : 'polish' }),
            },
          ]
      : []),
    {
      key: 'gt1',
      label: '>1',
      title: 'Tylko kluby z więcej niż jednym zawodnikiem (z uwzględnieniem filtrów; w widokach Wg lat / Wg dekad — w danym roku / dekadzie). Łączy się z każdym wyborem w „Pokaż”.',
      active: gt1,
      onToggle: () => change({ gt1: !gt1 }),
    },
  ]

  const presentationTitle = view === 'all' ? RANGE_CHART_TITLE : view === 'countries' ? COUNTRY_CHART_TITLE : periodChartTitle(mode)

  const viewBar = (
    <KvViewBar<AgeView>
      ariaLabel="Pokaż — wiek zawodników w klubach"
      active={view}
      onChange={(next) => {
        if (next === view) return
        setOpenGroups(new Set())
        setOpenRow(null)
        // Nowy widok zaczyna się od tabeli (zasada serwisu).
        change({ view: next, sort: null, dir: 'desc', show: null, as: 'table', smooth: false })
      }}
      options={viewOptions(mode)}
      toggles={toggles}
      presentation={
        <KvPresentationSwitch
          active={presentation}
          options={[{ key: 'chart' as const, title: presentationTitle }]}
          onChange={(next) => change({ as: next === 'chart' ? 'chart' : 'table', smooth: false })}
        />
      }
    />
  )
  // Wykres Wg lat — w belce „Na wykresie” tylko pole Wygładź.
  const smoothBar = smoothAvailable ? (
    <KvViewBar<never>
      label="Na wykresie"
      ariaLabel="Na wykresie — wygładzanie"
      active={null}
      onChange={() => {}}
      options={[]}
      toggles={[{
        key: 'smooth',
        label: SMOOTH_LABEL,
        title: smoothToggleTitle('wiek z występów i występy'),
        active: state.smooth,
        onToggle: () => change({ smooth: !state.smooth }),
      }]}
    />
  ) : null

  const viewLabel = [
    view !== 'all' || !toggleOn ? VIEW_LABELS[view] : null,
    location ? LOCATION_LABELS[location] : null,
    gt1 ? '>1' : null,
  ].filter(Boolean).join(' · ')

  return {
    stats,
    label: [viewLabel, kvPresentationLabel(presentation)].filter(Boolean).join(' · '),
    isDefault: view === 'all' && !toggleOn && presentation === 'table',
    decadesReason,
    decadesMeaning,
    content: active ? (
      <>
        {viewBar}
        {smoothBar}
        {renderBody()}
      </>
    ) : null,
  }
}
