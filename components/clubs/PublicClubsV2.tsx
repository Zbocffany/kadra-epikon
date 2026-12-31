'use client'

// Karta Kluby (Kadra V2) na wspólnym szkielecie KvCardLayout — według wzoru kart Piłkarze, Trenerzy i Sędziowie (przebudowa
// 2026-12-23, decyzja użytkownika: „Na razie zrób Ogólne wg Twojej propozycji”). Przełącznik pod tytułem: Polska (kluby
// reprezentantów Polski) / Rywale (kluby zawodników rywali). Klub z dnia meczu (zbiór player-clubs), występy, gole
// i asysty z faktów piłkarzy (te same co na karcie Piłkarze).
// Zakładka Ogólne:
// - kolumny Zawodnicy · Mecze · % meczów (2026-12-27) · Występy · Gole · Asysty (na start ▼ Występy); przy nazwie — flaga kraju klubu (obecny kraj
//   miasta), ikona dawnych nazw (nazwy z latami w dymku) i okres w nawiasie (lata meczów z zawodnikiem klubu, wg
//   filtrów; tylko komputer);
// - telefon: „Według” + kolumna stała Zawodnicy + zmienna (na start Występy);
// - pasek „Pokaż”: Wszystkie / Wg krajów (kraj klubu) / Wg konfederacji (2026-12-27; dzisiejsza konfederacja kraju klubu)
//   / Wg lat / Wg dekad (w roku — kluby z występami z tego roku, liczby z tego roku); przełączniki „>1” (kluby z więcej
//   niż jednym zawodnikiem), Polska — Polskie / Zagraniczne (kraj klubu w dniu meczu: Pogoń Lwów w 1921 r. to klub
//   polski; wykluczają się nawzajem), Rywale — Polskie (zawodnicy rywali z polskich klubów, 2026-12-27);
// - rozwinięcie wiersza — zawodnicy klubu z występami, golami, asystami i latami gry w kadrze jako gracze klubu;
// - formy (ikonki, na start zawsze tabela): Wszystkie → mapa (kraje klubów: Europa na start, Świat; Polska — województwa,
//   2026-12-27), Polska → Wszystkie → wykres „Kluby polskie a zagraniczne” i Jedenastka klubu, Polska → Wg lat / Wg dekad
//   → wykres udziału występów w klubach zagranicznych.
// Zakładka Skład (2026-12-27) — z ilu klubów i krajów składa się drużyna w meczu: ClubSquadTab (stan, widoki, tabele,
// wykresy); tu — wspólne filtry, szukaj, Polska / Rywale i przełączanie zakładek (widok o tej samej nazwie zostaje).
// Zakładka Debiuty (2026-12-27, tylko Polska) — z których klubów debiutowali reprezentanci i pierwszy reprezentant
// z klubu: ClubDebutsTab; w trybie Rywale zakładki nie ma (przełączenie na Rywali z Debiutów otwiera Ogólne).
// Zakładka Zawodnicy (2026-12-27, tylko Polska) — ścieżka klubowa reprezentantów w kadrze: ClubPlayersTab; szukaj — klub
// albo nazwisko; w trybie Rywale zakładki nie ma (jak Debiuty).
// Zakładka Wiek (2026-12-27, Polska i Rywale) — wiek zawodników w dniu meczu według klubu: ClubAgeTab; przełączenie
// Polska / Rywale zostaje na zakładce.
// „Konfederacja rywala” działa jak na każdej karcie — rywal Polski w meczu.

import { Fragment, useEffect, useMemo, useState } from 'react'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import dynamic from 'next/dynamic'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import CountryFlag from '@/components/CountryFlag'
import ClockIcon from '@/components/icons/ClockIcon'
import { YellowCardIcon } from '@/components/icons'
import { LineupIcon, PeopleIcon, PersonIcon, ShirtIcon } from '@/components/kadra-v2/KadraV2Icons'
import { KvDivider, type KvStatsItem, type KvTab } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvCardLayout, KvModeSwitch, KvPanelMessage, KvShowMore, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
import { KvElevenLoading, KvElevenShortcut, KvExpandChevron, KvExpansion, KvExpansionActions, KvExpansionLink, kvGroupRowClass, kvOrderExpansion, kvScrollToEleven } from '@/components/kadra-v2/KadraV2Expand'
import type { KvElevenGroup, KvElevenGroups } from '@/components/kadra-v2/KvBestEleven'
import { KvMapFrameSwitch, type MapRegion, type MapRow } from '@/components/kadra-v2/KvMapRegions'
import type { VersusGroup, VersusValue } from '@/components/people/CoachesVersusChart'
import { kvPresentationLabel, KvPresentationSwitch, type KvPresentation } from '@/components/kadra-v2/KadraV2Presentation'
import type { WorldMapFrame, WorldMapMetric } from '@/components/kadra-v2/KvWorldMap'
import { activeFilterChips, KvClearFiltersButton, KvFilterSearch, MatchFiltersPanel, type VenueLevel } from '@/components/kadra-v2/KadraV2Filters'
import { KvDecadeLegend, KvDecadesToggle, kvDecadeAttr, kvDecadesReason, kvDecadesRowsReason, kvPersonDecades, useKvDecades } from '@/components/kadra-v2/KadraV2Decades'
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
import type { ClubsForeignChartGroup } from '@/components/clubs/ClubsForeignChart'
import {
  CLUB_WORDS,
  ClubNameCell,
  clubPlaceTooltip,
  COUNTRY_WORDS,
  datesText,
  FormLoading,
  KvPolandMap,
  KvWorldMap,
  otherCountriesText,
  percentText,
  shareText,
  VOIVODESHIP_WORDS,
} from '@/components/clubs/clubParts'
import { DEFAULT_SQUAD_UI, parseSquadUi, SQUAD_VIEWS, useClubSquadTab, writeSquadUi, type SquadUi, type SquadView } from '@/components/clubs/ClubSquadTab'
import { DEBUTS_VIEWS, DEFAULT_DEBUTS_UI, parseDebutsUi, useClubDebutsTab, writeDebutsUi, type DebutsUi, type DebutsView } from '@/components/clubs/ClubDebutsTab'
import { DEFAULT_PLAYERS_UI, parsePlayersUi, PLAYERS_VIEWS, useClubPlayersTab, writePlayersUi, type PlayersUi, type PlayersView } from '@/components/clubs/ClubPlayersTab'
import { AGE_VIEWS, DEFAULT_AGE_UI, parseAgeUi, useClubAgeTab, writeAgeUi, type AgeUi, type AgeView } from '@/components/clubs/ClubAgeTab'
import { CARDS_VIEWS, DEFAULT_CARDS_UI, parseCardsUi, useClubCardsTab, writeCardsUi, type CardsUi, type CardsView } from '@/components/clubs/ClubCardsTab'
import { UNKNOWN_CLUB_ID } from '@/lib/constants/pseudoClub'
import {
  allowedMatches,
  buildMatchFilterOptions,
  cascadeVenueSelection,
  countActiveMatchFilters,
  EMPTY_MATCH_FILTERS,
  readMatchFilters,
  writeMatchFilters,
  FEDERATION_OPTIONS,
  type MatchFilterState,
  type Perspective,
} from '@/lib/public/filters/matchFilters'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import { buildMatchNumbers } from '@/lib/public/matches/numbers'
import { decadeStartForYear } from '@/lib/public/matches/periods'
import { tournamentYears } from '@/lib/public/matches/tournaments'
import { buildBestEleven } from '@/lib/public/players/bestEleven'
import type { PublicPlayer } from '@/lib/public/players/players'
import { displayName, POLISH_COLLATOR, shortDisplayName } from '@/lib/public/people'
import { careerDecade, decadeOfYear } from '@/lib/public/decades'
import { formatNumber, formatYearRange, normalizeText, pluralPl } from '@/lib/public/format'
import { SMOOTH_LABEL, smoothToggleTitle } from '@/lib/public/smoothing'
import {
  buildClubRows,
  clubAppearanceYears,
  clubLocationTotals,
  foreignShare,
  groupClubsByCountry,
  groupClubsByFederation,
  groupClubsByPeriod,
  matchShare,
  narrowClubPeriodGroup,
  NO_CLUB_GROUP,
  sumClubStats,
  type ClubCountryGroup,
  type ClubFederationGroup,
  type ClubLocationTotals,
  type ClubLocation,
  type ClubPeriodGroup,
  type ClubPlayerEntry,
  type ClubRow,
  type ClubStats,
  type PlayerClubs,
} from '@/lib/public/clubs/clubs'

// ---------------------------------------------------------------------------
// Typy i stan w URL
// ---------------------------------------------------------------------------

export type ClubsMode = 'poland' | 'rivals'
type Tab = 'general' | 'squad' | 'debuts' | 'players' | 'age' | 'cards'
type View = 'all' | 'countries' | 'federations' | 'years' | 'decades'
// Próg „>1” — kluby z więcej niż jednym zawodnikiem (w widokach Wg lat / Wg dekad — w danym okresie).
type MinPlayers = 'all' | 'gt1'
// Polskie / Zagraniczne (Polska; Rywale — tylko Polskie): kraj klubu w dniu meczu.
type Location = 'all' | ClubLocation
// share — % meczów: mecze z zawodnikiem klubu z meczów zestawu (lista; w roku / dekadzie — z meczów tego okresu).
// clubs — liczba klubów grupy, foreign — % występów w klubach zagranicznych (Polska → Wg lat / Wg dekad); tylko widoki
// grupujące, osobne sortowalne kolumny zamiast dopisków w wierszu (decyzja użytkownika 2026-12-27).
type StatKey = 'clubs' | 'players' | 'matches' | 'share' | 'appearances' | 'foreign' | 'goals' | 'assists'
// period — rok / dekada (tylko widoki Wg lat / Wg dekad; przycisk nad nazwą).
type SortKey = 'period' | StatKey
// Mapa świata (Wszystkie): miara „Na mapie”.
type MapShow = 'clubs' | 'players' | 'appearances' | 'goals'
// Ujęcie mapy: Europa / Świat (mapa świata) albo Polska (mapa województw — kluby z dzisiejszej Polski).
type MapFrame = WorldMapFrame | 'poland'

const VIEWS: readonly View[] = ['all', 'countries', 'federations', 'years', 'decades']
const STAT_KEYS: readonly StatKey[] = ['clubs', 'players', 'matches', 'share', 'appearances', 'foreign', 'goals', 'assists']
const SORT_KEYS: readonly SortKey[] = ['period', ...STAT_KEYS]
const MAP_SHOW_KEYS: readonly MapShow[] = ['clubs', 'players', 'appearances', 'goals']
const CLUBS_PATH = '/clubs'
const DEFAULT_STAT: StatKey = 'appearances'
// Telefon: kolumna stała Zawodnicy + zmienna (na start Występy).
const FIXED_KEY: StatKey = 'players'
const PHONE_VARIABLE: StatKey = 'appearances'

function isPeriodView(view: View): view is 'years' | 'decades' {
  return view === 'years' || view === 'decades'
}

