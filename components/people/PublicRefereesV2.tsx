'use client'

// Karta Sędziowie (Kadra V2) na wspólnym szkielecie KvCardLayout — według wzoru kart Piłkarze i Trenerzy (sekcje 7 i 18
// dokumentacji). Sędzia główny meczów Polski; bilans i bramki z perspektywy Polski (karne = remis).
// Zakładki (szkielet uzgodniony 2026-12-08):
// - Ogólne: bilans Polski w meczach sędziego i Pkt/mecz; widok „Wg krajów” — wiersze krajów sędziów (RFN pod „Niemcy”,
//   ZSRR pod „Rosja”, jak na karcie Kraje; NRD osobno; `kvGroupRowClass` — otwarty kraj z tłem belki), po rozwinięciu
//   sędziowie z tego kraju;
// - Kartki i karne (2026-12-08): kartki Polski i rywala (żółte — także druga żółta; czerwone — także za drugą żółtą;
//   tylko mecze od 31 maja 1970 r.), Kartki/mecz (obu drużyn) i karne podyktowane dla Polski i dla rywala (w czasie gry,
//   bez serii rzutów karnych; wszystkie mecze). Zbiory piłkarzy Polski i rywali — dopiero po wejściu na zakładkę.
//   Rozwinięcie — tylko mecze z kartką albo karnym, nazwiska w dymkach;
// - Wiek: jeden wiersz na sędziego (jak u Trenerów) — ▲ wiek w pierwszym meczu (najmłodsi), ▼ w ostatnim (najstarsi);
//   w rozwinięciu wszystkie mecze z wiekiem.
// Widok „Nieneutralni” (Ogólne, Kartki i karne): tylko mecze, w których sędzia był z Polski albo z kraju rywala (kraj
// sędziego w dniu meczu; miejsce meczu bez znaczenia) — dwie grupy: „Z kraju rywala” i „Z Polski”.
// Nr — kolejność pierwszego meczu Polski sędziowanego przez sędziego (bez filtrów, jak numer trenera rywala).
// Pasek „Pokaż”: widoki i przełącznik „>1” (Ogólne, Kartki i karne; „>5” spełnia jeden sędzia — bez niego). Telefon:
// „Według” + kolumna stała + jedna zmienna, inicjał imienia; rozwinięcie wiersza — mecze sędziego (KadraV2Expand).
// Okres (lata meczów, wg filtrów) w nawiasie po nazwisku i fladze (komputer; telefon — w rozwinięciu). Dymek nazwiska —
// data i kraj urodzenia (bez wieku).

import { Fragment, useEffect, useMemo, useState } from 'react'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import dynamic from 'next/dynamic'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import CountryFlag, { WorldFlag } from '@/components/CountryFlag'
import ClockIcon from '@/components/icons/ClockIcon'
import { MissedPenaltyIcon, PenaltyGoalIcon, RedCardIcon, SavedPenaltyIcon, YellowCardIcon } from '@/components/icons'
import { PersonIcon, PitchIcon } from '@/components/kadra-v2/KadraV2Icons'
import { KvDivider, type KvStatsItem, type KvTab } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvCardLayout, KvPanelMessage, KvShowMore, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
import { KvExpandChevron, KvExpansion, KvExpansionLink, kvGroupRowClass, KvMatchLine, kvOrderExpansion } from '@/components/kadra-v2/KadraV2Expand'
import { kvPresentationLabel, KvPresentationSwitch, type KvPresentation } from '@/components/kadra-v2/KadraV2Presentation'
import type { WorldMapFrame, WorldMapMetric, WorldMapRegion } from '@/components/kadra-v2/KvWorldMap'
import { activeFilterChips, FilterPanelSection, FilterSelect, KvClearFiltersButton, KvFilterSearch, MatchFiltersPanel, type VenueLevel } from '@/components/kadra-v2/KadraV2Filters'
import { KvDecadeLegend, KvDecadesToggle, kvDecadeAttr, kvDecadesReason, kvDecadesRowsReason, kvPersonDecades, useKvDecades } from '@/components/kadra-v2/KadraV2Decades'
import { careerDecades } from '@/lib/public/decades'
import {
  formatPointsPerMatch,
  KV_HEAD_HEIGHT,
  KV_ORDER_AGE,
  KV_RESPONSIVE_GRID,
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
} from '@/lib/public/filters/matchFilters'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import type { PublicPlayer } from '@/lib/public/players/players'
import { numberReferees, refereeStats, type PublicReferee, type RefereeRow, type RefereeStats } from '@/lib/public/referees/referees'
import { displayName, formatAge, POLISH_COLLATOR, shortDisplayName, type PersonAge } from '@/lib/public/people'
import { cardsCount, CARDS_SINCE_NOTE } from '@/lib/public/cards'
import { formatNumber, formatYearRange, normalizeText, pluralPl } from '@/lib/public/format'

// ---------------------------------------------------------------------------
// Typy i stan w URL
// ---------------------------------------------------------------------------

type Tab = 'general' | 'cards' | 'age'
// Widok (pasek „Pokaż”): Ogólne, Kartki i karne — Wszyscy, Wg krajów (belki krajów sędziów) albo Nieneutralni (dwie
// grupy: z kraju rywala i z Polski); Wiek — Wszyscy.
type View = 'all' | 'bycountry' | 'nonneutral'
// Próg meczów „>1” (Ogólne, Kartki i karne; łączy się z każdym widokiem).
type MinApps = 'all' | 'gt1'
type CardKey = 'plYellow' | 'plRed' | 'rvYellow' | 'rvRed' | 'cardsPm' | 'plPens' | 'rvPens'
type SortKey = 'number' | 'matches' | 'wins' | 'draws' | 'losses' | 'scored' | 'conceded' | 'diff' | 'ppm' | 'age' | CardKey
type SortSpec = { readonly keys: readonly SortKey[]; readonly key: SortKey; readonly dir: KvSortDir }

const SORT_KEYS: readonly SortKey[] = [
  'number', 'matches', 'wins', 'draws', 'losses', 'scored', 'conceded', 'diff', 'ppm', 'age',
  'plYellow', 'plRed', 'rvYellow', 'rvRed', 'cardsPm', 'plPens', 'rvPens',
]
const TABS: readonly Tab[] = ['general', 'cards', 'age']
// Sortowanie dostępne na zakładce i stan domyślny (nie trafia do URL).
const SORT_SPECS: Readonly<Record<Tab, SortSpec>> = {
  general: { keys: ['number', 'matches', 'wins', 'draws', 'losses', 'scored', 'conceded', 'diff', 'ppm'], key: 'matches', dir: 'desc' },
  cards: { keys: ['number', 'matches', 'plYellow', 'plRed', 'rvYellow', 'rvRed', 'cardsPm', 'plPens', 'rvPens'], key: 'plYellow', dir: 'desc' },
  age: { keys: ['number', 'age'], key: 'age', dir: 'asc' },
}

// Pierwsze kliknięcie: wiek od najmłodszego, reszta od największej wartości (Nr — od najnowszego sędziego).
function firstDirOf(key: SortKey): KvSortDir {
  return key === 'age' ? 'asc' : 'desc'
}

const NON_NEUTRAL_TITLE = 'Sędziowie nieneutralni — z Polski albo z kraju rywala (kraj sędziego w dniu meczu; miejsce meczu bez znaczenia). Tylko takie mecze, w dwóch grupach: „Z kraju rywala” i „Z Polski”'

function viewOptionsOf(tab: Tab): Array<{ key: View; label: string; title?: string }> {
  if (tab === 'age') return [{ key: 'all', label: 'Wszyscy' }]
  return [
    { key: 'all', label: 'Wszyscy' },
    {
      key: 'bycountry',
      label: 'Wg krajów',
      title: 'Kraje sędziów — po rozwinięciu sędziowie z tego kraju (liczby kraju: mecze Polski sędziowane przez sędziów z tego kraju). RFN pod „Niemcy”, ZSRR pod „Rosja”, jak na karcie Kraje; NRD osobno',
    },
    { key: 'nonneutral', label: 'Nieneutralni', title: NON_NEUTRAL_TITLE },
  ]
}

function viewAllowed(view: View, tab: Tab): boolean {
  return viewOptionsOf(tab).some((option) => option.key === view)
}

// Mapa świata (2026-12-08, decyzja użytkownika): tylko Ogólne → Wszyscy, miary Sędziowie · Mecze · Pkt/mecz (pozostałe
// statystyki słabo nadają się na mapę). Kraj jak w „Wg krajów” (RFN pod „Niemcy”); NRD — kafelek pod listą.
type MapShow = 'referees' | 'matches' | 'ppm'
const MAP_SHOW_KEYS: readonly MapShow[] = ['referees', 'matches', 'ppm']
const MAP_SHOW_OPTIONS: ReadonlyArray<{ key: MapShow; label: string; title: string }> = [
  { key: 'referees', label: 'Sędziowie', title: 'Liczba sędziów z listy z tego kraju' },
  { key: 'matches', label: 'Mecze', title: 'Mecze Polski sędziowane przez sędziów z tego kraju' },
  { key: 'ppm', label: 'Pkt/mecz', title: 'Punkty Polski na mecz w meczach sędziów z tego kraju (3 za zwycięstwo, 1 za remis; karne = remis). Przy kraju z jednym–dwoma meczami kolor skrajny — podstawa w dymku' },
]
const REFEREE_MAP_TITLE = 'kraje sędziów na mapie (Europa albo cały świat); liczbę na mapie wybierasz w pasku „Na mapie”'

// Mapa świata — kod i granice krajów pobierane dopiero po wybraniu formy „Mapa”.
const KvWorldMap = dynamic(() => import('@/components/kadra-v2/KvWorldMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[22rem] items-center justify-center rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] text-[15px] text-[var(--kv-text-muted)]">
      Wczytywanie mapy…
    </div>
  ),
})

// Filtry meczów (comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp) — wspólne dla kart V2 — plus kraj sędziego.
type UiState = MatchFilterState & {
  tab: Tab
  q: string
  country: string | null
  sort: SortKey | null
  dir: KvSortDir
  view: View
  minApps: MinApps
  // Telefon: statystyka w kolumnie zmiennej, gdy „Według” wskazuje kolumnę stałą (Mecze) albo numer (ostatnio wybrana).
  show: SortKey | null
  // Mapa świata (Ogólne → Wszyscy): forma, miara „Na mapie” i ujęcie (Europa na start, albo Świat).
  as: 'table' | 'map'
  mshow: MapShow | null
  mregion: WorldMapFrame
}

