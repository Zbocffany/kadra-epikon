'use client'

// Karta Miasta i stadiony (Kadra V2) na wspólnym szkielecie kart Rywale / Kluby (nowy układ 2026-12-30, tabela 9 punktów
// zaakceptowana przez użytkownika). Przełącznik pod tytułem: Miasta / Stadiony (adres /cities albo /stadiums — oba
// punkty menu prowadzą tutaj). Wiersz = miasto albo stadion; kraj = kraj z dnia meczu (Moskwa: ZSRR, potem Rosja).
// Liczone z katalogu meczów: rozegrane, statystyczne, bez walkowerów (`isVenueStatsMatch`).
// Zakładka Ogólne (pasek „Pokaż”):
// - Wszystkie — Bilans Polski (Mecze · Z · R · P · % zw.), Bramki Polski (+ · − · +/−) i Pkt/mecz; w Miastach na początku
//   kolumna Stadiony (w dymku stadiony z meczami). Na start od największej liczby meczów (przy równej — Pkt/mecz).
//   Wykres: 20 miejsc z największą liczbą meczów (odcinki Z/R/P) — jedyny wykres Ogólnych. Średnia frekwencja —
//   w zakładce Frekwencja (decyzja użytkownika 2026-12-30: z Ogólnych usunięta). Mapa (2026-12-30; `KvCityDotMap`):
//   kropka = miasto albo stadion (w punkcie miasta; decyzja użytkownika 2026-12-30 — stadiony w trybie Stadiony, nie
//   jako miara mapy miast), pole ∝ liczbie meczów, ujęcia Europa · Świat · Polska, kliknięcie — szczegóły pod mapą; ta
//   sama lista co tabela (filtry, Polskie / Zagraniczne, „>1” / „>5”, wyszukiwarka);
// - Wg krajów — grupy według kraju z dnia meczu, na start zwinięte, kolumna Miasta / Stadiony (liczba w grupie);
// - Wg miast (tylko Stadiony; wszystkie miasta, także z jednym stadionem — decyzja 2026-12-30) — grupy miast, w środku
//   stadiony, kolumna Stadiony;
// - Pierwszy mecz — pierwszy mecz Polski w każdym miejscu i numer miejsca (kolejność pierwszych meczów w całej historii,
//   §22); filtry wybierają, czyje pierwsze mecze widać, liczby wiersza z całej historii (jak w Rywalach). Bez wykresu
//   (decyzja użytkownika 2026-12-30: wykres nowych miejsc według dekad usunięty).
// Przełączniki „Polskie” / „Zagraniczne” (2026-12-30; kraj miejsca w dniu meczu — jak flaga w wierszu; wykluczają się
// nawzajem; działają też na wykresie, w ramce i w Pierwszym meczu — kraj pierwszego meczu) i „>1” / „>5” — więcej niż
// jeden / pięć meczów w tym miejscu. Telefon: „Według” + kolumna stała Mecze +
// jedna zmienna (na start Pkt/mecz). Rozwinięcie: miasto z kilkoma stadionami — stadiony z latami i bilansem; stadion
// z kilkoma nazwami (albo starym i nowym obiektem) — kolejne nazwy; potem mecze; miasto — „Strona miasta →”.
// Zakładka Frekwencja (oba tryby; 2026-12-31, układ i tabela 9 punktów zaakceptowane przez użytkownika) — ten sam szkielet:
// mecze z liczbą widzów (`hasVenueAttendance`; pole „Z meczami bez kibiców” — także mecze z 0 widzów, 2020–2021),
// widoki Wszystkie · Wg krajów · Wg miast (Stadiony), kolumny Mecze | Widzowie: Średnio ▼ · Rekord · Najmniej · Razem
// (Rekord i Najmniej — jeden mecz, w dymku który; sortowane tylko w jedną stronę, jak w Mecze → Frekwencja). Rozwinięcie:
// miasto z kilkoma stadionami — stadiony z tymi samymi kolumnami (kolejność jak tabela), stadion z kilkoma nazwami —
// nazwy po kolei; mecze po kolei (od pierwszego — widać, jak zmieniały się trybuny), przy każdym liczba widzów. Ramka:
// Miasta / Stadiony · Średnio · Rekord. Wykres (Wszystkie): 20 miejsc, „Na wykresie” Średnio i rekord (pełny słupek
// średniej na bladym tle rekordu) · Razem; mapa: kropki jak w Ogólnych, „Na mapie” Średnio · Razem.
// Zakładka Zawodnicy (oba tryby; 2026-12-31, układ i tabela 9 punktów zaakceptowane przez użytkownika) — moduł
// VenuePlayersTab: Wszyscy (wiersz = miejsce) · Polacy · Zawodnicy rywali (wiersz = zawodnik w miejscu), Jedenastka
// Polaków i jedenastka rywali z flagami reprezentacji.
// Zakładka Urodzeni (tylko Miasta; tabela 9 punktów 2026-12-31 — Wg województw, Polskie / Zagraniczne, mapy) — moduł
// VenueBirthsTab. Części wspólne — venueParts.tsx, z Rywali — countryParts.tsx.

import { Fragment, useEffect, useMemo, useState } from 'react'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import dynamic from 'next/dynamic'

import CountryFlag from '@/components/CountryFlag'
import { PeopleIcon, PersonIcon, PitchIcon, ShirtIcon } from '@/components/kadra-v2/KadraV2Icons'
import { KvDivider, type KvStatsItem, type KvTab } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvCardLayout, KvChartNameBar, KvModeSwitch, KvPanelMessage, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
import { KvExpandChevron, KvExpansion, KvExpansionLink, kvGroupRowClass, KvMatchLine, kvOrderExpansion } from '@/components/kadra-v2/KadraV2Expand'
import { kvPresentationLabel, KvPresentationSwitch, type KvPresentation, type KvPresentationOption } from '@/components/kadra-v2/KadraV2Presentation'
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
  KV_RESPONSIVE_GRID,
  type KvHeadColumn,
  type KvMobileSortOption,
  type KvOrderLabels,
  type KvSortDir,
} from '@/components/kadra-v2/KadraV2Table'
import { countText, FormLoading, PhoneSummary } from '@/components/clubs/clubParts'
import type { CityDot, CityDotFrame } from '@/components/kadra-v2/KvCityDotMap'
import type { MapMetric, MapRow } from '@/components/kadra-v2/KvMapRegions'
import type { RivalsBarLegend, RivalsBarRow } from '@/components/countries/RivalsBarsChart'
import {
  compareNullable,
  datesText,
  matchesText,
  MatchScore,
  passesMin,
  percent,
  readMinMatches,
  RIVAL_ROW_CLASS,
  RivalsTableFrame,
  writeMinMatches,
  type MinMatches,
  type Period,
} from '@/components/countries/countryParts'
import { BIRTHS_VIEWS, DEFAULT_BIRTHS_UI, parseBirthsUi, useVenueBirthsTab, writeBirthsUi, type BirthsData, type BirthsUi, type BirthsView } from '@/components/venues/VenueBirthsTab'
import {
  DEFAULT_VENUE_PLAYERS_UI,
  parseVenuePlayersUi,
  useVenuePlayersTab,
  VENUE_PLAYERS_VIEWS,
  writeVenuePlayersUi,
  type VenuePlayersUi,
  type VenuePlayersView,
} from '@/components/venues/VenuePlayersTab'
import type { GoalsDataStatus } from '@/components/countries/RivalGoalsTab'
import type { PlayerClubs } from '@/lib/public/clubs/clubs'
import { matchFlows } from '@/lib/public/matches/results'
import type { MatchSummary } from '@/lib/public/matches/summary'
import type { PublicPlayer } from '@/lib/public/players/players'
import { CITY_WORDS, COUNTRY_WORDS, placeWords, STADIUM_WORDS, stadiumPhoneLines, VenueFlags, venueMatchesQuery, VenueName } from '@/components/venues/venueParts'
import { formatDate } from '@/lib/matches/display'
import { matchCompetitionLabel, matchCompetitionTooltip } from '@/lib/public/matches/editions'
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
import { goalsOfSide, otherSide, outcomeForSide, type PublicMatch } from '@/lib/public/matches/catalog'
import { decadeOfYear } from '@/lib/public/decades'
import { POLISH_COLLATOR } from '@/lib/public/people'
import { formatNumber, formatYearRange, normalizeText } from '@/lib/public/format'
import {
  buildFirstVenueRows,
  buildVenueRows,
  compareMatches,
  groupStadiumsByCity,
  groupVenuesByCountry,
  hasVenueAttendance,
  isVenueStatsMatch,
  venueAttendance,
  venueLocationOf,
  venueStats,
  type FirstVenueRow,
  type VenueAttendance,
  type VenueFlag,
  type VenueKind,
  type VenueLocation,
  type VenueRow,
  type VenueStats,
} from '@/lib/public/venues/venues'

export type { BirthsData } from '@/components/venues/VenueBirthsTab'

// ---------------------------------------------------------------------------
// Typy i stan w URL
// ---------------------------------------------------------------------------

type Mode = VenueKind
type Tab = 'general' | 'attendance' | 'players' | 'births'
// Zakładki z listą miejsc (wspólny szkielet): Ogólne i Frekwencja (Zawodnicy i Urodzeni — osobne moduły).
type StatsTab = Exclude<Tab, 'births' | 'players'>
const isStatsTab = (tab: Tab): tab is StatsTab => tab === 'general' || tab === 'attendance'
type View = 'all' | 'countries' | 'cities' | 'first'
type BalanceKey = 'matches' | 'wins' | 'draws' | 'losses' | 'winPct' | 'scored' | 'conceded' | 'diff' | 'ppm'
// Frekwencja: średnio, rekord, najmniej, razem (widzowie).
type AttendanceKey = 'attAvg' | 'attMax' | 'attMin' | 'attSum'
// count — kolumna liczby: Miasta → Wszystkie — stadiony miasta; widoki grupujące — miasta / stadiony w grupie.
type StatKey = 'count' | BalanceKey | AttendanceKey
type SortKey = StatKey | 'number'
type SortSpec = { readonly keys: readonly SortKey[]; readonly key: SortKey; readonly dir: KvSortDir }
// Frekwencja → wykres i mapa: średnia (na wykresie na tle rekordu) albo widzowie razem.
type AttendanceMeasure = 'avg' | 'sum'

const VIEWS: readonly View[] = ['all', 'countries', 'cities', 'first']
const STAT_KEYS: readonly StatKey[] = ['count', 'matches', 'wins', 'draws', 'losses', 'winPct', 'scored', 'conceded', 'diff', 'ppm']
const ATTENDANCE_STAT_KEYS: readonly StatKey[] = ['count', 'matches', 'attAvg', 'attMax', 'attMin', 'attSum']
const ALL_STAT_KEYS: readonly StatKey[] = [...STAT_KEYS, 'attAvg', 'attMax', 'attMin', 'attSum']
const SORT_KEYS: readonly SortKey[] = ['number', ...ALL_STAT_KEYS]
const FIRST_SORT: SortSpec = { keys: ['number', 'matches'], key: 'number', dir: 'asc' }
// Rekord i Najmniej — jeden mecz miejsca: tylko w jedną stronę (jak w Mecze → Frekwencja: odwrócony Rekord dawał
// „miejsca, w których największy mecz był najmniejszy”).
const FIXED_DIR: Partial<Record<SortKey, KvSortDir>> = { attMax: 'desc', attMin: 'asc' }

// Widoki trybu i zakładki: „Wg miast” tylko w Stadionach, „Pierwszy mecz” tylko w Ogólnych.
function viewsOf(mode: Mode, tab: StatsTab = 'general'): readonly View[] {
  return VIEWS.filter((view) => (mode === 'stadiums' || view !== 'cities') && (tab === 'general' || view !== 'first'))
}

export const VENUES_PATH: Record<Mode, string> = { cities: '/cities', stadiums: '/stadiums' }

// Filtry meczów (comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp) — wspólne dla kart V2.
type UiState = MatchFilterState & {
  mode: Mode
  tab: Tab
  view: View
  q: string
  // Zakładki Zawodnicy (VenuePlayersTab) i Urodzeni (VenueBirthsTab) — własny stan; w adresie tylko przy otwartej zakładce.
  players: VenuePlayersUi
  births: BirthsUi
  sort: SortKey | null
  dir: KvSortDir
  min: MinMatches
  // „Polskie” / „Zagraniczne” (w adresie loc=pl / loc=foreign).
  loc: VenueLocation | 'all'
  // Telefon: statystyka w kolumnie zmiennej, gdy „Według” wskazuje kolumnę stałą (Mecze) — ostatnio wybrana.
  show: StatKey | null
  // Forma (tylko Wszystkie — wykres; w Miastach także mapa).
  as: KvPresentation
  // Mapa: ujęcie (Europa na start, w adresie mregion=world / poland).
  mregion: CityDotFrame
  // Frekwencja: pole „Z meczami bez kibiców” (empty=1) i miara wykresu / mapy (ashow=sum — widzowie razem).
  empty: boolean
  ashow: AttendanceMeasure
}