// Filtry meczów (comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp) — wspólne dla kart V2.
type UiState = MatchFilterState & {
  mode: ClubsMode
  tab: Tab
  view: View
  q: string
  sort: SortKey | null
  dir: KvSortDir
  // Telefon: statystyka w kolumnie zmiennej, gdy „Według” wskazuje kolumnę stałą albo rok (ostatnio wybrana).
  show: StatKey | null
  minPlayers: MinPlayers
  loc: Location
  // Forma: tabela, mapa (Wszystkie), wykres (Polska → Wszystkie: polskie a zagraniczne; Wg lat / Wg dekad: udział
  // zagranicy) albo Jedenastka (Polska → Wszystkie); miara mapy i ujęcie; klub Jedenastki (id klubu).
  as: 'table' | 'chart' | 'map' | 'eleven'
  mshow: MapShow | null
  mregion: MapFrame
  eg: string | null
  // ☑ Wygładź na wykresie Polska → Wg lat (udział zagranicy; copilot-instructions §28).
  smooth: boolean
  // Zakładka Skład — własny stan (te same nazwy parametrów; w adresie tylko aktywna zakładka).
  squad: SquadUi
  // Zakładki Debiuty i Zawodnicy (tylko Polska) — własny stan.
  debuts: DebutsUi
  players: PlayersUi
  // Zakładki Wiek i Kartki (Polska i Rywale) — własny stan.
  age: AgeUi
  cards: CardsUi
}

function parseUiState(search: string): UiState {
  const params = new URLSearchParams(search)
  const rawSort = params.get('sort')
  const rawAs = params.get('as')
  const mode: ClubsMode = params.get('clubMode') === 'rivals' ? 'rivals' : 'poland'
  if (params.get('tab') === 'squad') {
    return { ...readMatchFilters(params), ...GENERAL_DEFAULTS, mode, tab: 'squad', q: params.get('q') ?? '', squad: parseSquadUi(params), debuts: DEFAULT_DEBUTS_UI, players: DEFAULT_PLAYERS_UI, age: DEFAULT_AGE_UI, cards: DEFAULT_CARDS_UI }
  }
  if (params.get('tab') === 'age') {
    return { ...readMatchFilters(params), ...GENERAL_DEFAULTS, mode, tab: 'age', q: params.get('q') ?? '', squad: DEFAULT_SQUAD_UI, debuts: DEFAULT_DEBUTS_UI, players: DEFAULT_PLAYERS_UI, age: parseAgeUi(params), cards: DEFAULT_CARDS_UI }
  }
  if (params.get('tab') === 'cards') {
    return { ...readMatchFilters(params), ...GENERAL_DEFAULTS, mode, tab: 'cards', q: params.get('q') ?? '', squad: DEFAULT_SQUAD_UI, debuts: DEFAULT_DEBUTS_UI, players: DEFAULT_PLAYERS_UI, age: DEFAULT_AGE_UI, cards: parseCardsUi(params) }
  }
  // Debiuty i Zawodnicy tylko w trybie Polska — adres z Rywalami otwiera Ogólne.
  if (params.get('tab') === 'debuts' && mode === 'poland') {
    return { ...readMatchFilters(params), ...GENERAL_DEFAULTS, mode, tab: 'debuts', q: params.get('q') ?? '', squad: DEFAULT_SQUAD_UI, debuts: parseDebutsUi(params), players: DEFAULT_PLAYERS_UI, age: DEFAULT_AGE_UI, cards: DEFAULT_CARDS_UI }
  }
  if (params.get('tab') === 'players' && mode === 'poland') {
    return { ...readMatchFilters(params), ...GENERAL_DEFAULTS, mode, tab: 'players', q: params.get('q') ?? '', squad: DEFAULT_SQUAD_UI, debuts: DEFAULT_DEBUTS_UI, players: parsePlayersUi(params), age: DEFAULT_AGE_UI, cards: DEFAULT_CARDS_UI }
  }
  return {
    ...readMatchFilters(params),
    mode,
    tab: 'general',
    view: VIEWS.find((view) => view === params.get('view')) ?? 'all',
    q: params.get('q') ?? '',
    sort: rawSort && (SORT_KEYS as readonly string[]).includes(rawSort) ? (rawSort as SortKey) : null,
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
    show: STAT_KEYS.find((key) => key === params.get('show')) ?? null,
    minPlayers: params.get('min') === '1' ? 'gt1' : 'all',
    loc: params.get('loc') === 'pl' ? 'polish' : params.get('loc') === 'foreign' ? 'foreign' : 'all',
    as: rawAs === 'map' ? 'map' : rawAs === 'chart' ? 'chart' : rawAs === 'eleven' ? 'eleven' : 'table',
    mshow: MAP_SHOW_KEYS.find((key) => key === params.get('mshow')) ?? null,
    mregion: params.get('mregion') === 'world' ? 'world' : params.get('mregion') === 'poland' ? 'poland' : 'europe',
    eg: params.get('eg'),
    smooth: params.get('smooth') === '1',
    squad: DEFAULT_SQUAD_UI,
    debuts: DEFAULT_DEBUTS_UI,
    players: DEFAULT_PLAYERS_UI,
    age: DEFAULT_AGE_UI,
    cards: DEFAULT_CARDS_UI,
  }
}

// Stan Ogólnych na start (zakładka Skład — w adresie tylko jej stan).
const GENERAL_DEFAULTS = {
  view: 'all',
  sort: null,
  dir: 'desc',
  show: null,
  minPlayers: 'all',
  loc: 'all',
  as: 'table',
  mshow: null,
  mregion: 'europe',
  eg: null,
  smooth: false,
} as const satisfies Partial<UiState>

function buildSearch(state: UiState): string {
  const params = new URLSearchParams()
  if (state.mode === 'rivals') params.set('clubMode', 'rivals')
  if (state.tab === 'squad') {
    params.set('tab', 'squad')
    if (state.q.trim()) params.set('q', state.q.trim())
    writeMatchFilters(params, state)
    writeSquadUi(params, state.squad)
    const search = params.toString()
    return `?${search}`
  }
  if (state.tab === 'debuts' && state.mode === 'poland') {
    params.set('tab', 'debuts')
    if (state.q.trim()) params.set('q', state.q.trim())
    writeMatchFilters(params, state)
    writeDebutsUi(params, state.debuts)
    return `?${params.toString()}`
  }
  if (state.tab === 'players' && state.mode === 'poland') {
    params.set('tab', 'players')
    if (state.q.trim()) params.set('q', state.q.trim())
    writeMatchFilters(params, state)
    writePlayersUi(params, state.players)
    return `?${params.toString()}`
  }
  if (state.tab === 'age') {
    params.set('tab', 'age')
    if (state.q.trim()) params.set('q', state.q.trim())
    writeMatchFilters(params, state)
    writeAgeUi(params, state.age)
    return `?${params.toString()}`
  }
  if (state.tab === 'cards') {
    params.set('tab', 'cards')
    if (state.q.trim()) params.set('q', state.q.trim())
    writeMatchFilters(params, state)
    writeCardsUi(params, state.cards)
    return `?${params.toString()}`
  }
  if (state.view !== 'all') params.set('view', state.view)
  if (state.q.trim()) params.set('q', state.q.trim())
  writeMatchFilters(params, state)
  if (state.sort) {
    params.set('sort', state.sort)
    params.set('dir', state.dir)
  }
  if (state.show) params.set('show', state.show)
  if (state.minPlayers !== 'all') params.set('min', '1')
  if (state.loc !== 'all') params.set('loc', state.loc === 'polish' ? 'pl' : 'foreign')
  if (state.as !== 'table') {
    params.set('as', state.as)
    if (state.as === 'map') {
      if (state.mshow) params.set('mshow', state.mshow)
      if (state.mregion !== 'europe') params.set('mregion', state.mregion)
    }
    if (state.as === 'eleven' && state.eg) params.set('eg', state.eg)
    if (state.as === 'chart' && state.smooth && state.view === 'years' && state.mode === 'poland') params.set('smooth', '1')
  }
  const search = params.toString()
  return search ? `?${search}` : ''
}

// ---------------------------------------------------------------------------
// Kolumny (stałe szerokości: kreski w nagłówku i w wierszach stoją w tych samych miejscach)
// ---------------------------------------------------------------------------

type ClubColumn = KvHeadColumn & { key: StatKey; width: string }

// Widoki grupujące (kraje, konfederacje, lata, dekady) — pierwsza kolumna Kluby; Polska → Wg lat / Wg dekad — za
// Występami % z zagranicy.
function columnsOf(mode: ClubsMode, view: View): ClubColumn[] {
  const who = mode === 'poland' ? 'Reprezentanci Polski' : 'Zawodnicy rywali Polski'
  const grouped = view !== 'all'
  const foreign = mode === 'poland' && isPeriodView(view)
  return [
    ...(grouped
      ? [{ key: 'clubs' as const, label: 'Kluby', title: isPeriodView(view) ? 'Kluby z występami w tym roku / dekadzie (z uwzględnieniem „>1” i wyszukiwarki)' : 'Kluby z tej grupy na liście (z uwzględnieniem „>1” i wyszukiwarki)', width: '4.25rem', filters: 'applied' as const }]
      : []),
    { key: 'players', label: 'Zawodnicy', title: `${who} z klubu — z co najmniej jednym występem (klub z dnia meczu)`, width: '5.25rem', filters: 'applied' },
    { key: 'matches', label: 'Mecze', title: 'Mecze, w których zagrał co najmniej jeden zawodnik klubu', width: '4.5rem', filters: 'applied' },
    { key: 'share', label: '% meczów', title: 'Odsetek meczów, w których zagrał co najmniej jeden zawodnik klubu — z meczów z zakresu filtrów (w roku / dekadzie — z meczów tego roku / dekady)', width: '4.75rem', filters: 'applied' },
    { key: 'appearances', label: 'Występy', title: 'Występy zawodników klubu — zawodnik z trzema meczami to trzy występy', width: '5rem', filters: 'applied' },
    ...(foreign
      ? [{ key: 'foreign' as const, label: '% z zagranicy', title: 'Odsetek występów w klubach zagranicznych w tym roku / dekadzie (kraj klubu w dniu meczu; Pogoń Lwów przed wojną — klub polski). Przy zaznaczonym Polskie / Zagraniczne — „–”', width: '6rem', filters: 'applied' as const }]
      : []),
    { key: 'goals', label: 'Gole', title: 'Gole zawodników klubu (bez serii rzutów karnych)', width: '4rem', filters: 'applied' },
    { key: 'assists', label: 'Asysty', title: 'Asysty zawodników klubu', width: '4.5rem', filters: 'applied' },
  ]
}

const rem = (width: string) => Number.parseFloat(width)
const MOBILE_COL = '4.25rem'
// Nazwa klubu: najmniej 16rem; w latach i dekadach wiersz to rok, a kluby są w rozwinięciu — 11rem, żeby osiem kolumn
// mieściło się na ekranie 1280 px jak w innych kartach (dłuższe nazwy klubów się skracają).
const nameMinOf = (view: View) => (isPeriodView(view) ? 11 : 16)

// Telefon: „Według” — pełne nazwy i opis kolejności słowami (liczby: „najwięcej / najmniej”).
const SORT_LABELS: Record<StatKey, string> = {
  clubs: 'Kluby',
  players: 'Zawodnicy',
  matches: 'Mecze',
  share: '% meczów',
  appearances: 'Występy',
  foreign: '% z zagranicy',
  goals: 'Gole',
  assists: 'Asysty',
}