function parseUiState(search: string): UiState {
  const params = new URLSearchParams(search)
  const tab: Tab = TABS.find((key) => key === params.get('tab')) ?? 'general'
  const rawSort = params.get('sort')
  const rawView: View = params.get('view') === 'bycountry' ? 'bycountry' : params.get('view') === 'nonneutral' ? 'nonneutral' : 'all'
  return {
    ...readMatchFilters(params),
    tab,
    q: params.get('q') ?? '',
    country: params.get('country') || null,
    sort: rawSort && (SORT_KEYS as readonly string[]).includes(rawSort) ? (rawSort as SortKey) : null,
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
    view: viewAllowed(rawView, tab) ? rawView : 'all',
    minApps: params.get('min') === '1' ? 'gt1' : 'all',
    show: SORT_KEYS.find((key) => key === params.get('show')) ?? null,
    as: params.get('as') === 'map' ? 'map' : 'table',
    mshow: MAP_SHOW_KEYS.find((key) => key === params.get('mshow')) ?? null,
    mregion: params.get('mregion') === 'world' ? 'world' : 'europe',
  }
}

function buildSearch(state: UiState): string {
  const params = new URLSearchParams()
  if (state.tab !== 'general') params.set('tab', state.tab)
  if (state.q.trim()) params.set('q', state.q.trim())
  if (state.country) params.set('country', state.country)
  writeMatchFilters(params, state)
  if (state.sort) {
    params.set('sort', state.sort)
    params.set('dir', state.dir)
  }
  if (state.view !== 'all') params.set('view', state.view)
  if (state.minApps !== 'all') params.set('min', '1')
  if (state.show) params.set('show', state.show)
  if (state.as === 'map') {
    params.set('as', 'map')
    if (state.mshow) params.set('mshow', state.mshow)
    if (state.mregion !== 'europe') params.set('mregion', state.mregion)
  }
  const search = params.toString()
  return search ? `?${search}` : ''
}

// ---------------------------------------------------------------------------
// Kolumny (stałe szerokości: kreski w nagłówku i w wierszach stoją w tych samych miejscach) — jak u Trenerów
// ---------------------------------------------------------------------------

// phone — napis (i ikona) w kolumnie zmiennej telefonu, gdy różni się od komputera; summary — nazwa w linijce nad
// meczami w rozwinięciu na telefonie (kolumny bez napisu, same ikony).
type RefereeColumn = KvHeadColumn & { key: SortKey; width: string; phone?: { label: string; icon?: ReactNode }; summary?: string }
type ColumnGroup = { label: string; columns: RefereeColumn[] }

const COL: Record<'matches' | 'wins' | 'draws' | 'losses' | 'scored' | 'conceded' | 'diff' | 'ppm', RefereeColumn> = {
  matches: { key: 'matches', label: 'Mecze', title: 'Mecze Polski sędziowane przez sędziego', width: '4rem', filters: 'applied' },
  wins: { key: 'wins', label: 'Z', title: 'Zwycięstwa Polski', width: '2.75rem', tone: 'win', filters: 'applied' },
  draws: { key: 'draws', label: 'R', title: 'Remisy (także mecze rozstrzygnięte w karnych)', width: '2.75rem', tone: 'draw', filters: 'applied' },
  losses: { key: 'losses', label: 'P', title: 'Porażki Polski', width: '2.75rem', tone: 'loss', filters: 'applied' },
  scored: { key: 'scored', label: '+', title: 'Bramki zdobyte przez Polskę', width: '2.75rem', filters: 'applied' },
  conceded: { key: 'conceded', label: '−', title: 'Bramki stracone przez Polskę', width: '2.75rem', filters: 'applied' },
  diff: { key: 'diff', label: '+/−', title: 'Różnica bramek Polski', width: '3rem', filters: 'applied' },
  ppm: { key: 'ppm', label: 'Pkt/mecz', title: 'Średnia punktów Polski na mecz w meczach sędziego (3 za zwycięstwo, 1 za remis; karne = remis)', width: '5rem', filters: 'applied' },
}
const GENERAL_GROUPS: ColumnGroup[] = [
  { label: 'Bilans Polski', columns: [COL.matches, COL.wins, COL.draws, COL.losses] },
  { label: 'Bramki Polski', columns: [COL.scored, COL.conceded, COL.diff] },
  { label: '', columns: [COL.ppm] },
]

// Kartki i karne: kolumny kartek z samą ikoną (żółta / czerwona) pod podpisem grupy — napisy „Żółte” / „Czerwone” nie
// mieszczą się w czterech kolumnach obok nazwiska przy 1280 px. Karne — liczba podyktowanych (gol + obroniony + spudłowany).
const CARD_ICON = 'h-4 w-4 shrink-0'
// Kolumna z samą ikoną: napis z niewidoczną spacją ma wysokość linijki tekstu — przycisk jest tak wysoki jak w kolumnach
// z napisem, więc podpis grupy i strzałka sortowania stoją w tej samej linii co w sąsiednich grupach.
const ICON_ONLY = String.fromCharCode(0x200b)
const CARD_COL: Record<'matches' | CardKey, RefereeColumn> = {
  matches: { ...COL.matches, title: `Mecze Polski sędziowane przez sędziego (karne — wszystkie mecze; kartki — tylko od 31 maja 1970 r., wcześniej nie było kartek)` },
  plYellow: { key: 'plYellow', label: ICON_ONLY, icon: <YellowCardIcon className={CARD_ICON} />, title: `Żółte kartki zawodników Polski (także druga żółta). ${CARDS_SINCE_NOTE}`, width: '3.5rem', filters: 'applied', phone: { label: 'PL', icon: <YellowCardIcon className={CARD_ICON} /> }, summary: 'Żółte PL' },
  plRed: { key: 'plRed', label: ICON_ONLY, icon: <RedCardIcon className={CARD_ICON} />, title: `Czerwone kartki zawodników Polski (także za drugą żółtą). ${CARDS_SINCE_NOTE}`, width: '3.5rem', filters: 'applied', phone: { label: 'PL', icon: <RedCardIcon className={CARD_ICON} /> }, summary: 'Czerwone PL' },
  rvYellow: { key: 'rvYellow', label: ICON_ONLY, icon: <YellowCardIcon className={CARD_ICON} />, title: `Żółte kartki zawodników rywala (także druga żółta). ${CARDS_SINCE_NOTE}`, width: '3.5rem', filters: 'applied', phone: { label: 'Ryw.', icon: <YellowCardIcon className={CARD_ICON} /> }, summary: 'Żółte ryw.' },
  rvRed: { key: 'rvRed', label: ICON_ONLY, icon: <RedCardIcon className={CARD_ICON} />, title: `Czerwone kartki zawodników rywala (także za drugą żółtą). ${CARDS_SINCE_NOTE}`, width: '3.5rem', filters: 'applied', phone: { label: 'Ryw.', icon: <RedCardIcon className={CARD_ICON} /> }, summary: 'Czerwone ryw.' },
  cardsPm: {
    key: 'cardsPm',
    label: 'Kartki/mecz',
    title: `Kartki na mecz — wszystkie pokazane kartki obu drużyn (żółte, także druga żółta, i bezpośrednie czerwone) / mecze. ${CARDS_SINCE_NOTE}`,
    width: '6rem',
    filters: 'applied',
    phone: { label: 'Kartki/m.' },
  },
  plPens: { key: 'plPens', label: 'Polski', title: 'Rzuty karne podyktowane dla Polski (w czasie gry, bez serii rzutów karnych): gol + obroniony + spudłowany', width: '4.25rem', filters: 'applied', phone: { label: 'PL', icon: <PenaltyGoalIcon className={CARD_ICON} /> }, summary: 'Karne dla PL' },
  rvPens: { key: 'rvPens', label: 'Rywala', title: 'Rzuty karne podyktowane dla rywala — przeciw Polsce (w czasie gry, bez serii rzutów karnych): gol + obroniony + spudłowany', width: '4.25rem', filters: 'applied', phone: { label: 'Ryw.', icon: <PenaltyGoalIcon className={CARD_ICON} /> }, summary: 'Karne dla ryw.' },
}
const CARD_GROUPS: ColumnGroup[] = [
  { label: '', columns: [CARD_COL.matches] },
  { label: 'Kartki Polski', columns: [CARD_COL.plYellow, CARD_COL.plRed] },
  { label: 'Kartki rywala', columns: [CARD_COL.rvYellow, CARD_COL.rvRed] },
  { label: '', columns: [CARD_COL.cardsPm] },
  { label: 'Karne dla', columns: [CARD_COL.plPens, CARD_COL.rvPens] },
]
const rem = (width: string) => Number.parseFloat(width)
const groupWidth = (columns: readonly RefereeColumn[]) => `${columns.reduce((sum, column) => sum + rem(column.width), 0)}rem`

const REFEREE_WORDS = ['sędzia', 'sędziów', 'sędziów'] as const
const NUMBER_TITLE = 'Numer sędziego — kolejność pierwszego meczu Polski, który sędziował (bez filtrów)'
const NUMBER_COLUMN: KvHeadColumn = { key: 'number', label: 'Nr', title: NUMBER_TITLE, filters: 'ignored' }

// Telefon: „Według” — pełne nazwy (zaczynają się od napisu z nagłówka) i opis kolejności słowami.
const SORT_LABELS: Record<SortKey, string> = {
  number: 'Nr (kolejność sędziów)',
  matches: 'Mecze',
  wins: 'Z (zwycięstwa Polski)',
  draws: 'R (remisy)',
  losses: 'P (porażki Polski)',
  scored: '+ (bramki zdobyte)',
  conceded: '− (bramki stracone)',
  diff: '+/− (różnica bramek)',
  ppm: 'Pkt/mecz (punkty Polski na mecz)',
  age: 'Wiek',
  plYellow: 'Żółte kartki Polski',
  plRed: 'Czerwone kartki Polski',
  rvYellow: 'Żółte kartki rywala',
  rvRed: 'Czerwone kartki rywala',
  cardsPm: 'Kartki/mecz (obu drużyn)',
  plPens: 'Karne dla Polski',
  rvPens: 'Karne dla rywala (przeciw Polsce)',
}
const ORDER_LABELS: Partial<Record<SortKey, KvOrderLabels>> = {
  number: { desc: 'od najnowszego', asc: 'od pierwszego' },
  age: KV_ORDER_AGE,
}

// Telefon: kolumna stała (Ogólne, Kartki i karne — Mecze, Wiek — wiek) + zmienna (Ogólne — na start Pkt/mecz, Kartki
// i karne — żółte Polski, a przy sortowaniu po Meczach — Kartki/mecz; Wiek — rok meczu).
const MOBILE_COL = '3.25rem'
const MOBILE_WIDE_COL = '4.25rem'
const PHONE_VARIABLE: Record<'general' | 'cards', SortKey> = { general: 'ppm', cards: 'cardsPm' }

