'use client'

// Karta Trenerzy (Kadra V2) na wspólnym szkielecie KvCardLayout — według wzoru karty Piłkarze (sekcje 7 i 18 dokumentacji).
// Polska: Ogólne (bilans, numer trenera) · Chronologia (kadencje i zastępstwa) · Bramki (na mecz, czyste konta) ·
// Zawodnicy (zawodnicy i kapitanowie; widok Debiuty — debiut = pierwszy występ, przy wspólnym prowadzeniu każdemu) ·
// Kartki (Polski i czerwone rywala, „Po 1970”) · Karne i ET (karne w meczu, serie karnych, dogrywki) · Wiek.
// Rywale: Ogólne (widok „Wg reprezentacji”) · Bramki · Karne i ET (serie, dogrywki) · Wiek.
// Pasek „Widok”: widoki zmieniają kolumny; przełączniki Polacy / Zagraniczni, progi „>1” / „>5”. Telefon: „Pokaż” + kolumna
// stała + jedna zmienna, inicjał imienia; rozwinięcie wiersza — mecze trenera (KadraV2Expand).
// Zasady liczenia (wspólne prowadzenie, zastępstwa, numer) — lib/public/coaches (sekcja 12 dokumentacji).

import { Fragment, useEffect, useMemo, useState } from 'react'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import CountryFlag from '@/components/CountryFlag'
import ClockIcon from '@/components/icons/ClockIcon'
import { CalendarIcon, PeopleIcon, PersonIcon, PitchIcon, ShirtIcon } from '@/components/kadra-v2/KadraV2Icons'
import { GoalIcon, MissedPenaltyIcon, PenaltyGoalIcon, RedCardIcon, SavedPenaltyIcon, YellowCardIcon } from '@/components/icons'
import { KvChevronCircle, KvDivider, type KvTab } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvCardLayout, KvModeSwitch, KvPanelMessage, KvShowMore, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
import { KvExpandChevron, KvExpansion, KvExpansionLink, KvMatchLine, kvOrderExpansion } from '@/components/kadra-v2/KadraV2Expand'
import {
  formatPointsPerMatch,
  KV_HEAD_HEIGHT,
  KV_ORDER_AGE,
  KV_ORDER_DATE,
  KV_RESPONSIVE_GRID,
  KV_TONE_CLASS,
  KvBadge,
  KvDiffValue,
  kvGridStyle,
  KvHeadGroup,
  KvMobileSort,
  type KvHeadColumn,
  type KvMobileSortOption,
  type KvOrderLabels,
} from '@/components/kadra-v2/KadraV2Table'
import { activeFilterChips, KvClearFiltersButton, KvFilterSearch, MatchFiltersPanel, type VenueLevel } from '@/components/kadra-v2/KadraV2Filters'
import { formatDate } from '@/lib/matches/display'
import {
  allowedMatches,
  buildMatchFilterOptions,
  cascadeVenueSelection,
  countActiveMatchFilters,
  EMPTY_MATCH_FILTERS,
  readMatchFilters,
  writeMatchFilters,
  type DisabledMatchFilters,
  type MatchFilterState,
  type Perspective,
} from '@/lib/public/filters/matchFilters'
import { teamFifaOfSide, teamNameOfSide, type PublicMatch } from '@/lib/public/matches/catalog'
import { polandGlobalStats } from '@/lib/public/matches/stats'
import {
  coachStats,
  partnersOf,
  rowsOfMode,
  type CoachPartner,
  type CoachRow,
  type CoachStats,
  type CoachesMode,
  type PublicCoach,
} from '@/lib/public/coaches/coaches'
import { buildPolandTenures, numberPolandCoaches, substitutedCoachByMatch, type CoachTenure } from '@/lib/public/coaches/tenures'
import { ageOn, displayName, formatAge, POLISH_COLLATOR, shortDisplayName, type PersonAge } from '@/lib/public/people'
import { formatNumber, formatYearRange, normalizeText, pluralPl } from '@/lib/public/format'
import type { PublicPlayer } from '@/lib/public/players/players'

// ---------------------------------------------------------------------------
// Typy i stan w URL
// ---------------------------------------------------------------------------

type Mode = CoachesMode
// Zakładki: Polska — Ogólne · Chronologia · Bramki · Zawodnicy · Kartki · Karne i ET · Wiek;
// Rywale — Ogólne · Bramki · Karne i ET · Wiek (kartki, karne w meczu, zawodnicy rywali — później).
type Tab = 'general' | 'chronology' | 'goals' | 'squad' | 'cards' | 'decide' | 'age'
type SortDir = 'asc' | 'desc'
// Widok = zestaw kolumn albo grupowanie (jak Występy w Piłkarzach): Rywale → Ogólne „Wg reprezentacji”;
// Zawodnicy — „Wszyscy” / „Debiuty”; Karne i ET — „W meczu” / „Seria karnych” / „Dogrywki”.
type View = 'all' | 'byteam' | 'scorers' | 'captains' | 'debuts' | 'penalties' | 'shootout' | 'extratime'
// Przełączniki (łączą się z każdym widokiem): Polacy / Zagraniczni (kraj reprezentowany trenera), próg meczów
// „>1” / „>5” (tylko Polska), w Kartkach „Po 1970”.
type Nationality = 'all' | 'polish' | 'foreign'
type MinApps = 'all' | 'gt1' | 'gt5'

type SortKey =
  | 'number' | 'matches' | 'wins' | 'draws' | 'losses' | 'scored' | 'conceded' | 'diff' | 'ppm' | 'winPct'
  | 'start' | 'days'
  | 'birth' | 'age' | 'span' | 'last'
  | 'debutants' | 'debutGoals' | 'debutsPerMatch'
  | 'scoredPm' | 'concededPm' | 'totalPm' | 'cleanSheets'
  | 'topScorer' | 'topGoals' | 'topShare'
  | 'players' | 'changesPm' | 'captains' | 'mainCaptain' | 'captainShare'
  | 'yellow' | 'red' | 'cardsPm' | 'rivalRed'
  | 'penTaken' | 'penGoals' | 'penSaved' | 'penMissed' | 'penRate'
  | 'shootouts' | 'soWon' | 'soLost'
  | 'extraTime' | 'etWins' | 'etDraws' | 'etLosses'

const SORT_KEYS: readonly SortKey[] = [
  'number', 'matches', 'wins', 'draws', 'losses', 'scored', 'conceded', 'diff', 'ppm', 'winPct', 'start', 'days', 'birth', 'age', 'span', 'last',
  'debutants', 'debutGoals', 'debutsPerMatch', 'scoredPm', 'concededPm', 'totalPm', 'cleanSheets', 'topGoals', 'topShare', 'players', 'changesPm', 'captains', 'captainShare',
  'yellow', 'red', 'cardsPm', 'rivalRed', 'penTaken', 'penGoals', 'penSaved', 'penMissed', 'penRate', 'shootouts', 'soWon', 'soLost',
  'extraTime', 'etWins', 'etDraws', 'etLosses',
]

// Sortowanie dostępne na zakładce (stan domyślny nie trafia do URL).
type SortSpec = { readonly keys: readonly SortKey[]; readonly key: SortKey; readonly dir: SortDir }

const CHRONOLOGY_SORT: SortSpec = { keys: ['start', 'days'], key: 'start', dir: 'desc' }

// Pierwsze kliknięcie: wiek od najmłodszego, reszta od największej wartości.
function firstDirOf(key: SortKey): SortDir {
  // Wiek — od najmłodszego; Zmiany/mecz — od najstabilniejszego składu.
  return key === 'age' || key === 'changesPm' ? 'asc' : 'desc'
}

// Kartki: żółte i czerwone kartki od 31 maja 1970 r. (MŚ w Meksyku) — „Po 1970” liczy tylko mecze od tego dnia.
const CARDS_SINCE = '1970-05-31'
const CARDS_SINCE_TITLE = 'Tylko mecze od 31 maja 1970 r. — od tego dnia obowiązują żółte i czerwone kartki (wprowadzone na mistrzostwach świata w Meksyku). Łączy się z każdym widokiem.'

// Widoki zakładki (pierwszy = na start).
function viewOptionsOf(mode: Mode, tab: Tab): Array<{ key: View; label: string; title?: string }> {
  if (tab === 'chronology') return [{ key: 'all', label: 'Wszystkie' }]
  if (tab === 'general' && mode === 'rivals') {
    return [
      { key: 'all', label: 'Wszyscy' },
      { key: 'byteam', label: 'Wg reprezentacji', title: 'Reprezentacje, które grały z Polską — po rozwinięciu ich trenerzy (bilans reprezentacji: każdy mecz raz, także przy dwóch trenerach)' },
    ]
  }
  if (tab === 'squad') {
    return [
      { key: 'all', label: 'Wszyscy', title: 'Zawodnicy w meczach trenera i stabilność składu (zmiany w 1. składzie z meczu na mecz)' },
      { key: 'captains', label: 'Kapitanowie', title: 'Kapitanowie w meczach trenera: ilu różnych, główny kapitan i w ilu meczach nosił opaskę' },
      { key: 'debuts', label: 'Debiuty', title: 'Zawodnicy, którzy zadebiutowali w reprezentacji w meczach trenera' },
    ]
  }
  if (tab === 'goals' && mode === 'poland') {
    return [
      { key: 'all', label: 'Wszyscy', title: 'Bramki zdobyte i stracone, średnie na mecz, czyste konta' },
      { key: 'scorers', label: 'Strzelcy', title: 'Najlepszy strzelec za trenera i jaką część goli drużyny strzelił; po rozwinięciu wszyscy strzelcy' },
    ]
  }
  if (tab === 'decide') {
    return [
      ...(mode === 'poland' ? [{ key: 'penalties' as const, label: 'W meczu', title: 'Rzuty karne Polski w czasie gry (bez serii rzutów karnych)' }] : []),
      { key: 'shootout', label: 'Seria karnych', title: 'Mecze rozstrzygnięte w serii rzutów karnych — wygrane i przegrane' },
      { key: 'extratime', label: 'Dogrywki', title: 'Mecze z dogrywką (także złoty gol): wynik po dogrywce — zwycięstwo, remis (dalej karne), porażka' },
    ]
  }
  return [{ key: 'all', label: 'Wszyscy' }]
}

function viewAllowed(view: View, mode: Mode, tab: Tab): boolean {
  return viewOptionsOf(mode, tab).some((option) => option.key === view)
}

function defaultViewOf(mode: Mode, tab: Tab): View {
  return viewOptionsOf(mode, tab)[0].key
}

// Zakładki trybu.
function tabAllowed(tab: Tab, mode: Mode): boolean {
  return mode === 'poland' || (tab !== 'chronology' && tab !== 'squad' && tab !== 'cards')
}

// Filtry meczów (comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp) — wspólne dla kart V2.
type UiState = MatchFilterState & {
  mode: Mode
  tab: Tab
  q: string
  sort: SortKey | null
  dir: SortDir
  view: View
  nat: Nationality
  minApps: MinApps
  since1970: boolean
  // Telefon: statystyka w kolumnie zmiennej, gdy „Pokaż” wskazuje kolumnę stałą albo numer (ostatnio wybrana).
  show: SortKey | null
}

const TABS: readonly Tab[] = ['general', 'chronology', 'goals', 'squad', 'cards', 'decide', 'age']
const VIEWS: readonly View[] = ['all', 'byteam', 'scorers', 'captains', 'debuts', 'penalties', 'shootout', 'extratime']

function parseUiState(search: string): UiState {
  const params = new URLSearchParams(search)
  const mode: Mode = params.get('coachMode') === 'rivals' ? 'rivals' : 'poland'
  const rawTab = params.get('tab')
  const rawView = params.get('view')
  // Dawne adresy: view=tenure = Chronologia; tab=debuts = Zawodnicy → Debiuty; view=polish / foreign = przełącznik.
  const legacyTab: Tab | null = rawTab === 'debuts' ? 'squad' : rawView === 'tenure' ? 'chronology' : null
  const requestedTab = legacyTab ?? TABS.find((tab) => tab === rawTab) ?? 'general'
  const tab: Tab = tabAllowed(requestedTab, mode) ? requestedTab : 'general'
  const requestedView = rawTab === 'debuts' ? 'debuts' : VIEWS.find((view) => view === rawView) ?? null
  // Dawne adresy (wiek w dwóch kolumnach): ageFirst = Wiek ▲ (najmłodsi), ageLast = Wiek ▼ (najstarsi).
  const urlSort = params.get('sort')
  const legacyDir: SortDir | null = urlSort === 'ageFirst' ? 'asc' : urlSort === 'ageLast' ? 'desc' : null
  const rawSort = legacyDir ? 'age' : urlSort
  const nat = params.get('nat') === 'pl' || rawView === 'polish' ? 'polish' : params.get('nat') === 'zag' || rawView === 'foreign' ? 'foreign' : 'all'
  return {
    ...readMatchFilters(params),
    mode,
    tab,
    q: params.get('q') ?? '',
    sort: rawSort && (SORT_KEYS as readonly string[]).includes(rawSort) ? (rawSort as SortKey) : null,
    dir: legacyDir ?? (params.get('dir') === 'asc' ? 'asc' : 'desc'),
    view: requestedView && viewAllowed(requestedView, mode, tab) ? requestedView : defaultViewOf(mode, tab),
    nat,
    minApps: params.get('min') === '5' ? 'gt5' : params.get('min') === '1' ? 'gt1' : 'all',
    since1970: params.get('since1970') === '1',
    show: SORT_KEYS.find((key) => key === params.get('show')) ?? null,
  }
}

function buildSearch(state: UiState): string {
  const params = new URLSearchParams()
  if (state.mode === 'rivals') params.set('coachMode', 'rivals')
  if (state.tab !== 'general') params.set('tab', state.tab)
  if (state.q.trim()) params.set('q', state.q.trim())
  writeMatchFilters(params, state)
  if (state.sort) {
    params.set('sort', state.sort)
    params.set('dir', state.dir)
  }
  if (state.view !== defaultViewOf(state.mode, state.tab)) params.set('view', state.view)
  if (state.nat !== 'all') params.set('nat', state.nat === 'polish' ? 'pl' : 'zag')
  if (state.minApps !== 'all') params.set('min', state.minApps === 'gt5' ? '5' : '1')
  if (state.since1970) params.set('since1970', '1')
  if (state.show) params.set('show', state.show)
  const search = params.toString()
  return search ? `?${search}` : ''
}

// ---------------------------------------------------------------------------
// Formatowanie
// ---------------------------------------------------------------------------

function datesLabel(first: CoachRow, last: CoachRow): string {
  return first.match.idx === last.match.idx ? formatDate(first.match.date) : `${formatDate(first.match.date)} – ${formatDate(last.match.date)}`
}

function matchesPhrase(count: number): string {
  return `${formatNumber(count)} ${pluralPl(count, 'mecz', 'mecze', 'meczów')}`
}

function matchLabel(row: CoachRow): string {
  return `${formatDate(row.match.date)} · ${row.match.homeTeamName} – ${row.match.awayTeamName}`
}

function uniqueNames(partners: Array<CoachPartner | undefined>): string[] {
  return [...new Set(partners.filter((partner): partner is CoachPartner => Boolean(partner)).map((partner) => partner.name))]
}

// Rozpiętość: poniżej roku same dni ("40 dni"), dalej lata i dni.
function formatSpan(span: PersonAge): string {
  return span.years > 0 ? formatAge(span) : `${span.days} ${span.days === 1 ? 'dzień' : 'dni'}`
}

// Długość kadencji w latach i dniach („4 l. 223 dni”, poniżej roku same dni) — kalendarzowo, z oboma dniami
// (pierwszy i ostatni mecz) włącznie, jak liczba dni kadencji: jeden mecz = „1 dzień”.
function tenureLength(first: CoachRow, last: CoachRow): string {
  const [y, m, d] = last.match.date.split('-').map(Number)
  const dayAfter = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)
  const span = ageOn(first.match.date, dayAfter)
  if (!span) return '–'
  const days = `${span.days} ${span.days === 1 ? 'dzień' : 'dni'}`
  return span.years > 0 ? `${span.years} l. ${days}` : days
}

// Średnia (dni) w latach z jednym miejscem po przecinku, np. „48,3 l.”.
function formatYears(days: number | null): string {
  return days === null ? '–' : `${(days / 365.2425).toFixed(1).replace('.', ',')} l.`
}

// Dymek na nazwisku: data i kraj urodzenia (historyczny, z dopiskiem obecnego), data śmierci.
function birthTooltip(coach: PublicCoach, showDate = true): string | undefined {
  const country = coach.birth_country_name
    ? coach.birth_country_current_name && coach.birth_country_current_name !== coach.birth_country_name
      ? `${coach.birth_country_name} (dziś ${coach.birth_country_current_name})`
      : coach.birth_country_name
    : null
  const lines = [
    showDate && coach.birth_date ? `Data urodzenia: ${formatDate(coach.birth_date)}` : null,
    country ? `Kraj urodzenia: ${country}` : null,
    coach.death_date ? `Data śmierci: ${formatDate(coach.death_date)}` : null,
  ].filter(Boolean)
  return lines.length > 0 ? lines.join('\n') : undefined
}

