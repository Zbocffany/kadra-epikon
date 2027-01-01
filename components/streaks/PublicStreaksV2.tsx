'use client'

// Karta Serie (Kadra V2, /streaks) — serie meczów z rzędu. Układ karty przyjęty przez użytkownika 2027-01-01: tryby
// Drużynowe · Indywidualne (przełącznik dojdzie z pierwszą zakładką Indywidualnych), zakładki po kolei, każda z tabelą
// 9 punktów (TODO → „Karta Serie”). Logika i zasady liczenia — lib/public/streaks/streaks.ts.
// Drużynowe → Wyniki (tabela 9 punktów zaakceptowana 2027-01-01):
// - Pokaż: Wszystkie · Z rywalami · Na stadionach; druga belka „Seria”: Zwycięstwa · Bez porażki · Remisy · Bez
//   zwycięstwa · Porażki (na start Wszystkie + Zwycięstwa; belki niezależne);
// - Wszystkie: wiersz = seria — miejsce w historii (ex aequo), okres (data i flaga rywala pierwszego i ostatniego meczu,
//   „trwa”), Mecze, Z-R-P, Gole, Trener, Przerwał (flaga i wynik następnego meczu). Sortowanie: Mecze ▼ (równe — od
//   najstarszej) albo Data (początek serii). Nad tabelą wiersz „Teraz” — obecna seria z miejscem w historii, zawsze
//   widoczny (brak — „Ostatnie zwycięstwo: …”; kliknięcie rozwija mecze);
// - Z rywalami / Na stadionach: wiersz = rywal (kraj-następca, jak karta Rywale) albo stadion (jeden obiekt) — Rekord
//   (najdłuższa seria z listy; równe — najnowsza, „2 razy”), Okres rekordu, Teraz, Mecze;
// - rozwinięcie: mecze serii po kolei (trener przy zmianie), na dole mecz, który ją przerwał, albo „Seria trwa”;
// - filtry wyznaczają ciąg meczów, Okres tylko zawęża listę (bez cięcia serii);
// - Wszystkie — forma „Wykres”, dwa wykresy (belka „Na wykresie” za kreską: Pasek formy · Oś czasu): pasek formy
//   (`StreakFormChart`; mecz = kwadracik Z / R / P, rok pod rokiem, serie z tabeli wyróżnione) i oś czasu
//   (`StreakTimelineChart`; seria = słupek na osi lat, najdłuższe do 10 bez dzielenia równych). Belka „Seria” przy
//   wykresie staje się belką „Na wykresie” (ten sam wybór, `kind`); nowy widok — tabela, wykres zaczyna się od paska
//   formy (forma niezapamiętywana).
// Drużynowe → Gole (tabela 9 punktów zaakceptowana 2027-01-01): ten sam układ, belka „Seria”: Z golem · Bez gola ·
// Minuty bez gola · Bez straconego · Ze straconym · Minuty bez straconego (na start Z golem). Serie minut (`size` =
// minuty, na liście od 90): kolumny # · Okres (z minutą początku i końca) · Minuty · Mecze · Trener · Przerwał (strzelec
// i minuta gola); rozwinięcie — minuty w każdym meczu, na dole gol, który przerwał; przebieg meczów (`flows`, zbiór
// „podsumowanie meczu”) doczytywany po wybraniu minut; wykres — tylko Oś czasu (seria minut zaczyna się i kończy
// w trakcie meczu, pasek formy pokazuje całe mecze). Zmiana zakładki — widok i filtry zostają, reszta od nowa.

import { Fragment, useEffect, useMemo, useState } from 'react'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import dynamic from 'next/dynamic'

import CountryFlag from '@/components/CountryFlag'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import { ScoreboardIcon, StreakIcon } from '@/components/kadra-v2/KadraV2Icons'
import { GoalIcon } from '@/components/icons'
import { KvDivider, type KvStatsItem, type KvTab } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvCardLayout, KvPanelMessage, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
import { KV_EXPAND_PAGE, KvExpandChevron, KvExpansion, KvExpansionLink, KvMatchLine } from '@/components/kadra-v2/KadraV2Expand'
import { activeFilterChips, KvClearFiltersButton, KvFilterSearch, MatchFiltersPanel, type VenueLevel } from '@/components/kadra-v2/KadraV2Filters'
import { KvDecadeLegend, KvDecadesToggle, kvDecadeAttr, kvDecadesReason, kvDecadesRowsReason, useKvDecades } from '@/components/kadra-v2/KadraV2Decades'
import { kvPresentationLabel, KvPresentationSwitch, type KvPresentationOption } from '@/components/kadra-v2/KadraV2Presentation'
import {
  KV_ORDER_DATE,
  kvGridStyle,
  KvHeadCount,
  KvHeadGroup,
  KvMobileSort,
  type KvHeadColumn,
  type KvMobileSortOption,
  type KvSortDir,
} from '@/components/kadra-v2/KadraV2Table'
import { FormLoading, PhoneSummary } from '@/components/clubs/clubParts'
import type { FormMarks } from '@/components/streaks/StreakFormChart'
import { MatchScore, RIVAL_ROW_CLASS, RIVAL_WORDS, RivalsTableFrame } from '@/components/countries/countryParts'
import { STADIUM_WORDS } from '@/components/venues/venueParts'
import { formatDate } from '@/lib/matches/display'
import {
  allowedMatches,
  buildMatchFilterOptions,
  cascadeVenueSelection,
  countActiveMatchFilters,
  EMPTY_MATCH_FILTERS,
  opponentKeyOf,
  readMatchFilters,
  writeMatchFilters,
  type MatchFilterState,
} from '@/lib/public/filters/matchFilters'
import { goalsOfSide, otherSide, scoreTooltip, type PublicMatch } from '@/lib/public/matches/catalog'
import type { FlowGoal, MatchFlow } from '@/lib/public/matches/results'
import { displayName, shortDisplayName } from '@/lib/public/people'
import { matchCompetitionLabel } from '@/lib/public/matches/editions'
import { compareMatchesChronologically } from '@/lib/public/milestones/milestones'
import { decadeOfYear } from '@/lib/public/decades'
import { numberInOrder } from '@/lib/public/numbering'
import { formatNumber, formatYearRange, normalizeText, pluralPl } from '@/lib/public/format'
import {
  currentStreak,
  findMinuteStreaks,
  findStreaks,
  goalHit,
  groupRecord,
  groupStreaks,
  isStreakMatch,
  MIN_MINUTES,
  MIN_STREAK,
  polandOutcome,
  rankStreaks,
  RESULT_KINDS,
  resultHit,
  streakInPeriod,
  streakSequence,
  type GoalStreakKind,
  type ResultKind,
  type Streak,
  type StreakGroup,
} from '@/lib/public/streaks/streaks'

export type StreaksData = { matches: PublicMatch[] }

const NO_MATCHES: PublicMatch[] = []
const NO_STREAKS: Streak[] = []

// Stan zbioru „podsumowanie meczu” (minuty goli) — doczytywany dopiero przy seriach minut.
export type FlowsStatus = 'idle' | 'loading' | 'ready' | 'error'

// Pasek formy — kod pobierany dopiero po wybraniu formy „Wykres”.
const StreakFormChart = dynamic(() => import('@/components/streaks/StreakFormChart'), {
  ssr: false,
  loading: () => <FormLoading text="Wczytywanie wykresu…" />,
})
const StreakTimelineChart = dynamic(() => import('@/components/streaks/StreakTimelineChart'), {
  ssr: false,
  loading: () => <FormLoading text="Wczytywanie wykresu…" />,
})

// ---------------------------------------------------------------------------
// Typy i stan w URL
// ---------------------------------------------------------------------------

type Tab = 'results' | 'goals'
// Gole: serie meczów (wynik meczu) i serie minut (przebieg meczu).
type MinuteKind = 'blankMin' | 'cleanMin'
type GoalKind = GoalStreakKind | MinuteKind
type Kind = ResultKind | GoalKind
type View = 'all' | 'rivals' | 'stadiums'
type SortKey = 'length' | 'from' | 'record' | 'current' | 'matches'
// Telefon (Z rywalami / Na stadionach): kolumna zmienna obok Rekordu.
type GroupVariable = 'current' | 'matches'
// Wykres: pasek formy albo oś czasu.
type ChartForm = 'strip' | 'timeline'

const VIEWS: readonly View[] = ['all', 'rivals', 'stadiums']
const GOAL_KINDS: readonly GoalKind[] = ['scored', 'blank', 'blankMin', 'clean', 'conceded', 'cleanMin']
const TAB_KINDS: Record<Tab, readonly Kind[]> = { results: RESULT_KINDS, goals: GOAL_KINDS }
const DEFAULT_KIND: Record<Tab, Kind> = { results: 'wins', goals: 'scored' }

function isMinuteKind(kind: Kind): kind is MinuteKind {
  return kind === 'blankMin' || kind === 'cleanMin'
}

// Warunek serii meczów (Wyniki albo Gole).
function hitOf(kind: Exclude<Kind, MinuteKind>): (match: PublicMatch) => boolean {
  return (RESULT_KINDS as readonly string[]).includes(kind) ? resultHit(kind as ResultKind) : goalHit(kind as GoalStreakKind)
}
const ALL_SORT: readonly SortKey[] = ['length', 'from']
const GROUP_SORT: readonly SortKey[] = ['record', 'current', 'matches']
const SORT_KEYS: readonly SortKey[] = [...ALL_SORT, ...GROUP_SORT]