// ---------------------------------------------------------------------------
// Pomocnicze
// ---------------------------------------------------------------------------

type Flag = { name: string; fifa: string | null }

function representedFlags(referee: PublicReferee): Flag[] {
  return referee.represented_country_names.map((name, index) => ({ name, fifa: referee.represented_country_fifa_codes[index] ?? null }))
}

// Kraj sędziego w meczu doliczany do następcy, jak na karcie Kraje (084): RFN → Niemcy, Czechosłowacja → Czechy;
// NRD i Słowacja osobno. Bez kraju w meczu — kraje osoby.
function rowCountries(referee: PublicReferee, row: RefereeRow): Flag[] {
  return row.countryGroup ? [row.countryGroup] : representedFlags(referee)
}

function rowCountryNames(referee: PublicReferee, row: RefereeRow): string[] {
  return rowCountries(referee, row).map((country) => country.name)
}

function matchesQuery(referee: PublicReferee, query: string): boolean {
  return !query || normalizeText(displayName(referee)).includes(query) || normalizeText(referee.nickname ?? '').includes(query)
}

// Dymek nazwiska (2026-12-08): data i kraj urodzenia (historyczny, z dopiskiem obecnego) — bez wieku.
function birthTooltip(referee: PublicReferee): string | undefined {
  const country = referee.birth_country_name
    ? referee.birth_country_current_name && referee.birth_country_current_name !== referee.birth_country_name
      ? `${referee.birth_country_name} (dziś ${referee.birth_country_current_name})`
      : referee.birth_country_name
    : null
  const lines = [
    referee.birth_date ? `Data urodzenia: ${formatDate(referee.birth_date)}` : null,
    country ? `Kraj urodzenia: ${country}` : null,
  ].filter(Boolean)
  return lines.length > 0 ? lines.join('\n') : undefined
}

// Dokładne daty pierwszego i ostatniego meczu (dymek przy okresie w latach).
function datesLabel(first: RefereeRow, last: RefereeRow): string {
  return first.match.idx === last.match.idx ? formatDate(first.match.date) : `${formatDate(first.match.date)} – ${formatDate(last.match.date)}`
}

function matchLabel(row: RefereeRow): string {
  return `${formatDate(row.match.date)} · ${row.match.homeTeamName} – ${row.match.awayTeamName}`
}

// Brak wartości (np. daty urodzenia) zawsze na końcu, niezależnie od kierunku.
function compareNullable(a: number | null, b: number | null, dir: KvSortDir): number {
  if (a === null && b === null) return 0
  if (a === null) return 1
  if (b === null) return -1
  return dir === 'asc' ? a - b : b - a
}

function compareRows(a: RefereeRow, b: RefereeRow): number {
  return a.match.date.localeCompare(b.match.date) || a.match.idx - b.match.idx
}

// Sędzia nieneutralny: kraj sędziego w dniu meczu to Polska albo kraj rywala (RFN przeciw RFN — tak; następcy bez
// znaczenia). Miejsce meczu się nie liczy.
type NonNeutralSide = 'rival' | 'poland'

function nonNeutralSide(row: RefereeRow): NonNeutralSide | null {
  const name = row.country?.name
  if (!name) return null
  if (name === 'Polska') return 'poland'
  return name === row.match.opponentCountryName ? 'rival' : null
}

// ---------------------------------------------------------------------------
// Kartki i karne w meczu (zbiory piłkarzy Polski i rywali)
// ---------------------------------------------------------------------------

type EventKind = 'yellow' | 'red' | 'penGoals' | 'penSaved' | 'penMissed'
// Jedna drużyna w meczu: żółte (także druga żółta), czerwone (także za drugą żółtą), bezpośrednie czerwone, karne
// w czasie gry według skutku; who — nazwiska do dymków.
type SideEvents = Record<EventKind, number> & { redDirect: number; who: Record<EventKind, string[]> }
type MatchEvents = { pl: SideEvents; rv: SideEvents }

function emptySide(): SideEvents {
  return { yellow: 0, red: 0, redDirect: 0, penGoals: 0, penSaved: 0, penMissed: 0, who: { yellow: [], red: [], penGoals: [], penSaved: [], penMissed: [] } }
}

function sidePens(side: SideEvents): number {
  return side.penGoals + side.penSaved + side.penMissed
}

// Pokazane kartki: żółte (także druga żółta) i bezpośrednie czerwone — jak „Kartki” u Trenerów.
function sideShown(side: SideEvents): number {
  return side.yellow + side.redDirect
}

// Mecz przed 1970 r. — tylko karne (ewentualne wykluczenia z tamtych lat nie są kartkami, jak w kolumnach); `lib/public/cards`.
function rowCardsCount(row: RefereeRow): boolean {
  return cardsCount(row.match.date)
}

function hasEvents(row: RefereeRow, events: MatchEvents | undefined): boolean {
  if (!events) return false
  const cards = rowCardsCount(row) ? events.pl.yellow + events.pl.red + events.rv.yellow + events.rv.red : 0
  return cards + sidePens(events.pl) + sidePens(events.rv) > 0
}

function buildMatchEvents(poland: readonly PublicPlayer[], rivals: readonly PublicPlayer[]): Map<number, MatchEvents> {
  const result = new Map<number, MatchEvents>()
  const add = (players: readonly PublicPlayer[], isPoland: boolean) => {
    for (const player of players) {
      for (const row of player.rows) {
        if (row.isPolandPlayer !== isPoland) continue
        const yellow = row.yellow + row.secondYellow
        if (yellow + row.red + row.penGoals + row.penSaved + row.penMissed === 0) continue
        let events = result.get(row.match.idx)
        if (!events) {
          events = { pl: emptySide(), rv: emptySide() }
          result.set(row.match.idx, events)
        }
        const side = isPoland ? events.pl : events.rv
        const name = displayName(player)
        const counted = (count: number) => (count > 1 ? `${name} (${count})` : name)
        side.yellow += yellow
        side.red += row.red
        side.redDirect += Math.max(0, row.red - row.secondYellow)
        side.penGoals += row.penGoals
        side.penSaved += row.penSaved
        side.penMissed += row.penMissed
        if (yellow > 0) side.who.yellow.push(counted(yellow))
        if (row.red > 0) side.who.red.push(row.secondYellow > 0 ? `${name} (za drugą żółtą)` : name)
        if (row.penGoals > 0) side.who.penGoals.push(counted(row.penGoals))
        if (row.penSaved > 0) side.who.penSaved.push(counted(row.penSaved))
        if (row.penMissed > 0) side.who.penMissed.push(counted(row.penMissed))
      }
    }
  }
  add(poland, true)
  add(rivals, false)
  return result
}

// Kartki i karne sędziego (albo grupy) z meczów na liście: kartki tylko z meczów od 1970 (cardMatches), karne ze wszystkich.
type CardStats = { cardMatches: number; plYellow: number; plRed: number; rvYellow: number; rvRed: number; shown: number; plPens: number; rvPens: number }

function cardStats(rows: readonly RefereeRow[], events: ReadonlyMap<number, MatchEvents> | null): CardStats | null {
  if (!events) return null
  const stats: CardStats = { cardMatches: 0, plYellow: 0, plRed: 0, rvYellow: 0, rvRed: 0, shown: 0, plPens: 0, rvPens: 0 }
  for (const row of rows) {
    const match = events.get(row.match.idx)
    if (rowCardsCount(row)) {
      stats.cardMatches += 1
      if (match) {
        stats.plYellow += match.pl.yellow
        stats.plRed += match.pl.red
        stats.rvYellow += match.rv.yellow
        stats.rvRed += match.rv.red
        stats.shown += sideShown(match.pl) + sideShown(match.rv)
      }
    }
    if (match) {
      stats.plPens += sidePens(match.pl)
      stats.rvPens += sidePens(match.rv)
    }
  }
  return stats
}

// ---------------------------------------------------------------------------
// Wiersze list
// ---------------------------------------------------------------------------

// Liczby wiersza (sędzia albo grupa): bilans i bramki; kartki i karne — tylko na zakładce Kartki i karne.
type Totals = { stats: RefereeStats; cards: CardStats | null }

// Sędzia na liście — wszystko liczone z meczów objętych filtrami (poza numerem).
type RefereeEntry = Totals & {
  key: string
  referee: PublicReferee
  filteredRows: RefereeRow[]
  first: RefereeRow
  last: RefereeRow
  number: number | null
  ageFirst: PersonAge | null
  ageLast: PersonAge | null
}

function makeEntry(key: string, referee: PublicReferee, rows: RefereeRow[], number: number | null, events: ReadonlyMap<number, MatchEvents> | null): RefereeEntry {
  const first = rows[0]
  const last = rows[rows.length - 1]
  return {
    key,
    referee,
    filteredRows: rows,
    first,
    last,
    stats: refereeStats(rows),
    cards: cardStats(rows, events),
    number,
    ageFirst: first.age,
    ageLast: last.age,
  }
}

// Grupy (pasek „Pokaż”): „Wg krajów” — belka kraju (liczby z meczów jego sędziów) i sędziowie z tego kraju (tooltip —
// kraje doliczone do następcy, RFN pod „Niemcy”); „Nieneutralni” — „Z kraju rywala” i „Z Polski”.
type RefereeGroup = Totals & { key: string; name: string; flag: Flag | null; tooltip?: string; first: RefereeRow; last: RefereeRow; entries: RefereeEntry[] }

function statValue(totals: Totals, key: SortKey): number | null {
  const { stats, cards } = totals
  // Kartki: brak meczów od 1970 r. = brak wartości („–”, na końcu listy); karne liczone ze wszystkich meczów.
  const card = cards && cards.cardMatches > 0 ? cards : null
  switch (key) {
    case 'matches': return stats.matches
    case 'wins': return stats.wins
    case 'draws': return stats.draws
    case 'losses': return stats.losses
    case 'scored': return stats.scored
    case 'conceded': return stats.conceded
    case 'diff': return stats.scored - stats.conceded
    case 'ppm': return stats.pointsPerMatch
    case 'plYellow': return card?.plYellow ?? null
    case 'plRed': return card?.plRed ?? null
    case 'rvYellow': return card?.rvYellow ?? null
    case 'rvRed': return card?.rvRed ?? null
    case 'cardsPm': return card ? card.shown / card.cardMatches : null
    case 'plPens': return cards?.plPens ?? null
    case 'rvPens': return cards?.rvPens ?? null
    default: return null
  }
}

const NO_CARDS_TOOLTIP = 'Tylko mecze sprzed 31 maja 1970 r. — wtedy nie było kartek'

