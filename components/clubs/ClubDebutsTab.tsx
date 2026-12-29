'use client'

// Kluby → Debiuty (2026-12-27, tabela 9 punktów zaakceptowana przez użytkownika; bez Rekordów i bez Wg konfederacji):
// z których klubów debiutowali reprezentanci Polski i kiedy klub miał pierwszego reprezentanta. Tylko Polska — w trybie
// Rywale zakładki nie ma. Moduł zakładki karty Kluby (PublicClubsV2), zbudowany jak ClubSquadTab: stan w adresie
// (`parseDebutsUi` / `writeDebutsUi` — te same nazwy parametrów co Ogólne, zapisuje się tylko aktywna zakładka), pasek
// „Pokaż”, belki, tabele, ramka, mapa i wykresy. Filtry, szukaj i układ karty — PublicClubsV2. Dane —
// lib/public/clubs/debuts.ts. Widoki wybrane z tematu zakładki, nie z sąsiednich zakładek (uwaga użytkownika 2026-12-27).
//
// - Debiut = pierwszy występ w kadrze (z całej kariery, bez filtrów); filtry wybierają, czyje debiuty widać (mecz debiutu
//   w zakresie filtrów). Klub, jego nazwa i kraj — z dnia debiutu. Przełączniki: Polskie / Zagraniczne (kraj klubu
//   w dniu debiutu; wykluczają się; na wykresach ich nie ma — wykres pokazuje obie grupy) i „>1” (więcej niż jeden
//   debiutant; w Pierwszym reprezentancie — więcej niż jeden reprezentant). Szukaj — nazwa klubu, także dawna.
// - Wszystkie — klub · Debiutanci: Liczba · % debiutantów · Średni wiek · Gole w debiucie · Dorobek w kadrze: Mecze ·
//   10+ meczów (na start ▼ Liczba). Rozwinięcie — debiutanci od najnowszego (data, wiek, mecz, gol, dorobek), „Strona
//   klubu →”. Forma: mapa jak w Ogólnych (Europa · Świat · Polska; „Na mapie”: Kluby · Debiutanci).
// - Wg krajów (dzisiejszy kraj klubu) / Wg lat / Wg dekad — wiersz grupy z klubami w rozwinięciu i kolumną Kluby;
//   w latach i dekadach % z zagranicy zamiast % debiutantów (w kraju udział zagranicy nic nie mówi).
// - Pierwszy reprezentant (pierwszy występ zawodnika jako gracza klubu, z całej historii; decyzja użytkownika
//   2026-12-27) — klub · Data · Zawodnik · Mecz · W debiucie (✓ albo „12. mecz”) · Reprezentanci (na start ▼ data);
//   rozwinięcie — pierwsi reprezentanci klubu po kolei (do 10).
// Ramka: Debiutanci · Kluby · Z zagranicy („89 · 16%”); Pierwszy reprezentant — Kluby · Polskie · Zagraniczne.
// Telefon: klub, kolumna stała Debiutanci i zmienna z „Według” (na start Średni wiek); Pierwszy reprezentant — Data
// i Zawodnik (inicjał imienia).
// Wykresy (ikonka; nowy widok zaczyna się od tabeli; ClubSplitChart): Wg lat / Wg dekad — „Debiutanci z klubów
// polskich i zagranicznych” (słupek z dwóch części; Wg lat ze znacznikami turniejów; kliknięcie — tabela z rozwiniętym
// okresem); Pierwszy reprezentant — „Nowe kluby w kadrze” wg lat (kliknięcie — tabela tylko z klubami z tego roku,
// „Pokaż wszystkie”). Bez Wygładź — liczby, nie średnie.

