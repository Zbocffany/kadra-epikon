'use client'

import { Fragment, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import CountryFlag from '@/components/CountryFlag'
import { AssistIcon, GoalIcon, RedCardIcon, SecondYellowCardIcon, YellowCardIcon } from '@/components/icons'
import BenchIcon from '@/components/icons/BenchIcon'
import ClockIcon from '@/components/icons/ClockIcon'
import { PitchIcon, ShirtIcon } from '@/components/kadra-v2/KadraV2Icons'
import { KvChevronCircle, KvDivider, KvPageHeader, KvStatsBox, KvTabs, type KvTab } from '@/components/kadra-v2/KadraV2Parts'
import { FILTER_SELECT_CLASS, FilterChip, FilterGroup, FilterSection, MatchFiltersPanel, type VenueLevel } from '@/components/kadra-v2/KadraV2Filters'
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
import { displayName as getPersonDisplayName, POLISH_COLLATOR } from '@/lib/public/people'
import type { PlayerRow, PlayersMode, PublicPlayer } from '@/lib/public/players/players'

// ---------------------------------------------------------------------------
// Typy i stan w URL
// ---------------------------------------------------------------------------

type Mode = PlayersMode
type Tab = 'debuts' | 'general' | 'cards'
type SortDir = 'asc' | 'desc'

type StatKey =
  | 'appearances'
  | 'minutes'
  | 'bench'
  | 'goals'
  | 'assists'
  | 'yellow'
  | 'red'
  | 'redDirect'
  | 'redSecondYellow'

type PlayerStats = Record<StatKey, number> & { rows: number }

// Filtry meczów (comp, stage, from, to, venue, vcountry, vcity, vstadium, team) — wspólne dla kart V2.
type UiState = MatchFilterState & {
  mode: Mode
  tab: Tab
  q: string
  status: 'all' | 'mark' | 'active'
  sort: StatKey | null
  dir: SortDir
  dsort: DebutSortKey | null
  ddir: SortDir
  dgroup: DebutGrouping
}

type DebutGrouping = 'none' | 'year' | 'decade' | 'match'

type DebutSortKey = 'number' | 'year' | 'count' | 'age' | 'goals' | 'cards'
const DEBUT_SORT_KEYS: readonly DebutSortKey[] = ['number', 'year', 'count', 'age', 'goals', 'cards']

const STAT_KEYS: readonly StatKey[] = ['appearances', 'minutes', 'bench', 'goals', 'assists', 'yellow', 'red', 'redDirect', 'redSecondYellow']
const DEFAULT_SORT: Record<Exclude<Tab, 'debuts'>, StatKey> = { general: 'appearances', cards: 'yellow' }
const PAGE_SIZE = 50

function parseList<T extends string>(raw: string | null, allowed: readonly T[]): T[] {
  if (!raw) return []
  return raw.split(',').filter((v): v is T => (allowed as readonly string[]).includes(v))
}

function parseUiState(search: string): UiState {
  const params = new URLSearchParams(search)
  const mode: Mode = params.get('playerMode') === 'rivals' ? 'rivals' : 'poland'
  const rawTab = params.get('tab')
  const tab: Tab = mode === 'rivals' ? 'general' : rawTab === 'general' || rawTab === 'cards' ? rawTab : 'debuts'
  const rawSort = params.get('sort')
  return {
    ...readMatchFilters(params, { allowTeam: mode === 'rivals' }),
    mode,
    tab,
    q: params.get('q') ?? '',
    status: params.get('status') === 'active' ? 'active' : params.get('status') === 'mark' ? 'mark' : 'all',
    sort: rawSort && (STAT_KEYS as readonly string[]).includes(rawSort) ? (rawSort as StatKey) : null,
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
    dsort: parseList(params.get('dsort'), DEBUT_SORT_KEYS)[0] ?? null,
    ddir: params.get('ddir') === 'asc' ? 'asc' : 'desc',
    dgroup: (['year', 'decade', 'match'] as const).find((value) => value === params.get('dgroup')) ?? 'none',
  }
}

function buildSearch(state: UiState): string {
  const params = new URLSearchParams()
  if (state.mode === 'rivals') params.set('playerMode', 'rivals')
  if (state.mode === 'poland' && state.tab !== 'debuts') params.set('tab', state.tab)
  if (state.q.trim()) params.set('q', state.q.trim())
  if (state.status !== 'all') params.set('status', state.status)
  writeMatchFilters(params, state)
  if (state.sort) params.set('sort', state.sort)
  if (state.sort && state.dir === 'asc') params.set('dir', 'asc')
  if (state.dsort) params.set('dsort', state.dsort)
  if (state.dsort && state.ddir === 'asc') params.set('ddir', 'asc')
  if (state.mode === 'poland' && state.dgroup !== 'none') params.set('dgroup', state.dgroup)
  const search = params.toString()
  return search ? `?${search}` : ''
}

// ---------------------------------------------------------------------------
// Logika filtrów (zgodna z dotychczasową listą piłkarzy)
// ---------------------------------------------------------------------------

// Perspektywa filtrów meczów: piłkarze Polski = Polska, rywale = przeciwnik Polski.
function perspectiveOf(mode: Mode): Perspective {
  return mode === 'poland' ? 'poland' : 'opponent'
}

function playerTeamName(row: PlayerRow): string | null {
  return teamNameOfSide(row.match, row.side)
}

// Rywal z perspektywy drużyny zawodnika (dla debiutów: rywal Polski).
function opponentName(row: PlayerRow): string {
  const playerHome = row.side === 1 ? true : row.side === 2 ? false : row.match.polandSide !== 2
  return playerHome ? row.match.awayTeamName : row.match.homeTeamName
}

function emptyStats(): PlayerStats {
  return { rows: 0, appearances: 0, minutes: 0, bench: 0, goals: 0, assists: 0, yellow: 0, red: 0, redDirect: 0, redSecondYellow: 0 }
}

function computeStats(rows: readonly PlayerRow[]): PlayerStats {
  const stats = emptyStats()
  for (const row of rows) {
    stats.rows += 1
    if (row.played) stats.appearances += 1
    if (row.bench) stats.bench += 1
    stats.minutes += row.minutes
    stats.goals += row.goals
    stats.assists += row.assists
    // Żółte = wszystkie żółte kartoniki; druga żółta liczy się też jako czerwona.
    stats.yellow += row.yellow + row.secondYellow
    stats.red += row.red
    stats.redSecondYellow += row.secondYellow
    stats.redDirect += Math.max(0, row.red - row.secondYellow)
  }
  return stats
}

function normalizeText(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

function ageAt(birthDate: string | null, date: string): { years: number; days: number } | null {
  if (!birthDate) return null
  const [by, bm, bd] = birthDate.split('-').map(Number)
  const [y, m, d] = date.split('-').map(Number)
  let years = y - by
  if (m < bm || (m === bm && d < bd)) years -= 1
  const lastBirthday = Date.UTC(by + years, bm - 1, bd)
  const days = Math.round((Date.UTC(y, m - 1, d) - lastBirthday) / 86_400_000)
  return { years, days }
}

function formatAge(age: { years: number; days: number }): string {
  return `${age.years} l. ${age.days} ${age.days === 1 ? 'dzień' : 'dni'}`
}

function debutantsWord(count: number): string {
  return count === 1 ? 'debiutant' : 'debiutantów'
}

function pluralPl(count: number, one: string, few: string, many: string): string {
  if (count === 1) return one
  const mod10 = count % 10
  const mod100 = count % 100
  return mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? few : many
}

function ageInDays(birthDate: string | null, date: string): number | null {
  if (!birthDate) return null
  const [by, bm, bd] = birthDate.split('-').map(Number)
  const [y, m, d] = date.split('-').map(Number)
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(by, bm - 1, bd)) / 86_400_000)
}