function statCell(totals: Totals, key: SortKey): ReactNode {
  const { stats } = totals
  if (key === 'diff') return <KvDiffValue value={stats.scored - stats.conceded} />
  if (key === 'ppm') return formatPointsPerMatch(stats.pointsPerMatch)
  const value = statValue(totals, key)
  if (value === null) return <span className="text-[var(--kv-text-subtle)]" data-tooltip={NO_CARDS_TOOLTIP}>–</span>
  if (key === 'cardsPm') return formatPointsPerMatch(value)
  return formatNumber(value)
}

// Wiek: ▲ według wieku w pierwszym meczu (najmłodsi), ▼ według wieku w ostatnim meczu (najstarsi).
function entryValue(entry: RefereeEntry, key: SortKey, dir: KvSortDir): number | null {
  if (key === 'number') return entry.number
  if (key === 'age') return (dir === 'asc' ? entry.ageFirst : entry.ageLast)?.totalDays ?? null
  return statValue(entry, key)
}

function compareEntries(key: SortKey, dir: KvSortDir) {
  return (a: RefereeEntry, b: RefereeEntry) =>
    compareNullable(entryValue(a, key, dir), entryValue(b, key, dir), dir)
    || b.stats.matches - a.stats.matches
    || POLISH_COLLATOR.compare(displayName(a.referee), displayName(b.referee))
}

// Rozwinięcie posortowane po statystyce z odpowiednikiem w meczu: na górze mecze z największą wartością (kvOrderExpansion).
const MATCH_POINTS = { W: 3, D: 1, L: 0 } as const

function matchValueOf(key: SortKey, events: ReadonlyMap<number, MatchEvents> | null): ((row: RefereeRow) => number) | null {
  const of = (pick: (match: MatchEvents) => number) => (row: RefereeRow) => {
    const match = events?.get(row.match.idx)
    return match ? pick(match) : 0
  }
  // Kartki z meczów sprzed 1970 r. się nie liczą (jak w kolumnach).
  const cardOf = (pick: (match: MatchEvents) => number) => (row: RefereeRow) => (rowCardsCount(row) ? of(pick)(row) : 0)
  switch (key) {
    case 'wins': return (row) => (row.outcome === 'W' ? 1 : 0)
    case 'draws': return (row) => (row.outcome === 'D' ? 1 : 0)
    case 'losses': return (row) => (row.outcome === 'L' ? 1 : 0)
    case 'scored': return (row) => row.goalsFor
    case 'conceded': return (row) => row.goalsAgainst
    case 'diff': return (row) => row.goalsFor - row.goalsAgainst
    case 'ppm': return (row) => (row.outcome ? MATCH_POINTS[row.outcome] : 0)
    case 'plYellow': return cardOf((match) => match.pl.yellow)
    case 'plRed': return cardOf((match) => match.pl.red)
    case 'rvYellow': return cardOf((match) => match.rv.yellow)
    case 'rvRed': return cardOf((match) => match.rv.red)
    case 'cardsPm': return cardOf((match) => sideShown(match.pl) + sideShown(match.rv))
    case 'plPens': return of((match) => sidePens(match.pl))
    case 'rvPens': return of((match) => sidePens(match.rv))
    default: return null
  }
}

// Wiek — rekordy z listy (ramka): najmłodszy w pierwszym meczu (▲) i najstarszy w ostatnim (▼).
function ageRecords(entries: readonly RefereeEntry[]): { youngest: RefereeEntry | null; oldest: RefereeEntry | null } {
  let youngest: RefereeEntry | null = null
  let oldest: RefereeEntry | null = null
  for (const entry of entries) {
    if (entry.ageFirst && (!youngest?.ageFirst || entry.ageFirst.totalDays < youngest.ageFirst.totalDays)) youngest = entry
    if (entry.ageLast && (!oldest?.ageLast || entry.ageLast.totalDays > oldest.ageLast.totalDays)) oldest = entry
  }
  return { youngest, oldest }
}

function ageRecordTitle(entry: RefereeEntry | null, which: 'first' | 'last'): string {
  if (!entry) return ''
  const row = entry[which]
  return `${displayName(entry.referee)} — ${formatDate(row.match.date)}, ${row.match.homeTeamName} – ${row.match.awayTeamName}`
}

// ---------------------------------------------------------------------------
// Drobne komponenty
// ---------------------------------------------------------------------------

type RefereePeriod = { text: string; title: string }

// Nazwisko (telefon: inicjał imienia, ucięte „…”, nigdy w dwóch linijkach), flagi kraju (także na telefonie — kraj
// sędziego to główna informacja obok nazwiska), okres w nawiasie (tylko komputer), strzałka rozwinięcia.
function RefereeName({
  referee,
  short,
  basePath,
  flags,
  open,
  period = null,
}: {
  referee: PublicReferee
  short: string
  basePath: string
  flags: readonly Flag[]
  open: boolean
  period?: RefereePeriod | null
}) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <SmartPrefetchLink
        href={`${basePath}/${referee.id}`}
        onClick={(event) => event.stopPropagation()}
        data-tooltip={birthTooltip(referee)}
        className="kv-name truncate text-[16px] font-bold hover:text-[var(--kv-green-bright)]"
      >
        <span className="md:hidden">{short}</span>
        <span className="max-md:hidden">{displayName(referee)}</span>
        {referee.death_date ? <span className="ml-1 font-black text-[var(--kv-text-subtle)]">†</span> : null}
      </SmartPrefetchLink>
      {flags.map((flag) => (
        <CountryFlag key={flag.name} fifaCode={flag.fifa} countryName={flag.name} glossy className="h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px]" />
      ))}
      {period ? (
        <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip={period.title}>
          ({period.text})
        </span>
      ) : null}
      <KvExpandChevron open={open} />
    </span>
  )
}

// Wynik z flagami w rozwinięciu; ramka: zwycięstwo / porażka Polski. Telefon: sam wynik.
function MatchScore({ row }: { row: RefereeRow }) {
  const { match } = row
  const borderColor = row.outcome === 'W' ? 'var(--kv-win)' : row.outcome === 'L' ? 'var(--kv-loss)' : 'var(--kv-chip-border)'
  const flagClass = 'h-[18px] w-[27px] ring-1 ring-neutral-500/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),inset_0_-1px_1px_rgba(0,0,0,0.6),0_1px_2px_rgba(0,0,0,0.7),0_4px_8px_rgba(0,0,0,0.45)] max-md:hidden'
  return (
    <span className="inline-flex items-center gap-1.5 md:gap-3">
      <CountryFlag fifaCode={match.homeFifa} countryName={match.homeTeamName} glossy className={flagClass} />
      <span
        className="inline-flex min-w-[2.75rem] items-center justify-center rounded-md border-[1.5px] bg-[var(--kv-score-bg)] px-1.5 py-0.5 text-[14px] font-bold tabular-nums md:min-w-[3rem] md:px-2"
        style={{ borderColor }}
        data-tooltip={match.shootoutScore ? `Karne ${match.shootoutScore}` : undefined}
      >
        {match.finalScore ?? '–'}
      </span>
      <CountryFlag fifaCode={match.awayFifa} countryName={match.awayTeamName} glossy className={flagClass} />
    </span>
  )
}

// ---------------------------------------------------------------------------
// Główny komponent
// ---------------------------------------------------------------------------

export type RefereesData = { referees: readonly PublicReferee[]; matches: readonly PublicMatch[] }

const NO_REFEREES: readonly PublicReferee[] = []
const NO_MATCHES: readonly PublicMatch[] = []

// Grupy „Nieneutralni” — na start zwinięte, jak kraje (decyzja użytkownika 2026-12-08). „Z kraju rywala” bez jednego kraju —
// „flaga świata” (`WorldFlag`) w miejscu flagi, żeby nazwa stała w jednej linii z „Z Polski”.
const NON_NEUTRAL_GROUPS: ReadonlyArray<{ side: NonNeutralSide; key: string; name: string; flag: Flag | null; tooltip: string }> = [
  { side: 'rival', key: 'nn:rival', name: 'Z kraju rywala', flag: null, tooltip: 'Sędzia z kraju rywala Polski w tym meczu (kraj sędziego w dniu meczu)' },
  { side: 'poland', key: 'nn:poland', name: 'Z Polski', flag: { name: 'Polska', fifa: 'POL' }, tooltip: 'Sędzia z Polski w meczu Polski' },
]

