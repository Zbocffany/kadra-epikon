'use client'

// Karta Trenerzy (Kadra V2) na wspólnym szkielecie KvCardLayout — układ jak Piłkarze i Mecze.
// Polska: zakładki Ogólne (bilans, numer trenera), Chronologia (kadencje i zastępstwa) i Wiek.
// Rywale: Ogólne (bilans przeciw Polsce, okres meczów) i Wiek.
// Zasady liczenia (wspólne prowadzenie, zastępstwa, numer) — lib/public/coaches.

import { Fragment, useEffect, useMemo, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import CountryFlag from '@/components/CountryFlag'
import ClockIcon from '@/components/icons/ClockIcon'
import { CalendarIcon, PeopleIcon, PersonIcon, PitchIcon } from '@/components/kadra-v2/KadraV2Icons'
import { type KvTab } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvCardLayout, KvModeSwitch, KvPanelMessage } from '@/components/kadra-v2/KadraV2Layout'
import {
  KV_BALANCE_COLUMNS,
  KV_GOAL_COLUMNS,
  KvBadge,
  KvDiffValue,
  KvExpandedRows,
  KvPosition,
  KvScoreWithFlags,
  KvSortButton,
  KvSortHeaderGroup,
  KvStatCells,
  KvStaticHeader,
  KvTable,
  type KvColumn,
} from '@/components/kadra-v2/KadraV2Table'
import type { KvFilterDependence } from '@/components/kadra-v2/KadraV2Tooltip'
import { FILTER_SELECT_CLASS, FilterSection, MatchFiltersPanel, type VenueLevel } from '@/components/kadra-v2/KadraV2Filters'
import { formatDate, getCompetitionDisplay, getCompetitionLevelTooltip, shouldShowMatchLevel } from '@/lib/matches/display'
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
import { teamFifaOfSide, teamNameOfSide, type PublicMatch } from '@/lib/public/matches/catalog'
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
import { ageOn, displayName, formatAge, POLISH_COLLATOR, type PersonAge } from '@/lib/public/people'
import { formatNumber, formatYearRange, normalizeText, pluralPl } from '@/lib/public/format'

// ---------------------------------------------------------------------------
// Typy i stan w URL
// ---------------------------------------------------------------------------

type Mode = CoachesMode
type Tab = 'general' | 'chronology' | 'age'
type SortDir = 'asc' | 'desc'

type SortKey =
  | 'number' | 'matches' | 'wins' | 'draws' | 'losses' | 'scored' | 'conceded' | 'diff' | 'ppm'
  | 'start' | 'days'
  | 'birth' | 'age' | 'span' | 'last'

const SORT_KEYS: readonly SortKey[] = ['number', 'matches', 'wins', 'draws', 'losses', 'scored', 'conceded', 'diff', 'ppm', 'start', 'days', 'birth', 'age', 'span', 'last']
const BALANCE_KEYS: readonly SortKey[] = ['matches', 'wins', 'draws', 'losses', 'scored', 'conceded', 'diff', 'ppm']

// Sortowanie dostępne na zakładce i stan domyślny (nie trafia do URL).
type SortSpec = { readonly keys: readonly SortKey[]; readonly key: SortKey; readonly dir: SortDir }

const CHRONOLOGY_SORT: SortSpec = { keys: ['start', 'days'], key: 'start', dir: 'desc' }
const SORT_SPECS: Readonly<Record<Mode, Readonly<Record<Tab, SortSpec>>>> = {
  poland: {
    general: { keys: ['number', ...BALANCE_KEYS], key: 'number', dir: 'desc' },
    chronology: CHRONOLOGY_SORT,
    age: { keys: ['number', 'birth', 'age'], key: 'age', dir: 'asc' },
  },
  rivals: {
    general: { keys: BALANCE_KEYS, key: 'matches', dir: 'desc' },
    chronology: CHRONOLOGY_SORT,
    age: { keys: ['last', 'age', 'matches', 'span'], key: 'age', dir: 'asc' },
  },
}

function sortSpecOf(mode: Mode, tab: Tab): SortSpec {
  return SORT_SPECS[mode][tab]
}

// Pierwsze kliknięcie: wiek od najmłodszego, data urodzenia od najpóźniejszej (też najmłodsi), reszta od największej wartości.
function firstDirOf(key: SortKey): SortDir {
  return key === 'age' ? 'asc' : 'desc'
}

// Filtry meczów (comp, stage, from, to, venue, vcountry, vcity, vstadium, team) — wspólne dla kart V2.
type UiState = MatchFilterState & {
  mode: Mode
  tab: Tab
  q: string
  sort: SortKey | null
  dir: SortDir
}