type UiState = MatchFilterState & {
  tab: Tab
  view: View
  kind: Kind
  q: string
  sort: SortKey | null
  dir: KvSortDir
  // Telefon: kolumna zmienna, gdy sortowanie wskazuje kolumnę stałą (Rekord) — ostatnio wybrana.
  show: GroupVariable | null
  // Forma: tabela albo wykres (tylko Wszystkie) — pasek formy albo oś czasu.
  as: 'table' | 'chart'
  form: ChartForm
}

function parseUiState(search: string): UiState {
  const params = new URLSearchParams(search)
  const rawSort = params.get('sort')
  const show = params.get('show')
  const view = VIEWS.find((key) => key === params.get('view')) ?? 'all'
  const tab: Tab = params.get('tab') === 'goals' ? 'goals' : 'results'
  return {
    ...readMatchFilters(params),
    tab,
    view,
    kind: TAB_KINDS[tab].find((key) => key === params.get('kind')) ?? DEFAULT_KIND[tab],
    q: params.get('q') ?? '',
    sort: rawSort && (SORT_KEYS as readonly string[]).includes(rawSort) ? (rawSort as SortKey) : null,
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
    show: show === 'current' || show === 'matches' ? show : null,
    as: params.get('as') === 'chart' && view === 'all' ? 'chart' : 'table',
    form: params.get('cform') === 'timeline' ? 'timeline' : 'strip',
  }
}

function buildSearch(state: UiState): string {
  const params = new URLSearchParams()
  if (state.tab !== 'results') params.set('tab', state.tab)
  if (state.view !== 'all') params.set('view', state.view)
  if (state.kind !== DEFAULT_KIND[state.tab]) params.set('kind', state.kind)
  if (state.q.trim()) params.set('q', state.q.trim())
  writeMatchFilters(params, state)
  if (state.sort) {
    params.set('sort', state.sort)
    params.set('dir', state.dir)
  }
  if (state.show) params.set('show', state.show)
  if (state.as === 'chart') {
    params.set('as', 'chart')
    if (state.form === 'timeline') params.set('cform', 'timeline')
  }
  const text = params.toString()
  return text ? `?${text}` : ''
}

const PATH = '/streaks'

// ---------------------------------------------------------------------------
// Rodzaje serii i widoki
// ---------------------------------------------------------------------------

const MATCH_WORDS = ['mecz', 'mecze', 'meczów'] as const
const MINUTE_WORDS = ['minuta', 'minuty', 'minut'] as const
const SERIES_WORDS = ['seria', 'serie', 'serii'] as const

type KindMeta = {
  label: string
  title: string
  // Liczba + słowo („3 zwycięstwa z rzędu”, „3 mecze bez porażki”).
  words: readonly [string, string, string]
  suffix: string
  // Gdy serii teraz nie ma: „Ostatnie zwycięstwo: …”.
  lastHit: string
  // Pasek formy: co wyróżniono („serie zwycięstw z rzędu”) i dymek przycisku belki „Na wykresie”.
  chart: string
  // Oś czasu: kolor słupków — dobre serie zielone, remisy szare, złe czerwone.
  color: string
  // Seria minut (`size` = minuty).
  minutes?: boolean
}

const MINUTE_RULE = 'od gola do gola przez kolejne mecze, bez doliczonego czasu (gol w 90+3 = 90′), dogrywka — 120 minut; na liście serie od 90 minut'

const KIND_META: Record<Kind, KindMeta> = {
  wins: {
    label: 'Zwycięstwa',
    title: 'Zwycięstwa z rzędu. Mecz rozstrzygnięty w serii rzutów karnych liczy się jako remis — przerywa serię.',
    words: ['zwycięstwo', 'zwycięstwa', 'zwycięstw'],
    suffix: 'z rzędu',
    lastHit: 'Ostatnie zwycięstwo',
    chart: 'serie zwycięstw z rzędu',
    color: 'var(--kv-chart-win)',
  },
  unbeaten: {
    label: 'Bez porażki',
    title: 'Mecze bez porażki z rzędu — zwycięstwa i remisy (seria rzutów karnych = remis).',
    words: MATCH_WORDS,
    suffix: 'bez porażki',
    lastHit: 'Ostatni mecz bez porażki',
    chart: 'serie meczów bez porażki',
    color: 'var(--kv-chart-win)',
  },
  draws: {
    label: 'Remisy',
    title: 'Remisy z rzędu — także mecze rozstrzygnięte w serii rzutów karnych.',
    words: ['remis', 'remisy', 'remisów'],
    suffix: 'z rzędu',
    lastHit: 'Ostatni remis',
    chart: 'serie remisów z rzędu',
    color: 'var(--kv-chart-draw)',
  },
  winless: {
    label: 'Bez zwycięstwa',
    title: 'Mecze bez zwycięstwa z rzędu — remisy i porażki (seria rzutów karnych = remis).',
    words: MATCH_WORDS,
    suffix: 'bez zwycięstwa',
    lastHit: 'Ostatni mecz bez zwycięstwa',
    chart: 'serie meczów bez zwycięstwa',
    color: 'var(--kv-chart-loss)',
  },
  losses: {
    label: 'Porażki',
    title: 'Porażki z rzędu. Mecz rozstrzygnięty w serii rzutów karnych liczy się jako remis — przerywa serię.',
    words: ['porażka', 'porażki', 'porażek'],
    suffix: 'z rzędu',
    lastHit: 'Ostatnia porażka',
    chart: 'serie porażek z rzędu',
    color: 'var(--kv-chart-loss)',
  },
  scored: {
    label: 'Z golem',
    title: 'Mecze z rzędu, w których Polska strzeliła gola — wynik meczu (z dogrywką; gol samobójczy rywala liczy się Polsce; bez serii rzutów karnych).',
    words: MATCH_WORDS,
    suffix: 'z golem',
    lastHit: 'Ostatni mecz z golem',
    chart: 'serie meczów z golem',
    color: 'var(--kv-chart-win)',
  },
  blank: {
    label: 'Bez gola',
    title: 'Mecze z rzędu bez gola Polski — wynik meczu (z dogrywką; bez serii rzutów karnych).',
    words: MATCH_WORDS,
    suffix: 'bez gola',
    lastHit: 'Ostatni mecz bez gola',
    chart: 'serie meczów bez gola',
    color: 'var(--kv-chart-loss)',
  },
  blankMin: {
    label: 'Minuty bez gola',
    title: `Minuty z rzędu bez gola Polski — ${MINUTE_RULE}.`,
    words: MINUTE_WORDS,
    suffix: 'bez strzelonego gola',
    lastHit: 'Ostatni gol Polski',
    chart: 'serie minut bez strzelonego gola',
    color: 'var(--kv-chart-loss)',
    minutes: true,
  },
  clean: {
    label: 'Bez straconego',
    title: 'Mecze z rzędu bez straconego gola — czyste konta (wynik meczu z dogrywką; bez serii rzutów karnych).',
    words: MATCH_WORDS,
    suffix: 'bez straconego gola',
    lastHit: 'Ostatni mecz bez straconego gola',
    chart: 'serie meczów bez straconego gola',
    color: 'var(--kv-chart-win)',
  },
  conceded: {
    label: 'Ze straconym',
    title: 'Mecze z rzędu ze straconym golem — wynik meczu (z dogrywką; bez serii rzutów karnych).',
    words: MATCH_WORDS,
    suffix: 'ze straconym golem',
    lastHit: 'Ostatni mecz ze straconym golem',
    chart: 'serie meczów ze straconym golem',
    color: 'var(--kv-chart-loss)',
  },
  cleanMin: {
    label: 'Minuty bez straconego',
    title: `Minuty z rzędu bez straconego gola — ${MINUTE_RULE}.`,
    words: MINUTE_WORDS,
    suffix: 'bez straconego gola',
    lastHit: 'Ostatni stracony gol',
    chart: 'serie minut bez straconego gola',
    color: 'var(--kv-chart-win)',
    minutes: true,
  },
}

function kindOptions(tab: Tab) {
  return TAB_KINDS[tab].map((key) => ({ key, label: KIND_META[key].label, title: KIND_META[key].title }))
}
// Przy wykresie ten sam wybór w belce „Na wykresie” — dymek mówi, co pokaże wykres.
function kindChartOptions(tab: Tab) {
  return TAB_KINDS[tab].map((key) => ({
    key,
    label: KIND_META[key].label,
    title: `Na wykresie ${KIND_META[key].chart} (${KIND_META[key].minutes ? `od ${MIN_MINUTES} minut` : `od ${MIN_STREAK} meczów`})`,
  }))
}
const CHART_FORMS: ReadonlyArray<{ key: ChartForm; label: string; title: string }> = [
  { key: 'strip', label: 'Pasek formy', title: 'Mecze rok po roku — kwadracik = zwycięstwo, remis albo porażka; serie wyróżnione, pozostałe mecze bledsze' },
  { key: 'timeline', label: 'Oś czasu', title: 'Serie na osi lat — słupek = seria (szerokość: od pierwszego do ostatniego meczu, wysokość: liczba meczów); najdłuższe do 10 w pełnym kolorze' },
]