// Kolumny wiersza debiutu: numer | data | nazwisko (trener) | wiek | gole | kartki | mecz | dorobek | strzałka.
// Ostatnia kolumna to miejsce na strzałkę belki, żeby nagłówki i wiersze miały tę samą siatkę.
const DEBUT_GRID = 'grid grid-cols-[2.25rem_6rem_minmax(11rem,1fr)_6.75rem_4rem_4rem_8.5rem_6.25rem_1.75rem] items-center gap-2'
// Belka meczu (widok „Wg meczu”): data | rywal (trener) | liczba debiutantów | rozgrywki | wynik | gole debiutantów | strzałka.
const MATCH_GRID = 'grid grid-cols-[8.25rem_minmax(11rem,1fr)_8rem_7rem_8.5rem_6rem_1.75rem] items-center gap-2'


function formatNumber(value: number): string {
  return value.toLocaleString('pl-PL')
}

// ---------------------------------------------------------------------------
// Kolumny rankingu
// ---------------------------------------------------------------------------

type StatColumn = { key: StatKey; label: string; title: string; icon: ReactNode }
type StatGroup = { label: string; columns: StatColumn[] }

const ICON = 'h-[18px] w-[18px]'
const COL_APPEARANCES: StatColumn = { key: 'appearances', label: 'Mecze', title: 'Występy', icon: <PitchIcon className={`${ICON} text-[var(--kv-icon)]`} /> }

const GENERAL_GROUPS: StatGroup[] = [
  {
    label: 'Występy',
    columns: [
      COL_APPEARANCES,
      { key: 'minutes', label: 'Minuty', title: 'Rozegrane minuty', icon: <ClockIcon className={`${ICON} text-[var(--kv-icon)]`} /> },
      { key: 'bench', label: 'Ławka', title: 'Na ławce bez wejścia na boisko', icon: <BenchIcon className={`${ICON} text-[var(--kv-icon)]`} /> },
    ],
  },
  {
    label: 'Gole',
    columns: [
      { key: 'goals', label: 'Gole', title: 'Gole', icon: <GoalIcon className={ICON} /> },
      { key: 'assists', label: 'Asysty', title: 'Asysty', icon: <AssistIcon className={ICON} /> },
    ],
  },
]

const CARD_GROUPS: StatGroup[] = [
  { label: 'Występy', columns: [COL_APPEARANCES] },
  {
    label: 'Kartki',
    columns: [
      { key: 'yellow', label: 'Żółte', title: 'Żółte kartki', icon: <YellowCardIcon className={ICON} /> },
      { key: 'red', label: 'Czerwone', title: 'Czerwone kartki łącznie', icon: <RedCardIcon className={ICON} /> },
      { key: 'redDirect', label: 'Bezpośr.', title: 'Czerwone kartki bezpośrednie', icon: <RedCardIcon className={ICON} /> },
      { key: 'redSecondYellow', label: '2. żółta', title: 'Czerwone kartki za drugą żółtą', icon: <SecondYellowCardIcon className={ICON} /> },
    ],
  },
]

const COL_WIDTH_REM = 4.75

// ---------------------------------------------------------------------------
// Drobne komponenty
// ---------------------------------------------------------------------------

function ScoreWithFlags({ row }: { row: PlayerRow }) {
  const { match } = row
  const label = match.finalScore ?? '–'
  const borderColor = row.outcome === 'W' ? 'var(--kv-win)' : row.outcome === 'L' ? 'var(--kv-loss)' : 'var(--kv-chip-border)'
  const flagClass = 'h-[18px] w-[27px] ring-1 ring-neutral-500/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),inset_0_-1px_1px_rgba(0,0,0,0.6),0_1px_2px_rgba(0,0,0,0.7),0_4px_8px_rgba(0,0,0,0.45)]'
  return (
    <span className="inline-flex items-center gap-3">
      <CountryFlag fifaCode={match.homeFifa} countryName={match.homeTeamName} glossy className={flagClass} />
      <span
        className="inline-flex min-w-[3rem] items-center justify-center rounded-md border-[1.5px] bg-[var(--kv-score-bg)] px-2 py-0.5 text-[14px] font-bold tabular-nums"
        style={{ borderColor }}
        title={match.shootoutScore ? `Karne ${match.shootoutScore}` : undefined}
      >
        {label}
      </span>
      <CountryFlag fifaCode={match.awayFifa} countryName={match.awayTeamName} glossy className={flagClass} />
    </span>
  )
}

function PlayerName({ player, basePath, flags }: { player: PublicPlayer; basePath: string; flags?: Array<{ name: string; fifa: string | null }> }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <SmartPrefetchLink
        href={`${basePath}/${player.id}`}
        onClick={(event) => event.stopPropagation()}
        className="truncate text-[16px] font-bold hover:text-[var(--kv-green-bright)]"
      >
        {getPersonDisplayName(player)}
        {player.death_date ? <span className="ml-1 font-black text-[var(--kv-text-subtle)]">†</span> : null}
      </SmartPrefetchLink>
      {flags?.map((flag) => (
        <CountryFlag key={flag.name} fifaCode={flag.fifa} countryName={flag.name} glossy className="h-[14px] w-[21px] shrink-0" />
      ))}
    </span>
  )
}