import { Fragment, useMemo, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import dynamic from 'next/dynamic'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import CountryFlag from '@/components/CountryFlag'
import { GoalIcon } from '@/components/icons'
import { kvPresentationLabel, KvPresentationSwitch, type KvPresentation } from '@/components/kadra-v2/KadraV2Presentation'
import { KvDivider, type KvStatsItem } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvChartNameBar, KvPanelMessage, KvShowMore, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
import { KvExpandChevron, KvExpansion, KvExpansionLink, kvGroupRowClass } from '@/components/kadra-v2/KadraV2Expand'
import { KvMapFrameSwitch, type MapRegion, type MapRow } from '@/components/kadra-v2/KvMapRegions'
import type { WorldMapFrame, WorldMapMetric } from '@/components/kadra-v2/KvWorldMap'
import { KvDecadeLegend, kvDecadeAttr, kvDecadesReason, kvDecadesRowsReason, kvPersonDecades } from '@/components/kadra-v2/KadraV2Decades'
import {
  KV_HEAD_HEIGHT,
  KV_ORDER_DATE,
  KV_RESPONSIVE_GRID,
  kvGridStyle,
  KvHeadCount,
  KvHeadGroup,
  KvMobileSort,
  type KvHeadColumn,
  type KvMobileSortOption,
  type KvSortDir,
} from '@/components/kadra-v2/KadraV2Table'
import { keyboardToggle, matchTooltip, ScoreWithFlags, shortDate } from '@/components/matches/matchTableParts'
import type { ClubSplitChartGroup } from '@/components/clubs/ClubSplitChart'
import {
  CLUB_WORDS,
  ClubNameCell,
  clubPlaceTooltip,
  countText,
  COUNTRY_WORDS,
  datesText,
  FormLoading,
  KvPolandMap,
  KvWorldMap,
  ofCountText,
  otherCountriesText,
  percentText,
  PhoneSummary,
  shareText,
  VOIVODESHIP_WORDS,
} from '@/components/clubs/clubParts'
import type { ClubsDataStatus, ClubsModeData } from '@/components/clubs/PublicClubsV2'
import { formatDate } from '@/lib/matches/display'
import { NO_CLUB_GROUP, type ClubLocation, type PublicClub } from '@/lib/public/clubs/clubs'
import {
  averageAgeDays,
  buildClubDebuts,
  buildClubFirsts,
  buildDebutRows,
  CLUB_FIRSTS_SHOWN,
  DEBUT_CAPS_THRESHOLD,
  debutForeignShare,
  groupDebutsByCountry,
  groupDebutsByPeriod,
  narrowDebutPeriod,
  newerDebutFirst,
  sumDebutStats,
  type ClubDebut,
  type ClubDebutRow,
  type ClubFirst,
  type ClubRepresentative,
  type DebutCountryGroup,
  type DebutPeriodGroup,
  type DebutStats,
} from '@/lib/public/clubs/debuts'
import { careerDecade, decadeOfYear } from '@/lib/public/decades'
import { formatNumber, formatYearRange, normalizeText, pluralPl } from '@/lib/public/format'
import { formatAgeYears } from '@/lib/public/matches/age'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import type { TournamentMarks } from '@/lib/public/matches/tournaments'
import { ageOn, displayName, formatAge, POLISH_COLLATOR, shortDisplayName } from '@/lib/public/people'

// ---------------------------------------------------------------------------
// Stan w adresie
// ---------------------------------------------------------------------------

export type DebutsView = 'all' | 'countries' | 'years' | 'decades' | 'firsts'
export const DEBUTS_VIEWS: readonly DebutsView[] = ['all', 'countries', 'years', 'decades', 'firsts']
// share — % wszystkich debiutantów z zakresu filtrów (Wszystkie, Wg krajów); foreign — % z zagranicy (Wg lat / Wg dekad).
type StatKey = 'clubs' | 'debutants' | 'share' | 'foreign' | 'age' | 'goals' | 'caps' | 'established'
// Pierwszy reprezentant: data meczu, który to był mecz zawodnika w kadrze, reprezentanci klubu.
type FirstKey = 'date' | 'cap' | 'players'
// period — rok / dekada (Wg lat / Wg dekad).
type SortKey = 'period' | StatKey | FirstKey
const STAT_KEYS: readonly StatKey[] = ['clubs', 'debutants', 'share', 'foreign', 'age', 'goals', 'caps', 'established']
const SORT_KEYS: readonly SortKey[] = ['period', ...STAT_KEYS, 'date', 'cap', 'players']
type MapShow = 'clubs' | 'debutants'
const MAP_SHOW_KEYS: readonly MapShow[] = ['clubs', 'debutants']
type MapFrame = WorldMapFrame | 'poland'

export type DebutsUi = {
  view: DebutsView
  sort: SortKey | null
  dir: KvSortDir
  // Telefon: statystyka w kolumnie zmiennej, gdy „Według” wskazuje kolumnę stałą albo rok (ostatnio wybrana).
  show: SortKey | null
  // „>1” — więcej niż jeden debiutant (Pierwszy reprezentant: reprezentant).
  gt1: boolean
  loc: 'all' | ClubLocation
  as: 'table' | 'chart' | 'map'
  mshow: MapShow | null
  mregion: MapFrame
}

export const DEFAULT_DEBUTS_UI: DebutsUi = { view: 'all', sort: null, dir: 'desc', show: null, gt1: false, loc: 'all', as: 'table', mshow: null, mregion: 'europe' }

function asSortKey(value: string | null): SortKey | null {
  return value && (SORT_KEYS as readonly string[]).includes(value) ? (value as SortKey) : null
}

const isPeriodView = (view: DebutsView): view is 'years' | 'decades' => view === 'years' || view === 'decades'
const isChartView = (view: DebutsView) => isPeriodView(view) || view === 'firsts'
const isStatKey = (key: SortKey | 'player'): key is StatKey => (STAT_KEYS as readonly string[]).includes(key)

export function parseDebutsUi(params: URLSearchParams): DebutsUi {
  const rawView = params.get('view')
  const rawAs = params.get('as')
  const loc = params.get('loc')
  const mregion = params.get('mregion')
  return {
    view: DEBUTS_VIEWS.find((view) => view === rawView) ?? 'all',
    sort: asSortKey(params.get('sort')),
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
    show: asSortKey(params.get('show')),
    gt1: params.get('min') === '1',
    loc: loc === 'pl' ? 'polish' : loc === 'foreign' ? 'foreign' : 'all',
    as: rawAs === 'map' ? 'map' : rawAs === 'chart' ? 'chart' : 'table',
    mshow: MAP_SHOW_KEYS.find((key) => key === params.get('mshow')) ?? null,
    mregion: mregion === 'world' ? 'world' : mregion === 'poland' ? 'poland' : 'europe',
  }
}

export function writeDebutsUi(params: URLSearchParams, state: DebutsUi) {
  if (state.view !== 'all') params.set('view', state.view)
  if (state.sort) params.set('sort', state.sort)
  if (state.sort && state.dir === 'asc') params.set('dir', 'asc')
  if (state.show) params.set('show', state.show)
  if (state.gt1) params.set('min', '1')
  // Polskie / Zagraniczne zostają w adresie także na wykresie (nie działają na nim, wracają z tabelą) — jak w Ogólnych.
  if (state.loc !== 'all') params.set('loc', state.loc === 'polish' ? 'pl' : 'foreign')
  if (state.as === 'map' && state.view === 'all') {
    params.set('as', 'map')
    if (state.mshow) params.set('mshow', state.mshow)
    if (state.mregion !== 'europe') params.set('mregion', state.mregion)
  }
  if (state.as === 'chart' && isChartView(state.view)) params.set('as', 'chart')
}

// ---------------------------------------------------------------------------
// Kolumny (stałe szerokości: kreski w belce i w wierszach stoją w tych samych miejscach)
// ---------------------------------------------------------------------------

type Column = KvHeadColumn & { key: StatKey; width: string }
type Section = { label?: string; columns: Column[] }

const COUNTRY_NOTE = 'kraj klubu w dniu debiutu; Pogoń Lwów przed wojną — klub polski'

// Grupy belki: (Kluby) · Debiutanci · Dorobek w kadrze — kreska między grupami jak między kolumnami.
function sectionsOf(view: DebutsView): Section[] {
  const period = isPeriodView(view)
  const grouped = view === 'countries' || period
  const clubs: Section[] = grouped
    ? [{
        columns: [{
          key: 'clubs',
          label: 'Kluby',
          title: period
            ? 'Kluby, z których debiutowali zawodnicy w tym roku / dekadzie (z uwzględnieniem „>1” i wyszukiwarki)'
            : 'Kluby z tego kraju na liście (z uwzględnieniem „>1” i wyszukiwarki)',
          width: '4.25rem',
          filters: 'applied',
        }],
      }]
    : []
  return [
    ...clubs,
    {
      label: 'Debiutanci',
      columns: [
        { key: 'debutants', label: 'Liczba', title: 'Zawodnicy, którzy zadebiutowali w reprezentacji Polski jako gracze klubu (klub z dnia debiutu; mecz debiutu w zakresie filtrów)', width: '4.25rem', filters: 'applied' },
        period
          ? { key: 'foreign', label: '% z zagranicy', title: `Odsetek debiutantów z klubów zagranicznych w tym roku / dekadzie (${COUNTRY_NOTE}). Przy zaznaczonym Polskie / Zagraniczne — „–”`, width: '6rem', filters: 'applied' }
          : { key: 'share', label: '% debiutantów', title: 'Odsetek wszystkich debiutantów z zakresu filtrów (bez przełączników Polskie / Zagraniczne i „>1” i bez wyszukiwarki)', width: '6.25rem', filters: 'applied' },
        { key: 'age', label: 'Średni wiek', title: 'Średni wiek w dniu debiutu, w latach (debiutanci ze znaną datą urodzenia)', width: '5.5rem', filters: 'applied' },
        { key: 'goals', label: 'Gole w debiucie', title: 'Gole strzelone w meczu debiutu (bez serii rzutów karnych)', width: '6.75rem', filters: 'applied' },
      ],
    },
    {
      label: 'Dorobek w kadrze',
      columns: [
        { key: 'caps', label: 'Mecze', title: 'Mecze debiutantów w reprezentacji — cała kariera w kadrze, także jako gracze innych klubów (bez filtrów)', width: '4.5rem', filters: 'applied' },
        { key: 'established', label: `${DEBUT_CAPS_THRESHOLD}+ meczów`, title: `Debiutanci, którzy rozegrali w reprezentacji co najmniej ${DEBUT_CAPS_THRESHOLD} meczów (cała kariera, bez filtrów)`, width: '5.5rem', filters: 'applied' },
      ],
    },
  ]
}

const MOBILE_COL = '4.25rem'
// Nazwa klubu: Wszystkie — 14rem (osiem kolumn mieści się na ekranie 1280 px); Wg krajów — 12rem, w latach i dekadach
// wiersz to rok, a kluby są w rozwinięciu — 11rem (jak w Ogólnych).
const nameMinOf = (view: DebutsView) => (view === 'all' ? 14 : view === 'countries' ? 12 : 11)

const PHONE_LABELS: Record<StatKey, string> = {
  clubs: 'Kluby',
  debutants: 'Debiutanci',
  share: '% debiut.',
  foreign: '% z zagr.',
  age: 'Śr. wiek',
  goals: 'Gole w deb.',
  caps: 'Mecze',
  established: `${DEBUT_CAPS_THRESHOLD}+ m.`,
}
// „Według” (telefon) i liczby nad rozwinięciem — pełne nazwy.
const SORT_LABELS: Record<StatKey | FirstKey, string> = {
  clubs: 'Kluby',
  debutants: 'Debiutanci',
  share: '% debiutantów',
  foreign: '% z zagranicy',
  age: 'Średni wiek',
  goals: 'Gole w debiucie',
  caps: 'Mecze w kadrze',
  established: `${DEBUT_CAPS_THRESHOLD}+ meczów w kadrze`,
  date: 'Data',
  cap: 'W debiucie',
  players: 'Reprezentanci',
}

// Pierwszy reprezentant: Lp | Klub | Data | Zawodnik | Mecz | W debiucie · Reprezentanci. Telefon: Lp | Klub | Data |
// kolumna zmienna (na start Zawodnik).
const FIRST_COLUMNS: ReadonlyArray<KvHeadColumn & { key: FirstKey; width: string }> = [
  { key: 'cap', label: 'W debiucie', title: '✓ — zawodnik zadebiutował w reprezentacji jako gracz klubu; „12. mecz” — był już reprezentantem (przeszedł do klubu), to jego 12. mecz w kadrze', width: '5.75rem', filters: 'applied' },
  { key: 'players', label: 'Reprezentanci', title: 'Reprezentanci Polski z występem jako gracze klubu — cała historia, bez filtrów', width: '6.75rem', filters: 'applied' },
]
// Telefon: krótka data („17.11.26”) i węższa kolumna zawodnika — nazwa klubu ma więcej miejsca.
const PHONE_FIRST_WIDTH = '6rem'
const FIRSTS_GRID = kvGridStyle(
  '2.25rem minmax(10rem,1fr) 6.5rem minmax(7.5rem,0.8fr) minmax(11rem,1fr) calc(5.75rem + 6.75rem + 1px)',
  `1.75rem minmax(0,1fr) 3.75rem ${PHONE_FIRST_WIDTH}`
)
// Najmniej 56rem — mieści się na ekranie 1280 px (jak Ogólne).
const FIRSTS_MIN_REM = Math.ceil(2.25 + 10 + 6.5 + 7.5 + 11 + 12.56 + 0.75 * 5 + 2)
const ROW_CLASS = `kv-row ${KV_RESPONSIVE_GRID} min-h-[42px] cursor-pointer items-center gap-x-1.5 px-2 py-1.5 md:gap-x-3 md:px-4`

// ---------------------------------------------------------------------------
// Liczby
// ---------------------------------------------------------------------------

const DEBUTANT_WORDS = ['debiutant', 'debiutanci', 'debiutantów'] as const
const OF_DEBUTANTS = ['debiutanta', 'debiutantów'] as const
const MATCH_WORDS = ['mecz', 'mecze', 'meczów'] as const
const GOAL_WORDS = ['gol', 'gole', 'goli'] as const
const opponentOf = (match: PublicMatch) => (match.polandSide === 1 ? match.awayTeamName : match.homeTeamName)

function namesList(names: readonly string[], limit = 8): string {
  if (names.length <= limit) return names.join(', ')
  const rest = names.length - limit
  return `${names.slice(0, limit).join(', ')} i ${rest} ${pluralPl(rest, 'inny', 'inni', 'innych')}`
}

// Liczby wiersza: statystyki debiutów, liczba klubów grupy (wiersz klubu — null, pusta komórka), % z zagranicy tylko
// w wierszu roku / dekady; debiuty — do dymków (nazwiska).
type Cells = { stats: DebutStats; clubs: number | null; foreignShown: boolean; debuts: readonly ClubDebut[] }
// % debiutantów — z debiutów w zakresie filtrów; % z zagranicy — „–” przy zaznaczonym Polskie / Zagraniczne.
type Ctx = { total: number; location: ClubLocation | null }

const rowCells = (row: ClubDebutRow): Cells => ({ stats: row.stats, clubs: null, foreignShown: false, debuts: row.debuts })

function cellValue(cells: Cells, key: StatKey, ctx: Ctx): number | null {
  const { stats } = cells
  switch (key) {
    case 'clubs': return cells.clubs
    case 'debutants': return stats.debutants
    case 'share': return ctx.total > 0 ? stats.debutants / ctx.total : null
    case 'foreign': return cells.foreignShown && !ctx.location ? debutForeignShare(stats) : null
    case 'age': return averageAgeDays(stats)
    case 'goals': return stats.goals
    case 'caps': return stats.caps
    case 'established': return stats.established
  }
}

// Bez wartości (wiek nieznany, „–”) — zawsze na końcu; równe — więcej debiutantów wyżej.
function compareCells(a: Cells, b: Cells, key: StatKey, dir: KvSortDir, ctx: Ctx): number {
  const va = cellValue(a, key, ctx)
  const vb = cellValue(b, key, ctx)
  if (va === null || vb === null) return va === vb ? b.stats.debutants - a.stats.debutants : va === null ? 1 : -1
  return (dir === 'desc' ? vb - va : va - vb) || b.stats.debutants - a.stats.debutants
}

function sortDebutRows(rows: ClubDebutRow[], key: StatKey, dir: KvSortDir, ctx: Ctx): ClubDebutRow[] {
  return rows.sort((a, b) => compareCells(rowCells(a), rowCells(b), key, dir, ctx) || POLISH_COLLATOR.compare(a.club.name, b.club.name))
}

function cellText(cells: Cells, key: StatKey, ctx: Ctx): string {
  if (key === 'clubs') return cells.clubs === null ? '' : formatNumber(cells.clubs)
  if (key === 'foreign' && !cells.foreignShown) return ''
  const value = cellValue(cells, key, ctx)
  if (value === null) return '–'
  if (key === 'foreign') return percentText(value)
  if (key === 'share') return shareText(value)
  if (key === 'age') return formatAgeYears(value)
  return formatNumber(value)
}

function cellTooltip(cells: Cells, key: StatKey, ctx: Ctx): string | undefined {
  const { stats, debuts } = cells
  switch (key) {
    case 'clubs': return undefined
    case 'debutants': return debuts.length > 0 ? `Debiutanci (od najnowszego): ${namesList(debuts.map((debut) => shortDisplayName(debut.player)))}` : undefined
    case 'share': return ctx.total > 0 ? `${formatNumber(stats.debutants)} z ${ofCountText(ctx.total, OF_DEBUTANTS)} w zakresie filtrów` : undefined
    case 'foreign':
      if (!cells.foreignShown || ctx.location) return undefined
      return `Z klubów zagranicznych: ${formatNumber(stats.foreign)} z ${ofCountText(stats.polish + stats.foreign, OF_DEBUTANTS)} (kraj klubu w dniu debiutu)`
    case 'age': {
      const average = averageAgeDays(stats)
      if (average === null) return undefined
      const aged = debuts.filter((debut) => debut.ageDays !== null).sort((a, b) => (a.ageDays ?? 0) - (b.ageDays ?? 0))
      const youngest = aged[0]
      const oldest = aged[aged.length - 1]
      return [
        `Średni wiek w dniu debiutu: ${formatAgeYears(average)} roku${stats.aged < stats.debutants ? ` (z ${ofCountText(stats.aged, OF_DEBUTANTS)} ze znaną datą urodzenia)` : ''}`,
        youngest && aged.length > 1 ? `Najmłodszy: ${shortDisplayName(youngest.player)} — ${formatAgeYears(youngest.ageDays)}, najstarszy: ${shortDisplayName(oldest.player)} — ${formatAgeYears(oldest.ageDays)}` : null,
      ].filter(Boolean).join('\n')
    }
    case 'goals': {
      const scorers = debuts.filter((debut) => debut.goals > 0).map((debut) => `${shortDisplayName(debut.player)}${debut.goals > 1 ? ` ${debut.goals}` : ''}`)
      return scorers.length > 0 ? `Gole w debiucie: ${namesList(scorers)}` : 'Nikt z tych debiutantów nie strzelił gola w debiucie'
    }
    case 'caps': {
      if (stats.debutants === 0) return undefined
      const top = [...debuts].sort((a, b) => b.caps - a.caps || newerDebutFirst(a, b)).slice(0, 5).map((debut) => `${shortDisplayName(debut.player)} ${debut.caps}`)
      return `Mecze w kadrze debiutantów (cała kariera): ${formatNumber(stats.caps)} — średnio ${(stats.caps / stats.debutants).toFixed(1).replace('.', ',')} na debiutanta\nNajwięcej: ${top.join(', ')}`
    }
    case 'established': {
      const names = debuts.filter((debut) => debut.caps >= DEBUT_CAPS_THRESHOLD).sort((a, b) => b.caps - a.caps).map((debut) => shortDisplayName(debut.player))
      return `${formatNumber(stats.established)} z ${ofCountText(stats.debutants, OF_DEBUTANTS)} rozegrało w kadrze co najmniej ${DEBUT_CAPS_THRESHOLD} meczów${names.length > 0 ? `: ${namesList(names)}` : ''}`
    }
  }
}

function clubMatches(club: PublicClub, query: string): boolean {
  return !query || club.searchNames.some((name) => normalizeText(name).includes(query))
}

const keepRow = (row: ClubDebutRow, query: string, gt1: boolean) => clubMatches(row.club, query) && (!gt1 || row.stats.debutants > 1)

// Pierwszy reprezentant: najnowszy wyżej.
function newerFirst(a: ClubFirst, b: ClubFirst): number {
  return b.first.match.date.localeCompare(a.first.match.date) || b.first.match.idx - a.first.match.idx
}

function capText(rep: ClubRepresentative): string {
  return rep.capNumber === 1 ? 'debiut' : `${rep.capNumber}. mecz`
}

function capTooltip(rep: ClubRepresentative): string {
  return rep.capNumber === 1
    ? 'Debiut w reprezentacji — pierwszy mecz w kadrze'
    : `Był już reprezentantem — to jego ${rep.capNumber}. mecz w kadrze, pierwszy jako gracz tego klubu`
}

// ---------------------------------------------------------------------------
// Widoki, formy, wykresy
// ---------------------------------------------------------------------------

const VIEW_OPTIONS: ReadonlyArray<{ key: DebutsView; label: string; title: string }> = [
  { key: 'all', label: 'Wszystkie', title: 'Kluby z debiutantami: ilu, jaki to odsetek wszystkich debiutantów, średni wiek, gole w debiucie i dorobek w kadrze; rozwinięcie — debiutanci klubu' },
  { key: 'countries', label: 'Wg krajów', title: 'Kraje klubów (obecny kraj miasta klubu) — po rozwinięciu kluby z tego kraju' },
  { key: 'years', label: 'Wg lat', title: 'Lata debiutów — po rozwinięciu kluby z debiutantami z tego roku (liczby klubu z tego roku)' },
  { key: 'decades', label: 'Wg dekad', title: 'Dekady debiutów — po rozwinięciu kluby z debiutantami z tej dekady (liczby klubu z tej dekady)' },
  {
    key: 'firsts',
    label: 'Pierwszy reprezentant',
    title: 'Kiedy z klubu zagrał pierwszy reprezentant Polski — pierwszy mecz jako gracz klubu (debiut albo kolejny mecz reprezentanta, który przeszedł do klubu); rozwinięcie — pierwsi reprezentanci po kolei',
  },
]
const VIEW_LABELS: Record<DebutsView, string> = { all: 'Wszystkie', countries: 'Wg krajów', years: 'Wg lat', decades: 'Wg dekad', firsts: 'Pierwszy reprezentant' }
const LOCATION_LABELS: Record<ClubLocation, string> = { polish: 'Polskie', foreign: 'Zagraniczne' }

const MAP_TITLE = 'kraje klubów debiutantów na mapie (Europa albo cały świat) albo kluby z Polski według województw; liczbę na mapie wybierasz w pasku „Na mapie”'
const PERIOD_CHART_TITLE = 'debiutanci z klubów polskich i zagranicznych w kolejnych latach / dekadach (kraj klubu w dniu debiutu)'
const FIRSTS_CHART_TITLE = 'nowe kluby w kadrze — rok, w którym zagrał pierwszy reprezentant z klubu (kluby polskie i zagraniczne)'
const MAP_SHOW_OPTIONS: ReadonlyArray<{ key: MapShow; label: string; title: string }> = [
  { key: 'clubs', label: 'Kluby', title: 'Liczba klubów z debiutantami z tego kraju' },
  { key: 'debutants', label: 'Debiutanci', title: 'Debiutanci z klubów z tego kraju' },
]

const ClubSplitChart = dynamic(() => import('@/components/clubs/ClubSplitChart'), { ssr: false, loading: () => <FormLoading text="Wczytywanie wykresu…" /> })

// ---------------------------------------------------------------------------
// Rozwinięcia
// ---------------------------------------------------------------------------

function GoalBadge({ goals }: { goals: number }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5 text-[13px] font-semibold tabular-nums text-[var(--kv-text-muted)]" data-tooltip={`Gole w debiucie: ${goals}`}>
      <GoalIcon className="h-3.5 w-3.5 shrink-0" aria-label="gol" />
      {goals > 1 ? goals : null}
    </span>
  )
}

