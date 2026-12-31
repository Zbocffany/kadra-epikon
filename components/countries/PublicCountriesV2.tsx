'use client'

// Karta Rywale (Kadra V2, do 2026-12-23 „Kraje”) na wspólnym szkielecie KvCardLayout — według wzoru kart Kluby
// i Sędziowie (nowy układ 2026-12-28, tabela 9 punktów zaakceptowana przez użytkownika). Wiersz = reprezentacja rywala;
// poprzednicy doliczani do następcy (ZSRR w wierszu Rosji, RFN w wierszu Niemiec). Liczone z katalogu meczów: rozegrane,
// statystyczne, bez walkowerów (`isCountryStatsMatch`). Filtr „Rywal” wyszarzony — lista to rywale.
// Zakładka Ogólne (pasek „Pokaż”):
// - Wszyscy — Bilans Polski (Mecze · Z · R · P · % zw.), Bramki Polski (+ · − · +/−) i Pkt/mecz; na start od największej
//   liczby meczów (przy równej — Pkt/mecz). Wykres: 20 rywali z największą liczbą meczów (odcinki Z/R/P); mapa świata
//   (Mecze albo Pkt/mecz, Europa / Świat);
// - Wg konfederacji — grupy według konfederacji rywala z dnia meczu (rywal, który zmienił konfederację, jest w obu
//   grupach — każda ze swoimi meczami), na start zwinięte;
// - Pierwszy mecz — pierwszy mecz z każdym rywalem i numer rywala (kolejność pierwszych meczów w całej historii, §22);
//   filtry wybierają, czyje pierwsze mecze widać, liczby wiersza z całej historii (jak Pożegnania w Piłkarzach). Wykres:
//   nowi rywale według dekad pierwszego meczu (wygrany / remis / przegrany pierwszy mecz).
// Przełączniki „>1” / „>5” — więcej niż jeden / pięć meczów z rywalem. Telefon: „Według” + kolumna stała Mecze + jedna
// zmienna (na start Pkt/mecz). Rozwinięcie: bilans u siebie / na wyjeździe / na neutralnym, części wiersza (ZSRR, Rosja)
// i mecze z rywalem; na dole odnośnik do strony rywala (`/countries/[id]` — do przebudowy osobno).
// Zakładki Bramki, Kartki i Zawodnicy (2026-12-29) — moduły RivalGoalsTab, RivalCardsTab i RivalPlayersTab (własny
// stan w adresie `tab=goals` / `tab=cards` / `tab=players`; przebieg meczów pobierany po otwarciu jednej z nich, raz dla
// wszystkich; piłkarze — dopiero w Zawodnikach); części wspólne zakładek — countryParts.tsx.

import { Fragment, useEffect, useMemo, useState } from 'react'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import dynamic from 'next/dynamic'