function parseUiState(search: string, mode: Mode): UiState {
  const params = new URLSearchParams(search)
  const rawTab = params.get('tab')
  const tab: Tab = rawTab === 'attendance' ? 'attendance' : rawTab === 'players' ? 'players' : mode === 'cities' && rawTab === 'births' ? 'births' : 'general'
  // Pola listy miejsc tylko z adresu Ogólnych i Frekwencji (adresy Zawodników i Urodzonych mają własne view / sort).
  const general = isStatsTab(tab) ? params : new URLSearchParams()
  const rawSort = general.get('sort')
  return {
    ...readMatchFilters(params),
    mode,
    tab,
    view: viewsOf(mode, isStatsTab(tab) ? tab : 'general').find((key) => key === general.get('view')) ?? 'all',
    q: params.get('q') ?? '',
    players: tab === 'players' ? parseVenuePlayersUi(params) : DEFAULT_VENUE_PLAYERS_UI,
    births: tab === 'births' ? parseBirthsUi(params) : DEFAULT_BIRTHS_UI,
    sort: rawSort && (SORT_KEYS as readonly string[]).includes(rawSort) ? (rawSort as SortKey) : null,
    dir: general.get('dir') === 'asc' ? 'asc' : 'desc',
    min: readMinMatches(general.get('min')),
    loc: general.get('loc') === 'pl' ? 'polish' : general.get('loc') === 'foreign' ? 'foreign' : 'all',
    show: ALL_STAT_KEYS.find((key) => key === general.get('show')) ?? null,
    as: general.get('as') === 'chart' ? 'chart' : general.get('as') === 'map' ? 'map' : 'table',
    mregion: general.get('mregion') === 'world' ? 'world' : general.get('mregion') === 'poland' ? 'poland' : 'europe',
    empty: tab === 'attendance' && general.get('empty') === '1',
    ashow: tab === 'attendance' && general.get('ashow') === 'sum' ? 'sum' : 'avg',
  }
}

// Stan listy miejsc na start (przy zmianie zakładki i trybu).
const GENERAL_DEFAULTS = { view: 'all', sort: null, dir: 'desc', min: 'all', loc: 'all', show: null, as: 'table', mregion: 'europe', empty: false, ashow: 'avg' } as const satisfies Partial<UiState>

function buildSearch(state: UiState): string {
  const params = new URLSearchParams()
  if (state.tab === 'births') {
    params.set('tab', 'births')
    if (state.q.trim()) params.set('q', state.q.trim())
    writeMatchFilters(params, state)
    writeBirthsUi(params, state.births)
    return `?${params.toString()}`
  }
  if (state.tab === 'players') {
    params.set('tab', 'players')
    if (state.q.trim()) params.set('q', state.q.trim())
    writeMatchFilters(params, state)
    writeVenuePlayersUi(params, state.players)
    return `?${params.toString()}`
  }
  if (state.tab === 'attendance') params.set('tab', 'attendance')
  if (state.view !== 'all') params.set('view', state.view)
  if (state.q.trim()) params.set('q', state.q.trim())
  writeMatchFilters(params, state)
  if (state.sort) {
    params.set('sort', state.sort)
    params.set('dir', state.dir)
  }
  if (state.loc !== 'all') params.set('loc', state.loc === 'polish' ? 'pl' : 'foreign')
  writeMinMatches(params, state.min)
  if (state.show) params.set('show', state.show)
  if (state.as !== 'table') params.set('as', state.as)
  if (state.as === 'map' && state.mregion !== 'europe') params.set('mregion', state.mregion)
  if (state.tab === 'attendance' && state.empty) params.set('empty', '1')
  if (state.tab === 'attendance' && state.as !== 'table' && state.ashow === 'sum') params.set('ashow', 'sum')

  const search = params.toString()
  return search ? `?${search}` : ''
}

// ---------------------------------------------------------------------------
// Kolumny (stałe szerokości: kreski w nagłówku i w wierszach stoją w tych samych miejscach)
// ---------------------------------------------------------------------------

// summary — nazwa w linijce nad meczami w rozwinięciu na telefonie (gdy inna niż napis kolumny); sortLabel — „Według”.
type VenueColumn = KvHeadColumn & { key: StatKey; width: string; summary?: string; sortLabel?: string }
type ColumnGroup = { label: string; columns: VenueColumn[] }

const COL: Record<BalanceKey, VenueColumn> = {
  matches: { key: 'matches', label: 'Mecze', title: 'Mecze Polski w tym miejscu (rozegrane, bez walkowerów)', width: '4rem', filters: 'applied' },
  wins: { key: 'wins', label: 'Z', title: 'Zwycięstwa Polski', width: '2.75rem', tone: 'win', filters: 'applied' },
  draws: { key: 'draws', label: 'R', title: 'Remisy (także mecze rozstrzygnięte w karnych)', width: '2.75rem', tone: 'draw', filters: 'applied' },
  losses: { key: 'losses', label: 'P', title: 'Porażki Polski', width: '2.75rem', tone: 'loss', filters: 'applied' },
  winPct: { key: 'winPct', label: '% zw.', title: 'Odsetek zwycięstw Polski: zwycięstwa / mecze (karne = remis)', width: '4.25rem', filters: 'applied', summary: '% zwycięstw' },
  scored: { key: 'scored', label: '+', title: 'Bramki zdobyte przez Polskę', width: '2.75rem', filters: 'applied', summary: 'Bramki +' },
  conceded: { key: 'conceded', label: '−', title: 'Bramki stracone przez Polskę', width: '2.75rem', filters: 'applied', summary: 'Bramki −' },
  diff: { key: 'diff', label: '+/−', title: 'Różnica bramek Polski', width: '3rem', filters: 'applied' },
  ppm: { key: 'ppm', label: 'Pkt/mecz', title: 'Średnia punktów Polski na mecz w tym miejscu (3 za zwycięstwo, 1 za remis; karne = remis)', width: '5rem', filters: 'applied' },
}
const COLUMN_GROUPS: ColumnGroup[] = [
  { label: 'Bilans Polski', columns: [COL.matches, COL.wins, COL.draws, COL.losses, COL.winPct] },
  { label: 'Bramki Polski', columns: [COL.scored, COL.conceded, COL.diff] },
  { label: '', columns: [COL.ppm] },
]
const ALL_COLUMNS = COLUMN_GROUPS.flatMap((group) => group.columns)
// Frekwencja: Mecze | Widzowie: Średnio · Rekord · Najmniej · Razem (szerokości jak w Mecze → Frekwencja).
const ATT_COL: Record<'matches' | AttendanceKey, VenueColumn> = {
  matches: {
    key: 'matches',
    label: 'Mecze',
    title: 'Mecze Polski w tym miejscu z podaną liczbą widzów (mecze bez kibiców — tylko z polem „Z meczami bez kibiców”)',
    width: '4rem',
    filters: 'applied',
    sortLabel: 'Mecze (z liczbą widzów)',
  },
  attAvg: { key: 'attAvg', label: 'Średnio', title: 'Średnia liczba widzów na meczu w tym miejscu', width: '5.75rem', filters: 'applied' },
  attMax: { key: 'attMax', label: 'Rekord', title: 'Rekord frekwencji — najwięcej widzów na jednym meczu (który — w dymku liczby); lista zawsze od największej widowni', width: '5.75rem', filters: 'applied' },
  attMin: { key: 'attMin', label: 'Najmniej', title: 'Najmniej widzów na jednym meczu (który — w dymku liczby); lista zawsze od najmniejszej widowni', width: '5.75rem', filters: 'applied' },
  attSum: { key: 'attSum', label: 'Razem', title: 'Widzowie wszystkich meczów w tym miejscu razem', width: '6.75rem', filters: 'applied' },
}
const ATT_COLUMN_GROUPS: ColumnGroup[] = [
  { label: '', columns: [ATT_COL.matches] },
  { label: 'Widzowie', columns: [ATT_COL.attAvg, ATT_COL.attMax, ATT_COL.attMin, ATT_COL.attSum] },
]
const ATT_ALL_COLUMNS = ATT_COLUMN_GROUPS.flatMap((group) => group.columns)
const COLUMNS_OF: Record<StatsTab, Partial<Record<StatKey, VenueColumn>>> = { general: COL, attendance: ATT_COL }
const COUNT_WIDTH = '4.75rem'
const GROUP_TITLE = '(z uwzględnieniem „>1” / „>5” i wyszukiwarki; w wierszach w środku grupy puste pole)'

// Kolumna liczby na początku (jedna na widok, jak Rywale w „Wg konfederacji”); null — widok bez niej. Frekwencja →
// Wszystkie bez kolumny Stadiony (stadiony miasta — w rozwinięciu).
function countColumnOf(mode: Mode, view: View, tab: StatsTab): VenueColumn | null {
  if (view === 'all' && mode === 'cities' && tab === 'general') {
    return { key: 'count', label: 'Stadiony', title: 'Stadiony w tym mieście, na których grała Polska (wg filtrów); w dymku liczby — mecze na każdym', width: COUNT_WIDTH, filters: 'applied', sortLabel: 'Stadiony (w mieście)' }
  }
  if (view === 'countries') {
    return mode === 'cities'
      ? { key: 'count', label: 'Miasta', title: `Miasta z tego kraju na liście ${GROUP_TITLE}`, width: COUNT_WIDTH, filters: 'applied', sortLabel: 'Miasta (w kraju)' }
      : { key: 'count', label: 'Stadiony', title: `Stadiony z tego kraju na liście ${GROUP_TITLE}`, width: COUNT_WIDTH, filters: 'applied', sortLabel: 'Stadiony (w kraju)' }
  }
  if (view === 'cities') {
    return { key: 'count', label: 'Stadiony', title: `Stadiony z tego miasta na liście ${GROUP_TITLE}`, width: COUNT_WIDTH, filters: 'applied', sortLabel: 'Stadiony (w mieście)' }
  }
  return null
}

// Na start: Ogólne — ▼ Mecze, Frekwencja — ▼ Średnio (decyzja użytkownika 2026-12-31, bez progu meczów w kodzie).
function sortSpecOf(mode: Mode, view: View, tab: StatsTab): SortSpec {
  if (view === 'first') return FIRST_SORT
  const keys = tab === 'attendance' ? ATTENDANCE_STAT_KEYS : STAT_KEYS
  return { keys: countColumnOf(mode, view, tab) ? keys : keys.filter((key) => key !== 'count'), key: tab === 'attendance' ? 'attAvg' : 'matches', dir: 'desc' }
}

// Sortowanie z adresu obowiązuje tylko w widoku, w którym jest dostępne (wartości proste — bez obiektu w komponencie).
function sortAllowed(mode: Mode, view: View, tab: StatsTab, key: SortKey | null): key is SortKey {
  return key !== null && sortSpecOf(mode, view, tab).keys.includes(key)
}

// Pierwsze kliknięcie: Nr — od pierwszego miejsca, Najmniej — od najmniejszej widowni, reszta — od największej wartości.
function firstDirOf(key: SortKey): KvSortDir {
  return FIXED_DIR[key] ?? (key === 'number' ? 'asc' : 'desc')
}

const rem = (width: string) => Number.parseFloat(width)
const groupWidth = (columns: readonly VenueColumn[]) => `${columns.reduce((sum, column) => sum + rem(column.width), 0)}rem`

// Telefon: „Według” — pełne nazwy (zaczynają się od napisu z nagłówka) i opis kolejności słowami.
const SORT_LABELS: Record<Exclude<SortKey, 'count'>, string> = {
  number: 'Nr (kolejność miejsc)',
  matches: 'Mecze',
  wins: 'Z (zwycięstwa Polski)',
  draws: 'R (remisy)',
  losses: 'P (porażki Polski)',
  winPct: '% zw. (odsetek zwycięstw)',
  scored: '+ (bramki zdobyte)',
  conceded: '− (bramki stracone)',
  diff: '+/− (różnica bramek)',
  ppm: 'Pkt/mecz (punkty Polski na mecz)',
  attAvg: 'Średnio (średnia widzów na mecz)',
  attMax: 'Rekord (najwięcej widzów na meczu)',
  attMin: 'Najmniej (najmniej widzów na meczu)',
  attSum: 'Razem (widzowie wszystkich meczów)',
}
const ORDER_LABELS: Partial<Record<SortKey, KvOrderLabels>> = {
  number: { desc: 'od najnowszego', asc: 'od pierwszego' },
  attMax: { desc: 'od największej widowni', asc: 'od największej widowni' },
  attMin: { desc: 'od najmniejszej widowni', asc: 'od najmniejszej widowni' },
}

// Telefon: kolumna stała (Mecze) + zmienna (na start Pkt/mecz, we Frekwencji — Średnio). Frekwencja: 4 rem
// (liczby do „98 513”, razem do „3 201 171” — 15 px na telefonie).
const MOBILE_COL = '3.25rem'
const MOBILE_WIDE_COL = '4.25rem'
const MOBILE_ATT_COL = '5.25rem'
const PHONE_VARIABLE: Record<StatsTab, StatKey> = { general: 'ppm', attendance: 'attAvg' }

function viewOptionsOf(mode: Mode, tab: StatsTab): ReadonlyArray<{ key: View; label: string; title?: string }> {
  const place = mode === 'cities' ? 'Miasta' : 'Stadiony'
  const inPlace = mode === 'cities' ? 'w każdym mieście' : 'na każdym stadionie'
  const options: Array<{ key: View; label: string; title?: string }> = [
    { key: 'all', label: 'Wszystkie' },
    {
      key: 'countries',
      label: 'Wg krajów',
      title: `${place} według kraju z dnia meczu — po rozwinięciu ${mode === 'cities' ? 'miasta' : 'stadiony'} z tego kraju. Miejsce, które leżało w kilku państwach (Moskwa: ZSRR, potem Rosja), jest w obu grupach, każda ze swoimi meczami`,
    },
  ]
  if (mode === 'stadiums') {
    options.push({ key: 'cities', label: 'Wg miast', title: 'Stadiony według miasta — po rozwinięciu stadiony tego miasta (sortowanie po kolumnie Stadiony wyciąga na górę miasta z kilkoma)' })
  }
  if (tab === 'attendance') return options
  options.push({
    key: 'first',
    label: 'Pierwszy mecz',
    title: `Pierwszy mecz Polski ${inPlace}. Nr — kolejność pierwszych meczów w całej historii; filtry wybierają, czyje pierwsze mecze widać, a Mecze i rozwinięcie są z całej historii`,
  })
  return options
}