// ---------------------------------------------------------------------------
// Kolumny (stałe szerokości: kreski w nagłówku i w wierszach stoją w tych samych miejscach)
// ---------------------------------------------------------------------------

type CoachColumn = KvHeadColumn & { key: SortKey; width: string }

const COL: Record<'matches' | 'wins' | 'draws' | 'losses' | 'scored' | 'conceded' | 'diff' | 'ppm' | 'winPct', CoachColumn> = {
  matches: { key: 'matches', label: 'Mecze', title: 'Liczba meczów', width: '4rem', filters: 'applied' },
  wins: { key: 'wins', label: 'Z', title: 'Zwycięstwa', width: '2.75rem', tone: 'win', filters: 'applied' },
  draws: { key: 'draws', label: 'R', title: 'Remisy (także mecze rozstrzygnięte w karnych)', width: '2.75rem', tone: 'draw', filters: 'applied' },
  losses: { key: 'losses', label: 'P', title: 'Porażki', width: '2.75rem', tone: 'loss', filters: 'applied' },
  scored: { key: 'scored', label: '+', title: 'Bramki zdobyte', width: '2.75rem', filters: 'applied' },
  conceded: { key: 'conceded', label: '−', title: 'Bramki stracone', width: '2.75rem', filters: 'applied' },
  diff: { key: 'diff', label: '+/−', title: 'Różnica bramek', width: '3rem', filters: 'applied' },
  ppm: { key: 'ppm', label: 'Pkt/mecz', title: 'Średnia punktów na mecz (3 za zwycięstwo, 1 za remis; karne = remis)', width: '5rem', filters: 'applied' },
  winPct: { key: 'winPct', label: '% zw.', title: 'Procent zwycięstw (zwycięstwa / mecze)', width: '4rem', filters: 'applied' },
}
const BALANCE_GROUPS: Array<{ label: string; columns: CoachColumn[] }> = [
  { label: 'Bilans', columns: [COL.matches, COL.wins, COL.draws, COL.losses] },
  { label: 'Bramki', columns: [COL.scored, COL.conceded, COL.diff] },
  { label: 'Skuteczność', columns: [COL.ppm, COL.winPct] },
]
const rem = (width: string) => Number.parseFloat(width)
const groupWidth = (columns: readonly CoachColumn[]) => `${columns.reduce((sum, column) => sum + rem(column.width), 0)}rem`

// Debiuty: Mecze trenera i debiutanci (debiut = pierwszy występ zawodnika w reprezentacji).
const DEBUT_COL: Record<'debutants' | 'debutGoals' | 'debutsPerMatch', CoachColumn> = {
  debutants: { key: 'debutants', label: 'Debiutanci', title: 'Zawodnicy, którzy zadebiutowali w reprezentacji w meczach trenera (przy wspólnym prowadzeniu — każdemu z trenerów)', width: '5.75rem', filters: 'applied' },
  debutGoals: { key: 'debutGoals', label: 'Gole', title: 'Gole debiutantów w meczu debiutu', width: '4rem', filters: 'applied' },
  debutsPerMatch: { key: 'debutsPerMatch', label: 'Na mecz', title: 'Debiutanci na mecz trenera (debiutanci / mecze)', width: '4.75rem', filters: 'applied' },
}
const DEBUT_GROUPS: Array<{ label: string; columns: CoachColumn[] }> = [
  { label: 'Mecze', columns: [COL.matches] },
  { label: 'Debiuty', columns: [DEBUT_COL.debutants, DEBUT_COL.debutGoals, DEBUT_COL.debutsPerMatch] },
]

// Bramki: średnie na mecz i mecze bez straconego gola (z wyniku meczu).
const GOAL_COL: Record<'scoredPm' | 'concededPm' | 'totalPm' | 'cleanSheets', CoachColumn> = {
  scoredPm: { key: 'scoredPm', label: 'Zdob./mecz', title: 'Bramki zdobyte na mecz', width: '5.5rem', filters: 'applied' },
  concededPm: { key: 'concededPm', label: 'Strac./mecz', title: 'Bramki stracone na mecz', width: '5.5rem', filters: 'applied' },
  totalPm: { key: 'totalPm', label: 'Gole/mecz', title: 'Średnia goli w meczu — obie drużyny razem (z wyniku meczu)', width: '5.25rem', filters: 'applied' },
  cleanSheets: { key: 'cleanSheets', label: 'Czyste konta', title: 'Mecze bez straconego gola', width: '6.5rem', filters: 'applied' },
}
// Zawodnicy: ilu różnych zawodników zagrało, stabilność składu, kapitanowie (zbiór piłkarzy Polski).
const SQUAD_COL: Record<'players' | 'changesPm' | 'captains' | 'mainCaptain' | 'captainShare', CoachColumn> = {
  players: { key: 'players', label: 'Zawodnicy', title: 'Ilu różnych zawodników zagrało w meczach trenera', width: '6rem', filters: 'applied' },
  changesPm: {
    key: 'changesPm',
    label: 'Zmiany/mecz',
    title: 'Stabilność składu: średnio ilu zawodników z 1. składu nie zaczynało poprzedniego meczu trenera (w tej samej kadencji). Mniej = stabilniejszy skład. Jeden mecz — „–”.',
    width: '6.5rem',
    filters: 'applied',
  },
  captains: { key: 'captains', label: 'Kapitanowie', title: 'Ilu różnych zawodników było kapitanem w meczach trenera', width: '6.75rem', filters: 'applied' },
  mainCaptain: { key: 'mainCaptain', label: 'Główny kapitan', title: 'Najczęstszy kapitan w meczach trenera', width: '10rem', filters: 'applied', sortable: false },
  captainShare: { key: 'captainShare', label: 'Z opaską', title: 'W ilu procentach meczów trenera (z wpisanym kapitanem) opaskę nosił główny kapitan', width: '5.5rem', filters: 'applied' },
}
// Kartki zawodników Polski i czerwone kartki rywala.
const CARD_COL: Record<'yellow' | 'red' | 'cardsPm' | 'rivalRed', CoachColumn> = {
  yellow: { key: 'yellow', label: 'Żółte', title: 'Żółte kartki zawodników Polski (także druga żółta)', width: '4.5rem', filters: 'applied' },
  red: { key: 'red', label: 'Czerwone', title: 'Czerwone kartki zawodników Polski (także za drugą żółtą)', width: '5.5rem', filters: 'applied' },
  cardsPm: { key: 'cardsPm', label: 'Kartki/mecz', title: 'Kartki na mecz — pokazane kartki (żółte i bezpośrednie czerwone) / mecze. Kartki są od 31 maja 1970 r. — przełącznik „Po 1970”', width: '6rem', filters: 'applied' },
  rivalRed: { key: 'rivalRed', label: 'Czerw. rywala', title: 'Czerwone kartki zawodników rywala w meczach trenera', width: '6.75rem', filters: 'applied' },
}
// Karne w meczu (Polska), serie rzutów karnych i dogrywki (z katalogu meczów).
const DECIDE_COL: Record<'penTaken' | 'penGoals' | 'penSaved' | 'penMissed' | 'penRate' | 'shootouts' | 'soWon' | 'soLost' | 'extraTime' | 'etWins' | 'etDraws' | 'etLosses', CoachColumn> = {
  penTaken: { key: 'penTaken', label: 'Karne', title: 'Rzuty karne Polski w czasie gry (gol + obroniony + spudłowany)', width: '4.5rem', filters: 'applied' },
  penGoals: { key: 'penGoals', label: 'Gole', title: 'Karne wykorzystane (gol)', width: '4rem', filters: 'applied' },
  penSaved: { key: 'penSaved', label: 'Obronione', title: 'Karne obronione przez bramkarza rywala', width: '5.75rem', filters: 'applied' },
  penMissed: { key: 'penMissed', label: 'Spudłowane', title: 'Karne spudłowane (obok, nad, słupek, poprzeczka)', width: '6.25rem', filters: 'applied' },
  penRate: { key: 'penRate', label: 'Skuteczność', title: 'Skuteczność: gole / karne', width: '6.25rem', filters: 'applied' },
  shootouts: { key: 'shootouts', label: 'Serie', title: 'Mecze rozstrzygnięte w serii rzutów karnych', width: '4.25rem', filters: 'applied' },
  soWon: { key: 'soWon', label: 'Wygrane', title: 'Wygrane serie rzutów karnych', width: '5.25rem', tone: 'win', filters: 'applied' },
  soLost: { key: 'soLost', label: 'Przegrane', title: 'Przegrane serie rzutów karnych', width: '5.75rem', tone: 'loss', filters: 'applied' },
  extraTime: { key: 'extraTime', label: 'Dogrywki', title: 'Mecze z dogrywką (także złoty gol)', width: '5.5rem', filters: 'applied' },
  etWins: { key: 'etWins', label: 'Z', title: 'Zwycięstwa po dogrywce', width: '2.75rem', tone: 'win', filters: 'applied' },
  etDraws: { key: 'etDraws', label: 'R', title: 'Remisy po dogrywce (dalej seria rzutów karnych)', width: '2.75rem', tone: 'draw', filters: 'applied' },
  etLosses: { key: 'etLosses', label: 'P', title: 'Porażki po dogrywce', width: '2.75rem', tone: 'loss', filters: 'applied' },
}

type StatGroup = { label: string; columns: CoachColumn[] }
const MATCHES_GROUP: StatGroup = { label: 'Mecze', columns: [COL.matches] }
// Strzelcy (tylko Polska): najlepszy strzelec za trenera — remis w golach: więcej goli w meczach o stawkę, potem
// alfabetycznie; „+X” = ilu jeszcze ma tyle samo goli. % goli = jego gole / wszystkie gole drużyny za trenera (z wyniku,
// także samobóje rywali i mecze bez wpisanych strzelców).
const SCORER_COL: Record<'topScorer' | 'topGoals' | 'topShare', CoachColumn> = {
  topScorer: { key: 'topScorer', label: 'Najlepszy strzelec', title: 'Najlepszy strzelec w meczach trenera (remis: więcej goli w meczach o stawkę, potem alfabetycznie; „+X” — ilu jeszcze ma tyle samo goli)', width: '11rem', filters: 'applied', sortable: false },
  topGoals: { key: 'topGoals', label: 'Gole', title: 'Gole najlepszego strzelca w meczach trenera', width: '4.5rem', filters: 'applied' },
  topShare: { key: 'topShare', label: '% goli', title: 'Jaką część wszystkich goli drużyny za trenera strzelił najlepszy strzelec (gole drużyny z wyników — także samobóje rywali)', width: '5rem', filters: 'applied' },
}
const GOALS_GROUPS: StatGroup[] = [
  { label: 'Bramki', columns: [COL.matches, COL.scored, COL.conceded, COL.diff] },
  { label: 'Na mecz', columns: [GOAL_COL.scoredPm, GOAL_COL.concededPm, GOAL_COL.totalPm] },
  { label: '', columns: [GOAL_COL.cleanSheets] },
]
const SCORER_GROUPS: StatGroup[] = [MATCHES_GROUP, { label: 'Bramki', columns: [COL.scored] }, { label: '', columns: [SCORER_COL.topScorer, SCORER_COL.topGoals, SCORER_COL.topShare] }]
const SQUAD_GROUPS: StatGroup[] = [MATCHES_GROUP, { label: 'Zawodnicy', columns: [SQUAD_COL.players] }, { label: 'Stabilność składu', columns: [SQUAD_COL.changesPm] }]
const CAPTAIN_GROUPS: StatGroup[] = [MATCHES_GROUP, { label: 'Kapitanowie', columns: [SQUAD_COL.captains] }, { label: '', columns: [SQUAD_COL.mainCaptain, SQUAD_COL.captainShare] }]
const CARD_GROUPS: StatGroup[] = [MATCHES_GROUP, { label: 'Kartki Polski', columns: [CARD_COL.yellow, CARD_COL.red, CARD_COL.cardsPm] }, { label: 'Rywal', columns: [CARD_COL.rivalRed] }]
const PENALTY_GROUPS: StatGroup[] = [MATCHES_GROUP, { label: 'Karne w meczu', columns: [DECIDE_COL.penTaken, DECIDE_COL.penGoals, DECIDE_COL.penSaved, DECIDE_COL.penMissed, DECIDE_COL.penRate] }]
const SHOOTOUT_GROUPS: StatGroup[] = [MATCHES_GROUP, { label: 'Seria karnych', columns: [DECIDE_COL.shootouts, DECIDE_COL.soWon, DECIDE_COL.soLost] }]
const EXTRA_TIME_GROUPS: StatGroup[] = [MATCHES_GROUP, { label: 'Dogrywki', columns: [DECIDE_COL.extraTime, DECIDE_COL.etWins, DECIDE_COL.etDraws, DECIDE_COL.etLosses] }]

// Kolumny zakładki i widoku (Chronologia i Wiek mają własny układ).
function groupsOf(tab: Tab, view: View): StatGroup[] {
  if (tab === 'goals') return view === 'scorers' ? SCORER_GROUPS : GOALS_GROUPS
  if (tab === 'squad') return view === 'debuts' ? DEBUT_GROUPS : view === 'captains' ? CAPTAIN_GROUPS : SQUAD_GROUPS
  if (tab === 'cards') return CARD_GROUPS
  if (tab === 'decide') return view === 'shootout' ? SHOOTOUT_GROUPS : view === 'extratime' ? EXTRA_TIME_GROUPS : PENALTY_GROUPS
  return BALANCE_GROUPS
}

// Sortowanie zakładki: kolumny (Polska — także numer trenera) i stan domyślny.
function sortSpecOf(mode: Mode, tab: Tab, view: View): SortSpec {
  if (tab === 'chronology') return CHRONOLOGY_SORT
  if (tab === 'age') return mode === 'poland' ? { keys: ['number', 'birth', 'age'], key: 'age', dir: 'asc' } : { keys: ['last', 'age', 'matches', 'span'], key: 'age', dir: 'asc' }
  const columns = groupsOf(tab, view).flatMap((group) => group.columns.filter((column) => column.sortable !== false).map((column) => column.key))
  const keys = mode === 'poland' ? ['number' as const, ...columns] : columns
  const key: SortKey = tab === 'general'
    ? (mode === 'poland' ? 'number' : 'matches')
    : tab === 'goals'
      ? (view === 'scorers' ? 'topGoals' : 'scoredPm')
      : tab === 'squad'
        ? (view === 'debuts' ? 'debutants' : view === 'captains' ? 'captains' : 'players')
        : tab === 'cards'
          ? 'yellow'
          : view === 'shootout' ? 'shootouts' : view === 'extratime' ? 'extraTime' : 'penTaken'
  return { keys, key, dir: 'desc' }
}

// Telefon: kolumna stała Mecze + zmienna — na start główna liczba zakładki / widoku.
function companionOf(tab: Tab, view: View): SortKey {
  if (tab === 'goals') return view === 'scorers' ? 'topShare' : 'scoredPm'
  if (tab === 'squad') return view === 'debuts' ? 'debutants' : view === 'captains' ? 'captains' : 'players'
  if (tab === 'cards') return 'yellow'
  if (tab === 'decide') return view === 'shootout' ? 'shootouts' : view === 'extratime' ? 'extraTime' : 'penTaken'
  return 'ppm'
}


// Chronologia: bilans kadencji bez sortowania.
const TENURE_COLUMNS: CoachColumn[] = [
  { ...COL.matches, title: 'Mecze kadencji', width: '3rem', sortable: false, filters: 'ignored' },
  { ...COL.wins, width: '2.25rem', sortable: false, filters: 'ignored' },
  { ...COL.draws, width: '2.25rem', sortable: false, filters: 'ignored' },
  { ...COL.losses, width: '2.25rem', sortable: false, filters: 'ignored' },
]