const DATE_CHIP = 'kv-chip inline-flex w-fit items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums'

// Debiutant w rozwinięciu klubu: data, zawodnik (telefon: inicjał imienia), wiek w dniu debiutu, mecz (wynik i rywal),
// gol w debiucie, dorobek w kadrze (cała kariera). Telefon: data, zawodnik z golem i jedna liczba (wiek albo mecze).
function DebutLine({ debut, basePath, stat }: { debut: ClubDebut; basePath: string; stat: 'age' | 'caps' }) {
  const { player, match } = debut
  const age = ageOn(player.birth_date, match.date)
  const ageText = age ? formatAge(age) : '–'
  const caps = countText(debut.caps, MATCH_WORDS)
  return (
    <SmartPrefetchLink
      href={`${basePath}/${player.id}`}
      className="kv-row grid grid-cols-[6.5rem_minmax(0,1fr)_7rem_minmax(0,14rem)_2.25rem_9.5rem] items-center gap-3 py-2 pl-6 pr-4 text-[14px] max-md:grid-cols-[5.25rem_minmax(0,1fr)_auto] max-md:gap-2 max-md:px-2"
    >
      <span className={DATE_CHIP} data-tooltip={`Debiut: ${matchTooltip(match)}`}>{formatDate(match.date)}</span>
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="truncate font-semibold">
          <span className="md:hidden">{shortDisplayName(player)}</span>
          <span className="max-md:hidden">{displayName(player)}</span>
          {player.death_date ? <span className="ml-1 font-black text-[var(--kv-text-subtle)]">†</span> : null}
        </span>
        {debut.goals > 0 ? <span className="md:hidden"><GoalBadge goals={debut.goals} /></span> : null}
      </span>
      <span className="text-right tabular-nums text-[var(--kv-text-muted)] max-md:hidden" data-tooltip="Wiek w dniu debiutu">{ageText}</span>
      <span className="flex min-w-0 items-center gap-2 max-md:hidden">
        <span className="shrink-0"><ScoreWithFlags match={match} /></span>
        <span className="truncate text-[var(--kv-text-muted)]" data-tooltip={matchTooltip(match)}>{opponentOf(match)}</span>
      </span>
      <span className="flex justify-center max-md:hidden">{debut.goals > 0 ? <GoalBadge goals={debut.goals} /> : null}</span>
      <span className="text-right tabular-nums text-[var(--kv-text-muted)] max-md:hidden" data-tooltip="Dorobek w reprezentacji — cała kariera, także jako gracz innych klubów">
        {caps} · {countText(debut.careerGoals, GOAL_WORDS)}
      </span>
      <span className="text-right font-semibold tabular-nums text-[var(--kv-text)] md:hidden" data-tooltip={stat === 'caps' ? 'Mecze w kadrze (cała kariera)' : 'Wiek w dniu debiutu'}>
        {stat === 'caps' ? caps : ageText}
      </span>
    </SmartPrefetchLink>
  )
}

