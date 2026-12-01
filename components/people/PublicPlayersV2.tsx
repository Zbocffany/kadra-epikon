'use client'

import { Fragment, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import CountryFlag from '@/components/CountryFlag'
import { AssistIcon, GoalIcon, RedCardIcon, SecondYellowCardIcon, YellowCardIcon } from '@/components/icons'
import BenchIcon from '@/components/icons/BenchIcon'
import ClockIcon from '@/components/icons/ClockIcon'
import { PitchIcon, ShirtIcon } from '@/components/kadra-v2/KadraV2Icons'
import { KvChevronCircle, KvDivider, type KvTab } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvCardLayout, KvModeSwitch, KvPanelMessage, KvShowMore, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
import { activeFilterChips, FilterChip, FilterPanelSection, KvClearFiltersButton, KvFilterSearch, MatchFiltersPanel, type VenueLevel } from '@/components/kadra-v2/KadraV2Filters'
import { infoTooltip } from '@/components/kadra-v2/KadraV2Tooltip'
import { KV_HEAD_HEIGHT, KV_ORDER_AGE, KV_ORDER_DATE, KV_RESPONSIVE_GRID, kvGridStyle, KvHeadGroup, KvMobileSort, KvSortHintIcon, type KvMobileSortOption, type KvOrderLabels } from '@/components/kadra-v2/KadraV2Table'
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
import { displayName as getPersonDisplayName, POLISH_COLLATOR, shortDisplayName } from '@/lib/public/people'
import type { PlayerRow, PlayersMode, PublicPlayer } from '@/lib/public/players/players'

// ---------------------------------------------------------------------------
// Typy i stan w URL
// ---------------------------------------------------------------------------

type Mode = PlayersMode
// Kolejność zakładek: Ogólne (domyślna), Gole, Debiuty, Kartki.
type Tab = 'general' | 'goals' | 'debuts' | 'cards'
type RankTab = Exclude<Tab, 'debuts'>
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
  // Wyliczane: żółte na mecz (żółte / występy) i co ile minut żółta (minuty / żółte; brak żółtych = null);
  // gole na mecz, co ile minut gol (brak goli = null), gole + asysty.
  | 'yellowPerMatch'
  | 'minutesPerYellow'
  | 'goalsPerMatch'
  | 'minutesPerGoal'
  | 'goalsAssists'

type PlayerStats = Record<Exclude<StatKey, 'minutesPerYellow' | 'minutesPerGoal'>, number> & {
  rows: number
  minutesPerYellow: number | null
  minutesPerGoal: number | null
}

// Filtry meczów (comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp) — wspólne dla kart V2.
type UiState = MatchFilterState & {
  mode: Mode
  tab: Tab
  q: string
  // Status: filtr (tylko aktywni) i osobno wyróżnienie aktywnych na liście (zielona ramka — nie filtr).
  status: 'all' | 'active'
  mark: boolean
  sort: StatKey | null
  dir: SortDir
  dsort: DebutSortKey | null
  ddir: SortDir
  dgroup: DebutGrouping
  // Widok listy (Ogólne, Kartki): „>1” = więcej niż jeden występ; tylko reprezentanci Polski: „>5” = więcej niż pięć
  // występów; tylko w Ogólnych reprezentantów Polski: „>0” = co najmniej jeden występ, „0” = bez występu, ale w kadrze
  // meczowej (na ławce); tylko w Kartkach: „Bez żółtej” = co najmniej jeden występ i żadnej żółtej kartki.
  // Liczone po filtrach.
  listView: ListView
  // Kartki: „Po 1970” — tylko mecze od CARDS_SINCE (łączy się z każdym widokiem).
  since1970: boolean
  // Gole: „Bez bramkarzy” / „Bramkarze” — tylko mecze zagrane w polu / w bramce (pozycja w meczu).
  keepers: Keepers
  // Telefon: statystyka w kolumnie zmiennej, gdy „Pokaż” wskazuje kolumnę stałą (Mecze, Data debiutu, Rok…) —
  // ostatnio wybrana, żeby kolumna nie skakała; brak = domyślna dla zakładki.
  show: ShowKey | null
}

type ListView = 'all' | 'multi' | 'over5' | 'played' | 'zero' | 'noyellow' | 'nogoal'
const LIST_VIEWS: readonly ListView[] = ['multi', 'over5', 'played', 'zero', 'noyellow', 'nogoal']
// Gole: przełączniki pozycji (łączą się z każdym widokiem) — liczone tylko mecze w polu albo tylko w bramce.
type Keepers = 'all' | 'outfield' | 'only'

// Kartki: żółte i czerwone kartki od 31 maja 1970 r. (MŚ w Meksyku) — „Po 1970” liczy tylko mecze od tego dnia.
const CARDS_SINCE = '1970-05-31'
const CARDS_SINCE_TITLE = 'Tylko mecze od 31 maja 1970 r. — od tego dnia obowiązują żółte i czerwone kartki (wprowadzone na mistrzostwach świata w Meksyku; pierwsza żółta w meczu otwarcia Meksyk – ZSRR). Łączy się z każdym widokiem.'

type DebutGrouping = 'none' | 'year' | 'decade' | 'match'

type DebutSortKey = 'number' | 'year' | 'count' | 'age' | 'goals' | 'cards'
const DEBUT_SORT_KEYS: readonly DebutSortKey[] = ['number', 'year', 'count', 'age', 'goals', 'cards']

const STAT_KEYS: readonly StatKey[] = ['appearances', 'minutes', 'bench', 'goals', 'goalsPerMatch', 'minutesPerGoal', 'assists', 'goalsAssists', 'yellow', 'yellowPerMatch', 'minutesPerYellow', 'red', 'redDirect', 'redSecondYellow']
const DEFAULT_SORT: Record<RankTab, StatKey> = { general: 'appearances', goals: 'goals', cards: 'yellow' }

// Debiuty — statystyki, które mogą stać w kolumnie zmiennej na telefonie.
type DebutStat = 'age' | 'goals' | 'cards'
const DEBUT_STATS: readonly DebutStat[] = ['age', 'goals', 'cards']
function isDebutStat(key: string): key is DebutStat {
  return (DEBUT_STATS as readonly string[]).includes(key)
}
type ShowKey = StatKey | DebutStat
const SHOW_KEYS: readonly ShowKey[] = [...STAT_KEYS, 'age', 'cards']

function parseList<T extends string>(raw: string | null, allowed: readonly T[]): T[] {
  if (!raw) return []
  return raw.split(',').filter((v): v is T => (allowed as readonly string[]).includes(v))
}

function parseUiState(search: string): UiState {
  const params = new URLSearchParams(search)
  const mode: Mode = params.get('playerMode') === 'rivals' ? 'rivals' : 'poland'
  const rawTab = params.get('tab')
  // Rywale: Ogólne, Gole, Kartki (bez Debiutów).
  const tab: Tab = rawTab === 'goals' || rawTab === 'cards' || (rawTab === 'debuts' && mode === 'poland') ? rawTab : 'general'
  const rawSort = params.get('sort')
  return {
    ...readMatchFilters(params),
    mode,
    tab,
    q: params.get('q') ?? '',
    status: params.get('status') === 'active' ? 'active' : 'all',
    // Dawny adres `status=mark` = samo wyróżnienie.
    mark: params.get('mark') === '1' || params.get('status') === 'mark',
    sort: rawSort && (STAT_KEYS as readonly string[]).includes(rawSort) ? (rawSort as StatKey) : null,
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
    dsort: parseList(params.get('dsort'), DEBUT_SORT_KEYS)[0] ?? null,
    ddir: params.get('ddir') === 'asc' ? 'asc' : 'desc',
    dgroup: (['year', 'decade', 'match'] as const).find((value) => value === params.get('dgroup')) ?? 'none',
    listView: LIST_VIEWS.find((view) => view === params.get('view')) ?? 'all',
    since1970: params.get('since1970') === '1',
    keepers: params.get('gk') === 'outfield' ? 'outfield' : params.get('gk') === 'only' ? 'only' : 'all',
    show: SHOW_KEYS.find((key) => key === params.get('show')) ?? null,
  }
}

function buildSearch(state: UiState): string {
  const params = new URLSearchParams()
  if (state.mode === 'rivals') params.set('playerMode', 'rivals')
  if (state.tab !== 'general') params.set('tab', state.tab)
  if (state.q.trim()) params.set('q', state.q.trim())
  if (state.status !== 'all') params.set('status', state.status)
  if (state.mark) params.set('mark', '1')
  writeMatchFilters(params, state)
  if (state.sort) params.set('sort', state.sort)
  if (state.sort && state.dir === 'asc') params.set('dir', 'asc')
  if (state.dsort) params.set('dsort', state.dsort)
  if (state.dsort && state.ddir === 'asc') params.set('ddir', 'asc')
  if (state.mode === 'poland' && state.dgroup !== 'none') params.set('dgroup', state.dgroup)
  if (state.listView !== 'all') params.set('view', state.listView)
  if (state.since1970) params.set('since1970', '1')
  if (state.keepers !== 'all') params.set('gk', state.keepers)
  if (state.show) params.set('show', state.show)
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
function isPlayerHome(row: PlayerRow): boolean {
  return row.side === 1 ? true : row.side === 2 ? false : row.match.polandSide !== 2
}

function opponentName(row: PlayerRow): string {
  return isPlayerHome(row) ? row.match.awayTeamName : row.match.homeTeamName
}

function opponentFifa(row: PlayerRow): string | null {
  return isPlayerHome(row) ? row.match.awayFifa : row.match.homeFifa
}

function emptyStats(): PlayerStats {
  return {
    rows: 0, appearances: 0, minutes: 0, bench: 0, goals: 0, goalsPerMatch: 0, minutesPerGoal: null, assists: 0, goalsAssists: 0,
    yellow: 0, yellowPerMatch: 0, minutesPerYellow: null, red: 0, redDirect: 0, redSecondYellow: 0,
  }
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
  stats.yellowPerMatch = stats.appearances > 0 ? stats.yellow / stats.appearances : 0
  stats.minutesPerYellow = stats.yellow > 0 ? stats.minutes / stats.yellow : null
  stats.goalsPerMatch = stats.appearances > 0 ? stats.goals / stats.appearances : 0
  stats.minutesPerGoal = stats.goals > 0 ? stats.minutes / stats.goals : null
  stats.goalsAssists = stats.goals + stats.assists
  return stats
}

// Wartość w komórce: średnia na mecz z dwoma miejscami po przecinku, minuty zaokrąglone, brak — „–”.
function formatStat(stats: PlayerStats, key: StatKey): string {
  const value = stats[key]
  if (value === null) return '–'
  if (key === 'yellowPerMatch' || key === 'goalsPerMatch') return value.toFixed(2).replace('.', ',')
  return formatNumber(Math.round(value))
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

const ICON = 'h-4 w-4'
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

const GOAL_GROUPS: StatGroup[] = [
  { label: 'Występy', columns: [COL_APPEARANCES] },
  {
    label: 'Gole',
    columns: [
      { key: 'goals', label: 'Gole', title: 'Gole (także z rzutów karnych; bez samobójczych)', icon: <GoalIcon className={ICON} /> },
      { key: 'goalsPerMatch', label: 'Śr. na mecz', title: 'Gole średnio na mecz (gole / występy)', icon: null },
      { key: 'minutesPerGoal', label: 'Gol/min', title: 'Co ile rozegranych minut gol (minuty / gole)', icon: null },
      { key: 'assists', label: 'Asysty', title: 'Asysty', icon: <AssistIcon className={ICON} /> },
      { key: 'goalsAssists', label: 'Gole+asysty', title: 'Gole i asysty razem', icon: null },
    ],
  },
]

const CARD_GROUPS: StatGroup[] = [
  { label: 'Występy', columns: [COL_APPEARANCES] },
  {
    label: 'Kartki',
    columns: [
      { key: 'yellow', label: 'Żółte', title: 'Żółte kartki', icon: <YellowCardIcon className={ICON} /> },
      { key: 'yellowPerMatch', label: 'Śr. na mecz', title: 'Żółte kartki średnio na mecz (żółte / występy)', icon: null },
      { key: 'minutesPerYellow', label: 'Żółta/min', title: 'Co ile rozegranych minut żółta kartka (minuty / żółte)', icon: null },
      { key: 'red', label: 'Czerwone', title: 'Czerwone kartki łącznie', icon: <RedCardIcon className={ICON} /> },
      { key: 'redDirect', label: 'Bezpośr.', title: 'Czerwone kartki bezpośrednie', icon: <RedCardIcon className={ICON} /> },
      { key: 'redSecondYellow', label: '2. żółta', title: 'Czerwone kartki za drugą żółtą', icon: <SecondYellowCardIcon className={ICON} /> },
    ],
  },
]

const RANK_GROUPS: Record<RankTab, StatGroup[]> = { general: GENERAL_GROUPS, goals: GOAL_GROUPS, cards: CARD_GROUPS }
// Rywale — Ogólne bez Ławki (dla rywali nie ma danych o ławce, zawsze zero).
const GENERAL_GROUPS_RIVALS: StatGroup[] = GENERAL_GROUPS.map((group) => ({ ...group, columns: group.columns.filter((column) => column.key !== 'bench') }))

// Ikona obok napisu w jednej linii (np. „Czerwone ▼”) — kolumna 5,5 rem.
const COL_WIDTH_REM = 5.5

// Telefon (poniżej md): kolumna stała (Mecze) + kolumna zmienna — statystyka wybrana w „Pokaż” (według niej
// ułożona jest lista). Gdy „Pokaż” wskazuje kolumnę stałą, zmienna zostaje przy ostatnio wybranej (`show`),
// na start — MOBILE_COMPANION. Pozostałe liczby — w pierwszej linijce rozwinięcia wiersza.
const MOBILE_FIXED: StatKey = 'appearances'
const MOBILE_COMPANION: Record<RankTab, StatKey> = { general: 'goals', goals: 'goals', cards: 'yellow' }
const MOBILE_COL_REM = 3.25
// Kolumny z dłuższym napisem w nagłówku — gdy któraś jest widoczna, obie kolumny liczb są szersze.
const MOBILE_WIDE_KEYS: readonly StatKey[] = ['yellowPerMatch', 'minutesPerYellow', 'goalsPerMatch', 'minutesPerGoal', 'goalsAssists']
const MOBILE_WIDE_COL_REM = 4.75
// Pierwszy kierunek po wybraniu statystyki (domyślnie malejąco) i opis kolejności słowami (domyślnie najwięcej / najmniej).
// Żółta/min i Gol/min: mniej minut = częściej — rosnąco to „najczęściej”.
const FREQUENCY_ORDER: KvOrderLabels = { desc: 'najrzadziej', asc: 'najczęściej' }
const FIRST_DIR: Partial<Record<StatKey, SortDir>> = { minutesPerYellow: 'asc', minutesPerGoal: 'asc' }
const ORDER_LABELS: Partial<Record<StatKey, KvOrderLabels>> = { minutesPerYellow: FREQUENCY_ORDER, minutesPerGoal: FREQUENCY_ORDER }
// Nazwy w „Pokaż” — zaczynają się od napisu z nagłówka kolumny.
const POKAZ_LABELS: Record<StatKey, string> = {
  appearances: 'Mecze',
  minutes: 'Minuty',
  bench: 'Ławka (bez wejścia na boisko)',
  goals: 'Gole',
  goalsPerMatch: 'Śr. na mecz (gole)',
  minutesPerGoal: 'Gol/min (co ile minut gol)',
  assists: 'Asysty',
  goalsAssists: 'Gole+asysty',
  yellow: 'Żółte kartki',
  yellowPerMatch: 'Śr. na mecz (żółte kartki)',
  minutesPerYellow: 'Żółta/min (co ile minut żółta)',
  red: 'Czerwone kartki (łącznie)',
  redDirect: 'Bezpośrednie czerwone',
  redSecondYellow: '2. żółta (czerwona)',
}

// ---------------------------------------------------------------------------
// Drobne komponenty
// ---------------------------------------------------------------------------

function ScoreWithFlags({ row }: { row: PlayerRow }) {
  const { match } = row
  const label = match.finalScore ?? '–'
  const borderColor = row.outcome === 'W' ? 'var(--kv-win)' : row.outcome === 'L' ? 'var(--kv-loss)' : 'var(--kv-chip-border)'
  const flagClass = 'h-[12px] w-[18px] md:h-[18px] md:w-[27px] ring-1 ring-neutral-500/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),inset_0_-1px_1px_rgba(0,0,0,0.6),0_1px_2px_rgba(0,0,0,0.7),0_4px_8px_rgba(0,0,0,0.45)]'
  return (
    <span className="inline-flex items-center gap-1.5 md:gap-3">
      <CountryFlag fifaCode={match.homeFifa} countryName={match.homeTeamName} glossy className={flagClass} />
      <span
        className="inline-flex min-w-[2.75rem] items-center justify-center rounded-md border-[1.5px] bg-[var(--kv-score-bg)] px-1.5 py-0.5 text-[14px] font-bold tabular-nums md:min-w-[3rem] md:px-2"
        style={{ borderColor }}
        data-tooltip={match.shootoutScore ? `Karne ${match.shootoutScore}` : undefined}
      >
        {label}
      </span>
      <CountryFlag fifaCode={match.awayFifa} countryName={match.awayTeamName} glossy className={flagClass} />
    </span>
  )
}

function PlayerName({ player, basePath, flags, short }: { player: PublicPlayer; basePath: string; flags?: Array<{ name: string; fifa: string | null }>; short: string }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <SmartPrefetchLink
        href={`${basePath}/${player.id}`}
        onClick={(event) => event.stopPropagation()}
        className="kv-name truncate text-[16px] font-bold hover:text-[var(--kv-green-bright)]"
      >
        {/* Telefon: inicjał imienia i nazwisko. */}
        <span className="md:hidden">{short}</span>
        <span className="max-md:hidden">{getPersonDisplayName(player)}</span>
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
            className="kv-row grid grid-cols-[6.5rem_minmax(0,1fr)_10rem_minmax(0,9rem)_minmax(0,11rem)] items-center gap-3 py-2 pl-6 pr-4 text-[14px] max-lg:grid-cols-[6rem_minmax(0,1fr)_10rem] max-md:grid-cols-[5.25rem_minmax(0,1fr)_auto] max-md:gap-2 max-md:px-2"
          >
            <span className="kv-chip inline-flex w-fit items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(match.date)}</span>
            {/* Telefon: skróty FIFA zamiast pełnych nazw (jedna linijka). */}
            <span className="truncate font-semibold">
              <span className="max-md:hidden">{match.homeTeamName} – {match.awayTeamName}</span>
              <span className="md:hidden">{match.homeFifa ?? match.homeTeamName} – {match.awayFifa ?? match.awayTeamName}</span>
            </span>
            <span className="flex justify-center"><ScoreWithFlags row={row} /></span>
            <span
              className="truncate text-[12px] font-semibold text-[var(--kv-text-muted)] max-lg:hidden"
              data-tooltip={getCompetitionLevelTooltip(match.competitionName, match.levelName)}
            >
              {competition.label}{showLevel ? ` / ${match.levelName}` : ''}
            </span>
            <span className="flex items-center justify-end gap-2 text-[13px] font-semibold tabular-nums max-lg:hidden">
              {row.played ? (
                <span className="text-[var(--kv-text-muted)]" data-tooltip={row.isStarting === false ? 'Wszedł z ławki' : 'Pierwszy skład'}>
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

// Nazwy widoków (pasek „Widok” i pasek karty).
const LIST_VIEW_LABELS: Record<ListView, string> = { all: 'Wszyscy', multi: '>1', over5: '>5', played: '>0', zero: '0', noyellow: 'Bez żółtej', nogoal: 'Bez gola' }
const KEEPERS_LABELS: Record<Keepers, string> = { all: '', outfield: 'Bez bramkarzy', only: 'Bramkarze' }
const DEBUT_VIEW_LABELS: Record<DebutGrouping, string> = { none: 'Wszyscy', year: 'Wg lat', decade: 'Wg dekad', match: 'Wg meczu' }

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
  const [visibleCount, setVisibleCount] = useState(KV_PAGE_SIZE)

  useEffect(() => {
    onModeNeeded?.(ui.mode)
  }, [ui.mode, onModeNeeded])

  const modeDataStatus: PlayersDataStatus = dataStatus[ui.mode]
  const players = data[ui.mode]?.players ?? NO_PLAYERS
  // Telefon: inicjał imienia i nazwisko; gdy ten sam skrót ma kilku zawodników (np. Michał i Marcin Żewłakow) —
  // pełne imię i nazwisko.
  const ambiguousShortNames = useMemo(() => {
    const counts = new Map<string, number>()
    for (const player of players) {
      const short = shortDisplayName(player)
      counts.set(short, (counts.get(short) ?? 0) + 1)
    }
    return new Set([...counts].filter(([, count]) => count > 1).map(([name]) => name))
  }, [players])
  const mobileName = (player: PublicPlayer) => {
    const short = shortDisplayName(player)
    return ambiguousShortNames.has(short) ? getPersonDisplayName(player) : short
  }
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
    setVisibleCount(KV_PAGE_SIZE)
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
  const { comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp } = ui
  const filters = useMemo<MatchFilterState>(
    () => ({ comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp }),
    [comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp]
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

  const cardsSince1970 = ui.mode === 'poland' && ui.tab === 'cards' && ui.since1970
  const goalKeepers: Keepers = ui.mode === 'poland' && ui.tab === 'goals' ? ui.keepers : 'all'
  // Czy działa któryś przełącznik paska „Widok” (łączący się z widokiem).
  const viewToggleOn = cardsSince1970 || goalKeepers !== 'all'
  const entries = useMemo<PlayerEntry[]>(() => {
    return searchedPlayers.map(({ player, modeRows }) => {
      const filteredRows = modeRows.filter((row) =>
        allowed[row.match.idx] === 1
        && (!cardsSince1970 || row.match.date >= CARDS_SINCE)
        && (goalKeepers === 'all' || (goalKeepers === 'only') === (row.position === 'GK'))
      )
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
  }, [searchedPlayers, allowed, ui.mode, cardsSince1970, goalKeepers])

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
  const debutSummary = useMemo(() => {
    let goals = 0
    let ageSum = 0
    let ageCount = 0
    for (const entry of debuts) {
      goals += entry.debutGoals
      if (entry.ageDays !== null) {
        ageSum += entry.ageDays
        ageCount += 1
      }
    }
    return { count: debuts.length, goals, avgAgeDays: ageCount > 0 ? Math.round(ageSum / ageCount) : null }
  }, [debuts])

  // Telefon: kolumna zmienna debiutów — statystyka z „Pokaż”; gdy „Pokaż” wskazuje kolumnę stałą (Data debiutu, Rok,
  // Liczba debiutantów) — ostatnio wybrana (`show`), na start Wiek. Widok „Wg meczu”: zawsze Gole debiutantów.
  const debutVariable: DebutStat = ui.dgroup === 'match'
    ? 'goals'
    : isDebutStat(debutSortKey) ? debutSortKey : DEBUT_STATS.find((stat) => stat === ui.show) ?? 'age'
  const mobileOnlyIf = (key: DebutStat) => (debutVariable === key ? '' : 'max-md:hidden')
  // Szerokości kolumn na telefonie (literalnie — Tailwind generuje tylko pełne nazwy klas).
  // Wiersz: data | nazwisko | zmienna; belka grupy: rok | liczba | zmienna | strzałka; belka meczu: data | rywal | liczba | gole | strzałka.
  const debutRowGrid = debutVariable === 'age' ? 'max-md:grid-cols-[5.25rem_minmax(0,1fr)_5rem]' : 'max-md:grid-cols-[5.25rem_minmax(0,1fr)_3.25rem]'
  const debutGroupGrid = debutVariable === 'age' ? 'max-md:grid-cols-[minmax(0,1fr)_3.25rem_5rem_1.75rem]' : 'max-md:grid-cols-[minmax(0,1fr)_3.25rem_3.25rem_1.75rem]'
  const DEBUT_MATCH_GRID_M = 'max-md:grid-cols-[5.25rem_minmax(0,1fr)_3.25rem_3.25rem_1.75rem] max-md:gap-1.5'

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
    // Przejście na kolumnę stałą (Data / Rok / Liczba debiutantów): kolumna zmienna zostaje przy tym, co pokazywała.
    const show = ui.dgroup === 'match' ? ui.show : isDebutStat(key) || debutVariable === 'age' ? null : debutVariable
    // Stan domyślny (Data debiutu / Rok malejąco) nie trafia do URL.
    if (key === defaultDebutSortKey && nextDir === 'desc') update({ dsort: null, ddir: 'desc', show })
    else update({ dsort: key, ddir: nextDir, show })
  }

  // Telefon: lista „Pokaż” — te same klucze co nagłówki w danym widoku (z opisem kolejności).
  const debutSortOptions: KvMobileSortOption<DebutSortKey>[] = ui.dgroup === 'none'
    ? [
        { key: 'number', label: 'Data debiutu', order: KV_ORDER_DATE },
        { key: 'age', label: 'Wiek w dniu debiutu', order: KV_ORDER_AGE },
        { key: 'goals', label: 'Gole w debiucie' },
        { key: 'cards', label: 'Kartki w debiucie' },
      ]
    : ui.dgroup === 'match'
      ? [
          { key: 'count', label: 'Liczba debiutantów' },
          { key: 'goals', label: 'Gole debiutantów' },
        ]
      : [
          { key: 'year', label: ui.dgroup === 'decade' ? 'Dekada debiutu' : 'Rok debiutu', order: KV_ORDER_DATE },
          { key: 'count', label: 'Liczba debiutantów' },
          { key: 'age', label: 'Wiek debiutanta (średni)', order: KV_ORDER_AGE },
          { key: 'goals', label: 'Gole w debiucie' },
          { key: 'cards', label: 'Kartki w debiucie' },
        ]

  const activeTab: Tab = ui.mode === 'rivals' && ui.tab === 'debuts' ? 'general' : ui.tab
  // „>0” i „0” — tylko w Ogólnych reprezentantów Polski (w Kartkach zawodnik bez występu nie ma kartek);
  // „Bez żółtej” — tylko w Kartkach.
  const listView: ListView = ui.listView === 'played' || ui.listView === 'zero'
    ? (activeTab === 'general' && ui.mode === 'poland' ? ui.listView : 'all')
    : ui.listView === 'noyellow' ? (activeTab === 'cards' && ui.mode === 'poland' ? 'noyellow' : 'all')
    : ui.listView === 'nogoal' ? (activeTab === 'goals' && ui.mode === 'poland' ? 'nogoal' : 'all')
    : ui.listView === 'over5' ? (ui.mode === 'poland' ? 'over5' : 'all')
    : ui.listView
  const rankTab: RankTab = activeTab === 'debuts' ? 'general' : activeTab
  const groups = ui.mode === 'rivals' && rankTab === 'general' ? GENERAL_GROUPS_RIVALS : RANK_GROUPS[rankTab]
  const sortKey: StatKey = ui.sort && groups.some((g) => g.columns.some((c) => c.key === ui.sort))
    ? ui.sort
    : listView === 'noyellow' || listView === 'nogoal' ? 'appearances' : DEFAULT_SORT[rankTab]
  // Telefon: kolumna zmienna — statystyka z „Pokaż”; przy sortowaniu po Meczach ostatnio wybrana (`show`).
  const mobileTab = rankTab
  const mobileVariable: StatKey = sortKey !== MOBILE_FIXED
    ? sortKey
    : groups.flatMap((group) => group.columns).find((column) => column.key === ui.show && column.key !== MOBILE_FIXED)?.key ?? MOBILE_COMPANION[mobileTab]

  const ranking = useMemo(() => {
    if (activeTab === 'debuts') return []
    const list = entries.filter((entry) =>
      (activeTab === 'cards'
        ? listView === 'noyellow' ? entry.stats.appearances > 0 && entry.stats.yellow === 0 : entry.stats.yellow + entry.stats.red > 0
        : activeTab === 'goals'
          // Gole: tylko zawodnicy z co najmniej jednym występem.
          // Rywale: tylko zawodnicy z golem albo asystą przeciw Polsce (ponad 4 tys. rywali, większość bez gola).
          ? ui.mode === 'rivals'
            ? entry.stats.goals + entry.stats.assists > 0
            : entry.stats.appearances > 0 && (listView !== 'nogoal' || entry.stats.goals === 0)
          : entry.stats.rows > 0)
      && (listView !== 'multi' || entry.stats.appearances > 1)
      && (listView !== 'over5' || entry.stats.appearances > 5)
      && (listView !== 'played' || entry.stats.appearances > 0)
      && (listView !== 'zero' || entry.stats.appearances === 0)
    )
    const factor = ui.dir === 'asc' ? 1 : -1
    // Brak wartości (Żółta/min bez żółtych) — zawsze na końcu.
    const compare = (a: PlayerEntry, b: PlayerEntry) => {
      const va = a.stats[sortKey]
      const vb = b.stats[sortKey]
      if (va === null || vb === null) return va === vb ? 0 : va === null ? 1 : -1
      return factor * (va - vb)
    }
    return list.sort((a, b) =>
      compare(a, b)
      || b.stats.appearances - a.stats.appearances
      || getPersonDisplayName(a.player).localeCompare(getPersonDisplayName(b.player), 'pl')
    )
  }, [entries, activeTab, sortKey, ui.dir, listView, ui.mode])

  // Trzy liczby ramki statystyk — dla listy w aktywnej zakładce (pierwsza = liczba pozycji na liście).
  const listSummary = useMemo(() => {
    let goals = 0
    let yellow = 0
    let red = 0
    let bench = 0
    let benchOnly = 0
    let appearances = 0
    let assists = 0
    const matchIdx = new Set<number>()
    for (const entry of ranking) {
      appearances += entry.stats.appearances
      assists += entry.stats.assists
      goals += entry.stats.goals
      bench += entry.stats.bench
      yellow += entry.stats.yellow
      red += entry.stats.red
      if (entry.stats.appearances === 0) benchOnly += 1
      for (const row of entry.filteredRows) matchIdx.add(row.match.idx)
    }
    return { players: ranking.length, benchOnly, matchCount: matchIdx.size, appearances, assists, goals, yellow, red, bench }
  }, [ranking])

  const activeFilterCount = countActiveMatchFilters(filters) + (ui.q.trim() ? 1 : 0) + (ui.status !== 'all' ? 1 : 0)

  function clearFilters() {
    update({ ...EMPTY_MATCH_FILTERS, q: '', status: 'all' })
  }

  function changeSort(key: StatKey) {
    const dir: SortDir = key === sortKey ? (ui.dir === 'desc' ? 'asc' : 'desc') : FIRST_DIR[key] ?? 'desc'
    // Sortowanie po kolumnie stałej (Mecze): kolumna zmienna zostaje przy tym, co pokazywała.
    const show = key === MOBILE_FIXED && mobileVariable !== MOBILE_COMPANION[mobileTab] ? mobileVariable : null
    update({ sort: key, dir, show })
  }

  const tabs: KvTab<Tab>[] = ui.mode === 'poland'
    ? [
        { key: 'general', label: 'Ogólne', icon: (cls) => <PitchIcon className={cls} /> },
        { key: 'goals', label: 'Gole', icon: (cls) => <GoalIcon className={cls} />, keepIconColors: true },
        { key: 'debuts', label: 'Debiuty', icon: (cls) => <ShirtIcon className={cls} /> },
        { key: 'cards', label: 'Kartki', icon: (cls) => <YellowCardIcon className={cls} />, keepIconColors: true },
      ]
    : [
        { key: 'general', label: 'Ogólne', icon: (cls) => <PitchIcon className={cls} /> },
        { key: 'goals', label: 'Gole', icon: (cls) => <GoalIcon className={cls} />, keepIconColors: true },
        { key: 'cards', label: 'Kartki', icon: (cls) => <YellowCardIcon className={cls} />, keepIconColors: true },
      ]

  const title = ui.mode === 'poland' ? 'Reprezentanci Polski' : 'Rywale'

  // -------------------------------------------------------------------------
  // Render: belka (Debiuty)
  // -------------------------------------------------------------------------

  function renderDebutRow(entry: DebutEntry) {
    const coach = entry.debut.match.polandCoach
    return (
      <SmartPrefetchLink
        key={entry.player.id}
        href={`${basePath}/${entry.player.id}`}
        className={`kv-row ${DEBUT_GRID} py-2 pl-2 pr-3 text-[15px] ${debutRowGrid} max-md:pr-2 ${ui.mark && entry.player.is_active ? 'kv-marked' : ''}`}
      >
        {/* Telefon: data | nazwisko | kolumna zmienna („Pokaż”). */}
        <span className="text-right text-[14px] font-bold tabular-nums text-[var(--kv-text-muted)] max-md:hidden" data-tooltip-info="Numer debiutanta w historii reprezentacji">{entry.number}.</span>
        <span className="kv-chip inline-flex w-fit items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(entry.debut.match.date)}</span>
        <span className="kv-name min-w-0 leading-tight max-md:truncate">
          {/* Telefon: inicjał imienia i nazwisko. */}
          <span className="font-bold md:hidden">{mobileName(entry.player)}</span>
          <span className="font-bold max-md:hidden">{getPersonDisplayName(entry.player)}</span>
          {entry.player.death_date ? <span className="ml-1 font-black text-[var(--kv-text-subtle)]">†</span> : null}
          {coach ? <span className="text-[13px] text-[var(--kv-text-muted)] max-md:hidden" data-tooltip-info="Trener przy debiucie"> ({coach})</span> : null}
        </span>
        <span className={`whitespace-nowrap text-center text-[13px] tabular-nums text-[var(--kv-text-muted)] ${mobileOnlyIf('age')}`}>{entry.age !== null ? formatAge(entry.age) : '–'}</span>
        <span className={`flex items-center justify-center gap-0.5 ${mobileOnlyIf('goals')}`} data-tooltip={entry.debutGoals > 0 ? `Gole w debiucie: ${entry.debutGoals}` : undefined}>
          {entry.debutGoals === 0 ? <span className="text-[var(--kv-text-subtle)] md:hidden">–</span> : null}
          {entry.debutGoals > 2 ? (
            <>
              <GoalIcon className="h-4 w-4" />
              <span className="text-[13px] font-bold">×{entry.debutGoals}</span>
            </>
          ) : Array.from({ length: entry.debutGoals }, (_, i) => <GoalIcon key={i} className="h-4 w-4" />)}
        </span>
        <span className={`flex items-center justify-center gap-0.5 ${mobileOnlyIf('cards')}`}>
          {entry.debutYellow + entry.debutRed === 0 ? <span className="text-[var(--kv-text-subtle)] md:hidden">–</span> : null}
          {Array.from({ length: entry.debutYellow }, (_, i) => <YellowCardIcon key={`y${i}`} className="h-4 w-4" />)}
          {Array.from({ length: entry.debutRed }, (_, i) => <RedCardIcon key={`r${i}`} className="h-4 w-4" />)}
        </span>
        <span className="flex justify-center max-md:hidden"><ScoreWithFlags row={entry.debut} /></span>
        <span className="flex items-center justify-end gap-3 text-[14px] font-semibold tabular-nums max-md:hidden" data-tooltip-info="Dorobek w reprezentacji: mecze / gole">
          <span className="inline-flex items-center gap-1"><PitchIcon className="h-4 w-4 text-[var(--kv-icon)]" />{entry.career.appearances}</span>
          <span className="inline-flex items-center gap-1"><GoalIcon className="h-4 w-4" />{entry.career.goals}</span>
        </span>
        <span aria-hidden className="max-md:hidden" />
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

    const header = (key: DebutSortKey, label: string, title: string, className = '', shortLabel?: string) => {
      const isActive = debutSortKey === key
      return (
        <button
          type="button"
          {...infoTooltip(title, 'applied', activeFilterCount)}
          aria-label={`${label}: ${title}`}
          aria-pressed={isActive}
          onClick={(event) => {
            event.preventDefault()
            event.stopPropagation()
            changeDebutSort(key)
          }}
          className={`rounded-md py-0.5 pl-1 pr-3.5 text-center font-bold transition-colors hover:bg-[var(--kv-row-bg-hover)] ${isActive ? 'text-[var(--kv-green-bright)]' : 'text-[var(--kv-text-muted)]'} ${/(^|\s)justify-self-/.test(className) ? '' : 'justify-self-center'} ${className}`}
        >
          {/* Rozmiar na spanie: globalne `button { font: inherit }` nadpisuje klasy tekstu na <button>.
              Przycisk ma szerokość napisu, a strzałka stoi tuż za ostatnim słowem (bez zmiany wysokości belki). */}
          <span className="relative inline-block text-[13px] leading-tight">
            {shortLabel ? (
              <>
                <span className="md:hidden">{shortLabel}</span>
                <span className="max-md:hidden">{label}</span>
              </>
            ) : label}
            {isActive ? (
              <span aria-hidden className="pointer-events-none absolute bottom-[0.2em] left-full ml-1 text-[9px] leading-none">
                {debutSortDir === 'asc' ? '▲' : '▼'}
              </span>
            ) : (
              // Telefon: znak „można sortować” przy nieaktywnych nagłówkach.
              <span aria-hidden className="pointer-events-none absolute bottom-[0.15em] left-full ml-1 inline-flex md:hidden">
                <KvSortHintIcon />
              </span>
            )}
          </span>
        </button>
      )
    }

    if (ui.dgroup === 'match') {
      return (
        <div className={`${MATCH_GRID} w-full ${DEBUT_MATCH_GRID_M}`}>
          <span />
          <span />
          {header('count', 'Liczba debiutantów', `Liczba debiutantów w meczu — razem ${formatNumber(list.length)} ${debutantsWord(list.length)}`, '', 'Liczba')}
          <span className="max-md:hidden" />
          <span className="max-md:hidden" />
          {header('goals', 'Gole debiutantów', `Gole debiutantów w meczu — razem ${formatNumber(goals)} ${pluralPl(goals, 'gol', 'gole', 'goli')}`, '', 'Gole')}
          <span />
        </div>
      )
    }

    return (
      <div className={`${DEBUT_GRID} w-full ${ui.dgroup === 'none' ? debutRowGrid : debutGroupGrid}`}>
        {ui.dgroup === 'none' ? (
          <>
            {header('number', 'Data debiutu', `Data debiutu (kolejność debiutantów) — ${formatNumber(list.length)} ${debutantsWord(list.length)}`, 'col-span-2 max-md:col-span-1 max-md:justify-self-start')}
            <span />
          </>
        ) : (
          <>
            {header('year', ui.dgroup === 'decade' ? 'Dekada' : 'Rok', ui.dgroup === 'decade' ? 'Dekada debiutu' : 'Rok debiutu', 'col-span-2 max-md:col-span-1 max-md:justify-self-start')}
            {header('count', 'Liczba debiutantów', `Liczba debiutantów — razem ${formatNumber(list.length)} ${debutantsWord(list.length)}`, 'justify-self-start max-md:justify-self-center', 'Liczba')}
          </>
        )}
        {header('age', 'Wiek', `Wiek w dniu debiutu — średnio ${avgLabel}`, mobileOnlyIf('age'))}
        {header('goals', 'Gole w debiucie', `Gole w meczu debiutu — razem ${formatNumber(goals)} ${pluralPl(goals, 'gol', 'gole', 'goli')}`, mobileOnlyIf('goals'), 'Gole')}
        {header('cards', 'Kartki w debiucie', `Kartki w meczu debiutu — razem ${formatNumber(yellow)} ${pluralPl(yellow, 'żółta', 'żółte', 'żółtych')} / ${formatNumber(red)} ${pluralPl(red, 'czerwona', 'czerwone', 'czerwonych')}`, mobileOnlyIf('cards'), 'Kartki')}
        {/* Telefon: miejsce na strzałkę belki (grupy). */}
        <span className="max-md:hidden" />
        <span className="max-md:hidden" />
        <span className={ui.dgroup === 'none' ? 'max-md:hidden' : ''} />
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
          className={`kv-bar ${DEBUT_GRID} min-h-[44px] cursor-pointer list-none rounded-none py-1.5 pl-1.5 pr-3 marker:content-none max-md:pr-2 ${debutGroupGrid}`}
        >
          {/* Telefon: rok | liczba debiutantów | kolumna zmienna („Pokaż”) | strzałka. */}
          <span className="col-span-2 whitespace-nowrap pl-2 font-barlow text-[20px] font-bold tabular-nums max-md:col-span-1">{group.label}</span>
          <span className="text-[14px] text-[var(--kv-text-muted)] max-md:text-center">
            <span className="text-[17px] font-bold tabular-nums text-[var(--kv-text)]">{group.entries.length}</span><span className="max-md:hidden"> {debutantsWord(group.entries.length)}</span>
          </span>
          <span className={`whitespace-nowrap text-center text-[13px] tabular-nums text-[var(--kv-text-muted)] ${mobileOnlyIf('age')}`} data-tooltip-info="Średni wiek debiutanta">
            {formatAgeDays(group.avgAgeDays)}
          </span>
          <span className={`text-center text-[15px] font-bold tabular-nums ${mobileOnlyIf('goals')}`} data-tooltip-info="Gole w debiucie">{group.goals}</span>
          <span className={`text-center text-[15px] font-bold tabular-nums ${mobileOnlyIf('cards')}`} data-tooltip-info="Kartki w debiucie: żółte / czerwone">
            {group.yellow} / {group.red}
          </span>
          <span className="max-md:hidden" />
          <span className="max-md:hidden" />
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
          className={`kv-bar ${MATCH_GRID} min-h-[44px] cursor-pointer list-none rounded-none py-1.5 pl-1.5 pr-3 marker:content-none ${DEBUT_MATCH_GRID_M} max-md:pr-2`}
        >
          {/* Telefon: data | rywal | liczba debiutantów | gole debiutantów | strzałka. */}
          <span className="pl-2 max-md:pl-0.5">
            <span className="kv-chip inline-flex items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(match.match.date)}</span>
          </span>
          <span className="min-w-0 leading-tight max-md:truncate">
            <span className="text-[16px] font-bold max-md:hidden">{group.label}</span>
            {/* Telefon: flaga i skrót FIFA rywala zamiast pełnej nazwy. */}
            <span className="inline-flex items-center gap-1.5 text-[16px] font-bold md:hidden">
              <CountryFlag fifaCode={opponentFifa(match)} countryName={group.label} glossy className="h-[12px] w-[18px] shrink-0" />
              {opponentFifa(match) ?? group.label}
            </span>
            {coach ? <span className="text-[13px] text-[var(--kv-text-muted)] max-md:hidden" data-tooltip-info="Trener Polski"> ({coach})</span> : null}
          </span>
          <span
            className="text-center text-[14px] text-[var(--kv-text-muted)]"
            data-tooltip={(() => {
              const starters = group.entries.filter((entry) => entry.debut.isStarting === true).length
              const subs = group.entries.filter((entry) => entry.debut.isStarting === false).length
              const unknown = group.entries.length - starters - subs
              return `W pierwszym składzie: ${starters}, z ławki: ${subs}${unknown > 0 ? `, brak danych: ${unknown}` : ''}`
            })()}
          >
            <span className="text-[17px] font-bold tabular-nums text-[var(--kv-text)]">{group.entries.length}</span><span className="max-md:hidden"> {debutantsWord(group.entries.length)}</span>
          </span>
          <span className="truncate text-center text-[12px] font-semibold text-[var(--kv-text-muted)] max-md:hidden" data-tooltip={getCompetitionLevelTooltip(match.match.competitionName, match.match.levelName)}>
            {competition.label}{showLevel ? ` / ${match.match.levelName}` : ''}
          </span>
          <span className="flex justify-center max-md:hidden"><ScoreWithFlags row={match} /></span>
          <span className="flex items-center justify-center gap-0.5" data-tooltip={`Gole debiutantów: ${group.goals}`}>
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
  // Telefon: pozycja | nazwisko | kolumna stała (Mecze) | kolumna zmienna („Pokaż”).
  const allColumns = groups.flatMap((group) => group.columns)
  // Widok „0”: występy i gole są zerowe — liczy się ławka; „Bez żółtej” / „Bez gola”: kartki / gole są zerowe —
  // liczą się występy.
  const mobileKeys: StatKey[] = listView === 'zero'
    ? (sortKey === 'bench' ? ['bench'] : ['bench', sortKey])
    : listView === 'noyellow' || listView === 'nogoal'
      ? (sortKey === MOBILE_FIXED ? [MOBILE_FIXED] : [MOBILE_FIXED, sortKey])
      : [MOBILE_FIXED, mobileVariable]
  const mobileColumns = mobileKeys.map((key) => allColumns.find((column) => column.key === key) ?? COL_APPEARANCES)
  const mobileHidden = allColumns.filter((column) => !mobileKeys.includes(column.key))
  const mobileColRem = mobileKeys.some((key) => MOBILE_WIDE_KEYS.includes(key)) ? MOBILE_WIDE_COL_REM : MOBILE_COL_REM
  const gridStyle = kvGridStyle(gridTemplate, `1.75rem minmax(0,1fr) ${mobileColumns.length * mobileColRem}rem`)

  function renderRanking() {
    const visible = ranking.slice(0, visibleCount)
    return (
      <>
        <KvMobileSort
          options={allColumns.map((column) => ({ key: column.key, label: POKAZ_LABELS[column.key], order: ORDER_LABELS[column.key] }))}
          active={sortKey}
          dir={ui.dir}
          onSelect={(key) => {
            if (key !== sortKey) changeSort(key)
          }}
          onToggleDir={() => changeSort(sortKey)}
        />
        <div className="kv-table-scroll kv-table-compact">
          <div className={activeTab === 'cards' ? 'md:min-w-[57rem]' : activeTab === 'goals' ? 'md:min-w-[52rem]' : 'md:min-w-[47rem]'}>
            <div className="kv-table-clip rounded-xl">
              {/* Górna belka bloku z nagłówkami kolumn — jak rozwinięta belka „Wszyscy” w Debiutach. */}
              <div className={`kv-bar kv-sticky-head ${KV_RESPONSIVE_GRID} ${KV_HEAD_HEIGHT} items-end gap-x-1.5 rounded-t-xl pb-2 pl-2 pr-2 md:gap-x-3 md:pl-3 md:pr-4`} style={gridStyle}>
                <span />
                <span />
                {groups.map((group) => (
                  <KvHeadGroup
                    key={group.label}
                    label={group.label}
                    columns={group.columns.map((column) => ({ ...column, filters: 'applied' as const }))}
                    activeKey={sortKey}
                    dir={ui.dir}
                    onSort={(key) => changeSort(key as StatKey)}
                    className="max-md:hidden"
                  />
                ))}
                {/* Telefon: kolumna stała i zmienna (sam napis, bez ikon i podpisów grup; znak sortowania przy każdej). */}
                <KvHeadGroup
                  columns={mobileColumns.map((column) => ({ key: column.key, label: column.label, title: column.title, filters: 'applied' as const }))}
                  activeKey={sortKey}
                  dir={ui.dir}
                  onSort={(key) => changeSort(key as StatKey)}
                  className="md:hidden"
                  sortHint
                />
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
                        className={`kv-row ${KV_RESPONSIVE_GRID} min-h-[42px] cursor-pointer items-center gap-x-1.5 px-2 py-1.5 md:gap-x-3 md:px-4 ${ui.mark && entry.player.is_active ? 'kv-marked' : ''}`}
                        style={gridStyle}
                      >
                        <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{index + 1}</span>
                        <PlayerName player={entry.player} basePath={basePath} flags={ui.mode === 'rivals' ? entry.teams : undefined} short={mobileName(entry.player)} />
                        {groups.map((group) => (
                          <div key={group.label} className="flex max-md:hidden">
                            {group.columns.map((column, colIndex) => (
                              <Fragment key={column.key}>
                                {colIndex > 0 ? <KvDivider className="h-5 self-center" /> : null}
                                <span
                                  className={`min-w-0 flex-1 text-center text-[17px] tabular-nums ${column.key === sortKey ? 'font-bold text-[var(--kv-text)]' : 'font-semibold text-[var(--kv-text-muted)]'}`}
                                >
                                  {formatStat(entry.stats, column.key)}
                                </span>
                              </Fragment>
                            ))}
                          </div>
                        ))}
                        <div className="flex md:hidden">
                          {mobileColumns.map((column, colIndex) => (
                            <Fragment key={column.key}>
                              {colIndex > 0 ? <KvDivider className="h-5 self-center" /> : null}
                              <span
                                className={`flex-1 text-center text-[16px] tabular-nums ${column.key === sortKey ? 'font-bold text-[var(--kv-text)]' : 'font-semibold text-[var(--kv-text-muted)]'}`}
                              >
                                {formatStat(entry.stats, column.key)}
                              </span>
                            </Fragment>
                          ))}
                        </div>
                      </div>
                      {isExpanded ? (
                        // Mecze zawodnika: wcięte i lekko ciemniejsze niż wiersze zawodników.
                        <div
                          className="border-t border-[var(--kv-row-border)] pl-3 md:pl-8 [&_.kv-row]:bg-transparent! [&_.kv-row:hover]:bg-[var(--kv-row-bg-hover)]!"
                          style={{ backgroundColor: 'var(--kv-row-bg)', backgroundImage: 'linear-gradient(var(--kv-marked-shade), var(--kv-marked-shade))' }}
                        >
                          {/* Telefon: liczby z kolumn schowanych na wąskim ekranie. */}
                          {mobileHidden.length > 0 ? (
                            <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-[var(--kv-row-border)] px-2 py-2 text-[13px] md:hidden">
                              {mobileHidden.map((column) => (
                                <span key={column.key} className="inline-flex items-center gap-1 text-[var(--kv-text-muted)]">
                                  {column.label}
                                  <span className="font-bold tabular-nums text-[var(--kv-text)]">{formatStat(entry.stats, column.key)}</span>
                                </span>
                              ))}
                            </div>
                          ) : null}
                          <PlayerMatchesList rows={[...entry.filteredRows].sort((a, b) => b.match.date.localeCompare(a.match.date))} />
                        </div>
                      ) : null}
                    </Fragment>
                  )
                })}
              </div>
            </div>
            <KvShowMore remaining={ranking.length - visible.length} onClick={() => setVisibleCount((count) => count + KV_PAGE_SIZE)} />
          </div>
        </div>
      </>
    )
  }
  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <KvCardLayout
      title={title}
      shortTitle="Piłkarze"
      view={
        activeTab === 'debuts'
          ? { label: DEBUT_VIEW_LABELS[ui.dgroup], isDefault: ui.dgroup === 'none' }
          : {
              label: [
                listView !== 'all' || !viewToggleOn ? LIST_VIEW_LABELS[listView] : null,
                cardsSince1970 ? 'Po 1970' : null,
                goalKeepers !== 'all' ? KEEPERS_LABELS[goalKeepers] : null,
              ].filter(Boolean).join(' · '),
              isDefault: listView === 'all' && !viewToggleOn,
            }
      }
      activeFilters={[
        ...activeFilterChips(filters, filterOptions, (patch) => update(patch), { q: ui.q, onClear: () => update({ q: '' }) }),
        ...(ui.status === 'active' ? [{ key: 'status', label: 'Tylko aktywni', onRemove: () => update({ status: 'all' }) }] : []),
      ]}
      modeLabel={ui.mode === 'rivals' ? 'Rywale' : 'Polska'}
      modeSwitch={
        <KvModeSwitch
          ariaLabel="Polska / Rywale"
          active={ui.mode}
          onIntent={(mode) => onModeNeeded?.(mode)}
          onChange={(mode) => {
            setExpandedPlayerId(null)
            // Rywale nie mają „>5”, „>0”, „0”, „Bez gola” ani „Bez żółtej” — te widoki wracają do „Wszyscy”.
            const keepView = mode === 'poland' || ui.listView === 'all' || ui.listView === 'multi'
            // Rywale nie mają Debiutów — wracają do Ogólnych.
            const tabPatch = mode === 'rivals' && ui.tab === 'debuts' ? { tab: 'general' as const } : {}
            update({ mode, ...tabPatch, ...(keepView ? {} : { listView: 'all' as const }), sort: keepView && listView === 'zero' ? 'bench' : null, dir: 'desc', show: null, since1970: false, keepers: 'all' }, true)
          }}
          options={[
            { key: 'poland', label: 'Polska' },
            { key: 'rivals', label: 'Rywale' },
          ]}
        />
      }
      statsIcon={<ShirtIcon className="h-9 w-9 shrink-0 text-[var(--kv-icon)]" />}
      stats={
        activeTab === 'debuts'
          ? [
              { value: formatNumber(debutSummary.count), label: 'Debiutanci', title: 'Debiutanci na liście', filters: 'applied' },
              {
                value: debutSummary.avgAgeDays !== null ? `${(debutSummary.avgAgeDays / 365.2425).toFixed(1).replace('.', ',')} l.` : '–',
                label: 'Średni wiek',
                title: `Średni wiek w dniu debiutu: ${formatAgeDays(debutSummary.avgAgeDays)}`,
                filters: 'applied',
              },
              { value: formatNumber(debutSummary.goals), label: 'Gole w debiucie', title: 'Gole debiutantów w meczu debiutu', filters: 'applied' },
            ]
          : (activeTab === 'goals' && listView === 'nogoal')
            ? [
                { value: formatNumber(listSummary.players), label: 'Zawodnicy', title: 'Zawodnicy na liście — bez gola, co najmniej jeden występ', filters: 'applied' },
                { value: formatNumber(listSummary.matchCount), label: 'Mecze', title: 'Mecze reprezentacji z udziałem zawodników z listy', filters: 'applied' },
                { value: formatNumber(listSummary.appearances), label: 'Występy', title: 'Występy zawodników z listy (razem) — wszystkie bez gola', filters: 'applied' },
              ]
          : activeTab === 'goals'
            ? [
                {
                  value: formatNumber(listSummary.players),
                  label: 'Zawodnicy',
                  title: ui.mode === 'rivals' ? 'Zawodnicy na liście (z co najmniej jednym golem albo asystą przeciw Polsce)' : 'Zawodnicy na liście (z co najmniej jednym występem)',
                  filters: 'applied',
                },
                {
                  value: formatNumber(listSummary.goals),
                  label: 'Gole',
                  title: ui.mode === 'rivals' ? 'Gole przeciw Polsce zawodników z listy (także z karnych, bez samobójczych)' : 'Gole zawodników z listy (także z karnych, bez samobójczych)',
                  filters: 'applied',
                },
                { value: formatNumber(listSummary.assists), label: 'Asysty', title: 'Asysty zawodników z listy', filters: 'applied' },
              ]
          : activeTab === 'cards' && listView === 'noyellow'
            ? [
                { value: formatNumber(listSummary.players), label: 'Zawodnicy', title: 'Zawodnicy na liście — bez żółtej kartki, co najmniej jeden występ', filters: 'applied' },
                { value: formatNumber(listSummary.matchCount), label: 'Mecze', title: 'Mecze reprezentacji z udziałem zawodników z listy', filters: 'applied' },
                { value: formatNumber(listSummary.appearances), label: 'Występy', title: 'Występy zawodników z listy (razem) — wszystkie bez żółtej kartki', filters: 'applied' },
              ]
          : activeTab === 'cards'
            ? [
                { value: formatNumber(listSummary.players), label: 'Zawodnicy', title: 'Zawodnicy na liście (z co najmniej jedną kartką)', filters: 'applied' },
                { value: formatNumber(listSummary.yellow), label: 'Żółte', title: 'Żółte kartki zawodników z listy (także druga żółta)', filters: 'applied' },
                { value: formatNumber(listSummary.red), label: 'Czerwone', title: 'Czerwone kartki zawodników z listy', filters: 'applied' },
              ]
            : listView === 'zero'
              ? [
                  { value: formatNumber(listSummary.players), label: 'Zawodnicy', title: 'Zawodnicy bez występu — byli w kadrze meczowej (na ławce)', filters: 'applied' },
                  { value: formatNumber(listSummary.matchCount), label: 'Mecze', title: 'Mecze, w których zawodnicy z listy byli na ławce', filters: 'applied' },
                  { value: formatNumber(listSummary.bench), label: 'Ławka', title: 'Miejsca na ławce zawodników z listy (razem)', filters: 'applied' },
                ]
              : [
                {
                  value: formatNumber(listSummary.players),
                  label: 'Zawodnicy',
                  title: listSummary.benchOnly > 0
                    ? `Zawodnicy na liście — w tym ${formatNumber(listSummary.benchOnly)} bez występu (tylko na ławce)`
                    : 'Zawodnicy na liście',
                  filters: 'applied',
                },
                { value: formatNumber(listSummary.matchCount), label: 'Mecze', title: 'Mecze reprezentacji z udziałem zawodników z listy', filters: 'applied' },
                { value: formatNumber(listSummary.goals), label: 'Gole', title: ui.mode === 'poland' ? 'Gole dla Polski zawodników z listy' : 'Gole przeciw Polsce zawodników z listy', filters: 'applied' },
              ]
      }
      sidebar={
        <>
          <KvFilterSearch value={ui.q} onChange={(q) => update({ q })} placeholder="Szukaj: nazwisko…" ariaLabel="Szukaj zawodnika" />

          <KvClearFiltersButton count={activeFilterCount} onClick={clearFilters} />

          <MatchFiltersPanel
            state={filters}
            options={filterOptions}
            onChange={(patch) => update(patch)}
            onVenueSelect={selectVenue}
            periodTitle={activeTab === 'debuts' ? 'Okres (rok debiutu)' : 'Okres'}
            opponentTitle={ui.mode === 'rivals' ? 'Reprezentacja' : 'Rywal'}
            extraSections={
              <FilterPanelSection
                id="status"
                title="Status"
                summary={[ui.status === 'active' ? 'tylko aktywni' : null, ui.mark ? 'wyróżnieni aktywni' : null].filter(Boolean).join(', ')}
                active={ui.status === 'active'}
                onClear={() => update({ status: 'all' })}
                forceOpen={ui.mark}
                primary={
                  <div className="flex gap-1">
                    <FilterChip grow active={ui.status === 'all'} onClick={() => update({ status: 'all' })}>Wszyscy zawodnicy</FilterChip>
                    <FilterChip grow active={ui.status === 'active'} onClick={() => update({ status: 'active' })} title="Tylko osoby oznaczone w bazie jako aktywne">Tylko aktywni</FilterChip>
                  </div>
                }
              >
                <label className="flex cursor-pointer items-center gap-2 px-0.5" {...infoTooltip('Zielona ramka przy osobach oznaczonych w bazie jako aktywne — lista się nie zmienia', undefined, null)}>
                  <input type="checkbox" checked={ui.mark} onChange={(event) => update({ mark: event.target.checked })} className="h-4 w-4 accent-[var(--kv-green-bright)]" />
                  <span className="text-[13px] font-semibold">Wyróżnij aktywnych na liście</span>
                </label>
              </FilterPanelSection>
            }
          />
        </>
      }
      tabs={tabs}
      activeTab={activeTab}
      tabsAriaLabel="Widok listy piłkarzy"
      activeFilterCount={activeFilterCount}
      onTabChange={(tab) => {
        setExpandedPlayerId(null)
        // „0” jest tylko w Ogólnych, „Bez gola” tylko w Golach, „Bez żółtej” tylko w Kartkach — inna zakładka wraca
        // do „Wszyscy”.
        update({ tab, sort: null, dir: 'desc', show: null, since1970: false, keepers: 'all', ...(ui.listView === 'zero' || ui.listView === 'noyellow' || ui.listView === 'nogoal' ? { listView: 'all' as const } : {}) }, true)
      }}
    >
      {/* Pasek widoku na każdej zakładce: sposób ułożenia listy — zawsze w tym samym miejscu, także przy braku wyników
          (później także Tabela / Wykres / Mapa). */}
      {activeTab !== 'debuts' ? (
        <KvViewBar<ListView>
          ariaLabel="Widok listy zawodników"
          // „Wszyscy” = lista bez żadnych ograniczeń: przy włączonym przełączniku („Po 1970”, „Bez bramkarzy”…) nie świeci się.
          active={listView === 'all' && viewToggleOn ? null : listView}
          onChange={(view) => {
            // „Wszyscy” wyłącza też przełączniki. „0”: od razu kolejność wg ławki; „Bez żółtej” / „Bez gola”: wg występów
            // (domyślna). Wyjście z nich — kolejność domyślna.
            const reset = view === 'all' ? { since1970: false, keepers: 'all' as const } : {}
            if (view === 'zero') update({ listView: 'zero', sort: 'bench', dir: 'desc' })
            else if (view === 'noyellow' || view === 'nogoal' || listView === 'zero' || listView === 'noyellow' || listView === 'nogoal') update({ listView: view, sort: null, dir: 'desc', ...reset })
            else update({ listView: view, ...reset })
          }}
          options={[
            { key: 'all', label: 'Wszyscy' },
            { key: 'multi', label: '>1', title: 'Tylko zawodnicy z więcej niż jednym występem (z uwzględnieniem filtrów)' },
            ...(ui.mode === 'poland'
              ? [{ key: 'over5' as const, label: '>5', title: 'Tylko zawodnicy z więcej niż pięcioma występami (z uwzględnieniem filtrów)' }]
              : []),
            ...(activeTab === 'general' && ui.mode === 'poland'
              ? [
                  { key: 'played' as const, label: '>0', title: 'Tylko zawodnicy z co najmniej jednym występem — bez tych, którzy byli tylko na ławce (z uwzględnieniem filtrów)' },
                  { key: 'zero' as const, label: '0', title: 'Tylko zawodnicy bez występu, którzy byli w kadrze meczowej (na ławce) — z uwzględnieniem filtrów; kolejność wg ławki' },
                ]
              : []),
            ...(activeTab === 'cards' && ui.mode === 'poland'
              ? [{ key: 'noyellow' as const, label: 'Bez żółtej', title: 'Tylko zawodnicy bez żółtej kartki — z co najmniej jednym występem (z uwzględnieniem filtrów); kolejność wg występów' }]
              : []),
            ...(activeTab === 'goals' && ui.mode === 'poland'
              ? [{ key: 'nogoal' as const, label: 'Bez gola', title: 'Tylko zawodnicy bez gola — z co najmniej jednym występem (z uwzględnieniem filtrów); kolejność wg występów' }]
              : []),
          ]}
          toggles={ui.mode === 'rivals'
            ? undefined
            : activeTab === 'cards'
            ? [{ key: 'since1970', label: 'Po 1970', title: CARDS_SINCE_TITLE, active: ui.since1970, onToggle: () => update({ since1970: !ui.since1970 }) }]
            : activeTab === 'goals'
              ? [
                  {
                    key: 'outfield',
                    label: 'Bez bramkarzy',
                    title: 'Tylko mecze zagrane w polu — bez występów w bramce (pozycja w meczu). Łączy się z każdym widokiem.',
                    active: ui.keepers === 'outfield',
                    onToggle: () => update({ keepers: ui.keepers === 'outfield' ? 'all' : 'outfield' }),
                  },
                  {
                    key: 'only',
                    label: 'Bramkarze',
                    title: 'Tylko mecze zagrane w bramce (pozycja w meczu). Łączy się z każdym widokiem.',
                    active: ui.keepers === 'only',
                    onToggle: () => update({ keepers: ui.keepers === 'only' ? 'all' : 'only' }),
                  },
                ]
              : undefined}
        />
      ) : null}
      {activeTab === 'debuts' ? (
        <KvViewBar
          ariaLabel="Widok listy debiutów"
          active={ui.dgroup}
          onChange={(dgroup) => update({ dgroup })}
          options={[
            { key: 'none', label: 'Wszyscy' },
            { key: 'year', label: 'Wg lat' },
            { key: 'decade', label: 'Wg dekad' },
            { key: 'match', label: 'Wg meczu' },
          ]}
        />
      ) : null}

      {modeDataStatus !== 'ready' ? (
        <KvPanelMessage>
          {modeDataStatus === 'error'
            ? 'Nie udało się wczytać danych. Odśwież stronę.'
            : ui.mode === 'rivals' ? 'Wczytywanie rywali…' : 'Wczytywanie piłkarzy…'}
        </KvPanelMessage>
      ) : activeTab === 'debuts' ? (
        debuts.length === 0 ? (
          <KvPanelMessage>Brak debiutów pasujących do filtrów.</KvPanelMessage>
        ) : (
          <>
          <KvMobileSort
            options={debutSortOptions}
            active={debutSortKey}
            dir={debutSortDir}
            onSelect={(key) => {
              if (key !== debutSortKey) changeDebutSort(key)
            }}
            onToggleDir={() => changeDebutSort(debutSortKey)}
          />
          <div className="kv-table-scroll kv-table-compact">
            <div className="md:min-w-[52rem]">
              <div className="kv-table-clip rounded-xl">
                <div className={`kv-bar kv-sticky-head flex ${KV_HEAD_HEIGHT} items-end rounded-t-xl pb-1.5 pl-1.5 pr-3 max-md:pr-2`}>{renderDebutHeader(debuts)}</div>
                <div className="overflow-hidden rounded-b-xl border-x border-b border-[var(--kv-bar-border)]">
                  {ui.dgroup === 'none' ? (
                    <>
                      {sortedDebuts.slice(0, visibleCount).map((entry) => renderDebutRow(entry))}
                      {debuts.length > visibleCount ? (
                        <div className="kv-row pb-3">
                          <KvShowMore remaining={debuts.length - visibleCount} onClick={() => setVisibleCount((count) => count + KV_PAGE_SIZE)} />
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
          </>
        )
      ) : ranking.length === 0 ? (
        <KvPanelMessage>Brak zawodników pasujących do filtrów.</KvPanelMessage>
      ) : (
        renderRanking()
      )}
    </KvCardLayout>
  )
}