const VIEW_OPTIONS: ReadonlyArray<{ key: View; label: string; title: string }> = [
  { key: 'all', label: 'Wszystkie', title: 'Wszystkie serie Polski — od najdłuższej; nad tabelą seria, która trwa teraz, z miejscem w historii' },
  { key: 'rivals', label: 'Z rywalami', title: 'Najdłuższa seria z każdym rywalem (kolejne mecze z tym rywalem — ZSRR liczony z Rosją, jak na karcie Rywale) i seria, która trwa teraz' },
  { key: 'stadiums', label: 'Na stadionach', title: 'Najdłuższa seria na każdym stadionie (kolejne mecze Polski na tym stadionie) i seria, która trwa teraz' },
]

// „3 zwycięstwa z rzędu”, „3 mecze bez porażki”; jeden mecz — „1 zwycięstwo” (bez „z rzędu”).
function streakPhrase(kind: Kind, count: number): string {
  const meta = KIND_META[kind]
  const words = `${formatNumber(count)} ${pluralPl(count, ...meta.words)}`
  return meta.suffix === 'z rzędu' && count === 1 ? words : `${words} ${meta.suffix}`
}

// ---------------------------------------------------------------------------
// Drobne teksty i komórki
// ---------------------------------------------------------------------------

function rivalNameOf(match: PublicMatch): string {
  return match.opponentCountryName ?? (match.polandSide === 1 ? match.awayTeamName : match.homeTeamName)
}

// Pasek formy w Golach — kwadracik w kolorze warunku pary rodzajów (decyzja użytkownika 2027-01-01): z golem / bez gola,
// bez straconego / ze straconym; kolumna z prawej — mecze rodzaju z belki w roku.
const FORM_PAIRS: Record<GoalStreakKind, { good: GoalStreakKind; goodLabel: string; badLabel: string }> = {
  scored: { good: 'scored', goodLabel: 'Z golem', badLabel: 'Bez gola' },
  blank: { good: 'scored', goodLabel: 'Z golem', badLabel: 'Bez gola' },
  clean: { good: 'clean', goodLabel: 'Bez straconego', badLabel: 'Ze straconym' },
  conceded: { good: 'clean', goodLabel: 'Bez straconego', badLabel: 'Ze straconym' },
}

function formMarksOf(kind: Kind): FormMarks | undefined {
  if (!(kind in FORM_PAIRS)) return undefined
  const goalKind = kind as GoalStreakKind
  const pair = FORM_PAIRS[goalKind]
  return {
    good: goalHit(pair.good),
    goodLabel: pair.goodLabel,
    badLabel: pair.badLabel,
    column: KIND_META[goalKind].label,
    counts: goalHit(goalKind),
    phrase: `mecze ${KIND_META[goalKind].suffix}`,
  }
}

function matchText(match: PublicMatch): string {
  const score = match.finalScore ?? '–'
  const shootout = match.shootoutScore ? `, karne ${match.shootoutScore}` : ''
  return `${formatDate(match.date)} · ${match.homeTeamName} – ${match.awayTeamName} ${score}${shootout} · ${matchCompetitionLabel(match)}`
}

function balanceText(streak: Streak): string {
  return `${streak.wins}-${streak.draws}-${streak.losses}`
}

function goalsText(streak: Streak): string {
  return `${streak.scored}:${streak.conceded}`
}

function coachesText(streak: Streak): string {
  return streak.coaches.length > 0 ? streak.coaches.join(', ') : '–'
}

const SMALL_FLAG = 'h-[12px] w-[18px] shrink-0 md:h-[14px] md:w-[21px]'

function RivalFlag({ match }: { match: PublicMatch }) {
  return <CountryFlag fifaCode={match.opponentCountryFifa} countryName={rivalNameOf(match)} glossy className={SMALL_FLAG} />
}

function DateChip({ date }: { date: string }) {
  return <span className="kv-chip inline-flex w-fit shrink-0 items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(date)}</span>
}

function LiveBadge({ minutes = false }: { minutes?: boolean }) {
  return (
    <span
      className="inline-flex shrink-0 items-center rounded-md border border-[var(--kv-green-bright)] px-1.5 py-px text-[11px] font-bold uppercase tracking-wide text-[var(--kv-green-bright)]"
      data-tooltip={minutes ? 'Seria trwa — nie przerwał jej jeszcze żaden gol' : 'Seria trwa — nie przerwał jej jeszcze żaden mecz'}
    >
      trwa
    </span>
  )
}

// Wynik z perspektywy Polski (gole Polski : rywala) z flagą rywala; ramka — zwycięstwo / porażka Polski.
function RivalScore({ match }: { match: PublicMatch }) {
  const outcome = polandOutcome(match)
  const borderColor = outcome === 'W' ? 'var(--kv-win)' : outcome === 'L' ? 'var(--kv-loss)' : 'var(--kv-chip-border)'
  return (
    <span className="inline-flex items-center gap-2" data-tooltip={`${matchText(match)}${scoreTooltip(match) ? `\n${scoreTooltip(match)}` : ''}`}>
      <RivalFlag match={match} />
      <span className="inline-flex min-w-[2.75rem] items-center justify-center rounded-md border-[1.5px] bg-[var(--kv-score-bg)] px-1.5 py-0.5 text-[13px] font-bold tabular-nums" style={{ borderColor }}>
        {goalsOfSide(match, match.polandSide)}:{goalsOfSide(match, otherSide(match.polandSide))}
      </span>
    </span>
  )
}

// --- Serie minut ---

// Minuta gola z doliczonym czasem („90+3′”).
function goalMinuteText(goal: FlowGoal): string {
  return `${goal.minute ?? '?'}${goal.extra ? `+${goal.extra}` : ''}′`
}

function scorerOf(goal: FlowGoal, short = false): string {
  const name = goal.scorer ? (short ? shortDisplayName(goal.scorer) : displayName(goal.scorer)) : 'nieznany strzelec'
  return goal.kind === 'own' ? `${name} (sam.)` : name
}

// „Dimitris Salpingidis 51′ (Grecja)”; gol samobójczy — z dopiskiem.
function goalText(goal: FlowGoal, match: PublicMatch): string {
  const team = goal.polish ? 'Polska' : rivalNameOf(match)
  return `${scorerOf(goal)} ${goalMinuteText(goal)} (${team}${goal.kind === 'own' ? ', gol samobójczy' : goal.kind === 'penalty' ? ', z karnego' : ''})`
}

// Przerwał (seria minut): flaga drużyny, której gol się liczy, nazwisko i minuta; w dymku mecz.
function GoalBreaker({ goal, match }: { goal: FlowGoal; match: PublicMatch }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5" data-tooltip={`Gol: ${goalText(goal, match)}\n${matchText(match)}`}>
      {goal.polish ? <CountryFlag fifaCode="POL" countryName="Polska" glossy className={SMALL_FLAG} /> : <RivalFlag match={match} />}
      <span className="truncate text-[14px] font-semibold">{scorerOf(goal, true)}</span>
      <span className="shrink-0 text-[13px] font-bold tabular-nums">{goalMinuteText(goal)}</span>
    </span>
  )
}

// Minuty serii w meczu (rozwinięcie): pierwszy — „od 78′”, ostatni — „do 51′”, jeden mecz — „78′–85′”, reszta — cały mecz.
function minuteCellText(streak: Streak, index: number): string {
  const span = streak.minutes
  if (!span) return ''
  const first = index === 0 && span.from > 0
  const last = index === streak.matches.length - 1 && span.goal !== null
  if (first && last) return `${span.from}′–${span.to}′`
  if (first) return `od ${span.from}′`
  if (last) return `do ${span.to}′`
  return `${span.perMatch[index] ?? 0}′`
}

// „15.11.2011 · Węgry · 78′” (Od / Do w podsumowaniu).
function minuteEdgeText(match: PublicMatch, minute: number): string {
  return `${formatDate(match.date)} · ${rivalNameOf(match)} · ${minute}′`
}

function keyboardToggle(action: () => void) {
  return (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      action()
    }
  }
}

// ---------------------------------------------------------------------------
// Kolumny
// ---------------------------------------------------------------------------

const COL = {
  length: { key: 'length', label: 'Mecze', title: 'Długość serii — mecze z rzędu (filtry wybierają mecze ciągu, np. „u siebie” = kolejne mecze u siebie)', width: '4.5rem', filters: 'applied' },
  from: { key: 'from', label: 'Data', title: 'Kiedy zaczęła się seria — sortowanie od najnowszej albo od najstarszej', filters: 'applied' },
  balance: { key: 'balance', label: 'Z-R-P', title: 'Bilans Polski w meczach serii: zwycięstwa, remisy, porażki (seria karnych = remis)', width: '5.5rem', sortable: false },
  goals: { key: 'goals', label: 'Gole', title: 'Gole Polski i rywali w meczach serii (bez serii rzutów karnych)', width: '4.5rem', sortable: false },
  coach: { key: 'coach', label: 'Trener', title: 'Trener Polski w meczach serii (kilku — po kolei)', sortable: false },
  breaker: { key: 'breaker', label: 'Przerwał', title: 'Mecz, który przerwał serię — rywal i wynik Polski (w dymku cały mecz); seria, która trwa — „–”', width: '7.5rem', sortable: false },
  record: { key: 'record', label: 'Rekord', title: 'Najdłuższa seria (przy równych — najnowsza; w dymku, ile razy)', width: '4.5rem', filters: 'applied' },
  period: { key: 'period', label: 'Okres', title: 'Lata najdłuższej serii (w dymku — daty)', width: '8.5rem', sortable: false },
  current: { key: 'current', label: 'Teraz', title: 'Seria, która trwa teraz (ostatni mecz jej nie przerwał); „–” — ostatni mecz ją przerwał', width: '4.5rem', filters: 'applied' },
  matches: { key: 'matches', label: 'Mecze', title: 'Wszystkie mecze ciągu (filtry i okres)', width: '4.5rem', filters: 'applied' },
  // Serie minut.
  minutes: { key: 'length', label: 'Minuty', title: 'Długość serii w minutach — od gola do gola przez kolejne mecze, bez doliczonego czasu (dogrywka — 120)', width: '4.5rem', filters: 'applied' },
  games: { key: 'games', label: 'Mecze', title: 'Ile meczów obejmuje seria (pierwszy i ostatni — od minuty / do minuty)', width: '4.5rem', sortable: false },
  goal: { key: 'goal', label: 'Przerwał', title: 'Gol, który przerwał serię — strzelec i minuta (w dymku mecz); seria, która trwa — „–”', width: '11rem', sortable: false },
} as const satisfies Record<string, KvHeadColumn>