function parseUiState(search: string): UiState {
  const params = new URLSearchParams(search)
  const mode: Mode = params.get('coachMode') === 'rivals' ? 'rivals' : 'poland'
  const rawTab = params.get('tab')
  // Dawne adresy: view=tenure = lista kadencji (dziś zakładka Chronologia).
  const tab: Tab = rawTab === 'age'
    ? 'age'
    : mode === 'poland' && (rawTab === 'chronology' || params.get('view') === 'tenure') ? 'chronology' : 'general'
  // Dawne adresy (wiek w dwóch kolumnach): ageFirst = Wiek ▲ (najmłodsi), ageLast = Wiek ▼ (najstarsi).
  const urlSort = params.get('sort')
  const legacyDir: SortDir | null = urlSort === 'ageFirst' ? 'asc' : urlSort === 'ageLast' ? 'desc' : null
  const rawSort = legacyDir ? 'age' : urlSort
  return {
    ...readMatchFilters(params, { allowTeam: mode === 'rivals' }),
    mode,
    tab,
    q: params.get('q') ?? '',
    sort: rawSort && (SORT_KEYS as readonly string[]).includes(rawSort) ? (rawSort as SortKey) : null,
    dir: legacyDir ?? (params.get('dir') === 'asc' ? 'asc' : params.get('dir') === 'desc' ? 'desc' : sortSpecOf(mode, tab).dir),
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
  const search = params.toString()
  return search ? `?${search}` : ''
}

// ---------------------------------------------------------------------------
// Formatowanie
// ---------------------------------------------------------------------------

function formatPointsPerMatch(value: number | null): string {
  return value === null ? '–' : value.toFixed(2).replace('.', ',')
}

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

// ---------------------------------------------------------------------------
// Kolumny (stałe szerokości: kreski w nagłówku i w wierszach stoją w tych samych miejscach)
// ---------------------------------------------------------------------------

const POINTS_COLUMNS: KvColumn[] = [
  { key: 'ppm', label: 'na mecz', title: 'Średnia punktów na mecz (3 za zwycięstwo, 1 za remis)', width: '4.25rem', filters: 'applied' },
]
// Chronologia: bilans kadencji bez sortowania (węższy).
const TENURE_BALANCE_COLUMNS: KvColumn[] = [
  { key: 'm', label: 'M', title: 'Mecze kadencji', width: '3rem', sortable: false, filters: 'ignored' },
  { key: 'w', label: 'Z', title: 'Zwycięstwa', width: '2.25rem', tone: 'win', sortable: false, filters: 'ignored' },
  { key: 'd', label: 'R', title: 'Remisy', width: '2.25rem', tone: 'draw', sortable: false, filters: 'ignored' },
  { key: 'l', label: 'P', title: 'Porażki', width: '2.25rem', tone: 'loss', sortable: false, filters: 'ignored' },
]
// Wiek (wg filtrów): Polska — debiut i koniec, Rywale — pierwszy i ostatni mecz przeciw Polsce.
const AGE_TITLE = 'Wiek trenera w meczu obok. ▲ od najmłodszego — wiek w pierwszym meczu; ▼ od najstarszego — wiek w ostatnim meczu'

function ageColumns(which: 'first' | 'last'): KvColumn[] {
  return [{ key: 'age', label: which === 'first' ? 'w 1. meczu' : 'w ost. meczu', title: AGE_TITLE, width: '8rem', filters: 'applied' }]
}

// Rywale: mecze przeciw Polsce i czas od pierwszego do ostatniego z nich (niezależnie od prowadzonej reprezentacji).
const RIVAL_COUNT_COLUMNS: KvColumn[] = [
  { key: 'matches', label: 'Mecze', title: 'Mecze przeciw Polsce', width: '4rem', filters: 'applied' },
  { key: 'span', label: 'Rozpiętość', title: 'Czas od pierwszego do ostatniego meczu przeciw Polsce (przy jednym meczu: brak)', width: '8rem', filters: 'applied' },
]

// Mecz, w którym trener miał pokazany wiek: rok + wynik z flagami (pełna data i drużyny w dymku).
function AgeMatch({ row }: { row: CoachRow }) {
  return (
    <span className="flex items-center justify-end gap-2" data-tooltip={matchLabel(row)}>
      <span className="text-[13px] font-semibold tabular-nums text-[var(--kv-text-muted)]">{row.match.year}</span>
      <KvScoreWithFlags match={row.match} outcome={row.outcome} />
    </span>
  )
}

// Rozpiętość: poniżej roku same dni ("40 dni"), dalej lata i dni.
function formatSpan(span: PersonAge): string {
  return span.years > 0 ? formatAge(span) : `${span.days} ${span.days === 1 ? 'dzień' : 'dni'}`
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

function CoachName({
  coach,
  basePath,
  flags,
  children,
  birthDateShown = false,
}: {
  coach: PublicCoach
  basePath: string
  flags: Array<{ name: string; fifa: string | null }>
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
        className="truncate text-[16px] font-bold hover:text-[var(--kv-green-bright)]"
      >
        {displayName(coach)}
        {coach.death_date ? <span className="ml-1 font-black text-[var(--kv-text-subtle)]">†</span> : null}
      </SmartPrefetchLink>
      {flags.map((flag) => (
        <CountryFlag key={flag.name} fifaCode={flag.fifa} countryName={flag.name} glossy className="h-[14px] w-[21px] shrink-0" />
      ))}
      {children}
    </span>
  )
}

// Mecze trenera (po rozwinięciu wiersza): od najnowszego.
function CoachMatchesList({ rows, substitutedByMatch }: { rows: readonly CoachRow[]; substitutedByMatch: ReadonlyMap<number, CoachPartner> }) {
  if (rows.length === 0) {
    return <div className="kv-row px-6 py-4 text-[14px] text-[var(--kv-text-muted)]">Brak meczów pasujących do filtrów.</div>
  }
  return (
    <>
      {[...rows].reverse().map((row) => {
        const { match } = row
        const competition = getCompetitionDisplay(match.competitionName)
        const showLevel = shouldShowMatchLevel(match.competitionName, match.levelName)
        const substitutedFor = row.isSubstitute && row.isPoland ? substitutedByMatch.get(match.idx) : undefined
        const notes = [
          row.isSubstitute ? `w zastępstwie${substitutedFor ? ` za: ${substitutedFor.name}` : ''}` : null,
          row.partners.length > 0 ? `wspólnie z: ${row.partners.map((partner) => partner.name).join(', ')}` : null,
        ].filter(Boolean).join(' · ')
        return (
          <SmartPrefetchLink
            key={match.id}
            href={`/matches/${match.id}`}
            className="kv-row grid grid-cols-[6.5rem_minmax(0,1fr)_10rem_minmax(0,9rem)_minmax(0,13rem)] items-center gap-3 py-2 pl-6 pr-4 text-[14px] max-lg:grid-cols-[6rem_minmax(0,1fr)_10rem]"
          >
            <span className="kv-chip inline-flex w-fit items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(match.date)}</span>
            <span className="truncate font-semibold">{match.homeTeamName} – {match.awayTeamName}</span>
            <span className="flex justify-center"><KvScoreWithFlags match={row.match} outcome={row.outcome} /></span>
            <span
              className="truncate text-[12px] font-semibold text-[var(--kv-text-muted)] max-lg:hidden"
              data-tooltip={getCompetitionLevelTooltip(match.competitionName, match.levelName)}
            >
              {competition.label}{showLevel ? ` / ${match.levelName}` : ''}
            </span>
            <span className="truncate text-right text-[12px] text-[var(--kv-text-muted)] max-lg:hidden" data-tooltip={notes || undefined}>{notes}</span>
          </SmartPrefetchLink>
        )
      })}
    </>
  )
}

// Rozwinięta lista meczów trenera (wspólna ramka KvExpandedRows).
function ExpandedMatches({ rows, substitutedByMatch }: { rows: readonly CoachRow[]; substitutedByMatch: ReadonlyMap<number, CoachPartner> }) {
  return (
    <KvExpandedRows>
      <CoachMatchesList rows={rows} substitutedByMatch={substitutedByMatch} />
    </KvExpandedRows>
  )
}

// ---------------------------------------------------------------------------
// Wiersze list
// ---------------------------------------------------------------------------

// Trener na liście Ogólne / Wiek — wszystko liczone z meczów objętych filtrami (poza numerem trenera).
type CoachEntry = {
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
}

type TenureEntry = CoachTenure & { stats: CoachStats }

// Wiek: ▲ według wieku w pierwszym meczu (najmłodsi), ▼ według wieku w ostatnim meczu (najstarsi).
function entryValue(entry: CoachEntry, key: SortKey, dir: SortDir): number | null {
  switch (key) {
    case 'number': return entry.number
    case 'matches': return entry.stats.matches
    case 'wins': return entry.stats.wins
    case 'draws': return entry.stats.draws
    case 'losses': return entry.stats.losses
    case 'scored': return entry.stats.scored
    case 'conceded': return entry.stats.conceded
    case 'diff': return entry.stats.scored - entry.stats.conceded
    case 'ppm': return entry.stats.pointsPerMatch
    case 'birth': return entry.coach.birth_date ? Number(entry.coach.birth_date.replace(/-/g, '')) : null
    case 'age': return (dir === 'asc' ? entry.ageFirst : entry.ageLast)?.totalDays ?? null
    case 'span': return entry.span?.totalDays ?? null
    case 'last': return Number(entry.last.match.date.replace(/-/g, ''))
    default: return null
  }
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

function nationalitySummary(coaches: Iterable<PublicCoach>): { total: number; polish: number; foreign: number } {
  const seen = new Set<string>()
  let polish = 0
  for (const coach of coaches) {
    if (seen.has(coach.id)) continue
    seen.add(coach.id)
    if (coach.isPolish) polish += 1
  }
  return { total: seen.size, polish, foreign: seen.size - polish }
}

// ---------------------------------------------------------------------------
// Główny komponent
// ---------------------------------------------------------------------------

export type CoachesData = { coaches: readonly PublicCoach[]; matches: readonly PublicMatch[] }

const NO_COACHES: readonly PublicCoach[] = []
const NO_MATCHES: readonly PublicMatch[] = []

export default function PublicCoachesV2({
  data,
  error,
  initialSearch,
  basePath = '/people',
}: {
  data: CoachesData | null
  error: string | null
  initialSearch: string
  basePath?: string
}) {
  const [ui, setUi] = useState<UiState>(() => parseUiState(initialSearch))
  const [expandedKey, setExpandedKey] = useState<string | null>(null)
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
  const activeTab: Tab = !isPoland && ui.tab === 'chronology' ? 'general' : ui.tab

  const { comp, stage, from, to, venue, vcountry, vcity, vstadium, team } = ui
  const filters = useMemo<MatchFilterState>(
    () => ({ comp, stage, from, to, venue, vcountry, vcity, vstadium, team }),
    [comp, stage, from, to, venue, vcountry, vcity, vstadium, team]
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
  const substitutedFor = (rows: readonly CoachRow[]) =>
    uniqueNames(rows.filter((row) => row.isSubstitute && row.isPoland).map((row) => substitutedByMatch.get(row.match.idx)))

  const query = normalizeText(ui.q.trim())

  // --- Sortowanie zakładki ---

  const defaultSortKey: SortKey = SORT_SPECS[ui.mode][activeTab].key
  const defaultSortDir: SortDir = SORT_SPECS[ui.mode][activeTab].dir
  const requestedSort: SortKey | null = ui.sort && SORT_SPECS[ui.mode][activeTab].keys.includes(ui.sort) ? ui.sort : null
  const sortKey: SortKey = requestedSort ?? defaultSortKey
  const sortDir: SortDir = requestedSort ? ui.dir : defaultSortDir

  // Dwa stany: nowa kolumna = jej pierwszy kierunek, kolejne kliknięcia = odwrócenie. Stan domyślny nie trafia do URL.
  function changeSort(key: SortKey) {
    const nextDir: SortDir = sortKey !== key ? firstDirOf(key) : sortDir === 'desc' ? 'asc' : 'desc'
    if (key === defaultSortKey && nextDir === defaultSortDir) update({ sort: null, dir: defaultSortDir })
    else update({ sort: key, dir: nextDir })
  }

  // --- Ogólne i Wiek: trenerzy z co najmniej jednym meczem w zakresie filtrów ---

  const entries = useMemo<CoachEntry[]>(() => {
    if (activeTab === 'chronology') return []
    const list: CoachEntry[] = []
    for (const { coach, modeRows } of modeCoaches) {
      if (!matchesQuery(coach, query)) continue
      const filteredRows = modeRows.filter((row) => allowed[row.match.idx] === 1)
      if (filteredRows.length === 0) continue
      const first = filteredRows[0]
      const last = filteredRows[filteredRows.length - 1]
      list.push({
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
      })
    }
    return list.sort((a, b) =>
      compareNullable(entryValue(a, sortKey, sortDir), entryValue(b, sortKey, sortDir), sortDir)
      || b.stats.matches - a.stats.matches
      || POLISH_COLLATOR.compare(displayName(a.coach), displayName(b.coach))
    )
  }, [activeTab, modeCoaches, allowed, numbers, ui.mode, query, sortKey, sortDir])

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

  // --- Ramka statystyk: trenerzy na liście, w tym Polacy (kraj reprezentowany) i zagraniczni ---

  const summary = useMemo(
    () => nationalitySummary(activeTab === 'chronology' ? tenureEntries.map((entry) => entry.coach) : entries.map((entry) => entry.coach)),
    [activeTab, entries, tenureEntries]
  )

  const activeFilterCount = countActiveMatchFilters(filters) + (ui.q.trim() ? 1 : 0)

  // -------------------------------------------------------------------------
  // Render: nagłówki i wspólne fragmenty
  // -------------------------------------------------------------------------

  function headerGroup(label: string, columns: KvColumn[]) {
    return <KvSortHeaderGroup label={label} columns={columns} activeKey={sortKey} dir={sortDir} onSort={(key) => changeSort(key as SortKey)} />
  }

  function textSortButton(key: SortKey, label: string, title: string, className = '', filters?: KvFilterDependence) {
    return <KvSortButton label={label} title={title} active={sortKey === key} dir={sortDir} onClick={() => changeSort(key)} className={className} filters={filters} />
  }

  function staticHeader(label: string, title: string, className = 'text-center', filters?: KvFilterDependence) {
    return <KvStaticHeader label={label} title={title} className={className} filters={filters} />
  }

  function countLabel(count: number) {
    return (
      <span className="self-center text-[13px] font-semibold text-[var(--kv-text-muted)]">
        {formatNumber(count)} {pluralPl(count, 'trener', 'trenerów', 'trenerów')}
      </span>
    )
  }

  function toggle(key: string) {
    setExpandedKey((current) => (current === key ? null : key))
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

  function renderCoachCell(entry: CoachEntry, extra?: ReactNode, birthDateShown = false) {
    return (
      <CoachName coach={entry.coach} basePath={basePath} flags={entry.flags} birthDateShown={birthDateShown}>
        <CoachBadges rows={entry.filteredRows} substitutedFor={substitutedFor(entry.filteredRows)} />
        {extra}
      </CoachName>
    )
  }

  function renderTable(gridTemplate: string, minWidth: string, header: ReactNode, rows: ReactNode, remaining: number) {
    return (
      <KvTable gridTemplate={gridTemplate} minWidth={minWidth} header={header} remaining={remaining} onShowMore={() => setVisibleCount((count) => count + KV_PAGE_SIZE)}>
        {rows}
      </KvTable>
    )
  }

  function renderEntryRow(key: string, gridTemplate: string, cells: ReactNode, expandedRows: readonly CoachRow[]) {
    return (
      <Fragment key={key}>
        <div {...expandableRowProps(key)} className="kv-row grid min-h-[44px] cursor-pointer items-center gap-x-3 py-1.5 pl-3 pr-4" style={{ gridTemplateColumns: gridTemplate }}>
          {cells}
        </div>
        {expandedKey === key ? <ExpandedMatches rows={expandedRows} substitutedByMatch={substitutedByMatch} /> : null}
      </Fragment>
    )
  }

  const positionCell = (index: number) => <KvPosition index={index} />

  // -------------------------------------------------------------------------
  // Render: Ogólne
  // -------------------------------------------------------------------------

  function renderGeneral() {
    if (entries.length === 0) return <KvPanelMessage>Brak trenerów pasujących do filtrów.</KvPanelMessage>
    // Polska: Lp | Nr | Trener | Bilans | Bramki | Punkty; Rywale: Lp | Trener | Okres | Bilans | Bramki | Punkty.
    const grid = isPoland
      ? '2.25rem 2.75rem minmax(13rem,1fr) auto auto auto'
      : '2.25rem minmax(13rem,1fr) 6rem auto auto auto'
    const visible = entries.slice(0, visibleCount)
    const header = (
      <>
        <span />
        {isPoland ? textSortButton('number', 'Nr', 'Numer trenera w historii reprezentacji (kolejność pierwszej kadencji)', 'justify-self-center', 'ignored') : null}
        {countLabel(entries.length)}
        {isPoland ? null : staticHeader('Okres', 'Lata pierwszego i ostatniego meczu przeciw Polsce', 'text-center', 'applied')}
        {headerGroup('Bilans', KV_BALANCE_COLUMNS)}
        {headerGroup('Bramki', KV_GOAL_COLUMNS)}
        {headerGroup('Punkty', POINTS_COLUMNS)}
      </>
    )
    const rows = visible.map((entry, index) => {
      const { stats } = entry
      return renderEntryRow(
        `g:${entry.coach.id}`,
        grid,
        <>
          {positionCell(index)}
          {isPoland ? renderNumber(entry) : null}
          {renderCoachCell(entry)}
          {isPoland ? null : (
            <span
              className="whitespace-nowrap text-center text-[15px] font-bold tabular-nums"
              data-tooltip={datesLabel(entry.first, entry.last)}
            >
              {formatYearRange(entry.first.match.year, entry.last.match.year)}
            </span>
          )}
          <KvStatCells columns={KV_BALANCE_COLUMNS} activeKey={sortKey} values={[stats.matches, stats.wins, stats.draws, stats.losses]} />
          <KvStatCells columns={KV_GOAL_COLUMNS} activeKey={sortKey} values={[stats.scored, stats.conceded, <KvDiffValue key="diff" value={stats.scored - stats.conceded} />]} />
          <KvStatCells columns={POINTS_COLUMNS} activeKey={sortKey} values={[formatPointsPerMatch(stats.pointsPerMatch)]} />
        </>,
        entry.filteredRows
      )
    })
    return renderTable(grid, isPoland ? '48rem' : '58rem', header, rows, entries.length - visible.length)
  }

  // -------------------------------------------------------------------------
  // Render: Wiek (wg filtrów)
  // -------------------------------------------------------------------------

  function renderAge() {
    if (entries.length === 0) return <KvPanelMessage>Brak trenerów pasujących do filtrów.</KvPanelMessage>
    // Wiek w pierwszym meczu przy ▲ (najmłodsi), w ostatnim przy ▼ i przy sortowaniu po innych kolumnach.
    const which: 'first' | 'last' = sortKey === 'age' && sortDir === 'asc' ? 'first' : 'last'
    const columns = ageColumns(which)
    // Polska: Lp | Nr | Trener | Urodzony | Wiek | Mecz
    // Rywale: Lp | Ostatni (rok) | Trener (+ data urodzenia) | Wiek | Mecz | Przeciw Polsce (Mecze, Rozpiętość)
    const grid = isPoland
      ? '2.25rem 2.75rem minmax(13rem,1fr) 7rem auto 12rem'
      : '2.25rem 4rem minmax(15rem,1fr) auto 12rem auto'
    const visible = entries.slice(0, visibleCount)
    const header = isPoland ? (
      <>
        <span />
        {textSortButton('number', 'Nr', 'Numer trenera w historii reprezentacji (kolejność pierwszej kadencji)', 'justify-self-center', 'ignored')}
        {countLabel(entries.length)}
        {textSortButton('birth', 'Urodzony', 'Data urodzenia', 'justify-self-center', 'ignored')}
        {headerGroup('Wiek', columns)}
        {staticHeader('Mecz', 'Mecz, w którym trener miał wiek z kolumny obok', 'text-center', 'applied')}
      </>
    ) : (
      <>
        <span />
        {textSortButton('last', 'Ostatni', 'Rok ostatniego meczu przeciw Polsce', 'justify-self-center', 'applied')}
        {countLabel(entries.length)}
        {headerGroup('Wiek', columns)}
        {staticHeader('Mecz', 'Mecz, w którym trener miał wiek z kolumny obok', 'text-center', 'applied')}
        {headerGroup('Przeciw Polsce', RIVAL_COUNT_COLUMNS)}
      </>
    )
    const rows = visible.map((entry, index) => {
      const age = which === 'first' ? entry.ageFirst : entry.ageLast
      const ageRow = which === 'first' ? entry.first : entry.last
      const ageCell = (
        <KvStatCells
          columns={columns}
          activeKey={sortKey}
          values={[age ? <span key="age" className="whitespace-nowrap text-[15px]">{formatAge(age)}</span> : <span key="age" data-tooltip="Brak daty urodzenia">–</span>]}
        />
      )
      const birthChip = entry.coach.birth_date ? (
        <span className="kv-chip inline-flex shrink-0 items-center rounded-md px-1.5 py-px text-[11px] font-semibold tabular-nums text-[var(--kv-text-muted)]">
          {formatDate(entry.coach.birth_date)}
        </span>
      ) : null
      return renderEntryRow(
        `a:${entry.coach.id}`,
        grid,
        isPoland ? (
          <>
            {positionCell(index)}
            {renderNumber(entry)}
            {renderCoachCell(entry, undefined, true)}
            <span className="flex justify-center">
              {entry.coach.birth_date ? (
                <span className="kv-chip inline-flex w-fit items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(entry.coach.birth_date)}</span>
              ) : (
                <span className="text-[var(--kv-text-subtle)]">–</span>
              )}
            </span>
            {ageCell}
            <AgeMatch row={ageRow} />
          </>
        ) : (
          <>
            {positionCell(index)}
            <span
              className={`text-center text-[15px] tabular-nums ${sortKey === 'last' ? 'font-bold' : 'font-semibold text-[var(--kv-text-muted)]'}`}
              data-tooltip={`Ostatni mecz przeciw Polsce: ${matchLabel(entry.last)}`}
            >
              {entry.last.match.year}
            </span>
            {renderCoachCell(entry, birthChip, true)}
            {ageCell}
            <AgeMatch row={ageRow} />
            <KvStatCells
              columns={RIVAL_COUNT_COLUMNS}
              activeKey={sortKey}
              values={[
                entry.stats.matches,
                entry.span ? <span key="span" className="whitespace-nowrap text-[15px]">{formatSpan(entry.span)}</span> : <span key="span" data-tooltip="Jeden mecz przeciw Polsce">–</span>,
              ]}
            />
          </>
        ),
        entry.filteredRows
      )
    })
    return renderTable(grid, isPoland ? '49rem' : '57rem', header, rows, entries.length - visible.length)
  }

  // -------------------------------------------------------------------------
  // Render: Chronologia (tylko Polska)
  // -------------------------------------------------------------------------

  function renderChronology() {
    if (tenureEntries.length === 0) return <KvPanelMessage>Brak kadencji pasujących do wyszukiwania.</KvPanelMessage>
    // Lp | Trener | Okres | Dni | Bilans | Debiut
    const grid = '2.25rem minmax(13rem,1fr) 5.5rem 4.25rem auto 14.5rem'
    const visible = tenureEntries.slice(0, visibleCount)
    const substitutes = tenureEntries.filter((entry) => entry.substitute).length
    const own = tenureEntries.length - substitutes
    const nested = sortKey === 'start'
    const header = (
      <>
        <span />
        <span className="self-center text-[13px] font-semibold text-[var(--kv-text-muted)]">
          {formatNumber(own)} {pluralPl(own, 'kadencja', 'kadencje', 'kadencji')}
          {substitutes > 0 ? ` + ${formatNumber(substitutes)} ${pluralPl(substitutes, 'zastępstwo', 'zastępstwa', 'zastępstw')}` : ''}
        </span>
        {textSortButton('start', 'Okres', 'Lata kadencji (kolejność kadencji)', 'justify-self-start', 'ignored')}
        {textSortButton('days', 'Dni', 'Dni od pierwszego do ostatniego meczu kadencji', 'justify-self-end', 'ignored')}
        {headerGroup('Bilans', TENURE_BALANCE_COLUMNS)}
        {staticHeader('Debiut', 'Pierwszy mecz kadencji', 'text-center', 'ignored')}
      </>
    )
    const rows = visible.map((entry, index) => {
      const key = `t:${entry.key}`
      const { stats } = entry
      const isNested = nested && entry.parentKey !== null
      return (
        <Fragment key={key}>
          <div
            {...expandableRowProps(key)}
            className={`kv-row grid min-h-[44px] cursor-pointer items-center gap-x-3 py-1.5 pl-3 pr-4 ${entry.substitute ? 'opacity-80' : ''}`}
            style={{ gridTemplateColumns: grid }}
          >
            {positionCell(index)}
            <span className={`flex min-w-0 items-center gap-1.5 ${isNested ? 'pl-1' : ''}`}>
              {isNested ? <span aria-hidden className="text-[var(--kv-text-subtle)]">↳</span> : null}
              <CoachName coach={entry.coach} basePath={basePath} flags={representedFlags(entry.coach)}>
                <CoachBadges
                  rows={entry.rows}
                  substitutedFor={entry.substituteFor ? [entry.substituteFor.name] : []}
                  substituteTenure={entry.substitute}
                />
              </CoachName>
            </span>
            <span className="whitespace-nowrap text-[15px] font-bold tabular-nums">{formatYearRange(entry.fromYear, entry.toYear)}</span>
            <span
              className={`text-right text-[16px] tabular-nums ${sortKey === 'days' ? 'font-bold' : 'font-semibold text-[var(--kv-text-muted)]'}`}
              data-tooltip={datesLabel(entry.first, entry.last)}
            >
              {formatNumber(entry.days)}
            </span>
            <KvStatCells columns={TENURE_BALANCE_COLUMNS} activeKey={null} values={[stats.matches, stats.wins, stats.draws, stats.losses]} />
            <span className="flex items-center justify-between gap-2">
              <span className="kv-chip inline-flex w-fit items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(entry.first.match.date)}</span>
              <KvScoreWithFlags match={entry.first.match} outcome={entry.first.outcome} />
            </span>
          </div>
          {expandedKey === key ? <ExpandedMatches rows={entry.rows} substitutedByMatch={substitutedByMatch} /> : null}
        </Fragment>
      )
    })
    return renderTable(grid, '52rem', header, rows, tenureEntries.length - visible.length)
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  const tabs: KvTab<Tab>[] = [
    { key: 'general', label: 'Ogólne', icon: (cls) => <PitchIcon className={cls} /> },
    ...(isPoland ? [{ key: 'chronology' as const, label: 'Chronologia', icon: (cls: string) => <CalendarIcon className={cls} /> }] : []),
    { key: 'age', label: 'Wiek', icon: (cls) => <ClockIcon className={cls} /> },
  ]

  const matchFiltersDisabled = activeTab === 'chronology'

  return (
    <KvCardLayout
      title={isPoland ? 'Trenerzy reprezentacji Polski' : 'Trenerzy rywali reprezentacji Polski'}
      modeSwitch={
        <KvModeSwitch
          ariaLabel="Polska / Rywale"
          active={ui.mode}
          onChange={(mode) => {
            setExpandedKey(null)
            const tab: Tab = mode === 'rivals' && ui.tab === 'chronology' ? 'general' : ui.tab
            update({ mode, tab, team: null, sort: null, dir: sortSpecOf(mode, tab).dir }, true)
          }}
          options={[
            { key: 'poland', label: 'Polska' },
            { key: 'rivals', label: 'Rywale' },
          ]}
        />
      }
      statsIcon={<PersonIcon className="h-9 w-9 shrink-0 text-[var(--kv-icon)]" />}
      stats={[
        { value: formatNumber(summary.total), label: 'Trenerzy', title: matchFiltersDisabled ? 'Trenerzy na liście kadencji' : 'Trenerzy z co najmniej jednym meczem na liście', filters: matchFiltersDisabled ? 'ignored' : 'applied' },
        { value: formatNumber(summary.polish), label: 'Polacy', title: 'Trenerzy na liście, których kraje reprezentowane obejmują Polskę', filters: matchFiltersDisabled ? 'ignored' : 'applied' },
        { value: formatNumber(summary.foreign), label: 'Zagraniczni', title: 'Trenerzy na liście z innym krajem reprezentowanym niż Polska', filters: matchFiltersDisabled ? 'ignored' : 'applied' },
      ]}
      sidebar={
        <>
          <FilterSection title="Szukaj">
            <input
              type="search"
              value={ui.q}
              onChange={(event) => update({ q: event.target.value })}
              placeholder="Nazwisko…"
              className={FILTER_SELECT_CLASS}
            />
          </FilterSection>

          <button
            type="button"
            onClick={() => update({ ...EMPTY_MATCH_FILTERS, q: '' })}
            disabled={activeFilterCount === 0}
            className="kv-tab w-full rounded-lg px-3 py-1.5 transition-opacity disabled:cursor-default disabled:opacity-45"
          >
            <span className="text-[14px] font-semibold">Skasuj filtry{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
          </button>

          {/* Chronologia pokazuje całe kadencje — filtry meczów jej nie zawężają (panel zostaje na swoim miejscu). */}
          {matchFiltersDisabled ? (
            <p className="px-1 text-[12px] leading-snug text-[var(--kv-text-muted)]">Filtry meczów nie dotyczą chronologii — kadencje są pokazane w całości.</p>
          ) : null}
          <div inert={matchFiltersDisabled} aria-disabled={matchFiltersDisabled || undefined} className={`space-y-3 ${matchFiltersDisabled ? 'opacity-45' : ''}`}>
            <MatchFiltersPanel
              state={filters}
              options={filterOptions}
              onChange={(patch) => update(patch)}
              onVenueSelect={selectVenue}
              showTeam={!isPoland}
            />
          </div>
        </>
      }
      tabs={tabs}
      activeTab={activeTab}
      tabsAriaLabel="Widok listy trenerów"
      activeFilterCount={activeFilterCount}
      onTabChange={(tab) => {
        setExpandedKey(null)
        update({ tab, sort: null, dir: sortSpecOf(ui.mode, tab).dir }, true)
      }}
    >
      {!data ? (
        <KvPanelMessage>{error ? `Nie udało się wczytać danych (${error}). Odśwież stronę.` : 'Wczytywanie trenerów…'}</KvPanelMessage>
      ) : activeTab === 'chronology' ? (
        renderChronology()
      ) : activeTab === 'age' ? (
        renderAge()
      ) : (
        renderGeneral()
      )}
    </KvCardLayout>
  )
}
