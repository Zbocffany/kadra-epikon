'use client'

// Karta Kluby (Kadra V2) na wspólnym szkielecie KvCardLayout — według wzoru kart Piłkarze, Trenerzy i Sędziowie (przebudowa
// 2026-12-23, decyzja użytkownika: „Na razie zrób Ogólne wg Twojej propozycji”). Przełącznik pod tytułem: Polska (kluby
// reprezentantów Polski) / Rywale (kluby zawodników rywali). Klub z dnia meczu (zbiór player-clubs), występy, gole
// i asysty z faktów piłkarzy (te same co na karcie Piłkarze).
// Zakładka Ogólne:
// - kolumny Zawodnicy · Mecze · Występy · Gole · Asysty (na start ▼ Występy); przy nazwie — flaga kraju klubu (obecny kraj
//   miasta), dopisek „1 dawna nazwa” (nazwy z latami w dymku) i okres w nawiasie (lata meczów z zawodnikiem klubu, wg
//   filtrów; tylko komputer);
// - telefon: „Według” + kolumna stała Zawodnicy + zmienna (na start Występy);
// - pasek „Pokaż”: Wszystkie / Wg krajów (kraj klubu) / Wg lat / Wg dekad (w roku — kluby z występami z tego roku, liczby
//   z tego roku); przełączniki „>1” (kluby z więcej niż jednym zawodnikiem) i — tylko Polska — Polskie / Zagraniczne (kraj
//   klubu w dniu meczu: Pogoń Lwów w 1921 r. to klub polski; wykluczają się nawzajem);
// - rozwinięcie wiersza — zawodnicy klubu z występami, golami, asystami i latami gry w kadrze jako gracze klubu;
// - formy (ikonki, na start zawsze tabela): Wszystkie → mapa świata (kraje klubów; Europa na start), Polska → Wg lat /
//   Wg dekad → wykres udziału występów w klubach zagranicznych.
// „Konfederacja rywala” działa jak na każdej karcie — rywal Polski w meczu.

import { Fragment, useEffect, useMemo, useState } from 'react'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import dynamic from 'next/dynamic'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import CountryFlag from '@/components/CountryFlag'
import { ShirtIcon } from '@/components/kadra-v2/KadraV2Icons'
import { KvDivider, type KvStatsItem, type KvTab } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvCardLayout, KvModeSwitch, KvPanelMessage, KvShowMore, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
import { KvExpandChevron, KvExpansion, KvExpansionLink, kvGroupRowClass, kvOrderExpansion } from '@/components/kadra-v2/KadraV2Expand'
import { kvPresentationLabel, KvPresentationSwitch, type KvPresentation } from '@/components/kadra-v2/KadraV2Presentation'
import type { WorldMapFrame, WorldMapMetric, WorldMapRegion } from '@/components/kadra-v2/KvWorldMap'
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
import { formatDate } from '@/lib/matches/display'
import {
  allowedMatches,
  buildMatchFilterOptions,
  cascadeVenueSelection,
  countActiveMatchFilters,
  EMPTY_MATCH_FILTERS,
  readMatchFilters,
  writeMatchFilters,
  type MatchFilterState,
  type Perspective,
} from '@/lib/public/filters/matchFilters'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import { tournamentYears } from '@/lib/public/matches/tournaments'
import type { PublicPlayer } from '@/lib/public/players/players'
import { displayName, POLISH_COLLATOR, shortDisplayName } from '@/lib/public/people'
import { careerDecade, decadeOfYear } from '@/lib/public/decades'
import { formatNumber, formatYearRange, normalizeText, pluralPl } from '@/lib/public/format'
import {
  buildClubRows,
  clubAppearanceYears,
  foreignShare,
  groupClubsByCountry,
  groupClubsByPeriod,
  narrowClubPeriodGroup,
  sumClubStats,
  type ClubCountryGroup,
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
type Tab = 'general'
type View = 'all' | 'countries' | 'years' | 'decades'
// Próg „>1” — kluby z więcej niż jednym zawodnikiem (w widokach Wg lat / Wg dekad — w danym okresie).
type MinPlayers = 'all' | 'gt1'
// Polskie / Zagraniczne (tylko Polska): kraj klubu w dniu meczu.
type Location = 'all' | ClubLocation
type StatKey = 'players' | 'matches' | 'appearances' | 'goals' | 'assists'
// period — rok / dekada (tylko widoki Wg lat / Wg dekad; przycisk nad nazwą).
type SortKey = 'period' | StatKey
// Mapa świata (Wszystkie): miara „Na mapie”.
type MapShow = 'clubs' | 'players' | 'appearances'

const VIEWS: readonly View[] = ['all', 'countries', 'years', 'decades']
const STAT_KEYS: readonly StatKey[] = ['players', 'matches', 'appearances', 'goals', 'assists']
const SORT_KEYS: readonly SortKey[] = ['period', ...STAT_KEYS]
const MAP_SHOW_KEYS: readonly MapShow[] = ['clubs', 'players', 'appearances']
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
  // Forma: tabela, mapa (Wszystkie) albo wykres (Polska → Wg lat / Wg dekad); miara mapy i ujęcie.
  as: 'table' | 'chart' | 'map'
  mshow: MapShow | null
  mregion: WorldMapFrame
}