function PlayerMatchesList({ rows }: { rows: PlayerRow[] }) {
  if (rows.length === 0) {
    return <div className="kv-row px-6 py-4 text-[14px] text-[var(--kv-text-muted)]">Brak meczów pasujących do filtrów.</div>
  }
  return (
    <>
      {rows.map((row) => {
        const { match } = row
        const competition = getCompetitionDisplay(match.competitionName)
        const showLevel = shouldShowMatchLevel(match.competitionName, match.levelName)
        return (
          <SmartPrefetchLink
            key={match.id}
            href={`/matches/${match.id}`}
            className="kv-row grid grid-cols-[6.5rem_minmax(0,1fr)_10rem_minmax(0,9rem)_minmax(0,11rem)] items-center gap-3 py-2 pl-6 pr-4 text-[14px] max-lg:grid-cols-[6rem_minmax(0,1fr)_10rem]"
          >
            <span className="kv-chip inline-flex w-fit items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(match.date)}</span>
            <span className="truncate font-semibold">{match.homeTeamName} – {match.awayTeamName}</span>
            <span className="flex justify-center"><ScoreWithFlags row={row} /></span>
            <span
              className="truncate text-[12px] font-semibold text-[var(--kv-text-muted)] max-lg:hidden"
              title={getCompetitionLevelTooltip(match.competitionName, match.levelName)}
            >
              {competition.label}{showLevel ? ` / ${match.levelName}` : ''}
            </span>
            <span className="flex items-center justify-end gap-2 text-[13px] font-semibold tabular-nums max-lg:hidden">
              {row.played ? (
                <span className="text-[var(--kv-text-muted)]" title={row.isStarting === false ? 'Wszedł z ławki' : 'Pierwszy skład'}>
                  {row.minutes}&apos;{row.isStarting === false ? ' ↑' : ''}
                </span>
              ) : (
                <BenchIcon className="h-4 w-4 text-[var(--kv-text-subtle)]" aria-label="Ławka" />
              )}
              {row.goals > 0 ? <span className="inline-flex items-center gap-0.5"><GoalIcon className="h-4 w-4" />{row.goals > 1 ? row.goals : null}</span> : null}
              {row.assists > 0 ? <span className="inline-flex items-center gap-0.5"><AssistIcon className="h-4 w-4" />{row.assists > 1 ? row.assists : null}</span> : null}
              {row.yellow > 0 ? <YellowCardIcon className="h-4 w-4" /> : null}
              {row.secondYellow > 0 ? <SecondYellowCardIcon className="h-4 w-4" /> : null}
              {row.red - row.secondYellow > 0 ? <RedCardIcon className="h-4 w-4" /> : null}
            </span>
          </SmartPrefetchLink>
        )
      })}
    </>
  )
}