export default function PublicRefereesV2({
  data,
  error,
  players = null,
  playersError = null,
  onPlayersNeeded,
  initialSearch,
  basePath = '/people',
}: {
  data: RefereesData | null
  error: string | null
  // Piłkarze Polski i rywali (zakładka Kartki i karne) — pobierani dopiero po wejściu na zakładkę (`onPlayersNeeded`).
  players?: { poland: readonly PublicPlayer[]; rivals: readonly PublicPlayer[] } | null
  playersError?: string | null
  onPlayersNeeded?: () => void
  initialSearch: string
  basePath?: string
}) {
  const [ui, setUi] = useState<UiState>(() => parseUiState(initialSearch))
  const [expandedKey, setExpandedKey] = useState<string | null>(null)
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set())
  const [visibleCount, setVisibleCount] = useState(KV_PAGE_SIZE)

  useEffect(() => {
    const onPopState = () => setUi(parseUiState(window.location.search))
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  function update(patch: Partial<UiState>, push = false) {
    const next = { ...ui, ...patch }
    const url = `${window.location.pathname}${buildSearch(next)}`
    if (push) window.history.pushState(null, '', url)
    else window.history.replaceState(null, '', url)
    setUi(next)
    setVisibleCount(KV_PAGE_SIZE)
  }

  const referees = data?.referees ?? NO_REFEREES
  const catalog = data?.matches ?? NO_MATCHES
  const activeTab = ui.tab
  const view: View = viewAllowed(ui.view, activeTab) ? ui.view : 'all'
  // Próg na Ogólnych i w Kartkach i karnych (Wiek — bez progów, jak Wiek trenerów rywali).
  const minApps: MinApps = activeTab !== 'age' ? ui.minApps : 'all'
  const toggleOn = minApps !== 'all'
  const isCards = activeTab === 'cards'
  // Mapa świata: tylko Ogólne → Wszyscy (adres z `as=map` gdzie indziej pokazuje tabelę).
  const presentation: KvPresentation = ui.as === 'map' && activeTab === 'general' && view === 'all' ? 'map' : 'table'
  const mapOn = presentation === 'map'
  // „Oznacz dekady kolorem” (KadraV2Decades.tsx): dekada sędziego z meczów Polski, które sędziował (bez filtrów); przy
  // mapie wyszarzone, tak samo w Wg krajów i Nieneutralnych (wiersze to kraje / grupy — bez „kiedy”, sędziowie
  // w rozwinięciu też bez koloru; zasada 2026-12-18).
  const decadesReason = kvDecadesReason(presentation)
    ?? (view === 'bycountry' ? kvDecadesRowsReason('kraje sędziów') : view === 'nonneutral' ? kvDecadesRowsReason('grupy „Z kraju rywala” i „Z Polski”') : undefined)
  const decadesMeaning = kvPersonDecades('sędzia sędziował najwięcej meczów Polski')
  const decadesStored = useKvDecades()
  const decadesOn = decadesStored && !decadesReason
  const refereeDecades = useMemo(
    () => (decadesOn ? careerDecades(referees, (referee) => referee.id, (referee) => referee.rows.map((row) => row.match.year)) : new Map<string, number>()),
    [decadesOn, referees],
  )

  // Piłkarze (kartki i karne w każdym meczu) — dopiero na zakładce Kartki i karne.
  useEffect(() => {
    if (isCards) onPlayersNeeded?.()
  }, [isCards, onPlayersNeeded])
  const matchEvents = useMemo(() => (players ? buildMatchEvents(players.poland, players.rivals) : null), [players])
  // Liczby kartek tylko na zakładce Kartki i karne (gdzie indziej wiersze ich nie pokazują).
  const tabEvents = isCards ? matchEvents : null

  const { comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp } = ui
  const filters = useMemo<MatchFilterState>(
    () => ({ comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp }),
    [comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp]
  )

  const refereeMatches = useMemo(() => {
    const byIdx = new Map<number, PublicMatch>()
    for (const referee of referees) for (const row of referee.rows) byIdx.set(row.match.idx, row.match)
    return [...byIdx.values()]
  }, [referees])

  const filterOptions = useMemo(() => buildMatchFilterOptions(refereeMatches, filters, 'poland'), [refereeMatches, filters])
  const allowed = useMemo(() => allowedMatches(catalog, filters, 'poland'), [catalog, filters])

  // Numer sędziego — z wszystkich meczów, bez filtrów.
  const numbers = useMemo(() => numberReferees(referees), [referees])

  // Telefon: inicjał imienia i nazwisko; gdy ten sam skrót ma kilku sędziów — pełne imię i nazwisko.
  const ambiguousShortNames = useMemo(() => {
    const counts = new Map<string, number>()
    for (const referee of referees) {
      const short = shortDisplayName(referee)
      counts.set(short, (counts.get(short) ?? 0) + 1)
    }
    return new Set([...counts].filter(([, count]) => count > 1).map(([name]) => name))
  }, [referees])
  const shortName = (referee: PublicReferee) => {
    const short = shortDisplayName(referee)
    return ambiguousShortNames.has(short) ? displayName(referee) : short
  }

  // Kraje sędziów do filtra — następcy jak na karcie Kraje, z krajami doliczonymi w nawiasie:
  // „Niemcy (w tym RFN)”, „Rosja (w tym ZSRR)”; NRD i Słowacja osobno. Alfabetycznie.
  const countryOptions = useMemo(() => {
    const members = new Map<string, Set<string>>()
    for (const referee of referees) {
      for (const row of referee.rows) {
        for (const name of rowCountryNames(referee, row)) {
          const set = members.get(name) ?? new Set<string>()
          if (row.country && row.country.name !== name) set.add(row.country.name)
          members.set(name, set)
        }
      }
    }
    return [...members.entries()]
      .sort(([a], [b]) => POLISH_COLLATOR.compare(a, b))
      .map(([name, parts]) => ({
        id: name,
        name: parts.size ? `${name} (w tym ${[...parts].sort((a, b) => POLISH_COLLATOR.compare(a, b)).join(', ')})` : name,
      }))
  }, [referees])

  function selectVenue(level: VenueLevel, id: string | null) {
    update(cascadeVenueSelection(refereeMatches, level, id))
  }

  const query = normalizeText(ui.q.trim())
  const country = ui.country

  // --- Sortowanie zakładki ---

  const defaultSortKey: SortKey = SORT_SPECS[activeTab].key
  const defaultSortDir: KvSortDir = SORT_SPECS[activeTab].dir
  const requestedSort: SortKey | null = ui.sort && SORT_SPECS[activeTab].keys.includes(ui.sort) ? ui.sort : null
  const sortKey: SortKey = requestedSort ?? defaultSortKey
  const sortDir: KvSortDir = requestedSort ? ui.dir : defaultSortDir

  // Telefon (Ogólne, Kartki i karne): kolumna stała Mecze + zmienna — statystyka z „Według”; przy sortowaniu po Meczach
  // albo numerze zostaje ostatnio wybrana (`show`), na start Pkt/mecz (Kartki i karne — Kartki/mecz).
  const phoneVariable: SortKey = activeTab === 'cards' ? PHONE_VARIABLE.cards : PHONE_VARIABLE.general
  const variableKey: SortKey = sortKey !== 'matches' && sortKey !== 'number' && sortKey !== 'age'
    ? sortKey
    : ui.show && SORT_SPECS[activeTab].keys.includes(ui.show) && ui.show !== 'matches' && ui.show !== 'number' ? ui.show : phoneVariable

  // Dwa stany: nowa kolumna = jej pierwszy kierunek, kolejne kliknięcia = odwrócenie. Stan domyślny nie trafia do URL.
  function changeSort(key: SortKey) {
    const nextDir: KvSortDir = sortKey !== key ? firstDirOf(key) : sortDir === 'desc' ? 'asc' : 'desc'
    // Sortowanie po kolumnie stałej (Mecze) albo numerze: kolumna zmienna zostaje przy tym, co pokazywała.
    const show = activeTab !== 'age' && (key === 'matches' || key === 'number') && variableKey !== phoneVariable ? variableKey : null
    if (key === defaultSortKey && nextDir === defaultSortDir) update({ sort: null, dir: defaultSortDir, show })
    else update({ sort: key, dir: nextDir, show })
  }

  // --- Sędziowie z co najmniej jednym meczem w zakresie filtrów (wyszukiwarka, kraj sędziego, próg) ---

  const nonNeutral = view === 'nonneutral'
  const entries = useMemo<RefereeEntry[]>(() => {
    const list: RefereeEntry[] = []
    for (const referee of referees) {
      if (!matchesQuery(referee, query)) continue
      // Kraj — mecze, w których sędzia reprezentował ten kraj albo jego poprzednika (RFN pod „Niemcy”; Habermann
      // w 1989 pod „NRD”). „Nieneutralni” — tylko mecze z sędzią z Polski albo z kraju rywala.
      const rows = referee.rows.filter(
        (row) =>
          allowed[row.match.idx] === 1
          && (!country || rowCountryNames(referee, row).includes(country))
          && (!nonNeutral || nonNeutralSide(row) !== null)
      )
      if (rows.length === 0) continue
      if (minApps === 'gt1' && rows.length <= 1) continue
      list.push(makeEntry(referee.id, referee, rows, numbers.get(referee.id) ?? null, tabEvents))
    }
    return list.sort(compareEntries(sortKey, sortDir))
  }, [referees, query, country, allowed, nonNeutral, minApps, numbers, tabEvents, sortKey, sortDir])

  // --- Grupy: „Wg krajów” i „Nieneutralni” (Ogólne, Kartki i karne) ---

  const groups = useMemo<RefereeGroup[]>(() => {
    // Mapa (Ogólne → Wszyscy) liczy kraje jak „Wg krajów”.
    if (activeTab === 'age' || (view === 'all' && !mapOn)) return []
    // Klucz grupy → flaga, nazwa, sędziowie z ich meczami w grupie i mecze grupy (każdy raz — do liczb grupy).
    type Bucket = { name: string; flag: Flag | null; tooltip?: string; members: Set<string>; byReferee: Map<string, { referee: PublicReferee; rows: RefereeRow[] }>; matches: Map<number, RefereeRow> }
    const buckets = new Map<string, Bucket>()
    const add = (key: string, init: () => Bucket, entry: RefereeEntry, row: RefereeRow) => {
      let bucket = buckets.get(key)
      if (!bucket) {
        bucket = init()
        buckets.set(key, bucket)
      }
      const own = bucket.byReferee.get(entry.referee.id) ?? { referee: entry.referee, rows: [] }
      own.rows.push(row)
      bucket.byReferee.set(entry.referee.id, own)
      bucket.matches.set(row.match.idx, row)
      return bucket
    }
    for (const entry of entries) {
      for (const row of entry.filteredRows) {
        if (view === 'nonneutral') {
          const side = nonNeutralSide(row)
          const spec = NON_NEUTRAL_GROUPS.find((group) => group.side === side)
          if (spec) add(spec.key, () => ({ name: spec.name, flag: spec.flag, tooltip: spec.tooltip, members: new Set(), byReferee: new Map(), matches: new Map() }), entry, row)
          continue
        }
        for (const flag of rowCountries(entry.referee, row)) {
          const bucket = add(flag.name, () => ({ name: flag.name, flag, members: new Set(), byReferee: new Map(), matches: new Map() }), entry, row)
          if (row.country && row.country.name !== flag.name) bucket.members.add(row.country.name)
        }
      }
    }
    const list: RefereeGroup[] = []
    for (const [key, bucket] of buckets) {
      const matchRows = [...bucket.matches.values()].sort(compareRows)
      const members = [...bucket.members].sort((a, b) => POLISH_COLLATOR.compare(a, b))
      list.push({
        key,
        name: bucket.name,
        flag: bucket.flag,
        tooltip: bucket.tooltip ?? (members.length > 0 ? `W tym sędziowie z: ${members.join(', ')}` : undefined),
        stats: refereeStats(matchRows),
        cards: cardStats(matchRows, tabEvents),
        first: matchRows[0],
        last: matchRows[matchRows.length - 1],
        entries: [...bucket.byReferee.values()]
          .map(({ referee, rows }) => makeEntry(`${key}:${referee.id}`, referee, rows, numbers.get(referee.id) ?? null, tabEvents))
          .sort(compareEntries(sortKey, sortDir)),
      })
    }
    // „Nieneutralni” — zawsze najpierw z kraju rywala, potem z Polski.
    if (view === 'nonneutral') return NON_NEUTRAL_GROUPS.flatMap((spec) => list.filter((group) => group.key === spec.key))
    // Po Nr kraje w kolejności pierwszego meczu Polski z ich sędzią (sędziowie w środku — po swoich numerach).
    return list.sort((a, b) =>
      (sortKey === 'number'
        ? compareRows(a.first, b.first) * (sortDir === 'asc' ? 1 : -1)
        : compareNullable(statValue(a, sortKey), statValue(b, sortKey), sortDir))
      || b.stats.matches - a.stats.matches
      || POLISH_COLLATOR.compare(a.name, b.name)
    )
  }, [activeTab, view, mapOn, entries, numbers, tabEvents, sortKey, sortDir])

  // --- Mapa świata: kraje sędziów z listy (te same grupy co „Wg krajów”) ---

  // Miara: wybór jawny (`mshow`), inaczej sortowanie tabeli po Meczach / Pkt/mecz, inaczej Sędziowie.
  const mapShow: MapShow = ui.mshow ?? (ui.sort === 'ppm' ? 'ppm' : ui.sort === 'matches' ? 'matches' : 'referees')
  const mapMetric: WorldMapMetric = mapShow === 'ppm'
    ? { label: 'Pkt/mecz', format: (value) => formatPointsPerMatch(value), integer: false, zeroCounts: true }
    : { label: mapShow === 'matches' ? 'Mecze' : 'Sędziowie', format: formatNumber, integer: true }
  const mapRegions = useMemo<WorldMapRegion[]>(() => {
    if (!mapOn) return []
    return groups.map((group) => {
      const { stats } = group
      const refereeCount = group.entries.length
      const value = mapShow === 'ppm' ? stats.pointsPerMatch : mapShow === 'matches' ? stats.matches : refereeCount
      const balance = `${stats.wins}-${stats.draws}-${stats.losses}`
      // Lista sędziów kraju: przy Pkt/mecz — od najwyższego, inaczej od największej liczby meczów.
      const ordered = [...group.entries].sort((a, b) =>
        (mapShow === 'ppm' ? compareNullable(a.stats.pointsPerMatch, b.stats.pointsPerMatch, 'desc') : 0)
        || b.stats.matches - a.stats.matches
        || POLISH_COLLATOR.compare(displayName(a.referee), displayName(b.referee)))
      return {
        key: group.key,
        name: group.name,
        fifa: group.flag?.fifa ?? null,
        value,
        basis: mapShow === 'ppm' ? `bilans ${balance} w ${formatNumber(stats.matches)} ${pluralPl(stats.matches, 'meczu', 'meczach', 'meczach')}` : null,
        summary: `${formatNumber(refereeCount)} ${pluralPl(refereeCount, ...REFEREE_WORDS)} · ${formatNumber(stats.matches)} ${pluralPl(stats.matches, 'mecz', 'mecze', 'meczów')}`,
        names: ordered.slice(0, 3).map((entry) => displayName(entry.referee)),
        note: group.tooltip,
        tiles: [
          ['Sędziowie', formatNumber(refereeCount), null],
          ['Mecze', formatNumber(stats.matches), null],
          ['Pkt/mecz', formatPointsPerMatch(stats.pointsPerMatch), `Bilans Polski: ${balance} (Z-R-P), bramki ${stats.scored}:${stats.conceded}`],
        ],
        rows: ordered.map((entry) => ({
          key: entry.key,
          name: displayName(entry.referee),
          href: `${basePath}/${entry.referee.id}`,
          sub: `${formatYearRange(entry.first.match.year, entry.last.match.year)} · bilans ${entry.stats.wins}-${entry.stats.draws}-${entry.stats.losses}`,
          values: [formatNumber(entry.stats.matches), formatPointsPerMatch(entry.stats.pointsPerMatch)] as const,
        })),
      }
    })
  }, [mapOn, groups, mapShow, basePath])

  // „Na mapie”: Mecze i Pkt/mecz ustawiają też sortowanie tabeli (po powrocie do tabeli lista ułożona według nich).
  function selectMapShow(key: MapShow) {
    if (key === 'ppm') update({ mshow: key, sort: 'ppm', dir: 'desc', show: null })
    else if (key === 'matches') update({ mshow: key, sort: null, dir: SORT_SPECS.general.dir, show: null })
    else update({ mshow: key })
  }

  // --- Ramka: sędziowie, ich kraje (grupy następców, z meczów na liście) i mecze na liście; Kartki i karne — kartki
  // i karne z meczów na liście (każdy mecz ma jednego sędziego, więc suma po sędziach liczy mecz raz); Wiek — rekordy ---

  const summary = useMemo(() => {
    const countries = new Set<string>()
    let matches = 0
    let shown = 0
    let pens = 0
    for (const { referee, filteredRows, cards } of entries) {
      matches += filteredRows.length
      for (const row of filteredRows) for (const name of rowCountryNames(referee, row)) countries.add(name)
      shown += cards?.shown ?? 0
      pens += (cards?.plPens ?? 0) + (cards?.rvPens ?? 0)
    }
    return { referees: entries.length, countries: countries.size, matches, shown, pens, ...ageRecords(entries) }
  }, [entries])

  const activeFilterCount = countActiveMatchFilters(filters) + (ui.q.trim() ? 1 : 0) + (ui.country ? 1 : 0)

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

  // Okres przy nazwisku: lata meczów Polski z tym sędzią (wg filtrów); dymek — dokładne daty.
  function periodOf(entry: RefereeEntry): RefereePeriod {
    return {
      text: formatYearRange(entry.first.match.year, entry.last.match.year),
      title: `${entry.first.match.idx === entry.last.match.idx ? 'Mecz' : 'Mecze'} Polski z tym sędzią (wg filtrów):\n${datesLabel(entry.first, entry.last)}`,
    }
  }

  function renderNumber(entry: RefereeEntry) {
    return entry.number !== null ? (
      <span className="text-center text-[15px] font-bold tabular-nums text-[var(--kv-text)]" data-tooltip-info={NUMBER_TITLE}>{entry.number}</span>
    ) : (
      <span className="text-center text-[var(--kv-text-subtle)]">–</span>
    )
  }

  // Kartki i karne w meczu: Polska, za nią rywal w nawiasie (jak Kartki u Trenerów); ikona zawsze z liczbą, w dymku
  // nazwiska. Mecz sprzed 1970 r. — tylko karne.
  function eventsCell(row: RefereeRow): ReactNode {
    const events = matchEvents?.get(row.match.idx)
    if (!events) return null
    const cards = rowCardsCount(row)
    const counted = (count: number, node: ReactNode, title: string, who: readonly string[]) =>
      count > 0 ? (
        <span key={title} className="inline-flex items-center gap-0.5" data-tooltip={`${title}: ${count}${who.length > 0 ? `\n${who.join(', ')}` : ''}`}>
          {node}
          {count}
        </span>
      ) : null
    const side = (team: SideEvents, name: string, rival: boolean) => [
      cards ? counted(team.yellow, <YellowCardIcon className={CARD_ICON} />, `Żółte kartki ${name}`, team.who.yellow) : null,
      cards ? counted(team.red, <RedCardIcon className={CARD_ICON} />, `Czerwone kartki ${name}`, team.who.red) : null,
      counted(team.penGoals, <PenaltyGoalIcon className={CARD_ICON} />, `Karne ${name} wykorzystane`, team.who.penGoals),
      counted(team.penSaved, <SavedPenaltyIcon className={CARD_ICON} />, rival ? 'Karne rywala obronione przez bramkarza Polski' : 'Karne Polski obronione przez bramkarza rywala', team.who.penSaved),
      counted(team.penMissed, <MissedPenaltyIcon className={CARD_ICON} />, `Karne ${name} spudłowane`, team.who.penMissed),
    ].filter(Boolean)
    const own = side(events.pl, 'Polski', false)
    const rival = side(events.rv, 'rywala', true)
    // Telefon: bez słowa „rywal” i w najwyżej 7,5 rem — przy wielu zdarzeniach rywal przechodzi do drugiej linijki,
    // zamiast zabrać miejsce na nazwę meczu.
    return (
      <span className="flex flex-wrap items-center justify-end gap-x-1.5 gap-y-0.5 max-md:max-w-[7.5rem]">
        {own}
        {rival.length > 0 ? (
          <span className="inline-flex items-center text-[var(--kv-text-muted)]">
            (<span className="mr-1 max-md:hidden">rywal</span>
            <span className="inline-flex items-center gap-1.5">{rival}</span>)
          </span>
        ) : null}
      </span>
    )
  }

  // Komórka meczu w rozwinięciu: na zakładce Wiek — wiek sędziego w tym meczu; Kartki i karne — kartki i karne.
  function matchCell(row: RefereeRow): ReactNode {
    if (activeTab === 'cards') return eventsCell(row)
    if (activeTab !== 'age') return null
    return row.age ? (
      <span className="whitespace-nowrap text-[var(--kv-text-muted)]" data-tooltip={`Wiek w tym meczu: ${formatAge(row.age)}`}>{row.age.years} l.</span>
    ) : (
      <span className="text-[var(--kv-text-subtle)]" data-tooltip="Brak daty urodzenia">–</span>
    )
  }

  // Rozwinięcie: mecze sędziego (od najnowszego; przy sortowaniu po statystyce z odpowiednikiem w meczu — na górze mecze
  // z największą wartością), nad nimi na telefonie liczby z kolumn, które się nie mieszczą. Kartki i karne — tylko mecze
  // z kartką albo karnym.
  function renderExpansion(entry: RefereeEntry, summaryItems: ReadonlyArray<[string, ReactNode]>) {
    const value = activeTab === 'age' ? null : matchValueOf(sortKey, matchEvents)
    const rows = isCards ? entry.filteredRows.filter((row) => hasEvents(row, matchEvents?.get(row.match.idx))) : entry.filteredRows
    return (
      <KvExpansion
        key={sortKey}
        items={kvOrderExpansion([...rows].reverse(), value)}
        itemKey={(row) => row.match.id}
        renderItem={(row) => <KvMatchLine match={row.match} score={<MatchScore row={row} />} cell={matchCell(row)} />}
        summary={summaryLine(summaryItems)}
        footer={<KvExpansionLink href={`${basePath}/${entry.referee.id}`}>Strona sędziego</KvExpansionLink>}
        emptyText={isCards ? 'Bez kartek i karnych w meczach tego sędziego (wg filtrów).' : undefined}
      />
    )
  }

  function summaryLine(items: ReadonlyArray<[string, ReactNode]>) {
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

  // Tabela: belka nagłówkowa (stała wysokość, przyklejona) + wiersze + „Pokaż więcej”.
  function renderTable(gridStyle: CSSProperties, minRem: number, header: ReactNode, rows: ReactNode, remaining: number) {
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

  const ROW_CLASS = `kv-row ${KV_RESPONSIVE_GRID} min-h-[42px] cursor-pointer items-center gap-x-1.5 px-2 py-1.5 md:gap-x-3 md:px-4`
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
  // Render: Ogólne i Kartki i karne (Wszyscy / Wg krajów / Nieneutralni)
  // -------------------------------------------------------------------------

  function renderStats() {
    if (entries.length === 0) return <KvPanelMessage>Brak sędziów pasujących do filtrów.</KvPanelMessage>
    const grouped = view !== 'all'
    const columnGroups = isCards ? CARD_GROUPS : GENERAL_GROUPS
    const allColumns = columnGroups.flatMap((group) => group.columns)
    // Kartki i karne: węższa kolumna nazwiska — pięć grup liczb mieści się obok niej przy 1280 px.
    const nameMin = isCards ? 11.5 : 14
    // Lp | Nr | Sędzia (okres) | grupy liczb. Telefon: Nr | Sędzia | Mecze | kolumna zmienna.
    const desktop = `2.25rem 2.75rem minmax(${nameMin}rem,1fr) ${columnGroups.map((group) => groupWidth(group.columns)).join(' ')}`
    const mobileKeys: SortKey[] = ['matches', variableKey]
    const columnOf = (key: SortKey) => allColumns.find((column) => column.key === key) ?? allColumns[0]
    const gridStyle = kvGridStyle(desktop, `2rem minmax(0,1fr) calc(${MOBILE_COL} + ${MOBILE_WIDE_COL} + 1px)`)
    const minRem = Math.ceil(2.25 + 2.75 + nameMin + allColumns.reduce((sum, column) => sum + rem(column.width), 0) + 0.75 * (columnGroups.length + 2) + 2)
    const header = (
      <>
        <span className="max-md:hidden" />
        <KvHeadGroup columns={[NUMBER_COLUMN]} activeKey={sortKey} dir={sortDir} onSort={headSort} />
        {view === 'bycountry' ? <KvHeadCount count={groups.length} words={['kraj', 'kraje', 'krajów']} /> : <KvHeadCount count={entries.length} words={REFEREE_WORDS} />}
        {columnGroups.map((group, index) => (
          <KvHeadGroup key={index} label={group.label} columns={group.columns} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        ))}
        <KvHeadGroup
          columns={mobileKeys.map((key, index) => {
            const column = columnOf(key)
            return {
              key,
              label: column.phone?.label ?? column.label,
              icon: column.phone ? column.phone.icon : column.icon,
              title: column.title,
              filters: 'applied' as const,
              width: index === 0 ? MOBILE_COL : MOBILE_WIDE_COL,
            }
          })}
          activeKey={sortKey}
          dir={sortDir}
          onSort={headSort}
          className="md:hidden"
          sortHint
        />
      </>
    )
    const toneOf = (column: RefereeColumn, active: boolean) =>
      column.tone ? KV_TONE_CLASS[column.tone] : active ? 'text-[var(--kv-text)]' : 'text-[var(--kv-text-muted)]'
    // Komórki liczb: grupy (komputer) i para kolumn telefonu.
    const valueCells = (totals: Totals) => (
      <>
        {columnGroups.map((group, groupIndex) => (
          <div key={groupIndex} className="flex max-md:hidden">
            {group.columns.map((column, index) => (
              <Fragment key={column.key}>
                {index > 0 ? <KvDivider className="h-5 self-center" /> : null}
                <span
                  className={`shrink-0 text-center text-[17px] tabular-nums ${column.key === sortKey ? 'font-bold' : 'font-semibold'} ${toneOf(column, column.key === sortKey)}`}
                  style={{ width: column.width }}
                >
                  {statCell(totals, column.key)}
                </span>
              </Fragment>
            ))}
          </div>
        ))}
        <div className="flex md:hidden">
          {mobileKeys.map((key, index) => (
            <Fragment key={key}>
              {index > 0 ? <KvDivider className="h-5 self-center" /> : null}
              <span
                className={`text-center text-[16px] tabular-nums ${key === sortKey ? 'font-bold' : 'font-semibold'} ${toneOf(columnOf(key), key === sortKey)}`}
                style={{ width: index === 0 ? MOBILE_COL : MOBILE_WIDE_COL }}
              >
                {statCell(totals, key)}
              </span>
            </Fragment>
          ))}
        </div>
      </>
    )
    // Telefon: nad meczami okres (na komputerze w nawiasie przy nazwisku) i liczby z kolumn, które się nie mieszczą.
    const hiddenSummary = (entry: RefereeEntry): Array<[string, ReactNode]> => [
      ['Okres', periodOf(entry).text],
      ...allColumns
        .filter((column) => !mobileKeys.includes(column.key))
        .map((column): [string, ReactNode] => [column.summary ?? column.label, statCell(entry, column.key)]),
    ]
    const refereeRow = (entry: RefereeEntry, index: number, nested = false) => {
      const open = expandedKey === entry.key
      return (
        <Fragment key={entry.key}>
          <div {...expandableRowProps(entry.key)} className={`${ROW_CLASS} ${nested ? 'md:pl-8' : ''}`} style={gridStyle} {...kvDecadeAttr(decadesOn, refereeDecades.get(entry.referee.id))}>
            <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden">{nested ? '' : index + 1}</span>
            {renderNumber(entry)}
            <RefereeName referee={entry.referee} short={shortName(entry.referee)} basePath={basePath} flags={representedFlags(entry.referee)} open={open} period={periodOf(entry)} />
            {valueCells(entry)}
          </div>
          {open ? renderExpansion(entry, hiddenSummary(entry)) : null}
        </Fragment>
      )
    }

    if (grouped) {
      const flagClass = 'h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px]'
      const rows = groups.map((group, index) => {
        const isOpen = openGroups.has(group.key)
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
              <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden">{index + 1}</span>
              {/* Kolumna Nr: grupa nie ma numeru — na telefonie (bez kolumny Lp) jej miejsce na liście. */}
              <span className="text-center text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)] md:invisible">{index + 1}</span>
              <span className="flex min-w-0 items-center gap-2">
                {/* „Z kraju rywala” nie ma jednej flagi — „flaga świata” w tym samym miejscu i rozmiarze. */}
                {group.flag ? <CountryFlag fifaCode={group.flag.fifa} countryName={group.flag.name} glossy className={flagClass} /> : <WorldFlag className={flagClass} tooltip="Różne kraje — zawsze kraj rywala w danym meczu" />}
                <span className="truncate text-[16px] font-bold" data-tooltip={group.tooltip}>
                  {group.name}
                </span>
                {/* Lata meczów Polski z sędziami z tej grupy — jak okres przy nazwisku sędziego. */}
                <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip={datesLabel(group.first, group.last)}>
                  ({formatYearRange(group.first.match.year, group.last.match.year)})
                </span>
                <span className="shrink-0 text-[13px] text-[var(--kv-text-muted)]" data-tooltip-info="Sędziowie z tej grupy na liście">
                  · {group.entries.length}<span className="max-md:hidden"> {pluralPl(group.entries.length, ...REFEREE_WORDS)}</span>
                </span>
                <KvExpandChevron open={isOpen} />
              </span>
              {valueCells(group)}
            </div>
            {isOpen ? group.entries.map((entry, entryIndex) => refereeRow(entry, entryIndex, true)) : null}
          </Fragment>
        )
      })
      return (
        <>
          {mobileSort(SORT_SPECS[activeTab].keys)}
          {renderTable(gridStyle, minRem, header, rows, 0)}
        </>
      )
    }

    const visible = entries.slice(0, visibleCount)
    return (
      <>
        {mobileSort(SORT_SPECS[activeTab].keys)}
        {renderTable(gridStyle, minRem, header, visible.map((entry, index) => refereeRow(entry, index)), entries.length - visible.length)}
      </>
    )
  }

  // -------------------------------------------------------------------------
  // Render: Wiek (jeden wiersz na sędziego, wg filtrów)
  // -------------------------------------------------------------------------

  function renderAge() {
    if (entries.length === 0) return <KvPanelMessage>Brak sędziów pasujących do filtrów.</KvPanelMessage>
    // Wiek w pierwszym meczu przy ▲ (najmłodsi), w ostatnim przy ▼ i przy sortowaniu po numerze.
    const which: 'first' | 'last' = sortKey === 'age' && sortDir === 'asc' ? 'first' : 'last'
    const ageColumn: KvHeadColumn = {
      key: 'age',
      label: which === 'first' ? 'w 1. meczu' : 'w ost. meczu',
      title: 'Wiek sędziego w meczu obok. ▲ od najmłodszego — wiek w pierwszym meczu z Polską; ▼ od najstarszego — wiek w ostatnim',
      width: '8rem',
      filters: 'applied',
    }
    // Lp | Nr | Sędzia | Wiek | Mecz. Telefon: Nr | Sędzia | Wiek | Rok meczu.
    const gridStyle = kvGridStyle('2.25rem 2.75rem minmax(16rem,1fr) 8rem 12rem', `2rem minmax(0,1fr) calc(5rem + ${MOBILE_COL} + 1px)`)
    const minRem = 46
    const visible = entries.slice(0, visibleCount)
    const header = (
      <>
        <span className="max-md:hidden" />
        <KvHeadGroup columns={[NUMBER_COLUMN]} activeKey={sortKey} dir={sortDir} onSort={headSort} />
        <KvHeadCount count={entries.length} words={REFEREE_WORDS} />
        <KvHeadGroup label="Wiek" columns={[ageColumn]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <span className="self-end pb-0.5 text-center text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip-info="Mecz, w którym sędzia miał wiek z kolumny obok">Mecz</span>
        <KvHeadGroup
          columns={[
            { ...ageColumn, label: 'Wiek', width: '5rem' },
            { key: 'year', label: 'Rok', title: 'Rok meczu, w którym sędzia miał wiek z kolumny obok', sortable: false, width: MOBILE_COL },
          ]}
          activeKey={sortKey}
          dir={sortDir}
          onSort={headSort}
          className="md:hidden"
          sortHint
        />
      </>
    )
    const rows = visible.map((entry, index) => {
      const open = expandedKey === entry.key
      const age = which === 'first' ? entry.ageFirst : entry.ageLast
      const ageRow = entry[which]
      const ageText = age ? formatAge(age) : '–'
      const summaryItems: Array<[string, ReactNode]> = [
        ...(entry.referee.birth_date ? [['Urodzony', formatDate(entry.referee.birth_date)] as [string, ReactNode]] : []),
        ['Mecz', `${formatDate(ageRow.match.date)} ${ageRow.match.homeFifa ?? ageRow.match.homeTeamName} – ${ageRow.match.awayFifa ?? ageRow.match.awayTeamName} ${ageRow.match.finalScore ?? ''}`],
      ]
      return (
        <Fragment key={entry.key}>
          <div {...expandableRowProps(entry.key)} className={ROW_CLASS} style={gridStyle} {...kvDecadeAttr(decadesOn, refereeDecades.get(entry.referee.id))}>
            <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden">{index + 1}</span>
            {renderNumber(entry)}
            <RefereeName referee={entry.referee} short={shortName(entry.referee)} basePath={basePath} flags={representedFlags(entry.referee)} open={open} />
            <span className={`whitespace-nowrap text-center text-[15px] tabular-nums max-md:hidden ${sortKey === 'age' ? 'font-bold' : 'font-semibold text-[var(--kv-text-muted)]'}`} data-tooltip={age ? undefined : 'Brak daty urodzenia'}>
              {ageText}
            </span>
            <span className="flex items-center justify-end gap-2 max-md:hidden" data-tooltip={matchLabel(ageRow)}>
              <span className="text-[13px] font-semibold tabular-nums text-[var(--kv-text-muted)]">{ageRow.match.year}</span>
              <MatchScore row={ageRow} />
            </span>
            <span className="flex md:hidden">
              <span className={`w-20 whitespace-nowrap text-center text-[14px] tabular-nums ${sortKey === 'age' ? 'font-bold' : 'font-semibold text-[var(--kv-text-muted)]'}`}>{ageText}</span>
              <KvDivider className="h-5 self-center" />
              <span className="text-center text-[15px] font-semibold tabular-nums text-[var(--kv-text-muted)]" style={{ width: MOBILE_COL }}>{ageRow.match.year}</span>
            </span>
          </div>
          {open ? renderExpansion(entry, summaryItems) : null}
        </Fragment>
      )
    })
    return (
      <>
        {mobileSort(SORT_SPECS.age.keys)}
        {renderTable(gridStyle, minRem, header, rows, entries.length - visible.length)}
      </>
    )
  }

  // -------------------------------------------------------------------------
  // Trzy liczby i pasek „Pokaż”
  // -------------------------------------------------------------------------

  const stats: [KvStatsItem, KvStatsItem, KvStatsItem] = activeTab === 'age'
    ? [
        { value: formatNumber(summary.referees), label: 'Sędziowie', title: 'Sędziowie z co najmniej jednym meczem na liście', filters: 'applied' },
        {
          value: summary.youngest?.ageFirst ? formatAge(summary.youngest.ageFirst) : '–',
          label: 'Najmłodszy',
          title: `Najmłodszy sędzia w pierwszym meczu z Polską (wg filtrów): ${ageRecordTitle(summary.youngest, 'first')}`,
          filters: 'applied',
        },
        {
          value: summary.oldest?.ageLast ? formatAge(summary.oldest.ageLast) : '–',
          label: 'Najstarszy',
          title: `Najstarszy sędzia w ostatnim meczu z Polską (wg filtrów): ${ageRecordTitle(summary.oldest, 'last')}`,
          filters: 'applied',
        },
      ]
    : isCards
    ? [
        { value: formatNumber(summary.referees), label: 'Sędziowie', title: 'Sędziowie z co najmniej jednym meczem na liście', filters: 'applied' },
        {
          value: matchEvents ? formatNumber(summary.shown) : '…',
          label: 'Kartki',
          title: `Kartki pokazane w meczach sędziów z listy — obu drużyn: żółte (także druga żółta) i bezpośrednie czerwone. ${CARDS_SINCE_NOTE}`,
          filters: 'applied',
        },
        {
          value: matchEvents ? formatNumber(summary.pens) : '…',
          label: 'Karne',
          title: 'Rzuty karne podyktowane w meczach sędziów z listy — dla obu drużyn, w czasie gry (bez serii rzutów karnych)',
          filters: 'applied',
        },
      ]
    : [
        { value: formatNumber(summary.referees), label: 'Sędziowie', title: 'Sędziowie z co najmniej jednym meczem na liście', filters: 'applied' },
        { value: formatNumber(summary.countries), label: 'Kraje', title: 'Kraje sędziów na liście (RFN liczona z Niemcami, ZSRR z Rosją — jak na karcie Kraje)', filters: 'applied' },
        { value: formatNumber(summary.matches), label: 'Mecze', title: 'Mecze Polski sędziowane przez sędziów z listy', filters: 'applied' },
      ]

  const viewOptions = viewOptionsOf(activeTab)
  const viewToggles = activeTab !== 'age'
    ? [{
        key: 'gt1',
        label: '>1',
        title: 'Tylko sędziowie z więcej niż jednym meczem (z uwzględnieniem filtrów). Łączy się z każdym wyborem w „Pokaż”.',
        active: minApps === 'gt1',
        onToggle: () => update({ minApps: minApps === 'gt1' ? 'all' : 'gt1' }),
      }]
    : []
  const viewLabel = [
    view !== 'all' || !toggleOn ? viewOptions.find((option) => option.key === view)?.label ?? null : null,
    toggleOn ? '>1' : null,
  ].filter(Boolean).join(' · ')

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  const tabs: KvTab<Tab>[] = [
    { key: 'general', label: 'Ogólne', icon: (cls) => <PitchIcon className={cls} /> },
    { key: 'cards', label: 'Kartki i karne', icon: (cls) => <YellowCardIcon className={cls} />, keepIconColors: true },
    { key: 'age', label: 'Wiek', icon: (cls) => <ClockIcon className={cls} /> },
  ]

  return (
    <KvCardLayout
      title="Sędziowie"
      shortTitle="Sędziowie"
      view={{ label: [viewLabel, kvPresentationLabel(presentation)].filter(Boolean).join(' · '), isDefault: view === 'all' && !toggleOn && presentation === 'table' }}
      activeFilters={[
        ...activeFilterChips(filters, filterOptions, (patch) => update(patch), { q: ui.q, onClear: () => update({ q: '' }) }),
        ...(ui.country ? [{ key: 'country', label: `Sędzia: ${countryOptions.find((option) => option.id === ui.country)?.name ?? 'kraj'}`, onRemove: () => update({ country: null }) }] : []),
      ]}
      statsIcon={<PersonIcon className="h-9 w-9 shrink-0 text-[var(--kv-icon)]" />}
      stats={stats}
      sidebar={
        <>
          <KvFilterSearch value={ui.q} onChange={(q) => update({ q })} placeholder="Szukaj: nazwisko…" ariaLabel="Szukaj sędziego" />

          <KvClearFiltersButton count={activeFilterCount} onClick={() => update({ ...EMPTY_MATCH_FILTERS, q: '', country: null })} />

          <MatchFiltersPanel
            state={filters}
            options={filterOptions}
            onChange={(patch) => update(patch)}
            onVenueSelect={selectVenue}
            periodPinned={<KvDecadesToggle meaning={decadesMeaning} disabledReason={decadesReason} />}
            extraSections={
              <FilterPanelSection
                id="referee-country"
                title="Kraj sędziego"
                summary={countryOptions.find((option) => option.id === ui.country)?.name ?? ''}
                active={Boolean(ui.country)}
                onClear={() => update({ country: null })}
                primary={
                  <FilterSelect ariaLabel="Kraj sędziego" value={ui.country} onChange={(value) => update({ country: value })} placeholder="Wszystkie kraje" options={countryOptions} />
                }
              />
            }
          />
        </>
      }
      tabs={tabs}
      activeTab={activeTab}
      tabsAriaLabel="Zakładki karty sędziów"
      activeFilterCount={activeFilterCount}
      onTabChange={(tab) => {
        setExpandedKey(null)
        // Widok zostaje, jeśli jest na nowej zakładce („Wszyscy”); inaczej — pierwszy widok zakładki.
        update({ tab, view: viewAllowed(view, tab) ? view : 'all', sort: null, dir: SORT_SPECS[tab].dir, show: null, as: 'table', mshow: null }, true)
      }}
    >
      {/* Pasek „Pokaż” (widoki) na każdej zakładce — zawsze w tym samym miejscu. Przełącznik „>1” (pole wyboru) łączy
          się z każdym widokiem — „Wszyscy” świeci się także przy nim i go nie wyłącza (2026-12-08). */}
      <KvViewBar<View>
        ariaLabel="Pokaż — lista sędziów"
        active={view}
        onChange={(next) => {
          setExpandedKey(null)
          // Nowy widok zaczyna się od tabeli (zasada serwisu, decyzja użytkownika 2026-12-16); mapa — po kliknięciu ikonki.
          update({ view: next, sort: null, dir: SORT_SPECS[activeTab].dir, show: null, as: 'table', mshow: null })
        }}
        options={viewOptions}
        toggles={viewToggles}
        // Ikonka mapy tylko w Ogólnych → Wszyscy (decyzja użytkownika 2026-12-08).
        presentation={activeTab === 'general' && view === 'all' ? (
          <KvPresentationSwitch
            active={presentation}
            options={[{ key: 'map', title: REFEREE_MAP_TITLE }]}
            // Mapa od miary na start (jak sortowanie tabeli) — wybór z „Na mapie” nie jest zapamiętywany.
            onChange={(next) => update({ as: next === 'map' ? 'map' : 'table', mshow: null })}
          />
        ) : undefined}
      />
      {mapOn ? (
        <KvViewBar<MapShow> label="Na mapie" ariaLabel="Pokaż na mapie" active={mapShow} onChange={selectMapShow} options={MAP_SHOW_OPTIONS} />
      ) : null}
      {!data ? (
        <KvPanelMessage>{error ? `Nie udało się wczytać danych (${error}). Odśwież stronę.` : 'Wczytywanie sędziów…'}</KvPanelMessage>
      ) : activeTab === 'age' ? (
        renderAge()
      ) : mapOn ? (
        entries.length === 0 ? (
          <KvPanelMessage>Brak sędziów pasujących do filtrów.</KvPanelMessage>
        ) : (
          <KvWorldMap
            regions={mapRegions}
            metric={mapMetric}
            frame={ui.mregion}
            onFrameChange={(mregion) => update({ mregion })}
            title="Kraj sędziego"
            listTitle="Kraje"
            regionWords={['kraj', 'kraje', 'krajów']}
            rowHeader={['Sędzia', 'Mecze', 'Pkt/mecz']}
            listName="lista sędziów"
            offMapTitle="Kraje, których nie ma na dzisiejszej mapie"
            offMapNote="Kraj sędziego w dniu meczu nie istnieje i nie ma następcy na mapie (np. NRD — liczona osobno, jak na karcie Kraje)"
            emptyNote={activeFilterCount ? 'Brak sędziów z tego kraju w zakresie filtrów' : 'Brak sędziów z tego kraju'}
            ariaLabel="Mapa krajów sędziów"
          />
        )
      ) : isCards && !matchEvents ? (
        <KvPanelMessage>{playersError ? `Nie udało się wczytać kartek (${playersError}). Odśwież stronę.` : 'Wczytywanie kartek i karnych…'}</KvPanelMessage>
      ) : (
        renderStats()
      )}
    </KvCardLayout>
  )
}