function parseUiState(search: string): UiState {
  const params = new URLSearchParams(search)
  const rawSort = params.get('sort')
  const rawAs = params.get('as')
  return {
    ...readMatchFilters(params),
    mode: params.get('clubMode') === 'rivals' ? 'rivals' : 'poland',
    tab: 'general',
    view: VIEWS.find((view) => view === params.get('view')) ?? 'all',
    q: params.get('q') ?? '',
    sort: rawSort && (SORT_KEYS as readonly string[]).includes(rawSort) ? (rawSort as SortKey) : null,
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
    show: STAT_KEYS.find((key) => key === params.get('show')) ?? null,
    minPlayers: params.get('min') === '1' ? 'gt1' : 'all',
    loc: params.get('loc') === 'pl' ? 'polish' : params.get('loc') === 'foreign' ? 'foreign' : 'all',
    as: rawAs === 'map' ? 'map' : rawAs === 'chart' ? 'chart' : 'table',
    mshow: MAP_SHOW_KEYS.find((key) => key === params.get('mshow')) ?? null,
    mregion: params.get('mregion') === 'world' ? 'world' : 'europe',
  }
}

function buildSearch(state: UiState): string {
  const params = new URLSearchParams()
  if (state.mode === 'rivals') params.set('clubMode', 'rivals')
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
  }
  const search = params.toString()
  return search ? `?${search}` : ''
}

// ---------------------------------------------------------------------------
// Kolumny (stałe szerokości: kreski w nagłówku i w wierszach stoją w tych samych miejscach)
// ---------------------------------------------------------------------------

type ClubColumn = KvHeadColumn & { key: StatKey; width: string }

function columnsOf(mode: ClubsMode): ClubColumn[] {
  const who = mode === 'poland' ? 'Reprezentanci Polski' : 'Zawodnicy rywali Polski'
  return [
    { key: 'players', label: 'Zawodnicy', title: `${who} z klubu — z co najmniej jednym występem (klub z dnia meczu)`, width: '5.75rem', filters: 'applied' },
    { key: 'matches', label: 'Mecze', title: 'Mecze, w których zagrał co najmniej jeden zawodnik klubu', width: '4.5rem', filters: 'applied' },
    { key: 'appearances', label: 'Występy', title: 'Występy zawodników klubu — zawodnik z trzema meczami to trzy występy', width: '5.25rem', filters: 'applied' },
    { key: 'goals', label: 'Gole', title: 'Gole zawodników klubu (bez serii rzutów karnych)', width: '4rem', filters: 'applied' },
    { key: 'assists', label: 'Asysty', title: 'Asysty zawodników klubu', width: '4.5rem', filters: 'applied' },
  ]
}

const rem = (width: string) => Number.parseFloat(width)
const MOBILE_COL = '4.25rem'
const NAME_MIN = 16

// Telefon: „Według” — pełne nazwy i opis kolejności słowami (liczby: „najwięcej / najmniej”).
const SORT_LABELS: Record<StatKey, string> = {
  players: 'Zawodnicy',
  matches: 'Mecze',
  appearances: 'Występy',
  goals: 'Gole',
  assists: 'Asysty',
}

const CLUB_WORDS = ['klub', 'kluby', 'klubów'] as const
const COUNTRY_WORDS = ['kraj', 'kraje', 'krajów'] as const
const CLUB_MAP_TITLE = 'kraje klubów na mapie (Europa albo cały świat); liczbę na mapie wybierasz w pasku „Na mapie”'
const CLUB_CHART_TITLE = 'udział występów w klubach zagranicznych w kolejnych latach / dekadach (kraj klubu w dniu meczu)'
const MAP_SHOW_OPTIONS: ReadonlyArray<{ key: MapShow; label: string; title: string }> = [
  { key: 'clubs', label: 'Kluby', title: 'Liczba klubów z listy z tego kraju' },
  { key: 'players', label: 'Zawodnicy', title: 'Zawodnicy klubów z tego kraju (bez powtórzeń)' },
  { key: 'appearances', label: 'Występy', title: 'Występy zawodników klubów z tego kraju' },
]