// Telefon: „Pokaż” — pełne nazwy (zaczynają się od napisu z nagłówka) i opis kolejności słowami.
const POKAZ_LABELS: Record<SortKey, string> = {
  number: 'Nr (kolejność trenerów)',
  matches: 'Mecze',
  wins: 'Z (zwycięstwa)',
  draws: 'R (remisy)',
  losses: 'P (porażki)',
  scored: '+ (bramki zdobyte)',
  conceded: '− (bramki stracone)',
  diff: '+/− (różnica bramek)',
  ppm: 'Pkt/mecz (punkty na mecz)',
  winPct: '% zw. (procent zwycięstw)',
  start: 'Okres (kolejność kadencji)',
  days: 'Długość kadencji',
  birth: 'Urodzony (data urodzenia)',
  age: 'Wiek',
  span: 'Rozpiętość',
  last: 'Ostatni mecz przeciw Polsce',
  debutants: 'Debiutanci',
  debutGoals: 'Gole (gole debiutantów w debiucie)',
  debutsPerMatch: 'Na mecz (debiutanci na mecz)',
  scoredPm: 'Zdob./mecz (bramki zdobyte na mecz)',
  concededPm: 'Strac./mecz (bramki stracone na mecz)',
  totalPm: 'Gole/mecz (obie drużyny razem)',
  cleanSheets: 'Czyste konta (mecze bez straconego gola)',
  topScorer: 'Najlepszy strzelec',
  topGoals: 'Gole (najlepszego strzelca)',
  topShare: '% goli (najlepszego strzelca)',
  players: 'Zawodnicy (ilu różnych zagrało)',
  changesPm: 'Zmiany/mecz (zmiany w 1. składzie)',
  captains: 'Kapitanowie (ilu różnych)',
  mainCaptain: 'Główny kapitan',
  captainShare: 'Z opaską (główny kapitan, % meczów)',
  yellow: 'Żółte',
  red: 'Czerwone',
  cardsPm: 'Kartki/mecz (kartki na mecz)',
  rivalRed: 'Czerw. rywala (czerwone kartki rywala)',
  penTaken: 'Karne (w meczu)',
  penGoals: 'Gole (karne wykorzystane)',
  penSaved: 'Obronione',
  penMissed: 'Spudłowane',
  penRate: 'Skuteczność (gole / karne)',
  shootouts: 'Serie (rzutów karnych)',
  soWon: 'Wygrane serie',
  soLost: 'Przegrane serie',
  extraTime: 'Dogrywki',
  etWins: 'Z (zwycięstwa po dogrywce)',
  etDraws: 'R (remisy po dogrywce)',
  etLosses: 'P (porażki po dogrywce)',
}
const ORDER_LABELS: Partial<Record<SortKey, KvOrderLabels>> = {
  number: { desc: 'od aktualnego', asc: 'od pierwszego' },
  start: { desc: 'od aktualnej', asc: 'od pierwszej' },
  days: { desc: 'najdłuższe', asc: 'najkrótsze' },
  age: KV_ORDER_AGE,
  birth: { desc: 'najmłodsi', asc: 'najstarsi' },
  last: KV_ORDER_DATE,
  span: { desc: 'najdłuższa', asc: 'najkrótsza' },
  changesPm: { desc: 'najwięcej zmian', asc: 'najmniej zmian' },
}

// Telefon: kolumna stała Mecze, zmienna na start — główna liczba zakładki (companionOf). Wiek: stała Wiek;
// Chronologia: Okres + Długość.
const MOBILE_COL = '3.25rem'
const MOBILE_WIDE_COL = '4.25rem'

// ---------------------------------------------------------------------------
// Drobne komponenty
// ---------------------------------------------------------------------------

function substitutePhrase(names: readonly string[]): string {
  return names.length > 0 ? ` za: ${names.join(', ')}` : ''
}

// Znaczki przy nazwisku: mecze prowadzone wspólnie (ikona dwóch osób) i w zastępstwie („Z”, jak w kolumnie Nr).
// `substitutedFor` — kogo trener zastępował w meczach z `rows` (karta ustala to z kadencji).
function CoachBadges({
  rows,
  substitutedFor,
  substituteTenure = false,
}: {
  rows: readonly CoachRow[]
  substitutedFor: readonly string[]
  substituteTenure?: boolean
}) {
  const joint = rows.filter((row) => row.partners.length > 0)
  const substitute = substituteTenure ? 0 : rows.filter((row) => row.isSubstitute).length
  return (
    <>
      {substituteTenure ? (
        <KvBadge className="text-sky-400" tooltip={`W zastępstwie${substitutePhrase(substitutedFor)} — mecze liczą się temu trenerowi, ale nie przerywają kadencji zastępowanego`}>Z</KvBadge>
      ) : null}
      {joint.length > 0 ? (
        <KvBadge tooltip={`${matchesPhrase(joint.length)} wspólnie z: ${partnersOf(joint).map((partner) => partner.name).join(', ')} (każdy z trenerów ma cały mecz w bilansie)`}>
          <PeopleIcon className="h-3.5 w-3.5" />
        </KvBadge>
      ) : null}
      {substitute > 0 ? (
        <KvBadge className="text-sky-400" tooltip={`W tym ${matchesPhrase(substitute)} w zastępstwie${substitutePhrase(substitutedFor)} (nie przerywają kadencji zastępowanego trenera)`}>Z</KvBadge>
      ) : null}
    </>
  )
}

// Nazwisko (telefon: inicjał imienia, ucięte „…”, nigdy w dwóch linijkach), flagi, znaczki, strzałka rozwinięcia.
function CoachName({
  coach,
  short,
  basePath,
  flags,
  flagsOnPhone = false,
  open,
  children,
  birthDateShown = false,
}: {
  coach: PublicCoach
  short: string
  basePath: string
  flags: Array<{ name: string; fifa: string | null }>
  // Rywale: flagi prowadzonych reprezentacji także na telefonie (Polska — kraj reprezentowany tylko na komputerze).
  flagsOnPhone?: boolean
  open: boolean
  children?: ReactNode
  // Data urodzenia widoczna obok (zakładka Wiek) — dymek pokazuje wtedy tylko kraj urodzenia.
  birthDateShown?: boolean
}) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <SmartPrefetchLink
        href={`${basePath}/${coach.id}`}
        onClick={(event) => event.stopPropagation()}
        data-tooltip={birthTooltip(coach, !birthDateShown)}
        className="kv-name truncate text-[16px] font-bold hover:text-[var(--kv-green-bright)]"
      >
        <span className="md:hidden">{short}</span>
        <span className="max-md:hidden">{displayName(coach)}</span>
        {coach.death_date ? <span className="ml-1 font-black text-[var(--kv-text-subtle)]">†</span> : null}
      </SmartPrefetchLink>
      {flags.map((flag) => (
        <CountryFlag
          key={flag.name}
          fifaCode={flag.fifa}
          countryName={flag.name}
          glossy
          className={`h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px] ${flagsOnPhone ? '' : 'max-md:hidden'}`}
        />
      ))}
      {children}
      <KvExpandChevron open={open} />
    </span>
  )
}

