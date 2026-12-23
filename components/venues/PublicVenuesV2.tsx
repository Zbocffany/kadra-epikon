'use client'

// Karta Miasta i stadiony (Kadra V2) na wspólnym szkielecie KvCardLayout.
// Przełącznik pod tytułem: Miasta / Stadiony (adres /cities albo /stadiums — oba punkty menu prowadzą tutaj).
// Zakładki: Mecze (gdzie grała Polska) dla obu trybów; Urodzeni (skąd pochodzą reprezentanci) tylko dla Miast.
// Widok: Wszystkie / Wg krajów (kraj z dnia meczu albo z dnia urodzenia).

import { Fragment, useEffect, useMemo, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import CountryFlag from '@/components/CountryFlag'
import { PersonIcon, PitchIcon } from '@/components/kadra-v2/KadraV2Icons'
import { KvChevronCircle, type KvStatsItem, type KvTab } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvCardLayout, KvModeSwitch, KvPanelMessage, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
import { activeFilterChips, KvClearFiltersButton, KvFilterSearch, MatchFiltersPanel, type VenueLevel } from '@/components/kadra-v2/KadraV2Filters'
import {
  KV_BALANCE_COLUMNS,
  KV_GOAL_COLUMNS,
  KvDiffValue,
  KvExpandedRows,
  KvPosition,
  KvScoreWithFlags,
  KvSortHeaderGroup,
  KvStatCells,
  KvStaticHeader,
  KvTable,
  type KvColumn,
  type KvSortDir,
} from '@/components/kadra-v2/KadraV2Table'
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
import { outcomeForSide, type PublicMatch } from '@/lib/public/matches/catalog'
import type { PublicPlayer } from '@/lib/public/players/players'
import { displayName, POLISH_COLLATOR } from '@/lib/public/people'
import { formatNumber, formatYearRange, normalizeText, pluralPl } from '@/lib/public/format'
import {
  buildVenueRows,
  groupVenuesByCountry,
  isVenueStatsMatch,
  type VenueFlag,
  type VenueKind,
  type VenuePart,
  type VenueRow,
  type VenueStats,
} from '@/lib/public/venues/venues'
import {
  buildBirthEntries,
  buildBirthplaceRows,
  groupBirthplacesByCountry,
  type BirthCity,
  type BirthplaceRow,
  type BirthplaceStats,
} from '@/lib/public/venues/birthplaces'

// ---------------------------------------------------------------------------
// Typy i stan w URL
// ---------------------------------------------------------------------------

type Mode = VenueKind
type Tab = 'matches' | 'births'
type View = 'all' | 'countries'
type SortKey = 'matches' | 'wins' | 'draws' | 'losses' | 'scored' | 'conceded' | 'diff' | 'attendance' | 'players' | 'appearances' | 'goals'
type SortSpec = { readonly keys: readonly SortKey[]; readonly key: SortKey }

const SORT_KEYS: readonly SortKey[] = ['matches', 'wins', 'draws', 'losses', 'scored', 'conceded', 'diff', 'attendance', 'players', 'appearances', 'goals']
const SORT_SPECS: Readonly<Record<Tab, SortSpec>> = {
  matches: { keys: ['matches', 'wins', 'draws', 'losses', 'scored', 'conceded', 'diff', 'attendance'], key: 'matches' },
  births: { keys: ['players', 'appearances', 'goals'], key: 'players' },
}

export const VENUES_PATH: Record<Mode, string> = { cities: '/cities', stadiums: '/stadiums' }

// Filtry meczów (comp, stage, from, to, venue, vcountry, vcity, vstadium) — wspólne dla kart V2.
type UiState = MatchFilterState & {
  mode: Mode
  tab: Tab
  view: View
  q: string
  sort: SortKey | null
  dir: KvSortDir
}

function parseUiState(search: string, mode: Mode): UiState {
  const params = new URLSearchParams(search)
  const rawSort = params.get('sort')
  return {
    ...readMatchFilters(params),
    mode,
    tab: mode === 'cities' && params.get('tab') === 'births' ? 'births' : 'matches',
    view: params.get('view') === 'countries' ? 'countries' : 'all',
    q: params.get('q') ?? '',
    sort: rawSort && (SORT_KEYS as readonly string[]).includes(rawSort) ? (rawSort as SortKey) : null,
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
  }
}

function buildSearch(state: UiState): string {
  const params = new URLSearchParams()
  if (state.mode === 'cities' && state.tab === 'births') params.set('tab', 'births')
  if (state.view !== 'all') params.set('view', state.view)
  if (state.q.trim()) params.set('q', state.q.trim())
  writeMatchFilters(params, state)
  if (state.sort) {
    params.set('sort', state.sort)
    params.set('dir', state.dir)
  }
  const search = params.toString()
  return search ? `?${search}` : ''
}

// ---------------------------------------------------------------------------
// Kolumny i wartości do sortowania
// ---------------------------------------------------------------------------

const ATTENDANCE_COLUMNS: KvColumn[] = [{ key: 'attendance', label: 'śr.', title: 'Średnia liczba widzów (z meczów z wpisaną frekwencją)', width: '5.75rem', filters: 'applied' }]
const BIRTH_COLUMNS: KvColumn[] = [
  { key: 'players', label: 'Piłkarze', title: 'Reprezentanci urodzeni w mieście (z co najmniej jednym występem)', width: '5.5rem', filters: 'applied' },
  { key: 'appearances', label: 'Występy', title: 'Występy w reprezentacji', width: '5.5rem', filters: 'applied' },
  { key: 'goals', label: 'Gole', title: 'Gole dla reprezentacji', width: '4.5rem', filters: 'applied' },
]

function venueValue(stats: VenueStats, key: SortKey): number | null {
  switch (key) {
    case 'wins': return stats.wins
    case 'draws': return stats.draws
    case 'losses': return stats.losses
    case 'scored': return stats.scored
    case 'conceded': return stats.conceded
    case 'diff': return stats.scored - stats.conceded
    case 'attendance': return stats.attendanceAvg
    default: return stats.matches
  }
}

function birthValue(stats: BirthplaceStats, key: SortKey): number {
  if (key === 'appearances') return stats.appearances
  if (key === 'goals') return stats.goals
  return stats.players
}

// Brak wartości (np. frekwencji) zawsze na końcu, niezależnie od kierunku.
function compareNullable(a: number | null, b: number | null, dir: KvSortDir): number {
  if (a === null && b === null) return 0
  if (a === null) return 1
  if (b === null) return -1
  return dir === 'asc' ? a - b : b - a
}

// Stadion znajduje się też po krótkiej i dawnej nazwie (103).
// Dymek stadionu: pełna nazwa z miastem, dawne nazwy z meczów na liście (z latami) i mecze na starym obiekcie.
function stadiumTooltip(row: VenueRow): string {
  const lines = [row.cityName ? `${row.name}, ${row.cityName}` : row.name]
  const former = row.history.filter((entry) => entry.name !== row.name)
  if (former.length > 0) {
    const list = former.map((entry) => `${entry.name} (${entry.note ? `${entry.note}, ` : ''}${formatYearRange(entry.fromYear, entry.toYear)})`)
    lines.push(`Dawne nazwy w meczach na liście: ${list.join(', ')}`)
  }
  for (const entry of row.history) {
    if (entry.name !== row.name || !entry.note) continue
    lines.push(`${entry.note.charAt(0).toUpperCase()}${entry.note.slice(1)} w meczach na liście: ${formatYearRange(entry.fromYear, entry.toYear)}`)
  }
  return lines.join('\n')
}

// Dopisek przy nazwie stadionu zamiast listy „w tym …” (nie mieściła się; decyzja 2026-12-23): „1 dawna nazwa”,
// „stary stadion” — pełna informacja w dymku.
function stadiumHistoryLabel(row: VenueRow): string | null {
  const count = row.formerNames.length
  const notes = [...new Set(row.history.filter((entry) => entry.name === row.name && entry.note).map((entry) => entry.note as string))]
  const labels = [count > 0 ? `${count} ${pluralPl(count, 'dawna nazwa', 'dawne nazwy', 'dawnych nazw')}` : null, ...notes]
    .filter((label): label is string => Boolean(label))
  return labels.length > 0 ? labels.join(' · ') : null
}

function venueMatchesQuery(row: VenueRow, query: string): boolean {
  if (!query) return true
  return [row.name, row.shortName, row.cityName ?? '', ...row.formerNames].some((name) => normalizeText(name).includes(query))
}

function sortVenueRows(rows: VenueRow[], key: SortKey, dir: KvSortDir): VenueRow[] {
  return rows.sort((a, b) =>
    compareNullable(venueValue(a.stats, key), venueValue(b.stats, key), dir)
    || b.stats.matches - a.stats.matches
    || POLISH_COLLATOR.compare(a.name, b.name)
  )
}

function sortBirthRows(rows: BirthplaceRow[], key: SortKey, dir: KvSortDir): BirthplaceRow[] {
  const factor = dir === 'desc' ? 1 : -1
  return rows.sort((a, b) =>
    factor * (birthValue(b.stats, key) - birthValue(a.stats, key))
    || b.stats.appearances - a.stats.appearances
    || POLISH_COLLATOR.compare(a.name, b.name)
  )
}

function placeWord(mode: Mode, count: number): string {
  return mode === 'cities' ? pluralPl(count, 'miasto', 'miasta', 'miast') : pluralPl(count, 'stadion', 'stadiony', 'stadionów')
}

function Flags({ flags, small = false }: { flags: readonly VenueFlag[]; small?: boolean }) {
  return (
    <>
      {flags.map((flag) => (
        <CountryFlag key={flag.name} fifaCode={flag.fifa} countryName={flag.name} glossy className={small ? 'h-[14px] w-[21px] shrink-0' : 'h-[16px] w-[24px] shrink-0'} />
      ))}
    </>
  )
}

// Mecze w danym miejscu (po rozwinięciu wiersza): od najnowszego; ramka wyniku z perspektywy Polski.
function PlaceMatchesList({ matches, mode }: { matches: readonly PublicMatch[]; mode: Mode }) {
  return (
    <>
      {[...matches].reverse().map((match) => {
        return (
          <SmartPrefetchLink
            key={match.id}
            href={`/matches/${match.id}`}
            className="kv-row grid grid-cols-[6.5rem_minmax(0,1fr)_10rem_minmax(0,9rem)_minmax(0,10rem)] items-center gap-3 py-2 pl-6 pr-4 text-[14px] max-lg:grid-cols-[6rem_minmax(0,1fr)_10rem]"
          >
            <span className="kv-chip inline-flex w-fit items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(match.date)}</span>
            <span className="truncate font-semibold">{match.homeTeamName} – {match.awayTeamName}</span>
            <span className="flex justify-center"><KvScoreWithFlags match={match} outcome={outcomeForSide(match, match.polandSide)} /></span>
            <span className="truncate text-[12px] font-semibold text-[var(--kv-text-muted)] max-lg:hidden" data-tooltip={matchCompetitionTooltip(match)}>
              {matchCompetitionLabel(match)}
            </span>
            <span className="truncate text-right text-[12px] text-[var(--kv-text-muted)] max-lg:hidden">
              {mode === 'cities' ? match.venueStadiumName ?? '' : match.venueCityName ?? ''}
            </span>
          </SmartPrefetchLink>
        )
      })}
    </>
  )
}

// Reprezentanci urodzeni w mieście (po rozwinięciu wiersza): od największej liczby występów.
function BirthPlayersList({ row, basePath }: { row: BirthplaceRow; basePath: string }) {
  return (
    <>
      {row.entries.map((entry) => (
        <SmartPrefetchLink
          key={entry.player.id}
          href={`${basePath}/${entry.player.id}`}
          className="kv-row grid grid-cols-[minmax(0,1fr)_6rem_6rem] items-center gap-3 py-2 pl-6 pr-4 text-[14px]"
        >
          <span className="truncate font-semibold">
            {displayName(entry.player)}
            {entry.player.death_date ? <span className="ml-1 font-black text-[var(--kv-text-subtle)]">†</span> : null}
          </span>
          <span className="text-right tabular-nums text-[var(--kv-text-muted)]">{formatNumber(entry.appearances)} {pluralPl(entry.appearances, 'występ', 'występy', 'występów')}</span>
          <span className="text-right tabular-nums text-[var(--kv-text-muted)]">{formatNumber(entry.goals)} {pluralPl(entry.goals, 'gol', 'gole', 'goli')}</span>
        </SmartPrefetchLink>
      ))}
    </>
  )
}

// ---------------------------------------------------------------------------
// Główny komponent
// ---------------------------------------------------------------------------

export type VenuesData = { matches: readonly PublicMatch[] }
export type BirthsData = { players: readonly PublicPlayer[]; cities: ReadonlyMap<string, BirthCity> }

const NO_MATCHES: readonly PublicMatch[] = []

export default function PublicVenuesV2({
  initialMode,
  data,
  error,
  births,
  birthsError,
  onBirthsNeeded,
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
  initialSearch: string
  basePath?: string
}) {
  const [ui, setUi] = useState<UiState>(() => parseUiState(initialSearch, initialMode))
  const [expandedKey, setExpandedKey] = useState<string | null>(null)
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set())
  const [visibleCount, setVisibleCount] = useState(KV_PAGE_SIZE)

  const isCities = ui.mode === 'cities'
  const activeTab: Tab = isCities ? ui.tab : 'matches'

  useEffect(() => {
    if (activeTab === 'births') onBirthsNeeded()
  }, [activeTab, onBirthsNeeded])

  useEffect(() => {
    const onPopState = () => {
      const mode: Mode = window.location.pathname.startsWith(VENUES_PATH.stadiums) ? 'stadiums' : 'cities'
      setUi(parseUiState(window.location.search, mode))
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

  // --- Sortowanie zakładki ---

  const defaultSortKey: SortKey = SORT_SPECS[activeTab].key
  const requestedSort: SortKey | null = ui.sort && SORT_SPECS[activeTab].keys.includes(ui.sort) ? ui.sort : null
  const sortKey: SortKey = requestedSort ?? defaultSortKey
  const sortDir: KvSortDir = requestedSort ? ui.dir : 'desc'

  // Dwa stany: nowa kolumna = od największej wartości, kolejne kliknięcia = odwrócenie. Stan domyślny nie trafia do URL.
  function changeSort(key: SortKey) {
    const nextDir: KvSortDir = sortKey !== key ? 'desc' : sortDir === 'desc' ? 'asc' : 'desc'
    if (key === defaultSortKey && nextDir === 'desc') update({ sort: null, dir: 'desc' })
    else update({ sort: key, dir: nextDir })
  }

  // --- Mecze: miejsca z meczów objętych filtrami ---

  const filteredMatches = useMemo(() => venueMatches.filter((match) => allowed[match.idx] === 1), [venueMatches, allowed])

  const venueRows = useMemo(() => {
    if (activeTab !== 'matches' || ui.view !== 'all') return []
    return sortVenueRows(buildVenueRows(filteredMatches, ui.mode).filter((row) => venueMatchesQuery(row, query)), sortKey, sortDir)
  }, [activeTab, ui.view, ui.mode, filteredMatches, query, sortKey, sortDir])

  const venueGroups = useMemo(() => {
    if (activeTab !== 'matches' || ui.view !== 'countries') return []
    return groupVenuesByCountry(filteredMatches, ui.mode)
      .map((group) => {
        const rows = sortVenueRows(group.rows.filter((row) => venueMatchesQuery(row, query)), sortKey, sortDir)
        return { ...group, rows, stats: query ? sumVenueStats(rows) : group.stats }
      })
      .filter((group) => group.rows.length > 0)
      .sort((a, b) =>
        compareNullable(venueValue(a.stats, sortKey), venueValue(b.stats, sortKey), sortDir)
        || POLISH_COLLATOR.compare(a.name, b.name)
      )
  }, [activeTab, ui.view, ui.mode, filteredMatches, query, sortKey, sortDir])

  // --- Urodzeni: miasta urodzenia reprezentantów (występy wg filtrów) ---

  const birthEntries = useMemo(() => {
    if (activeTab !== 'births' || !births) return []
    return buildBirthEntries(births.players, births.cities, allowed)
  }, [activeTab, births, allowed])

  const birthRows = useMemo(() => {
    if (activeTab !== 'births' || ui.view !== 'all') return []
    return sortBirthRows(buildBirthplaceRows(birthEntries).filter((row) => !query || normalizeText(row.name).includes(query)), sortKey, sortDir)
  }, [activeTab, ui.view, birthEntries, query, sortKey, sortDir])

  const birthGroups = useMemo(() => {
    if (activeTab !== 'births' || ui.view !== 'countries') return []
    return groupBirthplacesByCountry(birthEntries)
      .map((group) => {
        const rows = sortBirthRows(group.rows.filter((row) => !query || normalizeText(row.name).includes(query)), sortKey, sortDir)
        return { ...group, rows, stats: query ? sumBirthStats(rows) : group.stats }
      })
      .filter((group) => group.rows.length > 0)
      .sort((a, b) =>
        (birthValue(b.stats, sortKey) - birthValue(a.stats, sortKey)) * (sortDir === 'desc' ? 1 : -1)
        || POLISH_COLLATOR.compare(a.name, b.name)
      )
  }, [activeTab, ui.view, birthEntries, query, sortKey, sortDir])

  // --- Ramka statystyk ---

  const summary = useMemo(() => {
    if (activeTab === 'births') {
      const rows = ui.view === 'all' ? birthRows : birthGroups.flatMap((group) => group.rows)
      const countries = new Set<string>()
      let players = 0
      for (const row of rows) {
        players += row.stats.players
        for (const entry of row.entries) if (entry.country) countries.add(entry.country.name)
      }
      return { first: rows.length, second: countries.size, third: players }
    }
    const rows = ui.view === 'all' ? venueRows : venueGroups.flatMap((group) => group.rows)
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
    const placeCount = ui.view === 'all' ? rows.length : new Set(rows.map((row) => row.key)).size
    return { first: placeCount, second: isCities ? countries.size : cities.size, third: matchIds.size }
  }, [activeTab, ui.view, birthRows, birthGroups, venueRows, venueGroups, isCities])

  const activeFilterCount = countActiveMatchFilters(filters) + (ui.q.trim() ? 1 : 0)

  // -------------------------------------------------------------------------
  // Render: wspólne fragmenty
  // -------------------------------------------------------------------------

  function headerGroup(label: string, columns: KvColumn[]) {
    return <KvSortHeaderGroup label={label} columns={columns} activeKey={sortKey} dir={sortDir} onSort={(key) => changeSort(key as SortKey)} />
  }

  function toggleRow(key: string) {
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

  // wrap = false: rozwinięcie z własnymi podwierszami (części stadionu), każda lista meczów we własnym KvExpandedRows.
  function expandableRow(key: string, grid: string, cells: ReactNode, expanded: ReactNode, wrap = true) {
    const isExpanded = expandedKey === key
    return (
      <Fragment key={key}>
        <div
          role="button"
          tabIndex={0}
          aria-expanded={isExpanded}
          onClick={() => toggleRow(key)}
          onKeyDown={(event: KeyboardEvent) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              toggleRow(key)
            }
          }}
          className="kv-row grid min-h-[44px] cursor-pointer items-center gap-x-3 py-1.5 pl-3 pr-4"
          style={{ gridTemplateColumns: grid }}
        >
          {cells}
        </div>
        {isExpanded ? (wrap ? <KvExpandedRows>{expanded}</KvExpandedRows> : expanded) : null}
      </Fragment>
    )
  }

  function groupBar(key: string, grid: string, label: ReactNode, cells: ReactNode, content: ReactNode) {
    const isOpen = openGroups.has(key)
    return (
      <details key={key} open={isOpen} className="group">
        <summary
          onClick={(event) => {
            event.preventDefault()
            toggleGroup(key)
          }}
          className="kv-bar grid min-h-[48px] cursor-pointer list-none items-center gap-x-3 rounded-none py-1.5 pl-3 pr-4 marker:content-none"
          style={{ gridTemplateColumns: grid }}
        >
          <span />
          {label}
          {cells}
          <KvChevronCircle />
        </summary>
        {isOpen ? content : null}
      </details>
    )
  }

  function table(grid: string, minWidth: string, header: ReactNode, rows: ReactNode, remaining: number) {
    return (
      <KvTable gridTemplate={grid} minWidth={minWidth} header={header} remaining={remaining} onShowMore={() => setVisibleCount((count) => count + KV_PAGE_SIZE)}>
        {rows}
      </KvTable>
    )
  }

  // -------------------------------------------------------------------------
  // Render: zakładka Mecze
  // -------------------------------------------------------------------------

  // Lp | Miejsce | Okres | Bilans Polski | Bramki Polski | Frekwencja | (rozwijanie belek krajów)
  const venueGrid = '2.25rem minmax(14rem,1fr) 6rem auto auto auto 1.75rem'

  function venueCells(stats: VenueStats) {
    return (
      <>
        <span className="whitespace-nowrap text-center text-[15px] font-bold tabular-nums">{formatYearRange(stats.fromYear, stats.toYear)}</span>
        <KvStatCells columns={KV_BALANCE_COLUMNS} activeKey={sortKey} values={[stats.matches, stats.wins, stats.draws, stats.losses]} />
        <KvStatCells columns={KV_GOAL_COLUMNS} activeKey={sortKey} values={[stats.scored, stats.conceded, <KvDiffValue key="diff" value={stats.scored - stats.conceded} />]} />
        <KvStatCells columns={ATTENDANCE_COLUMNS} activeKey={sortKey} values={[stats.attendanceAvg !== null ? formatNumber(stats.attendanceAvg) : '–']} />
      </>
    )
  }

  function venueName(row: VenueRow) {
    return (
      <span className="flex min-w-0 items-center gap-2">
        {isCities ? (
          <SmartPrefetchLink href={`/cities/${row.key}`} onClick={(event) => event.stopPropagation()} className="truncate text-[16px] font-bold hover:text-[var(--kv-green-bright)]">
            {row.name}
          </SmartPrefetchLink>
        ) : (
          <span className="min-w-0 truncate leading-tight" data-tooltip={stadiumTooltip(row)}>
            {/* Krótka nazwa (103) na każdym ekranie — pełna ucinała miasto (decyzja 2026-12-23); pełna w dymku. */}
            <span className="text-[16px] font-bold">{row.shortName}</span>
            {row.cityName ? <span className="ml-1.5 text-[13px] font-semibold text-[var(--kv-text-muted)]">{row.cityName}</span> : null}
            {stadiumHistoryLabel(row) ? (
              <span className="ml-1.5 text-[13px] font-semibold text-[var(--kv-text-muted)]">· {stadiumHistoryLabel(row)}</span>
            ) : null}
          </span>
        )}
        <Flags flags={row.flags} small />
      </span>
    )
  }

  // Część stadionu (nazwa z dnia meczu, uwaga o obiekcie) — w tych samych kolumnach co wiersz, jak części kraju.
  function venuePartRow(part: VenuePart) {
    return (
      <div
        key={`part:${part.key}`}
        className="grid min-h-[40px] items-center gap-x-3 border-t border-[var(--kv-row-border)] py-1 pl-3 pr-4"
        style={{ gridTemplateColumns: venueGrid, backgroundColor: 'var(--kv-row-bg)', backgroundImage: 'linear-gradient(var(--kv-marked-shade), var(--kv-marked-shade))' }}
      >
        <span />
        <span className="min-w-0 truncate pl-5 leading-tight" data-tooltip={part.note ? `${part.name} — ${part.note}` : part.name}>
          <span className="text-[15px] font-bold">{part.shortName}</span>
          {part.note ? <span className="ml-1.5 text-[13px] font-semibold text-[var(--kv-text-muted)]">· {part.note}</span> : null}
        </span>
        {venueCells(part.stats)}
        <span aria-hidden />
      </div>
    )
  }

  // Rozwinięcie: przy kilku nazwach (albo starym i nowym obiekcie) — części od najnowszej, każda z meczami.
  function venueExpanded(row: VenueRow): ReactNode {
    if (row.parts.length <= 1) return <KvExpandedRows><PlaceMatchesList matches={row.matches} mode={ui.mode} /></KvExpandedRows>
    return [...row.parts].reverse().map((part) => (
      <Fragment key={part.key}>
        {venuePartRow(part)}
        <KvExpandedRows><PlaceMatchesList matches={part.matches} mode={ui.mode} /></KvExpandedRows>
      </Fragment>
    ))
  }

  function venueRow(row: VenueRow, index: number, keyPrefix: string) {
    return expandableRow(
      `${keyPrefix}:${row.key}`,
      venueGrid,
      <>
        <KvPosition index={index} />
        {venueName(row)}
        {venueCells(row.stats)}
        <span aria-hidden />
      </>,
      venueExpanded(row),
      false
    )
  }

  function renderMatchesTab() {
    const header = (
      <>
        <span />
        <span className="self-center text-[13px] font-semibold text-[var(--kv-text-muted)]">
          {ui.view === 'all'
            ? `${formatNumber(venueRows.length)} ${placeWord(ui.mode, venueRows.length)}`
            : `${formatNumber(venueGroups.length)} ${pluralPl(venueGroups.length, 'kraj', 'kraje', 'krajów')}`}
        </span>
        <KvStaticHeader label="Okres" title="Lata pierwszego i ostatniego meczu Polski w tym miejscu" filters="applied" />
        {headerGroup('Bilans Polski', KV_BALANCE_COLUMNS)}
        {headerGroup('Bramki Polski', KV_GOAL_COLUMNS)}
        {headerGroup('Frekwencja', ATTENDANCE_COLUMNS)}
        <span />
      </>
    )
    if (ui.view === 'countries') {
      if (venueGroups.length === 0) return <KvPanelMessage>Brak miejsc pasujących do filtrów.</KvPanelMessage>
      const rows = venueGroups.map((group) =>
        groupBar(
          `vg:${group.key}`,
          venueGrid,
          <span className="flex min-w-0 items-center gap-2">
            <CountryFlag fifaCode={group.fifa} countryName={group.name} glossy className="h-[18px] w-[27px] shrink-0" />
            <span className="truncate font-barlow text-[19px] font-bold">{group.name}</span>
            <span className="shrink-0 text-[13px] text-[var(--kv-text-muted)]">{formatNumber(group.rows.length)} {placeWord(ui.mode, group.rows.length)}</span>
          </span>,
          venueCells(group.stats),
          group.rows.map((row, index) => venueRow(row, index, `vg:${group.key}`))
        )
      )
      return table(venueGrid, '58rem', header, rows, 0)
    }
    if (venueRows.length === 0) return <KvPanelMessage>Brak miejsc pasujących do filtrów.</KvPanelMessage>
    const visible = venueRows.slice(0, visibleCount)
    return table(venueGrid, '58rem', header, visible.map((row, index) => venueRow(row, index, 'v')), venueRows.length - visible.length)
  }

  // -------------------------------------------------------------------------
  // Render: zakładka Urodzeni
  // -------------------------------------------------------------------------

  // Lp | Miasto | Reprezentanci (Piłkarze, Występy, Gole) | (rozwijanie belek krajów)
  const birthGrid = '2.25rem minmax(14rem,1fr) auto 1.75rem'

  function birthCells(stats: BirthplaceStats) {
    return <KvStatCells columns={BIRTH_COLUMNS} activeKey={sortKey} values={[stats.players, stats.appearances, stats.goals]} />
  }

  function birthRow(row: BirthplaceRow, index: number, keyPrefix: string) {
    return expandableRow(
      `${keyPrefix}:${row.key}`,
      birthGrid,
      <>
        <KvPosition index={index} />
        <span className="flex min-w-0 items-center gap-2">
          <SmartPrefetchLink href={`/cities/${row.key}`} onClick={(event) => event.stopPropagation()} className="truncate text-[16px] font-bold hover:text-[var(--kv-green-bright)]">
            {row.name}
          </SmartPrefetchLink>
          <Flags flags={row.flags} small />
        </span>
        {birthCells(row.stats)}
        <span aria-hidden />
      </>,
      <BirthPlayersList row={row} basePath={basePath} />
    )
  }

  function renderBirthsTab() {
    if (!births) {
      return <KvPanelMessage>{birthsError ? `Nie udało się wczytać danych (${birthsError}). Odśwież stronę.` : 'Wczytywanie miejsc urodzenia…'}</KvPanelMessage>
    }
    const header = (
      <>
        <span />
        <span className="self-center text-[13px] font-semibold text-[var(--kv-text-muted)]">
          {ui.view === 'all'
            ? `${formatNumber(birthRows.length)} ${placeWord('cities', birthRows.length)}`
            : `${formatNumber(birthGroups.length)} ${pluralPl(birthGroups.length, 'kraj', 'kraje', 'krajów')}`}
        </span>
        {headerGroup('Reprezentanci', BIRTH_COLUMNS)}
        <span />
      </>
    )
    if (ui.view === 'countries') {
      if (birthGroups.length === 0) return <KvPanelMessage>Brak miast pasujących do filtrów.</KvPanelMessage>
      const rows = birthGroups.map((group) =>
        groupBar(
          `bg:${group.key}`,
          birthGrid,
          <span className="flex min-w-0 items-center gap-2">
            <CountryFlag fifaCode={group.fifa} countryName={group.name} glossy className="h-[18px] w-[27px] shrink-0" />
            <span className="truncate font-barlow text-[19px] font-bold">{group.name}</span>
            <span className="shrink-0 text-[13px] text-[var(--kv-text-muted)]">{formatNumber(group.rows.length)} {placeWord('cities', group.rows.length)}</span>
          </span>,
          birthCells(group.stats),
          group.rows.map((row, index) => birthRow(row, index, `bg:${group.key}`))
        )
      )
      return table(birthGrid, '40rem', header, rows, 0)
    }
    if (birthRows.length === 0) return <KvPanelMessage>Brak miast pasujących do filtrów.</KvPanelMessage>
    const visible = birthRows.slice(0, visibleCount)
    return table(birthGrid, '40rem', header, visible.map((row, index) => birthRow(row, index, 'b')), birthRows.length - visible.length)
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  const tabs: KvTab<Tab>[] = isCities
    ? [
        { key: 'matches', label: 'Mecze', icon: (cls) => <PitchIcon className={cls} /> },
        { key: 'births', label: 'Urodzeni', icon: (cls) => <PersonIcon className={cls} /> },
      ]
    : [{ key: 'matches', label: 'Mecze', icon: (cls) => <PitchIcon className={cls} /> }]

  const stats: [KvStatsItem, KvStatsItem, KvStatsItem] =
    activeTab === 'births'
      ? [
          { value: formatNumber(summary.first), label: 'Miasta', title: 'Miasta urodzenia reprezentantów na liście', filters: 'applied' },
          { value: formatNumber(summary.second), label: 'Kraje', title: 'Kraje urodzenia (z dnia urodzenia)', filters: 'applied' },
          { value: formatNumber(summary.third), label: 'Piłkarze', title: 'Reprezentanci z co najmniej jednym występem', filters: 'applied' },
        ]
      : isCities
        ? [
            { value: formatNumber(summary.first), label: 'Miasta', title: 'Miasta, w których grała Polska', filters: 'applied' },
            { value: formatNumber(summary.second), label: 'Kraje', title: 'Kraje rozegrania meczów (z dnia meczu)', filters: 'applied' },
            { value: formatNumber(summary.third), label: 'Mecze', title: 'Rozegrane mecze na liście (bez walkowerów)', filters: 'applied' },
          ]
        : [
            { value: formatNumber(summary.first), label: 'Stadiony', title: 'Stadiony, na których grała Polska', filters: 'applied' },
            { value: formatNumber(summary.second), label: 'Miasta', title: 'Miasta tych stadionów', filters: 'applied' },
            { value: formatNumber(summary.third), label: 'Mecze', title: 'Rozegrane mecze na liście (bez walkowerów)', filters: 'applied' },
          ]

  return (
    <KvCardLayout
      title="Miasta i stadiony"
      shortTitle="Miasta i stadiony"
      view={{ label: ui.view === 'countries' ? 'Wg krajów' : 'Wszystkie', isDefault: ui.view !== 'countries' }}
      activeFilters={activeFilterChips(filters, filterOptions, (patch) => update(patch), { q: ui.q, onClear: () => update({ q: '' }) })}
      modeLabel={ui.mode === 'stadiums' ? 'Stadiony' : 'Miasta'}
      modeSwitch={
        <KvModeSwitch
          ariaLabel="Miasta / Stadiony"
          active={ui.mode}
          onChange={(mode) => {
            setExpandedKey(null)
            setOpenGroups(new Set())
            update({ mode, tab: mode === 'stadiums' ? 'matches' : ui.tab, sort: null, dir: 'desc' }, true)
          }}
          options={[
            { key: 'cities', label: 'Miasta' },
            { key: 'stadiums', label: 'Stadiony' },
          ]}
        />
      }
      statsIcon={<PitchIcon className="h-9 w-9 shrink-0 text-[var(--kv-icon)]" />}
      stats={stats}
      sidebar={
        <>
          <KvFilterSearch value={ui.q} onChange={(q) => update({ q })} placeholder={isCities ? 'Szukaj: miasto…' : 'Szukaj: stadion, miasto…'} ariaLabel="Szukaj miejsca" />
          <KvClearFiltersButton count={activeFilterCount} onClick={() => update({ ...EMPTY_MATCH_FILTERS, q: '' })} />
          <MatchFiltersPanel state={filters} options={filterOptions} onChange={(patch) => update(patch)} onVenueSelect={selectVenue} />
        </>
      }
      tabs={tabs}
      activeTab={activeTab}
      tabsAriaLabel="Zakładki karty miast i stadionów"
      activeFilterCount={activeFilterCount}
      onTabChange={(tab) => {
        setExpandedKey(null)
        setOpenGroups(new Set())
        update({ tab, sort: null, dir: 'desc' }, true)
      }}
    >
      <KvViewBar
        ariaLabel="Pokaż — lista miejsc"
        active={ui.view}
        onChange={(view) => {
          setExpandedKey(null)
          update({ view })
        }}
        options={[
          { key: 'all', label: 'Wszystkie' },
          { key: 'countries', label: 'Wg krajów' },
        ]}
      />
      {!data ? (
        <KvPanelMessage>{error ? `Nie udało się wczytać danych (${error}). Odśwież stronę.` : 'Wczytywanie miejsc…'}</KvPanelMessage>
      ) : activeTab === 'births' ? (
        renderBirthsTab()
      ) : (
        renderMatchesTab()
      )}
    </KvCardLayout>
  )
}

// Sumy wierszy po wyszukiwaniu (belka kraju pokazuje wtedy tylko znalezione miejsca).
function sumVenueStats(rows: readonly VenueRow[]): VenueStats {
  const matches = rows.flatMap((row) => row.matches)
  const stats = rows.reduce(
    (acc, row) => ({
      ...acc,
      matches: acc.matches + row.stats.matches,
      wins: acc.wins + row.stats.wins,
      draws: acc.draws + row.stats.draws,
      losses: acc.losses + row.stats.losses,
      scored: acc.scored + row.stats.scored,
      conceded: acc.conceded + row.stats.conceded,
    }),
    { matches: 0, wins: 0, draws: 0, losses: 0, scored: 0, conceded: 0, attendanceAvg: null as number | null, fromYear: 0, toYear: 0 }
  )
  const attendance = matches.filter((match) => match.attendance !== null).map((match) => match.attendance as number)
  return {
    ...stats,
    attendanceAvg: attendance.length ? Math.round(attendance.reduce((sum, value) => sum + value, 0) / attendance.length) : null,
    fromYear: Math.min(...rows.map((row) => row.stats.fromYear)),
    toYear: Math.max(...rows.map((row) => row.stats.toYear)),
  }
}

function sumBirthStats(rows: readonly BirthplaceRow[]): BirthplaceStats {
  return rows.reduce((acc, row) => ({ players: acc.players + row.stats.players, appearances: acc.appearances + row.stats.appearances, goals: acc.goals + row.stats.goals }), { players: 0, appearances: 0, goals: 0 })
}
