'use client'

// Karta Mecze (Kadra V2): ten sam szkielet co Piłkarze (KvCardLayout) — tryb Rozegrane / Najbliższe pod tytułem,
// filtry meczów w lewym panelu, pasek „Pokaż” (Wszystkie / Wg lat / Wg dekad) i tabela z sortowaniem w nagłówkach.
// Dane: wspólny katalog meczów (lib/public/matches/catalog.ts), wszystko liczone w przeglądarce.

import { Fragment, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import CountryFlag from '@/components/CountryFlag'
import { GoalIcon } from '@/components/icons'
import { PitchIcon } from '@/components/kadra-v2/KadraV2Icons'
import { KvChevronCircle, KvDivider, type KvTab } from '@/components/kadra-v2/KadraV2Parts'
import { activeFilterChips, KvClearFiltersButton, KvFilterSearch, MatchFiltersPanel, type VenueLevel } from '@/components/kadra-v2/KadraV2Filters'
import { KV_PAGE_SIZE, KvCardLayout, KvModeSwitch, KvPanelMessage, KvShowMore, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
import { infoTooltip, type KvFilterDependence } from '@/components/kadra-v2/KadraV2Tooltip'
import { formatDate, getCompetitionDisplay, getCompetitionLevelTooltip, scheduledCountdownLabel, shouldShowMatchLevel } from '@/lib/matches/display'
import { usePublicDatasets } from '@/lib/public/data/client'
import {
  allowedMatches,
  buildMatchFilterOptions,
  cascadeVenueSelection,
  countActiveMatchFilters,
  EMPTY_MATCH_FILTERS,
  readMatchFilters,
  teamNameFor,
  writeMatchFilters,
  type MatchFilterState,
} from '@/lib/public/filters/matchFilters'
import { decodeMatchCatalog, goalsOfSide, otherSide, type PublicMatch } from '@/lib/public/matches/catalog'
import { decadeStartForYear } from '@/lib/public/matches/periods'
import { polandGlobalStats, polandOutcome, polandResultStats } from '@/lib/public/matches/stats'

// ---------------------------------------------------------------------------
// Stan w URL
// ---------------------------------------------------------------------------

type Mode = 'played' | 'upcoming'
type Grouping = 'none' | 'year' | 'decade'
// Widok: grupowanie (Wszystkie / Wg lat / Wg dekad) albo podzbiór meczów (Dogrywki / Po karnych / Walkowery).
type View = Grouping | 'extra' | 'penalties' | 'walkovers'
type ListView = 'none' | 'extra' | 'penalties' | 'walkovers'
const VIEWS: readonly View[] = ['none', 'year', 'decade', 'extra', 'penalties', 'walkovers']
// Wiersze meczów: data, bramki, widzowie. Belki grup: dodatkowo liczba meczów i Z / R / P.
type RowSortKey = 'date' | 'scored' | 'conceded' | 'diff' | 'attendance'
type GroupOnlySortKey = 'matches' | 'wins' | 'draws' | 'losses'
type SortKey = RowSortKey | GroupOnlySortKey
type SortDir = 'asc' | 'desc'

type UiState = MatchFilterState & {
  mode: Mode
  q: string
  view: View
  sort: SortKey | null
  dir: SortDir
}

const ROW_SORT_KEYS: readonly RowSortKey[] = ['date', 'scored', 'conceded', 'diff', 'attendance']
const SORT_KEYS: readonly SortKey[] = [...ROW_SORT_KEYS, 'matches', 'wins', 'draws', 'losses']
const DEFAULT_SORT: SortKey = 'date'
const CATALOG = ['match-catalog'] as const

function isRowSortKey(key: SortKey): key is RowSortKey {
  return (ROW_SORT_KEYS as readonly string[]).includes(key)
}

function parseUiState(search: string): UiState {
  const params = new URLSearchParams(search)
  // Stare adresy karty: ?period=upcoming albo ?period=2011 (dekada 2011–2020).
  const legacyPeriod = params.get('period')
  const filters = readMatchFilters(params)
  if (legacyPeriod && /^\d{4}$/.test(legacyPeriod) && !filters.from && !filters.to) {
    filters.from = legacyPeriod
    filters.to = String(Number(legacyPeriod) + 9)
  }
  const rawSort = params.get('sort')
  // `group` — wcześniejsza nazwa parametru (tylko lata / dekady).
  const rawView = params.get('view') ?? params.get('group')
  return {
    ...filters,
    mode: params.get('mode') === 'upcoming' || legacyPeriod === 'upcoming' ? 'upcoming' : 'played',
    q: params.get('q') ?? '',
    view: rawView && (VIEWS as readonly string[]).includes(rawView) ? (rawView as View) : 'none',
    sort: rawSort && (SORT_KEYS as readonly string[]).includes(rawSort) ? (rawSort as SortKey) : null,
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
  }
}

function buildSearch(state: UiState): string {
  const params = new URLSearchParams()
  if (state.mode === 'upcoming') params.set('mode', 'upcoming')
  if (state.q.trim()) params.set('q', state.q.trim())
  writeMatchFilters(params, state)
  if (state.view !== 'none') params.set('view', state.view)
  if (state.sort) params.set('sort', state.sort)
  if (state.sort && state.dir === 'asc') params.set('dir', 'asc')
  const search = params.toString()
  return search ? `?${search}` : ''
}

// ---------------------------------------------------------------------------
// Wiersze i grupy
// ---------------------------------------------------------------------------

type MatchEntry = {
  match: PublicMatch
  // Kolejny numer meczu reprezentacji (od pierwszego rozegranego); null = mecz nierozegrany (zaplanowany, walkower).
  number: number | null
  // Bramki Polski / rywala (null = brak wyniku albo walkower — poza sortowaniem i sumami).
  scored: number | null
  conceded: number | null
  diff: number | null
  attendance: number | null
}

function dateValue(match: PublicMatch): number {
  return Number(`${match.date.replace(/-/g, '')}${(match.time ?? '00:00').slice(0, 5).replace(':', '')}`)
}

// Numer meczu: chronologicznie wśród faktycznie rozegranych meczów publicznych (data, godzina, id).
// Walkower zostaje na liście, ale bez numeru (oznaczenie „W”) — numer ostatniego meczu = liczba meczów w ramce.
function buildMatchNumbers(matches: readonly PublicMatch[]): Map<number, number> {
  const played = matches
    .filter((match) => match.status === 'FINISHED' && match.resultType !== 'WALKOVER')
    .sort((a, b) => dateValue(a) - dateValue(b) || a.id.localeCompare(b.id))
  return new Map(played.map((match, index) => [match.idx, index + 1]))
}

function entryOf(match: PublicMatch, numbers: Map<number, number>): MatchEntry {
  const hasScore = Boolean(match.finalScore) && match.resultType !== 'WALKOVER' && match.polandSide !== 0
  const scored = hasScore ? goalsOfSide(match, match.polandSide) : null
  const conceded = hasScore ? goalsOfSide(match, otherSide(match.polandSide)) : null
  return {
    match,
    number: numbers.get(match.idx) ?? null,
    scored,
    conceded,
    diff: scored !== null && conceded !== null ? scored - conceded : null,
    attendance: match.attendance,
  }
}

function entryValue(entry: MatchEntry, key: RowSortKey): number | null {
  if (key === 'date') return dateValue(entry.match)
  return entry[key]
}

// Puste wartości zawsze na końcu; remis rozstrzyga data (najnowsze wyżej).
function compareEntries(key: RowSortKey, dir: SortDir) {
  const factor = dir === 'asc' ? 1 : -1
  return (a: MatchEntry, b: MatchEntry): number => {
    const va = entryValue(a, key)
    const vb = entryValue(b, key)
    if (va === null && vb === null) return dateValue(b.match) - dateValue(a.match)
    if (va === null) return 1
    if (vb === null) return -1
    return factor * (va - vb) || dateValue(b.match) - dateValue(a.match)
  }
}

type MatchGroup = {
  key: string
  label: string
  start: number
  entries: MatchEntry[]
  // Mecze w belce — bez walkowerów (walkower zostaje na liście grupy, ale nie liczy się do statystyk).
  matches: number
  wins: number
  draws: number
  losses: number
  scored: number
  conceded: number
  attendanceAvg: number | null
}

function buildGroups(entries: MatchEntry[], grouping: Exclude<Grouping, 'none'>): MatchGroup[] {
  const byStart = new Map<number, MatchEntry[]>()
  for (const entry of entries) {
    const start = grouping === 'decade' ? decadeStartForYear(entry.match.year) : entry.match.year
    const list = byStart.get(start)
    if (list) list.push(entry)
    else byStart.set(start, [entry])
  }
  return [...byStart.entries()].map(([start, list]) => {
    const stats = polandResultStats(list.map((entry) => entry.match))
    const withAttendance = list.filter((entry) => entry.attendance !== null)
    return {
      key: `${grouping}-${start}`,
      label: grouping === 'decade' ? `${start}–${start + 9}` : String(start),
      start,
      entries: list,
      matches: stats.totalMatches,
      wins: stats.wins,
      draws: stats.draws,
      losses: stats.losses,
      scored: stats.goalsScored,
      conceded: stats.goalsConceded,
      attendanceAvg: withAttendance.length
        ? Math.round(withAttendance.reduce((sum, entry) => sum + (entry.attendance ?? 0), 0) / withAttendance.length)
        : null,
    }
  })
}

function groupValue(group: MatchGroup, key: SortKey): number | null {
  switch (key) {
    case 'date': return group.start
    case 'matches': return group.matches
    case 'wins': return group.wins
    case 'draws': return group.draws
    case 'losses': return group.losses
    case 'scored': return group.scored
    case 'conceded': return group.conceded
    case 'diff': return group.scored - group.conceded
    case 'attendance': return group.attendanceAvg
  }
}

// ---------------------------------------------------------------------------
// Kolumny (stałe szerokości: nagłówek, wiersze i belki mają kreski w tych samych miejscach)
// ---------------------------------------------------------------------------

type Tone = 'win' | 'draw' | 'loss'
type StatColumn = { key: SortKey; label: string; title: string; width: string; tone?: Tone }

const GOAL_COLUMNS: StatColumn[] = [
  { key: 'scored', label: '+', title: 'Bramki zdobyte przez Polskę', width: '2.75rem' },
  { key: 'conceded', label: '−', title: 'Bramki stracone przez Polskę', width: '2.75rem' },
  { key: 'diff', label: '+/−', title: 'Różnica bramek (najwyższe zwycięstwa / porażki)', width: '2.75rem' },
]
const ATTENDANCE_COLUMNS: StatColumn[] = [{ key: 'attendance', label: 'Widzowie', title: 'Liczba widzów (w grupach: średnia)', width: '5.75rem' }]
const BALANCE_COLUMNS: StatColumn[] = [
  { key: 'matches', label: 'Mecze', title: 'Liczba meczów (bez walkowerów)', width: '4rem' },
  { key: 'wins', label: 'Z', title: 'Zwycięstwa', width: '2.75rem', tone: 'win' },
  { key: 'draws', label: 'R', title: 'Remisy', width: '2.75rem', tone: 'draw' },
  { key: 'losses', label: 'P', title: 'Porażki', width: '2.75rem', tone: 'loss' },
]

const EXTRA_TIME_RESULTS = new Set(['EXTRA_TIME', 'EXTRA_TIME_AND_PENALTIES', 'GOLDEN_GOAL'])
const PENALTY_RESULTS = new Set(['PENALTIES', 'EXTRA_TIME_AND_PENALTIES'])

// Mecze widoku-podzbioru.
const VIEW_SUBSET: Partial<Record<View, (match: PublicMatch) => boolean>> = {
  extra: (match) => EXTRA_TIME_RESULTS.has(match.resultType ?? ''),
  penalties: (match) => PENALTY_RESULTS.has(match.resultType ?? ''),
  walkovers: (match) => match.resultType === 'WALKOVER',
}

// Kolumny listy w danym widoku: Dogrywki — bramki bez frekwencji; Po karnych — wynik karnych;
// Walkowery — tylko rozgrywki i miasto (bez trenera i numeru), bez kolumn statystyk.
type ListColumns = { goals: boolean; shootout: boolean; attendance: boolean; coach: boolean; numberSlot: boolean }
const LIST_COLUMNS: Record<ListView, ListColumns> = {
  none: { goals: true, shootout: false, attendance: true, coach: true, numberSlot: true },
  extra: { goals: true, shootout: false, attendance: false, coach: true, numberSlot: true },
  penalties: { goals: false, shootout: true, attendance: false, coach: true, numberSlot: true },
  walkovers: { goals: false, shootout: false, attendance: false, coach: false, numberSlot: false },
}

// Sortowanie dostępne w widoku (pozostałe klucze z adresu = data).
const VIEW_SORT_KEYS: Record<View, readonly SortKey[]> = {
  none: ROW_SORT_KEYS,
  year: SORT_KEYS,
  decade: SORT_KEYS,
  extra: ['date', 'scored', 'conceded', 'diff'],
  penalties: ['date'],
  walkovers: ['date'],
}

// Wiersz meczu: Lp | Data | Mecz | Wynik | [Bramki] | [Karne] | [Widzowie] | (rozwijanie belek)
function rowGrid(columns: ListColumns): string {
  return [
    '2.5rem 6.5rem minmax(13rem,1fr) 9.5rem',
    columns.goals ? 'auto' : null,
    columns.shootout ? '6rem' : null,
    columns.attendance ? 'auto' : null,
    '1.75rem',
  ].filter(Boolean).join(' ')
}
// Belka grupy / nagłówek grup: Rok | (wolne miejsce) | Bilans (Mecze, Z, R, P) | odstęp | Bramki | Widzowie | rozwijanie.
// Bramki i widzowie stoją w tych samych kolumnach co w wierszach meczów (wyrównanie do prawej), bilans tuż obok bramek.
const GROUP_GRID = '9rem minmax(0,1fr) auto 2rem auto auto 1.75rem'

const TONE_CLASS: Record<Tone, string> = {
  win: 'text-[var(--kv-win)]',
  draw: 'text-[var(--kv-draw)]',
  loss: 'text-[var(--kv-loss)]',
}

// Wartości w kolumnach o stałej szerokości, oddzielone kreskami jak w nagłówku
// (przezroczysta ramka = ta sama szerokość co obramowana grupa w nagłówku).
function StatCells({ columns, values, activeKey }: { columns: StatColumn[]; values: ReactNode[]; activeKey: SortKey }) {
  return (
    <span className="flex items-center rounded-lg border border-transparent text-[16px] tabular-nums">
      {columns.map((column, index) => (
        <Fragment key={column.key}>
          {index > 0 ? <KvDivider className="h-5" /> : null}
          <span
            className={`text-center ${activeKey === column.key ? 'font-bold' : 'font-semibold'} ${column.tone ? TONE_CLASS[column.tone] : activeKey === column.key ? '' : 'text-[var(--kv-text-muted)]'}`}
            style={{ width: column.width }}
          >
            {values[index]}
          </span>
        </Fragment>
      ))}
    </span>
  )
}

// ---------------------------------------------------------------------------
// Drobne komponenty
// ---------------------------------------------------------------------------

function normalizeText(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
}

function formatNumber(value: number): string {
  return value.toLocaleString('pl-PL')
}

function walkoversWord(count: number): string {
  if (count === 1) return 'walkower'
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'walkowery'
  return 'walkowerów'
}

function matchesWord(count: number): string {
  if (count === 1) return 'mecz'
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'mecze'
  return 'meczów'
}

function ScoreWithFlags({ match }: { match: PublicMatch }) {
  const label = match.finalScore ?? (match.status === 'SCHEDULED' ? scheduledCountdownLabel(match.date) : null) ?? '–'
  const outcome = match.finalScore ? polandOutcome(match) : null
  const borderColor = !match.finalScore
    ? 'var(--kv-upcoming)'
    : outcome === 'WIN' ? 'var(--kv-win)' : outcome === 'LOSS' ? 'var(--kv-loss)' : 'var(--kv-chip-border)'

  let homeMark: string | null = null
  let awayMark: string | null = null
  if (match.shootoutScore && match.homeShootoutGoals !== null && match.awayShootoutGoals !== null) {
    if (match.homeShootoutGoals > match.awayShootoutGoals) homeMark = '★'
    if (match.awayShootoutGoals > match.homeShootoutGoals) awayMark = '★'
  }
  if (match.resultType === 'WALKOVER') {
    if (match.walkoverWinnerSide === 1) homeMark = '★'
    if (match.walkoverWinnerSide === 2) awayMark = '★'
  }
  const markClass = (mark: string) =>
    `absolute -top-2.5 z-10 select-none leading-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] ${mark === 'W' ? 'text-[12px] font-black text-sky-400' : 'text-[15px] text-amber-400'}`
  const flagClass = 'h-[18px] w-[27px] ring-1 ring-neutral-500/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),inset_0_-1px_1px_rgba(0,0,0,0.6),0_1px_2px_rgba(0,0,0,0.7),0_4px_8px_rgba(0,0,0,0.45)]'
  const tooltip = match.shootoutScore ? `Karne ${match.shootoutScore}` : match.resultType === 'WALKOVER' ? 'Mecz zakończony walkowerem' : undefined

  return (
    <span className="inline-flex items-center gap-3">
      <CountryFlag fifaCode={match.homeFifa} countryName={match.homeTeamName} glossy className={flagClass} />
      <span className="relative" data-tooltip={tooltip}>
        {homeMark ? <span className={`${markClass(homeMark)} -left-2.5`}>{homeMark}</span> : null}
        {awayMark ? <span className={`${markClass(awayMark)} -right-2.5`}>{awayMark}</span> : null}
        <span
          className={`inline-flex min-w-[3rem] items-center justify-center rounded-md border-[1.5px] bg-[var(--kv-score-bg)] px-2 py-0.5 text-[14px] font-bold tabular-nums ${match.finalScore ? '' : 'text-[var(--kv-upcoming)]'}`}
          style={{ borderColor }}
        >
          {label}
        </span>
      </span>
      <CountryFlag fifaCode={match.awayFifa} countryName={match.awayTeamName} glossy className={flagClass} />
    </span>
  )
}

function ShootoutValue({ match }: { match: PublicMatch }) {
  if (match.homeShootoutGoals === null || match.awayShootoutGoals === null) return <span className="text-[var(--kv-text-subtle)]">–</span>
  const polandShootout = match.polandSide === 1 ? match.homeShootoutGoals : match.polandSide === 2 ? match.awayShootoutGoals : null
  const otherShootout = match.polandSide === 1 ? match.awayShootoutGoals : match.polandSide === 2 ? match.homeShootoutGoals : null
  const color = polandShootout === null || otherShootout === null
    ? 'border-[var(--kv-chip-border)]'
    : polandShootout > otherShootout ? 'border-[var(--kv-win)]' : 'border-[var(--kv-loss)]'
  return (
    <span className={`inline-flex min-w-[3rem] items-center justify-center rounded-md border-[1.5px] bg-[var(--kv-score-bg)] px-2 py-0.5 text-[14px] font-bold tabular-nums ${color}`}>
      {match.homeShootoutGoals}:{match.awayShootoutGoals}
    </span>
  )
}

function DiffValue({ value }: { value: number | null }) {
  if (value === null) return <span className="text-[var(--kv-text-subtle)]">–</span>
  const color = value > 0 ? 'text-[var(--kv-win)]' : value < 0 ? 'text-[var(--kv-loss)]' : 'text-[var(--kv-text-muted)]'
  return <span className={color}>{value > 0 ? `+${value}` : value}</span>
}

// ---------------------------------------------------------------------------
// Główny komponent
// ---------------------------------------------------------------------------

// Nazwy widoków (pasek „Pokaż” i pasek karty).
const MATCH_VIEW_LABELS: Record<View, string> = {
  none: 'Wszystkie',
  year: 'Wg lat',
  decade: 'Wg dekad',
  extra: 'Dogrywki',
  penalties: 'Po karnych',
  walkovers: 'Walkowery',
}

export default function PublicMatchesV2({
  version,
  initialSearch,
  basePath = '/matches',
}: {
  version: number
  initialSearch: string
  basePath?: string
}) {
  const [ui, setUi] = useState<UiState>(() => parseUiState(initialSearch))
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set())
  const [visibleCount, setVisibleCount] = useState(KV_PAGE_SIZE)

  const { data, error } = usePublicDatasets(CATALOG, version)
  const matches = useMemo(() => (data ? decodeMatchCatalog(data['match-catalog']) : []), [data])
  const matchNumbers = useMemo(() => buildMatchNumbers(matches), [matches])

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

  const { comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp } = ui
  const filters = useMemo<MatchFilterState>(
    () => ({ comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp }),
    [comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp]
  )

  const playedMatches = useMemo(() => matches.filter((match) => match.status !== 'SCHEDULED'), [matches])
  const upcomingMatches = useMemo(() => matches.filter((match) => match.status === 'SCHEDULED'), [matches])
  const modeMatches = ui.mode === 'upcoming' ? upcomingMatches : playedMatches

  const filterOptions = useMemo(() => buildMatchFilterOptions(modeMatches, filters, 'poland'), [modeMatches, filters])
  const allowed = useMemo(() => allowedMatches(matches, filters, 'poland'), [matches, filters])

  const view: View = ui.mode === 'upcoming' ? 'none' : ui.view
  const subset = VIEW_SUBSET[view]

  // Szukaj: rywal albo miasto meczu. Widok-podzbiór (Dogrywki / Po karnych / Walkowery) zawęża listę.
  const filtered = useMemo(() => {
    const q = normalizeText(ui.q.trim())
    return modeMatches.filter((match) => {
      if (allowed[match.idx] !== 1) return false
      if (subset && !subset(match)) return false
      if (!q) return true
      const opponent = teamNameFor(match, 'opponent') ?? `${match.homeTeamName} ${match.awayTeamName}`
      return normalizeText(opponent).includes(q) || normalizeText(match.venueCityName ?? '').includes(q)
    })
  }, [modeMatches, allowed, ui.q, subset])

  // Ramka statystyk: rozegrane mecze w zakresie filtrów (także w trybie Najbliższe).
  const headerStats = useMemo(() => {
    const q = normalizeText(ui.q.trim())
    const scope = playedMatches.filter((match) => {
      if (allowed[match.idx] !== 1) return false
      if (!q) return true
      const opponent = teamNameFor(match, 'opponent') ?? `${match.homeTeamName} ${match.awayTeamName}`
      return normalizeText(opponent).includes(q) || normalizeText(match.venueCityName ?? '').includes(q)
    })
    return polandGlobalStats(scope)
  }, [playedMatches, allowed, ui.q])

  const grouping: Grouping = view === 'year' || view === 'decade' ? view : 'none'
  const listView: ListView = view === 'year' || view === 'decade' ? 'none' : view
  const listColumns = LIST_COLUMNS[listView]
  // Każdy widok ma własny zestaw sortowania (np. Mecze / Z / R / P tylko w grupach) — inne klucze = data.
  const requestedSort = ui.mode === 'upcoming' ? null : ui.sort
  const sortKey: SortKey = requestedSort && VIEW_SORT_KEYS[view].includes(requestedSort) ? requestedSort : DEFAULT_SORT
  const sortDir: SortDir = ui.mode === 'upcoming' ? 'asc' : sortKey === requestedSort ? ui.dir : 'desc'
  const rowSortKey: RowSortKey = isRowSortKey(sortKey) ? sortKey : 'date'
  const rowSortDir: SortDir = isRowSortKey(sortKey) ? sortDir : 'desc'

  const entries = useMemo(
    () => filtered.map((match) => entryOf(match, matchNumbers)).sort(compareEntries(rowSortKey, rowSortDir)),
    [filtered, matchNumbers, rowSortKey, rowSortDir]
  )

  const groups = useMemo(() => {
    if (grouping === 'none') return []
    const factor = sortDir === 'asc' ? 1 : -1
    return buildGroups(entries, grouping).sort((a, b) => {
      const va = groupValue(a, sortKey)
      const vb = groupValue(b, sortKey)
      if (va === null && vb === null) return b.start - a.start
      if (va === null) return 1
      if (vb === null) return -1
      return factor * (va - vb) || b.start - a.start
    })
  }, [entries, grouping, sortKey, sortDir])

  // Dwa stany: nowa kolumna = malejąco, kolejne kliknięcia = odwrócenie. Domyślnie data ▼ (poza URL).
  function changeSort(key: SortKey) {
    const nextDir: SortDir = sortKey !== key ? 'desc' : sortDir === 'desc' ? 'asc' : 'desc'
    if (key === DEFAULT_SORT && nextDir === 'desc') update({ sort: null, dir: 'desc' })
    else update({ sort: key, dir: nextDir })
  }

  function selectVenue(level: VenueLevel, id: string | null) {
    update(cascadeVenueSelection(modeMatches, level, id))
  }

  function toggleGroup(key: string) {
    setOpenGroups((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const activeFilterCount = countActiveMatchFilters(filters) + (ui.q.trim() ? 1 : 0)
  const listHref = `${basePath}${buildSearch(ui)}`
  const matchHref = (match: PublicMatch) => `${basePath}/${match.id}?from=${encodeURIComponent(listHref)}`
  const sortable = ui.mode === 'played'

  // -------------------------------------------------------------------------
  // Render: nagłówki, wiersz meczu, belka grupy
  // -------------------------------------------------------------------------

  function sortArrow(key: SortKey) {
    return sortable && sortKey === key ? (sortDir === 'asc' ? ' ▲' : ' ▼') : ''
  }

  // dependence: 'applied' dla sum w widokach grup; na liście meczów wartość dotyczy jednego meczu — bez drugiej linii.
  function statHeaderGroup(label: string, columns: StatColumn[], dependence?: KvFilterDependence) {
    return (
      <div className="flex flex-col items-stretch">
        <span className="mb-1 text-center text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">{label}</span>
        <div className="kv-chip flex items-stretch rounded-lg">
          {columns.map((column, index) => {
            const isActive = sortable && sortKey === column.key
            return (
              <Fragment key={column.key}>
                {index > 0 ? <KvDivider className="h-auto self-stretch" /> : null}
                <button
                  type="button"
                  disabled={!sortable}
                  onClick={() => changeSort(column.key)}
                  {...infoTooltip(column.title, dependence, activeFilterCount)}
                  aria-label={`${column.label}: ${column.title}`}
                  aria-pressed={isActive}
                  style={{ width: column.width }}
                  className={`rounded-lg py-1 text-center font-semibold transition-colors enabled:hover:bg-[var(--kv-row-bg-hover)] ${isActive ? 'text-[var(--kv-green-bright)]' : column.tone ? TONE_CLASS[column.tone] : 'text-[var(--kv-text-muted)]'}`}
                >
                  <span className="whitespace-nowrap text-[13px]">{column.label}{sortArrow(column.key)}</span>
                </button>
              </Fragment>
            )
          })}
        </div>
      </div>
    )
  }

  function dateHeaderButton(label: string) {
    const isActive = sortable && sortKey === 'date'
    return (
      <button
        type="button"
        disabled={!sortable}
        onClick={() => changeSort('date')}
        {...infoTooltip(label === 'Data' ? 'Data meczu' : label === 'Rok' ? 'Rok rozegrania meczów' : 'Dekada rozegrania meczów', undefined, null)}
        aria-pressed={isActive}
        className={`self-center justify-self-start rounded-md px-1 py-0.5 font-bold transition-colors enabled:hover:bg-[var(--kv-row-bg-hover)] ${isActive ? 'text-[var(--kv-green-bright)]' : 'text-[var(--kv-text-muted)]'}`}
      >
        <span className="whitespace-nowrap text-[13px]">{label}{sortArrow('date')}</span>
      </button>
    )
  }

  // Lista meczów: liczba meczów i „Wynik” odnoszą się do kolumn wierszy; kolumny statystyk zależą od widoku.
  // Walkowery nie liczą się do liczby meczów (zostają na liście bez numeru); w widoku Walkowery — liczba walkowerów.
  function renderListHeader(list: readonly MatchEntry[], columns: ListColumns) {
    const label = 'self-center text-center text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]'
    const walkovers = list.filter((entry) => entry.match.resultType === 'WALKOVER').length
    const onlyWalkovers = walkovers === list.length
    const count = onlyWalkovers ? walkovers : list.length - walkovers
    const countLabel = `${formatNumber(count)} ${onlyWalkovers ? walkoversWord(count) : matchesWord(count)}`
    const countTitle = !onlyWalkovers && walkovers > 0
      ? `Bez walkowerów — ${formatNumber(walkovers)} ${walkoversWord(walkovers)} na liście nie ${walkovers === 1 ? 'liczy' : 'liczą'} się do statystyk`
      : null
    return (
      <div className="kv-bar grid min-h-[72px] items-end gap-x-3 rounded-t-xl py-2 pl-3 pr-4" style={{ gridTemplateColumns: rowGrid(columns) }}>
        <span />
        {dateHeaderButton('Data')}
        <span className="self-center text-[13px] font-semibold text-[var(--kv-text-muted)]" {...infoTooltip(countTitle ?? undefined, undefined, null)}>{countLabel}</span>
        <span className={label}>Wynik</span>
        {columns.goals ? statHeaderGroup('Bramki', GOAL_COLUMNS) : null}
        {columns.shootout ? <span className={label}>Karne</span> : null}
        {columns.attendance ? statHeaderGroup('Frekwencja', ATTENDANCE_COLUMNS) : null}
        <span />
      </div>
    )
  }

  // Widoki grup: kolumny belek (bilans, bramki, widzowie) — wszystkie sortowalne.
  function renderGroupHeader() {
    return (
      <div className="kv-bar grid items-end gap-x-3 rounded-t-xl py-2 pl-3 pr-4" style={{ gridTemplateColumns: GROUP_GRID }}>
        {dateHeaderButton(grouping === 'decade' ? 'Dekada' : 'Rok')}
        <span />
        {statHeaderGroup('Bilans', BALANCE_COLUMNS, 'applied')}
        <span />
        {statHeaderGroup('Bramki', GOAL_COLUMNS, 'applied')}
        {statHeaderGroup('Frekwencja', ATTENDANCE_COLUMNS, 'applied')}
        <span />
      </div>
    )
  }

  function renderRow(entry: MatchEntry, index: number, columns: ListColumns = LIST_COLUMNS.none) {
    const { match } = entry
    const competition = getCompetitionDisplay(match.competitionName)
    const competitionLabel = `${competition.label}${shouldShowMatchLevel(match.competitionName, match.levelName) ? ` / ${match.levelName}` : ''}`
    const details = [competitionLabel, match.venueCityName, columns.coach ? match.polandCoach : null].filter(Boolean).join(' · ')
    return (
      <SmartPrefetchLink
        key={match.id}
        href={matchHref(match)}
        aria-label={`Otwórz mecz ${match.homeTeamName} – ${match.awayTeamName}`}
        className={`kv-row grid min-h-[48px] items-center gap-x-3 py-1.5 pl-3 pr-4 ${match.resultType === 'WALKOVER' && columns.numberSlot ? 'opacity-70' : ''}`}
        style={{ gridTemplateColumns: rowGrid(columns) }}
      >
        <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]" data-tooltip-info="Pozycja na liście">{index + 1}</span>
        <span className="kv-chip inline-flex w-fit items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(match.date)}</span>
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-[15px] font-bold">{match.homeTeamName} – {match.awayTeamName}</span>
          <span className="block truncate text-[12px] text-[var(--kv-text-muted)]" data-tooltip={getCompetitionLevelTooltip(match.competitionName, match.levelName)}>
            {!columns.numberSlot ? null : entry.number !== null ? (
              <span className="font-semibold text-[var(--kv-text)]" data-tooltip-info="Numer meczu reprezentacji (od pierwszego w historii)">
                nr {formatNumber(entry.number)}
                {details ? ' · ' : ''}
              </span>
            ) : match.resultType === 'WALKOVER' ? (
              <span className="font-black text-sky-400" data-tooltip="Walkower — mecz nierozegrany, bez numeru">
                W{details ? <span className="font-normal text-[var(--kv-text-muted)]"> · </span> : null}
              </span>
            ) : null}
            {details}
          </span>
        </span>
        <span className="flex justify-center"><ScoreWithFlags match={match} /></span>
        {columns.goals ? (
          <StatCells
            columns={GOAL_COLUMNS}
            activeKey={sortKey}
            values={[entry.scored ?? '–', entry.conceded ?? '–', <DiffValue key="diff" value={entry.diff} />]}
          />
        ) : null}
        {columns.shootout ? <span className="flex justify-center"><ShootoutValue match={match} /></span> : null}
        {columns.attendance ? (
          <StatCells
            columns={ATTENDANCE_COLUMNS}
            activeKey={sortKey}
            values={[entry.attendance !== null ? formatNumber(entry.attendance) : '–']}
          />
        ) : null}
        <span aria-hidden />
      </SmartPrefetchLink>
    )
  }

  function renderGroup(group: MatchGroup) {
    const isOpen = openGroups.has(group.key)
    return (
      <details key={group.key} open={isOpen} className="group">
        <summary
          onClick={(event) => {
            event.preventDefault()
            toggleGroup(group.key)
          }}
          className="kv-bar grid min-h-[48px] cursor-pointer list-none items-center gap-x-3 rounded-none py-1.5 pl-3 pr-4 marker:content-none"
          style={{ gridTemplateColumns: GROUP_GRID }}
        >
          <span className="whitespace-nowrap pl-1 font-barlow text-[20px] font-bold tabular-nums">{group.label}</span>
          <span />
          <StatCells
            columns={BALANCE_COLUMNS}
            activeKey={sortKey}
            values={[group.matches, group.wins, group.draws, group.losses]}
          />
          <span />
          <StatCells
            columns={GOAL_COLUMNS}
            activeKey={sortKey}
            values={[group.scored, group.conceded, <DiffValue key="diff" value={group.scored - group.conceded} />]}
          />
          <StatCells
            columns={ATTENDANCE_COLUMNS}
            activeKey={sortKey}
            values={[group.attendanceAvg !== null ? formatNumber(group.attendanceAvg) : '–']}
          />
          <KvChevronCircle />
        </summary>
        {isOpen ? group.entries.map((entry, index) => renderRow(entry, index)) : null}
      </details>
    )
  }

  function renderList() {
    if (!data) {
      return <KvPanelMessage>{error ? `Nie udało się wczytać danych (${error}). Odśwież stronę.` : 'Wczytywanie meczów…'}</KvPanelMessage>
    }
    if (entries.length === 0) {
      return <KvPanelMessage>{ui.mode === 'upcoming' ? 'Brak zaplanowanych meczów.' : subset ? 'Brak takich meczów w zakresie filtrów.' : 'Brak meczów pasujących do filtrów.'}</KvPanelMessage>
    }
    const visible = entries.slice(0, visibleCount)
    return (
      <div className="kv-table-scroll">
        <div className="min-w-[56rem]">
          <div className="kv-table-clip rounded-xl">
            <div className="kv-sticky-head">{grouping === 'none' ? renderListHeader(entries, listColumns) : renderGroupHeader()}</div>
            <div className="overflow-hidden rounded-b-xl border-x border-b border-[var(--kv-bar-border)]">
              {grouping === 'none' ? visible.map((entry, index) => renderRow(entry, index, listColumns)) : groups.map((group) => renderGroup(group))}
            </div>
          </div>
          {grouping === 'none' ? (
            <KvShowMore remaining={entries.length - visible.length} onClick={() => setVisibleCount((count) => count + KV_PAGE_SIZE)} />
          ) : null}
        </div>
      </div>
    )
  }

  const tabs: KvTab<'matches'>[] = [{ key: 'matches', label: 'Mecze', icon: (cls) => <PitchIcon className={cls} /> }]

  return (
    <KvCardLayout
      title="Mecze reprezentacji Polski"
      shortTitle="Mecze"
      view={ui.mode === 'played' ? { label: MATCH_VIEW_LABELS[view], isDefault: view === 'none' } : undefined}
      activeFilters={activeFilterChips(filters, filterOptions, (patch) => update(patch), { q: ui.q, onClear: () => update({ q: '' }) })}
      modeLabel={ui.mode === 'upcoming' ? 'Najbliższe' : 'Rozegrane'}
      modeSwitch={
        <KvModeSwitch
          ariaLabel="Rozegrane / Najbliższe"
          active={ui.mode}
          onChange={(mode) => update({ mode, sort: null, dir: 'desc' }, true)}
          options={[
            { key: 'played', label: 'Rozegrane' },
            { key: 'upcoming', label: upcomingMatches.length ? `Najbliższe (${upcomingMatches.length})` : 'Najbliższe', title: 'Mecze zaplanowane' },
          ]}
        />
      }
      statsIcon={<GoalIcon className="h-9 w-9 shrink-0" />}
      stats={[
        { value: formatNumber(headerStats.totalMatches), label: 'Mecze', title: 'Rozegrane mecze (bez walkowerów)', filters: 'applied' },
        { value: `${headerStats.wins}-${headerStats.draws}-${headerStats.losses}`, label: 'Z-R-P', title: 'Zwycięstwa – remisy – porażki', filters: 'applied' },
        { value: `${headerStats.goalsScored}-${headerStats.goalsConceded}`, label: 'Bramki', title: 'Bramki zdobyte – stracone', filters: 'applied' },
      ]}
      sidebar={
        <>
          <KvFilterSearch value={ui.q} onChange={(q) => update({ q })} placeholder="Szukaj: rywal, miasto…" ariaLabel="Szukaj meczu" />
          <KvClearFiltersButton count={activeFilterCount} onClick={() => update({ ...EMPTY_MATCH_FILTERS, q: '' })} />
          <MatchFiltersPanel state={filters} options={filterOptions} onChange={(patch) => update(patch)} onVenueSelect={selectVenue} />
        </>
      }
      tabs={tabs}
      activeTab="matches"
      onTabChange={() => undefined}
      tabsAriaLabel="Zakładki karty meczów"
      activeFilterCount={activeFilterCount}
    >
      {/* Widok (grupowanie) tylko dla meczów rozegranych — zaplanowanych jest kilka, bez grup. */}
      {ui.mode === 'played' ? (
        <KvViewBar
          ariaLabel="Pokaż — lista meczów"
          active={view}
          onChange={(next) => update({ view: next })}
          options={[
            { key: 'none', label: 'Wszystkie' },
            { key: 'year', label: 'Wg lat' },
            { key: 'decade', label: 'Wg dekad' },
            { key: 'extra', label: 'Dogrywki' },
            { key: 'penalties', label: 'Po karnych' },
            { key: 'walkovers', label: 'Walkowery' },
          ]}
        />
      ) : null}
      {renderList()}
    </KvCardLayout>
  )
}