// Wynik z flagami w rozwinięciu; ramka: zwycięstwo / porażka z perspektywy trenera. Telefon: sam wynik.
function MatchScore({ row }: { row: CoachRow }) {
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
// Wiersze list
// ---------------------------------------------------------------------------

// Trener na liście Ogólne / Wiek — wszystko liczone z meczów objętych filtrami (poza numerem trenera).
type CoachEntry = {
  key: string
  coach: PublicCoach
  filteredRows: CoachRow[]
  first: CoachRow
  last: CoachRow
  stats: CoachStats
  // Numer trenera Polski (bez filtrów); null = prowadził Polskę tylko w zastępstwie (albo Rywale).
  number: number | null
  ageFirst: PersonAge | null
  ageLast: PersonAge | null
  // Od pierwszego do ostatniego meczu (wg filtrów); null = jeden mecz.
  span: PersonAge | null
  flags: Array<{ name: string; fifa: string | null }>
  // Debiuty: zawodnicy, którzy zadebiutowali w meczach trenera (wg filtrów); puste na innych zakładkach.
  debuts: CoachDebut[]
  extra: CoachExtra
}

type CoachDebut = { player: PublicPlayer; goals: number; row: CoachRow }

// Zawodnicy Polski w meczu (zbiór piłkarzy Polski): kto zagrał, kapitanowie, kartki, karne w czasie gry.
type MatchAgg = {
  players: string[]
  // Strzelcy Polski w meczu (gole z gry i z karnych, bez samobójczych).
  scorers: Array<{ player: PublicPlayer; goals: number }>
  // Pierwszy skład (zagrali od początku); pełna jedenastka = 11.
  starters: string[]
  captains: PublicPlayer[]
  yellow: number
  red: number
  redDirect: number
  penGoals: number
  penSaved: number
  penMissed: number
}

// Liczby trenera spoza bilansu (zakładki Bramki, Zawodnicy, Kartki, Karne i ET).
type CoachExtra = {
  cleanSheets: number
  players: number
  captains: number
  yellow: number
  red: number
  // Pokazane kartki: żółte (także druga żółta) + bezpośrednie czerwone.
  cards: number
  rivalRed: number
  penGoals: number
  penSaved: number
  penMissed: number
  shootouts: number
  soWon: number
  soLost: number
  extraTime: number
  etWins: number
  etDraws: number
  etLosses: number
  // Stabilność składu: zmiany w 1. składzie względem poprzedniego meczu trenera w tej samej kadencji (oba mecze
  // z pełną jedenastką); changesByMatch — nowi w 1. składzie (id) w meczu, który ma poprzedni mecz do porównania.
  changes: number
  pairs: number
  changesByMatch: ReadonlyMap<number, string[]>
  // Główny kapitan: najczęściej z opaską (remis — ten, który nosił ją później); mecze z wpisanym kapitanem.
  mainCaptain: PublicPlayer | null
  mainCaptainMatches: number
  captainMatches: number
  // Strzelcy za trenera: od najwięcej goli; remis — więcej goli w meczach o stawkę, potem alfabetycznie (nazwisko).
  // place — miejsce wg samych goli (ex aequo: ta sama liczba goli = to samo miejsce).
  scorers: ScorerTotal[]
}

type ScorerTotal = { player: PublicPlayer; goals: number; competitive: number; place: number }

function compareScorers(a: ScorerTotal, b: ScorerTotal): number {
  return b.goals - a.goals
    || b.competitive - a.competitive
    || POLISH_COLLATOR.compare(a.player.last_name ?? '', b.player.last_name ?? '')
    || POLISH_COLLATOR.compare(a.player.first_name ?? '', b.player.first_name ?? '')
}

// Seria rzutów karnych i dogrywka — z katalogu meczów (złoty gol też jest dogrywką).
function isShootout(row: CoachRow): boolean {
  return (row.match.resultType === 'PENALTIES' || row.match.resultType === 'EXTRA_TIME_AND_PENALTIES') && row.match.homeShootoutGoals !== null && row.match.awayShootoutGoals !== null
}

function shootoutOf(row: CoachRow): { own: number; other: number } | null {
  if (!isShootout(row)) return null
  const home = row.match.homeShootoutGoals ?? 0
  const away = row.match.awayShootoutGoals ?? 0
  return row.side === 2 ? { own: away, other: home } : { own: home, other: away }
}

function isExtraTime(row: CoachRow): boolean {
  return row.match.resultType === 'EXTRA_TIME' || row.match.resultType === 'EXTRA_TIME_AND_PENALTIES' || row.match.resultType === 'GOLDEN_GOAL'
}

// tenureOf: numer meczu → kadencja trenera (tylko Polska) — zmiany w składzie liczone w obrębie jednej kadencji.
function computeExtra(rows: readonly CoachRow[], agg: ReadonlyMap<number, MatchAgg>, rivalRed: ReadonlyMap<number, number>, tenureOf?: ReadonlyMap<number, string>): CoachExtra {
  const players = new Set<string>()
  const captains = new Set<string>()
  const captainCount = new Map<string, { player: PublicPlayer; matches: number; last: string }>()
  const scorerTotals = new Map<string, ScorerTotal>()
  const changesByMatch = new Map<number, string[]>()
  let previous: { starters: ReadonlySet<string>; tenure: string } | null = null
  const extra: CoachExtra = {
    cleanSheets: 0, players: 0, captains: 0, yellow: 0, red: 0, cards: 0, rivalRed: 0, penGoals: 0, penSaved: 0, penMissed: 0,
    shootouts: 0, soWon: 0, soLost: 0, extraTime: 0, etWins: 0, etDraws: 0, etLosses: 0,
    changes: 0, pairs: 0, changesByMatch, mainCaptain: null, mainCaptainMatches: 0, captainMatches: 0, scorers: [],
  }
  for (const row of rows) {
    if (row.match.finalScore !== null && row.goalsAgainst === 0) extra.cleanSheets += 1
    const match = agg.get(row.match.idx)
    const tenure = tenureOf?.get(row.match.idx)
    if (match && tenure !== undefined && match.starters.length === 11) {
      if (previous && previous.tenure === tenure) {
        const prior = previous.starters
        const newcomers = match.starters.filter((id) => !prior.has(id))
        extra.changes += newcomers.length
        extra.pairs += 1
        changesByMatch.set(row.match.idx, newcomers)
      }
      previous = { starters: new Set(match.starters), tenure }
    } else {
      previous = null
    }
    if (match) {
      for (const id of match.players) players.add(id)
      for (const captain of match.captains) captains.add(captain.id)
      if (match.captains.length > 0) extra.captainMatches += 1
      for (const captain of match.captains) {
        const count = captainCount.get(captain.id)
        if (count) {
          count.matches += 1
          count.last = row.match.date
        } else {
          captainCount.set(captain.id, { player: captain, matches: 1, last: row.match.date })
        }
      }
      const competitive = row.match.competitionKey !== 'FRIENDLY'
      for (const { player, goals } of match.scorers) {
        const total = scorerTotals.get(player.id)
        if (total) {
          total.goals += goals
          if (competitive) total.competitive += goals
        } else {
          scorerTotals.set(player.id, { player, goals, competitive: competitive ? goals : 0, place: 0 })
        }
      }
      extra.yellow += match.yellow
      extra.red += match.red
      extra.cards += match.yellow + match.redDirect
      extra.penGoals += match.penGoals
      extra.penSaved += match.penSaved
      extra.penMissed += match.penMissed
    }
    extra.rivalRed += rivalRed.get(row.match.idx) ?? 0
    const shootout = shootoutOf(row)
    if (shootout) {
      extra.shootouts += 1
      if (shootout.own > shootout.other) extra.soWon += 1
      else if (shootout.own < shootout.other) extra.soLost += 1
    }
    if (isExtraTime(row)) {
      extra.extraTime += 1
      if (row.outcome === 'W') extra.etWins += 1
      else if (row.outcome === 'D') extra.etDraws += 1
      else if (row.outcome === 'L') extra.etLosses += 1
    }
  }
  extra.players = players.size
  extra.captains = captains.size
  extra.scorers = [...scorerTotals.values()].sort(compareScorers)
  extra.scorers.forEach((scorer, index) => {
    scorer.place = index > 0 && scorer.goals === extra.scorers[index - 1].goals ? extra.scorers[index - 1].place : index + 1
  })
  for (const count of captainCount.values()) {
    if (count.matches > extra.mainCaptainMatches || (count.matches === extra.mainCaptainMatches && extra.mainCaptain !== null && count.last > (captainCount.get(extra.mainCaptain.id)?.last ?? ''))) {
      extra.mainCaptain = count.player
      extra.mainCaptainMatches = count.matches
    }
  }
  return extra
}

const NO_AGG: ReadonlyMap<number, MatchAgg> = new Map()
const NO_RED: ReadonlyMap<number, number> = new Map()
const EMPTY_EXTRA: CoachExtra = computeExtra([], NO_AGG, NO_RED)

// Rozwinięcie według sortowania (kvOrderExpansion): wartość sortowanej statystyki w jednym meczu — na górze mecze
// z największą. null = brak odpowiednika w meczu (numer, Mecze, okres, wiek, liczba różnych zawodników i kapitanów —
// to nie suma po meczach; Serie / Dogrywki — każdy mecz listy jest serią / dogrywką): kolejność od najnowszego.
type MatchValue = (row: CoachRow, agg: MatchAgg | undefined, rivalRed: number, extra: CoachExtra | undefined) => number
const MATCH_POINTS = { W: 3, D: 1, L: 0 } as const

function matchValueOf(key: SortKey): MatchValue | null {
  switch (key) {
    case 'wins':
    case 'winPct':
    case 'etWins':
      return (row) => (row.outcome === 'W' ? 1 : 0)
    case 'draws':
    case 'etDraws':
      return (row) => (row.outcome === 'D' ? 1 : 0)
    case 'losses':
    case 'etLosses':
      return (row) => (row.outcome === 'L' ? 1 : 0)
    case 'ppm': return (row) => (row.outcome ? MATCH_POINTS[row.outcome] : 0)
    case 'scored':
    case 'scoredPm':
      return (row) => row.goalsFor
    case 'conceded':
    case 'concededPm':
      return (row) => row.goalsAgainst
    case 'diff': return (row) => row.goalsFor - row.goalsAgainst
    case 'totalPm': return (row) => row.goalsFor + row.goalsAgainst
    case 'cleanSheets': return (row) => (row.match.finalScore !== null && row.goalsAgainst === 0 ? 1 : 0)
    case 'yellow': return (_row, agg) => agg?.yellow ?? 0
    case 'red': return (_row, agg) => agg?.red ?? 0
    case 'cardsPm': return (_row, agg) => (agg ? agg.yellow + agg.redDirect : 0)
    case 'rivalRed': return (_row, _agg, rivalRed) => rivalRed
    case 'changesPm': return (row, _agg, _rivalRed, extra) => extra?.changesByMatch.get(row.match.idx)?.length ?? 0
    case 'captainShare':
      return (_row, agg, _rivalRed, extra) => {
        const main = extra?.mainCaptain
        return main && agg?.captains.some((captain) => captain.id === main.id) ? 1 : 0
      }
    case 'penTaken': return (_row, agg) => (agg ? agg.penGoals + agg.penSaved + agg.penMissed : 0)
    case 'penGoals': return (_row, agg) => agg?.penGoals ?? 0
    case 'penSaved': return (_row, agg) => agg?.penSaved ?? 0
    case 'penMissed': return (_row, agg) => agg?.penMissed ?? 0
    case 'penRate':
      return (_row, agg) => {
        const taken = agg ? agg.penGoals + agg.penSaved + agg.penMissed : 0
        return agg && taken > 0 ? agg.penGoals / taken : 0
      }
    case 'soWon':
      return (row) => {
        const shootout = shootoutOf(row)
        return shootout && shootout.own > shootout.other ? 1 : 0
      }
    case 'soLost':
      return (row) => {
        const shootout = shootoutOf(row)
        return shootout && shootout.own < shootout.other ? 1 : 0
      }
    default:
      return null
  }
}

function debutGoals(entry: CoachEntry): number {
  return entry.debuts.reduce((sum, debut) => sum + debut.goals, 0)
}

type TenureEntry = CoachTenure & { stats: CoachStats }

// Rywale → „Wg reprezentacji”: belka reprezentacji (bilans z jej meczów — każdy mecz raz, także przy dwóch trenerach)
// i trenerzy, którzy ją prowadzili przeciw Polsce.
type TeamGroup = { key: string; name: string; fifa: string | null; stats: CoachStats; first: CoachRow; last: CoachRow; entries: CoachEntry[] }

function winPct(stats: CoachStats): number | null {
  return stats.matches > 0 ? stats.wins / stats.matches : null
}

// Wiek: ▲ według wieku w pierwszym meczu (najmłodsi), ▼ według wieku w ostatnim meczu (najstarsi).
function entryValue(entry: CoachEntry, key: SortKey, dir: SortDir): number | null {
  switch (key) {
    case 'number': return entry.number
    case 'birth': return entry.coach.birth_date ? Number(entry.coach.birth_date.replace(/-/g, '')) : null
    case 'age': return (dir === 'asc' ? entry.ageFirst : entry.ageLast)?.totalDays ?? null
    case 'span': return entry.span?.totalDays ?? null
    case 'last': return Number(entry.last.match.date.replace(/-/g, ''))
    case 'debutants': return entry.debuts.length
    case 'debutGoals': return debutGoals(entry)
    case 'debutsPerMatch': return entry.stats.matches > 0 ? entry.debuts.length / entry.stats.matches : null
    default: return extraValue(entry, key) ?? statValue(entry.stats, key)
  }
}

function perMatch(value: number, matches: number): number | null {
  return matches > 0 ? value / matches : null
}

// Liczby spoza bilansu; undefined = klucz bilansu (statValue).
function extraValue(entry: CoachEntry, key: SortKey): number | null | undefined {
  const { extra, stats } = entry
  switch (key) {
    case 'scoredPm': return perMatch(stats.scored, stats.matches)
    case 'concededPm': return perMatch(stats.conceded, stats.matches)
    case 'totalPm': return perMatch(stats.scored + stats.conceded, stats.matches)
    case 'cleanSheets': return extra.cleanSheets
    case 'players': return extra.players
    case 'changesPm': return extra.pairs > 0 ? extra.changes / extra.pairs : null
    case 'captains': return extra.captains
    case 'captainShare': return perMatch(extra.mainCaptainMatches, extra.captainMatches)
    case 'mainCaptain': return null
    case 'topScorer': return null
    case 'topGoals': return extra.scorers[0]?.goals ?? 0
    case 'topShare': return extra.scorers.length > 0 ? perMatch(extra.scorers[0].goals, stats.scored) : null
    case 'yellow': return extra.yellow
    case 'red': return extra.red
    case 'cardsPm': return perMatch(extra.cards, stats.matches)
    case 'rivalRed': return extra.rivalRed
    case 'penTaken': return extra.penGoals + extra.penSaved + extra.penMissed
    case 'penGoals': return extra.penGoals
    case 'penSaved': return extra.penSaved
    case 'penMissed': return extra.penMissed
    case 'penRate': return perMatch(extra.penGoals, extra.penGoals + extra.penSaved + extra.penMissed)
    case 'shootouts': return extra.shootouts
    case 'soWon': return extra.soWon
    case 'soLost': return extra.soLost
    case 'extraTime': return extra.extraTime
    case 'etWins': return extra.etWins
    case 'etDraws': return extra.etDraws
    case 'etLosses': return extra.etLosses
    default: return undefined
  }
}

// Komórka liczby trenera: średnie z dwoma miejscami po przecinku, skuteczność w procentach.
function cellOf(entry: CoachEntry, key: SortKey): ReactNode {
  if (key === 'debutants') return formatNumber(entry.debuts.length)
  if (key === 'debutGoals') return formatNumber(debutGoals(entry))
  if (key === 'topScorer') {
    const [top, ...rest] = entry.extra.scorers
    if (!top) return '–'
    const tied = rest.filter((scorer) => scorer.goals === top.goals)
    const tooltip = `${displayName(top.player)} — ${top.goals} ${pluralPl(top.goals, 'gol', 'gole', 'goli')} (o stawkę: ${top.competitive})`
      + (tied.length > 0 ? `. Tyle samo goli: ${tied.map((scorer) => `${displayName(scorer.player)} (o stawkę: ${scorer.competitive})`).join(', ')}` : '')
    return (
      <span className="flex min-w-0 items-baseline justify-center gap-1 text-[15px]" data-tooltip={tooltip}>
        <span className="truncate">{shortDisplayName(top.player)}</span>
        {tied.length > 0 ? <span className="shrink-0 text-[13px] text-[var(--kv-text-muted)]">+{tied.length}</span> : null}
      </span>
    )
  }
  if (key === 'mainCaptain') {
    const main = entry.extra.mainCaptain
    return main ? (
      <span className="block truncate text-[15px]" data-tooltip={`${displayName(main)}: kapitan w ${entry.extra.mainCaptainMatches} z ${entry.extra.captainMatches} meczów`}>
        {shortDisplayName(main)}
      </span>
    ) : '–'
  }
  if (key === 'debutsPerMatch' || key === 'scoredPm' || key === 'concededPm' || key === 'totalPm' || key === 'changesPm' || key === 'cardsPm') {
    const value = entryValue(entry, key, 'desc')
    return value === null ? '–' : value.toFixed(2).replace('.', ',')
  }
  if (key === 'penRate' || key === 'captainShare' || key === 'topShare') {
    const value = entryValue(entry, key, 'desc')
    return value === null ? '–' : `${Math.round(value * 100)}%`
  }
  const extra = extraValue(entry, key)
  return extra === undefined ? statCell(entry.stats, key) : formatNumber(extra ?? 0)
}

function statValue(stats: CoachStats, key: SortKey): number | null {
  switch (key) {
    case 'matches': return stats.matches
    case 'wins': return stats.wins
    case 'draws': return stats.draws
    case 'losses': return stats.losses
    case 'scored': return stats.scored
    case 'conceded': return stats.conceded
    case 'diff': return stats.scored - stats.conceded
    case 'ppm': return stats.pointsPerMatch
    case 'winPct': return winPct(stats)
    default: return null
  }
}

// Wartość w komórce bilansu.
function statCell(stats: CoachStats, key: SortKey): ReactNode {
  if (key === 'diff') return <KvDiffValue value={stats.scored - stats.conceded} />
  if (key === 'ppm') return formatPointsPerMatch(stats.pointsPerMatch)
  if (key === 'winPct') {
    const value = winPct(stats)
    return value === null ? '–' : `${Math.round(value * 100)}%`
  }
  return formatNumber(statValue(stats, key) ?? 0)
}

function tenureValue(entry: TenureEntry, key: SortKey): number | null {
  if (key === 'days') return entry.days
  return Number(entry.first.match.date.replace(/-/g, ''))
}

// Brak wartości (np. daty urodzenia) zawsze na końcu, niezależnie od kierunku.
function compareNullable(a: number | null, b: number | null, dir: SortDir): number {
  if (a === null && b === null) return 0
  if (a === null) return 1
  if (b === null) return -1
  return dir === 'asc' ? a - b : b - a
}

function representedFlags(coach: PublicCoach): Array<{ name: string; fifa: string | null }> {
  return coach.represented_country_names.map((name, index) => ({ name, fifa: coach.represented_country_fifa_codes[index] ?? null }))
}

// Polska: kraj reprezentowany trenera; Rywale: reprezentacje, które prowadził przeciw Polsce.
function flagsOfCoach(coach: PublicCoach, mode: Mode, rows: readonly CoachRow[]): Array<{ name: string; fifa: string | null }> {
  if (mode === 'poland') return representedFlags(coach)
  const teams = new Map<string, string | null>()
  for (const row of rows) {
    const name = teamNameOfSide(row.match, row.side)
    if (name && !teams.has(name)) teams.set(name, teamFifaOfSide(row.match, row.side))
  }
  return [...teams.entries()].map(([name, fifa]) => ({ name, fifa }))
}

function matchesQuery(coach: PublicCoach, query: string): boolean {
  return !query || normalizeText(displayName(coach)).includes(query) || normalizeText(coach.nickname ?? '').includes(query)
}

// Wiek — rekordy z listy (ramka, 2026-12-03): najmłodszy w pierwszym meczu (▲) i najstarszy w ostatnim (▼).
function ageRecords(entries: readonly CoachEntry[]): { youngest: CoachEntry | null; oldest: CoachEntry | null } {
  const key = (age: PersonAge) => age.totalDays
  let youngest: CoachEntry | null = null
  let oldest: CoachEntry | null = null
  for (const entry of entries) {
    if (entry.ageFirst && (!youngest?.ageFirst || key(entry.ageFirst) < key(youngest.ageFirst))) youngest = entry
    if (entry.ageLast && (!oldest?.ageLast || key(entry.ageLast) > key(oldest.ageLast))) oldest = entry
  }
  return { youngest, oldest }
}

// Dymek rekordu: trener, data i rywal meczu.
function ageRecordTitle(entry: CoachEntry | null, row: 'first' | 'last'): string {
  if (!entry) return ''
  const match = entry[row]
  const rival = teamNameOfSide(match.match, match.side === 1 ? 2 : 1)
  return `${displayName(entry.coach)} — ${formatDate(match.match.date)}${rival ? `, mecz z: ${rival}` : ''}`
}

// ---------------------------------------------------------------------------
// Główny komponent
// ---------------------------------------------------------------------------

export type CoachesData = { coaches: readonly PublicCoach[]; matches: readonly PublicMatch[] }

const NO_COACHES: readonly PublicCoach[] = []
const NO_MATCHES: readonly PublicMatch[] = []

// Chronologia: filtry meczów nieaktywne (kadencje pokazane w całości).
const CHRONOLOGY_REASON = 'Filtry meczów nie dotyczą chronologii — kadencje są pokazane w całości'
const CHRONOLOGY_DISABLED_FILTERS: DisabledMatchFilters = {
  from: CHRONOLOGY_REASON,
  comp: CHRONOLOGY_REASON,
  opp: CHRONOLOGY_REASON,
  venue: CHRONOLOGY_REASON,
}

const NATIONALITY_LABELS: Record<Nationality, string> = { all: '', polish: 'Polacy', foreign: 'Zagraniczni' }

export default function PublicCoachesV2({
  data,
  error,
  players = null,
  playersError = null,
  onPlayersNeeded,
  rivalPlayers = null,
  rivalPlayersError = null,
  onRivalPlayersNeeded,
  initialSearch,
  basePath = '/people',
}: {
  data: CoachesData | null
  error: string | null
  // Piłkarze Polski (zakładka Debiuty) — pobierani dopiero po wejściu na zakładkę (`onPlayersNeeded`).
  players?: readonly PublicPlayer[] | null
  playersError?: string | null
  onPlayersNeeded?: () => void
  // Piłkarze rywali (zakładka Kartki: czerwone kartki rywala) — pobierani dopiero po wejściu na zakładkę.
  rivalPlayers?: readonly PublicPlayer[] | null
  rivalPlayersError?: string | null
  onRivalPlayersNeeded?: () => void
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

  const coaches = data?.coaches ?? NO_COACHES
  const catalog = data?.matches ?? NO_MATCHES
  const isPoland = ui.mode === 'poland'
  const perspective: Perspective = isPoland ? 'poland' : 'opponent'
  const activeTab: Tab = tabAllowed(ui.tab, ui.mode) ? ui.tab : 'general'
  const view: View = viewAllowed(ui.view, ui.mode, activeTab) ? ui.view : defaultViewOf(ui.mode, activeTab)
  // Zbiory piłkarzy dopiero tam, gdzie są potrzebne: Zawodnicy, Kartki, karne w meczu (Polska); Kartki — też rywale.
  const needsPlayers = activeTab === 'squad' || activeTab === 'cards' || (activeTab === 'decide' && view === 'penalties') || (activeTab === 'goals' && view === 'scorers')
  useEffect(() => {
    if (needsPlayers) onPlayersNeeded?.()
  }, [needsPlayers, onPlayersNeeded])
  useEffect(() => {
    if (activeTab === 'cards') onRivalPlayersNeeded?.()
  }, [activeTab, onRivalPlayersNeeded])

  // Zawodnicy Polski w każdym meczu (kto zagrał, kapitanowie, kartki, karne) — według numeru meczu.
  const matchAgg = useMemo(() => {
    const result = new Map<number, MatchAgg>()
    if (!players) return result
    for (const player of players) {
      if (!player.roles.includes('PLAYER')) continue
      for (const row of player.rows) {
        if (!row.isPolandPlayer) continue
        let agg = result.get(row.match.idx)
        if (!agg) {
          agg = { players: [], scorers: [], starters: [], captains: [], yellow: 0, red: 0, redDirect: 0, penGoals: 0, penSaved: 0, penMissed: 0 }
          result.set(row.match.idx, agg)
        }
        if (row.played) agg.players.push(player.id)
        if (row.goals > 0) agg.scorers.push({ player, goals: row.goals })
        if (row.played && row.isStarting === true) agg.starters.push(player.id)
        if (row.played && row.isCaptain) agg.captains.push(player)
        agg.yellow += row.yellow + row.secondYellow
        agg.red += row.red
        agg.redDirect += Math.max(0, row.red - row.secondYellow)
        agg.penGoals += row.penGoals
        agg.penSaved += row.penSaved
        agg.penMissed += row.penMissed
      }
    }
    return result
  }, [players])
  // Czerwone kartki rywala w meczu (zbiór piłkarzy rywali).
  const rivalRedByMatch = useMemo(() => {
    const result = new Map<number, number>()
    if (!rivalPlayers) return result
    for (const player of rivalPlayers) {
      for (const row of player.rows) {
        if (row.isPolandPlayer || row.red === 0) continue
        result.set(row.match.idx, (result.get(row.match.idx) ?? 0) + row.red)
      }
    }
    return result
  }, [rivalPlayers])

  // Debiut zawodnika = pierwszy występ w reprezentacji (jak karta Piłkarze, bez filtrów) — według numeru meczu.
  const debutsByMatch = useMemo(() => {
    const result = new Map<number, Array<{ player: PublicPlayer; goals: number }>>()
    if (!players) return result
    for (const player of players) {
      if (!player.roles.includes('PLAYER') || !player.has_represented_poland) continue
      let debut: (typeof player.rows)[number] | null = null
      for (const row of player.rows) {
        if (!row.isPolandPlayer || !row.played) continue
        if (!debut || row.match.date < debut.match.date) debut = row
      }
      if (!debut) continue
      const list = result.get(debut.match.idx) ?? []
      list.push({ player, goals: debut.goals })
      result.set(debut.match.idx, list)
    }
    return result
  }, [players])
  const minApps: MinApps = activeTab === 'chronology' || (ui.minApps === 'gt5' && !isPoland) ? 'all' : ui.minApps
  // Polacy / Zagraniczni — tylko trenerzy Polski (u Rywali bez przełączników, 2026-12-02).
  const nationality: Nationality = activeTab === 'chronology' || !isPoland ? 'all' : ui.nat
  const cardsSince1970 = activeTab === 'cards' && ui.since1970
  const toggleOn = minApps !== 'all' || nationality !== 'all' || cardsSince1970

  // Telefon: inicjał imienia i nazwisko; gdy ten sam skrót ma kilku trenerów — pełne imię i nazwisko.
  const ambiguousShortNames = useMemo(() => {
    const counts = new Map<string, number>()
    for (const coach of coaches) {
      const short = shortDisplayName(coach)
      counts.set(short, (counts.get(short) ?? 0) + 1)
    }
    return new Set([...counts].filter(([, count]) => count > 1).map(([name]) => name))
  }, [coaches])
  const shortName = (coach: PublicCoach) => {
    const short = shortDisplayName(coach)
    return ambiguousShortNames.has(short) ? displayName(coach) : short
  }

  const { comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp } = ui
  const filters = useMemo<MatchFilterState>(
    () => ({ comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp }),
    [comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp]
  )

  // Trenerzy trybu z meczami tylko po „swojej” stronie.
  const modeCoaches = useMemo(() => {
    const result: Array<{ coach: PublicCoach; modeRows: CoachRow[] }> = []
    for (const coach of coaches) {
      const modeRows = rowsOfMode(coach, ui.mode)
      if (modeRows.length > 0) result.push({ coach, modeRows })
    }
    return result
  }, [coaches, ui.mode])

  const modeMatches = useMemo(() => {
    const byIdx = new Map<number, PublicMatch>()
    for (const { modeRows } of modeCoaches) for (const row of modeRows) byIdx.set(row.match.idx, row.match)
    return [...byIdx.values()]
  }, [modeCoaches])

  const filterOptions = useMemo(() => buildMatchFilterOptions(modeMatches, filters, perspective), [modeMatches, filters, perspective])
  const allowed = useMemo(() => allowedMatches(catalog, filters, perspective), [catalog, filters, perspective])

  function selectVenue(level: VenueLevel, id: string | null) {
    update(cascadeVenueSelection(modeMatches, level, id))
  }

  // Kadencje, numery i zastępstwa trenerów Polski — z wszystkich meczów, bez filtrów.
  const tenures = useMemo(() => buildPolandTenures(coaches), [coaches])
  const numbers = useMemo(() => numberPolandCoaches(tenures), [tenures])
  const substitutedByMatch = useMemo(() => substitutedCoachByMatch(tenures), [tenures])
  // Kadencje trenerów Polski: trener → (numer meczu → kadencja) — zmiany w składzie tylko w obrębie kadencji.
  const tenureIndex = useMemo(() => {
    const result = new Map<string, Map<number, string>>()
    for (const tenure of tenures) {
      let byMatch = result.get(tenure.coach.id)
      if (!byMatch) result.set(tenure.coach.id, (byMatch = new Map()))
      for (const row of tenure.rows) byMatch.set(row.match.idx, tenure.key)
    }
    return result
  }, [tenures])
  const substitutedFor = (rows: readonly CoachRow[]) =>
    uniqueNames(rows.filter((row) => row.isSubstitute && row.isPoland).map((row) => substitutedByMatch.get(row.match.idx)))

  const query = normalizeText(ui.q.trim())

  // --- Sortowanie zakładki ---

  // useMemo: obiekt z funkcji — React Compiler traktuje go wtedy jako niezmienny.
  const sortSpec = useMemo(() => sortSpecOf(ui.mode, activeTab, view), [ui.mode, activeTab, view])
  const defaultSortKey: SortKey = sortSpec.key
  const defaultSortDir: SortDir = sortSpec.dir
  const requestedSort: SortKey | null = ui.sort && sortSpec.keys.includes(ui.sort) ? ui.sort : null
  const sortKey: SortKey = requestedSort ?? defaultSortKey
  const sortDir: SortDir = requestedSort ? ui.dir : defaultSortDir

  // Telefon (Ogólne): kolumna stała Mecze + zmienna — statystyka z „Pokaż”; przy sortowaniu po Meczach albo numerze
  // zostaje ostatnio wybrana (`show`), na start Pkt/mecz.
  const companion: SortKey = companionOf(activeTab, view)
  const variableKeys: readonly SortKey[] = sortSpec.keys
  const generalVariable: SortKey = sortKey !== 'matches' && sortKey !== 'number'
    ? sortKey
    : ui.show && variableKeys.includes(ui.show) && ui.show !== 'matches' ? ui.show : companion

  // Dwa stany: nowa kolumna = jej pierwszy kierunek, kolejne kliknięcia = odwrócenie. Stan domyślny nie trafia do URL.
  function changeSort(key: SortKey) {
    const nextDir: SortDir = sortKey !== key ? firstDirOf(key) : sortDir === 'desc' ? 'asc' : 'desc'
    // Sortowanie po kolumnie stałej (Mecze) albo numerze: kolumna zmienna zostaje przy tym, co pokazywała.
    const show = activeTab !== 'age' && activeTab !== 'chronology' && (key === 'matches' || key === 'number') && generalVariable !== companion ? generalVariable : null
    if (key === defaultSortKey && nextDir === defaultSortDir) update({ sort: null, dir: defaultSortDir, show })
    else update({ sort: key, dir: nextDir, show })
  }

  // --- Ogólne i Wiek: trenerzy z co najmniej jednym meczem w zakresie filtrów ---

  const entries = useMemo<CoachEntry[]>(() => {
    if (activeTab === 'chronology') return []
    const list: CoachEntry[] = []
    for (const { coach, modeRows } of modeCoaches) {
      if (!matchesQuery(coach, query)) continue
      if (nationality === 'polish' && !coach.isPolish) continue
      if (nationality === 'foreign' && coach.isPolish) continue
      const filteredRows = modeRows.filter((row) => allowed[row.match.idx] === 1 && (!cardsSince1970 || row.match.date >= CARDS_SINCE))
      if (filteredRows.length === 0) continue
      if (minApps === 'gt1' && filteredRows.length <= 1) continue
      if (minApps === 'gt5' && filteredRows.length <= 5) continue
      const first = filteredRows[0]
      const last = filteredRows[filteredRows.length - 1]
      list.push({
        key: coach.id,
        coach,
        filteredRows,
        first,
        last,
        stats: coachStats(filteredRows),
        number: ui.mode === 'poland' ? numbers.get(coach.id) ?? null : null,
        ageFirst: ageOn(coach.birth_date, first.match.date),
        ageLast: ageOn(coach.birth_date, last.match.date),
        span: first.match.idx === last.match.idx ? null : ageOn(first.match.date, last.match.date),
        flags: flagsOfCoach(coach, ui.mode, modeRows),
        debuts: activeTab === 'squad'
          ? filteredRows.flatMap((row) => (debutsByMatch.get(row.match.idx) ?? []).map((debut) => ({ ...debut, row })))
          : [],
        extra: computeExtra(filteredRows, matchAgg, rivalRedByMatch, tenureIndex.get(coach.id)),
      })
    }
    // Karne i ET: tylko trenerzy z co najmniej jednym zdarzeniem widoku (jak Karne w Piłkarzach).
    const shown = activeTab !== 'decide'
      ? list
      : list.filter((entry) => (view === 'shootout' ? entry.extra.shootouts : view === 'extratime' ? entry.extra.extraTime : entry.extra.penGoals + entry.extra.penSaved + entry.extra.penMissed) > 0)
    return shown.sort((a, b) =>
      compareNullable(entryValue(a, sortKey, sortDir), entryValue(b, sortKey, sortDir), sortDir)
      || b.stats.matches - a.stats.matches
      || POLISH_COLLATOR.compare(displayName(a.coach), displayName(b.coach))
    )
  }, [activeTab, modeCoaches, allowed, numbers, ui.mode, query, sortKey, sortDir, view, minApps, nationality, cardsSince1970, debutsByMatch, matchAgg, rivalRedByMatch, tenureIndex])

  // Wpis trenera po id (rozwinięcie: zmiany w składzie, główny kapitan) i zawodnicy po id (nazwiska nowych w składzie).
  const entryByCoach = useMemo(() => new Map(entries.map((entry) => [entry.coach.id, entry])), [entries])
  const playerById = useMemo(() => new Map((players ?? []).map((player) => [player.id, player])), [players])

  // --- Rywale → „Wg reprezentacji” ---

  const teamGroups = useMemo<TeamGroup[]>(() => {
    if (view !== 'byteam') return []
    const byTeam = new Map<string, { name: string; fifa: string | null; byCoach: Map<string, { coach: PublicCoach; rows: CoachRow[] }>; matches: Map<number, CoachRow> }>()
    for (const entry of entries) {
      for (const row of entry.filteredRows) {
        const name = teamNameOfSide(row.match, row.side) ?? '—'
        let team = byTeam.get(name)
        if (!team) {
          team = { name, fifa: teamFifaOfSide(row.match, row.side), byCoach: new Map(), matches: new Map() }
          byTeam.set(name, team)
        }
        const own = team.byCoach.get(entry.coach.id) ?? { coach: entry.coach, rows: [] }
        own.rows.push(row)
        team.byCoach.set(entry.coach.id, own)
        team.matches.set(row.match.idx, row)
      }
    }
    const groups: TeamGroup[] = []
    for (const team of byTeam.values()) {
      const matchRows = [...team.matches.values()].sort((a, b) => a.match.date.localeCompare(b.match.date) || a.match.idx - b.match.idx)
      const teamEntries: CoachEntry[] = [...team.byCoach.values()].map(({ coach, rows }) => {
        const first = rows[0]
        const last = rows[rows.length - 1]
        return {
          key: `${team.name}:${coach.id}`,
          coach,
          filteredRows: rows,
          first,
          last,
          stats: coachStats(rows),
          number: null,
          ageFirst: ageOn(coach.birth_date, first.match.date),
          ageLast: ageOn(coach.birth_date, last.match.date),
          span: first.match.idx === last.match.idx ? null : ageOn(first.match.date, last.match.date),
          flags: [],
          debuts: [],
          extra: EMPTY_EXTRA,
        }
      }).sort((a, b) => compareNullable(entryValue(a, sortKey, sortDir), entryValue(b, sortKey, sortDir), sortDir) || b.stats.matches - a.stats.matches)
      groups.push({
        key: team.name,
        name: team.name,
        fifa: team.fifa,
        stats: coachStats(matchRows),
        first: matchRows[0],
        last: matchRows[matchRows.length - 1],
        entries: teamEntries,
      })
    }
    return groups.sort((a, b) =>
      compareNullable(statValue(a.stats, sortKey), statValue(b.stats, sortKey), sortDir)
      || b.stats.matches - a.stats.matches
      || POLISH_COLLATOR.compare(a.name, b.name)
    )
  }, [view, entries, sortKey, sortDir])

  // --- Chronologia (Polska, bez filtrów meczów) ---

  const tenureEntries = useMemo<TenureEntry[]>(() => {
    if (activeTab !== 'chronology') return []
    const list: TenureEntry[] = tenures
      .filter((tenure) => matchesQuery(tenure.coach, query))
      .map((tenure) => ({ ...tenure, stats: coachStats(tenure.rows) }))

    if (sortKey === 'start') {
      // Kolejność kadencji; zastępstwo tuż pod kadencją, w której trakcie było.
      const byKey = new Map(list.map((entry) => [entry.key, entry]))
      const anchor = (entry: TenureEntry) => (entry.parentKey ? byKey.get(entry.parentKey) ?? entry : entry)
      const factor = sortDir === 'asc' ? 1 : -1
      return list.sort((a, b) => {
        const anchorA = anchor(a)
        const anchorB = anchor(b)
        if (anchorA !== anchorB) {
          return factor * (anchorA.first.match.date.localeCompare(anchorB.first.match.date) || anchorA.first.match.idx - anchorB.first.match.idx)
            || POLISH_COLLATOR.compare(displayName(anchorA.coach), displayName(anchorB.coach))
        }
        return Number(a.parentKey !== null) - Number(b.parentKey !== null) || a.first.match.date.localeCompare(b.first.match.date)
      })
    }
    return list.sort((a, b) =>
      compareNullable(tenureValue(a, sortKey), tenureValue(b, sortKey), sortDir)
      || b.first.match.date.localeCompare(a.first.match.date)
    )
  }, [activeTab, tenures, query, sortKey, sortDir])

  const activeFilterCount = countActiveMatchFilters(filters) + (ui.q.trim() ? 1 : 0)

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

  function expandableRowProps(key: string) {
    return {
      role: 'button',
      tabIndex: 0,
      'aria-expanded': expandedKey === key,
      onClick: () => toggle(key),
      onKeyDown: (event: KeyboardEvent) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          toggle(key)
        }
      },
    } as const
  }

  function renderNumber(entry: CoachEntry) {
    if (entry.number !== null) {
      return <span className="text-center text-[15px] font-bold tabular-nums text-[var(--kv-text)]" data-tooltip-info="Numer trenera w historii reprezentacji (kolejność pierwszej kadencji)">{entry.number}</span>
    }
    const names = substitutedFor(rowsOfMode(entry.coach, 'poland'))
    return (
      <span className="text-center text-[14px] font-black text-sky-400" data-tooltip={`Prowadził Polskę tylko w zastępstwie${substitutePhrase(names)} — bez numeru trenera`}>
        Z
      </span>
    )
  }

  function renderCoachCell(entry: CoachEntry, open: boolean, extra?: ReactNode, birthDateShown = false) {
    return (
      <CoachName
        coach={entry.coach}
        short={shortName(entry.coach)}
        basePath={basePath}
        flags={entry.flags}
        flagsOnPhone={!isPoland}
        open={open}
        birthDateShown={birthDateShown}
      >
        <CoachBadges rows={entry.filteredRows} substitutedFor={substitutedFor(entry.filteredRows)} />
        {extra}
      </CoachName>
    )
  }

  // Komórka meczu w rozwinięciu: wspólne prowadzenie, zastępstwo, a według zakładki — wiek trenera, kapitan, kartki,
  // karne, wynik serii rzutów karnych, dogrywka.
  function matchCell(row: CoachRow, coach: PublicCoach): ReactNode {
    const substituteFor = row.isSubstitute && row.isPoland ? substitutedByMatch.get(row.match.idx) : undefined
    const age = activeTab === 'age' ? ageOn(coach.birth_date, row.match.date) : null
    const agg = matchAgg.get(row.match.idx)
    const icon = 'h-4 w-4 shrink-0'
    // Ikona zdarzenia zawsze z liczbą — także „1” (wspólna zasada kart V2).
    const counted = (count: number, node: ReactNode, title: string) =>
      count > 0 ? (
        <span key={title} className="inline-flex items-center gap-0.5" data-tooltip={`${title}: ${count}`}>
          {node}
          {count}
        </span>
      ) : null
    const rivalRed = rivalRedByMatch.get(row.match.idx) ?? 0
    const shootout = shootoutOf(row)
    const newcomers = activeTab === 'squad' && view === 'all' ? entryByCoach.get(coach.id)?.extra.changesByMatch.get(row.match.idx) : undefined
    const tabCell: ReactNode = newcomers ? (
      <span
        className="whitespace-nowrap text-[var(--kv-text-muted)]"
        data-tooltip={newcomers.length === 0
          ? 'Ten sam 1. skład co w poprzednim meczu trenera'
          : `Zmiany w 1. składzie względem poprzedniego meczu: ${newcomers.length} — weszli: ${newcomers.map((id) => { const player = playerById.get(id); return player ? displayName(player) : '?' }).join(', ')}`}
      >
        <span className="font-semibold text-[var(--kv-text)]">{newcomers.length}</span>
        <span className="md:hidden"> zm.</span>
        <span className="max-md:hidden"> {pluralPl(newcomers.length, 'zmiana', 'zmiany', 'zmian')}</span>
      </span>
    ) : activeTab === 'squad' && view === 'captains' && agg && agg.captains.length > 0 ? (
      <span className="truncate text-[var(--kv-text-muted)]" data-tooltip={`Kapitan: ${agg.captains.map((player) => displayName(player)).join(', ')}`}>
        <span className="mr-1 font-black text-[var(--kv-text)]">C</span>
        {agg.captains.map((player) => shortDisplayName(player)).join(', ')}
      </span>
    ) : activeTab === 'cards' ? (
      <>
        {counted(agg?.yellow ?? 0, <YellowCardIcon className={icon} />, 'Żółte kartki Polski')}
        {counted(agg?.red ?? 0, <RedCardIcon className={icon} />, 'Czerwone kartki Polski')}
        {/* Kartki rywala w nawiasie — oddzielone od kartek Polski. Telefon: bez słowa „rywal” (nie ściska nazwy meczu). */}
        {rivalRed > 0 ? (
          <span className="inline-flex items-center text-[var(--kv-text-muted)]" data-tooltip={`Czerwone kartki rywala: ${rivalRed}`}>
            (<span className="mr-1 max-md:hidden">rywal</span>
            <RedCardIcon className={icon} />
            <span className="ml-0.5">{rivalRed})</span>
          </span>
        ) : null}
      </>
    ) : activeTab === 'decide' && view === 'penalties' ? (
      <>
        {counted(agg?.penGoals ?? 0, <PenaltyGoalIcon className={icon} />, 'Karne wykorzystane')}
        {counted(agg?.penSaved ?? 0, <SavedPenaltyIcon className={icon} />, 'Karne obronione')}
        {counted(agg?.penMissed ?? 0, <MissedPenaltyIcon className={icon} />, 'Karne spudłowane')}
      </>
    ) : activeTab === 'decide' && view === 'shootout' && shootout ? (
      <span className={`font-semibold ${shootout.own > shootout.other ? 'text-[var(--kv-win)]' : 'text-[var(--kv-loss)]'}`} data-tooltip={`Seria rzutów karnych: ${shootout.own > shootout.other ? 'wygrana' : 'przegrana'} ${shootout.own}:${shootout.other}`}>
        {shootout.own > shootout.other ? 'wygrana' : 'przegrana'}
      </span>
    ) : activeTab === 'decide' && view === 'extratime' ? (
      <span className="text-[var(--kv-text-muted)]">{row.match.resultType === 'GOLDEN_GOAL' ? 'złoty gol' : row.match.resultType === 'EXTRA_TIME_AND_PENALTIES' ? 'dogr. + karne' : 'dogrywka'}</span>
    ) : null
    return (
      <>
        {tabCell}
        {row.partners.length > 0 ? (
          <KvBadge tooltip={`Wspólnie z: ${row.partners.map((partner) => partner.name).join(', ')}`}>
            <PeopleIcon className="h-3.5 w-3.5" />
          </KvBadge>
        ) : null}
        {row.isSubstitute ? (
          <KvBadge className="text-sky-400" tooltip={`W zastępstwie${substituteFor ? ` za: ${substituteFor.name}` : ''}`}>Z</KvBadge>
        ) : null}
        {age ? <span className="whitespace-nowrap text-[var(--kv-text-muted)]" data-tooltip={`Wiek w tym meczu: ${formatAge(age)}`}>{age.years} l.</span> : null}
      </>
    )
  }

  // Rozwinięcie: mecze trenera (od najnowszego), nad nimi na telefonie liczby z kolumn, które się nie mieszczą.
  function renderExpansion(coach: PublicCoach, rows: readonly CoachRow[], summary: ReadonlyArray<[string, ReactNode]>) {
    // Od najnowszego; przy sortowaniu po statystyce z odpowiednikiem w meczu — na górze mecze z największą wartością.
    const value = matchValueOf(sortKey)
    const extra = entryByCoach.get(coach.id)?.extra
    return (
      <KvExpansion
        key={sortKey}
        items={kvOrderExpansion([...rows].reverse(), value ? (row) => value(row, matchAgg.get(row.match.idx), rivalRedByMatch.get(row.match.idx) ?? 0, extra) : null)}
        itemKey={(row) => row.match.id}
        renderItem={(row) => <KvMatchLine match={row.match} score={<MatchScore row={row} />} cell={matchCell(row, coach)} />}
        summary={summaryLine(summary)}
        footer={<KvExpansionLink href={`${basePath}/${coach.id}`}>Strona trenera</KvExpansionLink>}
      />
    )
  }

  // Telefon: nad listą w rozwinięciu liczby z kolumn, które się nie mieszczą.
  function summaryLine(summary: ReadonlyArray<[string, ReactNode]>) {
    return summary.length > 0 ? (
      <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-[var(--kv-row-border)] px-2 py-2 text-[13px] md:hidden">
        {summary.map(([label, value]) => (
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
    )
  }

  const ROW_CLASS = `kv-row ${KV_RESPONSIVE_GRID} min-h-[42px] cursor-pointer items-center gap-x-1.5 px-2 py-1.5 md:gap-x-3 md:px-4`
  const headSort = (key: string) => changeSort(key as SortKey)

  function countLabel(count: number, one: string, few: string, many: string) {
    return (
      <span className="self-end truncate pb-0.5 text-[13px] font-semibold text-[var(--kv-text-muted)]">
        {formatNumber(count)} {pluralPl(count, one, few, many)}
      </span>
    )
  }


  // -------------------------------------------------------------------------
  // Render: zakładki z kolumnami liczb (Ogólne, Bramki, Zawodnicy, Kartki, Karne i ET)
  // -------------------------------------------------------------------------

  // Mecze w rozwinięciu: w zakładkach „zdarzeń” tylko mecze ze zdarzeniem (kartki, karne, serie, dogrywki).
  function expansionRows(entry: CoachEntry): CoachRow[] {
    if (activeTab === 'cards') {
      return entry.filteredRows.filter((row) => {
        const agg = matchAgg.get(row.match.idx)
        return (agg ? agg.yellow + agg.red : 0) + (rivalRedByMatch.get(row.match.idx) ?? 0) > 0
      })
    }
    if (activeTab === 'decide') {
      if (view === 'shootout') return entry.filteredRows.filter(isShootout)
      if (view === 'extratime') return entry.filteredRows.filter(isExtraTime)
      return entry.filteredRows.filter((row) => {
        const agg = matchAgg.get(row.match.idx)
        return agg ? agg.penGoals + agg.penSaved + agg.penMissed > 0 : false
      })
    }
    return entry.filteredRows
  }

  function mobileSort(options: KvMobileSortOption<SortKey>[]) {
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

  function renderStats() {
    if (needsPlayers && !players) {
      return <KvPanelMessage>{playersError ? 'Nie udało się wczytać zawodników. Odśwież stronę.' : 'Wczytywanie zawodników…'}</KvPanelMessage>
    }
    if (activeTab === 'cards' && !rivalPlayers) {
      return <KvPanelMessage>{rivalPlayersError ? 'Nie udało się wczytać kartek rywali. Odśwież stronę.' : 'Wczytywanie kartek rywali…'}</KvPanelMessage>
    }
    if (entries.length === 0) {
      const empty = activeTab !== 'decide'
        ? 'Brak trenerów pasujących do filtrów.'
        : view === 'shootout' ? 'Brak serii rzutów karnych w zakresie filtrów.' : view === 'extratime' ? 'Brak dogrywek w zakresie filtrów.' : 'Brak karnych w meczu w zakresie filtrów.'
      return <KvPanelMessage>{empty}</KvPanelMessage>
    }
    const groups = groupsOf(activeTab, view)
    const columns = groups.flatMap((group) => group.columns)
    const showPeriod = !isPoland && activeTab === 'general'
    // Polska: Lp | Nr | Trener | grupy kolumn; Rywale: Lp | Trener | (Ogólne: Okres) | grupy kolumn.
    // Telefon: Nr (Rywale: Lp) | Trener | Mecze | kolumna zmienna („Pokaż”).
    const desktop = `2.25rem ${isPoland ? '2.75rem ' : ''}minmax(13rem,1fr) ${showPeriod ? '6rem ' : ''}${groups.map((group) => groupWidth(group.columns)).join(' ')}`
    const mobileKeys: SortKey[] = ['matches', generalVariable]
    const columnOf = (key: SortKey) => columns.find((column) => column.key === key) ?? COL.matches
    const gridStyle = kvGridStyle(desktop, `${isPoland ? '2rem' : '1.75rem'} minmax(0,1fr) calc(${MOBILE_COL} + ${MOBILE_WIDE_COL} + 1px)`)
    const minRem = Math.ceil(2.25 + (isPoland ? 2.75 : 0) + (showPeriod ? 6 : 0) + 13 + columns.reduce((sum, column) => sum + rem(column.width), 0) + 0.75 * (groups.length + 2) + 2)
    const countWords: [string, string, string] = view === 'byteam' ? ['reprezentacja', 'reprezentacje', 'reprezentacji'] : ['trener', 'trenerów', 'trenerów']
    const header = (
      <>
        {isPoland ? (
          <>
            <span className="max-md:hidden" />
            <KvHeadGroup columns={[{ key: 'number', label: 'Nr', title: 'Numer trenera w historii reprezentacji (kolejność pierwszej kadencji)', filters: 'ignored' }]} activeKey={sortKey} dir={sortDir} onSort={headSort} />
          </>
        ) : (
          <span />
        )}
        {countLabel(view === 'byteam' ? teamGroups.length : entries.length, ...countWords)}
        {showPeriod ? (
          <span className="self-end pb-0.5 text-center text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip-info="Lata pierwszego i ostatniego meczu przeciw Polsce">Okres</span>
        ) : null}
        {groups.map((group) => (
          <KvHeadGroup key={group.label || 'g'} label={group.label} columns={group.columns} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        ))}
        <KvHeadGroup
          columns={mobileKeys.map((key, index) => {
            const column = columnOf(key)
            return { key, label: column.label, title: column.title, filters: 'applied' as const, width: index === 0 ? MOBILE_COL : MOBILE_WIDE_COL }
          })}
          activeKey={sortKey}
          dir={sortDir}
          onSort={headSort}
          className="md:hidden"
          sortHint
        />
      </>
    )
    // Komórki liczb: grupy (komputer) i para kolumn telefonu.
    const valueCells = (cell: (key: SortKey) => ReactNode) => (
      <>
        {groups.map((group) => (
          <div key={group.label || 'g'} className="flex max-md:hidden">
            {group.columns.map((column, index) => (
              <Fragment key={column.key}>
                {index > 0 ? <KvDivider className="h-5 self-center" /> : null}
                <span
                  className={`shrink-0 text-center text-[17px] tabular-nums ${column.key === sortKey ? 'font-bold' : 'font-semibold'} ${column.tone ? KV_TONE_CLASS[column.tone] : column.key === sortKey ? 'text-[var(--kv-text)]' : 'text-[var(--kv-text-muted)]'}`}
                  style={{ width: column.width }}
                >
                  {cell(column.key)}
                </span>
              </Fragment>
            ))}
          </div>
        ))}
        <div className="flex md:hidden">
          {mobileKeys.map((key, index) => {
            const column = columnOf(key)
            return (
              <Fragment key={key}>
                {index > 0 ? <KvDivider className="h-5 self-center" /> : null}
                <span
                  className={`text-center text-[16px] tabular-nums ${key === sortKey ? 'font-bold' : 'font-semibold'} ${column.tone ? KV_TONE_CLASS[column.tone] : key === sortKey ? 'text-[var(--kv-text)]' : 'text-[var(--kv-text-muted)]'}`}
                  style={{ width: index === 0 ? MOBILE_COL : MOBILE_WIDE_COL }}
                >
                  {cell(key)}
                </span>
              </Fragment>
            )
          })}
        </div>
      </>
    )
    const hiddenSummary = (entry: CoachEntry): Array<[string, ReactNode]> => [
      ...columns.filter((column) => !mobileKeys.includes(column.key)).map((column): [string, ReactNode] => [column.label, cellOf(entry, column.key)]),
      ...(showPeriod ? [['Okres', formatYearRange(entry.first.match.year, entry.last.match.year)] as [string, ReactNode]] : []),
    ]
    const debutValue = (entry: CoachEntry): ((debut: CoachDebut) => number) | null => {
      if (sortKey === 'debutGoals') return (debut) => debut.goals
      if (sortKey !== 'debutants' && sortKey !== 'debutsPerMatch') return null
      const perMatch = new Map<number, number>()
      for (const debut of entry.debuts) perMatch.set(debut.row.match.idx, (perMatch.get(debut.row.match.idx) ?? 0) + 1)
      return (debut) => perMatch.get(debut.row.match.idx) ?? 0
    }
    const expansion = (entry: CoachEntry) => view === 'scorers' ? (
      // Strzelcy trenera (jak ranking): miejsce, zawodnik, gole, część goli drużyny za trenera; wiersz — strona zawodnika.
      <KvExpansion
        items={entry.extra.scorers}
        itemKey={(scorer) => scorer.player.id}
        renderItem={(scorer) => (
          <SmartPrefetchLink
            href={`${basePath}/${scorer.player.id}`}
            className="kv-row grid grid-cols-[2.5rem_minmax(0,1fr)_auto_4rem] items-center gap-3 py-2 pl-6 pr-4 text-[14px] max-md:grid-cols-[2rem_minmax(0,1fr)_auto_3.25rem] max-md:gap-2 max-md:px-2"
          >
            <span className="text-right font-semibold tabular-nums text-[var(--kv-text-subtle)]">{scorer.place}.</span>
            <span className="truncate font-semibold text-[var(--kv-text)]">
              <span className="md:hidden">{shortDisplayName(scorer.player)}</span>
              <span className="max-md:hidden">{displayName(scorer.player)}</span>
            </span>
            <span
              className="inline-flex items-center gap-0.5 font-semibold tabular-nums"
              data-tooltip={`Gole: ${scorer.goals} (o stawkę: ${scorer.competitive}, towarzyskie: ${scorer.goals - scorer.competitive})`}
            >
              <GoalIcon className="h-4 w-4" />
              {scorer.goals}
            </span>
            <span
              className="text-right tabular-nums text-[var(--kv-text-muted)]"
              data-tooltip={`Część goli drużyny za trenera: ${scorer.goals} z ${entry.stats.scored}`}
            >
              {entry.stats.scored > 0 ? `${Math.round((scorer.goals / entry.stats.scored) * 100)}%` : '–'}
            </span>
          </SmartPrefetchLink>
        )}
        emptyText="Brak goli z wpisanym strzelcem w meczach tego trenera (w zakresie filtrów)."
        summary={summaryLine(hiddenSummary(entry))}
        footer={<KvExpansionLink href={`${basePath}/${entry.coach.id}`}>Strona trenera</KvExpansionLink>}
      />
    ) : view === 'debuts' ? (
      // Debiutanci trenera (od najnowszego debiutu): mecz debiutu, nazwisko, gole w debiucie. Sortowanie po Debiutantach /
      // Na mecz — na górze mecze z największą liczbą debiutantów; po Golach — debiutanci z golem.
      <KvExpansion
        key={sortKey}
        items={kvOrderExpansion(
          [...entry.debuts].sort((a, b) => b.row.match.date.localeCompare(a.row.match.date) || POLISH_COLLATOR.compare(displayName(a.player), displayName(b.player))),
          debutValue(entry),
        )}
        itemKey={(debut) => `${debut.row.match.id}:${debut.player.id}`}
        renderItem={(debut) => (
          <KvMatchLine
            match={debut.row.match}
            score={<MatchScore row={debut.row} />}
            cell={
              <>
                <span className="truncate text-[var(--kv-text)]">
                  <span className="md:hidden">{shortDisplayName(debut.player)}</span>
                  <span className="max-md:hidden">{displayName(debut.player)}</span>
                </span>
                {debut.goals > 0 ? (
                  <span className="inline-flex shrink-0 items-center gap-0.5" data-tooltip={`Gole w debiucie: ${debut.goals}`}>
                    <GoalIcon className="h-4 w-4" />
                    {debut.goals}
                  </span>
                ) : null}
              </>
            }
          />
        )}
        emptyText="Żaden zawodnik nie zadebiutował w meczach tego trenera (w zakresie filtrów)."
        summary={summaryLine(hiddenSummary(entry))}
        footer={<KvExpansionLink href={`${basePath}/${entry.coach.id}`}>Strona trenera</KvExpansionLink>}
      />
    ) : (
      renderExpansion(entry.coach, expansionRows(entry), hiddenSummary(entry))
    )
    const coachRow = (entry: CoachEntry, index: number, nested = false) => {
      const open = expandedKey === entry.key
      return (
        <Fragment key={entry.key}>
          <div {...expandableRowProps(entry.key)} className={`${ROW_CLASS} ${nested ? 'md:pl-8' : ''}`} style={gridStyle}>
            {isPoland ? (
              <>
                <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden">{index + 1}</span>
                {renderNumber(entry)}
              </>
            ) : (
              <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{nested ? '' : index + 1}</span>
            )}
            {renderCoachCell(entry, open)}
            {showPeriod ? (
              <span className="whitespace-nowrap text-center text-[15px] font-bold tabular-nums max-md:hidden" data-tooltip={datesLabel(entry.first, entry.last)}>
                {formatYearRange(entry.first.match.year, entry.last.match.year)}
              </span>
            ) : null}
            {valueCells((key) => cellOf(entry, key))}
          </div>
          {open ? expansion(entry) : null}
        </Fragment>
      )
    }
    const options = sortSpecOf(ui.mode, activeTab, view).keys.map((key) => ({ key, label: POKAZ_LABELS[key], order: ORDER_LABELS[key] }))

    if (view === 'byteam') {
      const rows = teamGroups.map((group, index) => {
        const isOpen = openGroups.has(group.key)
        return (
          <Fragment key={group.key}>
            <div
              role="button"
              tabIndex={0}
              aria-expanded={isOpen}
              onClick={() => toggleGroup(group.key)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  toggleGroup(group.key)
                }
              }}
              className={`kv-bar ${KV_RESPONSIVE_GRID} min-h-[44px] cursor-pointer items-center gap-x-1.5 rounded-none px-2 py-1.5 md:gap-x-3 md:px-4`}
              style={gridStyle}
            >
              <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{index + 1}</span>
              <span className="flex min-w-0 items-center gap-2">
                <CountryFlag fifaCode={group.fifa} countryName={group.name} glossy className="h-[14px] w-[21px] shrink-0 md:h-[18px] md:w-[27px]" />
                <span className="truncate text-[17px] font-bold">{group.name}</span>
                <span className="shrink-0 text-[13px] text-[var(--kv-text-muted)]" data-tooltip-info="Trenerzy tej reprezentacji przeciw Polsce">
                  · {group.entries.length}<span className="max-md:hidden"> {pluralPl(group.entries.length, 'trener', 'trenerów', 'trenerów')}</span>
                </span>
                <span className={`inline-flex shrink-0 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}>
                  <KvChevronCircle />
                </span>
              </span>
              <span className="whitespace-nowrap text-center text-[15px] font-bold tabular-nums max-md:hidden" data-tooltip={datesLabel(group.first, group.last)}>
                {formatYearRange(group.first.match.year, group.last.match.year)}
              </span>
              {valueCells((key) => statCell(group.stats, key))}
            </div>
            {isOpen ? group.entries.map((entry, entryIndex) => coachRow(entry, entryIndex, true)) : null}
          </Fragment>
        )
      })
      return (
        <>
          {mobileSort(options)}
          {renderTable(gridStyle, minRem, header, rows, 0)}
        </>
      )
    }

    const visible = entries.slice(0, visibleCount)
    return (
      <>
        {mobileSort(options)}
        {renderTable(gridStyle, minRem, header, visible.map((entry, index) => coachRow(entry, index)), entries.length - visible.length)}
      </>
    )
  }

  // -------------------------------------------------------------------------
  // Render: Wiek (wg filtrów)
  // -------------------------------------------------------------------------

  function renderAge() {
    if (entries.length === 0) return <KvPanelMessage>Brak trenerów pasujących do filtrów.</KvPanelMessage>
    // Wiek w pierwszym meczu przy ▲ (najmłodsi), w ostatnim przy ▼ i przy sortowaniu po innych kolumnach.
    const which: 'first' | 'last' = sortKey === 'age' && sortDir === 'asc' ? 'first' : 'last'
    const ageColumn: KvHeadColumn = {
      key: 'age',
      label: which === 'first' ? 'w 1. meczu' : 'w ost. meczu',
      title: 'Wiek trenera w meczu obok. ▲ od najmłodszego — wiek w pierwszym meczu; ▼ od najstarszego — wiek w ostatnim meczu',
      width: '8rem',
      filters: 'applied',
    }
    // Telefon: Nr (Rywale: Lp) | Trener | Wiek | kolumna zmienna — rok meczu z wiekiem albo statystyka z „Pokaż”.
    const variable: 'year' | SortKey = sortKey === 'birth' || sortKey === 'last' || sortKey === 'matches' || sortKey === 'span' ? sortKey : 'year'
    const variableHead: KvHeadColumn = variable === 'year'
      ? { key: 'year', label: 'Rok', title: 'Rok meczu, w którym trener miał wiek z kolumny obok', sortable: false, width: MOBILE_COL }
      : { key: variable, label: variable === 'birth' ? 'Ur.' : variable === 'last' ? 'Ost.' : variable === 'matches' ? 'Mecze' : 'Rozp.', title: POKAZ_LABELS[variable], width: MOBILE_COL, filters: variable === 'birth' ? 'ignored' : 'applied' }
    const desktop = isPoland
      ? '2.25rem 2.75rem minmax(13rem,1fr) 7rem 8rem 12rem'
      : '2.25rem 4rem minmax(15rem,1fr) 8rem 12rem 12.75rem'
    const gridStyle = kvGridStyle(desktop, `${isPoland ? '2rem' : '1.75rem'} minmax(0,1fr) calc(5rem + ${MOBILE_COL} + 1px)`)
    const minRem = isPoland ? 52 : 60
    const visible = entries.slice(0, visibleCount)
    const header = (
      <>
        {isPoland ? (
          <>
            <span className="max-md:hidden" />
            <KvHeadGroup columns={[{ key: 'number', label: 'Nr', title: 'Numer trenera w historii reprezentacji (kolejność pierwszej kadencji)', filters: 'ignored' }]} activeKey={sortKey} dir={sortDir} onSort={headSort} />
          </>
        ) : (
          <>
            {/* Lp — pusta komórka na komputerze i telefonie (jak w wierszach). */}
            <span />
            <KvHeadGroup columns={[{ key: 'last', label: 'Ostatni', title: 'Rok ostatniego meczu przeciw Polsce', filters: 'applied' }]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
          </>
        )}
        {countLabel(entries.length, 'trener', 'trenerów', 'trenerów')}
        {isPoland ? (
          <KvHeadGroup columns={[{ key: 'birth', label: 'Urodzony', title: 'Data urodzenia', filters: 'ignored' }]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        ) : null}
        <KvHeadGroup label="Wiek" columns={[ageColumn]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <span className="self-end pb-0.5 text-center text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip-info="Mecz, w którym trener miał wiek z kolumny obok">Mecz</span>
        {isPoland ? null : (
          <KvHeadGroup
            label="Przeciw Polsce"
            columns={[
              { key: 'matches', label: 'Mecze', title: 'Mecze przeciw Polsce', width: '4rem', filters: 'applied' },
              { key: 'span', label: 'Rozpiętość', title: 'Czas od pierwszego do ostatniego meczu przeciw Polsce (przy jednym meczu: brak)', width: '8rem', filters: 'applied' },
            ]}
            activeKey={sortKey}
            dir={sortDir}
            onSort={headSort}
            className="max-md:hidden"
          />
        )}
        <KvHeadGroup
          columns={[{ ...ageColumn, label: 'Wiek', width: '5rem' }, variableHead]}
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
      const ageRow = which === 'first' ? entry.first : entry.last
      const ageText = age ? formatAge(age) : '–'
      const variableText = variable === 'year'
        ? String(ageRow.match.year)
        : variable === 'birth'
          ? entry.coach.birth_date?.slice(0, 4) ?? '–'
          : variable === 'last'
            ? String(entry.last.match.year)
            : variable === 'matches'
              ? formatNumber(entry.stats.matches)
              : entry.span ? (entry.span.years > 0 ? `${entry.span.years} l.` : `${entry.span.days} d.`) : '–'
      const summary: Array<[string, ReactNode]> = [
        ...(entry.coach.birth_date ? [['Urodzony', formatDate(entry.coach.birth_date)] as [string, ReactNode]] : []),
        ['Mecz', `${formatDate(ageRow.match.date)} ${ageRow.match.homeFifa ?? ageRow.match.homeTeamName} – ${ageRow.match.awayFifa ?? ageRow.match.awayTeamName} ${ageRow.match.finalScore ?? ''}`],
        ...(isPoland ? [] : [['Mecze', formatNumber(entry.stats.matches)] as [string, ReactNode], ['Rozpiętość', entry.span ? formatSpan(entry.span) : '–'] as [string, ReactNode]]),
      ]
      const birthChip = !isPoland && entry.coach.birth_date ? (
        <span className="kv-chip inline-flex shrink-0 items-center rounded-md px-1.5 py-px text-[11px] font-semibold tabular-nums text-[var(--kv-text-muted)] max-md:hidden">
          {formatDate(entry.coach.birth_date)}
        </span>
      ) : null
      return (
        <Fragment key={entry.key}>
          <div {...expandableRowProps(entry.key)} className={ROW_CLASS} style={gridStyle}>
            {isPoland ? (
              <>
                <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)] max-md:hidden">{index + 1}</span>
                {renderNumber(entry)}
              </>
            ) : (
              <>
                <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{index + 1}</span>
                <span
                  className={`text-center text-[15px] tabular-nums max-md:hidden ${sortKey === 'last' ? 'font-bold' : 'font-semibold text-[var(--kv-text-muted)]'}`}
                  data-tooltip={`Ostatni mecz przeciw Polsce: ${matchLabel(entry.last)}`}
                >
                  {entry.last.match.year}
                </span>
              </>
            )}
            {renderCoachCell(entry, open, birthChip, true)}
            {isPoland ? (
              <span className="flex justify-center max-md:hidden">
                {entry.coach.birth_date ? (
                  <span className="kv-chip inline-flex w-fit items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(entry.coach.birth_date)}</span>
                ) : (
                  <span className="text-[var(--kv-text-subtle)]">–</span>
                )}
              </span>
            ) : null}
            <span className={`whitespace-nowrap text-center text-[15px] tabular-nums max-md:hidden ${sortKey === 'age' ? 'font-bold' : 'font-semibold text-[var(--kv-text-muted)]'}`} data-tooltip={age ? undefined : 'Brak daty urodzenia'}>
              {ageText}
            </span>
            <span className="flex items-center justify-end gap-2 max-md:hidden" data-tooltip={matchLabel(ageRow)}>
              <span className="text-[13px] font-semibold tabular-nums text-[var(--kv-text-muted)]">{ageRow.match.year}</span>
              <MatchScore row={ageRow} />
            </span>
            {isPoland ? null : (
              <span className="flex max-md:hidden">
                <span className={`w-16 text-center text-[17px] tabular-nums ${sortKey === 'matches' ? 'font-bold' : 'font-semibold text-[var(--kv-text-muted)]'}`}>{entry.stats.matches}</span>
                <KvDivider className="h-5 self-center" />
                <span className={`w-32 whitespace-nowrap text-center text-[15px] tabular-nums ${sortKey === 'span' ? 'font-bold' : 'font-semibold text-[var(--kv-text-muted)]'}`} data-tooltip={entry.span ? undefined : 'Jeden mecz przeciw Polsce'}>
                  {entry.span ? formatSpan(entry.span) : '–'}
                </span>
              </span>
            )}
            <span className="flex md:hidden">
              <span className={`w-20 whitespace-nowrap text-center text-[14px] tabular-nums ${sortKey === 'age' ? 'font-bold' : 'font-semibold text-[var(--kv-text-muted)]'}`}>{ageText}</span>
              <KvDivider className="h-5 self-center" />
              <span className={`text-center text-[15px] tabular-nums ${variable !== 'year' && sortKey === variable ? 'font-bold' : 'font-semibold text-[var(--kv-text-muted)]'}`} style={{ width: MOBILE_COL }}>{variableText}</span>
            </span>
          </div>
          {open ? renderExpansion(entry.coach, entry.filteredRows, summary) : null}
        </Fragment>
      )
    })
    const options: KvMobileSortOption<SortKey>[] = sortSpecOf(ui.mode, 'age', 'all').keys.map((key) => ({ key, label: POKAZ_LABELS[key], order: ORDER_LABELS[key] }))
    return (
      <>
        {mobileSort(options)}
        {renderTable(gridStyle, minRem, header, rows, entries.length - visible.length)}
      </>
    )
  }

  // -------------------------------------------------------------------------
  // Render: Chronologia (tylko Polska)
  // -------------------------------------------------------------------------

  function renderChronology() {
    if (tenureEntries.length === 0) return <KvPanelMessage>Brak kadencji pasujących do wyszukiwania.</KvPanelMessage>
    // Lp | Trener | Okres | Długość | Bilans | Debiut; telefon: Lp | Trener | Okres | Długość.
    const desktop = `2.25rem minmax(13rem,1fr) 5.5rem 7.5rem ${groupWidth(TENURE_COLUMNS)} 14.5rem`
    const gridStyle = kvGridStyle(desktop, `1.75rem minmax(0,1fr) calc(5.25rem + 5.75rem + 1px)`)
    const visible = tenureEntries.slice(0, visibleCount)
    const nested = sortKey === 'start'
    const substitutes = tenureEntries.filter((entry) => entry.substitute).length
    const own = tenureEntries.length - substitutes
    const periodColumn: KvHeadColumn = { key: 'start', label: 'Okres', title: 'Lata kadencji (kolejność kadencji)', filters: 'ignored' }
    const daysColumn: KvHeadColumn = { key: 'days', label: 'Długość', title: 'Długość kadencji: od pierwszego do ostatniego meczu, w latach i dniach (oba dni włącznie)', filters: 'ignored' }
    const header = (
      <>
        <span />
        <span className="self-end truncate pb-0.5 text-[13px] font-semibold text-[var(--kv-text-muted)]">
          {formatNumber(own)} {pluralPl(own, 'kadencja', 'kadencje', 'kadencji')}
          <span className="max-md:hidden">{substitutes > 0 ? ` + ${formatNumber(substitutes)} ${pluralPl(substitutes, 'zastępstwo', 'zastępstwa', 'zastępstw')}` : ''}</span>
        </span>
        <KvHeadGroup columns={[periodColumn]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={[daysColumn]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup label="Bilans" columns={TENURE_COLUMNS} activeKey={null} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <span className="self-end pb-0.5 text-center text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)] max-md:hidden" data-tooltip-info="Pierwszy mecz kadencji">Debiut</span>
        <KvHeadGroup columns={[{ ...periodColumn, width: '5.25rem' }, { ...daysColumn, width: '5.75rem' }]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="md:hidden" sortHint />
      </>
    )
    const rows = visible.map((entry, index) => {
      const key = `t:${entry.key}`
      const open = expandedKey === key
      const { stats } = entry
      const isNested = nested && entry.parentKey !== null
      const summary: Array<[string, ReactNode]> = [
        ['M', stats.matches],
        ['Z', <span key="w" className="text-[var(--kv-win)]">{stats.wins}</span>],
        ['R', stats.draws],
        ['P', <span key="l" className="text-[var(--kv-loss)]">{stats.losses}</span>],
        ['Debiut', formatDate(entry.first.match.date)],
      ]
      return (
        <Fragment key={key}>
          <div {...expandableRowProps(key)} className={`${ROW_CLASS} ${entry.substitute ? 'opacity-80' : ''}`} style={gridStyle}>
            <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{index + 1}</span>
            <span className={`flex min-w-0 items-center gap-1.5 ${isNested ? 'pl-1' : ''}`}>
              {isNested ? <span aria-hidden className="text-[var(--kv-text-subtle)]">↳</span> : null}
              <CoachName coach={entry.coach} short={shortName(entry.coach)} basePath={basePath} flags={representedFlags(entry.coach)} open={open}>
                <CoachBadges rows={entry.rows} substitutedFor={entry.substituteFor ? [entry.substituteFor.name] : []} substituteTenure={entry.substitute} />
              </CoachName>
            </span>
            <span className={`whitespace-nowrap text-[15px] tabular-nums max-md:hidden ${sortKey === 'start' ? 'font-bold' : 'font-semibold'}`}>{formatYearRange(entry.fromYear, entry.toYear)}</span>
            <span
              className={`whitespace-nowrap text-right text-[15px] tabular-nums max-md:hidden ${sortKey === 'days' ? 'font-bold' : 'font-semibold text-[var(--kv-text-muted)]'}`}
              data-tooltip={`${datesLabel(entry.first, entry.last)} (${formatNumber(entry.days)} ${entry.days === 1 ? 'dzień' : 'dni'})`}
            >
              {tenureLength(entry.first, entry.last)}
            </span>
            <span className="flex max-md:hidden">
              {TENURE_COLUMNS.map((column, columnIndex) => (
                <Fragment key={column.key}>
                  {columnIndex > 0 ? <KvDivider className="h-5 self-center" /> : null}
                  <span className={`shrink-0 text-center text-[16px] font-semibold tabular-nums ${column.tone ? KV_TONE_CLASS[column.tone] : 'text-[var(--kv-text-muted)]'}`} style={{ width: column.width }}>
                    {statCell(stats, column.key)}
                  </span>
                </Fragment>
              ))}
            </span>
            <span className="flex items-center justify-between gap-2 max-md:hidden">
              <span className="kv-chip inline-flex w-fit items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(entry.first.match.date)}</span>
              <MatchScore row={entry.first} />
            </span>
            <span className="flex md:hidden">
              <span className={`w-[5.25rem] whitespace-nowrap text-center text-[14px] tabular-nums ${sortKey === 'start' ? 'font-bold' : 'font-semibold'}`}>{formatYearRange(entry.fromYear, entry.toYear)}</span>
              <KvDivider className="h-5 self-center" />
              <span className={`w-[5.75rem] whitespace-nowrap text-center text-[13px] tabular-nums ${sortKey === 'days' ? 'font-bold' : 'font-semibold text-[var(--kv-text-muted)]'}`}>
                {tenureLength(entry.first, entry.last)}
              </span>
            </span>
          </div>
          {open ? renderExpansion(entry.coach, entry.rows, summary) : null}
        </Fragment>
      )
    })
    return (
      <>
        {mobileSort(CHRONOLOGY_SORT.keys.map((key) => ({ key, label: POKAZ_LABELS[key], order: ORDER_LABELS[key] })))}
        {renderTable(gridStyle, 54, header, rows, tenureEntries.length - visible.length)}
      </>
    )
  }

  // -------------------------------------------------------------------------
  // Trzy liczby (według zakładki) i pasek „Widok”
  // -------------------------------------------------------------------------

  const chronologyStats = useMemo(() => {
    const ownTenures = tenureEntries.filter((entry) => !entry.substitute)
    return {
      own: ownTenures.length,
      substitutes: tenureEntries.length - ownTenures.length,
      avgDays: ownTenures.length > 0 ? ownTenures.reduce((sum, entry) => sum + entry.days, 0) / ownTenures.length : null,
    }
  }, [tenureEntries])

  const listStats = useMemo(() => {
    const polish = entries.filter((entry) => entry.coach.isPolish).length
    const teams = new Set<string>()
    for (const entry of entries) for (const flag of entry.flags) teams.add(flag.name)
    return {
      total: entries.length,
      polish,
      foreign: entries.length - polish,
      teams: teams.size,
      // Mecze trenerów z listy (każdy mecz raz) — przy liście zawężonej (szukaj, próg, przełączniki).
      matches: new Set(entries.flatMap((entry) => entry.filteredRows.map((row) => row.match.idx))).size,
      ...ageRecords(entries),
    }
  }, [entries])
  // Mecze w zakresie filtrów z katalogu (rozegrane, statystyczne, bez walkowerów — jak karta Mecze).
  const scopeMatches = useMemo(() => polandGlobalStats(catalog.filter((match) => allowed[match.idx] === 1)).totalMatches, [catalog, allowed])
  // Lista zawężona (wyszukiwarka, próg) — liczby trenerów z listy zamiast zakresu filtrów.
  const listNarrowed = query !== '' || toggleOn

  // Debiuty: debiutanci trenerów z listy — każdy zawodnik raz (przy wspólnym prowadzeniu debiut ma dwóch trenerów).
  const debutTotals = useMemo(() => {
    const seen = new Map<string, number>()
    for (const entry of entries) for (const debut of entry.debuts) seen.set(debut.player.id, debut.goals)
    let goals = 0
    for (const value of seen.values()) goals += value
    return { debutants: seen.size, goals }
  }, [entries])

  // Bramki, Zawodnicy, Kartki, Karne i ET: sumy z meczów trenerów z listy — każdy mecz raz (wspólne prowadzenie).
  const frameTotals = useMemo(() => {
    const seen = new Map<number, CoachRow>()
    for (const entry of entries) for (const row of entry.filteredRows) if (!seen.has(row.match.idx)) seen.set(row.match.idx, row)
    const rows = [...seen.values()]
    const stats = coachStats(rows)
    // Zmiany w składzie i opaska — średnie ze wszystkich trenerów z listy (ważone parami meczów / meczami).
    let changes = 0
    let pairs = 0
    let mainCaptainMatches = 0
    let captainMatches = 0
    for (const entry of entries) {
      changes += entry.extra.changes
      pairs += entry.extra.pairs
      mainCaptainMatches += entry.extra.mainCaptainMatches
      captainMatches += entry.extra.captainMatches
    }
    return {
      scoredPm: perMatch(stats.scored, stats.matches),
      concededPm: perMatch(stats.conceded, stats.matches),
      scored: stats.scored,
      changesPm: perMatch(changes, pairs),
      captainShare: perMatch(mainCaptainMatches, captainMatches),
      extra: computeExtra(rows, matchAgg, rivalRedByMatch),
    }
  }, [entries, matchAgg, rivalRedByMatch])

  type FrameStat = { value: string; label: string; title: string; filters: 'applied' | 'ignored' }
  const coachesStat: FrameStat = { value: formatNumber(listStats.total), label: 'Trenerzy', title: 'Trenerzy na liście (z co najmniej jednym meczem w zakresie filtrów)', filters: 'applied' }
  // Liczby ze zbioru piłkarzy — do czasu wczytania „…”.
  const playersValue = (value: number) => (players ? formatNumber(value) : '…')
  const decimal = (value: number | null) => (value === null ? '–' : value.toFixed(2).replace('.', ','))
  const totals = frameTotals.extra
  const stats: [FrameStat, FrameStat, FrameStat] =
    activeTab === 'goals' && view === 'scorers'
      ? [
          coachesStat,
          { value: playersValue(totals.scorers.length), label: 'Strzelcy', title: 'Różni strzelcy w meczach trenerów z listy', filters: 'applied' },
          { value: formatNumber(frameTotals.scored), label: 'Gole', title: 'Gole drużyny w meczach trenerów z listy (każdy mecz raz; z wyników — także samobóje rywali)', filters: 'applied' },
        ]
    : activeTab === 'goals'
      ? [
          coachesStat,
          { value: decimal(frameTotals.scoredPm), label: 'Zdob./mecz', title: 'Bramki zdobyte na mecz w meczach trenerów z listy (każdy mecz raz)', filters: 'applied' },
          { value: decimal(frameTotals.concededPm), label: 'Strac./mecz', title: 'Bramki stracone na mecz w meczach trenerów z listy (każdy mecz raz)', filters: 'applied' },
        ]
    : activeTab === 'squad' && view === 'all'
      ? [
          coachesStat,
          { value: playersValue(totals.players), label: 'Zawodnicy', title: 'Różni zawodnicy, którzy zagrali w meczach trenerów z listy', filters: 'applied' },
          {
            value: players ? decimal(frameTotals.changesPm) : '…',
            label: 'Zmiany/mecz',
            title: 'Stabilność składu: średnio ilu zawodników z 1. składu nie zaczynało poprzedniego meczu trenera (trenerzy z listy, mecze w tej samej kadencji)',
            filters: 'applied',
          },
        ]
    : activeTab === 'squad' && view === 'captains'
      ? [
          coachesStat,
          { value: playersValue(totals.captains), label: 'Kapitanowie', title: 'Różni kapitanowie w meczach trenerów z listy', filters: 'applied' },
          {
            value: !players ? '…' : frameTotals.captainShare === null ? '–' : `${Math.round(frameTotals.captainShare * 100)}%`,
            label: 'Z opaską gł. kap.',
            title: 'W ilu procentach meczów opaskę nosił główny kapitan danego trenera (trenerzy z listy, ważone liczbą meczów)',
            filters: 'applied',
          },
        ]
    : activeTab === 'cards'
      ? [
          coachesStat,
          { value: playersValue(totals.yellow), label: 'Żółte', title: 'Żółte kartki zawodników Polski w meczach trenerów z listy (każdy mecz raz)', filters: 'applied' },
          { value: playersValue(totals.red), label: 'Czerwone', title: 'Czerwone kartki zawodników Polski w meczach trenerów z listy (każdy mecz raz)', filters: 'applied' },
        ]
    : activeTab === 'decide' && view === 'penalties'
      ? [
          coachesStat,
          { value: playersValue(totals.penGoals + totals.penSaved + totals.penMissed), label: 'Karne', title: 'Rzuty karne Polski w czasie gry w meczach trenerów z listy', filters: 'applied' },
          { value: playersValue(totals.penGoals), label: 'Gole', title: 'Karne wykorzystane', filters: 'applied' },
        ]
    : activeTab === 'decide' && view === 'shootout'
      ? [
          coachesStat,
          { value: formatNumber(totals.shootouts), label: 'Serie', title: 'Mecze rozstrzygnięte w serii rzutów karnych (każdy mecz raz)', filters: 'applied' },
          { value: formatNumber(totals.soWon), label: 'Wygrane', title: `Serie rzutów karnych wygrane przez ${isPoland ? 'Polskę' : 'rywali Polski'}`, filters: 'applied' },
        ]
    : activeTab === 'decide'
      ? [
          coachesStat,
          { value: formatNumber(totals.extraTime), label: 'Dogrywki', title: 'Mecze z dogrywką, także złoty gol (każdy mecz raz)', filters: 'applied' },
          { value: formatNumber(totals.etWins), label: 'Zwycięstwa', title: `Zwycięstwa ${isPoland ? 'Polski' : 'rywali Polski'} po dogrywce`, filters: 'applied' },
        ]
    : activeTab === 'squad'
      ? [
          { value: formatNumber(listStats.total), label: 'Trenerzy', title: 'Trenerzy na liście (z co najmniej jednym meczem w zakresie filtrów)', filters: 'applied' },
          { value: formatNumber(debutTotals.debutants), label: 'Debiutanci', title: 'Zawodnicy, którzy zadebiutowali w meczach trenerów z listy (każdy raz, także przy wspólnym prowadzeniu)', filters: 'applied' },
          { value: formatNumber(debutTotals.goals), label: 'Gole w debiucie', title: 'Gole debiutantów w meczu debiutu', filters: 'applied' },
        ]
    : activeTab === 'chronology'
      ? [
          { value: formatNumber(chronologyStats.own), label: 'Kadencje', title: 'Kadencje trenerów Polski na liście (bez zastępstw)', filters: 'ignored' },
          { value: formatNumber(chronologyStats.substitutes), label: 'Zastępstwa', title: 'Mecze prowadzone w zastępstwie — osobne pozycje na liście (nie przerywają kadencji zastępowanego)', filters: 'ignored' },
          {
            value: formatYears(chronologyStats.avgDays),
            label: 'Średnio',
            title: `Średnia długość kadencji (od pierwszego do ostatniego meczu): ${chronologyStats.avgDays === null ? '–' : `${formatNumber(Math.round(chronologyStats.avgDays))} dni`}`,
            filters: 'ignored',
          },
        ]
      : activeTab === 'age'
        ? [
            { value: formatNumber(listStats.total), label: 'Trenerzy', title: 'Trenerzy na liście (z co najmniej jednym meczem w zakresie filtrów)', filters: 'applied' },
            {
              value: listStats.youngest?.ageFirst ? formatAge(listStats.youngest.ageFirst) : '–',
              label: 'Najmłodszy',
              title: `Najmłodszy trener w pierwszym meczu${isPoland ? '' : ' przeciw Polsce'} (wg filtrów): ${ageRecordTitle(listStats.youngest, 'first')}`,
              filters: 'applied',
            },
            {
              value: listStats.oldest?.ageLast ? formatAge(listStats.oldest.ageLast) : '–',
              label: 'Najstarszy',
              title: `Najstarszy trener w ostatnim meczu${isPoland ? '' : ' przeciw Polsce'} (wg filtrów): ${ageRecordTitle(listStats.oldest, 'last')}`,
              filters: 'applied',
            },
          ]
        : isPoland
          ? [
              { value: formatNumber(listStats.total), label: 'Trenerzy', title: 'Trenerzy z co najmniej jednym meczem na liście', filters: 'applied' },
              { value: formatNumber(listStats.polish), label: 'Polacy', title: 'Trenerzy na liście, których kraje reprezentowane obejmują Polskę', filters: 'applied' },
              { value: formatNumber(listStats.foreign), label: 'Zagraniczni', title: 'Trenerzy na liście z innym krajem reprezentowanym niż Polska', filters: 'applied' },
            ]
          : [
              { value: formatNumber(listStats.total), label: 'Trenerzy', title: 'Trenerzy rywali z co najmniej jednym meczem przeciw Polsce na liście', filters: 'applied' },
              { value: formatNumber(listStats.teams), label: 'Reprezentacje', title: 'Reprezentacje, które trenerzy z listy prowadzili przeciw Polsce', filters: 'applied' },
              // Mecze: lista niezawężona — mecze w zakresie filtrów (jak karta Mecze); zawężona — mecze trenerów z listy.
              listNarrowed
                ? { value: formatNumber(listStats.matches), label: 'Mecze', title: 'Mecze trenerów z listy (każdy mecz raz)', filters: 'applied' }
                : { value: formatNumber(scopeMatches), label: 'Mecze', title: 'Mecze z Polską w zakresie filtrów — bez walkowerów, jak na karcie Mecze', filters: 'applied' },
            ]

  const viewOptions = viewOptionsOf(ui.mode, activeTab)
  const defaultView = defaultViewOf(ui.mode, activeTab)

  // Przełączniki łączą się z każdym widokiem; Chronologia — bez przełączników (kadencje w całości).
  const viewToggles = activeTab === 'chronology'
    ? []
    : [
        ...(isPoland
          ? [
              { key: 'polish', label: 'Polacy', title: 'Tylko trenerzy, których kraje reprezentowane obejmują Polskę. Łączy się z każdym widokiem.', active: nationality === 'polish', onToggle: () => update({ nat: nationality === 'polish' ? 'all' : 'polish' }) },
              { key: 'foreign', label: 'Zagraniczni', title: 'Tylko trenerzy z innym krajem reprezentowanym niż Polska. Łączy się z każdym widokiem.', active: nationality === 'foreign', onToggle: () => update({ nat: nationality === 'foreign' ? 'all' : 'foreign' }) },
            ]
          : []),
        { key: 'gt1', label: '>1', title: 'Tylko trenerzy z więcej niż jednym meczem (z uwzględnieniem filtrów). Łączy się z każdym widokiem.', active: minApps === 'gt1', onToggle: () => update({ minApps: minApps === 'gt1' ? 'all' : 'gt1' }) },
        ...(isPoland
          ? [{ key: 'gt5', label: '>5', title: 'Tylko trenerzy z więcej niż pięcioma meczami (z uwzględnieniem filtrów). Łączy się z każdym widokiem.', active: minApps === 'gt5', onToggle: () => update({ minApps: minApps === 'gt5' ? 'all' : 'gt5' }) }]
          : []),
        ...(activeTab === 'cards'
          ? [{ key: 'since1970', label: 'Po 1970', title: CARDS_SINCE_TITLE, active: cardsSince1970, onToggle: () => update({ since1970: !cardsSince1970 }) }]
          : []),
      ]

  const viewLabel = [
    view !== defaultView || !toggleOn ? viewOptions.find((option) => option.key === view)?.label ?? null : null,
    nationality !== 'all' ? NATIONALITY_LABELS[nationality] : null,
    minApps === 'gt1' ? '>1' : minApps === 'gt5' ? '>5' : null,
    cardsSince1970 ? 'Po 1970' : null,
  ].filter(Boolean).join(' · ')

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  const tabs: KvTab<Tab>[] = [
    { key: 'general', label: 'Ogólne', icon: (cls) => <PitchIcon className={cls} /> },
    ...(isPoland ? [{ key: 'chronology' as const, label: 'Chronologia', icon: (cls: string) => <CalendarIcon className={cls} /> }] : []),
    { key: 'goals', label: 'Bramki', icon: (cls) => <GoalIcon className={cls} />, keepIconColors: true },
    ...(isPoland
      ? [
          { key: 'squad' as const, label: 'Zawodnicy', icon: (cls: string) => <ShirtIcon className={cls} /> },
          { key: 'cards' as const, label: 'Kartki', icon: (cls: string) => <YellowCardIcon className={cls} />, keepIconColors: true },
        ]
      : []),
    { key: 'decide', label: 'Karne i ET', icon: (cls) => <PenaltyGoalIcon className={cls} />, keepIconColors: true },
    { key: 'age', label: 'Wiek', icon: (cls) => <ClockIcon className={cls} /> },
  ]

  const matchFiltersDisabled = activeTab === 'chronology'

  return (
    <KvCardLayout
      title={isPoland ? 'Trenerzy Polski' : 'Trenerzy rywali'}
      shortTitle="Trenerzy"
      view={{ label: viewLabel, isDefault: view === defaultView && !toggleOn }}
      activeFilters={matchFiltersDisabled ? activeFilterChips(EMPTY_MATCH_FILTERS, filterOptions, () => undefined, { q: ui.q, onClear: () => update({ q: '' }) }) : activeFilterChips(filters, filterOptions, (patch) => update(patch), { q: ui.q, onClear: () => update({ q: '' }) })}
      modeLabel={ui.mode === 'rivals' ? 'Rywale' : 'Polska'}
      modeSwitch={
        <KvModeSwitch
          ariaLabel="Polska / Rywale"
          active={ui.mode}
          onChange={(mode) => {
            setExpandedKey(null)
            const tab: Tab = tabAllowed(activeTab, mode) ? activeTab : 'general'
            const nextView: View = viewAllowed(view, mode, tab) ? view : defaultViewOf(mode, tab)
            update({
              mode,
              tab,
              view: nextView,
              sort: null,
              dir: sortSpecOf(mode, tab, nextView).dir,
              show: null,
              ...(mode === 'rivals' && ui.minApps === 'gt5' ? { minApps: 'all' as const } : {}),
            }, true)
          }}
          options={[
            { key: 'poland', label: 'Polska' },
            { key: 'rivals', label: 'Rywale' },
          ]}
        />
      }
      statsIcon={<PersonIcon className="h-9 w-9 shrink-0 text-[var(--kv-icon)]" />}
      stats={stats}
      sidebar={
        <>
          <KvFilterSearch value={ui.q} onChange={(q) => update({ q })} placeholder="Szukaj: nazwisko…" ariaLabel="Szukaj trenera" />

          <KvClearFiltersButton count={activeFilterCount} onClick={() => update({ ...EMPTY_MATCH_FILTERS, q: '' })} />

          {/* Chronologia pokazuje całe kadencje — filtry meczów jej nie zawężają: sekcje wyszarzone z dymkiem
              (bez dodatkowego napisu nad panelem — panel nie zmienia wysokości przy zmianie zakładki). */}
          <MatchFiltersPanel
            state={filters}
            options={filterOptions}
            onChange={(patch) => update(patch)}
            onVenueSelect={selectVenue}
            opponentTitle={isPoland ? 'Rywal' : 'Reprezentacja'}
            disabled={matchFiltersDisabled ? CHRONOLOGY_DISABLED_FILTERS : undefined}
          />
        </>
      }
      tabs={tabs}
      activeTab={activeTab}
      tabsAriaLabel="Widok listy trenerów"
      activeFilterCount={activeFilterCount}
      onTabChange={(tab) => {
        setExpandedKey(null)
        // Widok zostaje, jeśli jest na nowej zakładce (np. „Wszyscy”); inaczej — pierwszy widok zakładki.
        const nextView: View = viewAllowed(view, ui.mode, tab) ? view : defaultViewOf(ui.mode, tab)
        update({ tab, view: nextView, sort: null, dir: sortSpecOf(ui.mode, tab, nextView).dir, show: null }, true)
      }}
    >
      {/* Pasek „Widok” na każdej zakładce — zawsze w tym samym miejscu. Widok zmienia kolumny (kolejność domyślna);
          „Wszyscy” wyłącza też przełączniki. */}
      <KvViewBar<View>
        ariaLabel="Widok listy trenerów"
        active={view === 'all' && toggleOn ? null : view}
        onChange={(next) => {
          setExpandedKey(null)
          update({
            view: next,
            sort: null,
            dir: sortSpecOf(ui.mode, activeTab, next).dir,
            show: null,
            ...(next === 'all' ? { minApps: 'all' as const, nat: 'all' as const, since1970: false } : {}),
          })
        }}
        options={viewOptions}
        toggles={viewToggles}
      />
      {!data ? (
        <KvPanelMessage>{error ? `Nie udało się wczytać danych (${error}). Odśwież stronę.` : 'Wczytywanie trenerów…'}</KvPanelMessage>
      ) : activeTab === 'chronology' ? (
        renderChronology()
      ) : activeTab === 'age' ? (
        renderAge()
      ) : (
        renderStats()
      )}
    </KvCardLayout>
  )
}