function ShowMoreButton({ remaining, onClick }: { remaining: number; onClick: () => void }) {
  if (remaining <= 0) return null
  return (
    <div className="flex justify-center pt-3">
      <button type="button" onClick={onClick} className="kv-tab rounded-lg px-5 py-2 text-[15px] font-semibold">
        Pokaż więcej ({formatNumber(Math.min(remaining, PAGE_SIZE))} z {formatNumber(remaining)})
      </button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Główny komponent
// ---------------------------------------------------------------------------

type PlayerEntry = {
  player: PublicPlayer
  modeRows: PlayerRow[]
  filteredRows: PlayerRow[]
  stats: PlayerStats
  teams: Array<{ name: string; fifa: string | null }>
}

type DebutGroup = {
  key: string
  label: string
  start: number
  entries: DebutEntry[]
  goals: number
  yellow: number
  red: number
  avgAgeDays: number | null
  // Tylko w widoku „Wg meczu”: mecz debiutu (z perspektywy Polski).
  match: PlayerRow | null
}

type DebutEntry = {
  player: PublicPlayer
  debut: PlayerRow
  // Kolejny numer debiutanta (chronologicznie, wszyscy reprezentanci, bez filtrów).
  number: number
  age: { years: number; days: number } | null
  ageDays: number | null
  debutGoals: number
  // Żółte = wszystkie żółte kartoniki (z drugą żółtą); czerwone = dowolna czerwona.
  debutYellow: number
  debutRed: number
  career: PlayerStats
}

export type PlayersDataStatus = 'loading' | 'ready' | 'error'

// Dane jednego trybu: zawodnicy + katalog meczów z tej samej wersji danych.
export type PlayersModeData = { players: readonly PublicPlayer[]; matches: readonly PublicMatch[] }

const NO_PLAYERS: readonly PublicPlayer[] = []
const NO_MATCHES: readonly PublicMatch[] = []

export default function PublicPlayersV2({
  data,
  dataStatus,
  onModeNeeded,
  initialSearch,
  basePath = '/people',
}: {
  // Osobne zbiory Polski i Rywali (null = jeszcze nie wczytane).
  data: Record<Mode, PlayersModeData | null>
  dataStatus: Record<Mode, PlayersDataStatus>
  // Sygnał, że dane danego trybu będą potrzebne (przełączenie lub najechanie na przełącznik).
  onModeNeeded?: (mode: Mode) => void
  initialSearch: string
  basePath?: string
}) {
  const [ui, setUi] = useState<UiState>(() => parseUiState(initialSearch))
  const [expandedPlayerId, setExpandedPlayerId] = useState<string | null>(null)
  const [openBars, setOpenBars] = useState<Set<string>>(() => new Set())
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)

  useEffect(() => {
    onModeNeeded?.(ui.mode)
  }, [ui.mode, onModeNeeded])

  const modeDataStatus: PlayersDataStatus = dataStatus[ui.mode]
  const players = data[ui.mode]?.players ?? NO_PLAYERS
  const catalog = data[ui.mode]?.matches ?? NO_MATCHES
  const perspective = perspectiveOf(ui.mode)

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
    setVisibleCount(PAGE_SIZE)
  }

  function toggleBar(key: string) {
    setOpenBars((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  // Filtry meczów ze stanu strony (stabilny obiekt, dopóki filtry się nie zmienią).
  const { comp, stage, from, to, venue, vcountry, vcity, vstadium, team } = ui
  const filters = useMemo<MatchFilterState>(
    () => ({ comp, stage, from, to, venue, vcountry, vcity, vstadium, team }),
    [comp, stage, from, to, venue, vcountry, vcity, vstadium, team]
  )

  // Zawodnicy danego trybu z wierszami meczów tylko po „swojej” stronie.
  const modePlayers = useMemo(() => {
    const isPoland = ui.mode === 'poland'
    const result: Array<{ player: PublicPlayer; modeRows: PlayerRow[] }> = []
    for (const player of players) {
      if (!player.roles.includes('PLAYER')) continue
      if (isPoland ? !player.has_represented_poland : !player.has_played_against_poland) continue
      const modeRows = player.rows.filter((row) => row.isPolandPlayer === isPoland)
      if (modeRows.length > 0) result.push({ player, modeRows })
    }
    return result
  }, [players, ui.mode])

  // Mecze, w których zawodnicy trybu mają wiersze — z nich powstają listy wyboru filtrów.
  const modeMatches = useMemo(() => {
    const byIdx = new Map<number, PublicMatch>()
    for (const { modeRows } of modePlayers) for (const row of modeRows) byIdx.set(row.match.idx, row.match)
    return [...byIdx.values()]
  }, [modePlayers])

  const filterOptions = useMemo(() => buildMatchFilterOptions(modeMatches, filters, perspective), [modeMatches, filters, perspective])

  // Filtry liczone raz na mecz; wiersz zawodnika sprawdza tylko numer swojego meczu.
  const allowed = useMemo(() => allowedMatches(catalog, filters, perspective), [catalog, filters, perspective])

  function selectVenue(level: VenueLevel, id: string | null) {
    update(cascadeVenueSelection(modeMatches, level, id))
  }

  const searchedPlayers = useMemo(() => {
    const q = normalizeText(ui.q.trim())
    const byStatus = ui.status === 'active' ? modePlayers.filter(({ player }) => player.is_active) : modePlayers
    if (!q) return byStatus
    return byStatus.filter(({ player }) =>
      normalizeText(getPersonDisplayName(player)).includes(q) || normalizeText(player.nickname ?? '').includes(q)
    )
  }, [modePlayers, ui.q, ui.status])

  const entries = useMemo<PlayerEntry[]>(() => {
    return searchedPlayers.map(({ player, modeRows }) => {
      const filteredRows = modeRows.filter((row) => allowed[row.match.idx] === 1)
      const teams = new Map<string, string | null>()
      if (ui.mode === 'rivals') {
        for (const row of modeRows) {
          const name = playerTeamName(row)
          if (name && !teams.has(name)) teams.set(name, teamFifaOfSide(row.match, row.side))
        }
      }
      return {
        player,
        modeRows,
        filteredRows,
        stats: computeStats(filteredRows),
        teams: [...teams.entries()].map(([name, fifa]) => ({ name, fifa })),
      }
    })
  }, [searchedPlayers, allowed, ui.mode])

  // Debiut = pierwszy występ w ogóle (bez filtrów); numer nadawany chronologicznie wszystkim reprezentantom.
  const allDebuts = useMemo<DebutEntry[]>(() => {
    if (ui.mode !== 'poland') return []
    const result: Omit<DebutEntry, 'number'>[] = []
    for (const { player, modeRows } of modePlayers) {
      let debut: PlayerRow | null = null
      for (const row of modeRows) {
        if (!row.played) continue
        if (!debut || row.match.date < debut.match.date) debut = row
      }
      if (!debut) continue
      result.push({
        player,
        debut,
        age: ageAt(player.birth_date, debut.match.date),
        ageDays: ageInDays(player.birth_date, debut.match.date),
        debutGoals: debut.goals,
        debutYellow: debut.yellow + debut.secondYellow,
        debutRed: debut.red,
        career: computeStats(modeRows),
      })
    }
    result.sort((a, b) =>
      a.debut.match.date.localeCompare(b.debut.match.date)
      || Number(b.debut.isStarting === true) - Number(a.debut.isStarting === true)
      || POLISH_COLLATOR.compare(getPersonDisplayName(a.player), getPersonDisplayName(b.player))
    )
    return result.map((entry, index) => ({ ...entry, number: index + 1 }))
  }, [modePlayers, ui.mode])

  // Filtry i wyszukiwarka decydują, które debiuty się wyświetlają; kolejność od najnowszych.
  const debuts = useMemo<DebutEntry[]>(() => {
    const searchedIds = new Set(searchedPlayers.map(({ player }) => player.id))
    return allDebuts
      .filter((entry) => searchedIds.has(entry.player.id) && allowed[entry.debut.match.idx] === 1)
      .sort((a, b) => b.number - a.number)
  }, [allDebuts, searchedPlayers, allowed])

  // Sortowanie debiutów (dwustanowe). Domyślnie: Data debiutu ▼ w liście, Rok ▼ w grupach.
  // W widoku grup nagłówek sortuje grupy po sumach i zawodników wewnątrz grup.
  // Klucze sensowne tylko w danym widoku: „number” (Data debiutu) w liście, „year”/„count” w grupach.
  const defaultDebutSortKey: DebutSortKey = ui.dgroup === 'none' ? 'number' : ui.dgroup === 'match' ? 'count' : 'year'
  const requestedDebutSort = ui.dgroup === 'none'
    ? (ui.dsort === 'year' || ui.dsort === 'count' ? null : ui.dsort)
    : ui.dgroup === 'match'
      ? (ui.dsort === 'count' || ui.dsort === 'goals' ? ui.dsort : null)
      : (ui.dsort === 'number' ? null : ui.dsort)
  const debutSortKey: DebutSortKey = requestedDebutSort ?? defaultDebutSortKey
  const debutSortDir: SortDir = requestedDebutSort ? ui.ddir : 'desc'

  const sortedDebuts = useMemo(() => {
    // Wewnątrz grup: Rok = chronologicznie, Liczba debiutantów = kolejność domyślna.
    const playerKey = debutSortKey === 'year' ? 'number' : debutSortKey === 'count' ? null : debutSortKey
    if (!playerKey) return debuts
    const factor = debutSortDir === 'asc' ? 1 : -1
    const value = (entry: DebutEntry): number | null => {
      if (playerKey === 'age') return entry.ageDays
      if (playerKey === 'goals') return entry.debutGoals
      // Czerwona waży więcej niż żółta.
      if (playerKey === 'cards') return entry.debutRed * 100 + entry.debutYellow
      return entry.number
    }
    return [...debuts].sort((a, b) => {
      const va = value(a)
      const vb = value(b)
      if (va === null && vb === null) return b.number - a.number
      if (va === null) return 1
      if (vb === null) return -1
      return factor * (va - vb) || b.number - a.number
    })
  }, [debuts, debutSortKey, debutSortDir])

  const debutGroups = useMemo<DebutGroup[]>(() => {
    if (ui.dgroup === 'none') return []
    const byKey = new Map<string, { start: number; entries: DebutEntry[] }>()
    for (const entry of sortedDebuts) {
      const year = entry.debut.match.year
      // Dla meczu „start” = data jako liczba (rozstrzyga remisy: nowsze wyżej).
      const start = ui.dgroup === 'decade'
        ? Math.floor((year - 1) / 10) * 10 + 1
        : ui.dgroup === 'match'
          ? Number(entry.debut.match.date.replace(/-/g, ''))
          : year
      const key = ui.dgroup === 'match' ? entry.debut.match.id : String(start)
      const group = byKey.get(key)
      if (group) group.entries.push(entry)
      else byKey.set(key, { start, entries: [entry] })
    }
    const result: DebutGroup[] = [...byKey.entries()].map(([groupKey, { start, entries }]) => {
      let goals = 0
      let yellow = 0
      let red = 0
      let ageSum = 0
      let ageCount = 0
      for (const entry of entries) {
        goals += entry.debutGoals
        yellow += entry.debutYellow
        red += entry.debutRed
        if (entry.ageDays !== null) {
          ageSum += entry.ageDays
          ageCount += 1
        }
      }
      return {
        key: `${ui.dgroup}-${groupKey}`,
        label: ui.dgroup === 'decade' ? `${start}–${start + 9}` : ui.dgroup === 'match' ? opponentName(entries[0].debut) : String(start),
        start,
        entries,
        goals,
        yellow,
        red,
        avgAgeDays: ageCount > 0 ? Math.round(ageSum / ageCount) : null,
        match: ui.dgroup === 'match' ? entries[0].debut : null,
      }
    })
    const factor = debutSortDir === 'asc' ? 1 : -1
    const value = (group: DebutGroup): number | null => {
      if (debutSortKey === 'age') return group.avgAgeDays
      if (debutSortKey === 'goals') return group.goals
      if (debutSortKey === 'cards') return group.red * 100 + group.yellow
      if (debutSortKey === 'year') return group.start
      return group.entries.length
    }
    return result.sort((a, b) => {
      const va = value(a)
      const vb = value(b)
      if (va === null && vb === null) return b.start - a.start
      if (va === null) return 1
      if (vb === null) return -1
      return factor * (va - vb) || b.start - a.start
    })
  }, [sortedDebuts, ui.dgroup, debutSortKey, debutSortDir])

  // Dwa stany: kliknięcie nowej kolumny = jej pierwszy kierunek, kolejne = odwrócenie.
  function changeDebutSort(key: DebutSortKey) {
    const firstDir: SortDir = key === 'age' ? 'asc' : 'desc'
    const nextDir: SortDir = debutSortKey !== key ? firstDir : debutSortDir === 'desc' ? 'asc' : 'desc'
    // Stan domyślny (Data debiutu / Rok malejąco) nie trafia do URL.
    if (key === defaultDebutSortKey && nextDir === 'desc') update({ dsort: null, ddir: 'desc' })
    else update({ dsort: key, ddir: nextDir })
  }

  const activeTab: Tab = ui.mode === 'rivals' ? 'general' : ui.tab
  const groups = activeTab === 'cards' ? CARD_GROUPS : GENERAL_GROUPS
  const sortKey: StatKey = ui.sort && groups.some((g) => g.columns.some((c) => c.key === ui.sort))
    ? ui.sort
    : DEFAULT_SORT[activeTab === 'cards' ? 'cards' : 'general']

  const ranking = useMemo(() => {
    if (activeTab === 'debuts') return []
    const list = entries.filter((entry) => (activeTab === 'cards' ? entry.stats.yellow + entry.stats.red > 0 : entry.stats.rows > 0))
    const factor = ui.dir === 'asc' ? 1 : -1
    return list.sort((a, b) =>
      factor * (a.stats[sortKey] - b.stats[sortKey])
      || b.stats.appearances - a.stats.appearances
      || getPersonDisplayName(a.player).localeCompare(getPersonDisplayName(b.player), 'pl')
    )
  }, [entries, activeTab, sortKey, ui.dir])

  const summary = useMemo(() => {
    let playersCount = 0
    let appearances = 0
    let goals = 0
    for (const entry of entries) {
      if (entry.stats.appearances > 0) playersCount += 1
      appearances += entry.stats.appearances
      goals += entry.stats.goals
    }
    return { playersCount, appearances, goals }
  }, [entries])

  const activeFilterCount = countActiveMatchFilters(filters) + (ui.q.trim() ? 1 : 0) + (ui.status !== 'all' ? 1 : 0)

  function clearFilters() {
    update({ ...EMPTY_MATCH_FILTERS, q: '', status: 'all' })
  }

  function changeSort(key: StatKey) {
    if (key === sortKey) update({ sort: key, dir: ui.dir === 'desc' ? 'asc' : 'desc' })
    else update({ sort: key, dir: 'desc' })
  }

  const tabs: KvTab<Tab>[] = ui.mode === 'poland'
    ? [
        { key: 'debuts', label: 'Debiuty', icon: (cls) => <ShirtIcon className={cls} /> },
        { key: 'general', label: 'Ogólne', icon: (cls) => <PitchIcon className={cls} /> },
        { key: 'cards', label: 'Kartki', icon: (cls) => <YellowCardIcon className={cls} />, keepIconColors: true },
      ]
    : [{ key: 'general', label: 'Ogólne', icon: (cls) => <PitchIcon className={cls} /> }]

  const title = ui.mode === 'poland' ? 'Piłkarze reprezentacji Polski' : 'Rywale reprezentacji Polski'

  // -------------------------------------------------------------------------
  // Render: belka (Debiuty)
  // -------------------------------------------------------------------------

  function renderDebutRow(entry: DebutEntry) {
    const coach = entry.debut.match.polandCoach
    return (
      <SmartPrefetchLink
        key={entry.player.id}
        href={`${basePath}/${entry.player.id}`}
        className={`kv-row ${DEBUT_GRID} py-2 pl-2 pr-3 text-[15px] ${ui.status === 'mark' && entry.player.is_active ? 'kv-marked' : ''}`}
      >
        <span className="text-right text-[14px] font-bold tabular-nums text-[var(--kv-text-muted)]" title="Numer debiutanta">{entry.number}.</span>
        <span className="kv-chip inline-flex w-fit items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(entry.debut.match.date)}</span>
        <span className="min-w-0 leading-tight">
          <span className="font-bold">{getPersonDisplayName(entry.player)}</span>
          {entry.player.death_date ? <span className="ml-1 font-black text-[var(--kv-text-subtle)]">†</span> : null}
          {coach ? <span className="text-[13px] text-[var(--kv-text-muted)]" title="Trener przy debiucie"> ({coach})</span> : null}
        </span>
        <span className="whitespace-nowrap text-center text-[13px] tabular-nums text-[var(--kv-text-muted)]">{entry.age !== null ? formatAge(entry.age) : '–'}</span>
        <span className="flex items-center justify-center gap-0.5" title={entry.debutGoals > 0 ? `Gole w debiucie: ${entry.debutGoals}` : undefined}>
          {entry.debutGoals > 2 ? (
            <>
              <GoalIcon className="h-4 w-4" />
              <span className="text-[13px] font-bold">×{entry.debutGoals}</span>
            </>
          ) : Array.from({ length: entry.debutGoals }, (_, i) => <GoalIcon key={i} className="h-4 w-4" />)}
        </span>
        <span className="flex items-center justify-center gap-0.5">
          {Array.from({ length: entry.debutYellow }, (_, i) => <YellowCardIcon key={`y${i}`} className="h-4 w-4" />)}
          {Array.from({ length: entry.debutRed }, (_, i) => <RedCardIcon key={`r${i}`} className="h-4 w-4" />)}
        </span>
        <span className="flex justify-center"><ScoreWithFlags row={entry.debut} /></span>
        <span className="flex items-center justify-end gap-3 text-[14px] font-semibold tabular-nums" title="Dorobek w reprezentacji: mecze / gole">
          <span className="inline-flex items-center gap-1"><PitchIcon className="h-4 w-4 text-[var(--kv-icon)]" />{entry.career.appearances}</span>
          <span className="inline-flex items-center gap-1"><GoalIcon className="h-4 w-4" />{entry.career.goals}</span>
        </span>
        <span aria-hidden />
      </SmartPrefetchLink>
    )
  }

  function renderDebutHeader(list: DebutEntry[]) {
    let goals = 0
    let yellow = 0
    let red = 0
    let ageSum = 0
    let ageCount = 0
    for (const entry of list) {
      goals += entry.debutGoals
      yellow += entry.debutYellow
      red += entry.debutRed
      if (entry.ageDays !== null) {
        ageSum += entry.ageDays
        ageCount += 1
      }
    }
    const avgDays = ageCount > 0 ? Math.round(ageSum / ageCount) : null
    const avgLabel = avgDays !== null ? `${Math.floor(avgDays / 365.2425)} l. ${Math.round(avgDays % 365.2425)} dni` : '–'

    const header = (key: DebutSortKey, label: string, title: string, className = '') => {
      const isActive = debutSortKey === key
      return (
        <button
          type="button"
          title={title}
          aria-pressed={isActive}
          onClick={(event) => {
            event.preventDefault()
            event.stopPropagation()
            changeDebutSort(key)
          }}
          className={`rounded-md py-0.5 pl-1 pr-3.5 text-center font-bold transition-colors hover:bg-[var(--kv-row-bg-hover)] ${isActive ? 'text-[var(--kv-green-bright)]' : 'text-[var(--kv-text-muted)]'} ${className.includes('justify-self-') ? '' : 'justify-self-center'} ${className}`}
        >
          {/* Rozmiar na spanie: globalne `button { font: inherit }` nadpisuje klasy tekstu na <button>.
              Przycisk ma szerokość napisu, a strzałka stoi tuż za ostatnim słowem (bez zmiany wysokości belki). */}
          <span className="relative inline-block text-[13px] leading-tight">
            {label}
            {isActive ? (
              <span aria-hidden className="pointer-events-none absolute bottom-[0.2em] left-full ml-1 text-[9px] leading-none">
                {debutSortDir === 'asc' ? '▲' : '▼'}
              </span>
            ) : null}
          </span>
        </button>
      )
    }

    if (ui.dgroup === 'match') {
      return (
        <div className={`${MATCH_GRID} w-full`}>
          <span />
          <span />
          {header('count', 'Liczba debiutantów', `${formatNumber(list.length)} ${debutantsWord(list.length)}`)}
          <span />
          <span />
          {header('goals', 'Gole debiutantów', `${formatNumber(goals)} ${pluralPl(goals, 'gol', 'gole', 'goli')}`)}
          <span />
        </div>
      )
    }

    return (
      <div className={`${DEBUT_GRID} w-full`}>
        {ui.dgroup === 'none' ? (
          <>
            {header('number', 'Data debiutu', `${formatNumber(list.length)} ${debutantsWord(list.length)}`, 'col-span-2')}
            <span />
          </>
        ) : (
          <>
            {header('year', ui.dgroup === 'decade' ? 'Dekada' : 'Rok', ui.dgroup === 'decade' ? 'Kolejność dekad' : 'Kolejność lat', 'col-span-2')}
            {header('count', 'Liczba debiutantów', `${formatNumber(list.length)} ${debutantsWord(list.length)}`, 'justify-self-start')}
          </>
        )}
        {header('age', 'Wiek', `Średni wiek debiutanta: ${avgLabel}`)}
        {header('goals', 'Gole w debiucie', `${formatNumber(goals)} ${pluralPl(goals, 'gol', 'gole', 'goli')}`)}
        {header('cards', 'Kartki w debiucie', `${formatNumber(yellow)} ${pluralPl(yellow, 'żółta', 'żółte', 'żółtych')} / ${formatNumber(red)} ${pluralPl(red, 'czerwona', 'czerwone', 'czerwonych')}`)}
        <span />
        <span />
        <span />
      </div>
    )
  }

  function formatAgeDays(days: number | null): string {
    if (days === null) return '–'
    const years = Math.floor(days / 365.2425)
    return `${years} l. ${Math.round(days - years * 365.2425)} dni`
  }

  // Belka grupy (rok / dekada) z sumami w tych samych kolumnach co wiersze zawodników.
  function renderDebutGroup(group: DebutGroup) {
    const isOpen = openBars.has(group.key)
    return (
      <details key={group.key} open={isOpen} className="group">
        <summary
          onClick={(event) => {
            event.preventDefault()
            toggleBar(group.key)
          }}
          className={`kv-bar ${DEBUT_GRID} min-h-[44px] cursor-pointer list-none rounded-none py-1.5 pl-1.5 pr-3 marker:content-none`}
        >
          <span className="col-span-2 whitespace-nowrap pl-2 font-barlow text-[20px] font-bold tabular-nums">{group.label}</span>
          <span className={`text-[14px] text-[var(--kv-text-muted)]`}>
            <span className="text-[17px] font-bold tabular-nums text-[var(--kv-text)]">{group.entries.length}</span> {debutantsWord(group.entries.length)}
          </span>
          <span className={`whitespace-nowrap text-center text-[13px] tabular-nums text-[var(--kv-text-muted)]`} title="Średni wiek debiutanta">
            {formatAgeDays(group.avgAgeDays)}
          </span>
          <span className={`text-center text-[15px] font-bold tabular-nums`} title="Gole w debiucie">{group.goals}</span>
          <span className={`text-center text-[15px] font-bold tabular-nums`} title="Kartki w debiucie: żółte / czerwone">
            {group.yellow} / {group.red}
          </span>
          <span />
          <span />
          <KvChevronCircle />
        </summary>
        {isOpen ? group.entries.map((entry) => renderDebutRow(entry)) : null}
      </details>
    )
  }

  // Belka meczu (widok „Wg meczu”); po rozwinięciu — debiutanci z tego meczu.
  function renderMatchGroup(group: DebutGroup) {
    const match = group.match
    if (!match) return null
    const isOpen = openBars.has(group.key)
    const coach = match.match.polandCoach
    const competition = getCompetitionDisplay(match.match.competitionName)
    const showLevel = shouldShowMatchLevel(match.match.competitionName, match.match.levelName)
    return (
      <details key={group.key} open={isOpen} className="group">
        <summary
          onClick={(event) => {
            event.preventDefault()
            toggleBar(group.key)
          }}
          className={`kv-bar ${MATCH_GRID} min-h-[44px] cursor-pointer list-none rounded-none py-1.5 pl-1.5 pr-3 marker:content-none`}
        >
          <span className="pl-2">
            <span className="kv-chip inline-flex items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(match.match.date)}</span>
          </span>
          <span className="min-w-0 leading-tight">
            <span className="text-[16px] font-bold">{group.label}</span>
            {coach ? <span className="text-[13px] text-[var(--kv-text-muted)]" title="Trener Polski"> ({coach})</span> : null}
          </span>
          <span
            className="text-center text-[14px] text-[var(--kv-text-muted)]"
            title={(() => {
              const starters = group.entries.filter((entry) => entry.debut.isStarting === true).length
              const subs = group.entries.filter((entry) => entry.debut.isStarting === false).length
              const unknown = group.entries.length - starters - subs
              return `W pierwszym składzie: ${starters}, z ławki: ${subs}${unknown > 0 ? `, brak danych: ${unknown}` : ''}`
            })()}
          >
            <span className="text-[17px] font-bold tabular-nums text-[var(--kv-text)]">{group.entries.length}</span> {debutantsWord(group.entries.length)}
          </span>
          <span className="truncate text-center text-[12px] font-semibold text-[var(--kv-text-muted)]" title={getCompetitionLevelTooltip(match.match.competitionName, match.match.levelName)}>
            {competition.label}{showLevel ? ` / ${match.match.levelName}` : ''}
          </span>
          <span className="flex justify-center"><ScoreWithFlags row={match} /></span>
          <span className="flex items-center justify-center gap-0.5" title={`Gole debiutantów: ${group.goals}`}>
            {group.goals > 3 ? (
              <>
                <GoalIcon className="h-4 w-4" />
                <span className="text-[13px] font-bold">×{group.goals}</span>
              </>
            ) : Array.from({ length: group.goals }, (_, i) => <GoalIcon key={i} className="h-4 w-4" />)}
          </span>
          <KvChevronCircle />
        </summary>
        {isOpen ? group.entries.map((entry) => renderDebutRow(entry)) : null}
      </details>
    )
  }

  // -------------------------------------------------------------------------
  // Render: ranking (Ogólne / Kartki)
  // -------------------------------------------------------------------------

  const gridTemplate = `2.5rem minmax(12rem,1fr) ${groups.map((g) => `${g.columns.length * COL_WIDTH_REM}rem`).join(' ')}`

  function renderRanking() {
    const visible = ranking.slice(0, visibleCount)
    const withAppearance = ranking.filter((entry) => entry.stats.appearances > 0).length
    const benchOnly = ranking.length - withAppearance
    return (
      <div className="overflow-x-auto">
        <div className="min-w-[44rem]">
          <div className="overflow-hidden rounded-xl">
            {/* Górna belka bloku z nagłówkami kolumn — jak rozwinięta belka „Wszyscy” w Debiutach. */}
            <div className="kv-bar grid items-end gap-x-3 rounded-t-xl py-2 pl-3 pr-4" style={{ gridTemplateColumns: gridTemplate }}>
              <span />
              <span className="self-center text-[13px] font-semibold text-[var(--kv-text-muted)]">
                {`${formatNumber(withAppearance)} zawodników${benchOnly > 0 ? ` + ${formatNumber(benchOnly)} bez występu` : ''}`}
              </span>
              {groups.map((group) => (
                <div key={group.label} className="flex flex-col items-stretch">
                  <span className="mb-1 text-center text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">{group.label}</span>
                  <div className="kv-chip flex rounded-lg">
                    {group.columns.map((column, index) => {
                      const isActive = column.key === sortKey
                      return (
                        <Fragment key={column.key}>
                          {index > 0 ? <KvDivider className="h-auto self-stretch" /> : null}
                          <button
                            type="button"
                            onClick={() => changeSort(column.key)}
                            title={`${column.title} — sortuj`}
                            aria-pressed={isActive}
                            className={`flex flex-1 flex-col items-center gap-0.5 rounded-lg px-1 py-1 font-semibold transition-colors hover:bg-[var(--kv-row-bg-hover)] ${isActive ? 'text-[var(--kv-green-bright)]' : 'text-[var(--kv-text-muted)]'}`}
                          >
                            {column.icon}
                            <span className="whitespace-nowrap text-[12px]">
                              {column.label}
                              {isActive ? (ui.dir === 'asc' ? ' ▲' : ' ▼') : ''}
                            </span>
                          </button>
                        </Fragment>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="overflow-hidden rounded-b-xl border-x border-b border-[var(--kv-bar-border)]">
              {visible.map((entry, index) => {
                const isExpanded = expandedPlayerId === entry.player.id
                return (
                  <Fragment key={entry.player.id}>
                    <div
                      role="button"
                      tabIndex={0}
                      aria-expanded={isExpanded}
                      onClick={() => setExpandedPlayerId(isExpanded ? null : entry.player.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          setExpandedPlayerId(isExpanded ? null : entry.player.id)
                        }
                      }}
                      className={`kv-row grid min-h-[42px] cursor-pointer items-center gap-x-3 px-4 py-1.5 ${ui.status === 'mark' && entry.player.is_active ? 'kv-marked' : ''}`}
                      style={{ gridTemplateColumns: gridTemplate }}
                    >
                      <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{index + 1}</span>
                      <PlayerName player={entry.player} basePath={basePath} flags={ui.mode === 'rivals' ? entry.teams : undefined} />
                      {groups.map((group) => (
                        <div key={group.label} className="flex">
                          {group.columns.map((column, colIndex) => (
                            <Fragment key={column.key}>
                              {colIndex > 0 ? <KvDivider className="h-5 self-center" /> : null}
                              <span
                                className={`flex-1 text-center text-[17px] tabular-nums ${column.key === sortKey ? 'font-bold text-[var(--kv-text)]' : 'font-semibold text-[var(--kv-text-muted)]'}`}
                              >
                                {formatNumber(entry.stats[column.key])}
                              </span>
                            </Fragment>
                          ))}
                        </div>
                      ))}
                    </div>
                    {isExpanded ? (
                      // Mecze zawodnika: wcięte i lekko ciemniejsze niż wiersze zawodników.
                      <div
                        className="border-t border-[var(--kv-row-border)] pl-8 [&_.kv-row]:bg-transparent! [&_.kv-row:hover]:bg-[var(--kv-row-bg-hover)]!"
                        style={{ backgroundColor: 'var(--kv-row-bg)', backgroundImage: 'linear-gradient(var(--kv-marked-shade), var(--kv-marked-shade))' }}
                      >
                        <PlayerMatchesList rows={[...entry.filteredRows].sort((a, b) => b.match.date.localeCompare(a.match.date))} />
                      </div>
                    ) : null}
                  </Fragment>
                )
              })}
            </div>
          </div>
          <ShowMoreButton remaining={ranking.length - visible.length} onClick={() => setVisibleCount((count) => count + PAGE_SIZE)} />
        </div>
      </div>
    )
  }
  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <main className="kadra-v2 font-barlow min-h-screen px-4 pb-32 pt-8 sm:px-8">
      <div className="mx-auto max-w-[80rem]">
        <KvPageHeader
          title={title}
          aside={
            <KvStatsBox
              icon={<ShirtIcon className="h-9 w-9 shrink-0 text-[var(--kv-icon)]" />}
              items={[
                { value: formatNumber(summary.playersCount), label: 'Zawodnicy', title: 'Zawodnicy z co najmniej jednym występem (wg filtrów)' },
                { value: formatNumber(summary.appearances), label: 'Występy', title: 'Suma występów (wg filtrów)' },
                { value: formatNumber(summary.goals), label: 'Gole', title: ui.mode === 'poland' ? 'Gole dla Polski (wg filtrów)' : 'Gole przeciw Polsce (wg filtrów)' },
              ]}
            />
          }
        >
          <div className="kv-panel mt-3 inline-flex rounded-xl p-1" role="group" aria-label="Polska / Rywale">
            {([
              { key: 'poland', label: 'Polska' },
              { key: 'rivals', label: 'Rywale' },
            ] as const).map((option) => (
              <button
                key={option.key}
                type="button"
                aria-pressed={ui.mode === option.key}
                onMouseEnter={() => onModeNeeded?.(option.key)}
                onFocus={() => onModeNeeded?.(option.key)}
                onClick={() => {
                  if (ui.mode === option.key) return
                  setExpandedPlayerId(null)
                  update({ mode: option.key, team: null, sort: null, dir: 'desc' }, true)
                }}
                className={`rounded-lg px-5 py-1.5 text-[16px] font-bold transition-colors ${ui.mode === option.key ? 'kv-tab kv-tab--active' : 'text-[var(--kv-text-muted)] hover:text-[var(--kv-text)]'}`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </KvPageHeader>

        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
          <aside className="kv-panel shrink-0 space-y-3 rounded-2xl p-3 lg:sticky lg:top-4 lg:w-[15rem]">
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
              onClick={clearFilters}
              disabled={activeFilterCount === 0}
              className="kv-tab w-full rounded-lg px-3 py-1.5 transition-opacity disabled:cursor-default disabled:opacity-45"
            >
              <span className="text-[14px] font-semibold">Skasuj filtry{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
            </button>

            <MatchFiltersPanel
              state={filters}
              options={filterOptions}
              onChange={(patch) => update(patch)}
              onVenueSelect={selectVenue}
              periodTitle={activeTab === 'debuts' ? 'Okres (rok debiutu)' : 'Okres'}
              showTeam={ui.mode === 'rivals'}
              afterPeriod={
                <FilterGroup>
                  <FilterSection title="Status">
                    <div className="grid grid-cols-[auto_1fr] gap-1">
                      <FilterChip active={ui.status === 'all'} onClick={() => update({ status: 'all' })}>Wszyscy</FilterChip>
                      <FilterChip active={ui.status === 'mark'} onClick={() => update({ status: 'mark' })} title="Wyróżnij zieloną ramką osoby oznaczone w bazie jako aktywne">Zaznacz aktywnych</FilterChip>
                      <span className="col-span-2 flex">
                        <FilterChip grow active={ui.status === 'active'} onClick={() => update({ status: 'active' })} title="Tylko osoby oznaczone w bazie jako aktywne">Pokaż tylko aktywnych</FilterChip>
                      </span>
                    </div>
                  </FilterSection>
                </FilterGroup>
              }
            />
          </aside>

          <div className="min-w-0 flex-1">
            <KvTabs
              tabs={tabs}
              active={activeTab}
              ariaLabel="Widok listy piłkarzy"
              onChange={(tab) => {
                setExpandedPlayerId(null)
                update({ tab, sort: null, dir: 'desc' }, true)
              }}
            />

            <section className="kv-panel space-y-2 rounded-2xl rounded-tl-none p-3 sm:p-4">
              {modeDataStatus !== 'ready' ? (
                <div className="px-6 py-12 text-center text-[16px] text-[var(--kv-text-muted)]">
                  {modeDataStatus === 'error'
                    ? 'Nie udało się wczytać danych. Odśwież stronę.'
                    : ui.mode === 'rivals' ? 'Wczytywanie rywali…' : 'Wczytywanie piłkarzy…'}
                </div>
              ) : activeTab === 'debuts' ? (
                debuts.length === 0 ? (
                  <div className="px-6 py-12 text-center text-[var(--kv-text-muted)]">Brak debiutów pasujących do filtrów.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <div className="min-w-[52rem] space-y-2">
                      {/* Pasek widoku: sposób ułożenia listy (filtry są w lewym panelu, sortowanie w nagłówkach). */}
                      <div className="flex items-center gap-2 rounded-lg border border-[var(--kv-row-border)] bg-[var(--kv-chip-bg)] px-2.5 py-1.5" role="group" aria-label="Widok listy debiutów">
                        <span className="text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">Widok</span>
                        {([
                          { key: 'none', label: 'Wszyscy' },
                          { key: 'year', label: 'Wg lat' },
                          { key: 'decade', label: 'Wg dekad' },
                          { key: 'match', label: 'Wg meczu' },
                        ] as const).map((option) => (
                          <FilterChip key={option.key} active={ui.dgroup === option.key} onClick={() => update({ dgroup: option.key })}>
                            {option.label}
                          </FilterChip>
                        ))}
                      </div>

                      <div className="overflow-hidden rounded-xl">
                        <div className="kv-bar min-h-[48px] rounded-t-xl py-1.5 pl-1.5 pr-3">{renderDebutHeader(debuts)}</div>
                        <div className="overflow-hidden rounded-b-xl border-x border-b border-[var(--kv-bar-border)]">
                          {ui.dgroup === 'none' ? (
                            <>
                              {sortedDebuts.slice(0, visibleCount).map((entry) => renderDebutRow(entry))}
                              {debuts.length > visibleCount ? (
                                <div className="kv-row pb-3">
                                  <ShowMoreButton remaining={debuts.length - visibleCount} onClick={() => setVisibleCount((count) => count + PAGE_SIZE)} />
                                </div>
                              ) : null}
                            </>
                          ) : (
                            debutGroups.map((group) => (ui.dgroup === 'match' ? renderMatchGroup(group) : renderDebutGroup(group)))
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              ) : ranking.length === 0 ? (
                <div className="px-6 py-12 text-center text-[var(--kv-text-muted)]">Brak zawodników pasujących do filtrów.</div>
              ) : (
                renderRanking()
              )}
            </section>
          </div>
        </div>
      </div>
    </main>
  )
}