// Mapa świata i wykres — kod pobierany dopiero po wybraniu formy.
const KvWorldMap = dynamic(() => import('@/components/kadra-v2/KvWorldMap'), {
  ssr: false,
  loading: () => <FormLoading text="Wczytywanie mapy…" />,
})
const ClubsForeignChart = dynamic(() => import('@/components/clubs/ClubsForeignChart'), {
  ssr: false,
  loading: () => <FormLoading text="Wczytywanie wykresu…" />,
})

function FormLoading({ text }: { text: string }) {
  return (
    <div className="flex h-[22rem] items-center justify-center rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] text-[15px] text-[var(--kv-text-muted)]">
      {text}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Pomocnicze
// ---------------------------------------------------------------------------

function statValue(stats: ClubStats, key: StatKey): number {
  return stats[key]
}

function compareStats(a: ClubStats, b: ClubStats, key: StatKey, dir: KvSortDir): number {
  const factor = dir === 'desc' ? 1 : -1
  return factor * (statValue(b, key) - statValue(a, key)) || b.appearances - a.appearances
}

function sortRows(rows: ClubRow[], key: StatKey, dir: KvSortDir): ClubRow[] {
  return rows.sort((a, b) => compareStats(a.stats, b.stats, key, dir) || POLISH_COLLATOR.compare(a.club.name, b.club.name))
}

// Wyszukiwanie po obecnej i dawnych nazwach (np. „CWKS” znajduje Legię).
function rowMatchesQuery(row: ClubRow, query: string): boolean {
  return !query || row.club.searchNames.some((name) => normalizeText(name).includes(query))
}

function datesText(first: PublicMatch, last: PublicMatch): string {
  return first.idx === last.idx ? formatDate(first.date) : `${formatDate(first.date)} – ${formatDate(last.date)}`
}

function percentText(share: number): string {
  return `${Math.round(share * 100)}%`
}

// Kraj, flaga, „Wg krajów” i mapa są według dzisiejszych granic (zasada map serwisu, §19) — dymek mówi, które kluby
// w dniu meczu leżały w innym kraju (decyzja użytkownika 2026-12-23: Ukraina — Pogoń Lwów, Polska w 1921 r.).
function otherCountriesText(entries: ReadonlyArray<{ club: string; name: string; fromYear: number; toYear: number }>, limit: number): string | undefined {
  if (entries.length === 0) return undefined
  const parts = entries.map((entry) => `${entry.club} (${entry.name}, ${formatYearRange(entry.fromYear, entry.toYear)})`)
  const shown = parts.length > limit ? [...parts.slice(0, limit), `i ${parts.length - limit} ${pluralPl(parts.length - limit, 'inny', 'inne', 'innych')}`] : parts
  return `W tym kluby, które w dniu meczu były w innym kraju: ${shown.join(', ')}`
}

// Dymek nazwy klubu: miasto i dzisiejszy kraj, a gdy w dniu meczu był to inny kraj — także on z latami.
function clubPlaceTooltip(row: ClubRow): string | undefined {
  const { club } = row
  const place = club.cityName ? `${club.cityName}${club.countryName ? `, ${club.countryName}` : ''}` : club.countryName
  const then = row.otherCountries.map((other) => `${other.name} (${formatYearRange(other.fromYear, other.toYear)})`).join(', ')
  return [place, then ? `W dniu meczu: ${then}` : null].filter(Boolean).join('\n') || undefined
}

function countWords(appearances: number, goals: number): string {
  return `${formatNumber(appearances)} ${pluralPl(appearances, 'występ', 'występy', 'występów')} · ${formatNumber(goals)} ${pluralPl(goals, 'gol', 'gole', 'goli')}`
}

// Zawodnik w rozwinięciu wiersza klubu: nazwisko (telefon: inicjał imienia), lata gry w kadrze jako gracz klubu (wg
// filtrów), występy, gole, asysty (telefon: tylko liczba z „Według” — występy, gole albo asysty).
function ClubPlayerLine({ entry, basePath, stat }: { entry: ClubPlayerEntry; basePath: string; stat: 'appearances' | 'goals' | 'assists' }) {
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
      <span className="truncate font-semibold">
        <span className="md:hidden">{shortDisplayName(player)}</span>
        <span className="max-md:hidden">{displayName(player)}</span>
        {player.death_date ? <span className="ml-1 font-black text-[var(--kv-text-subtle)]">†</span> : null}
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
  const modeData = data[ui.mode]
  const catalog = modeData?.matches ?? NO_MATCHES
  const players = modeData?.players ?? NO_PLAYERS
  const perspective: Perspective = isPoland ? 'poland' : 'opponent'
  const statsMatches = useMemo(() => catalog.filter((match) => match.isStatsMatch && match.polandSide !== 0 && match.resultType !== 'WALKOVER'), [catalog])

  const view = ui.view
  const periodView = isPeriodView(view)
  const unit = view === 'decades' ? 'decade' : 'year'
  // Forma: mapa tylko w Wszystkich, wykres tylko Polska → Wg lat / Wg dekad (adres z inną formą pokazuje tabelę).
  const presentation: KvPresentation = ui.as === 'map' && view === 'all' ? 'map' : ui.as === 'chart' && isPoland && periodView ? 'chart' : 'table'
  const mapOn = presentation === 'map'
  const chartOn = presentation === 'chart'
  // Polskie / Zagraniczne — tylko Polska i bez wykresu (wykres porównuje obie grupy).
  const location: ClubLocation | null = isPoland && !chartOn && ui.loc !== 'all' ? ui.loc : null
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

  function selectVenue(level: VenueLevel, id: string | null) {
    update(cascadeVenueSelection(statsMatches, level, id))
  }

  const query = normalizeText(ui.q.trim())

  // „Oznacz dekady kolorem”: klub — dekada, w której jego zawodnicy rozegrali najwięcej meczów (ze wszystkich, bez
  // filtrów — stała cecha klubu, jak u osób); rok i dekada — ich dekada; Wg krajów — bez koloru.
  const clubMeaning = kvPersonDecades(`zawodnicy klubu rozegrali najwięcej meczów ${isPoland ? 'w reprezentacji' : 'przeciw Polsce'}`)
  const decadesReason = kvDecadesReason(presentation) ?? (view === 'countries' ? kvDecadesRowsReason('kraje klubów') : undefined)
  const decadesMeaning = periodView ? `${view === 'years' ? 'dekada roku wiersza' : 'dekada wiersza'}; kluby w rozwinięciu — ${clubMeaning}` : clubMeaning
  const decadesStored = useKvDecades()
  const decadesOn = decadesStored && !decadesReason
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

  const defaultSortKey: SortKey = periodView ? 'period' : DEFAULT_STAT
  const requestedSort: SortKey | null = ui.sort && (ui.sort !== 'period' || periodView) ? ui.sort : null
  const sortKey: SortKey = requestedSort ?? defaultSortKey
  const sortDir: KvSortDir = requestedSort ? ui.dir : 'desc'
  // Statystyka do kolejności (rok / dekada — wtedy Występy w środku grupy).
  const statKey: StatKey = sortKey === 'period' ? DEFAULT_STAT : sortKey
  const variableKey: StatKey = sortKey !== 'period' && sortKey !== FIXED_KEY
    ? sortKey
    : ui.show && ui.show !== FIXED_KEY ? ui.show : PHONE_VARIABLE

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

  const clubRows = useMemo(() => (view === 'all' ? sortRows([...listRows], statKey, sortDir) : []), [view, listRows, statKey, sortDir])

  const countryGroups = useMemo<ClubCountryGroup[]>(() => {
    if (view !== 'countries' && !mapOn) return []
    return groupClubsByCountry(listRows)
      .map((group) => ({ ...group, rows: sortRows([...group.rows], statKey, sortDir) }))
      .sort((a, b) => compareStats(a.stats, b.stats, statKey, sortDir) || POLISH_COLLATOR.compare(a.name, b.name))
  }, [view, mapOn, listRows, statKey, sortDir])

  const periodGroups = useMemo<ClubPeriodGroup[]>(() => {
    if (!periodView || !modeData) return []
    const groups: ClubPeriodGroup[] = []
    for (const group of groupClubsByPeriod(players, modeData.clubs, allowed, unit, location)) {
      const narrowed = narrowClubPeriodGroup(group, (row) => rowMatchesQuery(row, query) && (minPlayers === 'all' || row.stats.players > 1))
      if (narrowed) groups.push({ ...narrowed, rows: sortRows([...narrowed.rows], statKey, sortDir) })
    }
    return groups.sort((a, b) =>
      (sortKey === 'period' ? (sortDir === 'desc' ? b.start - a.start : a.start - b.start) : compareStats(a.stats, b.stats, statKey, sortDir))
      || b.start - a.start
    )
  }, [periodView, modeData, players, allowed, unit, location, query, minPlayers, sortKey, statKey, sortDir])

  // --- Ramka statystyk: kluby, ich kraje i zawodnicy (z listy) ---

  const summary = useMemo(() => {
    const countries = new Set(listRows.map((row) => row.club.fifa ?? row.club.countryName ?? 'none'))
    return { clubs: listRows.length, countries: countries.size, players: sumClubStats(listRows).players }
  }, [listRows])

  const activeFilterCount = countActiveMatchFilters(filters) + (ui.q.trim() ? 1 : 0)

  // --- Mapa świata: kraje klubów z listy (te same grupy co „Wg krajów”) ---

  const mapShow: MapShow = ui.mshow ?? (ui.sort === 'players' ? 'players' : ui.sort === 'appearances' ? 'appearances' : 'clubs')
  const mapMetric: WorldMapMetric = { label: MAP_SHOW_OPTIONS.find((option) => option.key === mapShow)?.label ?? 'Kluby', format: formatNumber, integer: true }
  const mapRegions = useMemo<WorldMapRegion[]>(() => {
    if (!mapOn) return []
    return countryGroups.map((group) => {
      const ordered = [...group.rows].sort((a, b) =>
        (mapShow === 'players' ? b.stats.players - a.stats.players : 0) || b.stats.appearances - a.stats.appearances || POLISH_COLLATOR.compare(a.club.name, b.club.name))
      const { stats } = group
      // Zakładka Zawodnicy (pomysł użytkownika 2026-12-23): zawodnicy klubów z tego kraju — występy i gole w tych klubach.
      type PlayerSum = { entry: ClubPlayerEntry; appearances: number; goals: number; clubs: string[]; first: PublicMatch; last: PublicMatch }
      const byPlayer = new Map<string, PlayerSum>()
      for (const row of group.rows) {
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
      const playerRows = [...byPlayer.values()]
        .sort((a, b) => b.appearances - a.appearances || b.goals - a.goals || POLISH_COLLATOR.compare(displayName(a.entry.player), displayName(b.entry.player)))
        .map((sum) => ({
          key: sum.entry.player.id,
          name: displayName(sum.entry.player),
          href: `${basePath}/${sum.entry.player.id}`,
          sub: `${formatYearRange(sum.first.year, sum.last.year)} · ${sum.clubs.join(', ')}`,
          values: [formatNumber(sum.appearances), formatNumber(sum.goals)] as const,
        }))
      const clubRowsOfCountry = ordered.map((row) => ({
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
        key: group.key,
        name: group.name,
        fifa: group.fifa,
        note: otherCountriesText(group.otherCountryClubs, 3),
        value: mapShow === 'players' ? stats.players : mapShow === 'appearances' ? stats.appearances : group.rows.length,
        summary: `${formatNumber(group.rows.length)} ${pluralPl(group.rows.length, ...CLUB_WORDS)} · ${formatNumber(stats.players)} ${pluralPl(stats.players, 'zawodnik', 'zawodników', 'zawodników')} · ${formatNumber(stats.appearances)} ${pluralPl(stats.appearances, 'występ', 'występy', 'występów')}`,
        names: ordered.slice(0, 3).map((row) => row.club.name),
        tiles: [
          ['Kluby', formatNumber(group.rows.length), null],
          ['Zawodnicy', formatNumber(stats.players), null],
          ['Występy', formatNumber(stats.appearances), null],
        ],
        rows: clubRowsOfCountry,
        lists: [
          { key: 'clubs', label: 'Kluby', header: ['Klub', 'Zawodnicy', 'Występy'] as const, rows: clubRowsOfCountry },
          { key: 'players', label: 'Zawodnicy', header: ['Zawodnik', 'Występy', 'Gole'] as const, rows: playerRows },
        ],
      }
    })
  }, [mapOn, countryGroups, mapShow, basePath])

  // „Na mapie”: Zawodnicy i Występy ustawiają też sortowanie tabeli (po powrocie do tabeli lista ułożona według nich).
  function selectMapShow(key: MapShow) {
    if (key === 'players') update({ mshow: key, sort: 'players', dir: 'desc', show: null })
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

  const columns = columnsOf(ui.mode)
  const columnOf = (key: StatKey) => columns.find((column) => column.key === key) ?? columns[0]
  const mobileKeys: StatKey[] = [FIXED_KEY, variableKey]
  const columnsWidth = columns.reduce((sum, column) => sum + rem(column.width), 0)
  // Lp | Klub (okres) | liczby. Telefon: Lp | Klub | Zawodnicy | kolumna zmienna.
  const gridStyle = kvGridStyle(`2.25rem minmax(${NAME_MIN}rem,1fr) ${columnsWidth}rem`, `1.75rem minmax(0,1fr) calc(${MOBILE_COL} + ${MOBILE_COL} + 1px)`)
  const minRem = Math.ceil(2.25 + NAME_MIN + columnsWidth + 0.75 * 3 + 2)
  const ROW_CLASS = `kv-row ${KV_RESPONSIVE_GRID} min-h-[42px] cursor-pointer items-center gap-x-1.5 px-2 py-1.5 md:gap-x-3 md:px-4`
  const headSort = (key: string) => changeSort(key as SortKey)
  const groupLabel = isPoland ? 'Reprezentanci Polski' : 'Zawodnicy rywali'
  const periodColumn: KvHeadColumn = view === 'decades'
    ? { key: 'period', label: 'Dekada', title: 'Dekada meczów — w dekadzie kluby z występami z tych lat. Kolejność: ▼ od najnowszej, ▲ od najstarszej' }
    : { key: 'period', label: 'Rok', title: 'Rok meczów — w roku kluby z występami z tego roku. Kolejność: ▼ od najnowszego, ▲ od najstarszego' }

  // Komórki liczb: kolumny (komputer) i para kolumn telefonu.
  function valueCells(stats: ClubStats) {
    const cell = (key: StatKey, width: string, size: string) => (
      <span
        className={`shrink-0 text-center ${size} tabular-nums ${key === sortKey ? 'font-bold text-[var(--kv-text)]' : 'font-semibold text-[var(--kv-text-muted)]'}`}
        style={{ width }}
      >
        {formatNumber(statValue(stats, key))}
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
  // dopisek o dawnych nazwach i okres w nawiasie (komputer; w roku widoku Wg lat bez okresu — byłby zawsze ten rok),
  // strzałka rozwinięcia.
  function clubName(row: ClubRow, open: boolean, showPeriod: boolean) {
    const { club } = row
    return (
      <span className="flex min-w-0 items-center gap-2">
        <CountryFlag fifaCode={club.fifa} countryName={club.countryName ?? 'Kraj nieznany'} glossy className="h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px]" />
        <SmartPrefetchLink
          href={`/clubs/${club.id}`}
          onClick={(event) => event.stopPropagation()}
          data-tooltip={clubPlaceTooltip(row)}
          className="kv-name truncate text-[16px] font-bold hover:text-[var(--kv-green-bright)]"
        >
          {club.name}
        </SmartPrefetchLink>
        {/* Dopisek zamiast listy „w tym …” (nie mieściła się; decyzja 2026-12-23, jak w karcie Stadiony) — nazwy z latami w dymku. */}
        {row.formerNameYears.length > 0 ? (
          <span
            className="shrink-0 whitespace-nowrap text-[13px] font-semibold text-[var(--kv-text-muted)] max-md:hidden"
            data-tooltip={`Dawne nazwy w meczach na liście: ${row.formerNameYears.map((entry) => `${entry.name} (${formatYearRange(entry.fromYear, entry.toYear)})`).join(', ')}`}
          >
            · {row.formerNameYears.length} {pluralPl(row.formerNameYears.length, 'dawna nazwa', 'dawne nazwy', 'dawnych nazw')}
          </span>
        ) : null}
        {showPeriod ? (
          <span
            className="shrink-0 whitespace-nowrap text-[13px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden"
            data-tooltip={`${row.first.idx === row.last.idx ? 'Mecz' : 'Mecze'} z zawodnikiem klubu (wg filtrów):\n${datesText(row.first, row.last)}`}
          >
            ({formatYearRange(row.first.year, row.last.year)})
          </span>
        ) : null}
        <KvExpandChevron open={open} />
      </span>
    )
  }

  // Rozwinięcie: zawodnicy klubu (od największej liczby występów; przy sortowaniu po golach / asystach — od największej
  // liczby goli / asyst), nad nimi na telefonie okres, dawne nazwy i liczby z kolumn, które się nie mieszczą.
  function renderExpansion(row: ClubRow) {
    const stat = statKey === 'goals' || statKey === 'assists' ? statKey : 'appearances'
    const value = stat === 'goals' ? (entry: ClubPlayerEntry) => entry.goals : stat === 'assists' ? (entry: ClubPlayerEntry) => entry.assists : null
    const hidden: Array<[string, ReactNode]> = [
      ['Okres', formatYearRange(row.first.year, row.last.year)],
      ...(row.formerNameYears.length > 0 ? [['Dawne nazwy', row.formerNameYears.map((entry) => entry.name).join(', ')] as [string, ReactNode]] : []),
      ...columns.filter((column) => !mobileKeys.includes(column.key)).map((column): [string, ReactNode] => [column.label, formatNumber(statValue(row.stats, column.key))]),
    ]
    return (
      <KvExpansion
        key={stat}
        items={kvOrderExpansion(row.players, value)}
        itemKey={(entry) => entry.player.id}
        renderItem={(entry) => <ClubPlayerLine entry={entry} basePath={basePath} stat={stat} />}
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
        footer={<KvExpansionLink href={`/clubs/${row.club.id}`}>Strona klubu</KvExpansionLink>}
        emptyText="Brak zawodników pasujących do filtrów."
      />
    )
  }

  function clubRow(row: ClubRow, index: number, key: string, nested = false) {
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
          {valueCells(row.stats)}
        </div>
        {open ? renderExpansion(row) : null}
      </Fragment>
    )
  }

  function groupRow(key: string, index: number, name: ReactNode, stats: ClubStats, content: () => ReactNode, decade: number | null) {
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
          {valueCells(stats)}
        </div>
        {isOpen ? content() : null}
      </Fragment>
    )
  }

  // Liczba klubów grupy (telefon: sama liczba).
  function clubCount(count: number) {
    return (
      <span className="shrink-0 text-[13px] text-[var(--kv-text-muted)]" data-tooltip-info="Kluby z tej grupy na liście">
        · {formatNumber(count)}<span className="max-md:hidden"> {pluralPl(count, ...CLUB_WORDS)}</span>
      </span>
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
            <CountryFlag fifaCode={group.fifa} countryName={group.name} glossy className="h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px]" />
            <span className="truncate text-[16px] font-bold" data-tooltip={otherCountriesText(group.otherCountryClubs, 8)}>{group.name}</span>
            <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip={`Mecze z zawodnikiem klubu z tego kraju (wg filtrów):\n${datesText(group.first, group.last)}`}>
              ({formatYearRange(group.first.year, group.last.year)})
            </span>
            {clubCount(group.rows.length)}
          </>,
          group.stats,
          () => group.rows.map((row) => clubRow(row, 0, `country:${group.key}:${row.key}`, true)),
          null
        )
      )
      return (
        <>
          {mobileSort()}
          {renderTable(renderHeader(<KvHeadCount count={countryGroups.length} words={COUNTRY_WORDS} />), rows, 0)}
        </>
      )
    }

    if (periodView) {
      if (periodGroups.length === 0) return <KvPanelMessage>Brak klubów pasujących do filtrów.</KvPanelMessage>
      const rows = periodGroups.map((group, index) => {
        const share = isPoland && !location ? foreignShare(group.polishAppearances, group.foreignAppearances) : null
        return groupRow(
          group.key,
          index,
          <>
            <span className="truncate text-[16px] font-bold tabular-nums">{group.label}</span>
            {clubCount(group.rows.length)}
            {share !== null ? (
              <span
                className="shrink-0 whitespace-nowrap text-[13px] text-[var(--kv-text-muted)] max-md:hidden"
                data-tooltip={`Występy w klubach zagranicznych: ${formatNumber(group.foreignAppearances)} z ${formatNumber(group.polishAppearances + group.foreignAppearances)} (kraj klubu w dniu meczu); ${formatNumber(group.foreignClubs)} ${pluralPl(group.foreignClubs, 'klub zagraniczny', 'kluby zagraniczne', 'klubów zagranicznych')}`}
              >
                · {percentText(share)} z zagranicy
              </span>
            ) : null}
          </>,
          group.stats,
          () => group.rows.map((row) => clubRow(row, 0, row.key, true)),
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
          visible.map((row, index) => clubRow(row, index, row.key)),
          clubRows.length - visible.length
        )}
      </>
    )
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  const tabs: KvTab<Tab>[] = [{ key: 'general', label: 'Ogólne', icon: (cls) => <ShirtIcon className={cls} /> }]

  const stats: [KvStatsItem, KvStatsItem, KvStatsItem] = [
    { value: formatNumber(summary.clubs), label: 'Kluby', title: isPoland ? 'Kluby reprezentantów Polski (klub z dnia meczu)' : 'Kluby zawodników rywali Polski (klub z dnia meczu)', filters: 'applied' },
    { value: formatNumber(summary.countries), label: 'Kraje', title: 'Kraje klubów na liście (obecny kraj miasta klubu)', filters: 'applied' },
    { value: formatNumber(summary.players), label: 'Zawodnicy', title: 'Zawodnicy z co najmniej jednym występem (bez powtórzeń)', filters: 'applied' },
  ]

  const viewOptions: Array<{ key: View; label: string; title?: string }> = [
    { key: 'all', label: 'Wszystkie' },
    { key: 'countries', label: 'Wg krajów', title: 'Kraje klubów (obecny kraj miasta klubu) — po rozwinięciu kluby z tego kraju' },
    { key: 'years', label: 'Wg lat', title: 'Lata meczów — po rozwinięciu kluby z występami z tego roku (liczby klubu z tego roku)' },
    { key: 'decades', label: 'Wg dekad', title: 'Dekady meczów — po rozwinięciu kluby z występami z tej dekady (liczby klubu z tej dekady)' },
  ]
  const locationLabels: Record<ClubLocation, string> = { polish: 'Polskie', foreign: 'Zagraniczne' }
  // Przełączniki łączą się z każdym widokiem; Polskie / Zagraniczne wykluczają się nawzajem (zaznaczenie jednego
  // odznacza drugi) i nie ma ich na wykresie — wykres porównuje obie grupy.
  const viewToggles = [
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
    ? [{ key: 'map' as const, title: CLUB_MAP_TITLE }]
    : isPoland && periodView
      ? [{ key: 'chart' as const, title: CLUB_CHART_TITLE }]
      : []

  function renderContent() {
    if (!modeData) {
      return <KvPanelMessage>{dataStatus[ui.mode] === 'error' ? 'Nie udało się wczytać danych. Odśwież stronę.' : 'Wczytywanie klubów…'}</KvPanelMessage>
    }
    if (mapOn) {
      if (listRows.length === 0) return <KvPanelMessage>Brak klubów pasujących do filtrów.</KvPanelMessage>
      return (
        <KvWorldMap
          regions={mapRegions}
          metric={mapMetric}
          frame={ui.mregion}
          onFrameChange={(mregion) => update({ mregion })}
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
    if (chartOn) {
      if (periodGroups.length === 0) return <KvPanelMessage>Brak klubów pasujących do filtrów.</KvPanelMessage>
      return <ClubsForeignChart grouping={unit} groups={chartGroups} onSelect={selectPeriod} marks={unit === 'year' ? tournamentMarks : null} />
    }
    return renderGeneral()
  }

  return (
    <KvCardLayout
      title="Kluby"
      shortTitle="Kluby"
      view={{ label: [viewLabel, kvPresentationLabel(presentation)].filter(Boolean).join(' · '), isDefault: view === 'all' && !toggleOn && presentation === 'table' }}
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
            update({ mode, sort: null, dir: 'desc', show: null, loc: 'all' }, true)
          }}
          options={[
            { key: 'poland', label: 'Polska', title: 'Kluby reprezentantów Polski' },
            { key: 'rivals', label: 'Rywale', title: 'Kluby zawodników, którzy grali przeciw Polsce' },
          ]}
        />
      }
      statsIcon={<ShirtIcon className="h-9 w-9 shrink-0 text-[var(--kv-icon)]" />}
      stats={stats}
      sidebar={
        <>
          <KvFilterSearch value={ui.q} onChange={(q) => update({ q })} placeholder="Szukaj: klub…" ariaLabel="Szukaj klubu" />
          <KvClearFiltersButton count={activeFilterCount} onClick={() => update({ ...EMPTY_MATCH_FILTERS, q: '' })} />
          <MatchFiltersPanel
            state={filters}
            options={filterOptions}
            onChange={(patch) => update(patch)}
            onVenueSelect={selectVenue}
            opponentTitle={isPoland ? 'Rywal' : 'Reprezentacja'}
            periodPinned={<KvDecadesToggle meaning={decadesMeaning} disabledReason={decadesReason} />}
          />
        </>
      }
      tabs={tabs}
      activeTab={ui.tab}
      tabsAriaLabel="Zakładki karty klubów"
      activeFilterCount={activeFilterCount}
      onTabChange={() => undefined}
    >
      {/* Pasek „Pokaż” — widoki (przyciski) i przełączniki (pola wyboru); ikonki form z prawej, gdzie jest wybór. */}
      <KvViewBar<View>
        ariaLabel="Pokaż — lista klubów"
        active={view}
        onChange={(next) => {
          setExpandedKey(null)
          setOpenGroups(new Set())
          // Nowy widok zaczyna się od tabeli (zasada serwisu, decyzja użytkownika 2026-12-16).
          update({ view: next, sort: null, dir: 'desc', show: null, as: 'table', mshow: null })
        }}
        options={viewOptions}
        toggles={viewToggles}
        presentation={presentationOptions.length > 0 ? (
          <KvPresentationSwitch
            active={presentation}
            options={presentationOptions}
            onChange={(next) => update({ as: next === 'map' ? 'map' : next === 'chart' ? 'chart' : 'table', mshow: null })}
          />
        ) : undefined}
      />
      {mapOn ? (
        <KvViewBar<MapShow> label="Na mapie" ariaLabel="Pokaż na mapie" active={mapShow} onChange={selectMapShow} options={MAP_SHOW_OPTIONS} />
      ) : null}
      {renderContent()}
    </KvCardLayout>
  )
}