// Druga belka „Na wykresie” — każdy wykres pokazuje jedną rzecz: jeden zapalony przycisk z jej nazwą (§18).
const CHART_NAME = { label: 'Bilans', title: 'Zwycięstwa, remisy i porażki Polski w tym miejscu (karne = remis) — długość słupka to liczba meczów' }

const OUTCOME_LEGEND: readonly RivalsBarLegend[] = [
  { key: 'W', label: 'Zwycięstwa', color: 'var(--kv-chart-win)' },
  { key: 'D', label: 'Remisy', color: 'var(--kv-chart-draw)' },
  { key: 'L', label: 'Porażki', color: 'var(--kv-chart-loss)' },
]

const CHART_SIZE = 20

// Wiersz w rozwinięciu w kolumnach tabeli (Frekwencja: stadiony miasta, nazwy stadionu) — bez podświetlenia i kursora
// wiersza do kliknięcia (nic się nie rozwija).
const EXPANSION_GRID_ROW = `${KV_RESPONSIVE_GRID} min-h-[36px] items-center gap-x-1.5 border-t border-[var(--kv-row-border)] px-2 py-1 first:border-t-0 md:gap-x-3 md:px-4`

// Wykres — kod pobierany dopiero po wybraniu formy.
const RivalsBarsChart = dynamic(() => import('@/components/countries/RivalsBarsChart'), {
  ssr: false,
  loading: () => <FormLoading text="Wczytywanie wykresu…" />,
})

// Mapa miast i stadionów — jak wykres, dopiero po wybraniu formy (granice krajów i d3).
const KvCityDotMap = dynamic(() => import('@/components/kadra-v2/KvCityDotMap'), {
  ssr: false,
  loading: () => <FormLoading text="Wczytywanie mapy…" />,
})

// Frekwencja: belka „Na wykresie” / „Na mapie” z wyborem miary (decyzje użytkownika 2026-12-31).
const ATT_CHART_OPTIONS: ReadonlyArray<{ key: AttendanceMeasure; label: string; title: string }> = [
  { key: 'avg', label: 'Średnio i rekord', title: 'Pełny słupek — średnia liczba widzów na meczu, blade tło — rekord (najwięcej widzów na jednym meczu); 20 miejsc z najwyższą średnią' },
  { key: 'sum', label: 'Razem', title: 'Widzowie wszystkich meczów razem; 20 miejsc z największą liczbą widzów' },
]
const ATT_MAP_OPTIONS: ReadonlyArray<{ key: AttendanceMeasure; label: string; title: string }> = [
  { key: 'avg', label: 'Średnio', title: 'Pole kropki — średnia liczba widzów na meczu (filtry i przełączniki jak w tabeli)' },
  { key: 'sum', label: 'Razem', title: 'Pole kropki — widzowie wszystkich meczów razem (filtry i przełączniki jak w tabeli)' },
]
const ATT_LEGEND: Record<AttendanceMeasure, readonly RivalsBarLegend[]> = {
  avg: [{ key: 'avg', label: 'Średnio', color: 'var(--kv-chart-mark)' }],
  sum: [{ key: 'sum', label: 'Razem', color: 'var(--kv-chart-mark)' }],
}
const RECORD_LEGEND: RivalsBarLegend = { key: 'record', label: 'Rekord', color: 'var(--kv-chart-mark)', opacity: 0.38 }
const EMPTY_TOGGLE_LABEL = 'Z meczami bez kibiców'

// Belka „Na mapie” — jedna miara (zasada drugiej belki).
const MAP_NAME = {
  cities: { label: 'Mecze', title: 'Pole kropki — liczba meczów Polski w mieście (filtry i przełączniki jak w tabeli)' },
  stadiums: {
    label: 'Mecze',
    title: 'Pole kropki — liczba meczów Polski na stadionie (filtry i przełączniki jak w tabeli). Kropka w punkcie miasta — stadiony jednego miasta leżą jedna na drugiej, każdy wybierzesz z zestawienia pod mapą',
  },
} as const

// ---------------------------------------------------------------------------
// Pomocnicze
// ---------------------------------------------------------------------------

const MATCH_POINTS = { W: 3, D: 1, L: 0 } as const

function balanceText(record: { wins: number; draws: number; losses: number }): string {
  return `${record.wins}-${record.draws}-${record.losses}`
}

function winShare(stats: VenueStats): number | null {
  return stats.matches > 0 ? stats.wins / stats.matches : null
}

// Frekwencja wiersza, grupy albo części — z jej meczów (we Frekwencji to już mecze z liczbą widzów), raz na listę meczów.
const ATTENDANCE_CACHE = new WeakMap<readonly PublicMatch[], VenueAttendance>()
function attendanceOf(matches: readonly PublicMatch[]): VenueAttendance {
  let value = ATTENDANCE_CACHE.get(matches)
  if (!value) {
    value = venueAttendance(matches)
    ATTENDANCE_CACHE.set(matches, value)
  }
  return value
}

// Mecz rekordu / najmniejszej widowni w dymku: liczba, drużyny, wynik, data, stadion i miasto.
function attendanceMatchText(match: PublicMatch): string {
  const place = [match.venueStadiumShortName ?? match.venueStadiumName, match.venueCityName].filter(Boolean).join(', ')
  const crowd = match.attendance ? `${formatNumber(match.attendance)} widzów` : 'bez kibiców'
  return `${crowd} — ${match.homeTeamName} – ${match.awayTeamName}${match.finalScore ? ` ${match.finalScore}` : ''}, ${formatDate(match.date)}${place ? ` (${place})` : ''}`
}

// Podziałka wykresu frekwencji: „50 tys.”, „2,5 mln”.
function compactCount(value: number): string {
  if (value >= 1_000_000) return `${String(value / 1_000_000).replace('.', ',')} mln`
  if (value >= 1000) return `${String(value / 1000).replace('.', ',')} tys.`
  return String(value)
}

// Źródło liczb wiersza: bilans z gotowych statystyk, frekwencja — z meczów.
type StatSource = { stats: VenueStats; matches: readonly PublicMatch[] }

function statValue(item: StatSource, key: Exclude<StatKey, 'count'>): number | null {
  const { stats } = item
  switch (key) {
    case 'wins': return stats.wins
    case 'draws': return stats.draws
    case 'losses': return stats.losses
    case 'winPct': return winShare(stats)
    case 'scored': return stats.scored
    case 'conceded': return stats.conceded
    case 'diff': return stats.scored - stats.conceded
    case 'ppm': return stats.pointsPerMatch
    case 'attAvg': return attendanceOf(item.matches).average
    case 'attMax': return attendanceOf(item.matches).record?.attendance ?? null
    case 'attMin': return attendanceOf(item.matches).lowest?.attendance ?? null
    case 'attSum': return attendanceOf(item.matches).total
    default: return stats.matches
  }
}

function statCell(item: StatSource, key: Exclude<StatKey, 'count'>): ReactNode {
  const { stats } = item
  if (key === 'diff') return <KvDiffValue value={stats.scored - stats.conceded} />
  if (key === 'ppm') return formatPointsPerMatch(stats.pointsPerMatch)
  if (key === 'winPct') {
    const share = winShare(stats)
    return share === null ? '–' : percent(share)
  }
  const value = statValue(item, key)
  return value === null ? '–' : formatNumber(value)
}