const FEDERATION_WORDS = ['konfederacja', 'konfederacje', 'konfederacji'] as const
const CLUB_MAP_TITLE = 'kraje klubów na mapie (Europa albo cały świat) albo kluby z Polski według województw; liczbę na mapie wybierasz w pasku „Na mapie”'
const CLUB_CHART_TITLE = 'udział występów w klubach zagranicznych w kolejnych latach / dekadach (kraj klubu w dniu meczu)'
const VERSUS_CHART_TITLE = 'kluby polskie a zagraniczne — występy, gole i średnie na występ obu grup obok siebie (kraj klubu w dniu meczu)'
const ELEVEN_TITLE = 'najczęściej grający zawodnicy klubu w reprezentacji, w najczęstszej formacji — klub po klubie (przełącznik nad boiskiem)'
const ELEVEN_WORDS = {
  prevLabel: 'Poprzedni klub',
  nextLabel: 'Następny klub',
  placeholder: 'Wpisz klub…',
  goalsOf: 'zawodników klubu',
  goalsTitle: 'gole zawodników klubu (w meczach jako gracze klubu)',
  matchesTitle: 'mecze z zawodnikiem klubu',
}
const MAP_SHOW_OPTIONS: ReadonlyArray<{ key: MapShow; label: string; title: string }> = [
  { key: 'clubs', label: 'Kluby', title: 'Liczba klubów z listy z tego kraju' },
  { key: 'players', label: 'Zawodnicy', title: 'Zawodnicy klubów z tego kraju (bez powtórzeń)' },
  { key: 'appearances', label: 'Występy', title: 'Występy zawodników klubów z tego kraju' },
  { key: 'goals', label: 'Gole', title: 'Gole zawodników klubów z tego kraju' },
]

// Wykresy — kod pobierany dopiero po wybraniu formy (mapy — clubParts).
const ClubsForeignChart = dynamic(() => import('@/components/clubs/ClubsForeignChart'), {
  ssr: false,
  loading: () => <FormLoading text="Wczytywanie wykresu…" />,
})
const VersusChart = dynamic(() => import('@/components/people/CoachesVersusChart'), {
  ssr: false,
  loading: () => <FormLoading text="Wczytywanie wykresu…" />,
})
const KvBestEleven = dynamic(() => import('@/components/kadra-v2/KvBestEleven').then((module) => module.KvBestEleven), { ssr: false, loading: KvElevenLoading })

// ---------------------------------------------------------------------------
// Pomocnicze
// ---------------------------------------------------------------------------

// Liczby wiersza: statystyki, mecze zestawu (% meczów: cała lista albo rok / dekada wiersza), liczba klubów grupy
// i udział zagranicy roku / dekady. Wiersz klubu — bez dwóch ostatnich (puste komórki).
type ForeignCell = { share: number | null; polish: number; foreign: number; foreignClubs: number }
type RowCells = { stats: ClubStats; total: number; clubs: number | null; foreign: ForeignCell | null }

function clubCells(row: ClubRow, total: number): RowCells {
  return { stats: row.stats, total, clubs: null, foreign: null }
}

function statValue(cells: RowCells, key: StatKey): number {
  if (key === 'share') return matchShare(cells.stats.matches, cells.total)
  if (key === 'clubs') return cells.clubs ?? 0
  if (key === 'foreign') return cells.foreign?.share ?? -1
  return cells.stats[key]
}

// Równe liczby — więcej występów wyżej (w grupie przy sortowaniu po Kluby / % z zagranicy — kolejność występów).
function compareCells(a: RowCells, b: RowCells, key: StatKey, dir: KvSortDir): number {
  const factor = dir === 'desc' ? 1 : -1
  return factor * (statValue(b, key) - statValue(a, key)) || b.stats.appearances - a.stats.appearances
}

function sortRows(rows: ClubRow[], key: StatKey, dir: KvSortDir, total: number): ClubRow[] {
  return rows.sort((a, b) => compareCells(clubCells(a, total), clubCells(b, total), key, dir) || POLISH_COLLATOR.compare(a.club.name, b.club.name))
}

function statText(cells: RowCells, key: StatKey): string {
  if (key === 'share') return shareText(statValue(cells, key))
  if (key === 'clubs') return cells.clubs === null ? '' : formatNumber(cells.clubs)
  if (key === 'foreign') return cells.foreign === null ? '' : cells.foreign.share === null ? '–' : percentText(cells.foreign.share)
  return formatNumber(cells.stats[key])
}

// Dymek komórki % z zagranicy: z czego policzone (dawniej dopisek w wierszu roku).
function foreignTooltip(cell: ForeignCell | null): string | undefined {
  if (!cell || cell.share === null) return undefined
  return `Występy w klubach zagranicznych: ${formatNumber(cell.foreign)} z ${formatNumber(cell.polish + cell.foreign)} (kraj klubu w dniu meczu); ${formatNumber(cell.foreignClubs)} ${pluralPl(cell.foreignClubs, 'klub zagraniczny', 'kluby zagraniczne', 'klubów zagranicznych')}`
}

// Wyszukiwanie po obecnej i dawnych nazwach (np. „CWKS” znajduje Legię).
function rowMatchesQuery(row: ClubRow, query: string): boolean {
  return !query || row.club.searchNames.some((name) => normalizeText(name).includes(query))
}

// Pełna nazwa i kontynent konfederacji (dymek skrótu w widoku Wg konfederacji).
function federationTitle(group: ClubFederationGroup): string | null {
  const option = FEDERATION_OPTIONS.find((candidate) => candidate.key === group.key)
  if (option) return `${option.title} (${option.region})`
  return group.region ? `${group.label} — ${group.region}` : null
}

// „Wg konfederacji” — grupa według dzisiejszej konfederacji dzisiejszego kraju klubu (decyzja użytkownika 2026-12-27);
// dymek wymienia kluby, których kraj w dniu meczu był w innej konfederacji albo poza konfederacjami.
function otherFederationsText(entries: ReadonlyArray<{ club: string; federation: string | null; fromYear: number; toYear: number }>, limit: number): string | undefined {
  if (entries.length === 0) return undefined
  const parts = entries.map((entry) => `${entry.club} (${entry.federation ?? 'poza konfederacjami'}, ${formatYearRange(entry.fromYear, entry.toYear)})`)
  const shown = parts.length > limit ? [...parts.slice(0, limit), `i ${parts.length - limit} ${pluralPl(parts.length - limit, 'inny', 'inne', 'innych')}`] : parts
  return `W tym kluby, których kraj w dniu meczu był w innej konfederacji: ${shown.join(', ')}`
}

function countWords(appearances: number, goals: number): string {
  return `${formatNumber(appearances)} ${pluralPl(appearances, 'występ', 'występy', 'występów')} · ${formatNumber(goals)} ${pluralPl(goals, 'gol', 'gole', 'goli')}`
}

// Zawodnik w rozwinięciu wiersza klubu: nazwisko (telefon: inicjał imienia), u rywali flaga reprezentacji (`teams`),
// lata gry w kadrze jako gracz klubu (wg filtrów), występy, gole, asysty (telefon: tylko liczba z „Według” — występy,
// gole albo asysty).
function ClubPlayerLine({ entry, basePath, stat, teams }: { entry: ClubPlayerEntry; basePath: string; stat: 'appearances' | 'goals' | 'assists'; teams: boolean }) {
  const { player } = entry
  const count = (value: number, words: readonly [string, string, string], key: typeof stat) => (
    <span className={`text-right tabular-nums ${key === stat ? 'font-semibold text-[var(--kv-text)]' : 'text-[var(--kv-text-muted)] max-md:hidden'}`}>
      {formatNumber(value)} {pluralPl(value, ...words)}
    </span>
  )
  return (
    <SmartPrefetchLink
      href={`${basePath}/${player.id}`}
      className="kv-row grid grid-cols-[minmax(0,1fr)_6.5rem_7.5rem_5.5rem_6rem] items-center gap-3 py-2 pl-6 pr-4 text-[14px] max-md:grid-cols-[minmax(0,1fr)_auto_6.5rem] max-md:gap-2 max-md:px-2"
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className="truncate font-semibold">
          <span className="md:hidden">{shortDisplayName(player)}</span>
          <span className="max-md:hidden">{displayName(player)}</span>
          {player.death_date ? <span className="ml-1 font-black text-[var(--kv-text-subtle)]">†</span> : null}
        </span>
        {teams
          ? entry.teams.map((team) => (
              <CountryFlag key={team.name} fifaCode={team.fifa} countryName={team.name} glossy className="h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px]" />
            ))
          : null}
      </span>
      <span className="text-[13px] font-semibold tabular-nums text-[var(--kv-text-subtle)]" data-tooltip={`Mecze w kadrze jako gracz klubu (wg filtrów):\n${datesText(entry.first, entry.last)}`}>
        ({formatYearRange(entry.first.year, entry.last.year)})
      </span>
      {count(entry.appearances, ['występ', 'występy', 'występów'], 'appearances')}
      {count(entry.goals, ['gol', 'gole', 'goli'], 'goals')}
      {count(entry.assists, ['asysta', 'asysty', 'asyst'], 'assists')}
    </SmartPrefetchLink>
  )
}

// ---------------------------------------------------------------------------
// Główny komponent
// ---------------------------------------------------------------------------

export type ClubsModeData = { matches: readonly PublicMatch[]; players: readonly PublicPlayer[]; clubs: PlayerClubs }
export type ClubsDataStatus = 'ready' | 'loading' | 'error'

const NO_MATCHES: readonly PublicMatch[] = []
const NO_PLAYERS: readonly PublicPlayer[] = []