// Reprezentant w rozwinięciu Pierwszego reprezentanta: kolejność, data, zawodnik, który to był jego mecz w kadrze,
// mecz (wynik i rywal; tylko komputer).
function FirstLine({ rep, index, basePath }: { rep: ClubRepresentative; index: number; basePath: string }) {
  const { player, match } = rep
  return (
    <SmartPrefetchLink
      href={`${basePath}/${player.id}`}
      className="kv-row grid grid-cols-[1.75rem_6.5rem_minmax(0,1fr)_5.75rem_minmax(0,14rem)] items-center gap-3 py-2 pl-6 pr-4 text-[14px] max-md:grid-cols-[1.25rem_5.25rem_minmax(0,1fr)_auto] max-md:gap-2 max-md:px-2"
    >
      <span className="text-right text-[13px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{index + 1}.</span>
      <span className={DATE_CHIP} data-tooltip={matchTooltip(match)}>{formatDate(match.date)}</span>
      <span className="truncate font-semibold">
        <span className="md:hidden">{shortDisplayName(player)}</span>
        <span className="max-md:hidden">{displayName(player)}</span>
        {player.death_date ? <span className="ml-1 font-black text-[var(--kv-text-subtle)]">†</span> : null}
      </span>
      <span className={`text-right tabular-nums ${rep.capNumber === 1 ? 'font-semibold text-[var(--kv-green-bright)]' : 'text-[var(--kv-text-muted)]'}`} data-tooltip={capTooltip(rep)}>
        {capText(rep)}
      </span>
      <span className="flex min-w-0 items-center gap-2 max-md:hidden">
        <span className="shrink-0"><ScoreWithFlags match={match} /></span>
        <span className="truncate text-[var(--kv-text-muted)]" data-tooltip={matchTooltip(match)}>{opponentOf(match)}</span>
      </span>
    </SmartPrefetchLink>
  )
}

// ---------------------------------------------------------------------------
// Zakładka
// ---------------------------------------------------------------------------

type DebutsStats = [KvStatsItem, KvStatsItem, KvStatsItem]
type CellsOf<G> = { group: G; cells: Cells }

type DebutsTabProps = {
  active: boolean
  data: ClubsModeData | null
  status: ClubsDataStatus
  // Maska filtrów karty (mecz debiutu / pierwszy mecz w zakresie).
  allowed: Uint8Array
  // Szukaj (znormalizowane): nazwa klubu, także dawna.
  query: string
  state: DebutsUi
  onChange: (patch: Partial<DebutsUi>, push?: boolean) => void
  decades: boolean
  // Lata turniejów — znaczniki pod osią wykresów Wg lat.
  marks: TournamentMarks | null
  filtersActive: boolean
  // Strony zawodników.
  basePath: string
  resetKey: string
}