const MOBILE_COL = '3.25rem'

// Pierwszy kierunek kolumny: Data — od najnowszej; liczby — od największej.
const FIRST_DIR: Record<SortKey, KvSortDir> = { length: 'desc', from: 'desc', record: 'desc', current: 'desc', matches: 'desc' }

// ---------------------------------------------------------------------------
// Wiersze grup (Z rywalami / Na stadionach)
// ---------------------------------------------------------------------------

type GroupRow = {
  key: string
  name: string
  // Dopisek (stadion — miasto), dymek nazwy (rywal — państwa-poprzednicy, stadion — pełna i dawne nazwy) i teksty
  // wyszukiwarki.
  detail: string | null
  tooltip: string | undefined
  search: string[]
  fifa: string | null
  flagName: string
  href: string
  record: { best: Streak; count: number }
  current: Streak | null
  matches: number
  // Wszystkie serie grupy od MIN_STREAK — dymek „2 razy”.
  records: Streak[]
}

function stadiumHref(stadiumId: string, last: PublicMatch): string {
  const params = new URLSearchParams()
  if (last.venueCountryId) params.set('vcountry', last.venueCountryId)
  if (last.venueCityId) params.set('vcity', last.venueCityId)
  params.set('vstadium', stadiumId)
  return `/matches?${params.toString()}`
}

function groupRowOf(view: View, group: StreakGroup, listed: (streak: Streak) => boolean, inPeriod: (match: PublicMatch) => boolean, min: number): GroupRow | null {
  const record = groupRecord(group.streaks, listed, min)
  if (!record) return null
  const last = group.matches[group.matches.length - 1]
  const records = group.streaks.filter((streak) => streak.size === record.best.size && listed(streak))
  const matches = group.matches.filter(inPeriod).length
  if (view === 'rivals') {
    const name = last.opponentSuccessorName ?? rivalNameOf(last)
    const former = [...new Set(group.matches.map(rivalNameOf))].filter((item) => item !== name)
    return {
      key: group.key,
      name,
      detail: null,
      tooltip: former.length > 0 ? `W tym: ${former.join(', ')}` : undefined,
      search: [name, ...former],
      fifa: last.opponentSuccessorFifa ?? last.opponentCountryFifa,
      flagName: name,
      href: `/countries/${group.key}`,
      record,
      current: group.current,
      matches,
      records,
    }
  }
  const name = last.venueStadiumCurrentShortName ?? last.venueStadiumCurrentName ?? last.venueStadiumName ?? '–'
  const full = last.venueStadiumCurrentName ?? name
  const former = [...new Set(group.matches.map((match) => match.venueStadiumName).filter((item): item is string => Boolean(item)))].filter((item) => item !== full && item !== name)
  return {
    key: group.key,
    name,
    detail: last.venueCityName,
    tooltip: [full !== name ? full : null, former.length > 0 ? `Dawniej: ${former.join(', ')}` : null].filter(Boolean).join('\n') || undefined,
    search: [name, full, last.venueCityName ?? '', ...former],
    fifa: last.venueCountryFifa,
    flagName: last.venueCountryName ?? '',
    href: stadiumHref(group.key, last),
    record,
    current: group.current,
    matches,
    records,
  }
}

function groupValue(row: GroupRow, key: SortKey): number {
  if (key === 'current') return row.current?.size ?? 0
  if (key === 'matches') return row.matches
  return row.record.best.size
}

// ---------------------------------------------------------------------------
// Karta
// ---------------------------------------------------------------------------