export default function PublicClubsV2({
  data,
  dataStatus,
  onModeNeeded,
  initialSearch,
  basePath = '/people',
}: {
  data: Record<ClubsMode, ClubsModeData | null>
  dataStatus: Record<ClubsMode, ClubsDataStatus>
  // Dane trybu Rywale pobierane dopiero po przełączeniu (albo najechaniu na przełącznik).
  onModeNeeded: (mode: ClubsMode) => void
  initialSearch: string
  basePath?: string
}) {
  const [ui, setUi] = useState<UiState>(() => parseUiState(initialSearch))
  const [expandedKey, setExpandedKey] = useState<string | null>(null)
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set())
  const [visibleCount, setVisibleCount] = useState(KV_PAGE_SIZE)

  useEffect(() => {
    onModeNeeded(ui.mode)
  }, [ui.mode, onModeNeeded])

  useEffect(() => {
    const onPopState = () => setUi(parseUiState(window.location.search))
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  function update(patch: Partial<UiState>, push = false) {
    const next = { ...ui, ...patch }
    const url = `${CLUBS_PATH}${buildSearch(next)}`
    if (push) window.history.pushState(null, '', url)
    else window.history.replaceState(null, '', url)
    setUi(next)
    setVisibleCount(KV_PAGE_SIZE)
  }

  const isPoland = ui.mode === 'poland'
  const squadTab = ui.tab === 'squad'
  const debutsTab = ui.tab === 'debuts' && ui.mode === 'poland'
  const playersTab = ui.tab === 'players' && ui.mode === 'poland'
  const ageTab = ui.tab === 'age'
  const cardsTab = ui.tab === 'cards'
  const modeData = data[ui.mode]
  const catalog = modeData?.matches ?? NO_MATCHES
  const players = modeData?.players ?? NO_PLAYERS
  const perspective: Perspective = isPoland ? 'poland' : 'opponent'
  const statsMatches = useMemo(() => catalog.filter((match) => match.isStatsMatch && match.polandSide !== 0 && match.resultType !== 'WALKOVER'), [catalog])

  const view = ui.view
  const periodView = isPeriodView(view)
  const unit = view === 'decades' ? 'decade' : 'year'
  // Forma: mapa tylko w Wszystkich; wykres i Jedenastka tylko Polska — wykres w Wszystkich (polskie a zagraniczne)
  // i w Wg lat / Wg dekad (udział zagranicy), Jedenastka w Wszystkich (adres z inną formą pokazuje tabelę).
  const presentation: KvPresentation = ui.as === 'map' && view === 'all'
    ? 'map'
    : ui.as === 'chart' && isPoland && (periodView || view === 'all')
      ? 'chart'
      : ui.as === 'eleven' && isPoland && view === 'all' ? 'eleven' : 'table'
  const mapOn = presentation === 'map'
  const chartOn = presentation === 'chart'
  const elevenOn = presentation === 'eleven'
  const versusOn = chartOn && view === 'all'
  // ☑ Wygładź — tylko wykres Wg lat (udział zagranicy); wejście na wykres ikonką — pole wyłączone.
  const smoothAvailable = chartOn && view === 'years'
  const smoothOn = smoothAvailable && ui.smooth
  // Mapa: Polska (województwa) albo mapa świata w ujęciu Europa / Świat.
  const polandMapOn = mapOn && ui.mregion === 'poland'
  const worldFrame: WorldMapFrame = ui.mregion === 'world' ? 'world' : 'europe'
  // Polskie / Zagraniczne — Polska, bez wykresu (wykres porównuje obie grupy); Rywale — tylko Polskie (zawodnicy rywali
  // z polskich klubów).
  const location: ClubLocation | null = chartOn || ui.loc === 'all' ? null : isPoland ? ui.loc : ui.loc === 'polish' ? 'polish' : null
  const minPlayers = ui.minPlayers
  const toggleOn = minPlayers !== 'all' || location !== null

  const { comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp } = ui
  const filters = useMemo<MatchFilterState>(
    () => ({ comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp }),
    [comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp]
  )
  const filterOptions = useMemo(() => buildMatchFilterOptions(statsMatches, filters, perspective), [statsMatches, filters, perspective])
  const allowed = useMemo(() => allowedMatches(catalog, filters, perspective), [catalog, filters, perspective])
  const tournamentMarks = useMemo(() => (isPoland ? tournamentYears(catalog) : null), [isPoland, catalog])
  // Mecze zestawu do % meczów: cała lista i każdy rok / dekada (mecze z zakresu filtrów).
  const matchTotals = useMemo(() => {
    let all = 0
    const years = new Map<number, number>()
    const decades = new Map<number, number>()
    for (const match of statsMatches) {
      if (allowed[match.idx] !== 1) continue
      all += 1
      years.set(match.year, (years.get(match.year) ?? 0) + 1)
      const decade = decadeStartForYear(match.year)
      decades.set(decade, (decades.get(decade) ?? 0) + 1)
    }
    return { all, years, decades }
  }, [statsMatches, allowed])
  const periodTotal = (start: number) => (unit === 'decade' ? matchTotals.decades : matchTotals.years).get(start) ?? 0

  function selectVenue(level: VenueLevel, id: string | null) {
    update(cascadeVenueSelection(statsMatches, level, id))
  }

  const query = normalizeText(ui.q.trim())

  // „Oznacz dekady kolorem”: klub — dekada, w której jego zawodnicy rozegrali najwięcej meczów (ze wszystkich, bez
  // filtrów — stała cecha klubu, jak u osób); rok i dekada — ich dekada; Wg krajów — bez koloru.
  const clubMeaning = kvPersonDecades(`zawodnicy klubu rozegrali najwięcej meczów ${isPoland ? 'w reprezentacji' : 'przeciw Polsce'}`)
  const decadesReason = kvDecadesReason(presentation)
    ?? (view === 'countries' ? kvDecadesRowsReason('kraje klubów') : view === 'federations' ? kvDecadesRowsReason('konfederacje krajów klubów') : undefined)
  const decadesMeaning = periodView ? `${view === 'years' ? 'dekada roku wiersza' : 'dekada wiersza'}; kluby w rozwinięciu — ${clubMeaning}` : clubMeaning
  const decadesStored = useKvDecades()
  const decadesOn = decadesStored && !decadesReason && !squadTab && !debutsTab && !playersTab && !ageTab && !cardsTab

  // Zakładka Skład (ClubSquadTab): mecze zestawu, filtry i szukaj karty; numer meczu i odnośnik do strony meczu.
  const matchNumbers = useMemo(() => buildMatchNumbers(catalog), [catalog])
  const listHref = `${CLUBS_PATH}${buildSearch(ui)}`
  const squadView = useClubSquadTab({
    active: squadTab,
    mode: ui.mode,
    data: modeData,
    status: dataStatus[ui.mode],
    statsMatches,
    allowed,
    query,
    state: ui.squad,
    onChange: (patch, push) => update({ squad: { ...ui.squad, ...patch } }, push),
    decades: decadesStored,
    marks: tournamentMarks,
    numbers: matchNumbers,
    matchHref: (match) => `/matches/${match.id}?from=${encodeURIComponent(listHref)}`,
    basePath,
    resetKey: listHref,
  })
  // Zakładka Debiuty (ClubDebutsTab): debiuty z całej kariery, filtry karty wybierają mecz debiutu; szukaj — klub.
  const debutsView = useClubDebutsTab({
    active: debutsTab,
    data: data.poland,
    status: dataStatus.poland,
    allowed,
    query,
    state: ui.debuts,
    onChange: (patch, push) => update({ debuts: { ...ui.debuts, ...patch } }, push),
    decades: decadesStored,
    marks: tournamentMarks,
    filtersActive: countActiveMatchFilters(filters) > 0 || ui.q.trim() !== '',
    basePath,
    resetKey: listHref,
  })
  // Zakładka Zawodnicy (ClubPlayersTab): ścieżka klubowa reprezentantów z meczów w zakresie filtrów; szukaj — klub
  // albo nazwisko.
  const playersView = useClubPlayersTab({
    active: playersTab,
    data: data.poland,
    status: dataStatus.poland,
    allowed,
    query,
    state: ui.players,
    onChange: (patch, push) => update({ players: { ...ui.players, ...patch } }, push),
    decades: decadesStored,
    basePath,
    resetKey: listHref,
  })
  // Zakładka Wiek (ClubAgeTab): wiek w dniu meczu według klubu, Polska i Rywale; szukaj — klub.
  const ageView = useClubAgeTab({
    active: ageTab,
    mode: ui.mode,
    data: modeData,
    status: dataStatus[ui.mode],
    allowed,
    query,
    state: ui.age,
    onChange: (patch, push) => update({ age: { ...ui.age, ...patch } }, push),
    decades: decadesStored,
    marks: tournamentMarks,
    basePath,
    resetKey: listHref,
  })
  // Zakładka Kartki (ClubCardsTab): kartki zawodników według klubu, Polska i Rywale, mecze od 1970 r.; szukaj — klub.
  const cardsView = useClubCardsTab({
    active: cardsTab,
    mode: ui.mode,
    data: modeData,
    status: dataStatus[ui.mode],
    allowed,
    query,
    state: ui.cards,
    onChange: (patch, push) => update({ cards: { ...ui.cards, ...patch } }, push),
    decades: decadesStored,
    marks: tournamentMarks,
    basePath,
    resetKey: listHref,
  })
  const tabView = squadTab ? squadView : debutsTab ? debutsView : playersTab ? playersView : ageTab ? ageView : cardsTab ? cardsView : null
  const cardDecadesReason = tabView ? tabView.decadesReason : decadesReason
  const cardDecadesMeaning = tabView ? tabView.decadesMeaning : decadesMeaning
  const clubDecades = useMemo(() => {
    const result = new Map<string, number>()
    if (!decadesOn || !modeData) return result
    for (const [clubId, years] of clubAppearanceYears(players, modeData.clubs)) {
      const decade = careerDecade(years)
      if (decade !== null) result.set(clubId, decade)
    }
    return result
  }, [decadesOn, modeData, players])

  // --- Sortowanie ---

  // Kolumny widoku (Kluby i % z zagranicy tylko w widokach grupujących) — sortowanie i „Według” tylko po nich.
  const columns = columnsOf(ui.mode, view)
  const hasColumn = (key: StatKey) => columns.some((column) => column.key === key)
  const defaultSortKey: SortKey = periodView ? 'period' : DEFAULT_STAT
  const requestedSort: SortKey | null = ui.sort && (ui.sort === 'period' ? periodView : hasColumn(ui.sort)) ? ui.sort : null
  const sortKey: SortKey = requestedSort ?? defaultSortKey
  const sortDir: KvSortDir = requestedSort ? ui.dir : 'desc'
  // Statystyka do kolejności (rok / dekada — wtedy Występy w środku grupy).
  const statKey: StatKey = sortKey === 'period' ? DEFAULT_STAT : sortKey
  const variableKey: StatKey = sortKey !== 'period' && sortKey !== FIXED_KEY
    ? sortKey
    : ui.show && ui.show !== FIXED_KEY && hasColumn(ui.show) ? ui.show : PHONE_VARIABLE

  // Dwa stany: nowa kolumna = malejąco (rok — od najnowszego), kolejne kliknięcia = odwrócenie. Stan domyślny nie trafia
  // do URL.
  function changeSort(key: SortKey) {
    const nextDir: KvSortDir = sortKey !== key ? 'desc' : sortDir === 'desc' ? 'asc' : 'desc'
    // Sortowanie po kolumnie stałej (Zawodnicy) albo roku: kolumna zmienna zostaje przy tym, co pokazywała.
    const show = (key === FIXED_KEY || key === 'period') && variableKey !== PHONE_VARIABLE ? variableKey : null
    if (key === defaultSortKey && nextDir === 'desc') update({ sort: null, dir: 'desc', show })
    else update({ sort: key, dir: nextDir, show })
  }

  // --- Wiersze ---

  // Kluby z listy (Wszystkie, Wg krajów, ramka i mapa).
  const listRows = useMemo(
    () => (modeData ? buildClubRows(players, modeData.clubs, allowed, location).filter((row) => rowMatchesQuery(row, query) && (minPlayers === 'all' || row.stats.players > 1)) : []),
    [modeData, players, allowed, location, query, minPlayers]
  )

  const totalAll = matchTotals.all
  const clubRows = useMemo(() => (view === 'all' ? sortRows([...listRows], statKey, sortDir, totalAll) : []), [view, listRows, statKey, sortDir, totalAll])

  // „Bez klubu” (pseudoklub „Brak klubu”) zawsze na końcu grupowań — to nie kraj ani konfederacja.
  const lastNoClub = (a: { key: string }, b: { key: string }) => Number(a.key === NO_CLUB_GROUP) - Number(b.key === NO_CLUB_GROUP)
  const groupCells = (stats: ClubStats, clubs: number, total: number, foreign: ForeignCell | null = null): RowCells => ({ stats, total, clubs, foreign })

  const countryGroups = useMemo<ClubCountryGroup[]>(() => {
    if (view !== 'countries' && !mapOn) return []
    const cells = (group: ClubCountryGroup) => ({ stats: group.stats, total: totalAll, clubs: group.rows.length, foreign: null })
    return groupClubsByCountry(listRows)
      .map((group) => ({ ...group, rows: sortRows([...group.rows], statKey, sortDir, totalAll) }))
      .sort((a, b) => lastNoClub(a, b) || compareCells(cells(a), cells(b), statKey, sortDir) || POLISH_COLLATOR.compare(a.name, b.name))
  }, [view, mapOn, listRows, statKey, sortDir, totalAll])

  const federationGroups = useMemo<ClubFederationGroup[]>(() => {
    if (view !== 'federations') return []
    const cells = (group: ClubFederationGroup) => ({ stats: group.stats, total: totalAll, clubs: group.rows.length, foreign: null })
    return groupClubsByFederation(listRows)
      .map((group) => ({ ...group, rows: sortRows([...group.rows], statKey, sortDir, totalAll) }))
      .sort((a, b) => lastNoClub(a, b) || compareCells(cells(a), cells(b), statKey, sortDir) || POLISH_COLLATOR.compare(a.label, b.label))
  }, [view, listRows, statKey, sortDir, totalAll])

  // Udział zagranicy roku / dekady (tylko Polska; przy zaznaczonym Polskie / Zagraniczne — „–”).
  const foreignCellOf = (group: ClubPeriodGroup): ForeignCell | null => (isPoland
    ? { share: location ? null : foreignShare(group.polishAppearances, group.foreignAppearances), polish: group.polishAppearances, foreign: group.foreignAppearances, foreignClubs: group.foreignClubs }
    : null)

  const periodGroups = useMemo<ClubPeriodGroup[]>(() => {
    if (!periodView || !modeData) return []
    const groups: ClubPeriodGroup[] = []
    for (const group of groupClubsByPeriod(players, modeData.clubs, allowed, unit, location)) {
      const narrowed = narrowClubPeriodGroup(group, (row) => rowMatchesQuery(row, query) && (minPlayers === 'all' || row.stats.players > 1))
      if (narrowed) groups.push({ ...narrowed, rows: sortRows([...narrowed.rows], statKey, sortDir, totalOf(narrowed.start)) })
    }
    const cells = (group: ClubPeriodGroup): RowCells => ({
      stats: group.stats,
      total: totalOf(group.start),
      clubs: group.rows.length,
      foreign: isPoland ? { share: location ? null : foreignShare(group.polishAppearances, group.foreignAppearances), polish: 0, foreign: 0, foreignClubs: 0 } : null,
    })
    return groups.sort((a, b) =>
      (sortKey === 'period' ? (sortDir === 'desc' ? b.start - a.start : a.start - b.start) : compareCells(cells(a), cells(b), statKey, sortDir))
      || b.start - a.start
    )
    function totalOf(start: number) {
      return (unit === 'decade' ? matchTotals.decades : matchTotals.years).get(start) ?? 0
    }
  }, [periodView, modeData, players, allowed, unit, location, query, minPlayers, sortKey, statKey, sortDir, matchTotals, isPoland])

  // --- Ramka statystyk: kluby, ich kraje i zawodnicy (z listy) ---

  const summary = useMemo(() => {
    // Kraje klubów — bez pseudoklubu „Brak klubu”.
    const countries = new Set(listRows.filter((row) => row.club.id !== UNKNOWN_CLUB_ID).map((row) => row.club.fifa ?? row.club.countryName ?? 'none'))
    return { clubs: listRows.length, countries: countries.size, players: sumClubStats(listRows).players }
  }, [listRows])

  const activeFilterCount = countActiveMatchFilters(filters) + (ui.q.trim() ? 1 : 0)

  // --- Mapa świata: kraje klubów z listy (te same grupy co „Wg krajów”) ---

  const mapShow: MapShow = ui.mshow ?? (ui.sort === 'players' ? 'players' : ui.sort === 'appearances' ? 'appearances' : ui.sort === 'goals' ? 'goals' : 'clubs')
  const mapMetric: WorldMapMetric = { label: MAP_SHOW_OPTIONS.find((option) => option.key === mapShow)?.label ?? 'Kluby', format: formatNumber, integer: true }
  // Obszar mapy (kraj albo województwo): kluby z obszaru, zakładki Kluby / Zawodnicy, rozwijane kluby (2026-12-23).
  const regionOf = useMemo(() => (key: string, name: string, fifa: string | null, rows: readonly ClubRow[], note?: string): MapRegion => {
    const stats = sumClubStats(rows)
    const primary = (row: ClubRow) => (mapShow === 'players' ? row.stats.players : mapShow === 'goals' ? row.stats.goals : 0)
    const ordered = [...rows].sort((a, b) => primary(b) - primary(a) || b.stats.appearances - a.stats.appearances || POLISH_COLLATOR.compare(a.club.name, b.club.name))
    // Zakładka Zawodnicy (pomysł użytkownika 2026-12-23): zawodnicy klubów z obszaru — występy i gole w tych klubach.
    type PlayerSum = { entry: ClubPlayerEntry; appearances: number; goals: number; clubs: string[]; first: PublicMatch; last: PublicMatch }
    const byPlayer = new Map<string, PlayerSum>()
    for (const row of rows) {
      for (const entry of row.players) {
        const sum = byPlayer.get(entry.player.id)
        if (sum) {
          sum.appearances += entry.appearances
          sum.goals += entry.goals
          sum.clubs.push(row.club.name)
          if (entry.first.date < sum.first.date) sum.first = entry.first
          if (entry.last.date > sum.last.date) sum.last = entry.last
        } else {
          byPlayer.set(entry.player.id, { entry, appearances: entry.appearances, goals: entry.goals, clubs: [row.club.name], first: entry.first, last: entry.last })
        }
      }
    }
    const playerRows: MapRow[] = [...byPlayer.values()]
      .sort((a, b) => (mapShow === 'goals' ? b.goals - a.goals : 0) || b.appearances - a.appearances || b.goals - a.goals || POLISH_COLLATOR.compare(displayName(a.entry.player), displayName(b.entry.player)))
      .map((sum) => ({
        key: sum.entry.player.id,
        name: displayName(sum.entry.player),
        href: `${basePath}/${sum.entry.player.id}`,
        sub: `${formatYearRange(sum.first.year, sum.last.year)} · ${sum.clubs.join(', ')}`,
        values: [formatNumber(sum.appearances), formatNumber(sum.goals)] as const,
      }))
    const clubRowsOfRegion: MapRow[] = ordered.map((row) => ({
      key: row.key,
      name: row.club.name,
      href: `/clubs/${row.club.id}`,
      sub: `${formatYearRange(row.first.year, row.last.year)} · ${formatNumber(row.stats.goals)} ${pluralPl(row.stats.goals, 'gol', 'gole', 'goli')}`,
      values: [formatNumber(row.stats.players), formatNumber(row.stats.appearances)] as const,
      // Rozwinięcie (pomysł użytkownika 2026-12-23): zawodnicy klubu z występami i golami.
      children: row.players.map((entry) => ({
        key: entry.player.id,
        name: displayName(entry.player),
        href: `${basePath}/${entry.player.id}`,
        detail: countWords(entry.appearances, entry.goals),
      })),
    }))
    return {
      key,
      name,
      fifa,
      note,
      value: mapShow === 'players' ? stats.players : mapShow === 'appearances' ? stats.appearances : mapShow === 'goals' ? stats.goals : rows.length,
      summary: `${formatNumber(rows.length)} ${pluralPl(rows.length, ...CLUB_WORDS)} · ${formatNumber(stats.players)} ${pluralPl(stats.players, 'zawodnik', 'zawodników', 'zawodników')} · ${formatNumber(stats.appearances)} ${pluralPl(stats.appearances, 'występ', 'występy', 'występów')} · ${formatNumber(stats.goals)} ${pluralPl(stats.goals, 'gol', 'gole', 'goli')}`,
      names: ordered.slice(0, 3).map((row) => row.club.name),
      tiles: [
        ['Kluby', formatNumber(rows.length), null],
        ['Zawodnicy', formatNumber(stats.players), null],
        [mapShow === 'goals' ? 'Gole' : 'Występy', formatNumber(mapShow === 'goals' ? stats.goals : stats.appearances), null],
      ],
      rows: clubRowsOfRegion,
      lists: [
        { key: 'clubs', label: 'Kluby', header: ['Klub', 'Zawodnicy', 'Występy'] as const, rows: clubRowsOfRegion },
        { key: 'players', label: 'Zawodnicy', header: ['Zawodnik', 'Występy', 'Gole'] as const, rows: playerRows },
      ],
    }
  }, [mapShow, basePath])
  const mapRegions = useMemo<MapRegion[]>(() => {
    if (!mapOn) return []
    if (polandMapOn) {
      // Mapa Polski (2026-12-27): kluby z dzisiejszej Polski według województw miasta klubu (dane od 104); kluby
      // z dawnych polskich miast (Pogoń Lwów) są na mapie świata — mapy są w dzisiejszych granicach.
      const byVoivodeship = new Map<string, { name: string; rows: ClubRow[] }>()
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
    return countryGroups.map((group) => regionOf(group.key, group.name, group.fifa, group.rows, otherCountriesText(group.otherCountryClubs, 3)))
  }, [mapOn, polandMapOn, listRows, countryGroups, regionOf])

  // „Na mapie”: Zawodnicy, Występy i Gole ustawiają też sortowanie tabeli (po powrocie do tabeli lista ułożona według nich).
  function selectMapShow(key: MapShow) {
    if (key === 'players' || key === 'goals') update({ mshow: key, sort: key, dir: 'desc', show: null })
    else if (key === 'appearances') update({ mshow: key, sort: null, dir: 'desc', show: null })
    else update({ mshow: key })
  }

  // --- Wykres (Polska → Wg lat / Wg dekad): udział występów w klubach zagranicznych ---

  const chartGroups = useMemo<ClubsForeignChartGroup[]>(() => {
    if (!chartOn) return []
    return periodGroups.map((group) => ({
      start: group.start,
      polish: group.polishAppearances,
      foreign: group.foreignAppearances,
      foreignClubs: group.foreignClubs,
      clubs: group.rows.length,
      topForeign: group.rows
        .filter((row) => row.foreignAppearances > 0)
        .sort((a, b) => b.foreignAppearances - a.foreignAppearances || POLISH_COLLATOR.compare(a.club.name, b.club.name))
        .map((row) => row.club.name),
    }))
  }, [chartOn, periodGroups])

  // Kliknięcie słupka: tabela z rozwiniętym rokiem / dekadą, przewinięta do niej.
  function selectPeriod(start: number) {
    const key = `${unit}:${start}`
    setOpenGroups((prev) => new Set(prev).add(key))
    update({ as: 'table' }, true)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.querySelector(`[data-group="${key}"]`)?.scrollIntoView({ block: 'center' })
    }))
  }

  // --- Wykres (Polska → Wszystkie): kluby polskie a zagraniczne — „pojedynek” jak u Trenerów (pomysł 2026-12-27) ---

  const versusData = useMemo(() => {
    if (!versusOn || !modeData) return null
    const totals = clubLocationTotals(players, modeData.clubs, allowed, new Set(listRows.map((row) => row.club.id)))
    const decimals = (value: number, digits: number) => value.toLocaleString('pl-PL', { minimumFractionDigits: digits, maximumFractionDigits: digits })
    const count = (pick: (side: ClubLocationTotals) => number, words: readonly [string, string, string]) => (side: ClubLocationTotals): VersusValue => {
      const value = pick(side)
      return { value, text: formatNumber(value), tooltip: `${formatNumber(value)} ${pluralPl(value, ...words)}` }
    }
    const perApp = (pick: (side: ClubLocationTotals) => number, digits: number, words: readonly [string, string, string]) => (side: ClubLocationTotals): VersusValue => {
      if (side.appearances === 0) return { value: null, text: '–', tooltip: null }
      const value = pick(side) / side.appearances
      return { value, text: decimals(value, digits), tooltip: `${formatNumber(pick(side))} ${pluralPl(pick(side), ...words)} w ${formatNumber(side.appearances)} ${pluralPl(side.appearances, 'występie', 'występach', 'występach')}` }
    }
    const startShare = (side: ClubLocationTotals): VersusValue => {
      if (side.appearances === 0) return { value: null, text: '–', tooltip: null }
      const value = side.starts / side.appearances
      return { value, text: shareText(value), tooltip: `${formatNumber(side.starts)} z ${formatNumber(side.appearances)} występów w 1. składzie` }
    }
    const rowOf = (key: string, label: string, description: string, value: (side: ClubLocationTotals) => VersusValue) =>
      ({ key, label, description, polish: value(totals.polish), foreign: value(totals.foreign) })
    const groups: VersusGroup[] = [
      {
        key: 'totals',
        label: 'Razem',
        rows: [
          rowOf('clubs', 'Kluby', 'Kluby z co najmniej jednym występem reprezentanta', count((side) => side.clubs, CLUB_WORDS)),
          rowOf('players', 'Zawodnicy', 'Reprezentanci, którzy zagrali jako gracze takich klubów (zawodnik z klubów obu rodzajów — w obu grupach)', count((side) => side.players, ['zawodnik', 'zawodników', 'zawodników'])),
          rowOf('appearances', 'Występy', 'Występy w reprezentacji zawodników tych klubów', count((side) => side.appearances, ['występ', 'występy', 'występów'])),
          rowOf('goals', 'Gole', 'Gole w reprezentacji zawodników tych klubów', count((side) => side.goals, ['gol', 'gole', 'goli'])),
        ],
      },
      {
        key: 'perApp',
        label: 'Na występ',
        rows: [
          rowOf('goalsPer', 'Gole na występ', 'Gole podzielone przez występy', perApp((side) => side.goals, 2, ['gol', 'gole', 'goli'])),
          rowOf('assistsPer', 'Asysty na występ', 'Asysty podzielone przez występy', perApp((side) => side.assists, 2, ['asysta', 'asysty', 'asyst'])),
          rowOf('minutesPer', 'Minuty na występ', 'Rozegrane minuty podzielone przez występy', perApp((side) => side.minutes, 0, ['minuta', 'minuty', 'minut'])),
          rowOf('starts', 'W 1. składzie', 'Odsetek występów od pierwszej minuty (w wyjściowej jedenastce)', startShare),
        ],
      },
    ]
    const sideOf = (side: ClubLocationTotals, label: string, tooltip: string) => ({
      label,
      note: `${formatNumber(side.clubs)} ${pluralPl(side.clubs, ...CLUB_WORDS)} · ${formatNumber(side.players)} ${pluralPl(side.players, 'zawodnik', 'zawodników', 'zawodników')}`,
      tooltip,
    })
    return {
      polish: sideOf(totals.polish, 'Kluby polskie', 'Kluby z miastem w Polsce w dniu meczu (np. Pogoń Lwów przed wojną)'),
      foreign: sideOf(totals.foreign, 'Kluby zagraniczne', 'Kluby z miastem poza Polską w dniu meczu'),
      groups,
    }
  }, [versusOn, modeData, players, allowed, listRows])

  // --- Jedenastka klubu (Polska → Wszystkie; pomysł 2026-12-21, decyzja użytkownika 2026-12-27) ---
  // Najczęściej grający zawodnicy klubu — tylko występy jako gracze tego klubu; formacja — najczęstsza w meczach
  // z zawodnikiem klubu. Przełącznik klubów w kolejności tabeli; na start — rozwinięty klub albo pierwszy z listy.
  const elevenView = isPoland && view === 'all'
  const elevenRow = elevenOn ? clubRows.find((row) => row.club.id === ui.eg) ?? clubRows[0] ?? null : null
  const elevenGroupList = useMemo<KvElevenGroup[]>(() => (elevenOn
    ? clubRows.map((row) => ({
        key: row.club.id,
        label: row.club.name,
        sub: formatYearRange(row.first.year, row.last.year),
        search: row.club.searchNames.join(' '),
        matches: row.stats.matches,
        goals: row.stats.goals,
      }))
    : []), [elevenOn, clubRows])
  const eleven = useMemo(() => {
    if (!elevenRow || !modeData) return null
    const clubId = elevenRow.club.id
    return buildBestEleven(players, elevenRow.matchIdxs, undefined, (player, row) => modeData.clubs.clubOf(player.id, row.match.idx)?.id === clubId)
  }, [elevenRow, modeData, players])

  // -------------------------------------------------------------------------
  // Render: wspólne fragmenty
  // -------------------------------------------------------------------------

  function toggle(key: string) {
    setExpandedKey((current) => (current === key ? null : key))
  }

  function toggleGroup(key: string) {
    setOpenGroups((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function keyboardToggle(action: () => void) {
    return (event: KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        action()
      }
    }
  }

  const columnOf = (key: StatKey) => columns.find((column) => column.key === key) ?? columns[0]
  const mobileKeys: StatKey[] = [FIXED_KEY, variableKey]
  const columnsWidth = columns.reduce((sum, column) => sum + rem(column.width), 0)
  const NAME_MIN = nameMinOf(view)
  // Lp | Klub (okres) | liczby. Telefon: Lp | Klub | Zawodnicy | kolumna zmienna.
  const gridStyle = kvGridStyle(`2.25rem minmax(${NAME_MIN}rem,1fr) ${columnsWidth}rem`, `1.75rem minmax(0,1fr) calc(${MOBILE_COL} + ${MOBILE_COL} + 1px)`)
  const minRem = Math.ceil(2.25 + NAME_MIN + columnsWidth + 0.75 * 3 + 2)
  const ROW_CLASS = `kv-row ${KV_RESPONSIVE_GRID} min-h-[42px] cursor-pointer items-center gap-x-1.5 px-2 py-1.5 md:gap-x-3 md:px-4`
  const headSort = (key: string) => changeSort(key as SortKey)
  const groupLabel = isPoland ? 'Reprezentanci Polski' : 'Zawodnicy rywali'
  const periodColumn: KvHeadColumn = view === 'decades'
    ? { key: 'period', label: 'Dekada', title: 'Dekada meczów — w dekadzie kluby z występami z tych lat. Kolejność: ▼ od najnowszej, ▲ od najstarszej' }
    : { key: 'period', label: 'Rok', title: 'Rok meczów — w roku kluby z występami z tego roku. Kolejność: ▼ od najnowszego, ▲ od najstarszego' }

  // Komórki liczb: kolumny (komputer) i para kolumn telefonu; % z zagranicy z dymkiem (z czego policzone).
  function valueCells(cells: RowCells) {
    const cell = (key: StatKey, width: string, size: string) => (
      <span
        className={`shrink-0 text-center ${size} tabular-nums ${key === sortKey ? 'font-bold text-[var(--kv-text)]' : 'font-semibold text-[var(--kv-text-muted)]'}`}
        style={{ width }}
        data-tooltip={key === 'foreign' ? foreignTooltip(cells.foreign) : undefined}
      >
        {statText(cells, key)}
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

  function renderHeader(first: ReactNode) {
    return (
      <>
        <span />
        {first}
        <KvHeadGroup label={groupLabel} columns={columns} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup
          columns={mobileKeys.map((key) => ({ ...columnOf(key), width: MOBILE_COL }))}
          activeKey={sortKey}
          dir={sortDir}
          onSort={headSort}
          className="md:hidden"
          sortHint
        />
      </>
    )
  }

  // Tabela: belka nagłówkowa (stała wysokość, przyklejona) + wiersze + „Pokaż więcej”.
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
            <KvShowMore remaining={remaining} onClick={() => setVisibleCount((count) => count + KV_PAGE_SIZE)} />
          </div>
        </div>
      </>
    )
  }

  function mobileSort() {
    const options: KvMobileSortOption<SortKey>[] = [
      ...(periodView ? [{ key: 'period' as const, label: periodColumn.label, order: KV_ORDER_DATE }] : []),
      ...STAT_KEYS.map((key) => ({ key, label: SORT_LABELS[key] })),
    ]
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

  // Nazwa klubu: flaga kraju klubu (obecny kraj miasta), nazwa (odnośnik do strony klubu; nigdy w dwóch linijkach),
  // ikona dawnych nazw i okres w nawiasie (komputer; w roku widoku Wg lat bez okresu — byłby zawsze ten rok),
  // strzałka rozwinięcia.
  function clubName(row: ClubRow, open: boolean, showPeriod: boolean) {
    return (
      <ClubNameCell
        club={row.club}
        tooltip={clubPlaceTooltip(row.club, row.otherCountries)}
        formerNames={row.formerNameYears}
        formerTitle="Dawne nazwy w meczach na liście"
        period={showPeriod
          ? { text: formatYearRange(row.first.year, row.last.year), title: `${row.first.idx === row.last.idx ? 'Mecz' : 'Mecze'} z zawodnikiem klubu (wg filtrów):\n${datesText(row.first, row.last)}` }
          : null}
        open={open}
      />
    )
  }

  // Rozwinięcie: zawodnicy klubu (od największej liczby występów; przy sortowaniu po golach / asystach — od największej
  // liczby goli / asyst), nad nimi na telefonie okres, dawne nazwy i liczby z kolumn, które się nie mieszczą.
  function renderExpansion(row: ClubRow, total: number) {
    const stat = statKey === 'goals' || statKey === 'assists' ? statKey : 'appearances'
    const value = stat === 'goals' ? (entry: ClubPlayerEntry) => entry.goals : stat === 'assists' ? (entry: ClubPlayerEntry) => entry.assists : null
    const hidden: Array<[string, ReactNode]> = [
      ['Okres', formatYearRange(row.first.year, row.last.year)],
      ...(row.formerNameYears.length > 0 ? [['Dawne nazwy', row.formerNameYears.map((entry) => entry.name).join(', ')] as [string, ReactNode]] : []),
      ...columns
        .filter((column) => !mobileKeys.includes(column.key) && statText(clubCells(row, total), column.key) !== '')
        .map((column): [string, ReactNode] => [column.label, statText(clubCells(row, total), column.key)]),
    ]
    return (
      <KvExpansion
        key={stat}
        items={kvOrderExpansion(row.players, value)}
        itemKey={(entry) => entry.player.id}
        renderItem={(entry) => <ClubPlayerLine entry={entry} basePath={basePath} stat={stat} teams={!isPoland} />}
        summary={
          <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-[var(--kv-row-border)] px-2 py-2 text-[13px] md:hidden">
            {hidden.map(([label, content]) => (
              <span key={label} className="inline-flex items-center gap-1 text-[var(--kv-text-muted)]">
                {label}
                <span className="font-bold tabular-nums text-[var(--kv-text)]">{content}</span>
              </span>
            ))}
          </div>
        }
        top={elevenView ? (
          <KvExpansionActions>
            <KvElevenShortcut
              title={`Jedenastka: najczęściej grający zawodnicy klubu ${row.club.name} w reprezentacji, w najczęstszej formacji`}
              onClick={() => {
                update({ as: 'eleven', eg: row.club.id }, true)
                kvScrollToEleven()
              }}
            />
          </KvExpansionActions>
        ) : undefined}
        footer={<KvExpansionLink href={`/clubs/${row.club.id}`}>Strona klubu</KvExpansionLink>}
        emptyText="Brak zawodników pasujących do filtrów."
      />
    )
  }

  function clubRow(row: ClubRow, index: number, key: string, total: number, nested = false) {
    const open = expandedKey === key
    return (
      <Fragment key={key}>
        <div
          role="button"
          tabIndex={0}
          aria-expanded={open}
          onClick={() => toggle(key)}
          onKeyDown={keyboardToggle(() => toggle(key))}
          className={`${ROW_CLASS} ${nested ? 'md:pl-8' : ''}`}
          style={gridStyle}
          {...kvDecadeAttr(decadesOn, clubDecades.get(row.club.id))}
        >
          <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{nested ? '' : index + 1}</span>
          {clubName(row, open, !(nested && view === 'years'))}
          {valueCells(clubCells(row, total))}
        </div>
        {open ? renderExpansion(row, total) : null}
      </Fragment>
    )
  }

  function groupRow(key: string, index: number, name: ReactNode, cells: RowCells, content: () => ReactNode, decade: number | null) {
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
  // Render: Ogólne
  // -------------------------------------------------------------------------

  function renderGeneral() {
    if (view === 'countries') {
      if (countryGroups.length === 0) return <KvPanelMessage>Brak klubów pasujących do filtrów.</KvPanelMessage>
      const rows = countryGroups.map((group, index) =>
        groupRow(
          `country:${group.key}`,
          index,
          <>
            {/* „Bez klubu” — bez flagi (miejsce flagi zostaje, nazwy w jednej linii). */}
            {group.key === NO_CLUB_GROUP
              ? <span className="h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px]" aria-hidden />
              : <CountryFlag fifaCode={group.fifa} countryName={group.name} glossy className="h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px]" />}
            <span className="truncate text-[16px] font-bold" data-tooltip={otherCountriesText(group.otherCountryClubs, 8)}>{group.name}</span>
            <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip={`Mecze z zawodnikiem klubu z tej grupy (wg filtrów):\n${datesText(group.first, group.last)}`}>
              ({formatYearRange(group.first.year, group.last.year)})
            </span>
          </>,
          groupCells(group.stats, group.rows.length, totalAll),
          () => group.rows.map((row) => clubRow(row, 0, `country:${group.key}:${row.key}`, totalAll, true)),
          null
        )
      )
      return (
        <>
          {mobileSort()}
          {renderTable(renderHeader(<KvHeadCount count={countryGroups.filter((group) => group.key !== NO_CLUB_GROUP).length} words={COUNTRY_WORDS} />), rows, 0)}
        </>
      )
    }

    if (view === 'federations') {
      if (federationGroups.length === 0) return <KvPanelMessage>Brak klubów pasujących do filtrów.</KvPanelMessage>
      const rows = federationGroups.map((group, index) =>
        groupRow(
          `federation:${group.key}`,
          index,
          <>
            {/* Sam skrót (uwaga użytkownika 2026-12-27: bez dopisku „Europa”) — pełna nazwa i kontynent w dymku. */}
            <span className="shrink-0 text-[16px] font-bold" data-tooltip={[federationTitle(group), otherFederationsText(group.otherFederationClubs, 8)].filter(Boolean).join('\n') || undefined}>{group.label}</span>
            <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip={`Mecze z zawodnikiem klubu z tej grupy (wg filtrów):\n${datesText(group.first, group.last)}`}>
              ({formatYearRange(group.first.year, group.last.year)})
            </span>
          </>,
          groupCells(group.stats, group.rows.length, totalAll),
          () => group.rows.map((row) => clubRow(row, 0, `federation:${group.key}:${row.key}`, totalAll, true)),
          null
        )
      )
      return (
        <>
          {mobileSort()}
          {renderTable(renderHeader(<KvHeadCount count={federationGroups.filter((group) => group.key !== NO_CLUB_GROUP).length} words={FEDERATION_WORDS} />), rows, 0)}
        </>
      )
    }

    if (periodView) {
      if (periodGroups.length === 0) return <KvPanelMessage>Brak klubów pasujących do filtrów.</KvPanelMessage>
      const rows = periodGroups.map((group, index) => {
        return groupRow(
          group.key,
          index,
          <span className="truncate text-[16px] font-bold tabular-nums">{group.label}</span>,
          groupCells(group.stats, group.rows.length, periodTotal(group.start), foreignCellOf(group)),
          () => group.rows.map((row) => clubRow(row, 0, row.key, periodTotal(group.start), true)),
          decadeOfYear(group.start)
        )
      })
      return (
        <>
          {mobileSort()}
          {renderTable(
            renderHeader(<KvHeadGroup columns={[periodColumn]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="justify-self-start" />),
            rows,
            0
          )}
        </>
      )
    }

    if (clubRows.length === 0) return <KvPanelMessage>Brak klubów pasujących do filtrów.</KvPanelMessage>
    const visible = clubRows.slice(0, visibleCount)
    return (
      <>
        {mobileSort()}
        {renderTable(
          renderHeader(<KvHeadCount count={clubRows.length} words={CLUB_WORDS} />),
          visible.map((row, index) => clubRow(row, index, row.key, totalAll)),
          clubRows.length - visible.length
        )}
      </>
    )
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  const tabs: KvTab<Tab>[] = [
    { key: 'general', label: 'Ogólne', icon: (cls) => <ShirtIcon className={cls} /> },
    { key: 'squad', label: 'Skład', icon: (cls) => <LineupIcon className={cls} /> },
    // Debiuty — tylko Polska (pierwszy mecz rywala przeciw Polsce to nie debiut).
    ...(isPoland ? [{ key: 'debuts' as const, label: 'Debiuty', icon: (cls: string) => <PersonIcon className={cls} /> }] : []),
    // Zawodnicy — tylko Polska (ścieżki klubowe reprezentantów).
    ...(isPoland ? [{ key: 'players' as const, label: 'Zawodnicy', icon: (cls: string) => <PeopleIcon className={cls} /> }] : []),
    // Wiek i Kartki — Polska i Rywale.
    { key: 'age', label: 'Wiek', icon: (cls) => <ClockIcon className={cls} /> },
    { key: 'cards', label: 'Kartki', icon: (cls) => <YellowCardIcon className={cls} />, keepIconColors: true },
  ]

  const stats: [KvStatsItem, KvStatsItem, KvStatsItem] = [
    { value: formatNumber(summary.clubs), label: 'Kluby', title: isPoland ? 'Kluby reprezentantów Polski (klub z dnia meczu)' : 'Kluby zawodników rywali Polski (klub z dnia meczu)', filters: 'applied' },
    { value: formatNumber(summary.countries), label: 'Kraje', title: 'Kraje klubów na liście (obecny kraj miasta klubu)', filters: 'applied' },
    { value: formatNumber(summary.players), label: 'Zawodnicy', title: 'Zawodnicy z co najmniej jednym występem (bez powtórzeń)', filters: 'applied' },
  ]

  const viewOptions: Array<{ key: View; label: string; title?: string }> = [
    { key: 'all', label: 'Wszystkie' },
    { key: 'countries', label: 'Wg krajów', title: 'Kraje klubów (obecny kraj miasta klubu) — po rozwinięciu kluby z tego kraju' },
    { key: 'federations', label: 'Wg konfederacji', title: 'Konfederacje krajów klubów (UEFA, CONMEBOL…; dzisiejsza konfederacja obecnego kraju klubu) — po rozwinięciu kluby' },
    { key: 'years', label: 'Wg lat', title: 'Lata meczów — po rozwinięciu kluby z występami z tego roku (liczby klubu z tego roku)' },
    { key: 'decades', label: 'Wg dekad', title: 'Dekady meczów — po rozwinięciu kluby z występami z tej dekady (liczby klubu z tej dekady)' },
  ]
  const locationLabels: Record<ClubLocation, string> = { polish: 'Polskie', foreign: 'Zagraniczne' }
  // Przełączniki łączą się z każdym widokiem; Polskie / Zagraniczne wykluczają się nawzajem (zaznaczenie jednego
  // odznacza drugi) i nie ma ich na wykresie — wykres porównuje obie grupy.
  const viewToggles = [
    ...(!isPoland
      ? [
          {
            key: 'polish',
            label: 'Polskie',
            title: 'Tylko kluby z Polski — zawodnicy rywali, którzy grali przeciw Polsce jako gracze polskich klubów (miasto klubu w Polsce w dniu meczu). Łączy się z każdym wyborem w „Pokaż”.',
            active: location === 'polish',
            onToggle: () => update({ loc: location === 'polish' ? 'all' : 'polish' }),
          },
        ]
      : []),
    ...(isPoland && !chartOn
      ? [
          {
            key: 'polish',
            label: 'Polskie',
            title: 'Tylko kluby z Polski — miasto klubu w Polsce w dniu meczu (np. Pogoń Lwów przed wojną). Łączy się z każdym wyborem w „Pokaż”.',
            active: location === 'polish',
            onToggle: () => update({ loc: location === 'polish' ? 'all' : 'polish' }),
          },
          {
            key: 'foreign',
            label: 'Zagraniczne',
            title: 'Tylko kluby zagraniczne — miasto klubu poza Polską w dniu meczu. Łączy się z każdym wyborem w „Pokaż”.',
            active: location === 'foreign',
            onToggle: () => update({ loc: location === 'foreign' ? 'all' : 'foreign' }),
          },
        ]
      : []),
    {
      key: 'gt1',
      label: '>1',
      title: 'Tylko kluby z więcej niż jednym zawodnikiem (z uwzględnieniem filtrów; w widokach Wg lat / Wg dekad — w danym roku / dekadzie). Łączy się z każdym wyborem w „Pokaż”.',
      active: minPlayers === 'gt1',
      onToggle: () => update({ minPlayers: minPlayers === 'gt1' ? 'all' : 'gt1' }),
    },
  ]
  const viewLabel = [
    view !== 'all' || !toggleOn ? viewOptions.find((option) => option.key === view)?.label ?? null : null,
    location ? locationLabels[location] : null,
    minPlayers === 'gt1' ? '>1' : null,
  ].filter(Boolean).join(' · ')

  const presentationOptions = view === 'all'
    ? [
        ...(isPoland ? [{ key: 'chart' as const, title: VERSUS_CHART_TITLE }] : []),
        { key: 'map' as const, title: CLUB_MAP_TITLE },
        ...(isPoland ? [{ key: 'eleven' as const, title: ELEVEN_TITLE }] : []),
      ]
    : isPoland && periodView
      ? [{ key: 'chart' as const, title: CLUB_CHART_TITLE }]
      : []

  function renderContent() {
    if (!modeData) {
      return <KvPanelMessage>{dataStatus[ui.mode] === 'error' ? 'Nie udało się wczytać danych. Odśwież stronę.' : 'Wczytywanie klubów…'}</KvPanelMessage>
    }
    if (mapOn) {
      if (listRows.length === 0) return <KvPanelMessage>Brak klubów pasujących do filtrów.</KvPanelMessage>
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
            rowHeader={['Klub', 'Zawodnicy', 'Występy']}
            listName="lista klubów"
            offMapTitle="Kluby bez województwa w danych"
            offMapNote="Miasto klubu nie ma jeszcze przypisanego województwa — liczone osobno"
            ariaLabel={`Mapa województw — kluby z Polski ${isPoland ? 'reprezentantów Polski' : 'zawodników rywali'}`}
            frames={
              <KvMapFrameSwitch
                options={[{ key: 'europe', label: 'Europa' }, { key: 'world', label: 'Świat' }, ...extraFrames]}
                active="poland"
                onChange={(key) => update({ mregion: key === 'world' ? 'world' : key === 'poland' ? 'poland' : 'europe' })}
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
          onFrameChange={(mregion) => update({ mregion })}
          extraFrames={extraFrames}
          onExtraFrame={() => update({ mregion: 'poland' })}
          title="Kraj klubu"
          listTitle="Kraje"
          regionWords={COUNTRY_WORDS}
          rowHeader={['Klub', 'Zawodnicy', 'Występy']}
          listName="lista klubów"
          offMapTitle="Kraje, których nie ma na dzisiejszej mapie"
          offMapNote="Kraj klubu bez kształtu na dzisiejszej mapie"
          emptyNote={activeFilterCount ? 'Brak klubów z tego kraju w zakresie filtrów' : 'Brak klubów z tego kraju'}
          ariaLabel="Mapa krajów klubów"
        />
      )
    }
    if (versusOn) {
      if (!versusData || listRows.length === 0) return <KvPanelMessage>Brak klubów pasujących do filtrów.</KvPanelMessage>
      return (
        <VersusChart
          polish={versusData.polish}
          foreign={versusData.foreign}
          groups={versusData.groups}
          title="Kluby polskie a zagraniczne"
          ariaLabel="Kluby polskie a zagraniczne — występy, gole i średnie na występ"
          note="Ta sama lista co tabela — działają filtry, „>1” i wyszukiwarka. Kraj klubu w dniu meczu (Pogoń Lwów przed wojną — klub polski); zawodnik, który grał w klubach obu rodzajów, liczy się w obu grupach. W każdym wierszu dłuższy, wyróżniony słupek = większa wartość."
        />
      )
    }
    if (chartOn) {
      if (periodGroups.length === 0) return <KvPanelMessage>Brak klubów pasujących do filtrów.</KvPanelMessage>
      return <ClubsForeignChart grouping={unit} groups={chartGroups} onSelect={selectPeriod} marks={unit === 'year' ? tournamentMarks : null} smooth={smoothOn} />
    }
    if (elevenOn) {
      if (!elevenRow) return <KvPanelMessage>Brak klubów pasujących do filtrów.</KvPanelMessage>
      const groups: KvElevenGroups = {
        list: elevenGroupList,
        active: elevenRow.club.id,
        onChange: (eg) => update({ eg }),
        chronological: false,
        ...ELEVEN_WORDS,
      }
      return (
        <KvBestEleven
          eleven={eleven}
          title="Najczęściej grający zawodnicy klubu"
          emptyNote="Brak meczów ze składami z zawodnikami tego klubu (w zakresie filtrów)."
          groups={groups}
          clubs={modeData.clubs}
          singles={{ many: 'Każdy zawodnik zagrał w reprezentacji jako gracz tego klubu tylko raz', one: 'Gracze tego klubu: jeden mecz w reprezentacji' }}
        />
      )
    }
    return renderGeneral()
  }

  return (
    <KvCardLayout
      title="Kluby"
      shortTitle="Kluby"
      view={tabView
        ? { label: tabView.label, isDefault: tabView.isDefault }
        : { label: [viewLabel, kvPresentationLabel(presentation)].filter(Boolean).join(' · '), isDefault: view === 'all' && !toggleOn && presentation === 'table' }}
      activeFilters={activeFilterChips(filters, filterOptions, (patch) => update(patch), { q: ui.q, onClear: () => update({ q: '' }) })}
      modeLabel={isPoland ? 'Polska' : 'Rywale'}
      modeSwitch={
        <KvModeSwitch
          ariaLabel="Polska / Rywale"
          active={ui.mode}
          onIntent={onModeNeeded}
          onChange={(mode) => {
            setExpandedKey(null)
            setOpenGroups(new Set())
            // Z Debiutów i Zawodników (tylko Polska) do Rywali — Ogólne z widokiem o tej samej nazwie (jak w Piłkarzach).
            const leaving = mode === 'rivals' && (ui.tab === 'debuts' || ui.tab === 'players')
            const leftView: string = ui.tab === 'players' ? ui.players.view : ui.debuts.view
            const generalView: View = leaving && (VIEWS as readonly string[]).includes(leftView) ? (leftView as View) : ui.view
            update({
              mode,
              ...(leaving ? { ...GENERAL_DEFAULTS, tab: 'general' as const, view: generalView, debuts: DEFAULT_DEBUTS_UI, players: DEFAULT_PLAYERS_UI } : {}),
              sort: null,
              dir: 'desc',
              show: null,
              loc: 'all',
              squad: { ...ui.squad, sort: null, dir: 'desc', show: null, cshow: null },
              age: { ...ui.age, sort: null, dir: 'desc', show: null, loc: 'all' },
              cards: { ...ui.cards, sort: null, dir: 'desc', show: null, loc: 'all' },
            }, true)
          }}
          options={[
            { key: 'poland', label: 'Polska', title: 'Kluby reprezentantów Polski' },
            { key: 'rivals', label: 'Rywale', title: 'Kluby zawodników, którzy grali przeciw Polsce' },
          ]}
        />
      }
      statsIcon={<ShirtIcon className="h-9 w-9 shrink-0 text-[var(--kv-icon)]" />}
      stats={tabView ? tabView.stats : stats}
      sidebar={
        <>
          <KvFilterSearch
            value={ui.q}
            onChange={(q) => update({ q })}
            placeholder={playersTab ? 'Szukaj: klub albo zawodnik…' : 'Szukaj: klub…'}
            ariaLabel={playersTab ? 'Szukaj klubu albo zawodnika' : 'Szukaj klubu'}
          />
          <KvClearFiltersButton count={activeFilterCount} onClick={() => update({ ...EMPTY_MATCH_FILTERS, q: '' })} />
          <MatchFiltersPanel
            state={filters}
            options={filterOptions}
            onChange={(patch) => update(patch)}
            onVenueSelect={selectVenue}
            opponentTitle={isPoland ? 'Rywal' : 'Reprezentacja'}
            periodPinned={<KvDecadesToggle meaning={cardDecadesMeaning} disabledReason={cardDecadesReason} />}
          />
        </>
      }
      tabs={tabs}
      activeTab={squadTab ? 'squad' : debutsTab ? 'debuts' : playersTab ? 'players' : ageTab ? 'age' : cardsTab ? 'cards' : 'general'}
      tabsAriaLabel="Zakładki karty klubów"
      activeFilterCount={activeFilterCount}
      onTabChange={(next) => {
        if (next === ui.tab) return
        setExpandedKey(null)
        setOpenGroups(new Set())
        // Widok zostaje, jeśli jest na nowej zakładce (Wszystkie / Wg krajów / Wg lat / Wg dekad); inaczej — widok na start.
        const current: string = squadTab ? ui.squad.view : debutsTab ? ui.debuts.view : playersTab ? ui.players.view : ageTab ? ui.age.view : cardsTab ? ui.cards.view : ui.view
        const squadNext: SquadView = next === 'squad' && (SQUAD_VIEWS as readonly string[]).includes(current) ? (current as SquadView) : 'all'
        const debutsNext: DebutsView = next === 'debuts' && (DEBUTS_VIEWS as readonly string[]).includes(current) ? (current as DebutsView) : 'all'
        const playersNext: PlayersView = next === 'players' && (PLAYERS_VIEWS as readonly string[]).includes(current) ? (current as PlayersView) : 'all'
        const ageNext: AgeView = next === 'age' && (AGE_VIEWS as readonly string[]).includes(current) ? (current as AgeView) : 'all'
        const cardsNext: CardsView = next === 'cards' && (CARDS_VIEWS as readonly string[]).includes(current) ? (current as CardsView) : 'all'
        const generalNext: View = next === 'general' && (VIEWS as readonly string[]).includes(current) ? (current as View) : 'all'
        update({
          ...GENERAL_DEFAULTS,
          tab: next,
          view: generalNext,
          squad: { ...DEFAULT_SQUAD_UI, view: squadNext },
          debuts: { ...DEFAULT_DEBUTS_UI, view: debutsNext },
          players: { ...DEFAULT_PLAYERS_UI, view: playersNext },
          age: { ...DEFAULT_AGE_UI, view: ageNext },
          cards: { ...DEFAULT_CARDS_UI, view: cardsNext },
        }, true)
      }}
    >
      {tabView ? tabView.content : (<>
      {/* Pasek „Pokaż” — widoki (przyciski) i przełączniki (pola wyboru); ikonki form z prawej, gdzie jest wybór. */}
      <KvViewBar<View>
        ariaLabel="Pokaż — lista klubów"
        active={view}
        onChange={(next) => {
          setExpandedKey(null)
          setOpenGroups(new Set())
          // Nowy widok zaczyna się od tabeli (zasada serwisu, decyzja użytkownika 2026-12-16).
          update({ view: next, sort: null, dir: 'desc', show: null, as: 'table', mshow: null, eg: null, smooth: false })
        }}
        options={viewOptions}
        toggles={viewToggles}
        presentation={presentationOptions.length > 0 ? (
          <KvPresentationSwitch
            active={presentation}
            options={presentationOptions}
            onChange={(next) => update(next === 'eleven'
              // Jedenastka rozwiniętego klubu (jak u Trenerów); bez rozwiniętego — pierwszy klub z listy.
              ? { as: 'eleven', eg: clubRows.some((row) => row.club.id === expandedKey) ? expandedKey : null }
              : { as: next === 'map' ? 'map' : next === 'chart' ? 'chart' : 'table', mshow: null, smooth: false })}
          />
        ) : undefined}
      />
      {mapOn ? (
        <KvViewBar<MapShow> label="Na mapie" ariaLabel="Pokaż na mapie" active={mapShow} onChange={selectMapShow} options={MAP_SHOW_OPTIONS} />
      ) : null}
      {/* Wykres Wg lat — jedna miara, w belce „Na wykresie” tylko pole Wygładź. */}
      {smoothAvailable ? (
        <KvViewBar<never>
          label="Na wykresie"
          ariaLabel="Na wykresie — wygładzanie"
          active={null}
          onChange={() => {}}
          options={[]}
          toggles={[{
            key: 'smooth',
            label: SMOOTH_LABEL,
            title: smoothToggleTitle('występy w klubach zagranicznych i wszystkie występy'),
            active: ui.smooth,
            onToggle: () => update({ smooth: !ui.smooth }),
          }]}
        />
      ) : null}
      {renderContent()}
      </>)}
    </KvCardLayout>
  )
}