export function useClubDebutsTab({
  active,
  data,
  status,
  allowed,
  query,
  state,
  onChange,
  decades,
  marks,
  filtersActive,
  basePath,
  resetKey,
}: DebutsTabProps): { stats: DebutsStats; label: string; isDefault: boolean; content: ReactNode; decadesReason: string | undefined; decadesMeaning: string } {
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set())
  const [openRow, setOpenRow] = useState<string | null>(null)
  // Pierwszy reprezentant z kliknięcia wykresu: tylko kluby z tego roku (stan tylko na stronie).
  const [listFocus, setListFocus] = useState<number | null>(null)
  const [page, setPage] = useState({ key: resetKey, count: KV_PAGE_SIZE })
  const visibleCount = page.key === resetKey ? page.count : KV_PAGE_SIZE

  const view = state.view
  const periodView = isPeriodView(view)
  const firstsView = view === 'firsts'
  const unit = view === 'decades' ? 'decade' : 'year'
  const presentation: KvPresentation = state.as === 'map' && view === 'all' ? 'map' : state.as === 'chart' && isChartView(view) ? 'chart' : 'table'
  const mapOn = presentation === 'map'
  const chartOn = presentation === 'chart'
  const location: ClubLocation | null = chartOn || state.loc === 'all' ? null : state.loc
  const gt1 = state.gt1
  const toggleOn = gt1 || location !== null

  // --- Dane ---

  const allDebuts = useMemo(() => (active && data ? buildClubDebuts(data.players, data.clubs) : []), [active, data])
  const allFirsts = useMemo(() => (active && data ? buildClubFirsts(data.players, data.clubs) : []), [active, data])
  // Debiuty w zakresie filtrów (z nich % debiutantów) i po przełączniku Polskie / Zagraniczne.
  const inRange = useMemo(() => allDebuts.filter((debut) => allowed[debut.match.idx] === 1), [allDebuts, allowed])
  const visibleDebuts = useMemo(() => (location ? inRange.filter((debut) => debut.location === location) : inRange), [inRange, location])
  const ctx = useMemo<Ctx>(() => ({ total: inRange.length, location }), [inRange.length, location])
  const listRows = useMemo(() => buildDebutRows(visibleDebuts).filter((row) => keepRow(row, query, gt1)), [visibleDebuts, query, gt1])

  // --- Sortowanie ---

  const sections = sectionsOf(view)
  const columns = sections.flatMap((section) => section.columns)
  const sortKeys: readonly SortKey[] = firstsView ? ['date', 'cap', 'players'] : periodView ? ['period', ...columns.map((column) => column.key)] : columns.map((column) => column.key)
  const defaultSort: SortKey = firstsView ? 'date' : periodView ? 'period' : 'debutants'
  const requestedSort = state.sort && sortKeys.includes(state.sort) ? state.sort : null
  const sortKey: SortKey = requestedSort ?? defaultSort
  const sortDir: KvSortDir = requestedSort ? state.dir : 'desc'
  const statKey: StatKey = isStatKey(sortKey) ? sortKey : 'debutants'
  // Telefon: kolumna stała (Debiutanci; Pierwszy reprezentant — Data) i zmienna (na start Średni wiek / Zawodnik).
  const fixedKey: SortKey = firstsView ? 'date' : 'debutants'
  const defaultVariable: SortKey | 'player' = firstsView ? 'player' : 'age'
  const variableKey: SortKey | 'player' = sortKey !== fixedKey && sortKey !== 'period'
    ? sortKey
    : state.show && sortKeys.includes(state.show) && state.show !== fixedKey && state.show !== 'period' ? state.show : defaultVariable
  const phoneStat: StatKey = isStatKey(variableKey) ? variableKey : 'age'
  const mobileKeys: StatKey[] = ['debutants', phoneStat]

  // --- Wiersze ---

  const clubRows = useMemo(() => (view === 'all' ? sortDebutRows([...listRows], statKey, sortDir, ctx) : []), [view, listRows, statKey, sortDir, ctx])

  // „Bez klubu” zawsze na końcu — to nie kraj.
  const countryGroups = useMemo<Array<CellsOf<DebutCountryGroup>>>(() => {
    if (view !== 'countries' && !mapOn) return []
    return groupDebutsByCountry(listRows)
      .map((group) => {
        const rows = sortDebutRows([...group.rows], statKey, sortDir, ctx)
        return { group: { ...group, rows }, cells: { stats: group.stats, clubs: rows.length, foreignShown: false, debuts: rows.flatMap((row) => row.debuts) } }
      })
      .sort((a, b) =>
        Number(a.group.key === NO_CLUB_GROUP) - Number(b.group.key === NO_CLUB_GROUP)
        || compareCells(a.cells, b.cells, statKey, sortDir, ctx)
        || POLISH_COLLATOR.compare(a.group.name, b.group.name))
  }, [view, mapOn, listRows, statKey, sortDir, ctx])

  const periodGroups = useMemo<Array<CellsOf<DebutPeriodGroup>>>(() => {
    if (!periodView) return []
    const result: Array<CellsOf<DebutPeriodGroup>> = []
    for (const group of groupDebutsByPeriod(visibleDebuts, unit)) {
      const narrowed = narrowDebutPeriod(group, (row) => keepRow(row, query, gt1))
      if (!narrowed) continue
      const rows = sortDebutRows([...narrowed.rows], statKey, sortDir, ctx)
      result.push({ group: { ...narrowed, rows }, cells: { stats: narrowed.stats, clubs: rows.length, foreignShown: true, debuts: rows.flatMap((row) => row.debuts) } })
    }
    return result.sort((a, b) =>
      (sortKey === 'period' ? (sortDir === 'desc' ? b.group.start - a.group.start : a.group.start - b.group.start) : compareCells(a.cells, b.cells, statKey, sortDir, ctx))
      || b.group.start - a.group.start)
  }, [periodView, visibleDebuts, unit, query, gt1, sortKey, statKey, sortDir, ctx])

  // Pierwszy reprezentant: pierwszy mecz w zakresie filtrów, Polskie / Zagraniczne (kraj klubu w tym meczu), szukaj,
  // „>1” — więcej niż jeden reprezentant.
  const firstsInScope = useMemo(
    () => (firstsView
      ? allFirsts.filter((entry) => allowed[entry.first.match.idx] === 1 && (!location || entry.location === location) && clubMatches(entry.club, query) && (!gt1 || entry.players > 1))
      : []),
    [firstsView, allFirsts, allowed, location, query, gt1]
  )
  const firstRows = useMemo(() => {
    const base = listFocus !== null ? firstsInScope.filter((entry) => entry.first.match.year === listFocus) : firstsInScope
    const factor = sortDir === 'desc' ? 1 : -1
    const value = (entry: ClubFirst) => (sortKey === 'cap' ? entry.first.capNumber : sortKey === 'players' ? entry.players : 0)
    return [...base].sort((a, b) =>
      factor * (value(b) - value(a))
      || (sortKey === 'date' ? factor * newerFirst(a, b) : newerFirst(a, b))
      || POLISH_COLLATOR.compare(a.club.name, b.club.name))
  }, [firstsInScope, listFocus, sortKey, sortDir])

  // --- Dekady: klub — dekada, w której z klubu zadebiutowało najwięcej reprezentantów (wszystkie debiuty, bez filtrów) ---

  const clubMeaning = kvPersonDecades('z klubu zadebiutowało najwięcej reprezentantów')
  const decadesReason = kvDecadesReason(presentation) ?? (view === 'countries' ? kvDecadesRowsReason('kraje klubów') : undefined)
  const decadesMeaning = firstsView
    ? 'dekada pierwszego meczu reprezentanta z klubu'
    : periodView ? `${view === 'years' ? 'dekada roku wiersza' : 'dekada wiersza'}; kluby w rozwinięciu — ${clubMeaning}` : clubMeaning
  const decadesOn = decades && !decadesReason
  const clubDecades = useMemo(() => {
    const result = new Map<string, number>()
    if (!decadesOn) return result
    const years = new Map<string, number[]>()
    for (const debut of allDebuts) {
      const list = years.get(debut.club.id)
      if (list) list.push(debut.match.year)
      else years.set(debut.club.id, [debut.match.year])
    }
    for (const [clubId, list] of years) {
      const decade = careerDecade(list)
      if (decade !== null) result.set(clubId, decade)
    }
    return result
  }, [decadesOn, allDebuts])

  // --- Ramka ---

  const stats = useMemo<DebutsStats>(() => {
    if (firstsView) {
      const polish = firstsInScope.filter((entry) => entry.location === 'polish').length
      const foreign = firstsInScope.filter((entry) => entry.location === 'foreign').length
      return [
        { value: formatNumber(firstsInScope.length), label: 'Kluby', title: 'Kluby, których pierwszy reprezentant Polski zagrał w zakresie filtrów (pierwszy mecz zawodnika jako gracza klubu)', filters: 'applied' },
        { value: formatNumber(polish), label: 'Polskie', title: 'Kluby polskie w dniu pierwszego meczu (Pogoń Lwów przed wojną — klub polski)', filters: 'applied' },
        { value: formatNumber(foreign), label: 'Zagraniczne', title: 'Kluby zagraniczne w dniu pierwszego meczu', filters: 'applied' },
      ]
    }
    const sum = sumDebutStats(listRows)
    const share = debutForeignShare(sum)
    return [
      { value: formatNumber(sum.debutants), label: 'Debiutanci', title: 'Debiutanci w reprezentacji Polski — mecz debiutu w zakresie filtrów (z uwzględnieniem przełączników i wyszukiwarki)', filters: 'applied' },
      { value: formatNumber(listRows.length), label: 'Kluby', title: 'Kluby, z których debiutowali zawodnicy (klub z dnia debiutu)', filters: 'applied' },
      {
        value: share === null ? '–' : `${formatNumber(sum.foreign)} · ${percentText(share)}`,
        label: 'Z zagranicy',
        title: `Debiutanci z klubów zagranicznych (kraj klubu w dniu debiutu): ${formatNumber(sum.foreign)} z ${ofCountText(sum.polish + sum.foreign, OF_DEBUTANTS)}`,
        filters: 'applied',
      },
    ]
  }, [firstsView, firstsInScope, listRows])

  // --- Mapa (Wszystkie): kraje klubów z listy, Polska — województwa ---

  const mapShow: MapShow = state.mshow ?? 'clubs'
  const mapMetric: WorldMapMetric = { label: mapShow === 'debutants' ? 'Debiutanci' : 'Kluby', format: formatNumber, integer: true }
  const polandMapOn = mapOn && state.mregion === 'poland'
  const worldFrame: WorldMapFrame = state.mregion === 'world' ? 'world' : 'europe'
  const mapRegions = useMemo<MapRegion[]>(() => {
    if (!mapOn) return []
    const regionOf = (key: string, name: string, fifa: string | null, rows: readonly ClubDebutRow[], note?: string): MapRegion => {
      const sum = sumDebutStats(rows)
      const average = averageAgeDays(sum)
      const ordered = [...rows].sort((a, b) => b.stats.debutants - a.stats.debutants || POLISH_COLLATOR.compare(a.club.name, b.club.name))
      const clubList: MapRow[] = ordered.map((row) => {
        const rowAge = averageAgeDays(row.stats)
        return {
          key: row.key,
          name: row.club.name,
          href: `/clubs/${row.club.id}`,
          sub: `${formatYearRange(row.first.year, row.last.year)}${rowAge === null ? '' : ` · średni wiek ${formatAgeYears(rowAge)}`}`,
          values: [formatNumber(row.stats.debutants), formatNumber(row.stats.established)] as const,
          children: row.debuts.map((debut) => ({
            key: debut.player.id,
            name: displayName(debut.player),
            href: `${basePath}/${debut.player.id}`,
            detail: `debiut ${debut.match.year} · ${countText(debut.caps, MATCH_WORDS)} w kadrze`,
          })),
        }
      })
      const debutList: MapRow[] = rows
        .flatMap((row) => row.debuts)
        .sort(newerDebutFirst)
        .map((debut) => {
          const age = ageOn(debut.player.birth_date, debut.match.date)
          return {
            key: debut.player.id,
            name: displayName(debut.player),
            href: `${basePath}/${debut.player.id}`,
            sub: `${debut.nameThen}${age ? ` · ${formatAge(age)}` : ''}`,
            values: [String(debut.match.year), formatNumber(debut.caps)] as const,
          }
        })
      return {
        key,
        name,
        fifa,
        note,
        value: mapShow === 'debutants' ? sum.debutants : rows.length,
        summary: `${countText(rows.length, CLUB_WORDS)} · ${countText(sum.debutants, DEBUTANT_WORDS)}${average === null ? '' : ` · średni wiek ${formatAgeYears(average)}`}`,
        names: ordered.slice(0, 3).map((row) => row.club.name),
        tiles: [
          ['Kluby', formatNumber(rows.length), null],
          ['Debiutanci', formatNumber(sum.debutants), null],
          ['Średni wiek', average === null ? '–' : formatAgeYears(average), null],
        ],
        rows: clubList,
        lists: [
          { key: 'clubs', label: 'Kluby', header: ['Klub', 'Debiutanci', `${DEBUT_CAPS_THRESHOLD}+ meczów`] as const, rows: clubList },
          { key: 'debutants', label: 'Debiutanci', header: ['Zawodnik', 'Debiut', 'Mecze'] as const, rows: debutList },
        ],
      }
    }
    if (polandMapOn) {
      // Kluby z dzisiejszej Polski według województw miasta klubu; kluby z dawnych polskich miast są na mapie świata.
      const byVoivodeship = new Map<string, { name: string; rows: ClubDebutRow[] }>()
      for (const row of listRows) {
        if (row.club.fifa !== 'POL') continue
        const name = row.club.voivodeship
        const key = name ? name.toLocaleLowerCase('pl') : 'none'
        const group = byVoivodeship.get(key) ?? { name: name ?? 'Bez województwa', rows: [] }
        group.rows.push(row)
        byVoivodeship.set(key, group)
      }
      return [...byVoivodeship.entries()].map(([key, group]) => regionOf(key, group.name, null, group.rows))
    }
    return countryGroups.map(({ group }) => regionOf(group.key, group.name, group.fifa, group.rows, otherCountriesText(group.otherCountryClubs, 3, 'w dniu debiutu')))
  }, [mapOn, polandMapOn, listRows, countryGroups, mapShow, basePath])

  // --- Wykresy ---

  const periodChart = useMemo<ClubSplitChartGroup[]>(() => (chartOn && periodView
    ? periodGroups.map(({ group, cells }) => ({
        start: group.start,
        polish: group.stats.polish,
        foreign: group.stats.foreign,
        other: group.stats.debutants - group.stats.polish - group.stats.foreign,
        names: [...cells.debuts].sort((a, b) => b.caps - a.caps || newerDebutFirst(a, b)).map((debut) => `${shortDisplayName(debut.player)} ${debut.caps}`),
      }))
    : []), [chartOn, periodView, periodGroups])

  const firstsChart = useMemo<ClubSplitChartGroup[]>(() => {
    if (!chartOn || !firstsView) return []
    const byYear = new Map<number, ClubFirst[]>()
    for (const entry of firstsInScope) {
      const list = byYear.get(entry.first.match.year)
      if (list) list.push(entry)
      else byYear.set(entry.first.match.year, [entry])
    }
    return [...byYear.entries()].map(([year, list]) => ({
      start: year,
      polish: list.filter((entry) => entry.location === 'polish').length,
      foreign: list.filter((entry) => entry.location === 'foreign').length,
      other: list.filter((entry) => entry.location === null).length,
      names: [...list].sort((a, b) => b.players - a.players || POLISH_COLLATOR.compare(a.club.name, b.club.name)).map((entry) => entry.club.name),
    }))
  }, [chartOn, firstsView, firstsInScope])

  // -------------------------------------------------------------------------
  // Zmiany stanu
  // -------------------------------------------------------------------------

  function change(patch: Partial<DebutsUi>, push = false) {
    onChange(patch, push)
  }

  // Dwa stany: nowa kolumna = malejąco, kolejne kliknięcia = odwrócenie; stan domyślny nie trafia do adresu.
  function changeSort(key: SortKey) {
    const nextDir: KvSortDir = sortKey !== key ? 'desc' : sortDir === 'desc' ? 'asc' : 'desc'
    // Sortowanie po kolumnie stałej albo roku: kolumna zmienna zostaje przy tym, co pokazywała.
    const show = (key === fixedKey || key === 'period') && variableKey !== defaultVariable && variableKey !== 'player' ? variableKey : null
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

  // Kliknięcie słupka (Wg lat / Wg dekad): tabela z rozwiniętym rokiem / dekadą, przewinięta do niej.
  function openFromChart(key: string) {
    setOpenGroups((previous) => new Set(previous).add(key))
    change({ as: 'table' }, true)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.querySelector(`[data-group="${key}"]`)?.scrollIntoView({ block: 'center' })
    }))
  }

  // -------------------------------------------------------------------------
  // Tabele: wspólne części
  // -------------------------------------------------------------------------

  const NAME_MIN = nameMinOf(view)
  const columnsWidth = columns.reduce((sum, column) => sum + Number.parseFloat(column.width), 0)
  // Lp | Klub (okres) | liczby. Telefon: Lp | Klub | Debiutanci | kolumna zmienna.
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
        {cellText(cells, key, ctx)}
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

  // Belka: grupy (Kluby) · Debiutanci · Dorobek w kadrze; telefon — Debiutanci i kolumna zmienna.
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

  function renderTable(header: ReactNode, rows: ReactNode, remaining: number, grid: CSSProperties = gridStyle, min = minRem) {
    return (
      <>
        {decadesOn ? <KvDecadeLegend meaning={decadesMeaning} /> : null}
        <div className="kv-table-scroll kv-table-compact">
          <div className="md:min-w-[var(--kv-table-min)]" style={{ '--kv-table-min': `${min}rem` } as CSSProperties}>
            <div className="kv-table-clip rounded-xl">
              <div className={`kv-bar kv-sticky-head ${KV_RESPONSIVE_GRID} ${KV_HEAD_HEIGHT} items-end gap-x-1.5 rounded-t-xl pb-2 pl-2 pr-2 md:gap-x-3 md:pl-3 md:pr-4`} style={grid}>
                {header}
              </div>
              <div className="overflow-hidden rounded-b-xl border-x border-b border-[var(--kv-bar-border)]">{rows}</div>
            </div>
            <KvShowMore remaining={remaining} onClick={() => setPage({ key: resetKey, count: visibleCount + KV_PAGE_SIZE })} />
          </div>
        </div>
      </>
    )
  }

  function mobileSort() {
    const options: KvMobileSortOption<SortKey>[] = sortKeys.map((key) => ({
      key,
      label: key === 'period' ? (view === 'decades' ? 'Dekada' : 'Rok') : SORT_LABELS[key],
      order: key === 'period' || key === 'date' ? KV_ORDER_DATE : undefined,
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

  // Rozwinięcie klubu: debiutanci od najnowszego; nad nimi na telefonie okres, dawne nazwy i liczby z kolumn, których
  // nie ma w wierszu.
  function renderDebutsExpansion(row: ClubDebutRow) {
    const cells = rowCells(row)
    const hidden: Array<readonly [string, ReactNode]> = [
      ['Okres', formatYearRange(row.first.year, row.last.year)],
      ...(row.formerNameYears.length > 0 ? [['Dawne nazwy', row.formerNameYears.map((entry) => entry.name).join(', ')] as const] : []),
      ...columns
        .filter((column) => !mobileKeys.includes(column.key) && cellText(cells, column.key, ctx) !== '')
        .map((column) => [SORT_LABELS[column.key], cellText(cells, column.key, ctx)] as const),
    ]
    return (
      <KvExpansion
        items={row.debuts}
        itemKey={(debut) => debut.player.id}
        renderItem={(debut) => <DebutLine debut={debut} basePath={basePath} stat={phoneStat === 'caps' || phoneStat === 'established' ? 'caps' : 'age'} />}
        summary={<PhoneSummary items={hidden} />}
        footer={<KvExpansionLink href={`/clubs/${row.club.id}`}>Strona klubu</KvExpansionLink>}
        emptyText="Brak debiutantów pasujących do filtrów."
      />
    )
  }

  function clubRow(row: ClubDebutRow, index: number, key: string, nested = false) {
    const open = openRow === key
    const showPeriod = !(nested && view === 'years')
    return (
      <Fragment key={key}>
        <div
          role="button"
          tabIndex={0}
          aria-expanded={open}
          onClick={() => toggleRow(key)}
          onKeyDown={keyboardToggle(() => toggleRow(key))}
          className={`${ROW_CLASS} ${nested ? 'md:pl-8' : ''}`}
          style={gridStyle}
          {...kvDecadeAttr(decadesOn, clubDecades.get(row.club.id))}
        >
          <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{nested ? '' : index + 1}</span>
          <ClubNameCell
            club={row.club}
            tooltip={clubPlaceTooltip(row.club, row.otherCountries, 'W dniu debiutu')}
            formerNames={row.formerNameYears}
            formerTitle="Dawne nazwy w dniach debiutów"
            period={showPeriod
              ? { text: formatYearRange(row.first.year, row.last.year), title: `${row.first.idx === row.last.idx ? 'Debiut' : 'Debiuty'} zawodników klubu (wg filtrów):\n${datesText(row.first, row.last)}` }
              : null}
            open={open}
          />
          {valueCells(rowCells(row))}
        </div>
        {open ? renderDebutsExpansion(row) : null}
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

  function renderAll() {
    if (clubRows.length === 0) return <KvPanelMessage>Brak debiutów pasujących do filtrów.</KvPanelMessage>
    const visible = clubRows.slice(0, visibleCount)
    return (
      <>
        {mobileSort()}
        {renderTable(renderHeader(<KvHeadCount count={clubRows.length} words={CLUB_WORDS} />), visible.map((row, index) => clubRow(row, index, row.key)), clubRows.length - visible.length)}
      </>
    )
  }

  function renderCountries() {
    if (countryGroups.length === 0) return <KvPanelMessage>Brak debiutów pasujących do filtrów.</KvPanelMessage>
    const rows = countryGroups.map(({ group, cells }, index) =>
      groupRow(
        `country:${group.key}`,
        index,
        <>
          {group.key === NO_CLUB_GROUP
            ? <span className="h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px]" aria-hidden />
            : <CountryFlag fifaCode={group.fifa} countryName={group.name} glossy className="h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px]" />}
          <span className="truncate text-[16px] font-bold" data-tooltip={otherCountriesText(group.otherCountryClubs, 8, 'w dniu debiutu')}>{group.name}</span>
          <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip={`Debiuty zawodników klubów z tego kraju (wg filtrów):\n${datesText(group.first, group.last)}`}>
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
    if (periodGroups.length === 0) return <KvPanelMessage>Brak debiutów pasujących do filtrów.</KvPanelMessage>
    const periodColumn: KvHeadColumn = view === 'decades'
      ? { key: 'period', label: 'Dekada', title: 'Dekada debiutów — w dekadzie kluby z debiutantami z tych lat. Kolejność: ▼ od najnowszej, ▲ od najstarszej', filters: 'applied' }
      : { key: 'period', label: 'Rok', title: 'Rok debiutów — w roku kluby z debiutantami z tego roku. Kolejność: ▼ od najnowszego, ▲ od najstarszego', filters: 'applied' }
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

  // --- Pierwszy reprezentant ---

  function renderFirstsExpansion(entry: ClubFirst) {
    const { first } = entry
    const shown = entry.earliest.length
    const heading = entry.players === 1
      ? 'Jedyny reprezentant Polski z klubu'
      : entry.players <= CLUB_FIRSTS_SHOWN
        ? `Reprezentanci Polski z klubu po kolei — wszyscy (${entry.players})`
        : `Pierwszych ${shown} z ${formatNumber(entry.players)} reprezentantów Polski z klubu`
    const hidden: Array<readonly [string, ReactNode]> = [
      ['Mecz', `${opponentOf(first.match)}${first.match.finalScore ? ` ${first.match.finalScore}` : ''}`],
      ...(variableKey === 'cap' ? [] : [['W debiucie', first.capNumber === 1 ? '✓' : capText(first)] as const]),
      ...(variableKey === 'players' ? [] : [['Reprezentanci', formatNumber(entry.players)] as const]),
      ...(variableKey === 'player' ? [] : [['Zawodnik', shortDisplayName(first.player)] as const]),
    ]
    return (
      <KvExpansion
        items={entry.earliest}
        itemKey={(rep) => rep.player.id}
        renderItem={(rep) => <FirstLine rep={rep} index={entry.earliest.indexOf(rep)} basePath={basePath} />}
        summary={
          <>
            <PhoneSummary items={hidden} />
            <div className="kv-row px-3 pb-1 pt-2.5 text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)] md:px-4">{heading}</div>
          </>
        }
        footer={<KvExpansionLink href={`/clubs/${entry.club.id}`}>Strona klubu</KvExpansionLink>}
      />
    )
  }

  function firstPhoneCell(entry: ClubFirst) {
    const { first } = entry
    if (variableKey === 'cap') return <span data-tooltip={capTooltip(first)}>{first.capNumber === 1 ? '✓' : capText(first)}</span>
    if (variableKey === 'players') return <span data-tooltip="Reprezentanci Polski z klubu (cała historia)">{formatNumber(entry.players)}</span>
    return (
      <span className="block truncate text-[14px]" data-tooltip={`${displayName(first.player)}${entry.sameMatch.length > 0 ? ` (w tym meczu także: ${entry.sameMatch.map(displayName).join(', ')})` : ''}`}>
        {shortDisplayName(first.player)}
        {entry.sameMatch.length > 0 ? <span className="text-[var(--kv-text-muted)]"> +{entry.sameMatch.length}</span> : null}
      </span>
    )
  }

  function firstRow(entry: ClubFirst, index: number) {
    const key = `first:${entry.key}`
    const open = openRow === key
    const { first } = entry
    const year = first.match.year
    const formerNames = entry.nameThen !== entry.club.name ? [{ name: entry.nameThen, fromYear: year, toYear: year }] : []
    const otherCountries = entry.countryThen.name && entry.countryThen.name !== entry.club.countryName ? [{ name: entry.countryThen.name, fromYear: year, toYear: year }] : []
    return (
      <Fragment key={key}>
        <div
          role="button"
          tabIndex={0}
          aria-expanded={open}
          onClick={() => toggleRow(key)}
          onKeyDown={keyboardToggle(() => toggleRow(key))}
          className={ROW_CLASS}
          style={FIRSTS_GRID}
          {...kvDecadeAttr(decadesOn, decadeOfYear(year))}
        >
          <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{index + 1}</span>
          <ClubNameCell club={entry.club} tooltip={clubPlaceTooltip(entry.club, otherCountries, 'W dniu meczu')} formerNames={formerNames} formerTitle="Nazwa w dniu tego meczu" period={null} open={open} />
          <span className="kv-chip inline-flex w-fit items-center rounded-md px-1 py-0.5 text-[12px] font-semibold tabular-nums md:px-2" data-tooltip={matchTooltip(first.match)}>
            <span className="md:hidden">{shortDate(first.match.date)}</span>
            <span className="max-md:hidden">{formatDate(first.match.date)}</span>
          </span>
          <span className="flex min-w-0 items-center gap-1.5 max-md:hidden">
            <SmartPrefetchLink href={`${basePath}/${first.player.id}`} onClick={(event) => event.stopPropagation()} className="truncate text-[15px] font-semibold hover:text-[var(--kv-green-bright)]">
              {displayName(first.player)}
            </SmartPrefetchLink>
            {entry.sameMatch.length > 0 ? (
              <span className="shrink-0 text-[13px] font-semibold text-[var(--kv-text-muted)]" data-tooltip={`W tym meczu jako gracze klubu zagrali także: ${entry.sameMatch.map(displayName).join(', ')}`}>
                +{entry.sameMatch.length}
              </span>
            ) : null}
          </span>
          <span className="flex min-w-0 items-center gap-2 max-md:hidden">
            <span className="shrink-0"><ScoreWithFlags match={first.match} /></span>
            <span className="truncate text-[14px] text-[var(--kv-text-muted)]" data-tooltip={matchTooltip(first.match)}>{opponentOf(first.match)}</span>
          </span>
          <div className="flex max-md:hidden">
            <span
              className={`shrink-0 text-center text-[16px] tabular-nums ${sortKey === 'cap' ? 'font-bold' : 'font-semibold'} ${first.capNumber === 1 ? 'text-[var(--kv-green-bright)]' : sortKey === 'cap' ? 'text-[var(--kv-text)]' : 'text-[var(--kv-text-muted)]'}`}
              style={{ width: FIRST_COLUMNS[0].width }}
              data-tooltip={capTooltip(first)}
            >
              {first.capNumber === 1 ? '✓' : capText(first)}
            </span>
            <KvDivider className="h-5 self-center" />
            <span
              className={`shrink-0 text-center text-[17px] tabular-nums ${sortKey === 'players' ? 'font-bold text-[var(--kv-text)]' : 'font-semibold text-[var(--kv-text-muted)]'}`}
              style={{ width: FIRST_COLUMNS[1].width }}
              data-tooltip="Reprezentanci Polski z występem jako gracze klubu (cała historia, bez filtrów)"
            >
              {formatNumber(entry.players)}
            </span>
          </div>
          <span className="min-w-0 text-center text-[15px] font-semibold tabular-nums md:hidden">{firstPhoneCell(entry)}</span>
        </div>
        {open ? renderFirstsExpansion(entry) : null}
      </Fragment>
    )
  }

  function renderFirsts() {
    if (firstsInScope.length === 0) return <KvPanelMessage>Brak klubów pasujących do filtrów.</KvPanelMessage>
    const visible = firstRows.slice(0, visibleCount)
    const phoneColumn: KvHeadColumn = variableKey === 'cap' || variableKey === 'players'
      ? { ...FIRST_COLUMNS[variableKey === 'cap' ? 0 : 1], label: variableKey === 'cap' ? 'W debiucie' : 'Repr.', width: PHONE_FIRST_WIDTH }
      : { key: 'player', label: 'Zawodnik', title: 'Pierwszy reprezentant Polski z klubu (inicjał imienia; „+1” — jeszcze ktoś z klubu w tym meczu). Kolumnę zmieniasz w „Według”', width: PHONE_FIRST_WIDTH, sortable: false }
    const header = (
      <>
        <span />
        <KvHeadCount count={firstRows.length} words={CLUB_WORDS} />
        <KvHeadGroup
          columns={[{ key: 'date', label: 'Data', title: 'Data pierwszego meczu reprezentanta Polski jako gracza klubu. Kolejność: ▼ od najnowszego, ▲ od najstarszego', filters: 'applied' }]}
          activeKey={sortKey}
          dir={sortDir}
          onSort={headSort}
          className="justify-self-start"
        />
        <KvHeadGroup
          columns={[{ key: 'player', label: 'Zawodnik', title: 'Pierwszy reprezentant Polski z klubu (przy kilku w tym samym meczu — „+1”)', sortable: false }]}
          activeKey={sortKey}
          dir={sortDir}
          onSort={headSort}
          className="justify-self-start max-md:hidden"
        />
        <KvHeadGroup
          columns={[{ key: 'match', label: 'Mecz', title: 'Ten mecz: wynik (ramka: zielona — zwycięstwo Polski, czerwona — porażka) i rywal', sortable: false }]}
          activeKey={sortKey}
          dir={sortDir}
          onSort={headSort}
          className="justify-self-start max-md:hidden"
        />
        <KvHeadGroup columns={[...FIRST_COLUMNS]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={[phoneColumn]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="md:hidden" sortHint />
      </>
    )
    // Z kliknięcia wykresu — pasek nad klubami z przyciskiem powrotu do całej listy.
    const focusBar = listFocus !== null ? (
      <div key="focus" className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--kv-row-border)] py-2 pl-3 pr-2 text-[14px] md:pl-4" style={{ backgroundColor: 'var(--kv-row-bg)' }}>
        <span className="text-[var(--kv-text-muted)]">
          Z wykresu: <span className="font-semibold text-[var(--kv-text)]">nowe kluby w {listFocus} r.</span> — {formatNumber(firstRows.length)} z {formatNumber(firstsInScope.length)}
        </span>
        <button type="button" onClick={() => setListFocus(null)} className="kv-chip rounded-md px-2 py-0.5 text-[13px] font-semibold">
          Pokaż wszystkie
        </button>
      </div>
    ) : null
    return (
      <>
        {mobileSort()}
        {renderTable(header, [focusBar, ...visible.map((entry, index) => firstRow(entry, index))], firstRows.length - visible.length, FIRSTS_GRID, FIRSTS_MIN_REM)}
      </>
    )
  }

  // --- Mapa i wykresy ---

  function renderMap() {
    if (listRows.length === 0) return <KvPanelMessage>Brak debiutów pasujących do filtrów.</KvPanelMessage>
    const extraFrames = [{ key: 'poland', label: 'Polska' }]
    if (polandMapOn) {
      return (
        <KvPolandMap
          key="poland"
          regions={mapRegions}
          metric={mapMetric}
          title="Klub z Polski"
          subtitle="dzisiejsze województwa — kluby z dawnych polskich miast (np. Lwowa) są na mapie świata"
          listTitle="Województwa"
          regionWords={VOIVODESHIP_WORDS}
          rowHeader={['Klub', 'Debiutanci', `${DEBUT_CAPS_THRESHOLD}+ meczów`]}
          listName="lista klubów"
          offMapTitle="Kluby bez województwa w danych"
          offMapNote="Miasto klubu nie ma jeszcze przypisanego województwa — liczone osobno"
          ariaLabel="Mapa województw — kluby z Polski, z których debiutowali reprezentanci"
          frames={
            <KvMapFrameSwitch
              options={[{ key: 'europe', label: 'Europa' }, { key: 'world', label: 'Świat' }, ...extraFrames]}
              active="poland"
              onChange={(key) => change({ mregion: key === 'world' ? 'world' : key === 'poland' ? 'poland' : 'europe' })}
            />
          }
        />
      )
    }
    return (
      <KvWorldMap
        regions={mapRegions}
        metric={mapMetric}
        frame={worldFrame}
        onFrameChange={(mregion) => change({ mregion })}
        extraFrames={extraFrames}
        onExtraFrame={() => change({ mregion: 'poland' })}
        title="Kraj klubu"
        listTitle="Kraje"
        regionWords={COUNTRY_WORDS}
        rowHeader={['Klub', 'Debiutanci', `${DEBUT_CAPS_THRESHOLD}+ meczów`]}
        listName="lista klubów"
        offMapTitle="Kraje, których nie ma na dzisiejszej mapie"
        offMapNote="Kraj klubu bez kształtu na dzisiejszej mapie"
        emptyNote={filtersActive ? 'Brak debiutantów z klubów z tego kraju w zakresie filtrów' : 'Brak debiutantów z klubów z tego kraju'}
        ariaLabel="Mapa krajów klubów debiutantów"
      />
    )
  }

  function renderChart() {
    if (firstsView) {
      if (firstsChart.length === 0) return <KvPanelMessage>Brak klubów pasujących do filtrów.</KvPanelMessage>
      return (
        <ClubSplitChart
          grouping="year"
          groups={firstsChart}
          title="Nowe kluby w kadrze"
          labels={{ polish: 'Kluby polskie', foreign: 'Kluby zagraniczne' }}
          words={CLUB_WORDS}
          namesLabel="Kluby"
          selectWhat="kluby z tego roku"
          onSelect={(year) => {
            setListFocus(year)
            setOpenRow(null)
            change({ as: 'table' }, true)
          }}
          marks={marks}
        />
      )
    }
    if (periodChart.length === 0) return <KvPanelMessage>Brak debiutów pasujących do filtrów.</KvPanelMessage>
    return (
      <ClubSplitChart
        grouping={unit}
        groups={periodChart}
        title="Debiutanci z klubów polskich i zagranicznych"
        labels={{ polish: 'Z klubów polskich', foreign: 'Z klubów zagranicznych' }}
        words={DEBUTANT_WORDS}
        namesLabel="Najwięcej meczów w kadrze"
        selectWhat={unit === 'year' ? 'debiutantów z tego roku' : 'debiutantów z tej dekady'}
        onSelect={(start) => openFromChart(`${unit}:${start}`)}
        marks={unit === 'year' ? marks : null}
      />
    )
  }

  function renderBody() {
    if (!data) return <KvPanelMessage>{status === 'error' ? 'Nie udało się wczytać danych. Odśwież stronę.' : 'Wczytywanie debiutów…'}</KvPanelMessage>
    if (mapOn) return renderMap()
    if (chartOn) return renderChart()
    if (firstsView) return renderFirsts()
    if (view === 'countries') return renderCountries()
    if (periodView) return renderPeriods()
    return renderAll()
  }

  // -------------------------------------------------------------------------
  // Paski
  // -------------------------------------------------------------------------

  const firstsNote = firstsView ? ' kraj klubu w dniu pierwszego meczu reprezentanta z klubu' : ' kraj klubu w dniu debiutu'
  // Polskie / Zagraniczne wykluczają się nawzajem i nie ma ich na wykresie — wykres pokazuje obie grupy.
  const toggles = [
    ...(!chartOn
      ? [
          {
            key: 'polish',
            label: 'Polskie',
            title: `Tylko kluby polskie —${firstsNote} (np. Pogoń Lwów przed wojną). Łączy się z każdym wyborem w „Pokaż”.`,
            active: location === 'polish',
            onToggle: () => change({ loc: location === 'polish' ? 'all' : 'polish' }),
          },
          {
            key: 'foreign',
            label: 'Zagraniczne',
            title: `Tylko kluby zagraniczne —${firstsNote}. Łączy się z każdym wyborem w „Pokaż”.`,
            active: location === 'foreign',
            onToggle: () => change({ loc: location === 'foreign' ? 'all' : 'foreign' }),
          },
        ]
      : []),
    {
      key: 'gt1',
      label: '>1',
      title: firstsView
        ? 'Tylko kluby z więcej niż jednym reprezentantem Polski (cała historia, bez filtrów). Łączy się z każdym wyborem w „Pokaż”.'
        : 'Tylko kluby z więcej niż jednym debiutantem (z uwzględnieniem filtrów; w widokach Wg lat / Wg dekad — w danym roku / dekadzie). Łączy się z każdym wyborem w „Pokaż”.',
      active: gt1,
      onToggle: () => change({ gt1: !gt1 }),
    },
  ]

  const presentationOptions = view === 'all'
    ? [{ key: 'map' as const, title: MAP_TITLE }]
    : periodView
      ? [{ key: 'chart' as const, title: PERIOD_CHART_TITLE }]
      : firstsView ? [{ key: 'chart' as const, title: FIRSTS_CHART_TITLE }] : []

  const viewBar = (
    <KvViewBar<DebutsView>
      ariaLabel="Pokaż — debiuty w klubach"
      active={view}
      onChange={(next) => {
        if (next === view) return
        setOpenGroups(new Set())
        setOpenRow(null)
        setListFocus(null)
        // Nowy widok zaczyna się od tabeli (zasada serwisu).
        change({ view: next, sort: null, dir: 'desc', show: null, as: 'table', mshow: null })
      }}
      options={VIEW_OPTIONS}
      toggles={toggles}
      presentation={presentationOptions.length > 0 ? (
        <KvPresentationSwitch
          active={presentation}
          options={presentationOptions}
          onChange={(next) => {
            if (next === 'chart') setListFocus(null)
            change({ as: next === 'map' ? 'map' : next === 'chart' ? 'chart' : 'table', mshow: null })
          }}
        />
      ) : undefined}
    />
  )
  const mapBar = mapOn ? (
    <KvViewBar<MapShow> label="Na mapie" ariaLabel="Pokaż na mapie" active={mapShow} onChange={(key) => change({ mshow: key })} options={MAP_SHOW_OPTIONS} />
  ) : null
  // Druga belka „Na wykresie” — wykres pokazuje jedną rzecz: jeden zapalony przycisk z jej nazwą (§18).
  const chartBar = !chartOn ? null : firstsView ? (
    <KvChartNameBar label="Nowe kluby w kadrze" title="Kluby polskie i zagraniczne według roku, w którym zagrał pierwszy reprezentant z klubu" />
  ) : (
    <KvChartNameBar label="Debiutanci" title={`Debiutanci z klubów polskich i zagranicznych w ${unit === 'decade' ? 'kolejnych dekadach' : 'kolejnych latach'} (kraj klubu w dniu debiutu)`} />
  )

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
        {mapBar}
        {chartBar}
        {renderBody()}
      </>
    ) : null,
  }
}