// Przy równych Meczach — wyższe Pkt/mecz (Frekwencja — wyższa średnia); przy równej innej statystyce — więcej meczów;
// potem nazwa. count — liczba z kolumny na początku (brak — wiersz w środku grupy: puste pole, na końcu).
type Comparable = StatSource & { name: string; count?: number }
function compareStats(key: StatKey, dir: KvSortDir, attendance = false) {
  const valueOf = (item: Comparable) => (key === 'count' ? item.count ?? null : statValue(item, key))
  const matchesTie = (item: Comparable) => (attendance ? attendanceOf(item.matches).average : item.stats.pointsPerMatch)
  return (a: Comparable, b: Comparable) =>
    compareNullable(valueOf(a), valueOf(b), dir)
    || (key === 'matches' ? compareNullable(matchesTie(a), matchesTie(b), 'desc') : b.stats.matches - a.stats.matches)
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

// Stadiony miasta z meczów wiersza — od najnowszego (ostatni mecz, potem pierwszy).
function cityStadiums(row: VenueRow): VenueRow[] {
  return buildVenueRows(row.matches, 'stadiums').sort((a, b) => b.stats.toYear - a.stats.toYear || b.stats.fromYear - a.stats.fromYear || b.stats.matches - a.stats.matches)
}

function stadiumsTooltip(row: VenueRow): string | undefined {
  if (row.stadiumCount === 0) return undefined
  return `Mecze na stadionach:\n${cityStadiums(row).map((stadium) => `${stadium.shortName} — ${formatNumber(stadium.stats.matches)} (${formatYearRange(stadium.stats.fromYear, stadium.stats.toYear)})`).join('\n')}`
}

function rivalOf(match: PublicMatch): string {
  return match.polandSide === 1 ? match.awayTeamName : match.homeTeamName
}

// Okres przy nazwie: lata meczów w tym miejscu (wg filtrów); dymek — dokładne daty.
function periodOf(matches: readonly PublicMatch[], where: string, scope: string): Period | null {
  const first = matches[0]
  const last = matches[matches.length - 1]
  if (!first || !last) return null
  return {
    text: formatYearRange(first.year, last.year),
    title: `${matches.length === 1 ? 'Mecz' : 'Pierwszy i ostatni mecz'} ${where} (${scope}):\n${datesText(first, last)}`,
  }
}

// Nazwa na wykresie: komputer do 28 znaków, telefon do 14 (dalej „…”).
function clip(name: string, limit: number): string {
  return name.length > limit ? `${name.slice(0, limit - 1).trimEnd()}…` : name
}

// Mapa: mecze na stadionie w karcie Mecze (filtr miejsca: kraj i miasto ostatniego meczu, stadion).
function stadiumHref(stadiumId: string, matches: readonly PublicMatch[]): string {
  const lastMatch = matches[matches.length - 1]
  const params = new URLSearchParams()
  if (lastMatch?.venueCountryId) params.set('vcountry', lastMatch.venueCountryId)
  if (lastMatch?.venueCityId) params.set('vcity', lastMatch.venueCityId)
  params.set('vstadium', stadiumId)
  return `/matches?${params.toString()}`
}

// Mapa: kraj w dniu meczów inny niż dzisiejszy (Moskwa: ZSRR i Rosja) — dopisek pod nazwą; kropka i flaga — dziś.
function countryNote(row: VenueRow, todayName: string | null): string | null {
  return row.flags.some((flag) => flag.name !== todayName) ? `W dniu meczów: ${row.flags.map((flag) => flag.name).join(', ')}` : null
}

// Mapa frekwencji (Frekwencja → Wszystkie → Mapa): te same wiersze co tabela, pole kropki — średnia albo widzowie razem.
// Szczegóły: Średnio · Rekord · Razem, mecze po kolei z liczbą widzów; w Miastach — stadiony ze średnią.
function attendanceDots(rows: readonly VenueRow[], isCities: boolean, measure: AttendanceMeasure): CityDot[] {
  const valueOf = (attendance: VenueAttendance) => (measure === 'sum' ? attendance.total : attendance.average ?? 0)
  const tilesOf = (attendance: VenueAttendance): CityDot['tiles'] => [
    ['Średnio', formatNumber(attendance.average ?? 0), `Średnia liczba widzów na meczu — z ${matchesText(attendance.matches)}`],
    ['Rekord', attendance.record ? formatNumber(attendance.record.attendance ?? 0) : '–', attendance.record ? `Najwięcej widzów: ${attendanceMatchText(attendance.record)}` : null],
    ['Razem', formatNumber(attendance.total), 'Widzowie wszystkich meczów razem'],
  ]
  const summaryOf = (attendance: VenueAttendance) =>
    [matchesText(attendance.matches), attendance.matches > 1 && attendance.lowest ? `najmniej ${formatNumber(attendance.lowest.attendance ?? 0)}` : null].filter(Boolean).join(' · ')
  // Mecze po kolei (od pierwszego, jak w rozwinięciu wiersza); przy stadionie nazwa z dnia meczu tylko, gdy inna niż obecna.
  const matchRowsOf = (matches: readonly PublicMatch[], stadiumName: string | null): MapRow[] =>
    matches.map((match) => ({
      key: match.id,
      name: `${match.homeTeamName} – ${match.awayTeamName}`,
      href: `/matches/${match.id}`,
      sub: [
        formatDate(match.date),
        matchCompetitionLabel(match),
        stadiumName === null || match.venueStadiumName !== stadiumName ? match.venueStadiumShortName ?? match.venueStadiumName : null,
      ].filter(Boolean).join(' · '),
      values: [formatNumber(match.attendance ?? 0), String(match.year)],
    }))

  if (!isCities) {
    const byCity = new Map<string, VenueRow[]>()
    const shortCount = new Map<string, number>()
    for (const row of rows) {
      if (row.cityId) byCity.set(row.cityId, [...(byCity.get(row.cityId) ?? []), row])
      shortCount.set(row.shortName, (shortCount.get(row.shortName) ?? 0) + 1)
    }
    return rows.map((row): CityDot => {
      const attendance = attendanceOf(row.matches)
      const last = row.matches[row.matches.length - 1]
      const todayFifa = last?.venueTodayCountryFifa ?? null
      const others = (row.cityId ? byCity.get(row.cityId) ?? [] : []).filter((other) => other.key !== row.key).sort((a, b) => valueOf(attendanceOf(b.matches)) - valueOf(attendanceOf(a.matches)))
      return {
        key: row.key,
        name: (shortCount.get(row.shortName) ?? 0) > 1 && row.cityName ? `${row.shortName} (${row.cityName})` : row.shortName,
        fifa: todayFifa,
        value: valueOf(attendance),
        summary: [row.cityName, summaryOf(attendance)].filter(Boolean).join(' · '),
        names: [],
        note: [
          countryNote(row, last?.venueTodayCountryName ?? null),
          row.formerNames.length > 0 ? `Dawniej: ${row.formerNames.join(', ')}` : null,
          others.length > 0 ? `Pozostałe: ${others.map((other) => `${other.shortName} (${formatNumber(valueOf(attendanceOf(other.matches)))})`).join(', ')}` : null,
        ].filter(Boolean).join(' · ') || undefined,
        tiles: tilesOf(attendance),
        rows: matchRowsOf(row.matches, row.name),
        links: [
          { href: stadiumHref(row.key, row.matches), label: 'Mecze na stadionie' },
          ...(row.cityId ? [{ href: `/cities/${row.cityId}`, label: 'Strona miasta' }] : []),
        ],
        lat: last?.venueCityLat ?? null,
        lon: last?.venueCityLon ?? null,
        inPoland: todayFifa === 'POL',
      }
    })
  }

  return rows.map((row): CityDot => {
    const attendance = attendanceOf(row.matches)
    const last = row.matches[row.matches.length - 1]
    const todayFifa = last?.venueTodayCountryFifa ?? null
    const stadiums = cityStadiums(row).sort((a, b) => valueOf(attendanceOf(b.matches)) - valueOf(attendanceOf(a.matches)))
    const stadiumRows: MapRow[] = stadiums.map((stadium) => ({
      key: stadium.key,
      name: stadium.shortName,
      href: stadiumHref(stadium.key, stadium.matches),
      sub: formatYearRange(stadium.stats.fromYear, stadium.stats.toYear),
      values: [formatNumber(stadium.stats.matches), formatNumber(attendanceOf(stadium.matches).average ?? 0)],
    }))
    return {
      key: row.key,
      name: row.name,
      fifa: todayFifa,
      value: valueOf(attendance),
      summary: `${summaryOf(attendance)} · ${countText(row.stadiumCount, STADIUM_WORDS)}`,
      names: stadiums.map((stadium) => stadium.shortName),
      note: countryNote(row, last?.venueTodayCountryName ?? null) ?? undefined,
      tiles: tilesOf(attendance),
      rows: stadiumRows,
      lists: [
        { key: 'stadiums', label: 'Stadiony', header: ['Stadion', 'Mecze', 'Średnio'], rows: stadiumRows },
        { key: 'matches', label: 'Mecze', header: ['Mecz', 'Widzowie', 'Rok'], rows: matchRowsOf(row.matches, null) },
      ],
      links: [{ href: `/cities/${row.key}`, label: 'Strona miasta' }],
      lat: last?.venueCityLat ?? null,
      lon: last?.venueCityLon ?? null,
      inPoland: todayFifa === 'POL',
    }
  })
}

// ---------------------------------------------------------------------------
// Główny komponent
// ---------------------------------------------------------------------------

export type VenuesData = { matches: readonly PublicMatch[] }
// Zbiory zakładki Zawodnicy: piłkarze Polski i rywali, kluby Polaków (Jedenastka).
export type VenuesPlayersKind = 'poland' | 'rivals' | 'clubs'
export type VenuesPlayers = {
  poland: readonly PublicPlayer[] | null
  rivals: readonly PublicPlayer[] | null
  clubs: PlayerClubs | null
  status: Record<VenuesPlayersKind, GoalsDataStatus>
  error: Record<VenuesPlayersKind, string | null>
}

type PlaceGroup = { key: string; name: string; flags: VenueFlag[]; rows: VenueRow[]; stats: VenueStats; count: number; matches: PublicMatch[] }

const NO_MATCHES: readonly PublicMatch[] = []

export default function PublicVenuesV2({
  initialMode,
  data,
  error,
  births,
  birthsError,
  onBirthsNeeded,
  summaries,
  summariesStatus,
  summariesError,
  onSummariesNeeded,
  players,
  onPlayersNeeded,
  initialSearch,
  basePath = '/people',
}: {
  initialMode: Mode
  data: VenuesData | null
  error: string | null
  // Dane zakładki Urodzeni (null = jeszcze nie wczytane; pobierane dopiero po wejściu na zakładkę).
  births: BirthsData | null
  birthsError: string | null
  onBirthsNeeded: () => void
  // Zakładka Zawodnicy: przebieg meczów (strzelcy rywali w Wszyscy), piłkarze (Polska na start, rywale — w ich widoku)
  // i kluby Polaków (Jedenastka) — pobierane dopiero po wejściu na zakładkę / widok.
  summaries: ReadonlyMap<number, MatchSummary> | null
  summariesStatus: GoalsDataStatus
  summariesError: string | null
  onSummariesNeeded: () => void
  players: VenuesPlayers
  onPlayersNeeded: (kind: VenuesPlayersKind) => void
  initialSearch: string
  basePath?: string
}) {
  const [ui, setUi] = useState<UiState>(() => parseUiState(initialSearch, initialMode))
  const [expandedKey, setExpandedKey] = useState<string | null>(null)
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set())
  const [visibleCount, setVisibleCount] = useState(KV_PAGE_SIZE)

  const mode = ui.mode
  const isCities = mode === 'cities'
  const activeTab: Tab = isCities || ui.tab !== 'births' ? ui.tab : 'general'
  const generalTab = activeTab === 'general'
  const attTab = activeTab === 'attendance'
  // Ogólne i Frekwencja — wspólny szkielet listy miejsc (Zawodnicy i Urodzeni — osobne moduły).
  const listTab = isStatsTab(activeTab)
  const playersTabOn = activeTab === 'players'
  const statsTab: StatsTab = attTab ? 'attendance' : 'general'
  const withEmpty = attTab && ui.empty
  const attMeasure: AttendanceMeasure = ui.ashow
  const view = ui.view
  const isFirst = view === 'first'
  const grouped = view === 'countries' || view === 'cities'
  const min = ui.min
  const location: VenueLocation | null = ui.loc === 'all' ? null : ui.loc
  // Wykres i mapa tylko w widoku Wszystkie (Pierwszy mecz bez wykresu — decyzja 2026-12-30).
  const presentation: KvPresentation = view === 'all' && (ui.as === 'chart' || ui.as === 'map') ? ui.as : 'table'
  const chartOn = presentation === 'chart'
  const mapOn = presentation === 'map'

  useEffect(() => {
    if (activeTab === 'births') onBirthsNeeded()
  }, [activeTab, onBirthsNeeded])

  // Zawodnicy: Wszyscy — przebieg meczów (strzelcy rywali); piłkarze Polski (Zawodnicy rywali — rywali); Jedenastka
  // (tylko Stadiony → Wszyscy): Polacy — kluby, „Na boisku: Rywale” — piłkarze rywali. Także po wejściu przyciskiem
  // Wstecz / Dalej.
  const playersView: VenuePlayersView | null = playersTabOn ? ui.players.view : null
  const playersEleven: 'poland' | 'rival' | null = playersView === 'all' && mode === 'stadiums' && ui.players.as === 'eleven' ? ui.players.eteam : null
  useEffect(() => {
    if (playersView === 'all') onSummariesNeeded()
  }, [playersView, onSummariesNeeded])
  useEffect(() => {
    if (playersView === 'rivals') onPlayersNeeded('rivals')
    else if (playersView) onPlayersNeeded('poland')
    if (playersEleven === 'poland') onPlayersNeeded('clubs')
    if (playersEleven === 'rival') onPlayersNeeded('rivals')
  }, [playersView, playersEleven, onPlayersNeeded])

  useEffect(() => {
    const onPopState = () => {
      const next: Mode = window.location.pathname.startsWith(VENUES_PATH.stadiums) ? 'stadiums' : 'cities'
      setUi(parseUiState(window.location.search, next))
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  function update(patch: Partial<UiState>, push = false) {
    const next = { ...ui, ...patch }
    const url = `${VENUES_PATH[next.mode]}${buildSearch(next)}`
    if (push) window.history.pushState(null, '', url)
    else window.history.replaceState(null, '', url)
    setUi(next)
    setVisibleCount(KV_PAGE_SIZE)
  }

  const catalog = data?.matches ?? NO_MATCHES
  const venueMatches = useMemo(() => catalog.filter(isVenueStatsMatch), [catalog])

  const { comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp } = ui
  const filters = useMemo<MatchFilterState>(
    () => ({ comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp }),
    [comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp]
  )
  const filterOptions = useMemo(() => buildMatchFilterOptions(venueMatches, filters, 'poland'), [venueMatches, filters])
  const allowed = useMemo(() => allowedMatches(catalog, filters, 'poland'), [catalog, filters])

  function selectVenue(level: VenueLevel, id: string | null) {
    update(cascadeVenueSelection(venueMatches, level, id))
  }

  const query = normalizeText(ui.q.trim())
  const activeFilterCount = countActiveMatchFilters(filters) + (ui.q.trim() ? 1 : 0)
  const scope = activeFilterCount ? 'wg filtrów' : 'wszystkie mecze'

  // „Oznacz dekady kolorem”: tylko Pierwszy mecz (wiersz = pierwszy mecz, dekada meczu); w pozostałych widokach wiersze
  // to miejsca i kraje — bez „kiedy” (zasada 2026-12-18).
  const placeNames = isCities ? 'miasta' : 'stadiony'
  const decadesReason = kvDecadesReason(presentation)
    ?? (isFirst ? undefined : kvDecadesRowsReason(view === 'countries' ? `kraje i ${placeNames}` : view === 'cities' ? 'miasta i stadiony' : placeNames))
  const decadesMeaning = isCities ? 'dekada pierwszego meczu Polski w tym mieście' : 'dekada pierwszego meczu Polski na tym stadionie'
  const decadesOn = useKvDecades() && !decadesReason

  // --- Sortowanie widoku ---

  const countColumn = countColumnOf(mode, view, statsTab)
  const spec = sortSpecOf(mode, view, statsTab)
  // Na start (jak `sortSpecOf`; wartości proste — zależności list niżej nie mogą zależeć od obiektu `spec`).
  const defaultSortKey: SortKey = isFirst ? FIRST_SORT.key : attTab ? 'attAvg' : 'matches'
  const defaultSortDir: KvSortDir = isFirst ? FIRST_SORT.dir : 'desc'
  const requestedSort: SortKey | null = sortAllowed(mode, view, statsTab, ui.sort) ? ui.sort : null
  const sortKey: SortKey = requestedSort ?? defaultSortKey
  const sortDir: KvSortDir = requestedSort ? FIXED_DIR[requestedSort] ?? ui.dir : defaultSortDir
  const statSortKey: StatKey = sortKey === 'number' ? 'matches' : sortKey

  // Telefon: kolumna stała Mecze + zmienna — statystyka z „Według”; przy sortowaniu po Meczach zostaje ostatnio wybrana.
  const phoneVariable = PHONE_VARIABLE[statsTab]
  const variableKey: StatKey = sortKey !== 'matches' && sortKey !== 'number'
    ? sortKey
    : ui.show && ui.show !== 'matches' && spec.keys.includes(ui.show) ? ui.show : phoneVariable

  // Dwa stany: nowa kolumna = jej pierwszy kierunek, kolejne kliknięcia = odwrócenie (Rekord i Najmniej — bez
  // odwracania). Stan domyślny nie trafia do URL.
  function changeSort(key: SortKey) {
    const nextDir: KvSortDir = FIXED_DIR[key] ?? (sortKey !== key ? firstDirOf(key) : sortDir === 'desc' ? 'asc' : 'desc')
    const show = !isFirst && key === 'matches' && variableKey !== phoneVariable ? variableKey : null
    if (key === defaultSortKey && nextDir === defaultSortDir) update({ sort: null, dir: defaultSortDir, show })
    else update({ sort: key, dir: nextDir, show })
  }

  // --- Wiersze z meczów objętych filtrami ---

  // Filtry i „Polskie” / „Zagraniczne” (kraj miejsca w dniu meczu) — tabela, wykres i ramka liczą z tych samych meczów.
  const filteredMatches = useMemo(
    () => venueMatches.filter((match) => allowed[match.idx] === 1 && (location === null || venueLocationOf(match) === location)),
    [venueMatches, allowed, location]
  )
  // Frekwencja: tylko mecze z liczbą widzów (z polem „Z meczami bez kibiców” — także 0) — z nich wiersze, „>1” / „>5”,
  // ramka, wykres i mapa.
  const listMatches = useMemo(
    () => (attTab ? filteredMatches.filter((match) => hasVenueAttendance(match, withEmpty)) : filteredMatches),
    [attTab, filteredMatches, withEmpty]
  )

  const placeRows = useMemo(() => {
    if (!listTab || view !== 'all') return []
    const withCount = mode === 'cities'
    return buildVenueRows(listMatches, mode)
      .filter((row) => venueMatchesQuery(row, query) && passesMin(row.stats.matches, min))
      .map((row) => ({ row, name: row.name, stats: row.stats, matches: row.matches, count: withCount ? row.stadiumCount : undefined }))
      .sort(compareStats(statSortKey, sortDir, attTab))
      .map((item) => item.row)
  }, [listTab, view, mode, listMatches, query, min, statSortKey, sortDir, attTab])

  const groups = useMemo<PlaceGroup[]>(() => {
    if (!listTab || !grouped) return []
    const narrowed = Boolean(query) || min !== 'all'
    const source = view === 'countries'
      ? groupVenuesByCountry(listMatches, mode).map((group) => ({ key: group.key, name: group.name, flags: [{ name: group.name, fifa: group.fifa }], rows: group.rows, stats: group.stats }))
      : groupStadiumsByCity(listMatches)
    return source
      .map((group) => {
        const rows = group.rows.filter((row) => venueMatchesQuery(row, query) && passesMin(row.stats.matches, min)).sort(compareStats(statSortKey, sortDir, attTab))
        const matches = rows.flatMap((row) => row.matches).sort(compareMatches)
        return { ...group, rows, stats: narrowed ? venueStats(matches) : group.stats, count: rows.length, matches }
      })
      .filter((group) => group.rows.length > 0)
      .sort(compareStats(statSortKey, sortDir, attTab))
  }, [listTab, grouped, view, mode, listMatches, query, min, statSortKey, sortDir, attTab])

  // --- Pierwszy mecz: numery z całej historii; filtry wybierają, czyje pierwsze mecze widać ---

  const allFirstRows = useMemo(() => (generalTab && isFirst ? buildFirstVenueRows(venueMatches, mode) : []), [generalTab, isFirst, venueMatches, mode])
  const firstRows = useMemo<FirstVenueRow[]>(() => {
    if (!isFirst) return []
    const factor = sortDir === 'asc' ? 1 : -1
    return allFirstRows
      // „Polskie” / „Zagraniczne” — kraj miejsca w dniu pierwszego meczu (jak pozostałe filtry tego widoku).
      .filter((row) => allowed[row.first.idx] === 1 && (location === null || venueLocationOf(row.first) === location) && venueMatchesQuery(row, query) && passesMin(row.stats.matches, min))
      .sort((a, b) =>
        (sortKey === 'matches' ? compareNullable(a.stats.matches, b.stats.matches, sortDir) : 0)
        || factor * (a.number - b.number))
  }, [isFirst, allFirstRows, allowed, location, query, min, sortKey, sortDir])

  // --- Zakładka Urodzeni ---

  const birthsTab = useVenueBirthsTab({
    active: activeTab === 'births',
    births,
    birthsError,
    allowed,
    query,
    state: ui.births,
    onChange: (patch, push) => update({ births: { ...ui.births, ...patch } }, push),
    resetKey: `${VENUES_PATH[mode]}${buildSearch(ui)}`,
    loading: data ? null : <KvPanelMessage>{error ? `Nie udało się wczytać danych (${error}). Odśwież stronę.` : 'Wczytywanie miejsc…'}</KvPanelMessage>,
    basePath,
  })

  // --- Zakładka Zawodnicy: mecze w zakresie filtrów (Polskie / Zagraniczne — w stanie zakładki), przebiegi meczów ---

  const playersMatches = useMemo(
    () => (playersTabOn ? venueMatches.filter((match) => allowed[match.idx] === 1) : NO_MATCHES),
    [playersTabOn, venueMatches, allowed]
  )
  const flows = useMemo(() => (playersTabOn && summaries ? matchFlows(venueMatches, summaries) : null), [playersTabOn, venueMatches, summaries])
  const playersTab = useVenuePlayersTab({
    active: playersTabOn,
    kind: mode,
    matches: playersMatches,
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
    resetKey: `${VENUES_PATH[mode]}${buildSearch(ui)}`,
    loading: data ? null : <KvPanelMessage>{error ? `Nie udało się wczytać danych (${error}). Odśwież stronę.` : 'Wczytywanie miejsc…'}</KvPanelMessage>,
  })
  // Zakładka z własnym modułem (Zawodnicy, Urodzeni) — null w Ogólnych i Frekwencji.
  const tabView = activeTab === 'births' ? birthsTab : playersTabOn ? playersTab : null

  // --- Wykres ---

  const allChartRows = useMemo<RivalsBarRow[]>(() => {
    if (!chartOn || view !== 'all') return []
    // Frekwencja: 20 miejsc z najwyższą średnią (albo z największą liczbą widzów razem) — niezależnie od kolejności tabeli.
    const top = [...placeRows].sort(attTab ? compareStats(attMeasure === 'sum' ? 'attSum' : 'attAvg', 'desc', true) : compareStats('matches', 'desc')).slice(0, CHART_SIZE)
    const labelOf = (row: VenueRow) => (isCities ? row.name : row.shortName)
    const repeated = new Set(top.map(labelOf).filter((label, index, all) => all.indexOf(label) !== index))
    if (attTab) {
      return top.map((row) => {
        const attendance = attendanceOf(row.matches)
        const value = attMeasure === 'sum' ? attendance.total : attendance.average ?? 0
        const label = repeated.has(labelOf(row)) && row.cityName ? `${labelOf(row)} (${row.cityName})` : labelOf(row)
        const { record, lowest } = attendance
        return {
          id: row.key,
          name: clip(label, 28),
          short: clip(labelOf(row), 14),
          segments: [value],
          background: attMeasure === 'avg' ? record?.attendance ?? 0 : undefined,
          value: formatNumber(value),
          lines: [
            `${isCities ? row.name : `${row.name}, ${row.cityName ?? ''}`} · ${matchesText(attendance.matches)} (${formatYearRange(row.stats.fromYear, row.stats.toYear)})`,
            `Średnio ${formatNumber(attendance.average ?? 0)} · razem ${formatNumber(attendance.total)}`,
            ...(record ? [`Rekord ${formatNumber(record.attendance ?? 0)}: ${record.homeTeamName} – ${record.awayTeamName} (${record.year})`] : []),
            ...(lowest && attendance.matches > 1 ? [`Najmniej ${formatNumber(lowest.attendance ?? 0)}: ${lowest.homeTeamName} – ${lowest.awayTeamName} (${lowest.year})`] : []),
          ],
        }
      })
    }
    return top.map((row) => {
      const { stats } = row
      const share = winShare(stats)
      const label = repeated.has(labelOf(row)) && row.cityName ? `${labelOf(row)} (${row.cityName})` : labelOf(row)
      return {
        id: row.key,
        name: clip(label, 28),
        short: clip(labelOf(row), 14),
        segments: [stats.wins, stats.draws, stats.losses],
        value: balanceText(stats),
        lines: [
          `${isCities ? row.name : `${row.name}, ${row.cityName ?? ''}`} · ${matchesText(stats.matches)} (${formatYearRange(stats.fromYear, stats.toYear)})`,
          `Zwycięstwa ${stats.wins}, remisy ${stats.draws}, porażki ${stats.losses}${share === null ? '' : ` (${percent(share)} zwycięstw)`}`,
          `Bramki ${stats.scored}:${stats.conceded} · ${formatPointsPerMatch(stats.pointsPerMatch)} pkt/mecz`,
        ],
      }
    })
  }, [chartOn, view, placeRows, isCities, attTab, attMeasure])

  // Kliknięcie na wykresie → tabela z rozwiniętym wierszem, przewiniętym na środek. Wstecz — wykres.
  function openInTable(expandKey: string, index: number, selector: string) {
    update({ as: 'table' }, true)
    if (index >= KV_PAGE_SIZE) setVisibleCount(Math.ceil((index + 1) / KV_PAGE_SIZE) * KV_PAGE_SIZE)
    setExpandedKey(expandKey)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.querySelector(selector)?.scrollIntoView({ block: 'center' })
    }))
  }

  function selectChartPlace(id: string) {
    openInTable(`v:${id}`, placeRows.findIndex((row) => row.key === id), `[data-place-row="${id}"]`)
  }

  // --- Mapa: te same wiersze co tabela (filtry, Polskie / Zagraniczne, „>1” / „>5”, wyszukiwarka) ---

  const mapMetric: MapMetric = { label: attTab ? (attMeasure === 'sum' ? 'Razem' : 'Średnio') : 'Mecze', format: formatNumber, integer: true }
  const mapDots = useMemo<CityDot[]>(() => {
    if (!mapOn) return []
    if (attTab) return attendanceDots(placeRows, isCities, attMeasure)
    // Mecze od najnowszego; przy stadionie nazwa z dnia meczu tylko, gdy inna niż obecna.
    const matchRowsOf = (matches: readonly PublicMatch[], stadiumName: string | null): MapRow[] =>
      [...matches].reverse().map((match) => ({
        key: match.id,
        name: `${match.homeTeamName} – ${match.awayTeamName}`,
        href: `/matches/${match.id}`,
        sub: [
          formatDate(match.date),
          matchCompetitionLabel(match),
          stadiumName === null || match.venueStadiumName !== stadiumName ? match.venueStadiumShortName ?? match.venueStadiumName : null,
        ].filter(Boolean).join(' · '),
        values: [match.finalScore ?? '–', String(match.year)],
      }))
    const tilesOf = (stats: VenueStats, where: string): CityDot['tiles'] => [
      ['Mecze', formatNumber(stats.matches), null],
      ['Bilans', balanceText(stats), `Zwycięstwa-remisy-porażki Polski ${where} (karne = remis)`],
      ['Pkt/mecz', formatPointsPerMatch(stats.pointsPerMatch), 'Średnia punktów Polski na mecz (3 za zwycięstwo, 1 za remis)'],
    ]
    if (!isCities) {
      // Stadiony jednego miasta (z listy) — w tym samym punkcie mapy; ta sama krótka nazwa w kilku miastach — z miastem.
      const byCity = new Map<string, VenueRow[]>()
      const shortCount = new Map<string, number>()
      for (const row of placeRows) {
        if (row.cityId) byCity.set(row.cityId, [...(byCity.get(row.cityId) ?? []), row])
        shortCount.set(row.shortName, (shortCount.get(row.shortName) ?? 0) + 1)
      }
      return placeRows.map((row): CityDot => {
        const { stats } = row
        const last = row.matches[row.matches.length - 1]
        const todayFifa = last?.venueTodayCountryFifa ?? null
        const others = (row.cityId ? byCity.get(row.cityId) ?? [] : []).filter((other) => other.key !== row.key).sort((a, b) => b.stats.matches - a.stats.matches)
        const name = (shortCount.get(row.shortName) ?? 0) > 1 && row.cityName ? `${row.shortName} (${row.cityName})` : row.shortName
        return {
          key: row.key,
          name,
          fifa: todayFifa,
          value: stats.matches,
          summary: [row.cityName, matchesText(stats.matches), `bilans ${balanceText(stats)}`, others.length > 0 ? `w mieście ${countText(others.length + 1, STADIUM_WORDS)}` : null]
            .filter(Boolean)
            .join(' · '),
          names: [],
          note: [
            countryNote(row, last?.venueTodayCountryName ?? null),
            row.formerNames.length > 0 ? `Dawniej: ${row.formerNames.join(', ')}` : null,
            // Pozostałe stadiony miasta — ten sam punkt mapy (w zestawieniu każdy osobno).
            others.length > 0 ? `Pozostałe: ${others.map((other) => `${other.shortName} (${formatNumber(other.stats.matches)})`).join(', ')}` : null,
          ].filter(Boolean).join(' · ') || undefined,
          tiles: tilesOf(stats, 'na tym stadionie'),
          rows: matchRowsOf(row.matches, row.name),
          links: [
            { href: stadiumHref(row.key, row.matches), label: 'Mecze na stadionie' },
            ...(row.cityId ? [{ href: `/cities/${row.cityId}`, label: 'Strona miasta' }] : []),
          ],
          lat: last?.venueCityLat ?? null,
          lon: last?.venueCityLon ?? null,
          inPoland: todayFifa === 'POL',
        }
      })
    }

    return placeRows.map((row): CityDot => {
      const { stats } = row
      const last = row.matches[row.matches.length - 1]
      const todayFifa = last?.venueTodayCountryFifa ?? null
      const stadiums = cityStadiums(row)
      // Stadion → lista meczów na nim.
      const stadiumRows: MapRow[] = stadiums.map((stadium) => ({
        key: stadium.key,
        name: stadium.shortName,
        href: stadiumHref(stadium.key, stadium.matches),
        sub: formatYearRange(stadium.stats.fromYear, stadium.stats.toYear),
        values: [formatNumber(stadium.stats.matches), balanceText(stadium.stats)],
      }))
      return {
        key: row.key,
        name: row.name,
        fifa: todayFifa,
        value: stats.matches,
        summary: `${matchesText(stats.matches)} · bilans ${balanceText(stats)} · ${countText(row.stadiumCount, STADIUM_WORDS)}`,
        names: stadiums.map((stadium) => stadium.shortName),
        note: countryNote(row, last?.venueTodayCountryName ?? null) ?? undefined,
        tiles: tilesOf(stats, 'w tym mieście'),
        rows: stadiumRows,
        lists: [
          { key: 'stadiums', label: 'Stadiony', header: ['Stadion', 'Mecze', 'Z-R-P'], rows: stadiumRows },
          { key: 'matches', label: 'Mecze', header: ['Mecz', 'Wynik', 'Rok'], rows: matchRowsOf(row.matches, null) },
        ],
        links: [{ href: `/cities/${row.key}`, label: 'Strona miasta' }],
        lat: last?.venueCityLat ?? null,
        lon: last?.venueCityLon ?? null,
        inPoland: todayFifa === 'POL',
      }
    })
  }, [mapOn, placeRows, isCities, attTab, attMeasure])

  // --- Ramka ---

  // Frekwencja: miejsca na liście, średnia i rekord z ich meczów (mecz należy do jednego miasta / stadionu).
  const attendanceSummary = useMemo(() => {
    if (!attTab) return null
    const rows = view === 'all' ? placeRows : groups.flatMap((group) => group.rows)
    return { places: new Set(rows.map((row) => row.key)).size, attendance: venueAttendance(rows.flatMap((row) => row.matches)) }
  }, [attTab, view, placeRows, groups])

  const summary = useMemo(() => {
    const rows = view === 'all' ? placeRows : groups.flatMap((group) => group.rows)
    const matchIds = new Set<string>()
    const countries = new Set<string>()
    const cities = new Set<string>()
    for (const row of rows) {
      for (const match of row.matches) {
        matchIds.add(match.id)
        if (match.venueCountryName) countries.add(match.venueCountryName)
        if (match.venueCityId) cities.add(match.venueCityId)
      }
    }
    return { places: new Set(rows.map((row) => row.key)).size, second: isCities ? countries.size : cities.size, matches: matchIds.size }
  }, [view, placeRows, groups, isCities])

  const firstSummary = useMemo(() => {
    if (!isFirst) return null
    let won = 0
    let latest: FirstVenueRow | null = null
    for (const row of firstRows) {
      if (outcomeForSide(row.first, row.first.polandSide) === 'W') won += 1
      if (!latest || row.number > latest.number) latest = row
    }
    return { count: firstRows.length, won, latest }
  }, [isFirst, firstRows])

  const emptyText = isCities ? 'Brak miast pasujących do filtrów.' : 'Brak stadionów pasujących do filtrów.'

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

  // Linijka nad meczami: miasto z kilkoma stadionami — stadiony z latami i bilansem; stadion z kilkoma nazwami (albo
  // starym i nowym obiektem) — kolejne nazwy. Od najnowszego (jak mecze). Stadion z meczami tylko na starym obiekcie
  // (np. Stadion Widzewa do 2010) — jedna pozycja „· stary stadion”: od 2026-12-30 dopisku nie ma w wierszu (mylił),
  // więc ta informacja jest tylko w rozwinięciu.
  function factsLine(row: VenueRow) {
    const items = isCities
      ? (row.stadiumCount > 1 ? cityStadiums(row) : []).map((stadium) => ({ key: stadium.key, name: stadium.shortName, full: stadium.name, note: null as string | null, stats: stadium.stats }))
      : (row.parts.length > 1 || row.parts.some((part) => part.note) ? [...row.parts].reverse() : []).map((part) => ({ key: part.key, name: part.shortName, full: part.name, note: part.note, stats: part.stats }))
    if (items.length === 0) return null
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-[var(--kv-row-border)] px-2 py-2 text-[13px] md:px-4">
        {items.map((item) => (
          <span
            key={item.key}
            className="inline-flex items-center gap-1.5 text-[var(--kv-text-muted)]"
            data-tooltip={`${item.full}${item.note ? ` (${item.note})` : ''}: ${matchesText(item.stats.matches)}, bilans Polski (Z-R-P) ${balanceText(item.stats)}, bramki ${item.stats.scored}:${item.stats.conceded}`}
          >
            {item.name}
            {item.note ? <span>· {item.note}</span> : null}
            <span className="tabular-nums text-[var(--kv-text-subtle)]">({formatYearRange(item.stats.fromYear, item.stats.toYear)})</span>
            <span className="font-bold tabular-nums text-[var(--kv-text)]">{balanceText(item.stats)}</span>
          </span>
        ))}
      </div>
    )
  }

  // Komórka meczu w rozwinięciu (komputer): w Miastach — stadion z dnia meczu; w Stadionach — nazwa z dnia meczu, gdy
  // stadion miał kilka nazw.
  function placeCell(row: VenueRow, match: PublicMatch): ReactNode {
    const text = isCities || row.parts.length > 1 ? match.venueStadiumShortName ?? match.venueStadiumName : null
    return text ? <span className="truncate font-semibold text-[var(--kv-text-muted)] max-md:hidden" data-tooltip={match.venueStadiumName ?? undefined}>{text}</span> : null
  }

  // Rozwinięcie: mecze w tym miejscu — od najnowszego (Pierwszy mecz — od pierwszego); przy sortowaniu po statystyce
  // z odpowiednikiem w meczu — na górze mecze z największą wartością.
  // Frekwencja: przy meczu liczba widzów (na komputerze obok stadionu z dnia meczu).
  function attendanceCell(row: VenueRow, match: PublicMatch): ReactNode {
    return (
      <>
        {placeCell(row, match)}
        <span className="shrink-0 font-bold tabular-nums text-[var(--kv-text)]" data-tooltip={match.attendance ? `${formatNumber(match.attendance)} widzów` : 'Mecz bez kibiców'}>
          {formatNumber(match.attendance ?? 0)}
        </span>
      </>
    )
  }

  // Frekwencja: mecze zawsze po kolei (od pierwszego — decyzja użytkownika 2026-12-31), nad nimi `top` (stadiony
  // miasta albo nazwy stadionu w kolumnach tabeli).
  function renderExpansion(row: VenueRow, hidden: ReadonlyArray<[string, ReactNode]>, chronological = false, top?: ReactNode) {
    const inOrder = chronological || attTab
    const items = inOrder ? row.matches : kvOrderExpansion([...row.matches].reverse(), matchValueOf(sortKey))
    return (
      <KvExpansion
        key={inOrder ? 'first' : sortKey}
        items={items}
        itemKey={(match) => match.id}
        renderItem={(match) => <KvMatchLine match={match} score={<MatchScore match={match} />} cell={attTab ? attendanceCell(row, match) : placeCell(row, match)} />}
        top={top !== undefined ? top : factsLine(row)}
        summary={<PhoneSummary items={hidden} />}
        footer={isCities ? <KvExpansionLink href={`/cities/${row.key}`}>Strona miasta</KvExpansionLink> : null}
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

  const headSort = (key: string) => changeSort(key as SortKey)
  // Kolumna po kluczu: Frekwencja — kolumny widzów (Mecze z innym opisem), Ogólne — bilans.
  const columnOf = (key: StatKey): VenueColumn => (key === 'count' ? (countColumn as VenueColumn) : COLUMNS_OF[statsTab][key] ?? COL.matches)

  function mobileSort(keys: readonly SortKey[]) {
    const options: KvMobileSortOption<SortKey>[] = keys.map((key) => ({
      key,
      label: key === 'count' ? countColumn?.sortLabel ?? '' : key === 'matches' && attTab ? ATT_COL.matches.sortLabel ?? '' : SORT_LABELS[key],
      order: ORDER_LABELS[key],
      fixed: FIXED_DIR[key] !== undefined,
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
  // Render: Wszystkie, Wg krajów, Wg miast
  // -------------------------------------------------------------------------

  function renderStats() {
    if (grouped ? groups.length === 0 : placeRows.length === 0) return <KvPanelMessage>{emptyText}</KvPanelMessage>
    // Z kolumną liczby na początku nazwa od 12 rem — tabela mieści się przy 1280 px (jak Rywale → Wg konfederacji).
    const baseGroups = attTab ? ATT_COLUMN_GROUPS : COLUMN_GROUPS
    const columnGroups: ColumnGroup[] = countColumn ? [{ label: '', columns: [countColumn] }, ...baseGroups] : baseGroups
    const nameMin = countColumn ? 12 : 16
    // Lp | Miejsce (okres) | grupy liczb. Telefon: Lp | Miejsce | Mecze | kolumna zmienna.
    const desktop = `2.25rem minmax(${nameMin}rem,1fr) ${columnGroups.map((group) => groupWidth(group.columns)).join(' ')}`
    const mobileKeys: StatKey[] = ['matches', variableKey]
    const variableWidth = attTab && variableKey !== 'count' ? MOBILE_ATT_COL : MOBILE_WIDE_COL
    const gridStyle = kvGridStyle(desktop, `2rem minmax(0,1fr) calc(${MOBILE_COL} + ${variableWidth} + 1px)`)
    const minRem = Math.ceil(2.25 + nameMin + columnGroups.flatMap((group) => group.columns).reduce((sum, column) => sum + rem(column.width), 0) + 0.75 * (columnGroups.length + 1) + 2)
    const header = (
      <>
        <span />
        {view === 'countries'
          ? <KvHeadCount count={groups.length} words={COUNTRY_WORDS} />
          : view === 'cities'
            ? <KvHeadCount count={groups.length} words={CITY_WORDS} />
            : <KvHeadCount count={placeRows.length} words={placeWords(mode)} />}
        {columnGroups.map((group, index) => (
          <KvHeadGroup key={index} label={group.label} columns={group.columns} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        ))}
        <KvHeadGroup
          columns={mobileKeys.map((key, index) => ({ ...columnOf(key), width: index === 0 ? MOBILE_COL : variableWidth }))}
          activeKey={sortKey}
          dir={sortDir}
          onSort={headSort}
          className="md:hidden"
          sortHint
        />
      </>
    )
    const toneOf = (column: VenueColumn, active: boolean) =>
      column.tone ? KV_TONE_CLASS[column.tone] : active ? 'text-[var(--kv-text)]' : 'text-[var(--kv-text-muted)]'
    // Frekwencja: w dymku Rekordu i Najmniej — mecz, Średnio i Razem — z ilu meczów.
    const cellTooltip = (item: StatSource, key: StatKey): string | undefined => {
      if (!attTab || key === 'count' || key === 'matches') return undefined
      const attendance = attendanceOf(item.matches)
      if (key === 'attMax') return attendance.record ? `Rekord: ${attendanceMatchText(attendance.record)}` : undefined
      if (key === 'attMin') return attendance.lowest ? `Najmniej: ${attendanceMatchText(attendance.lowest)}` : undefined
      return `${key === 'attAvg' ? 'Średnio' : 'Razem'} z ${matchesText(attendance.matches)}`
    }
    // Komórki liczb: grupy (komputer) i para kolumn telefonu. Kolumna liczby: w Miastach → Wszystkie stadiony miasta
    // (dymek — mecze na każdym), w widokach grupujących tylko w wierszu grupy (w środku puste pole). `small` — wiersze
    // w rozwinięciu (stadiony miasta, nazwy stadionu we Frekwencji).
    const valueCells = (item: StatSource, count: number | null, countTooltip?: string, small = false) => {
      const cell = (column: VenueColumn, width: string, size: string) => (
        <span
          className={`shrink-0 text-center ${size} tabular-nums ${column.key === sortKey && !small ? 'font-bold' : 'font-semibold'} ${toneOf(column, column.key === sortKey && !small)}`}
          style={{ width }}
          data-tooltip={column.key === 'count' ? countTooltip : cellTooltip(item, column.key)}
        >
          {column.key === 'count' ? (count === null ? '' : formatNumber(count)) : statCell(item, column.key)}
        </span>
      )
      return (
        <>
          {columnGroups.map((group, groupIndex) => (
            <div key={groupIndex} className="flex max-md:hidden">
              {group.columns.map((column, index) => (
                <Fragment key={column.key}>
                  {index > 0 ? <KvDivider className="h-5 self-center" /> : null}
                  {cell(column, column.width, small ? 'text-[15px]' : 'text-[17px]')}
                </Fragment>
              ))}
            </div>
          ))}
          <div className="flex md:hidden">
            {mobileKeys.map((key, index) => (
              <Fragment key={key}>
                {index > 0 ? <KvDivider className="h-5 self-center" /> : null}
                {cell(columnOf(key), index === 0 ? MOBILE_COL : variableWidth, small ? 'text-[14px]' : attTab && index > 0 ? 'text-[15px]' : 'text-[16px]')}
              </Fragment>
            ))}
          </div>
        </>
      )
    }
    // Telefon: nad meczami okres (na komputerze w nawiasie przy nazwie) i liczby z kolumn, które się nie mieszczą.
    const hiddenSummary = (row: VenueRow): Array<[string, ReactNode]> => [
      // Stadion: pełna nazwa z miastem i dawne nazwy.
      ...(isCities ? [] : stadiumPhoneLines(row)),
      ['Okres', formatYearRange(row.stats.fromYear, row.stats.toYear)],
      ...(view === 'all' && isCities && generalTab && !mobileKeys.includes('count') ? [['Stadiony', formatNumber(row.stadiumCount)] as [string, ReactNode]] : []),
      ...(attTab ? ATT_ALL_COLUMNS : ALL_COLUMNS)
        .filter((column) => !mobileKeys.includes(column.key))
        .map((column): [string, ReactNode] => [column.summary ?? column.label, statCell(row, column.key as Exclude<StatKey, 'count'>)]),
    ]
    const where = isCities ? 'w tym mieście' : 'na tym stadionie'
    // Frekwencja → rozwinięcie: miasto z kilkoma stadionami — stadiony (kolejność jak tabela); stadion z kilkoma nazwami
    // (albo starym i nowym obiektem) — nazwy po kolei. Wiersze w kolumnach tabeli, bez rozwijania.
    const attendanceTop = (row: VenueRow): ReactNode => {
      const items = isCities
        ? (row.stadiumCount > 1 ? cityStadiums(row).sort(compareStats(statSortKey, sortDir, true)) : []).map((stadium) => ({
            key: stadium.key, name: stadium.shortName, full: stadium.name, note: null as string | null, source: stadium as StatSource,
          }))
        : (row.parts.length > 1 || row.parts.some((part) => part.note) ? row.parts : []).map((part) => ({
            key: part.key, name: part.shortName, full: part.name, note: part.note, source: part as StatSource,
          }))
      if (items.length === 0) return null
      return (
        <div className="border-b border-[var(--kv-row-border)]">
          {items.map((item) => (
            <div key={item.key} className={EXPANSION_GRID_ROW} style={gridStyle}>
              <span />
              <span className="flex min-w-0 items-center gap-1.5 text-[14px]">
                <span className="min-w-0 truncate font-semibold text-[var(--kv-text-muted)]" data-tooltip={item.note ? `${item.full} (${item.note})` : item.full}>{item.name}</span>
                {item.note ? <span className="shrink-0 text-[var(--kv-text-subtle)]">· {item.note}</span> : null}
                <span className="shrink-0 text-[13px] tabular-nums text-[var(--kv-text-subtle)]">({formatYearRange(item.source.stats.fromYear, item.source.stats.toYear)})</span>
              </span>
              {valueCells(item.source, null, undefined, true)}
            </div>
          ))}
        </div>
      )
    }
    const placeRow = (row: VenueRow, index: number, keyPrefix: string, nested = false) => {
      const key = `${keyPrefix}:${row.key}`
      const open = expandedKey === key
      const count = view === 'all' && isCities ? row.stadiumCount : null
      return (
        <Fragment key={key}>
          <div {...expandableRowProps(key)} data-place-row={nested ? undefined : row.key} className={`${RIVAL_ROW_CLASS} ${nested ? 'md:pl-8' : ''}`} style={gridStyle}>
            <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{nested ? '' : index + 1}</span>
            <VenueName row={row} kind={mode} open={open} period={periodOf(row.matches, where, scope)} inCity={view === 'cities'} />
            {valueCells(row, count, count !== null ? stadiumsTooltip(row) : undefined)}
          </div>
          {open ? renderExpansion(row, hiddenSummary(row), false, attTab ? attendanceTop(row) : undefined) : null}
        </Fragment>
      )
    }

    if (grouped) {
      const groupWhere = view === 'countries' ? 'w tym kraju' : 'w tym mieście'
      const rows = groups.map((group, index) => {
        const isOpen = openGroups.has(group.key)
        const period = periodOf(group.matches, groupWhere, scope)
        return (
          <Fragment key={group.key}>
            <div
              role="button"
              tabIndex={0}
              aria-expanded={isOpen}
              onClick={() => toggleGroup(group.key)}
              onKeyDown={keyboardToggle(() => toggleGroup(group.key))}
              className={`${RIVAL_ROW_CLASS} ${kvGroupRowClass(isOpen)}`}
              style={gridStyle}
            >
              <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{index + 1}</span>
              <span className="flex min-w-0 items-center gap-2">
                {view === 'countries'
                  ? <CountryFlag fifaCode={group.flags[0]?.fifa ?? null} countryName={group.name} glossy className="h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px]" />
                  : <VenueFlags flags={group.flags} />}
                <span className="min-w-0 truncate text-[16px] font-bold">{group.name}</span>
                {period ? (
                  <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip={period.title}>
                    ({period.text})
                  </span>
                ) : null}
                <KvExpandChevron open={isOpen} />
              </span>
              {valueCells(group, group.count)}
            </div>
            {isOpen ? group.rows.map((row, rowIndex) => placeRow(row, rowIndex, `g:${group.key}`, true)) : null}
          </Fragment>
        )
      })
      return (
        <>
          {mobileSort(spec.keys)}
          {renderTable(gridStyle, minRem, header, rows, 0)}
        </>
      )
    }

    const visible = placeRows.slice(0, visibleCount)
    return (
      <>
        {mobileSort(spec.keys)}
        {renderTable(gridStyle, minRem, header, visible.map((row, index) => placeRow(row, index, 'v')), placeRows.length - visible.length)}
      </>
    )
  }

  // -------------------------------------------------------------------------
  // Render: Pierwszy mecz
  // -------------------------------------------------------------------------

  const numberTitle = isCities
    ? 'Numer miasta — kolejność pierwszych meczów Polski w nowych miastach w całej historii (bez filtrów)'
    : 'Numer stadionu — kolejność pierwszych meczów Polski na nowych stadionach w całej historii (bez filtrów)'

  function renderFirst() {
    if (firstRows.length === 0) return <KvPanelMessage>{emptyText}</KvPanelMessage>
    // Nr | Miejsce | Pierwszy mecz (data, wynik) | Rozgrywki | Rywal | Mecze. Telefon: Nr | Miejsce | data | wynik.
    const desktop = '2.75rem minmax(11rem,1fr) 13.5rem 9rem 8rem 4rem'
    const gridStyle = kvGridStyle(desktop, '2rem minmax(0,1fr) auto auto')
    const minRem = Math.ceil(2.75 + 11 + 13.5 + 9 + 8 + 4 + 0.75 * 5 + 2)
    const staticHead = 'self-end truncate pb-0.5 text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]'
    const where = isCities ? 'w tym mieście' : 'na tym stadionie'
    const matchesColumn: VenueColumn = {
      ...COL.matches,
      title: `Wszystkie mecze Polski ${where} — z całej historii, bez filtrów (filtry wybierają tylko, czyje pierwsze mecze widać)`,
      filters: 'ignored',
    }
    const header = (
      <>
        <KvHeadGroup columns={[{ key: 'number', label: 'Nr', title: numberTitle, filters: 'ignored' }]} activeKey={sortKey} dir={sortDir} onSort={headSort} />
        <KvHeadCount count={firstRows.length} words={placeWords(mode)} />
        <span className={`${staticHead} max-md:hidden`} data-tooltip-info={`Pierwszy mecz Polski ${where} — data i wynik`}>Pierwszy mecz</span>
        <span className={`${staticHead} max-md:hidden`} data-tooltip-info="Rozgrywki pierwszego meczu">Rozgrywki</span>
        <span className={`${staticHead} max-md:hidden`} data-tooltip-info="Rywal Polski w pierwszym meczu">Rywal</span>
        <KvHeadGroup columns={[matchesColumn]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <span className={`${staticHead} text-center md:hidden`} style={{ gridColumn: 'span 2' }} data-tooltip-info={`Data i wynik pierwszego meczu Polski ${where}`}>1. mecz</span>
      </>
    )
    const visible = firstRows.slice(0, visibleCount)
    const rows = visible.map((row) => {
      const key = `f:${row.key}`
      const open = expandedKey === key
      const { first } = row
      const hidden: Array<[string, ReactNode]> = [
        ...(isCities ? [] : stadiumPhoneLines(row)),
        ['Rozgrywki', matchCompetitionLabel(first)],
        ['Rywal', rivalOf(first)],
        ['Mecze', formatNumber(row.stats.matches)],
        ['Bilans', balanceText(row.stats)],
        ['Pkt/mecz', formatPointsPerMatch(row.stats.pointsPerMatch)],
      ]
      return (
        <Fragment key={key}>
          <div {...expandableRowProps(key)} data-first-row={row.key} className={RIVAL_ROW_CLASS} style={gridStyle} {...kvDecadeAttr(decadesOn, decadeOfYear(first.year))}>
            <span className="text-center text-[15px] font-bold tabular-nums text-[var(--kv-text)]" data-tooltip-info={numberTitle}>{row.number}</span>
            <VenueName row={row} kind={mode} open={open} period={null} />
            <span className="flex items-center justify-between gap-2 max-md:hidden">
              <span className="kv-chip inline-flex w-fit items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(first.date)}</span>
              <MatchScore match={first} />
            </span>
            <span className="truncate text-center text-[14px] font-semibold text-[var(--kv-text-muted)] max-md:hidden" data-tooltip={matchCompetitionTooltip(first)}>
              {matchCompetitionLabel(first)}
            </span>
            <span className="truncate text-[14px] font-semibold text-[var(--kv-text-muted)] max-md:hidden">{rivalOf(first)}</span>
            <span className={`text-center text-[17px] tabular-nums max-md:hidden ${sortKey === 'matches' ? 'font-bold text-[var(--kv-text)]' : 'font-semibold text-[var(--kv-text-muted)]'}`}>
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
  // Render: wykres
  // -------------------------------------------------------------------------

  function renderChart() {
    if (allChartRows.length === 0) return <KvPanelMessage>{emptyText}</KvPanelMessage>
    const places = isCities ? 'miast' : 'stadionów'
    const where = location === 'polish' ? ' w Polsce' : location === 'foreign' ? ' za granicą' : ''
    if (attTab) {
      const sum = attMeasure === 'sum'
      return (
        <RivalsBarsChart
          rows={allChartRows}
          legend={ATT_LEGEND[attMeasure]}
          backgroundLegend={sum ? undefined : RECORD_LEGEND}
          tickFormat={compactCount}
          title={`${sum ? 'Widzowie razem' : 'Średnia widzów na mecz na tle rekordu'} — ${isCities ? 'miasta' : 'stadiony'}${where}`}
          note={`${allChartRows.length < CHART_SIZE ? `Wszystkie ${isCities ? 'miasta' : 'stadiony'} z listy` : `${CHART_SIZE} ${places} z listy z ${sum ? 'największą liczbą widzów razem' : 'najwyższą średnią'}`} — mecze z liczbą widzów; filtry i przełączniki jak w tabeli.`}
          hint={isCities ? 'miasto w tabeli' : 'stadion w tabeli'}
          onSelect={selectChartPlace}
          ariaLabel={sum ? `Widzowie razem ${isCities ? 'w miastach' : 'na stadionach'}` : `Średnia widzów ${isCities ? 'w miastach' : 'na stadionach'} na tle rekordu`}
        />
      )
    }
    return (
      <RivalsBarsChart
        rows={allChartRows}
        legend={OUTCOME_LEGEND}
        title={`Bilans Polski ${isCities ? 'w miastach' : 'na stadionach'}${where} — zwycięstwa, remisy, porażki`}
        note={`${allChartRows.length < CHART_SIZE ? `Wszystkie ${isCities ? 'miasta' : 'stadiony'} z listy` : `${CHART_SIZE} ${places} z listy z największą liczbą meczów`} — od największej liczby meczów (przy równej — wyższe Pkt/mecz); filtry i przełączniki jak w tabeli.`}
        hint={isCities ? 'miasto w tabeli' : 'stadion w tabeli'}
        onSelect={selectChartPlace}
        ariaLabel={isCities ? 'Bilans Polski w miastach' : 'Bilans Polski na stadionach'}
      />
    )
  }

  // -------------------------------------------------------------------------
  // Render: mapa
  // -------------------------------------------------------------------------

  function renderMap() {
    if (mapDots.length === 0) return <KvPanelMessage>{emptyText}</KvPanelMessage>
    const where = location === 'polish' ? ' w Polsce' : location === 'foreign' ? ' za granicą' : ''
    return (
      <KvCityDotMap
        // Inny tryb — inne kropki: wybór i strona zestawienia od nowa.
        key={mode}
        cities={mapDots}
        metric={mapMetric}
        frame={ui.mregion}
        onFrameChange={(mregion) => update({ mregion })}
        title={`${isCities ? 'Miasta' : 'Stadiony'} ${attTab ? '— frekwencja' : 'meczów'}${where}`}
        listTitle={isCities ? 'Miasta' : 'Stadiony'}
        regionWords={isCities ? CITY_WORDS : STADIUM_WORDS}
        rowHeader={attTab ? (isCities ? ['Stadion', 'Mecze', 'Średnio'] : ['Mecz', 'Widzowie', 'Rok']) : isCities ? ['Stadion', 'Mecze', 'Z-R-P'] : ['Mecz', 'Wynik', 'Rok']}
        listName={isCities ? 'szczegóły miasta' : 'szczegóły stadionu'}
        itemOf={isCities ? 'miasta' : 'stadionu'}
        wideNames={!isCities}
        offMapTitle={isCities ? 'Miasta bez współrzędnych' : 'Stadiony w miastach bez współrzędnych'}
        offMapNote={`${isCities ? 'Miasto nie ma' : 'Miasto stadionu nie ma'} jeszcze współrzędnych w bazie — nie ma go na mapie, liczby są w tabeli`}
        ariaLabel={`Mapa ${isCities ? 'miast' : 'stadionów'} meczów Polski`}
      />
    )
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  const tabs: KvTab<Tab>[] = [
    { key: 'general', label: 'Ogólne', icon: (cls) => <PitchIcon className={cls} /> },
    { key: 'attendance', label: 'Frekwencja', icon: (cls) => <PeopleIcon className={cls} /> },
    { key: 'players', label: 'Zawodnicy', icon: (cls) => <ShirtIcon className={cls} /> },
    ...(isCities ? [{ key: 'births' as const, label: 'Urodzeni', icon: (cls: string) => <PersonIcon className={cls} /> }] : []),
  ]

  const latest = firstSummary?.latest ?? null
  const placeLabel = isCities ? 'Miasta' : 'Stadiony'
  const attRecord = attendanceSummary?.attendance.record ?? null
  const stats: [KvStatsItem, KvStatsItem, KvStatsItem] = attendanceSummary
    ? [
        { value: formatNumber(attendanceSummary.places), label: placeLabel, title: `${placeLabel} na liście — z meczami z podaną liczbą widzów`, filters: 'applied' },
        {
          value: attendanceSummary.attendance.average !== null ? formatNumber(attendanceSummary.attendance.average) : '–',
          label: 'Średnio',
          title: `Średnia liczba widzów na meczu — z ${matchesText(attendanceSummary.attendance.matches)} na liście`,
          filters: 'applied',
        },
        {
          value: attRecord ? formatNumber(attRecord.attendance ?? 0) : '–',
          label: 'Rekord',
          title: attRecord ? `Najwięcej widzów: ${attendanceMatchText(attRecord)}` : 'Najwięcej widzów na jednym meczu',
          filters: 'applied',
        },
      ]
    : isFirst
    ? [
        { value: formatNumber(firstSummary?.count ?? 0), label: placeLabel, title: `${placeLabel} na liście — te, których pierwszy mecz Polski pasuje do filtrów`, filters: 'applied' },
        {
          value: firstSummary && firstSummary.count > 0 ? percent(firstSummary.won / firstSummary.count) : '–',
          label: '1. mecz wygrany',
          title: `${placeLabel} z listy, w których Polska wygrała pierwszy mecz (karne = remis): ${formatNumber(firstSummary?.won ?? 0)} z ${formatNumber(firstSummary?.count ?? 0)}`,
          filters: 'applied',
        },
        {
          value: latest ? String(latest.first.year) : '–',
          label: isCities ? 'Ostatnie nowe' : 'Ostatni nowy',
          title: latest
            ? `${isCities ? 'Ostatnie nowe miasto' : 'Ostatni nowy stadion'} na liście: ${isCities ? latest.name : `${latest.name}, ${latest.cityName ?? ''}`} — ${formatDate(latest.first.date)}, ${matchCompetitionLabel(latest.first)}, ${latest.first.homeTeamName} – ${latest.first.awayTeamName} ${latest.first.finalScore ?? ''}`.trim()
            : `${isCities ? 'Ostatnie nowe miasto' : 'Ostatni nowy stadion'} na liście`,
          filters: 'applied',
        },
      ]
    : isCities
      ? [
          { value: formatNumber(summary.places), label: 'Miasta', title: 'Miasta, w których grała Polska', filters: 'applied' },
          { value: formatNumber(summary.second), label: 'Kraje', title: 'Kraje rozegrania meczów (z dnia meczu)', filters: 'applied' },
          { value: formatNumber(summary.matches), label: 'Mecze', title: 'Rozegrane mecze na liście (bez walkowerów)', filters: 'applied' },
        ]
      : [
          { value: formatNumber(summary.places), label: 'Stadiony', title: 'Stadiony, na których grała Polska', filters: 'applied' },
          { value: formatNumber(summary.second), label: 'Miasta', title: 'Miasta tych stadionów', filters: 'applied' },
          { value: formatNumber(summary.matches), label: 'Mecze', title: 'Rozegrane mecze na liście (bez walkowerów)', filters: 'applied' },
        ]

  const viewOptions = viewOptionsOf(mode, statsTab)
  const minTitle = (count: string) => `Tylko ${isCities ? 'miasta' : 'stadiony'} z więcej niż ${count} (z uwzględnieniem filtrów; w „Pierwszym meczu” — mecze z całej historii). Łączy się z każdym wyborem w „Pokaż”.`
  // „Polskie” / „Zagraniczne” wykluczają się nawzajem (zaznaczenie jednego odznacza drugi), jak w Klubach; działają
  // w każdym widoku, na wykresie i w ramce.
  const placesWord = isCities ? 'miasta' : 'stadiony'
  const locationTitle = (where: string) => `Tylko ${placesWord} ${where} — kraj w dniu meczu, jak flaga w wierszu (w „Pierwszym meczu” — w dniu pierwszego meczu). Działa też na wykresie i mapie. Łączy się z każdym wyborem w „Pokaż”.`
  const locationLabels: Record<VenueLocation, string> = { polish: 'Polskie', foreign: 'Zagraniczne' }
  const viewToggles = [
    { key: 'polish', label: 'Polskie', title: locationTitle('w Polsce'), active: location === 'polish', onToggle: () => update({ loc: location === 'polish' ? 'all' : 'polish' }) },
    { key: 'foreign', label: 'Zagraniczne', title: locationTitle('za granicą'), active: location === 'foreign', onToggle: () => update({ loc: location === 'foreign' ? 'all' : 'foreign' }) },
    { key: 'gt1', label: '>1', title: minTitle('jednym meczem'), active: min === 'gt1', onToggle: () => update({ min: min === 'gt1' ? 'all' : 'gt1' }) },
    { key: 'gt5', label: '>5', title: minTitle('pięcioma meczami'), active: min === 'gt5', onToggle: () => update({ min: min === 'gt5' ? 'all' : 'gt5' }) },
    // Frekwencja: mecze bez kibiców (0 widzów, 2020–2021) — domyślnie poza listą, jak w Mecze → Frekwencja.
    ...(attTab
      ? [{
          key: 'empty',
          label: EMPTY_TOGGLE_LABEL,
          title: 'Także mecze rozegrane bez kibiców (0 widzów, 2020–2021) — wchodzą do meczów, średniej, „Najmniej”, ramki, wykresu i mapy. Łączy się z każdym wyborem w „Pokaż”.',
          active: ui.empty,
          onToggle: () => update({ empty: !ui.empty }),
        }]
      : []),
  ]
  const toggleOn = min !== 'all' || location !== null || withEmpty
  const viewLabel = [
    view !== 'all' || !toggleOn ? viewOptions.find((option) => option.key === view)?.label ?? null : null,
    location ? locationLabels[location] : null,
    min === 'all' ? null : min === 'gt5' ? '>5' : '>1',
    withEmpty ? EMPTY_TOGGLE_LABEL : null,
  ].filter(Boolean).join(' · ')

  const chartTitle = attTab
    ? `20 ${isCities ? 'miast' : 'stadionów'} z najwyższą średnią widzów — średnia na tle rekordu albo widzowie razem (ta sama lista co tabela)`
    : `20 ${isCities ? 'miast' : 'stadionów'} z największą liczbą meczów — bilans Polski w każdym (ta sama lista co tabela)`
  const presentationOptions: KvPresentationOption[] = view === 'all'
    ? [
        { key: 'chart', title: chartTitle },
        {
          key: 'map',
          title: `${isCities ? 'miasta' : 'stadiony'} na mapie — Europa, świat albo Polska; wielkość kropki — ${attTab ? 'średnia widzów albo widzowie razem' : 'liczba meczów'} (ta sama lista co tabela)`,
        },
      ]
    : []

  return (
    <KvCardLayout
      title="Miasta i stadiony"
      shortTitle="Miasta i stadiony"
      view={tabView
        ? { label: tabView.label, isDefault: tabView.isDefault }
        : { label: [viewLabel, kvPresentationLabel(presentation)].filter(Boolean).join(' · '), isDefault: view === 'all' && !toggleOn && presentation === 'table' }}
      activeFilters={activeFilterChips(filters, filterOptions, (patch) => update(patch), { q: ui.q, onClear: () => update({ q: '' }) })}
      modeLabel={isCities ? 'Miasta' : 'Stadiony'}
      modeSwitch={
        <KvModeSwitch
          ariaLabel="Miasta / Stadiony"
          active={mode}
          onChange={(next) => {
            setExpandedKey(null)
            setOpenGroups(new Set())
            // Widok zostaje, jeśli jest w nowym trybie („Wg miast” tylko w Stadionach); Urodzeni tylko w Miastach;
            // Zawodnicy — ten sam widok, reszta od nowa (inne wiersze).
            const nextTab: Tab = next === 'stadiums' && ui.tab === 'births' ? 'general' : ui.tab
            update({
              ...GENERAL_DEFAULTS,
              mode: next,
              tab: nextTab,
              view: viewsOf(next, isStatsTab(nextTab) ? nextTab : 'general').includes(view) ? view : 'all',
              players: { ...DEFAULT_VENUE_PLAYERS_UI, view: ui.players.view },
              births: next === 'stadiums' ? DEFAULT_BIRTHS_UI : ui.births,
            }, true)
          }}
          options={[
            { key: 'cities', label: 'Miasta' },
            { key: 'stadiums', label: 'Stadiony' },
          ]}
        />
      }
      statsIcon={<PitchIcon className="h-9 w-9 shrink-0 text-[var(--kv-icon)]" />}
      stats={tabView ? tabView.stats : stats}
      sidebar={
        <>
          {(playersTabOn && ui.players.view !== 'all') || activeTab === 'births'
            ? <KvFilterSearch value={ui.q} onChange={(q) => update({ q })} placeholder={isCities ? 'Szukaj: miasto, zawodnik…' : 'Szukaj: stadion, miasto, zawodnik…'} ariaLabel="Szukaj miejsca albo zawodnika" />
            : <KvFilterSearch value={ui.q} onChange={(q) => update({ q })} placeholder={isCities ? 'Szukaj: miasto, kraj…' : 'Szukaj: stadion, miasto, kraj…'} ariaLabel="Szukaj miejsca" />}
          <KvClearFiltersButton count={activeFilterCount} onClick={() => update({ ...EMPTY_MATCH_FILTERS, q: '' })} />
          <MatchFiltersPanel
            state={filters}
            options={filterOptions}
            onChange={(patch) => update(patch)}
            onVenueSelect={selectVenue}
            periodPinned={<KvDecadesToggle meaning={(playersTabOn ? playersTab.decadesMeaning : undefined) ?? decadesMeaning} disabledReason={tabView ? tabView.decadesReason : decadesReason} />}
          />
        </>
      }
      tabs={tabs}
      activeTab={activeTab}
      tabsAriaLabel="Zakładki karty miast i stadionów"
      activeFilterCount={activeFilterCount}
      onTabChange={(next) => {
        if (next === activeTab) return
        setExpandedKey(null)
        setOpenGroups(new Set())
        // Widok zostaje, jeśli jest na nowej zakładce (Wszystkie, Wg krajów); inaczej — widok na start.
        const current: string = activeTab === 'births' ? ui.births.view : activeTab === 'players' ? ui.players.view : view
        update({
          ...GENERAL_DEFAULTS,
          tab: next,
          view: isStatsTab(next) && (viewsOf(mode, next) as readonly string[]).includes(current) ? (current as View) : 'all',
          players: { ...DEFAULT_VENUE_PLAYERS_UI, view: next === 'players' && (VENUE_PLAYERS_VIEWS as readonly string[]).includes(current) ? (current as VenuePlayersView) : 'all' },
          births: { ...DEFAULT_BIRTHS_UI, view: next === 'births' && (BIRTHS_VIEWS as readonly string[]).includes(current) ? (current as BirthsView) : 'all' },
        }, true)
      }}
    >
      {tabView ? tabView.content : (<>
      {/* Pasek „Pokaż”: widoki (przyciski), „Polskie” / „Zagraniczne” i progi „>1” / „>5” (pola wyboru — łączą się z każdym widokiem). */}
      <KvViewBar<View>
        ariaLabel="Pokaż — lista miejsc"
        active={view}
        onChange={(next) => {
          setExpandedKey(null)
          // Nowy widok zaczyna się od tabeli (zasada serwisu 2026-12-16); wykres — po kliknięciu ikonki.
          update({ view: next, sort: null, dir: sortSpecOf(mode, next, statsTab).dir, show: null, as: 'table' })
        }}
        options={viewOptions}
        toggles={viewToggles}
        presentation={presentationOptions.length > 0 ? (
          // Mapa zaczyna się od Europy (zasada: forma niezapamiętywana).
          <KvPresentationSwitch active={presentation} options={presentationOptions} onChange={(next) => update({ as: next, mregion: 'europe', ashow: 'avg' })} />
        ) : undefined}
      />
      {chartOn ? (
        attTab
          ? <KvViewBar<AttendanceMeasure> label="Na wykresie" ariaLabel="Na wykresie — co pokazuje" active={attMeasure} onChange={(ashow) => update({ ashow })} options={ATT_CHART_OPTIONS} />
          : <KvChartNameBar {...CHART_NAME} />
      ) : null}
      {mapOn ? (
        attTab
          ? <KvViewBar<AttendanceMeasure> label="Na mapie" ariaLabel="Na mapie — co pokazuje" active={attMeasure} onChange={(ashow) => update({ ashow })} options={ATT_MAP_OPTIONS} />
          : <KvChartNameBar on="map" {...MAP_NAME[mode]} />
      ) : null}
      {!data ? (
        <KvPanelMessage>{error ? `Nie udało się wczytać danych (${error}). Odśwież stronę.` : 'Wczytywanie miejsc…'}</KvPanelMessage>
      ) : chartOn ? (
        renderChart()
      ) : mapOn ? (
        renderMap()
      ) : isFirst ? (
        renderFirst()
      ) : (
        renderStats()
      )}
      </>)}
    </KvCardLayout>
  )
}