import CountryFlag from '@/components/CountryFlag'
import { GlobeIcon, PeopleIcon, PitchIcon } from '@/components/kadra-v2/KadraV2Icons'
import { GoalIcon, YellowCardIcon } from '@/components/icons'
import { KvDivider, type KvStatsItem, type KvTab } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvCardLayout, KvChartNameBar, KvPanelMessage, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
import { KvExpansion, KvExpansionLink, kvGroupRowClass, KvMatchLine, kvOrderExpansion } from '@/components/kadra-v2/KadraV2Expand'
import { kvPresentationLabel, KvPresentationSwitch, type KvPresentation, type KvPresentationOption } from '@/components/kadra-v2/KadraV2Presentation'
import type { WorldMapMetric, WorldMapRegion } from '@/components/kadra-v2/KvWorldMap'
import { activeFilterChips, KvClearFiltersButton, KvFilterSearch, MatchFiltersPanel, type VenueLevel } from '@/components/kadra-v2/KadraV2Filters'
import { KvDecadeLegend, KvDecadesToggle, kvDecadeAttr, kvDecadesReason, kvDecadesRowsReason, useKvDecades } from '@/components/kadra-v2/KadraV2Decades'
import {
  formatPointsPerMatch,
  KV_TONE_CLASS,
  KvDiffValue,
  kvGridStyle,
  KvHeadCount,
  KvHeadGroup,
  KvMobileSort,
  type KvHeadColumn,
  type KvMobileSortOption,
  type KvOrderLabels,
  type KvSortDir,
} from '@/components/kadra-v2/KadraV2Table'
import { FormLoading, KvWorldMap } from '@/components/clubs/clubParts'
import type { RivalsBarLegend, RivalsBarRow } from '@/components/countries/RivalsBarsChart'
import { DEFAULT_GOALS_UI, GOALS_VIEWS, parseGoalsUi, useRivalGoalsTab, writeGoalsUi, type GoalsDataStatus, type GoalsUi, type GoalsView } from '@/components/countries/RivalGoalsTab'
import { CARDS_VIEWS, DEFAULT_CARDS_UI, parseCardsUi, useRivalCardsTab, writeCardsUi, type CardsUi, type CardsView } from '@/components/countries/RivalCardsTab'
import { DEFAULT_PLAYERS_UI, parsePlayersUi, PLAYERS_VIEWS, useRivalPlayersTab, writePlayersUi, type PlayersUi, type PlayersView } from '@/components/countries/RivalPlayersTab'
import type { PlayerClubs } from '@/lib/public/clubs/clubs'
import type { PublicPlayer } from '@/lib/public/players/players'
import { matchFlows } from '@/lib/public/matches/results'
import { buildMatchNumbers } from '@/lib/public/matches/numbers'
import type { MatchSummary } from '@/lib/public/matches/summary'
import {
  compareNullable,
  FEDERATION_WORDS,
  FederationGroupName,
  matchesText,
  RIVALS_COLUMN_TITLE,
  MatchScore,
  passesMin,
  percent,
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
import { formatDate } from '@/lib/matches/display'
import { matchCompetitionLabel, matchCompetitionShort, matchCompetitionTooltip } from '@/lib/public/matches/editions'
import {
  allowedMatches,
  buildMatchFilterOptions,
  cascadeVenueSelection,
  countActiveMatchFilters,
  EMPTY_MATCH_FILTERS,
  readMatchFilters,
  writeMatchFilters,
  type MatchFilterState,
} from '@/lib/public/filters/matchFilters'
import { goalsOfSide, otherSide, outcomeForSide, type PublicMatch, type VenueType } from '@/lib/public/matches/catalog'
import { decadeOfYear, decadeRange } from '@/lib/public/decades'
import { POLISH_COLLATOR } from '@/lib/public/people'
import { formatNumber, formatYearRange, normalizeText, pluralPl } from '@/lib/public/format'
import {
  buildCountryRows,
  buildFirstMatchRows,
  compareMatches,
  countryStats,
  groupCountriesByFederation,
  isCountryStatsMatch,
  VENUE_ORDER,
  venueRecords,
  type CountryRow,
  type CountryStats,
  type FirstMatchRow,
  type VenueRecord,
} from '@/lib/public/countries/countries'

// ---------------------------------------------------------------------------
// Typy i stan w URL
// ---------------------------------------------------------------------------

type Tab = 'general' | 'goals' | 'cards' | 'players'
type View = 'all' | 'federations' | 'first'
// rivals — liczba rywali w grupie (tylko Wg konfederacji).
type StatKey = 'rivals' | 'matches' | 'wins' | 'draws' | 'losses' | 'winPct' | 'scored' | 'conceded' | 'diff' | 'ppm'
type SortKey = StatKey | 'number'
// Mapa świata (Wszyscy): liczba na mapie.
type MapShow = 'matches' | 'ppm'
type SortSpec = { readonly keys: readonly SortKey[]; readonly key: SortKey; readonly dir: KvSortDir }

const VIEWS: readonly View[] = ['all', 'federations', 'first']
const STAT_KEYS: readonly StatKey[] = ['rivals', 'matches', 'wins', 'draws', 'losses', 'winPct', 'scored', 'conceded', 'diff', 'ppm']
const SORT_KEYS: readonly SortKey[] = ['number', ...STAT_KEYS]
const MAP_SHOW_KEYS: readonly MapShow[] = ['matches', 'ppm']
// Sortowanie w widoku i stan domyślny (nie trafia do URL): Wszyscy, Wg konfederacji — od największej liczby meczów;
// Pierwszy mecz — od pierwszego rywala (▲ Nr), ▼ — od najnowszego.
const STATS_SORT: SortSpec = { keys: STAT_KEYS.filter((key) => key !== 'rivals'), key: 'matches', dir: 'desc' }
const FEDERATIONS_SORT: SortSpec = { keys: STAT_KEYS, key: 'matches', dir: 'desc' }
const FIRST_SORT: SortSpec = { keys: ['number', 'matches'], key: 'number', dir: 'asc' }

function sortSpecOf(view: View): SortSpec {
  return view === 'first' ? FIRST_SORT : view === 'federations' ? FEDERATIONS_SORT : STATS_SORT
}

// Sortowanie z adresu obowiązuje tylko w widoku, w którym jest dostępne (wartości proste — bez obiektu w komponencie).
function sortAllowed(view: View, key: SortKey | null): key is SortKey {
  return key !== null && sortSpecOf(view).keys.includes(key)
}

// Pierwsze kliknięcie: Nr — od pierwszego rywala, reszta — od największej wartości.
function firstDirOf(key: SortKey): KvSortDir {
  return key === 'number' ? 'asc' : 'desc'
}

const COUNTRIES_PATH = '/countries'

// Filtry meczów (comp, stage, from, to, venue, vcountry, vcity, vstadium, conf) — wspólne dla kart V2; „Rywal” wyszarzony.
type UiState = MatchFilterState & {
  tab: Tab
  view: View
  q: string
  // Zakładki Bramki (RivalGoalsTab), Kartki (RivalCardsTab) i Zawodnicy (RivalPlayersTab) — własny stan; w adresie
  // tylko przy otwartej zakładce.
  goals: GoalsUi
  cards: CardsUi
  players: PlayersUi
  sort: SortKey | null
  dir: KvSortDir
  min: MinMatches
  // Telefon: statystyka w kolumnie zmiennej, gdy „Według” wskazuje kolumnę stałą (Mecze) — ostatnio wybrana.
  show: StatKey | null
  // Forma (Wszyscy — wykres albo mapa, Pierwszy mecz — wykres), miara „Na mapie” i ujęcie mapy (Europa na start).
  as: KvPresentation
  mshow: MapShow | null
  mregion: 'europe' | 'world'
}

function parseUiState(search: string): UiState {
  const params = new URLSearchParams(search)
  const rawTab = params.get('tab')
  const tab: Tab = rawTab === 'goals' || rawTab === 'cards' || rawTab === 'players' ? rawTab : 'general'
  // Pola Ogólnych tylko z adresu Ogólnych (adresy pozostałych zakładek mają własne view / sort / as).
  const general = tab === 'general' ? params : new URLSearchParams()
  const rawSort = general.get('sort')
  const rawAs = general.get('as')
  return {
    ...readMatchFilters(params),
    tab,
    view: VIEWS.find((key) => key === general.get('view')) ?? 'all',
    q: params.get('q') ?? '',
    goals: tab === 'goals' ? parseGoalsUi(params) : DEFAULT_GOALS_UI,
    cards: tab === 'cards' ? parseCardsUi(params) : DEFAULT_CARDS_UI,
    players: tab === 'players' ? parsePlayersUi(params) : DEFAULT_PLAYERS_UI,
    sort: rawSort && (SORT_KEYS as readonly string[]).includes(rawSort) ? (rawSort as SortKey) : null,
    dir: general.get('dir') === 'asc' ? 'asc' : 'desc',
    min: readMinMatches(general.get('min')),
    show: STAT_KEYS.find((key) => key === general.get('show')) ?? null,
    as: rawAs === 'chart' ? 'chart' : rawAs === 'map' ? 'map' : 'table',
    mshow: MAP_SHOW_KEYS.find((key) => key === general.get('mshow')) ?? null,
    mregion: general.get('mregion') === 'world' ? 'world' : 'europe',
  }
}

// Stan Ogólnych na start (przy zmianie zakładki).
const GENERAL_DEFAULTS = { view: 'all', sort: null, dir: 'desc', min: 'all', show: null, as: 'table', mshow: null, mregion: 'europe' } as const satisfies Partial<UiState>

function buildSearch(state: UiState): string {
  const params = new URLSearchParams()
  if (state.tab !== 'general') {
    params.set('tab', state.tab)
    if (state.q.trim()) params.set('q', state.q.trim())
    writeMatchFilters(params, state)
    if (state.tab === 'goals') writeGoalsUi(params, state.goals)
    else if (state.tab === 'cards') writeCardsUi(params, state.cards)
    else writePlayersUi(params, state.players)
    return `?${params.toString()}`
  }
  if (state.view !== 'all') params.set('view', state.view)
  if (state.q.trim()) params.set('q', state.q.trim())
  writeMatchFilters(params, state)
  if (state.sort) {
    params.set('sort', state.sort)
    params.set('dir', state.dir)
  }
  writeMinMatches(params, state.min)
  if (state.show) params.set('show', state.show)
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

// summary — nazwa w linijce nad meczami w rozwinięciu na telefonie (gdy inna niż napis kolumny).
type RivalColumn = KvHeadColumn & { key: StatKey; width: string; summary?: string }
type ColumnGroup = { label: string; columns: RivalColumn[] }

const COL: Record<StatKey, RivalColumn> = {
  rivals: { key: 'rivals', label: 'Rywale', title: RIVALS_COLUMN_TITLE, width: '4.25rem', filters: 'applied' },
  matches: { key: 'matches', label: 'Mecze', title: 'Mecze Polski z rywalem (z dawnymi państwami, np. ZSRR w wierszu Rosji); w dymku liczby — bilans u siebie, na wyjeździe i na neutralnym', width: '4rem', filters: 'applied' },
  wins: { key: 'wins', label: 'Z', title: 'Zwycięstwa Polski', width: '2.75rem', tone: 'win', filters: 'applied' },
  draws: { key: 'draws', label: 'R', title: 'Remisy (także mecze rozstrzygnięte w karnych)', width: '2.75rem', tone: 'draw', filters: 'applied' },
  losses: { key: 'losses', label: 'P', title: 'Porażki Polski', width: '2.75rem', tone: 'loss', filters: 'applied' },
  winPct: { key: 'winPct', label: '% zw.', title: 'Odsetek zwycięstw Polski: zwycięstwa / mecze (karne = remis)', width: '4.25rem', filters: 'applied', summary: '% zwycięstw' },
  scored: { key: 'scored', label: '+', title: 'Bramki zdobyte przez Polskę', width: '2.75rem', filters: 'applied', summary: 'Bramki +' },
  conceded: { key: 'conceded', label: '−', title: 'Bramki stracone przez Polskę', width: '2.75rem', filters: 'applied', summary: 'Bramki −' },
  diff: { key: 'diff', label: '+/−', title: 'Różnica bramek Polski', width: '3rem', filters: 'applied' },
  ppm: { key: 'ppm', label: 'Pkt/mecz', title: 'Średnia punktów Polski na mecz z rywalem (3 za zwycięstwo, 1 za remis; karne = remis)', width: '5rem', filters: 'applied' },
}
const COLUMN_GROUPS: ColumnGroup[] = [
  { label: 'Bilans Polski', columns: [COL.matches, COL.wins, COL.draws, COL.losses, COL.winPct] },
  { label: 'Bramki Polski', columns: [COL.scored, COL.conceded, COL.diff] },
  { label: '', columns: [COL.ppm] },
]
const ALL_COLUMNS = COLUMN_GROUPS.flatMap((group) => group.columns)
// Wg konfederacji — na początku kolumna Rywale (dawniej dopisek „· 54 rywale” przy nazwie, uwaga użytkownika 2026-12-29).
const FEDERATION_GROUPS: ColumnGroup[] = [{ label: '', columns: [COL.rivals] }, ...COLUMN_GROUPS]
const rem = (width: string) => Number.parseFloat(width)
const groupWidth = (columns: readonly RivalColumn[]) => `${columns.reduce((sum, column) => sum + rem(column.width), 0)}rem`

const NUMBER_TITLE = 'Numer rywala — kolejność pierwszych meczów z rywalami w całej historii (bez filtrów)'
const NUMBER_COLUMN: KvHeadColumn = { key: 'number', label: 'Nr', title: NUMBER_TITLE, filters: 'ignored' }
// Pierwszy mecz: Mecze — wszystkie mecze z rywalem (cała historia, jak numer).
const FIRST_MATCHES_COLUMN: RivalColumn = { ...COL.matches, title: 'Wszystkie mecze Polski z rywalem — z całej historii, bez filtrów (filtry wybierają tylko, czyje pierwsze mecze widać); w dymku liczby — bilans u siebie, na wyjeździe i na neutralnym', filters: 'ignored' }

// Telefon: „Według” — pełne nazwy (zaczynają się od napisu z nagłówka) i opis kolejności słowami.
const SORT_LABELS: Record<SortKey, string> = {
  rivals: 'Rywale (w konfederacji)',
  number: 'Nr (kolejność rywali)',
  matches: 'Mecze',
  wins: 'Z (zwycięstwa Polski)',
  draws: 'R (remisy)',
  losses: 'P (porażki Polski)',
  winPct: '% zw. (odsetek zwycięstw)',
  scored: '+ (bramki zdobyte)',
  conceded: '− (bramki stracone)',
  diff: '+/− (różnica bramek)',
  ppm: 'Pkt/mecz (punkty Polski na mecz)',
}
const ORDER_LABELS: Partial<Record<SortKey, KvOrderLabels>> = {
  number: { desc: 'od najnowszego', asc: 'od pierwszego' },
}

// Telefon: kolumna stała (Mecze) + zmienna (na start Pkt/mecz).
const MOBILE_COL = '3.25rem'
const MOBILE_WIDE_COL = '4.25rem'
const PHONE_VARIABLE: StatKey = 'ppm'

const VIEW_OPTIONS: ReadonlyArray<{ key: View; label: string; title?: string }> = [
  { key: 'all', label: 'Wszyscy' },
  {
    key: 'federations',
    label: 'Wg konfederacji',
    title: 'Rywale według konfederacji z dnia meczu — po rozwinięciu rywale z tej konfederacji. Rywal, który zmienił konfederację, jest w obu grupach, każda ze swoimi meczami',
  },
  {
    key: 'first',
    label: 'Pierwszy mecz',
    title: 'Pierwszy mecz Polski z każdym rywalem. Nr — kolejność pierwszych meczów w całej historii; filtry wybierają, czyje pierwsze mecze widać, a Mecze i rozwinięcie są z całej historii',
  },
]

const MAP_SHOW_OPTIONS: ReadonlyArray<{ key: MapShow; label: string; title: string }> = [
  { key: 'matches', label: 'Mecze', title: 'Mecze Polski z rywalem' },
  { key: 'ppm', label: 'Pkt/mecz', title: 'Punkty Polski na mecz z rywalem (3 za zwycięstwo, 1 za remis; karne = remis). Przy rywalu z jednym–dwoma meczami kolor skrajny — podstawa w dymku' },
]

const CHART_TITLES: Record<'all' | 'first', string> = {
  all: '20 rywali z największą liczbą meczów — bilans Polski z każdym (ta sama lista co tabela)',
  first: 'nowi rywale według dekad pierwszego meczu — wygrany, zremisowany albo przegrany pierwszy mecz',
}
// Druga belka „Na wykresie” — każdy wykres pokazuje jedną rzecz: jeden zapalony przycisk z jej nazwą (§18).
const CHART_NAMES: Record<'all' | 'first', { label: string; title: string }> = {
  all: { label: 'Bilans', title: 'Zwycięstwa, remisy i porażki Polski z rywalem (karne = remis) — długość słupka to liczba meczów' },
  first: { label: 'Wynik pierwszego meczu', title: 'Nowi rywale w każdej dekadzie i jak skończył się pierwszy mecz z nimi (karne = remis) — długość słupka to liczba rywali' },
}
const MAP_TITLE = 'rywale na mapie świata (Europa albo cały świat); liczbę na mapie wybierasz w pasku „Na mapie”'

const OUTCOME_LEGEND: readonly RivalsBarLegend[] = [
  { key: 'W', label: 'Zwycięstwa', color: 'var(--kv-chart-win)' },
  { key: 'D', label: 'Remisy', color: 'var(--kv-chart-draw)' },
  { key: 'L', label: 'Porażki', color: 'var(--kv-chart-loss)' },
]
const FIRST_LEGEND: readonly RivalsBarLegend[] = [
  { key: 'W', label: 'Pierwszy mecz wygrany', color: 'var(--kv-chart-win)' },
  { key: 'D', label: 'Remis', color: 'var(--kv-chart-draw)' },
  { key: 'L', label: 'Przegrany', color: 'var(--kv-chart-loss)' },
]
const CHART_SIZE = 20

// Wykres — kod pobierany dopiero po wybraniu formy.
const RivalsBarsChart = dynamic(() => import('@/components/countries/RivalsBarsChart'), {
  ssr: false,
  loading: () => <FormLoading text="Wczytywanie wykresu…" />,
})

// ---------------------------------------------------------------------------
// Pomocnicze
// ---------------------------------------------------------------------------

const VENUE_LABELS: Record<VenueType, string> = { HOME: 'U siebie', AWAY: 'Na wyjeździe', NEUTRAL: 'Na neutralnym' }
const MATCH_POINTS = { W: 3, D: 1, L: 0 } as const

function balanceText(record: { wins: number; draws: number; losses: number }): string {
  return `${record.wins}-${record.draws}-${record.losses}`
}

function winShare(stats: CountryStats): number | null {
  return stats.matches > 0 ? stats.wins / stats.matches : null
}

// Bilans według miejsca meczu (Z-R-P) — tylko miejsca z meczami.
function venueEntries(matches: readonly PublicMatch[]): Array<[VenueType, VenueRecord]> {
  const records = venueRecords(matches)
  return VENUE_ORDER.filter((venue) => records[venue].matches > 0).map((venue) => [venue, records[venue]])
}

function venueTooltip(matches: readonly PublicMatch[]): string | undefined {
  const entries = venueEntries(matches)
  if (entries.length === 0) return undefined
  return `Bilans Polski (Z-R-P):\n${entries.map(([venue, record]) => `${VENUE_LABELS[venue]} ${balanceText(record)}`).join('\n')}`
}

function statValue(stats: CountryStats, key: StatKey): number | null {
  switch (key) {
    case 'wins': return stats.wins
    case 'draws': return stats.draws
    case 'losses': return stats.losses
    case 'winPct': return winShare(stats)
    case 'scored': return stats.scored
    case 'conceded': return stats.conceded
    case 'diff': return stats.scored - stats.conceded
    case 'ppm': return stats.pointsPerMatch
    default: return stats.matches
  }
}

function statCell(stats: CountryStats, key: StatKey): ReactNode {
  if (key === 'diff') return <KvDiffValue value={stats.scored - stats.conceded} />
  if (key === 'ppm') return formatPointsPerMatch(stats.pointsPerMatch)
  if (key === 'winPct') {
    const share = winShare(stats)
    return share === null ? '–' : percent(share)
  }
  return formatNumber(statValue(stats, key) ?? 0)
}


// Przy równych Meczach — wyższe Pkt/mecz; przy równej innej statystyce — więcej meczów; potem nazwa. Rywale — liczba
// rywali grupy (rywal w grupie liczy się jako jeden).
type Comparable = { stats: CountryStats; name: string; rivals?: number }
function compareStats(key: StatKey, dir: KvSortDir) {
  const valueOf = (item: Comparable) => (key === 'rivals' ? item.rivals ?? 1 : statValue(item.stats, key))
  return (a: Comparable, b: Comparable) =>
    compareNullable(valueOf(a), valueOf(b), dir)
    || (key === 'matches' ? compareNullable(a.stats.pointsPerMatch, b.stats.pointsPerMatch, 'desc') : b.stats.matches - a.stats.matches)
    || POLISH_COLLATOR.compare(a.name, b.name)
}


// Rozwinięcie posortowane po statystyce z odpowiednikiem w meczu: na górze mecze z największą wartością.
function matchValueOf(key: SortKey): ((match: PublicMatch) => number) | null {
  const outcome = (match: PublicMatch) => outcomeForSide(match, match.polandSide)
  const scored = (match: PublicMatch) => (match.finalScore ? goalsOfSide(match, match.polandSide) : 0)
  const conceded = (match: PublicMatch) => (match.finalScore ? goalsOfSide(match, otherSide(match.polandSide)) : 0)
  switch (key) {
    case 'wins':
    case 'winPct': return (match) => (outcome(match) === 'W' ? 1 : 0)
    case 'draws': return (match) => (outcome(match) === 'D' ? 1 : 0)
    case 'losses': return (match) => (outcome(match) === 'L' ? 1 : 0)
    case 'scored': return scored
    case 'conceded': return conceded
    case 'diff': return (match) => scored(match) - conceded(match)
    case 'ppm': return (match) => {
      const result = outcome(match)
      return result ? MATCH_POINTS[result] : 0
    }
    default: return null
  }
}

// ---------------------------------------------------------------------------
// Główny komponent
// ---------------------------------------------------------------------------

export type CountriesData = { matches: readonly PublicMatch[] }
// Zbiory zakładki Zawodnicy: piłkarze Polski i rywali, kluby Polaków (Jedenastka).
export type CountriesPlayersKind = 'poland' | 'rivals' | 'clubs'
export type CountriesPlayers = {
  poland: readonly PublicPlayer[] | null
  rivals: readonly PublicPlayer[] | null
  clubs: PlayerClubs | null
  status: Record<CountriesPlayersKind, GoalsDataStatus>
  error: Record<CountriesPlayersKind, string | null>
}

const NO_MATCHES: readonly PublicMatch[] = []

export default function PublicCountriesV2({
  data,
  error,
  initialSearch,
  summaries,
  summariesStatus,
  summariesError,
  onSummariesNeeded,
  players,
  onPlayersNeeded,
}: {
  data: CountriesData | null
  error: string | null
  initialSearch: string
  // Przebieg meczów (zakładka Bramki: rodzaje goli, rzuty karne; Kartki: kartki) — pobierany po otwarciu zakładki.
  summaries: ReadonlyMap<number, MatchSummary> | null
  summariesStatus: GoalsDataStatus
  summariesError: string | null
  onSummariesNeeded: () => void
  // Zakładka Zawodnicy: piłkarze (Polska na start, rywale — po otwarciu ich widoku) i kluby Polaków (Jedenastka).
  players: CountriesPlayers
  onPlayersNeeded: (kind: CountriesPlayersKind) => void
}) {
  const [ui, setUi] = useState<UiState>(() => parseUiState(initialSearch))
  const [expandedKey, setExpandedKey] = useState<string | null>(null)
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set())
  const [visibleCount, setVisibleCount] = useState(KV_PAGE_SIZE)

  // Bramki, Kartki i Zawodnicy → Wszyscy (strzelcy rywala) potrzebują przebiegu meczów; Zawodnicy — piłkarzy (Polacy
  // na start, rywale w ich widoku i na boisku „Rywal”), Jedenastka Polaków — klubów. Także po wejściu przyciskiem
  // Wstecz / Dalej.
  const playersView = ui.tab === 'players' ? ui.players.view : null
  const playersEleven: 'poland' | 'rival' | null = playersView === 'all' && ui.players.as === 'eleven' ? ui.players.eteam : null
  useEffect(() => {
    if (ui.tab === 'goals' || ui.tab === 'cards' || playersView === 'all') onSummariesNeeded()
  }, [ui.tab, playersView, onSummariesNeeded])
  useEffect(() => {
    if (playersView === 'rivals') onPlayersNeeded('rivals')
    else if (playersView) onPlayersNeeded('poland')
    if (playersEleven === 'poland') onPlayersNeeded('clubs')
    if (playersEleven === 'rival') onPlayersNeeded('rivals')
  }, [playersView, playersEleven, onPlayersNeeded])

  useEffect(() => {
    const onPopState = () => setUi(parseUiState(window.location.search))
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  function update(patch: Partial<UiState>, push = false) {
    const next = { ...ui, ...patch }
    const url = `${COUNTRIES_PATH}${buildSearch(next)}`
    if (push) window.history.pushState(null, '', url)
    else window.history.replaceState(null, '', url)
    setUi(next)
    setVisibleCount(KV_PAGE_SIZE)
  }

  const catalog = data?.matches ?? NO_MATCHES
  const countryMatches = useMemo(() => catalog.filter(isCountryStatsMatch), [catalog])
  const goalsTab = ui.tab === 'goals'
  const cardsTab = ui.tab === 'cards'
  const playersTab = ui.tab === 'players'
  const generalTab = ui.tab === 'general'
  const view = ui.view
  const isFirst = view === 'first'
  const min = ui.min
  // Wykres: Wszyscy i Pierwszy mecz; mapa: Wszyscy (adres z inną formą w innym widoku pokazuje tabelę).
  const presentation: KvPresentation = ui.as === 'map' && view === 'all'
    ? 'map'
    : ui.as === 'chart' && view !== 'federations' ? 'chart' : 'table'
  const mapOn = presentation === 'map'
  const chartOn = presentation === 'chart'

  // „Oznacz dekady kolorem”: tylko Pierwszy mecz (wiersz = pierwszy mecz, dekada meczu); w pozostałych widokach wiersze
  // to rywale i konfederacje — bez „kiedy” (zasada 2026-12-18).
  const decadesReason = kvDecadesReason(presentation)
    ?? (view === 'all' ? kvDecadesRowsReason('rywale') : view === 'federations' ? kvDecadesRowsReason('konfederacje i rywale') : undefined)
  const decadesMeaning = 'dekada pierwszego meczu z rywalem'
  const decadesOn = useKvDecades() && !decadesReason

  // Rywal nie dotyczy tej karty (lista to rywale) — filtr wyszarzony i pominięty.
  const { comp, stage, from, to, venue, vcountry, vcity, vstadium, conf } = ui
  const filters = useMemo<MatchFilterState>(
    () => ({ comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp: null }),
    [comp, stage, from, to, venue, vcountry, vcity, vstadium, conf]
  )
  const filterOptions = useMemo(() => buildMatchFilterOptions(countryMatches, filters, 'poland'), [countryMatches, filters])
  const allowed = useMemo(() => allowedMatches(catalog, filters, 'poland'), [catalog, filters])

  function selectVenue(level: VenueLevel, id: string | null) {
    update(cascadeVenueSelection(countryMatches, level, id))
  }

  const query = normalizeText(ui.q.trim())

  // --- Sortowanie widoku ---

  const defaultSortKey: SortKey = isFirst ? FIRST_SORT.key : STATS_SORT.key
  const defaultSortDir: KvSortDir = isFirst ? FIRST_SORT.dir : STATS_SORT.dir
  const requestedSort: SortKey | null = sortAllowed(view, ui.sort) ? ui.sort : null
  const sortKey: SortKey = requestedSort ?? defaultSortKey
  const sortDir: KvSortDir = requestedSort ? ui.dir : defaultSortDir
  const statSortKey: StatKey = sortKey === 'number' ? 'matches' : sortKey

  // Telefon: kolumna stała Mecze + zmienna — statystyka z „Według”; przy sortowaniu po Meczach zostaje ostatnio wybrana.
  const variableKey: StatKey = sortKey !== 'matches' && sortKey !== 'number'
    ? sortKey
    : ui.show && ui.show !== 'matches' ? ui.show : PHONE_VARIABLE

  // Dwa stany: nowa kolumna = jej pierwszy kierunek, kolejne kliknięcia = odwrócenie. Stan domyślny nie trafia do URL.
  function changeSort(key: SortKey) {
    const nextDir: KvSortDir = sortKey !== key ? firstDirOf(key) : sortDir === 'desc' ? 'asc' : 'desc'
    const show = !isFirst && key === 'matches' && variableKey !== PHONE_VARIABLE ? variableKey : null
    if (key === defaultSortKey && nextDir === defaultSortDir) update({ sort: null, dir: defaultSortDir, show })
    else update({ sort: key, dir: nextDir, show })
  }

  // --- Wiersze z meczów objętych filtrami (Wszyscy, mapa, wykres; Wg konfederacji) ---

  const filteredMatches = useMemo(() => countryMatches.filter((match) => allowed[match.idx] === 1), [countryMatches, allowed])

  const countryRows = useMemo(() => {
    if (!generalTab || view !== 'all') return []
    return buildCountryRows(filteredMatches)
      .filter((row) => rowMatchesQuery(row, query) && passesMin(row.stats.matches, min))
      .sort(compareStats(statSortKey, sortDir))
  }, [generalTab, view, filteredMatches, query, min, statSortKey, sortDir])

  const federationGroups = useMemo(() => {
    if (!generalTab || view !== 'federations') return []
    const narrowed = Boolean(query) || min !== 'all'
    return groupCountriesByFederation(filteredMatches)
      .map((group) => {
        const rows = group.rows.filter((row) => rowMatchesQuery(row, query) && passesMin(row.stats.matches, min)).sort(compareStats(statSortKey, sortDir))
        const matches = rows.flatMap((row) => row.matches).sort(compareMatches)
        return {
          ...group,
          name: group.label,
          rows,
          stats: narrowed ? countryStats(matches) : group.stats,
          rivals: rows.length,
          first: matches[0],
          last: matches[matches.length - 1],
        }
      })
      .filter((group) => group.rows.length > 0)
      .sort(compareStats(statSortKey, sortDir))
  }, [generalTab, view, filteredMatches, query, min, statSortKey, sortDir])

  // --- Zakładki Bramki (RivalGoalsTab) i Kartki (RivalCardsTab): mecze w zakresie filtrów, przebiegi meczów, szukaj ---

  const flows = useMemo(() => (summaries ? matchFlows(countryMatches, summaries) : null), [countryMatches, summaries])
  // Numery meczów reprezentacji (cały katalog) — Kartki → Najwięcej kartek (wiersze — mecze).
  const matchNumbers = useMemo(() => (cardsTab && ui.cards.view === 'most' ? buildMatchNumbers(catalog) : null), [cardsTab, ui.cards.view, catalog])
  const goalsView = useRivalGoalsTab({
    active: goalsTab,
    matches: filteredMatches,
    flows,
    flowsStatus: summariesStatus,
    flowsError: summariesError,
    query,
    filtered: countActiveMatchFilters(filters) > 0,
    state: ui.goals,
    onChange: (patch, push) => update({ goals: { ...ui.goals, ...patch } }, push),
    resetKey: `${COUNTRIES_PATH}${buildSearch(ui)}`,
    loading: data ? null : <KvPanelMessage>{error ? `Nie udało się wczytać danych (${error}). Odśwież stronę.` : 'Wczytywanie rywali…'}</KvPanelMessage>,
  })
  const cardsView = useRivalCardsTab({
    active: cardsTab,
    matches: filteredMatches,
    flows,
    flowsStatus: summariesStatus,
    flowsError: summariesError,
    query,
    filtered: countActiveMatchFilters(filters) > 0,
    state: ui.cards,
    onChange: (patch, push) => update({ cards: { ...ui.cards, ...patch } }, push),
    resetKey: `${COUNTRIES_PATH}${buildSearch(ui)}`,
    loading: data ? null : <KvPanelMessage>{error ? `Nie udało się wczytać danych (${error}). Odśwież stronę.` : 'Wczytywanie rywali…'}</KvPanelMessage>,
    numbers: matchNumbers,
  })
  const rivalPlayersView = useRivalPlayersTab({
    active: playersTab,
    matches: filteredMatches,
    flows,
    flowsStatus: summariesStatus,
    flowsError: summariesError,
    players: { poland: players.poland, rivals: players.rivals },
    playersStatus: { poland: players.status.poland, rivals: players.status.rivals },
    playersError: { poland: players.error.poland, rivals: players.error.rivals },
    clubs: players.clubs,
    query,
    filtered: countActiveMatchFilters(filters) > 0,
    state: ui.players,
    onChange: (patch, push) => update({ players: { ...ui.players, ...patch } }, push),
    resetKey: `${COUNTRIES_PATH}${buildSearch(ui)}`,
    loading: data ? null : <KvPanelMessage>{error ? `Nie udało się wczytać danych (${error}). Odśwież stronę.` : 'Wczytywanie rywali…'}</KvPanelMessage>,
  })
  // Zakładka z własnym modułem (Bramki, Kartki, Zawodnicy) — null w Ogólnych.
  const tabView = goalsTab ? goalsView : cardsTab ? cardsView : playersTab ? rivalPlayersView : null

  // --- Pierwszy mecz: numery z całej historii; filtry wybierają, czyje pierwsze mecze widać ---

  const allFirstRows = useMemo(() => buildFirstMatchRows(countryMatches), [countryMatches])
  const firstRows = useMemo<FirstMatchRow[]>(() => {
    if (!isFirst) return []
    const factor = sortDir === 'asc' ? 1 : -1
    return allFirstRows
      .filter((row) => allowed[row.first.idx] === 1 && rowMatchesQuery(row, query) && passesMin(row.stats.matches, min))
      .sort((a, b) =>
        (sortKey === 'matches' ? compareNullable(a.stats.matches, b.stats.matches, sortDir) : 0)
        || factor * (a.number - b.number))
  }, [isFirst, allFirstRows, allowed, query, min, sortKey, sortDir])

  // --- Wykres ---

  const allChartRows = useMemo<RivalsBarRow[]>(() => {
    if (!chartOn || view !== 'all') return []
    return [...countryRows]
      .sort(compareStats('matches', 'desc'))
      .slice(0, CHART_SIZE)
      .map((row) => {
        const { stats } = row
        const share = winShare(stats)
        return {
          id: row.key,
          name: row.name,
          short: row.name.length > 13 && row.fifa ? row.fifa : row.name,
          segments: [stats.wins, stats.draws, stats.losses],
          value: balanceText(stats),
          lines: [
            `${matchesText(stats.matches)} (${formatYearRange(stats.fromYear, stats.toYear)})${row.predecessors.length ? ` · w tym ${row.predecessors.join(', ')}` : ''}`,
            `Zwycięstwa ${stats.wins}, remisy ${stats.draws}, porażki ${stats.losses}${share === null ? '' : ` (${percent(share)} zwycięstw)`}`,
            `Bramki ${stats.scored}:${stats.conceded} · ${formatPointsPerMatch(stats.pointsPerMatch)} pkt/mecz`,
          ],
        }
      })
  }, [chartOn, view, countryRows])

  // Nowi rywale według dekad pierwszego meczu (dekady jak w widokach Wg dekad: 1921–1930 …); tylko dekady z rywalami.
  const firstChartRows = useMemo<RivalsBarRow[]>(() => {
    if (!chartOn || !isFirst) return []
    const byDecade = new Map<number, FirstMatchRow[]>()
    for (const row of [...firstRows].sort((a, b) => a.number - b.number)) {
      const decade = decadeOfYear(row.first.year)
      const list = byDecade.get(decade) ?? []
      list.push(row)
      byDecade.set(decade, list)
    }
    return [...byDecade.entries()]
      .sort(([a], [b]) => a - b)
      .map(([decade, rows]) => {
        const count = (result: 'W' | 'D' | 'L') => rows.filter((row) => outcomeForSide(row.first, row.first.polandSide) === result).length
        const [wins, draws, losses] = [count('W'), count('D'), count('L')]
        const names = rows.map((row) => row.name)
        return {
          id: String(decade),
          name: decadeRange(decade),
          short: `${decade}–${String(decade + 9).slice(2)}`,
          segments: [wins, draws, losses],
          value: formatNumber(rows.length),
          lines: [
            `${formatNumber(rows.length)} ${pluralPl(rows.length, 'nowy rywal', 'nowych rywali', 'nowych rywali')}: pierwszy mecz wygrany ${wins}, remis ${draws}, przegrany ${losses}`,
            names.length > 6 ? `${names.slice(0, 6).join(', ')} i ${names.length - 6} ${pluralPl(names.length - 6, 'inny', 'innych', 'innych')}` : names.join(', '),
          ],
        }
      })
  }, [chartOn, isFirst, firstRows])

  // Kliknięcie na wykresie → tabela z rozwiniętym wierszem, przewiniętym na środek. Wstecz — wykres.
  function openInTable(expandKey: string, index: number, selector: string) {
    update({ as: 'table' }, true)
    if (index >= KV_PAGE_SIZE) setVisibleCount(Math.ceil((index + 1) / KV_PAGE_SIZE) * KV_PAGE_SIZE)
    setExpandedKey(expandKey)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.querySelector(selector)?.scrollIntoView({ block: 'center' })
    }))
  }

  function selectChartRival(id: string) {
    openInTable(`c:${id}`, countryRows.findIndex((row) => row.key === id), `[data-rival-row="${id}"]`)
  }

  // Dekada → pierwszy w bieżącej kolejności tabeli rywal z tej dekady.
  function selectChartDecade(id: string) {
    const decade = Number(id)
    const index = firstRows.findIndex((row) => decadeOfYear(row.first.year) === decade)
    if (index < 0) return
    const key = firstRows[index].key
    openInTable(`f:${key}`, index, `[data-first-row="${key}"]`)
  }

  // --- Mapa świata (Wszyscy): rywale z listy ---

  // Miara: wybór jawny (`mshow`), inaczej sortowanie tabeli po Pkt/mecz, inaczej Mecze.
  const mapShow: MapShow = ui.mshow ?? (ui.sort === 'ppm' ? 'ppm' : 'matches')
  const mapMetric: WorldMapMetric = mapShow === 'ppm'
    ? { label: 'Pkt/mecz', format: (value) => formatPointsPerMatch(value), integer: false, zeroCounts: true }
    : { label: 'Mecze', format: formatNumber, integer: true }
  const mapRegions = useMemo<WorldMapRegion[]>(() => {
    if (!mapOn) return []
    return countryRows.map((row) => {
      const { stats } = row
      const balance = balanceText(stats)
      const records = venueRecords(row.matches)
      const share = winShare(stats)
      const venueTile = (venue: VenueType): readonly [string, string, string | null] => [
        VENUE_LABELS[venue],
        records[venue].matches > 0 ? balanceText(records[venue]) : '–',
        `Bilans Polski ${VENUE_LABELS[venue].toLowerCase()} (Z-R-P): ${matchesText(records[venue].matches)}`,
      ]
      const first = row.matches[0]
      return {
        key: row.key,
        name: row.name,
        fifa: row.fifa,
        value: mapShow === 'ppm' ? stats.pointsPerMatch : stats.matches,
        basis: mapShow === 'ppm' ? `bilans ${balance} w ${formatNumber(stats.matches)} ${pluralPl(stats.matches, 'meczu', 'meczach', 'meczach')}` : null,
        summary: `${matchesText(stats.matches)} · ${formatYearRange(stats.fromYear, stats.toYear)}`,
        names: [],
        note: row.predecessors.length > 0 ? `W tym mecze z: ${row.predecessors.join(', ')}` : undefined,
        tiles: [
          ['Mecze', formatNumber(stats.matches), first ? `Pierwszy: ${formatDate(first.date)}, ${first.homeTeamName} – ${first.awayTeamName} ${first.finalScore ?? ''}`.trim() : null],
          ['Bilans', balance, `Zwycięstwa ${stats.wins}, remisy ${stats.draws}, porażki ${stats.losses}; bramki ${stats.scored}:${stats.conceded}`],
          ['Pkt/mecz', formatPointsPerMatch(stats.pointsPerMatch), share === null ? null : `${percent(share)} zwycięstw`],
          venueTile('HOME'),
          venueTile('AWAY'),
          venueTile('NEUTRAL'),
        ],
        rows: [...row.matches].reverse().map((match) => ({
          key: match.id,
          name: `${match.homeTeamName} – ${match.awayTeamName}`,
          href: `/matches/${match.id}`,
          sub: [formatDate(match.date), match.venueCityName].filter(Boolean).join(' · '),
          values: [match.finalScore ?? '–', matchCompetitionShort(match)] as const,
        })),
      }
    })
  }, [mapOn, countryRows, mapShow])

  // „Na mapie”: Pkt/mecz i Mecze ustawiają też sortowanie tabeli (po powrocie do tabeli lista ułożona według nich).
  function selectMapShow(key: MapShow) {
    if (key === 'ppm') update({ mshow: key, sort: 'ppm', dir: 'desc', show: null })
    else update({ mshow: key, sort: null, dir: STATS_SORT.dir, show: null })
  }

  // --- Ramka ---

  const summary = useMemo(() => {
    const rows = view === 'all' ? countryRows : federationGroups.flatMap((group) => group.rows)
    const countries = new Set<string>()
    const federations = new Set<string>()
    const matchIds = new Set<string>()
    for (const row of rows) {
      countries.add(row.key)
      for (const match of row.matches) {
        matchIds.add(match.id)
        if (match.opponentFederation) federations.add(match.opponentFederation)
      }
    }
    return { countries: countries.size, federations: federations.size, matches: matchIds.size }
  }, [view, countryRows, federationGroups])

  const firstSummary = useMemo(() => {
    if (!isFirst) return null
    let won = 0
    let latest: FirstMatchRow | null = null
    for (const row of firstRows) {
      if (outcomeForSide(row.first, row.first.polandSide) === 'W') won += 1
      if (!latest || row.number > latest.number) latest = row
    }
    return { count: firstRows.length, won, latest }
  }, [isFirst, firstRows])

  const activeFilterCount = countActiveMatchFilters(filters) + (ui.q.trim() ? 1 : 0)
  const emptyText = 'Brak rywali pasujących do filtrów.'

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

  function expandableRowProps(key: string) {
    return { role: 'button', tabIndex: 0, 'aria-expanded': expandedKey === key, onClick: () => toggle(key), onKeyDown: keyboardToggle(() => toggle(key)) } as const
  }


  // Linijka nad meczami (wszystkie szerokości): bilans według miejsca meczu i części wiersza (ZSRR, Rosja) z bilansami.
  function factsLine(row: CountryRow) {
    const venues = venueEntries(row.matches)
    const parts = row.parts.length > 1 ? [...row.parts].reverse() : []
    if (venues.length === 0 && parts.length === 0) return null
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-[var(--kv-row-border)] px-2 py-2 text-[13px] md:px-4">
        {venues.map(([venueKey, record]) => (
          <span key={venueKey} className="inline-flex items-center gap-1 text-[var(--kv-text-muted)]" data-tooltip={`Bilans Polski ${VENUE_LABELS[venueKey].toLowerCase()} (Z-R-P): ${matchesText(record.matches)}`}>
            {VENUE_LABELS[venueKey]}
            <span className="font-bold tabular-nums text-[var(--kv-text)]">{balanceText(record)}</span>
          </span>
        ))}
        {parts.length > 0 ? (
          <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
            {venues.length > 0 ? <KvDivider className="h-4 self-center" /> : null}
            {/* Od najnowszej części (jak mecze — od najnowszego). */}
            {parts.map((part) => (
              <span key={part.key} className="inline-flex items-center gap-1.5 text-[var(--kv-text-muted)]" data-tooltip={`${part.name}: ${matchesText(part.stats.matches)}, bilans Polski (Z-R-P) ${balanceText(part.stats)}, bramki ${part.stats.scored}:${part.stats.conceded}`}>
                <CountryFlag fifaCode={part.fifa} countryName={part.name} glossy className="h-[11px] w-[16px] shrink-0" />
                {part.name}
                <span className="tabular-nums text-[var(--kv-text-subtle)]">({formatYearRange(part.stats.fromYear, part.stats.toYear)})</span>
                <span className="font-bold tabular-nums text-[var(--kv-text)]">{balanceText(part.stats)}</span>
              </span>
            ))}
          </span>
        ) : null}
      </div>
    )
  }

  function phoneSummary(items: ReadonlyArray<[string, ReactNode]>) {
    return items.length > 0 ? (
      <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-[var(--kv-row-border)] px-2 py-2 text-[13px] md:hidden">
        {items.map(([label, value]) => (
          <span key={label} className="inline-flex items-center gap-1 text-[var(--kv-text-muted)]">
            {label}
            <span className="font-bold tabular-nums text-[var(--kv-text)]">{value}</span>
          </span>
        ))}
      </div>
    ) : null
  }

  // Miasto meczu w rozwinięciu (komputer; telefon — bez niego, wynik ma pierwszeństwo).
  function cityCell(match: PublicMatch): ReactNode {
    return match.venueCityName ? <span className="truncate font-semibold text-[var(--kv-text-muted)] max-md:hidden">{match.venueCityName}</span> : null
  }

  // Rozwinięcie: mecze z rywalem — od najnowszego (Pierwszy mecz — od pierwszego); przy sortowaniu po statystyce
  // z odpowiednikiem w meczu — na górze mecze z największą wartością.
  function renderExpansion(row: CountryRow, hidden: ReadonlyArray<[string, ReactNode]>, chronological = false) {
    const items = chronological ? row.matches : kvOrderExpansion([...row.matches].reverse(), matchValueOf(sortKey))
    return (
      <KvExpansion
        key={chronological ? 'first' : sortKey}
        items={items}
        itemKey={(match) => match.id}
        renderItem={(match) => <KvMatchLine match={match} score={<MatchScore match={match} />} cell={cityCell(match)} />}
        top={factsLine(row)}
        summary={phoneSummary(hidden)}
        footer={<KvExpansionLink href={`/countries/${row.key}`}>Strona rywala</KvExpansionLink>}
      />
    )
  }

  // Tabela: belka nagłówkowa (stała wysokość, przyklejona) + wiersze + „Pokaż więcej”.
  function renderTable(gridStyle: CSSProperties, minRem: number, header: ReactNode, rows: ReactNode, remaining: number) {
    return (
      <RivalsTableFrame
        gridStyle={gridStyle}
        minRem={minRem}
        header={header}
        rows={rows}
        remaining={remaining}
        onMore={() => setVisibleCount((count) => count + KV_PAGE_SIZE)}
        legend={decadesOn ? <KvDecadeLegend meaning={decadesMeaning} /> : null}
      />
    )
  }

  const ROW_CLASS = RIVAL_ROW_CLASS
  const headSort = (key: string) => changeSort(key as SortKey)

  function mobileSort(keys: readonly SortKey[]) {
    const options: KvMobileSortOption<SortKey>[] = keys.map((key) => ({ key, label: SORT_LABELS[key], order: ORDER_LABELS[key] }))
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
  // Render: Wszyscy i Wg konfederacji
  // -------------------------------------------------------------------------

  function renderStats() {
    const grouped = view === 'federations'
    if (grouped ? federationGroups.length === 0 : countryRows.length === 0) return <KvPanelMessage>{emptyText}</KvPanelMessage>
    // Wg konfederacji: kolumna Rywale, nazwa od 12 rem (nazwy grup są krótkie) — tabela mieści się przy 1280 px.
    const columnGroups = grouped ? FEDERATION_GROUPS : COLUMN_GROUPS
    const nameMin = grouped ? 12 : 16
    // Lp | Rywal (okres) | grupy liczb. Telefon: Lp | Rywal | Mecze | kolumna zmienna.
    const desktop = `2.25rem minmax(${nameMin}rem,1fr) ${columnGroups.map((group) => groupWidth(group.columns)).join(' ')}`
    const mobileKeys: StatKey[] = ['matches', variableKey]
    const gridStyle = kvGridStyle(desktop, `2rem minmax(0,1fr) calc(${MOBILE_COL} + ${MOBILE_WIDE_COL} + 1px)`)
    const minRem = Math.ceil(2.25 + nameMin + columnGroups.flatMap((group) => group.columns).reduce((sum, column) => sum + rem(column.width), 0) + 0.75 * (columnGroups.length + 1) + 2)
    const header = (
      <>
        <span />
        {grouped ? (
          // Grupa „Bez konfederacji” nie jest konfederacją — liczba jak w ramce, grupa dopisana.
          <KvHeadCount count={federationGroups.filter((group) => group.key !== 'none').length} words={FEDERATION_WORDS}>
            {federationGroups.some((group) => group.key === 'none') ? ' + bez konfederacji' : null}
          </KvHeadCount>
        ) : <KvHeadCount count={countryRows.length} words={RIVAL_WORDS} />}
        {columnGroups.map((group, index) => (
          <KvHeadGroup key={index} label={group.label} columns={group.columns} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        ))}
        <KvHeadGroup
          columns={mobileKeys.map((key, index) => ({ ...COL[key], width: index === 0 ? MOBILE_COL : MOBILE_WIDE_COL }))}
          activeKey={sortKey}
          dir={sortDir}
          onSort={headSort}
          className="md:hidden"
          sortHint
        />
      </>
    )
    const toneOf = (column: RivalColumn, active: boolean) =>
      column.tone ? KV_TONE_CLASS[column.tone] : active ? 'text-[var(--kv-text)]' : 'text-[var(--kv-text-muted)]'
    // Komórki liczb: grupy (komputer) i para kolumn telefonu; Mecze — w dymku bilans według miejsca meczu. Rywale —
    // tylko w wierszu grupy (`rivals`), w wierszu rywala puste pole.
    const valueCells = (stats: CountryStats, matches: readonly PublicMatch[], rivals: number | null = null) => {
      const cell = (column: RivalColumn, width: string, size: string) => (
        <span
          className={`shrink-0 text-center ${size} tabular-nums ${column.key === sortKey ? 'font-bold' : 'font-semibold'} ${toneOf(column, column.key === sortKey)}`}
          style={{ width }}
          data-tooltip={column.key === 'matches' ? venueTooltip(matches) : undefined}
        >
          {column.key === 'rivals' ? (rivals === null ? '' : formatNumber(rivals)) : statCell(stats, column.key)}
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
            {mobileKeys.map((key, index) => (
              <Fragment key={key}>
                {index > 0 ? <KvDivider className="h-5 self-center" /> : null}
                {cell(COL[key], index === 0 ? MOBILE_COL : MOBILE_WIDE_COL, 'text-[16px]')}
              </Fragment>
            ))}
          </div>
        </>
      )
    }
    // Telefon: nad meczami okres (na komputerze w nawiasie przy nazwie) i liczby z kolumn, które się nie mieszczą.
    const hiddenSummary = (row: CountryRow): Array<[string, ReactNode]> => [
      ['Okres', formatYearRange(row.stats.fromYear, row.stats.toYear)],
      ...ALL_COLUMNS
        .filter((column) => !mobileKeys.includes(column.key))
        .map((column): [string, ReactNode] => [column.summary ?? column.label, statCell(row.stats, column.key)]),
    ]
    const scope = activeFilterCount ? 'wg filtrów' : 'wszystkie mecze'
    const rivalRow = (row: CountryRow, index: number, keyPrefix: string, nested = false) => {
      const key = `${keyPrefix}:${row.key}`
      const open = expandedKey === key
      return (
        <Fragment key={key}>
          <div {...expandableRowProps(key)} data-rival-row={nested ? undefined : row.key} className={`${ROW_CLASS} ${nested ? 'md:pl-8' : ''}`} style={gridStyle}>
            <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{nested ? '' : index + 1}</span>
            <RivalName row={row} open={open} period={periodOf(row, scope)} />
            {valueCells(row.stats, row.matches)}
          </div>
          {open ? renderExpansion(row, hiddenSummary(row)) : null}
        </Fragment>
      )
    }

    if (grouped) {
      const rows = federationGroups.map((group, index) => {
        const isOpen = openGroups.has(group.key)
        const matches = group.rows.flatMap((row) => row.matches)
        return (
          <Fragment key={group.key}>
            <div
              role="button"
              tabIndex={0}
              aria-expanded={isOpen}
              onClick={() => toggleGroup(group.key)}
              onKeyDown={keyboardToggle(() => toggleGroup(group.key))}
              className={`${ROW_CLASS} ${kvGroupRowClass(isOpen)}`}
              style={gridStyle}
            >
              <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{index + 1}</span>
              <FederationGroupName group={group} open={isOpen} scope={scope} />
              {valueCells(group.stats, matches, group.rivals)}
            </div>
            {isOpen ? group.rows.map((row, rowIndex) => rivalRow(row, rowIndex, `fg:${group.key}`, true)) : null}
          </Fragment>
        )
      })
      return (
        <>
          {mobileSort(FEDERATIONS_SORT.keys)}
          {renderTable(gridStyle, minRem, header, rows, 0)}
        </>
      )
    }

    const visible = countryRows.slice(0, visibleCount)
    return (
      <>
        {mobileSort(STATS_SORT.keys)}
        {renderTable(gridStyle, minRem, header, visible.map((row, index) => rivalRow(row, index, 'c')), countryRows.length - visible.length)}
      </>
    )
  }

  // -------------------------------------------------------------------------
  // Render: Pierwszy mecz
  // -------------------------------------------------------------------------

  function renderFirst() {
    if (firstRows.length === 0) return <KvPanelMessage>{emptyText}</KvPanelMessage>
    // Nr | Rywal | Pierwszy mecz (data, wynik) | Rozgrywki | Miasto | Mecze. Telefon: Nr | Rywal | data | wynik.
    const desktop = '2.75rem minmax(11rem,1fr) 13.5rem 9rem 7.5rem 4rem'
    const gridStyle = kvGridStyle(desktop, '2rem minmax(0,1fr) auto auto')
    const minRem = Math.ceil(2.75 + 11 + 13.5 + 9 + 7.5 + 4 + 0.75 * 5 + 2)
    const staticHead = 'self-end truncate pb-0.5 text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]'
    const header = (
      <>
        <KvHeadGroup columns={[NUMBER_COLUMN]} activeKey={sortKey} dir={sortDir} onSort={headSort} />
        <KvHeadCount count={firstRows.length} words={RIVAL_WORDS} />
        <span className={`${staticHead} max-md:hidden`} data-tooltip-info="Pierwszy mecz Polski z rywalem (także z dawnym państwem, np. z Jugosławią w wierszu Serbii) — data i wynik">Pierwszy mecz</span>
        <span className={`${staticHead} max-md:hidden`} data-tooltip-info="Rozgrywki pierwszego meczu">Rozgrywki</span>
        <span className={`${staticHead} max-md:hidden`} data-tooltip-info="Miasto pierwszego meczu">Miasto</span>
        <KvHeadGroup columns={[FIRST_MATCHES_COLUMN]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <span className={`${staticHead} text-center md:hidden`} style={{ gridColumn: 'span 2' }} data-tooltip-info="Data i wynik pierwszego meczu z rywalem">1. mecz</span>
      </>
    )
    const visible = firstRows.slice(0, visibleCount)
    const rows = visible.map((row) => {
      const key = `f:${row.key}`
      const open = expandedKey === key
      const { first } = row
      const asOther = first.opponentCountryName && first.opponentCountryName !== row.name ? first.opponentCountryName : null
      const hidden: Array<[string, ReactNode]> = [
        ['Rozgrywki', matchCompetitionLabel(first)],
        ['Miasto', first.venueCityName ?? '–'],
        ['Mecze', formatNumber(row.stats.matches)],
        ['Bilans', balanceText(row.stats)],
        ['Pkt/mecz', formatPointsPerMatch(row.stats.pointsPerMatch)],
      ]
      return (
        <Fragment key={key}>
          <div {...expandableRowProps(key)} data-first-row={row.key} className={ROW_CLASS} style={gridStyle} {...kvDecadeAttr(decadesOn, decadeOfYear(first.year))}>
            <span className="text-center text-[15px] font-bold tabular-nums text-[var(--kv-text)]" data-tooltip-info={NUMBER_TITLE}>{row.number}</span>
            <RivalName row={row} open={open} period={null} tooltip={asOther ? `Pierwszy mecz — jako ${asOther}` : undefined} />
            <span className="flex items-center justify-between gap-2 max-md:hidden">
              <span className="kv-chip inline-flex w-fit items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(first.date)}</span>
              <MatchScore match={first} />
            </span>
            <span className="truncate text-center text-[14px] font-semibold text-[var(--kv-text-muted)] max-md:hidden" data-tooltip={matchCompetitionTooltip(first)}>
              {matchCompetitionLabel(first)}
            </span>
            <span className="truncate text-[14px] font-semibold text-[var(--kv-text-muted)] max-md:hidden">{first.venueCityName ?? ''}</span>
            <span
              className={`text-center text-[17px] tabular-nums max-md:hidden ${sortKey === 'matches' ? 'font-bold text-[var(--kv-text)]' : 'font-semibold text-[var(--kv-text-muted)]'}`}
              data-tooltip={venueTooltip(row.matches)}
            >
              {formatNumber(row.stats.matches)}
            </span>
            <span className="kv-chip inline-flex w-fit items-center rounded-md px-1.5 py-0.5 text-[12px] font-semibold tabular-nums md:hidden">{formatDate(first.date)}</span>
            <span className="flex justify-end md:hidden"><MatchScore match={first} /></span>
          </div>
          {open ? renderExpansion(row, hidden, true) : null}
        </Fragment>
      )
    })
    return (
      <>
        {mobileSort(FIRST_SORT.keys)}
        {renderTable(gridStyle, minRem, header, rows, firstRows.length - visible.length)}
      </>
    )
  }

  // -------------------------------------------------------------------------
  // Render: wykres i mapa
  // -------------------------------------------------------------------------

  function renderChart() {
    if (isFirst) {
      if (firstChartRows.length === 0) return <KvPanelMessage>{emptyText}</KvPanelMessage>
      return (
        <RivalsBarsChart
          rows={firstChartRows}
          legend={FIRST_LEGEND}
          title="Nowi rywale według dekad pierwszego meczu"
          note="Rywale z listy (te same filtry i przełączniki co tabela) według dekady pierwszego meczu z Polską; odcinki — jak zakończył się pierwszy mecz (karne = remis)."
          hint="pierwszy rywal tej dekady w tabeli"
          onSelect={selectChartDecade}
          ariaLabel="Nowi rywale według dekad pierwszego meczu"
          valueWidth={[48, 40]}
        />
      )
    }
    if (allChartRows.length === 0) return <KvPanelMessage>{emptyText}</KvPanelMessage>
    return (
      <RivalsBarsChart
        rows={allChartRows}
        legend={OUTCOME_LEGEND}
        title="Bilans Polski z rywalami — zwycięstwa, remisy, porażki"
        note={`${allChartRows.length < CHART_SIZE ? 'Wszyscy rywale z listy' : `${CHART_SIZE} rywali z listy z największą liczbą meczów`} — od największej liczby meczów (przy równej — wyższe Pkt/mecz); filtry i przełączniki jak w tabeli.`}
        hint="rywal w tabeli"
        onSelect={selectChartRival}
        ariaLabel="Bilans Polski z rywalami"
      />
    )
  }

  function renderMap() {
    if (countryRows.length === 0) return <KvPanelMessage>{emptyText}</KvPanelMessage>
    return (
      <KvWorldMap
        regions={mapRegions}
        metric={mapMetric}
        frame={ui.mregion}
        onFrameChange={(mregion) => update({ mregion })}
        title="Rywale Polski"
        listTitle="Rywale"
        regionWords={RIVAL_WORDS}
        rowHeader={['Mecz', 'Wynik', 'Rozgrywki']}
        lastWidth="7rem"
        listName="lista meczów"
        offMapTitle="Rywale, których nie ma na mapie"
        offMapNote="Państwo bez następcy i bez kształtu na dzisiejszej mapie — liczone osobno"
        emptyNote={(fifa) => (fifa === 'POL' ? 'Polska — na mapie jej rywale' : `Polska nie grała z tym rywalem${activeFilterCount ? ' w zakresie filtrów' : ''}`)}
        ariaLabel="Mapa rywali Polski"
      />
    )
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  const tabs: KvTab<Tab>[] = [
    { key: 'general', label: 'Ogólne', icon: (cls) => <PitchIcon className={cls} /> },
    { key: 'goals', label: 'Bramki', icon: (cls) => <GoalIcon className={cls} /> },
    { key: 'cards', label: 'Kartki', icon: (cls) => <YellowCardIcon className={cls} />, keepIconColors: true },
    { key: 'players', label: 'Zawodnicy', icon: (cls) => <PeopleIcon className={cls} /> },
  ]

  const latest = firstSummary?.latest ?? null
  const stats: [KvStatsItem, KvStatsItem, KvStatsItem] = isFirst
    ? [
        { value: formatNumber(firstSummary?.count ?? 0), label: 'Rywale', title: 'Rywale na liście — ci, których pierwszy mecz z Polską pasuje do filtrów', filters: 'applied' },
        {
          value: firstSummary && firstSummary.count > 0 ? percent(firstSummary.won / firstSummary.count) : '–',
          label: '1. mecz wygrany',
          title: `Rywale z listy, z którymi Polska wygrała pierwszy mecz (karne = remis): ${formatNumber(firstSummary?.won ?? 0)} z ${formatNumber(firstSummary?.count ?? 0)}`,
          filters: 'applied',
        },
        {
          value: latest ? String(latest.first.year) : '–',
          label: 'Ostatni nowy',
          title: latest
            ? `Ostatni nowy rywal na liście: ${latest.name} — ${formatDate(latest.first.date)}, ${matchCompetitionLabel(latest.first)}, ${latest.first.homeTeamName} – ${latest.first.awayTeamName} ${latest.first.finalScore ?? ''}`.trim()
            : 'Ostatni nowy rywal na liście',
          filters: 'applied',
        },
      ]
    : [
        { value: formatNumber(summary.countries), label: 'Rywale', title: 'Rywale Polski na liście (dawne państwa doliczone do następców, np. ZSRR do Rosji)', filters: 'applied' },
        { value: formatNumber(summary.federations), label: 'Konfederacje', title: 'Konfederacje rywali (przynależność w dniu meczu)', filters: 'applied' },
        { value: formatNumber(summary.matches), label: 'Mecze', title: 'Rozegrane mecze z rywalami z listy (bez walkowerów)', filters: 'applied' },
      ]

  const minTitle = (count: string) => `Tylko rywale z więcej niż ${count} (z uwzględnieniem filtrów; w „Pierwszym meczu” — mecze z całej historii). Łączy się z każdym wyborem w „Pokaż”.`
  const viewToggles = [
    { key: 'gt1', label: '>1', title: minTitle('jednym meczem'), active: min === 'gt1', onToggle: () => update({ min: min === 'gt1' ? 'all' : 'gt1' }) },
    { key: 'gt5', label: '>5', title: minTitle('pięcioma meczami'), active: min === 'gt5', onToggle: () => update({ min: min === 'gt5' ? 'all' : 'gt5' }) },
  ]
  const toggleOn = min !== 'all'
  const viewLabel = [
    view !== 'all' || !toggleOn ? VIEW_OPTIONS.find((option) => option.key === view)?.label ?? null : null,
    toggleOn ? (min === 'gt5' ? '>5' : '>1') : null,
  ].filter(Boolean).join(' · ')

  const presentationOptions: KvPresentationOption[] = view === 'all'
    ? [{ key: 'chart', title: CHART_TITLES.all }, { key: 'map', title: MAP_TITLE }]
    : isFirst ? [{ key: 'chart', title: CHART_TITLES.first }] : []

  return (
    <KvCardLayout
      title="Rywale"
      shortTitle="Rywale"
      view={tabView
        ? { label: tabView.label, isDefault: tabView.isDefault }
        : { label: [viewLabel, kvPresentationLabel(presentation)].filter(Boolean).join(' · '), isDefault: view === 'all' && !toggleOn && presentation === 'table' }}
      activeFilters={activeFilterChips(filters, filterOptions, (patch) => update(patch), { q: ui.q, onClear: () => update({ q: '' }) })}
      statsIcon={<GlobeIcon className="h-9 w-9 shrink-0 text-[var(--kv-icon)]" />}
      stats={tabView ? tabView.stats : stats}
      sidebar={
        <>
          {/* Zawodnicy → Polacy / Zawodnicy rywali: także nazwisko. */}
          {playersTab && ui.players.view !== 'all'
            ? <KvFilterSearch value={ui.q} onChange={(q) => update({ q })} placeholder="Szukaj: rywal, zawodnik…" ariaLabel="Szukaj rywala albo zawodnika" />
            : <KvFilterSearch value={ui.q} onChange={(q) => update({ q })} placeholder="Szukaj: rywal…" ariaLabel="Szukaj rywala" />}
          <KvClearFiltersButton count={activeFilterCount} onClick={() => update({ ...EMPTY_MATCH_FILTERS, q: '' })} />
          <MatchFiltersPanel
            state={filters}
            options={filterOptions}
            onChange={(patch) => update(patch)}
            onVenueSelect={selectVenue}
            periodPinned={<KvDecadesToggle meaning={(cardsTab ? cardsView.decadesMeaning : playersTab ? rivalPlayersView.decadesMeaning : undefined) ?? decadesMeaning} disabledReason={tabView ? tabView.decadesReason : decadesReason} />}
            disabled={{ opp: 'Lista na tej karcie to rywale Polski — wybór rywala nie ma tu zastosowania' }}
          />
        </>
      }
      tabs={tabs}
      activeTab={ui.tab}
      tabsAriaLabel="Zakładki karty Rywale"
      activeFilterCount={activeFilterCount}
      onTabChange={(next) => {
        if (next === ui.tab) return
        setExpandedKey(null)
        setOpenGroups(new Set())
        if (next === 'goals' || next === 'cards') onSummariesNeeded()
        // Widok zostaje, jeśli jest na nowej zakładce (Wszyscy, Wg konfederacji); inaczej — widok na start.
        const current: string = goalsTab ? ui.goals.view : cardsTab ? ui.cards.view : playersTab ? ui.players.view : ui.view
        const keep = <T extends string>(tab: Tab, views: readonly T[]): T => (next === tab && (views as readonly string[]).includes(current) ? (current as T) : views[0])
        update({
          ...GENERAL_DEFAULTS,
          tab: next,
          view: keep<View>('general', VIEWS),
          goals: { ...DEFAULT_GOALS_UI, view: keep<GoalsView>('goals', GOALS_VIEWS) },
          cards: { ...DEFAULT_CARDS_UI, view: keep<CardsView>('cards', CARDS_VIEWS) },
          players: { ...DEFAULT_PLAYERS_UI, view: keep<PlayersView>('players', PLAYERS_VIEWS) },
        }, true)
      }}
    >
      {tabView ? tabView.content : (<>
      {/* Pasek „Pokaż”: widoki (przyciski) i progi „>1” / „>5” (pola wyboru — łączą się z każdym widokiem). */}
      <KvViewBar<View>
        ariaLabel="Pokaż — lista rywali"
        active={view}
        onChange={(next) => {
          setExpandedKey(null)
          // Nowy widok zaczyna się od tabeli (zasada serwisu 2026-12-16); wykres i mapa — po kliknięciu ikonki.
          update({ view: next, sort: null, dir: sortSpecOf(next).dir, show: null, as: 'table', mshow: null })
        }}
        options={VIEW_OPTIONS}
        toggles={viewToggles}
        presentation={presentationOptions.length > 0 ? (
          <KvPresentationSwitch
            active={presentation}
            options={presentationOptions}
            // Mapa od miary na start (jak sortowanie tabeli) — wybór z „Na mapie” nie jest zapamiętywany.
            onChange={(next) => update({ as: next, mshow: null })}
          />
        ) : undefined}
      />
      {mapOn ? (
        <KvViewBar<MapShow> label="Na mapie" ariaLabel="Pokaż na mapie" active={mapShow} onChange={selectMapShow} options={MAP_SHOW_OPTIONS} />
      ) : null}
      {chartOn ? <KvChartNameBar {...CHART_NAMES[isFirst ? 'first' : 'all']} /> : null}
      {!data ? (
        <KvPanelMessage>{error ? `Nie udało się wczytać danych (${error}). Odśwież stronę.` : 'Wczytywanie rywali…'}</KvPanelMessage>
      ) : mapOn ? (
        renderMap()
      ) : chartOn ? (
        renderChart()
      ) : isFirst ? (
        renderFirst()
      ) : (
        renderStats()
      )}
      </>)}
    </KvCardLayout>
  )
}