export default function PublicStreaksV2({
  data,
  error,
  initialSearch,
  flows,
  flowsStatus,
  onFlowsNeeded,
}: {
  data: StreaksData | null
  error: string | null
  initialSearch: string
  // Przebieg meczów (minuty goli) — serie minut w Golach; null — jeszcze nie wczytany.
  flows: ReadonlyMap<number, MatchFlow> | null
  flowsStatus: FlowsStatus
  onFlowsNeeded: () => void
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
    const url = `${PATH}${buildSearch(next)}`
    if (push) window.history.pushState(null, '', url)
    else window.history.replaceState(null, '', url)
    setUi(next)
    setVisibleCount(KV_PAGE_SIZE)
  }

  const { view, kind } = ui
  const grouped = view !== 'all'
  const meta = KIND_META[kind]
  const chartOn = ui.as === 'chart' && !grouped
  const minuteKind = isMinuteKind(kind)
  // Serie minut — tylko oś czasu (pasek formy pokazuje całe mecze).
  const chartForm: ChartForm = minuteKind ? 'timeline' : ui.form
  // Najmniejsza seria na liście: 2 mecze albo 90 minut.
  const minSize = minuteKind ? MIN_MINUTES : MIN_STREAK
  const flowsMissing = minuteKind && !flows

  useEffect(() => {
    if (minuteKind) onFlowsNeeded()
  }, [minuteKind, onFlowsNeeded])

  const catalog = data?.matches ?? NO_MATCHES
  const streakMatches = useMemo(() => catalog.filter(isStreakMatch), [catalog])

  const { comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp } = ui
  const filters = useMemo<MatchFilterState>(
    () => ({ comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp }),
    [comp, stage, from, to, venue, vcountry, vcity, vstadium, conf, opp]
  )
  const filterOptions = useMemo(() => buildMatchFilterOptions(streakMatches, filters, 'poland'), [streakMatches, filters])

  // Ciąg meczów: filtry bez Okresu (Okres tylko zawęża listę — seria, która choć jednym meczem jest w okresie).
  const sequenceFilters = useMemo<MatchFilterState>(() => ({ ...filters, from: '', to: '' }), [filters])
  const sequence = useMemo(() => streakSequence(catalog, allowedMatches(catalog, sequenceFilters, 'poland')), [catalog, sequenceFilters])
  const fromYear = from ? Number(from) : null
  const toYear = to ? Number(to) : null
  const periodMatches = useMemo(
    () => sequence.filter((match) => (fromYear === null || match.year >= fromYear) && (toYear === null || match.year <= toYear)),
    [sequence, fromYear, toYear]
  )

  function selectVenue(level: VenueLevel, id: string | null) {
    update(cascadeVenueSelection(streakMatches, level, id))
  }

  const query = normalizeText(ui.q.trim())
  const activeFilterCount = countActiveMatchFilters(filters) + (ui.q.trim() ? 1 : 0)

  // --- Serie całego ciągu: miejsca w historii (bez Okresu) i seria, która trwa ---

  // Serie ciągu (także ciągu grupy — rywala, stadionu): meczów albo minut.
  const findIn = useMemo(() => {
    if (isMinuteKind(kind)) {
      const against = kind === 'cleanMin' ? 'conceded' : 'scored'
      return (matches: readonly PublicMatch[]) => (flows ? findMinuteStreaks(matches, flows, against) : NO_STREAKS)
    }
    const hit = hitOf(kind)
    return (matches: readonly PublicMatch[]) => findStreaks(matches, hit)
  }, [kind, flows])
  const streaks = useMemo(() => findIn(sequence), [findIn, sequence])
  const ranks = useMemo(() => rankStreaks(streaks, minSize), [streaks, minSize])
  const now = useMemo(() => currentStreak(streaks, ranks, sequence), [streaks, ranks, sequence])
  // Serie w okresie (od 2 meczów / 90 minut) — lista i ramka.
  const periodStreaks = useMemo(
    () => streaks.filter((streak) => streak.size >= minSize && streakInPeriod(streak, fromYear, toYear)),
    [streaks, minSize, fromYear, toYear]
  )

  // --- Sortowanie ---

  const sortKeys = grouped ? GROUP_SORT : ALL_SORT
  const defaultSortKey: SortKey = grouped ? 'record' : 'length'
  const sortKey: SortKey = ui.sort && sortKeys.includes(ui.sort) ? ui.sort : defaultSortKey
  const sortDir: KvSortDir = ui.sort && sortKeys.includes(ui.sort) ? ui.dir : 'desc'
  const variableKey: GroupVariable = sortKey === 'current' || sortKey === 'matches' ? sortKey : ui.show ?? 'current'

  function changeSort(key: SortKey) {
    const nextDir: KvSortDir = sortKey !== key ? FIRST_DIR[key] : sortDir === 'desc' ? 'asc' : 'desc'
    const show = grouped && key === 'record' && variableKey !== 'current' ? variableKey : null
    if (key === defaultSortKey && nextDir === 'desc') update({ sort: null, dir: 'desc', show })
    else update({ sort: key, dir: nextDir, show })
  }

  // --- Wszystkie ---

  const listedStreaks = useMemo(() => {
    if (grouped) return []
    const matchesQuery = (streak: Streak) =>
      !query
      || streak.matches.some((match) => normalizeText(`${rivalNameOf(match)} ${match.opponentSuccessorName ?? ''}`).includes(query))
      || streak.coaches.some((coach) => normalizeText(coach).includes(query))
      || Boolean(streak.minutes?.goal?.scorer && normalizeText(displayName(streak.minutes.goal.scorer)).includes(query))
    const factor = sortDir === 'asc' ? -1 : 1
    return periodStreaks
      .filter(matchesQuery)
      .sort((a, b) => (sortKey === 'from'
        ? factor * compareMatchesChronologically(b.first, a.first) || factor * ((b.minutes?.from ?? 0) - (a.minutes?.from ?? 0))
        : factor * (b.size - a.size) || compareMatchesChronologically(a.first, b.first) || (a.minutes?.from ?? 0) - (b.minutes?.from ?? 0)))
  }, [grouped, periodStreaks, query, sortKey, sortDir])

  // --- Z rywalami / Na stadionach ---

  const groupRows = useMemo<GroupRow[]>(() => {
    if (!grouped) return []
    const keyOf = view === 'rivals' ? opponentKeyOf : (match: PublicMatch) => match.venueStadiumId
    const listed = (streak: Streak) => streakInPeriod(streak, fromYear, toYear)
    const inPeriod = (match: PublicMatch) => (fromYear === null || match.year >= fromYear) && (toYear === null || match.year <= toYear)
    const matchesQuery = (row: GroupRow) => !query || row.search.some((text) => normalizeText(text).includes(query))
    const factor = sortDir === 'asc' ? -1 : 1
    return groupStreaks(sequence, keyOf, findIn)
      .map((group) => groupRowOf(view, group, listed, inPeriod, minSize))
      .filter((row): row is GroupRow => row !== null && matchesQuery(row))
      .sort((a, b) =>
        factor * (groupValue(b, sortKey) - groupValue(a, sortKey))
        || groupValue(b, 'record') - groupValue(a, 'record')
        || groupValue(b, 'current') - groupValue(a, 'current')
        || b.matches - a.matches
        || a.name.localeCompare(b.name, 'pl'))
  }, [grouped, view, sequence, findIn, minSize, fromYear, toYear, query, sortKey, sortDir])

  // Miejsce w grupach — według sortowanej kolumny (równe wartości — to samo miejsce).
  const groupPlaces = useMemo(
    () => numberInOrder(groupRows.map((row) => [row.key, groupValue(row, sortKey)] as const), (a, b) => (sortDir === 'asc' ? a - b : b - a)),
    [groupRows, sortKey, sortDir]
  )

  // --- Dekady (tylko Wszystkie: wiersz = seria, dekada jej pierwszego meczu) ---

  const decadesMeaning = 'dekada pierwszego meczu serii'
  const decadesReason = grouped ? kvDecadesRowsReason(view === 'rivals' ? 'rywale' : 'stadiony') : kvDecadesReason(chartOn ? 'chart' : 'table')
  const decadesOn = useKvDecades() && !decadesReason

  // --- Pasek formy: wyróżnione serie = serie z tabeli (filtry, okres, szukaj) ---

  const chartStreakOf = useMemo(() => {
    const map = new Map<string, Streak>()
    if (!chartOn) return map
    for (const streak of listedStreaks) for (const match of streak.matches) map.set(match.id, streak)
    return map
  }, [chartOn, listedStreaks])
  const formMarks = useMemo(() => formMarksOf(kind), [kind])

  // Oś czasu: lata osi — mecze ciągu w okresie (seria sprzed okresu jest ucięta na brzegu).
  const axisFrom = periodMatches[0]?.year ?? fromYear ?? 0
  const axisTo = periodMatches[periodMatches.length - 1]?.year ?? toYear ?? axisFrom

  function timelineDetails(streak: Streak) {
    const rank = ranks.get(streak.key)
    const breaker = streak.breaker
    const span = streak.minutes
    const title = `${streakPhrase(kind, streak.size)}${rank !== undefined ? ` · ${rank}. miejsce` : ''}`
    if (span) {
      return {
        title,
        lines: [
          `${formatDate(streak.first.date)} ${span.from}′ – ${formatDate(streak.last.date)} ${span.to}′${streak.live ? ' · trwa' : ''}`,
          `${formatNumber(streak.length)} ${pluralPl(streak.length, ...MATCH_WORDS)}`,
          `Trener: ${coachesText(streak)}`,
          span.goal
            ? `Przerwał: ${goalText(span.goal, streak.last)}`
            : breaker
              ? `Przerwał: ${formatDate(breaker.date)} ${breaker.homeTeamName} – ${breaker.awayTeamName} ${breaker.finalScore ?? ''}`.trim()
              : 'Seria trwa — nie przerwał jej jeszcze żaden gol',
        ],
      }
    }
    return {
      title,
      lines: [
        `${formatDate(streak.first.date)} – ${formatDate(streak.last.date)}${streak.live ? ' · trwa' : ''}`,
        `Z-R-P ${balanceText(streak)} · gole ${goalsText(streak)}`,
        `Trener: ${coachesText(streak)}`,
        breaker
          ? `Przerwał: ${formatDate(breaker.date)} ${breaker.homeTeamName} – ${breaker.awayTeamName} ${breaker.finalScore ?? ''}`.trim()
          : 'Seria trwa — nie przerwał jej jeszcze żaden mecz',
      ],
    }
  }

  // Kliknięcie meczu serii na wykresie → tabela z rozwiniętą serią, przewiniętą na środek. Wstecz — wykres.
  function openInTable(streak: Streak) {
    const index = listedStreaks.findIndex((item) => item.key === streak.key)
    update({ as: 'table' }, true)
    if (index >= KV_PAGE_SIZE) setVisibleCount(Math.ceil((index + 1) / KV_PAGE_SIZE) * KV_PAGE_SIZE)
    setExpandedKey(`s:${streak.key}`)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.querySelector(`[data-streak-row="${streak.key}"]`)?.scrollIntoView({ block: 'center' })
    }))
  }

  // --- Ramka: Mecze · Serie · Rekord (w zakresie filtrów i okresu) ---

  const record = periodStreaks.reduce<Streak | null>((best, streak) => (!best || streak.size > best.size ? streak : best), null)
  const recordCount = record ? periodStreaks.filter((streak) => streak.size === record.size).length : 0
  const stats: [KvStatsItem, KvStatsItem, KvStatsItem] = [
    { value: formatNumber(periodMatches.length), label: 'Mecze', title: 'Mecze Polski na liście — rozegrane, bez walkowerów (filtry i okres)', filters: 'applied' },
    {
      value: flowsMissing ? '–' : formatNumber(periodStreaks.length),
      label: 'Serie',
      title: `Serie (${minuteKind ? `od ${MIN_MINUTES} minut` : `od ${MIN_STREAK} meczów`}): ${meta.label.toLowerCase()} — choć jednym meczem w okresie`,
      filters: 'applied',
    },
    {
      value: record ? `${formatNumber(record.size)}${minuteKind ? '′' : ''}` : '–',
      label: 'Rekord',
      title: record
        ? `Najdłuższa seria: ${streakPhrase(kind, record.size)} — ${formatDate(record.first.date)} – ${formatDate(record.last.date)}${recordCount > 1 ? ` (${recordCount} takie serie; tu najstarsza)` : ''}`
        : 'Najdłuższa seria',
      filters: 'applied',
    },
  ]

  // -------------------------------------------------------------------------
  // Render: wspólne fragmenty
  // -------------------------------------------------------------------------

  function toggle(key: string) {
    setExpandedKey((current) => (current === key ? null : key))
  }

  function expandableRowProps(key: string) {
    return { role: 'button', tabIndex: 0, 'aria-expanded': expandedKey === key, onClick: () => toggle(key), onKeyDown: keyboardToggle(() => toggle(key)) } as const
  }

  // Rozwinięcie serii: mecze po kolei (komputer — trener przy pierwszym meczu i przy zmianie), na dole mecz, który ją
  // przerwał, albo „Seria trwa”; nad meczami (telefon) liczby z kolumn, które się nie mieszczą. Seria minut: w komórce
  // minuty serii w meczu („od 78′”, „90′”, „do 51′”), na dole gol, który ją przerwał.
  function renderStreakExpansion(streak: Streak, hidden: ReadonlyArray<readonly [string, ReactNode]>, top?: ReactNode, link?: ReactNode) {
    const coachOf = (match: PublicMatch, index: number) => {
      const coach = match.polandCoach ?? ''
      const previous = index > 0 ? streak.matches[index - 1].polandCoach ?? '' : null
      return coach && coach !== previous ? <span className="truncate text-[var(--kv-text-muted)] max-md:hidden" data-tooltip="Trener Polski">{coach}</span> : null
    }
    const indexOf = new Map(streak.matches.map((match, index) => [match.id, index]))
    const span = streak.minutes
    const cellOf = (match: PublicMatch) => {
      const index = indexOf.get(match.id) ?? 0
      if (!span) return coachOf(match, index)
      return (
        <>
          {coachOf(match, index)}
          <span className="shrink-0 font-bold" data-tooltip={`Minuty serii w tym meczu: ${span.perMatch[index] ?? 0}`}>{minuteCellText(streak, index)}</span>
        </>
      )
    }
    return (
      <KvExpansion
        items={streak.matches}
        itemKey={(match) => match.id}
        pageSize={Math.max(KV_EXPAND_PAGE, streak.length)}
        renderItem={(match) => <KvMatchLine match={match} score={<MatchScore match={match} />} cell={cellOf(match)} />}
        top={top}
        summary={hidden.length > 0 ? <PhoneSummary items={hidden} /> : undefined}
        footer={
          <>
            {span?.goal ? (
              <div className="kv-row flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-dashed border-[var(--kv-row-border)] px-4 py-2 text-[13px] max-md:px-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">Przerwał</span>
                <span className="font-semibold">Gol: {goalText(span.goal, streak.last)}</span>
              </div>
            ) : streak.breaker ? (
              <div className="border-t border-dashed border-[var(--kv-row-border)]">
                <KvMatchLine
                  match={streak.breaker}
                  score={<MatchScore match={streak.breaker} />}
                  cell={<span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]" data-tooltip="Ten mecz przerwał serię">Przerwał</span>}
                />
              </div>
            ) : (
              <div className="kv-row border-t border-dashed border-[var(--kv-row-border)] px-4 py-2 text-[13px] font-semibold text-[var(--kv-green-bright)]">
                {span ? 'Seria trwa — nie przerwał jej jeszcze żaden gol.' : 'Seria trwa.'}
              </div>
            )}
            {link}
          </>
        }
      />
    )
  }

  function streakSummary(streak: Streak): Array<[string, ReactNode]> {
    const span = streak.minutes
    if (span) {
      return [
        ['Od', minuteEdgeText(streak.first, span.from)],
        ['Do', streak.live ? `${formatDate(streak.last.date)} · ${rivalNameOf(streak.last)} · trwa` : minuteEdgeText(streak.last, span.to)],
        ['Mecze', formatNumber(streak.length)],
        ['Trener', coachesText(streak)],
        ...(span.goal ? [['Przerwał', `${scorerOf(span.goal, true)} ${goalMinuteText(span.goal)}`] as [string, ReactNode]] : []),
      ]
    }
    return [
      ['Od', `${formatDate(streak.first.date)} · ${rivalNameOf(streak.first)}`],
      ['Do', `${formatDate(streak.last.date)} · ${rivalNameOf(streak.last)}`],
      ['Z-R-P', balanceText(streak)],
      ['Gole', goalsText(streak)],
      ['Trener', coachesText(streak)],
      ...(streak.breaker ? [['Przerwał', <RivalScore key="b" match={streak.breaker} />] as [string, ReactNode]] : []),
    ]
  }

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

  function mobileSort() {
    const options: KvMobileSortOption<SortKey>[] = grouped
      ? [
          { key: 'record', label: 'Rekord' },
          { key: 'current', label: 'Teraz' },
          { key: 'matches', label: 'Mecze' },
        ]
      : [
          { key: 'length', label: minuteKind ? 'Minuty (długość serii)' : 'Mecze (długość serii)' },
          { key: 'from', label: 'Data (początek serii)', order: KV_ORDER_DATE },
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

  // -------------------------------------------------------------------------
  // Render: wiersz „Teraz” (Wszystkie)
  // -------------------------------------------------------------------------

  function renderNow() {
    const { streak, rank, lastHit, lastMatch } = now
    const outOfPeriod = lastMatch !== null && toYear !== null && lastMatch.year > toYear
    const open = expandedKey === 'now' && streak !== null
    const label = <span className="shrink-0 text-[12px] font-bold uppercase tracking-wider text-[var(--kv-green-bright)]">Teraz</span>
    const frame = 'rounded-xl border border-[var(--kv-bar-border)] border-l-4 [border-left-color:var(--kv-bar-accent)] bg-[var(--kv-row-bg)]'
    if (!lastMatch) return null
    if (!streak) {
      return (
        <div className={`${frame} flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2`}>
          {label}
          <span className="text-[15px] font-bold">Brak serii</span>
          <span className="text-[13px] font-semibold text-[var(--kv-text-muted)]">
            {lastHit ? `${meta.lastHit}: ${matchText(lastHit)}` : `${meta.lastHit}: brak w tych meczach`}
          </span>
          {outOfPeriod ? <span className="text-[12px] text-[var(--kv-text-subtle)]">Okres nie obejmuje ostatniego meczu</span> : null}
        </div>
      )
    }
    const firstGame = `${streak.first.homeTeamName} – ${streak.first.awayTeamName} ${streak.first.finalScore ?? ''}`.trim()
    const since = streak.minutes
      ? `od ${streak.minutes.from}′ meczu ${firstGame} (${formatDate(streak.first.date)})`
      : streak.length === 1 ? matchText(streak.first) : `od ${formatDate(streak.first.date)} (${firstGame})`
    const noPlace = minuteKind
      ? `Serią jest co najmniej ${MIN_MINUTES} minut — ta ma na razie ${formatNumber(streak.size)}`
      : `Serią są co najmniej ${MIN_STREAK} mecze — ta ma na razie jeden`
    return (
      <div className={`${frame} overflow-hidden`}>
        <div
          {...expandableRowProps('now')}
          className="kv-row flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2"
        >
          {label}
          <span className="text-[16px] font-bold">{streakPhrase(kind, streak.size)}</span>
          <span className="min-w-0 text-[13px] font-semibold text-[var(--kv-text-muted)]">{since}</span>
          <LiveBadge minutes={minuteKind} />
          {streak.length > 1 && !streak.minutes ? <span className="text-[13px] font-semibold tabular-nums text-[var(--kv-text-muted)] max-md:hidden">Z-R-P {balanceText(streak)} · gole {goalsText(streak)}</span> : null}
          {outOfPeriod ? <span className="text-[12px] text-[var(--kv-text-subtle)]">Okres nie obejmuje ostatniego meczu</span> : null}
          <span className="ml-auto flex items-center gap-2">
            {rank !== null ? (
              <span className="text-[14px] font-bold tabular-nums" data-tooltip-info="Miejsce w historii — wśród wszystkich serii tego rodzaju (równe serie mają to samo miejsce)">
                {rank}. miejsce
              </span>
            ) : (
              <span className="text-[13px] font-semibold text-[var(--kv-text-subtle)]" data-tooltip-info={noPlace}>bez miejsca</span>
            )}
            <KvExpandChevron open={open} />
          </span>
        </div>
        {open ? renderStreakExpansion(streak, streakSummary(streak)) : null}
      </div>
    )
  }

  // -------------------------------------------------------------------------
  // Render: Wszystkie
  // -------------------------------------------------------------------------

  function renderAll() {
    if (listedStreaks.length === 0) return <KvPanelMessage>Brak serii pasujących do filtrów.</KvPanelMessage>
    if (minuteKind) return renderMinutes()
    // # | Okres (od – do) | Mecze | Z-R-P | Gole | Trener | Przerwał. Telefon: # | Okres (lata) | Mecze.
    const desktop = `2.75rem minmax(15rem,1fr) ${COL.length.width} ${COL.balance.width} ${COL.goals.width} minmax(7rem,11rem) ${COL.breaker.width}`
    const gridStyle = kvGridStyle(desktop, `2rem minmax(0,1fr) ${MOBILE_COL}`)
    const minRem = Math.ceil(2.75 + 15 + 4.5 + 5.5 + 4.5 + 7 + 7.5 + 0.75 * 7 + 2)
    const header = (
      <>
        <span />
        <span className="flex min-w-0 items-end justify-between gap-2">
          <KvHeadCount count={listedStreaks.length} words={SERIES_WORDS} />
          <KvHeadGroup columns={[COL.from]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        </span>
        <KvHeadGroup columns={[{ ...COL.length, width: undefined }]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={[{ ...COL.length, width: undefined }]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="md:hidden" sortHint />
        <KvHeadGroup columns={[COL.balance]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={[COL.goals]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={[COL.coach]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={[COL.breaker]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
      </>
    )
    const visible = listedStreaks.slice(0, visibleCount)
    const rows = visible.map((streak) => {
      const key = `s:${streak.key}`
      const open = expandedKey === key
      const rank = ranks.get(streak.key)
      const periodTitle = `Od: ${matchText(streak.first)}\nDo: ${matchText(streak.last)}${streak.live ? '\nSeria trwa' : ''}`
      return (
        <Fragment key={key}>
          <div {...expandableRowProps(key)} data-streak-row={streak.key} className={RIVAL_ROW_CLASS} style={gridStyle} {...kvDecadeAttr(decadesOn, decadeOfYear(streak.first.year))}>
            <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]" data-tooltip-info="Miejsce w historii — równe serie mają to samo miejsce (ex aequo); liczone ze wszystkich meczów w filtrach, bez okresu">
              {rank ?? ''}
            </span>
            <span className="flex min-w-0 items-center gap-2" data-tooltip={periodTitle}>
              <span className="flex min-w-0 items-center gap-1.5 max-md:hidden">
                <DateChip date={streak.first.date} />
                <RivalFlag match={streak.first} />
                <span className="px-0.5 text-[var(--kv-text-subtle)]">–</span>
                <DateChip date={streak.last.date} />
                <RivalFlag match={streak.last} />
              </span>
              <span className="truncate text-[15px] font-bold tabular-nums md:hidden">{formatYearRange(streak.first.year, streak.last.year)}</span>
              {streak.live ? <LiveBadge /> : null}
              <KvExpandChevron open={open} />
            </span>
            <span className="text-center text-[17px] font-bold tabular-nums">{formatNumber(streak.length)}</span>
            <span className="text-center text-[15px] font-semibold tabular-nums text-[var(--kv-text-muted)] max-md:hidden" data-tooltip={`Zwycięstwa ${streak.wins}, remisy ${streak.draws}, porażki ${streak.losses}`}>{balanceText(streak)}</span>
            <span className="text-center text-[15px] font-semibold tabular-nums text-[var(--kv-text-muted)] max-md:hidden">{goalsText(streak)}</span>
            <span className="min-w-0 truncate text-[14px] font-semibold text-[var(--kv-text-muted)] max-md:hidden" data-tooltip={streak.coaches.length > 1 ? streak.coaches.join('\n') : undefined}>{coachesText(streak)}</span>
            <span className="flex justify-center max-md:hidden">
              {streak.breaker ? <RivalScore match={streak.breaker} /> : <span className="text-[14px] text-[var(--kv-text-subtle)]" data-tooltip="Seria trwa">–</span>}
            </span>
          </div>
          {open ? renderStreakExpansion(streak, streakSummary(streak)) : null}
        </Fragment>
      )
    })
    return (
      <>
        {mobileSort()}
        {renderTable(gridStyle, minRem, header, rows, listedStreaks.length - visible.length)}
      </>
    )
  }

  // Serie minut: # | Okres (data, flaga i minuta początku – końca) | Minuty | Mecze | Trener | Przerwał (strzelec
  // i minuta gola). Telefon: # | Okres (lata) | Minuty.
  function renderMinutes() {
    const desktop = `2.75rem minmax(17rem,1fr) ${COL.minutes.width} ${COL.games.width} minmax(7rem,11rem) ${COL.goal.width}`
    const gridStyle = kvGridStyle(desktop, `2rem minmax(0,1fr) ${MOBILE_COL}`)
    const minRem = Math.ceil(2.75 + 17 + 4.5 + 4.5 + 7 + 11 + 0.75 * 6 + 2)
    const header = (
      <>
        <span />
        <span className="flex min-w-0 items-end justify-between gap-2">
          <KvHeadCount count={listedStreaks.length} words={SERIES_WORDS} />
          <KvHeadGroup columns={[COL.from]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        </span>
        <KvHeadGroup columns={[{ ...COL.minutes, width: undefined }]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={[{ ...COL.minutes, width: undefined }]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="md:hidden" sortHint />
        <KvHeadGroup columns={[COL.games]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={[COL.coach]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={[COL.goal]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
      </>
    )
    const minuteChip = (minute: number) => <span className="shrink-0 text-[12px] font-bold tabular-nums text-[var(--kv-text-muted)]">{minute}′</span>
    const visible = listedStreaks.slice(0, visibleCount)
    const rows = visible.map((streak) => {
      const key = `s:${streak.key}`
      const open = expandedKey === key
      const rank = ranks.get(streak.key)
      const span = streak.minutes
      if (!span) return null
      const periodTitle = `Od ${span.from}′: ${matchText(streak.first)}\n${streak.live ? `Trwa: ${matchText(streak.last)}` : `Do ${span.to}′: ${matchText(streak.last)}`}`
      return (
        <Fragment key={key}>
          <div {...expandableRowProps(key)} data-streak-row={streak.key} className={RIVAL_ROW_CLASS} style={gridStyle} {...kvDecadeAttr(decadesOn, decadeOfYear(streak.first.year))}>
            <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]" data-tooltip-info="Miejsce w historii — równe serie mają to samo miejsce (ex aequo); liczone ze wszystkich meczów w filtrach, bez okresu">
              {rank ?? ''}
            </span>
            <span className="flex min-w-0 items-center gap-2" data-tooltip={periodTitle}>
              <span className="flex min-w-0 items-center gap-1.5 max-md:hidden">
                <DateChip date={streak.first.date} />
                <RivalFlag match={streak.first} />
                {minuteChip(span.from)}
                <span className="px-0.5 text-[var(--kv-text-subtle)]">–</span>
                <DateChip date={streak.last.date} />
                <RivalFlag match={streak.last} />
                {streak.live ? null : minuteChip(span.to)}
              </span>
              <span className="truncate text-[15px] font-bold tabular-nums md:hidden">{formatYearRange(streak.first.year, streak.last.year)}</span>
              {streak.live ? <LiveBadge minutes /> : null}
              <KvExpandChevron open={open} />
            </span>
            <span className="text-center text-[17px] font-bold tabular-nums">{formatNumber(streak.size)}</span>
            <span className="text-center text-[15px] font-semibold tabular-nums text-[var(--kv-text-muted)] max-md:hidden">{formatNumber(streak.length)}</span>
            <span className="min-w-0 truncate text-[14px] font-semibold text-[var(--kv-text-muted)] max-md:hidden" data-tooltip={streak.coaches.length > 1 ? streak.coaches.join('\n') : undefined}>{coachesText(streak)}</span>
            <span className="flex min-w-0 justify-center max-md:hidden">
              {span.goal ? (
                <GoalBreaker goal={span.goal} match={streak.last} />
              ) : streak.breaker ? (
                <RivalScore match={streak.breaker} />
              ) : (
                <span className="text-[14px] text-[var(--kv-text-subtle)]" data-tooltip="Seria trwa">–</span>
              )}
            </span>
          </div>
          {open ? renderStreakExpansion(streak, streakSummary(streak)) : null}
        </Fragment>
      )
    })
    return (
      <>
        {mobileSort()}
        {renderTable(gridStyle, minRem, header, rows, listedStreaks.length - visible.length)}
      </>
    )
  }

  // -------------------------------------------------------------------------
  // Render: Z rywalami / Na stadionach
  // -------------------------------------------------------------------------

  function renderGroups() {
    const rivals = view === 'rivals'
    if (groupRows.length === 0) return <KvPanelMessage>{rivals ? 'Brak rywali z serią pasujących do filtrów.' : 'Brak stadionów z serią pasujących do filtrów.'}</KvPanelMessage>
    const where = rivals ? 'z tym rywalem' : 'na tym stadionie'
    const recordCol: KvHeadColumn = { ...COL.record, title: `Najdłuższa seria ${where} (kolejne mecze ${where}; przy równych — najnowsza, w dymku ile razy)` }
    const currentCol: KvHeadColumn = { ...COL.current, title: `Seria ${where}, która trwa teraz (ostatni mecz ${where} jej nie przerwał); „–” — przerwana` }
    const matchesCol: KvHeadColumn = { ...COL.matches, title: `Wszystkie mecze ${where} (filtry i okres)` }
    const columnOf = (key: GroupVariable) => (key === 'current' ? currentCol : matchesCol)
    // # | Rywal / stadion | Rekord | Okres | Teraz | Mecze. Telefon: # | nazwa | Rekord | kolumna zmienna.
    const desktop = `2.75rem minmax(12rem,1fr) ${COL.record.width} ${COL.period.width} ${COL.current.width} ${COL.matches.width}`
    const gridStyle = kvGridStyle(desktop, `2rem minmax(0,1fr) calc(${MOBILE_COL} + ${MOBILE_COL} + 1px)`)
    const minRem = Math.ceil(2.75 + 12 + 4.5 + 8.5 + 4.5 + 4.5 + 0.75 * 6 + 2)
    const header = (
      <>
        <span />
        <KvHeadCount count={groupRows.length} words={rivals ? RIVAL_WORDS : STADIUM_WORDS} />
        <KvHeadGroup columns={[recordCol]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={[COL.period]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={[currentCol]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={[matchesCol]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup
          columns={[{ ...recordCol, width: MOBILE_COL }, { ...columnOf(variableKey), width: MOBILE_COL }]}
          activeKey={sortKey}
          dir={sortDir}
          onSort={headSort}
          className="md:hidden"
          sortHint
        />
      </>
    )
    const recordTitle = (row: GroupRow) => {
      const { best, count } = row.record
      const lines = [`Najdłuższa seria ${where}: ${streakPhrase(kind, best.size)} — ${formatDate(best.first.date)} – ${formatDate(best.last.date)}${best.live ? ' (trwa)' : ''}`]
      if (count > 1) lines.push(`Tyle samo ${count} razy: ${row.records.map((streak) => formatYearRange(streak.first.year, streak.last.year)).join(', ')}`)
      return lines.join('\n')
    }
    const currentTitle = (row: GroupRow) => (row.current
      ? `Teraz ${where}: ${streakPhrase(kind, row.current.size)} — od ${formatDate(row.current.first.date)}`
      : `Teraz ${where}: brak serii — ostatni mecz ${where} ją przerwał`)
    const cellClass = (key: SortKey) => `shrink-0 text-center tabular-nums ${sortKey === key ? 'font-bold text-[var(--kv-text)]' : 'font-semibold text-[var(--kv-text-muted)]'}`
    const valueOf = (row: GroupRow, key: SortKey) => (key === 'current' ? (row.current ? formatNumber(row.current.size) : '–') : formatNumber(groupValue(row, key)))
    const visible = groupRows.slice(0, visibleCount)
    const rows = visible.map((row) => {
      const key = `g:${row.key}`
      const open = expandedKey === key
      const { best, count } = row.record
      const period = formatYearRange(best.first.year, best.last.year)
      // Telefon: rekord z datami i „Teraz” są w linijce nad meczami — w podsumowaniu tylko Mecze (kolumna bez miejsca).
      const hidden: Array<[string, ReactNode]> = [['Mecze', formatNumber(row.matches)]]
      const top = (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-[var(--kv-row-border)] px-2 py-2 text-[13px] text-[var(--kv-text-muted)] md:px-4">
          <span>
            Rekord: <span className="font-bold text-[var(--kv-text)]">{streakPhrase(kind, best.size)}</span> ({formatDate(best.first.date)} – {formatDate(best.last.date)})
            {count > 1 ? ` · ${count} razy (${row.records.map((streak) => formatYearRange(streak.first.year, streak.last.year)).join(', ')}), niżej najnowsza` : ''}
          </span>
          <span>
            Teraz: <span className="font-bold text-[var(--kv-text)]">{row.current ? streakPhrase(kind, row.current.size) : 'brak serii'}</span>
            {row.current && row.current.key !== best.key ? ` (od ${formatDate(row.current.first.date)})` : ''}
          </span>
        </div>
      )
      return (
        <Fragment key={key}>
          <div {...expandableRowProps(key)} className={RIVAL_ROW_CLASS} style={gridStyle}>
            <span className="text-right text-[14px] font-semibold tabular-nums text-[var(--kv-text-subtle)]">{groupPlaces.get(row.key) ?? ''}</span>
            <span className="flex min-w-0 items-center gap-2">
              <CountryFlag fifaCode={row.fifa} countryName={row.flagName} glossy className={SMALL_FLAG} />
              {rivals ? (
                <SmartPrefetchLink
                  href={row.href}
                  onClick={(event) => event.stopPropagation()}
                  data-tooltip={row.tooltip}
                  className="kv-name truncate text-[16px] font-bold hover:text-[var(--kv-green-bright)]"
                >
                  {row.name}
                </SmartPrefetchLink>
              ) : (
                <span className="min-w-0 truncate text-[16px] font-bold" data-tooltip={row.tooltip}>{row.name}</span>
              )}
              {row.detail ? <span className="min-w-0 shrink truncate text-[13px] font-semibold text-[var(--kv-text-subtle)] max-md:hidden">{row.detail}</span> : null}
              {best.live ? <LiveBadge minutes={minuteKind} /> : null}
              <KvExpandChevron open={open} />
            </span>
            <span className={`${cellClass('record')} text-[17px] max-md:hidden`} data-tooltip={recordTitle(row)}>{formatNumber(best.size)}</span>
            <span className="shrink-0 text-center text-[14px] font-semibold tabular-nums text-[var(--kv-text-muted)] max-md:hidden" data-tooltip={recordTitle(row)}>
              {period}
              {count > 1 ? <span className="ml-1 text-[12px] text-[var(--kv-text-subtle)]">×{count}</span> : null}
            </span>
            <span className={`${cellClass('current')} text-[17px] max-md:hidden`} data-tooltip={currentTitle(row)}>{valueOf(row, 'current')}</span>
            <span className={`${cellClass('matches')} text-[17px] max-md:hidden`}>{formatNumber(row.matches)}</span>
            <div className="flex md:hidden">
              <span className={`${cellClass('record')} text-[16px]`} style={{ width: MOBILE_COL }} data-tooltip={recordTitle(row)}>{formatNumber(best.size)}</span>
              <KvDivider className="h-5 self-center" />
              <span className={`${cellClass(variableKey)} text-[16px]`} style={{ width: MOBILE_COL }} data-tooltip={variableKey === 'current' ? currentTitle(row) : undefined}>{valueOf(row, variableKey)}</span>
            </div>
          </div>
          {open ? renderStreakExpansion(best, hidden, top, <KvExpansionLink href={row.href}>{rivals ? 'Strona rywala' : 'Mecze na stadionie'}</KvExpansionLink>) : null}
        </Fragment>
      )
    })
    return (
      <>
        {mobileSort()}
        {renderTable(gridStyle, minRem, header, rows, groupRows.length - visible.length)}
      </>
    )
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  const tabs: KvTab<Tab>[] = [
    { key: 'results', label: 'Wyniki', icon: (cls) => <ScoreboardIcon className={cls} /> },
    { key: 'goals', label: 'Gole', icon: (cls) => <GoalIcon className={cls} /> },
  ]
  const viewLabel = [VIEW_OPTIONS.find((option) => option.key === view)?.label ?? '', meta.label, kvPresentationLabel(chartOn ? 'chart' : 'table')].filter(Boolean).join(' · ')
  const searchPlaceholder = view === 'rivals' ? 'Szukaj: rywal…' : view === 'stadiums' ? 'Szukaj: stadion, miasto…' : minuteKind ? 'Szukaj: rywal, trener, strzelec…' : 'Szukaj: rywal, trener…'
  const chartForms = minuteKind ? CHART_FORMS.filter((form) => form.key === 'timeline') : CHART_FORMS
  const presentationOptions: KvPresentationOption[] = grouped
    ? []
    : [{ key: 'chart', title: 'pasek formy — mecze rok po roku, kwadracik = zwycięstwo, remis albo porażka; serie z tabeli wyróżnione' }]

  return (
    <KvCardLayout
      title="Serie"
      shortTitle="Serie"
      view={{ label: viewLabel, isDefault: view === 'all' && kind === DEFAULT_KIND[ui.tab] && !chartOn }}
      activeFilters={activeFilterChips(filters, filterOptions, (patch) => update(patch), { q: ui.q, onClear: () => update({ q: '' }) })}
      statsIcon={<StreakIcon className="h-9 w-9 shrink-0 text-[var(--kv-icon)]" />}
      stats={stats}
      sidebar={
        <>
          <KvFilterSearch value={ui.q} onChange={(q) => update({ q })} placeholder={searchPlaceholder} ariaLabel="Szukaj serii" />
          <KvClearFiltersButton count={activeFilterCount} onClick={() => update({ ...EMPTY_MATCH_FILTERS, q: '' })} />
          <MatchFiltersPanel
            state={filters}
            options={filterOptions}
            onChange={(patch) => update(patch)}
            onVenueSelect={selectVenue}
            periodPinned={<KvDecadesToggle meaning={decadesMeaning} disabledReason={decadesReason} />}
          />
        </>
      }
      tabs={tabs}
      activeTab={ui.tab}
      tabsAriaLabel="Zakładki karty serii"
      activeFilterCount={activeFilterCount}
      onTabChange={(next) => {
        if (next === ui.tab) return
        setExpandedKey(null)
        // Widok (Pokaż) i filtry zostają — te same na każdej zakładce; rodzaj serii, sortowanie i forma od nowa.
        update({ tab: next, kind: DEFAULT_KIND[next], sort: null, dir: 'desc', show: null, as: 'table', form: 'strip' })
      }}
    >
      <KvViewBar<View>
        ariaLabel="Pokaż — lista serii"
        active={view}
        onChange={(next) => {
          setExpandedKey(null)
          // Nowy widok zaczyna się od tabeli (zasada serwisu 2026-12-16).
          update({ view: next, sort: null, dir: 'desc', show: null, as: 'table' })
        }}
        options={VIEW_OPTIONS}
        presentation={presentationOptions.length > 0 ? (
          // Wykres zaczyna się od paska formy (forma niezapamiętywana).
          <KvPresentationSwitch active={chartOn ? 'chart' : 'table'} options={presentationOptions} onChange={(next) => update({ as: next === 'chart' ? 'chart' : 'table', form: 'strip' })} />
        ) : undefined}
      />
      {/* Przy wykresie ta sama belka jako „Na wykresie” (zasada drugiej belki — pod „Pokaż” tylko ona). */}
      <KvViewBar<Kind>
        label={chartOn ? 'Na wykresie' : 'Seria'}
        ariaLabel={chartOn ? 'Na wykresie — które serie wyróżnić' : 'Seria — rodzaj serii'}
        active={kind}
        onChange={(next) => {
          setExpandedKey(null)
          update({ kind: next })
        }}
        options={chartOn ? kindChartOptions(ui.tab) : kindOptions(ui.tab)}
        forms={chartOn ? { options: chartForms, active: chartForm, onChange: (next) => update({ form: next === 'timeline' ? 'timeline' : 'strip' }) } : undefined}
      />
      {!data ? (
        <KvPanelMessage>{error ? `Nie udało się wczytać danych (${error}). Odśwież stronę.` : 'Wczytywanie meczów…'}</KvPanelMessage>
      ) : flowsMissing ? (
        <KvPanelMessage>{flowsStatus === 'error' ? 'Nie udało się wczytać przebiegu meczów. Odśwież stronę.' : 'Wczytywanie przebiegu meczów (minuty goli)…'}</KvPanelMessage>
      ) : grouped ? (
        renderGroups()
      ) : (
        <>
          {renderNow()}
          {chartOn && chartForm === 'timeline' ? (
            <StreakTimelineChart
              streaks={listedStreaks}
              from={axisFrom}
              to={axisTo}
              color={meta.color}
              title={meta.chart}
              height={minuteKind ? 'minuty' : 'liczba meczów'}
              details={timelineDetails}
              onSelect={openInTable}
            />
          ) : chartOn ? (
            <StreakFormChart
              matches={periodMatches}
              streakOf={chartStreakOf}
              ranks={ranks}
              title={meta.chart}
              describe={(streak) => streakPhrase(kind, streak.length)}
              matchText={matchText}
              onSelect={openInTable}
              marks={formMarks}
            />
          ) : (
            renderAll()
          )}
        </>
      )}
    </KvCardLayout>
  )
}

