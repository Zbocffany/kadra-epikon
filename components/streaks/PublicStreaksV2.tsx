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
// Drużynowe → Gole (tabela 9 punktów zaakceptowana 2027-01-01): ten sam układ, belka „Seria”: Z golem · 2+ gole · Bez gola ·
// Bez straconego · Ze straconym (na start Z golem); serie minut — osobny widok Pokaż „W minutach” (decyzja użytkownika
// 2027-01-01; Seria: Bez straconego · Bez gola, bez minut w Z rywalami / Na stadionach). Serie minut (`size` =
// minuty, na liście od 90): kolumny # · Okres (z minutą początku i końca) · Minuty · Mecze · Trener · Przerwał (strzelec
// i minuta gola); rozwinięcie — minuty w każdym meczu, na dole gol, który przerwał; przebieg meczów (`flows`, zbiór
// „podsumowanie meczu”) doczytywany po wybraniu minut; wykres — tylko Oś czasu (seria minut zaczyna się i kończy
// w trakcie meczu, pasek formy pokazuje całe mecze). Zmiana zakładki — widok i filtry zostają, reszta od nowa.
// Drużynowe → Kartki (tabela 9 punktów zaakceptowana 2027-01-01): belka „Seria”: Z kartką · Bez kartki · Bez czerwonej
// (kartki zawodników Polski; ciąg — tylko mecze od 31 maja 1970 r.; przebieg meczów doczytywany po wejściu w zakładkę).
// Kolumny Wszystkich: # · Okres · Mecze · Z-R-P · Kartki (Polska : rywal) · Trener · Przerwał (Z kartką — mecz bez
// kartki; Bez kartki / Bez czerwonej — ukarany zawodnik, minuta i ikonka kartki); rozwinięcie — ikonki kartek Polski
// w każdym meczu; pasek formy w kolorach kartek (bez kartki / żółta / czerwona), oś czasu — Z kartką na żółto.
// Bez czerwonej tylko w Wszystkich (decyzja użytkownika 2027-01-01 — w grupach rekord = prawie zawsze wszystkie mecze).
// Drużynowe → Gole → Gole z rzędu (tabela 9 punktów zaakceptowana 2027-01-01): widok Pokaż tylko w Golach, belka „Seria”:
// Strzelone · Stracone — gole jednej drużyny z rzędu bez gola drugiej, przez kolejne mecze (`findGoalRuns`; `size` =
// gole, na liście od 2). Kolumny # · Okres (data, flaga i minuta pierwszego i ostatniego gola) · Gole · Mecze (od meczu
// z pierwszym do meczu z ostatnim golem) · Trener · Przerwał (strzelec i minuta gola drugiej drużyny); rozwinięcie — gole
// serii w każdym meczu; wykres — tylko Oś czasu (wysokość = gole); bez Z rywalami / Na stadionach (widok osobny).
// Drużynowe → Skład (tabela 9 punktów zaakceptowana 2027-01-02; skład meczu — lib/public/streaks/squad.ts): liczy się
// zawodnik, który zagrał, i klub z dnia meczu (decyzje użytkownika). Pokaż: Wszystkie · Kluby · Kraje klubów · Miasta
// urodzenia (bez Z rywalami / Na stadionach). Wszystkie — belka „Seria”: Z debiutantem · Bez debiutanta · Z polskim
// klubem · Z zagranicznym klubem · Tylko polskie kluby · Tylko zagraniczne kluby (Z polskim klubem = wiersz Polska
// w Krajach klubów — powtórka za zgodą użytkownika); trzecia kolumna Debiutanci / Zawodnicy / Kluby (polskie :
// zagraniczne), Przerwał — mecz albo zawodnik (debiutant, zawodnik z klubu drugiego rodzaju). Kluby / Kraje klubów /
// Miasta urodzenia — wiersz = klub / kraj / miasto, seria = kolejne mecze całego ciągu z jego zawodnikiem
// (`presenceGroups`); belka „Seria” z jednym rodzajem, przy Klubach i Miastach — przełączniki Polskie · Zagraniczne;
// nazwa klubu obecna (z dnia meczu w rozwinięciu), rozwinięcie kończy odnośnik do karty Kluby / Miasta.

import { Fragment, useEffect, useMemo, useState } from 'react'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import dynamic from 'next/dynamic'

import CountryFlag from '@/components/CountryFlag'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import { LineupIcon, ScoreboardIcon, StreakIcon } from '@/components/kadra-v2/KadraV2Icons'
import { GoalIcon, RedCardIcon, SecondYellowCardIcon, YellowCardIcon } from '@/components/icons'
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
import { CLUB_WORDS, COUNTRY_WORDS, FormLoading, PhoneSummary } from '@/components/clubs/clubParts'
import type { FormLevel, FormMarks } from '@/components/streaks/StreakFormChart'
import { MatchScore, RIVAL_ROW_CLASS, RIVAL_WORDS, RivalsTableFrame } from '@/components/countries/countryParts'
import { CITY_WORDS, STADIUM_WORDS } from '@/components/venues/venueParts'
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
import type { FlowCard, FlowGoal, MatchFlow } from '@/lib/public/matches/results'
import { matchCards, type CardTally } from '@/lib/public/matches/cards'
import { cardsCount, NO_CARD_MATCHES_MESSAGE } from '@/lib/public/cards'
import { displayName, shortDisplayName } from '@/lib/public/people'
import { matchCompetitionLabel } from '@/lib/public/matches/editions'
import { compareMatchesChronologically } from '@/lib/public/milestones/milestones'
import { decadeOfYear } from '@/lib/public/decades'
import { numberInOrder } from '@/lib/public/numbering'
import { formatNumber, formatYearRange, normalizeText, pluralPl } from '@/lib/public/format'
import {
  cardHit,
  currentStreak,
  findGoalRuns,
  findMinuteStreaks,
  findStreaks,
  goalHit,
  groupRecord,
  groupStreaks,
  isStreakMatch,
  MIN_MINUTES,
  MIN_STREAK,
  polandOutcome,
  presenceGroups,
  rankStreaks,
  RESULT_KINDS,
  resultHit,
  streakInPeriod,
  streakSequence,
  type CardStreakKind,
  type GoalStreakKind,
  type ResultKind,
  type Streak,
  type StreakGroup,
} from '@/lib/public/streaks/streaks'
import {
  squadBalance,
  squadBreakers,
  squadGroupKey,
  squadHit,
  SQUAD_STREAK_KINDS,
  type SquadEntry,
  type SquadGroupKind,
  type SquadIndex,
  type SquadStreakKind,
} from '@/lib/public/streaks/squad'

export type StreaksData = { matches: PublicMatch[] }

const NO_MATCHES: PublicMatch[] = []
const NO_STREAKS: Streak[] = []

// Stan zbioru „podsumowanie meczu” (minuty goli, kartki) — doczytywany dopiero przy seriach minut i w zakładce Kartki.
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

type Tab = 'results' | 'goals' | 'cards' | 'squad'
// Gole: serie meczów (wynik meczu), serie minut i gole z rzędu (przebieg meczu).
type MinuteKind = 'blankMin' | 'cleanMin'
type RunKind = 'runScored' | 'runConceded'
type GoalKind = GoalStreakKind | MinuteKind | RunKind
type Kind = ResultKind | GoalKind | CardStreakKind | SquadStreakKind | SquadGroupKind
// W minutach i Gole z rzędu — tylko w Golach (decyzje użytkownika 2027-01-01); Kluby, Kraje klubów i Miasta urodzenia
// — tylko w Składzie (2027-01-02).
type View = 'all' | 'rivals' | 'stadiums' | 'minutes' | 'runs' | 'clubs' | 'countries' | 'births'
type SquadGroupView = 'clubs' | 'countries' | 'births'
type SortKey = 'length' | 'from' | 'record' | 'current' | 'matches'
// Telefon (Z rywalami / Na stadionach): kolumna zmienna obok Rekordu.
type GroupVariable = 'current' | 'matches'
// Wykres: pasek formy albo oś czasu.
type ChartForm = 'strip' | 'timeline'

const VIEWS: readonly View[] = ['all', 'rivals', 'stadiums', 'minutes', 'runs', 'clubs', 'countries', 'births']
const GOAL_KINDS: readonly GoalKind[] = ['scored', 'twoPlus', 'blank', 'blankMin', 'clean', 'conceded', 'cleanMin', 'runScored', 'runConceded']
const CARD_KINDS: readonly CardStreakKind[] = ['carded', 'noCard', 'noRed']
const TAB_KINDS: Record<Tab, readonly Kind[]> = { results: RESULT_KINDS, goals: GOAL_KINDS, cards: CARD_KINDS, squad: SQUAD_STREAK_KINDS }
const DEFAULT_KIND: Record<Tab, Kind> = { results: 'wins', goals: 'scored', cards: 'carded', squad: 'debut' }
// Gole → W minutach: serie minut (na start bez straconego — najbardziej znana statystyka minut).
const MINUTE_VIEW_KINDS: readonly Kind[] = ['cleanMin', 'blankMin']
// Gole → Gole z rzędu: strzelone i stracone (na start strzelone).
const RUN_VIEW_KINDS: readonly Kind[] = ['runScored', 'runConceded']
// Widoki tylko w Golach.
const GOAL_VIEWS: readonly View[] = ['minutes', 'runs']
// Widoki Składu; w grupach jeden rodzaj serii — obecność klubu / kraju klubu / miasta urodzenia.
const SQUAD_VIEWS: readonly View[] = ['all', 'clubs', 'countries', 'births']
const SQUAD_GROUP_KIND: Record<SquadGroupView, SquadGroupKind> = { clubs: 'club', countries: 'clubCountry', births: 'birthCity' }
const SQUAD_GROUP_KINDS: readonly Kind[] = ['club', 'clubCountry', 'birthCity']

function isSquadGroupView(view: View): view is SquadGroupView {
  return view === 'clubs' || view === 'countries' || view === 'births'
}

// Rodzaje na belce „Seria” w zakładce i widoku (decyzje użytkownika 2027-01-01): Gole — minuty tylko w W minutach,
// gole z rzędu tylko w Gole z rzędu; Kartki — Bez czerwonej tylko w Wszystkich (w grupach rekord to prawie zawsze
// wszystkie mecze i prawie zawsze trwa).
function kindsOf(tab: Tab, view: View): readonly Kind[] {
  if (tab === 'squad') return isSquadGroupView(view) ? [SQUAD_GROUP_KIND[view]] : SQUAD_STREAK_KINDS
  if (tab === 'goals') {
    if (view === 'minutes') return MINUTE_VIEW_KINDS
    if (view === 'runs') return RUN_VIEW_KINDS
    return GOAL_KINDS.filter((kind) => !isMinuteKind(kind) && !isRunKind(kind))
  }
  if (tab === 'cards' && (view === 'rivals' || view === 'stadiums')) return CARD_KINDS.filter((kind) => kind !== 'noRed')
  return TAB_KINDS[tab]
}

function defaultKindOf(tab: Tab, view: View): Kind {
  return kindsOf(tab, view)[0] ?? DEFAULT_KIND[tab]
}

// Widok w zakładce: W minutach i Gole z rzędu tylko w Golach; Skład — własne widoki (Z rywalami / Na stadionach → Wszystkie).
function viewIn(tab: Tab, view: View): View {
  if (tab === 'squad') return SQUAD_VIEWS.includes(view) ? view : 'all'
  if (isSquadGroupView(view)) return 'all'
  return GOAL_VIEWS.includes(view) && tab !== 'goals' ? 'all' : view
}
const TABS: readonly Tab[] = ['results', 'goals', 'cards', 'squad']

function isMinuteKind(kind: Kind): kind is MinuteKind {
  return kind === 'blankMin' || kind === 'cleanMin'
}

function isRunKind(kind: Kind): kind is RunKind {
  return kind === 'runScored' || kind === 'runConceded'
}

function isCardKind(kind: Kind): kind is CardStreakKind {
  return (CARD_KINDS as readonly string[]).includes(kind)
}

function isSquadKind(kind: Kind): kind is SquadStreakKind {
  return (SQUAD_STREAK_KINDS as readonly string[]).includes(kind)
}

function isSquadGroupKind(kind: Kind): kind is SquadGroupKind {
  return SQUAD_GROUP_KINDS.includes(kind)
}

// Warunek serii meczów z samego katalogu (Wyniki albo Gole).
function hitOf(kind: Exclude<Kind, MinuteKind | RunKind | CardStreakKind | SquadStreakKind | SquadGroupKind>): (match: PublicMatch) => boolean {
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
  // Skład → Kluby / Miasta urodzenia: przełączniki Polskie · Zagraniczne (klub z dnia meczu / urodzeni w Polsce).
  loc: 'polish' | 'foreign' | null
}

function parseUiState(search: string): UiState {
  const params = new URLSearchParams(search)
  const rawSort = params.get('sort')
  const show = params.get('show')
  const tab: Tab = TABS.find((key) => key === params.get('tab')) ?? 'results'
  const rawKind = params.get('kind') ?? ''
  // Stare adresy serii minut (Gole, bez widoku) — widok W minutach.
  const minuteLink = tab === 'goals' && (rawKind === 'blankMin' || rawKind === 'cleanMin')
  const view = minuteLink ? 'minutes' : viewIn(tab, VIEWS.find((key) => key === params.get('view')) ?? 'all')
  return {
    ...readMatchFilters(params),
    tab,
    view,
    kind: kindsOf(tab, view).find((key) => key === rawKind) ?? defaultKindOf(tab, view),
    q: params.get('q') ?? '',
    sort: rawSort && (SORT_KEYS as readonly string[]).includes(rawSort) ? (rawSort as SortKey) : null,
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
    show: show === 'current' || show === 'matches' ? show : null,
    as: params.get('as') === 'chart' && (view === 'all' || GOAL_VIEWS.includes(view)) ? 'chart' : 'table',
    form: params.get('cform') === 'timeline' ? 'timeline' : 'strip',
    loc: tab === 'squad' && (view === 'clubs' || view === 'births') ? (params.get('loc') === 'pl' ? 'polish' : params.get('loc') === 'foreign' ? 'foreign' : null) : null,
  }
}

function buildSearch(state: UiState): string {
  const params = new URLSearchParams()
  if (state.tab !== 'results') params.set('tab', state.tab)
  if (state.view !== 'all') params.set('view', state.view)
  if (state.kind !== defaultKindOf(state.tab, state.view)) params.set('kind', state.kind)
  if (state.q.trim()) params.set('q', state.q.trim())
  writeMatchFilters(params, state)
  if (state.sort) {
    params.set('sort', state.sort)
    params.set('dir', state.dir)
  }
  if (state.show) params.set('show', state.show)
  if (state.loc) params.set('loc', state.loc === 'polish' ? 'pl' : 'foreign')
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
  // Gole z rzędu (`size` = gole).
  run?: boolean
}

const CARD_RULE = 'Tylko mecze od 31 maja 1970 r. (wcześniej nie było kartek) i kartki zawodników (bez trenera).'
const MINUTE_RULE = 'od gola do gola przez kolejne mecze, bez doliczonego czasu (gol w 90+3 = 90′), dogrywka — 120 minut; na liście serie od 90 minut'
const SQUAD_RULE = 'Liczą się zawodnicy, którzy zagrali (także z ławki; sama kadra meczowa nie), i ich klub z dnia meczu; występ bez klubu się nie liczy.'
const RUN_RULE = 'także przez kolejne mecze — mecz bez gola nie przerywa serii. Wynik meczu z dogrywką, gol samobójczy liczy się drużynie, która zyskała gola, bez serii rzutów karnych; gole w meczu po kolei według minut, mecz bez pewnego przebiegu (minut goli) przerywa serię. Na liście serie od 2 goli.'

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
  twoPlus: {
    label: '2+ gole',
    title: 'Mecze z rzędu, w których Polska strzeliła co najmniej dwa gole — wynik meczu (z dogrywką; gol samobójczy rywala liczy się Polsce; bez serii rzutów karnych).',
    words: MATCH_WORDS,
    suffix: 'z co najmniej 2 golami',
    lastHit: 'Ostatni mecz z co najmniej 2 golami',
    chart: 'serie meczów z co najmniej 2 golami',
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
    label: 'Bez gola',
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
    label: 'Bez straconego',
    title: `Minuty z rzędu bez straconego gola — ${MINUTE_RULE}.`,
    words: MINUTE_WORDS,
    suffix: 'bez straconego gola',
    lastHit: 'Ostatni stracony gol',
    chart: 'serie minut bez straconego gola',
    color: 'var(--kv-chart-win)',
    minutes: true,
  },
  runScored: {
    label: 'Strzelone',
    title: `Gole Polski z rzędu, bez gola rywala pomiędzy — ${RUN_RULE}`,
    words: ['gol', 'gole', 'goli'],
    suffix: 'z rzędu',
    lastHit: 'Ostatni gol Polski',
    chart: 'serie goli Polski z rzędu',
    color: 'var(--kv-chart-win)',
    run: true,
  },
  runConceded: {
    label: 'Stracone',
    title: `Stracone gole z rzędu, bez gola Polski pomiędzy — ${RUN_RULE}`,
    words: ['stracony gol', 'stracone gole', 'straconych goli'],
    suffix: 'z rzędu',
    lastHit: 'Ostatni stracony gol',
    chart: 'serie straconych goli z rzędu',
    color: 'var(--kv-chart-loss)',
    run: true,
  },
  debut: {
    label: 'Z debiutantem',
    title: 'Mecze z rzędu, w których zadebiutował co najmniej jeden zawodnik — pierwszy mecz w kadrze na boisku (także z ławki; sama kadra meczowa się nie liczy).',
    words: MATCH_WORDS,
    suffix: 'z debiutantem',
    lastHit: 'Ostatni mecz z debiutantem',
    chart: 'serie meczów z debiutantem',
    color: 'var(--kv-chart-win)',
  },
  noDebut: {
    label: 'Bez debiutanta',
    title: 'Mecze z rzędu bez debiutu — zagrali tylko zawodnicy, którzy grali już w kadrze.',
    words: MATCH_WORDS,
    suffix: 'bez debiutanta',
    lastHit: 'Ostatni mecz bez debiutanta',
    chart: 'serie meczów bez debiutanta',
    color: 'var(--kv-chart-draw)',
  },
  polishClub: {
    label: 'Z polskim klubem',
    title: `Mecze z rzędu, w których zagrał co najmniej jeden zawodnik z polskiego klubu. ${SQUAD_RULE}`,
    words: MATCH_WORDS,
    suffix: 'z zawodnikiem z polskiego klubu',
    lastHit: 'Ostatni mecz z zawodnikiem z polskiego klubu',
    chart: 'serie meczów z zawodnikiem z polskiego klubu',
    color: 'var(--kv-chart-league-pol)',
  },
  foreignClub: {
    label: 'Z zagranicznym klubem',
    title: `Mecze z rzędu, w których zagrał co najmniej jeden zawodnik z zagranicznego klubu. ${SQUAD_RULE}`,
    words: MATCH_WORDS,
    suffix: 'z zawodnikiem z zagranicznego klubu',
    lastHit: 'Ostatni mecz z zawodnikiem z zagranicznego klubu',
    chart: 'serie meczów z zawodnikiem z zagranicznego klubu',
    color: 'var(--kv-chart-league-ger)',
  },
  onlyPolish: {
    label: 'Tylko polskie',
    title: `Mecze z rzędu, w których zagrali tylko zawodnicy z polskich klubów — żadnego z zagranicznego. ${SQUAD_RULE}`,
    words: MATCH_WORDS,
    suffix: 'tylko z zawodnikami z polskich klubów',
    lastHit: 'Ostatni mecz tylko z zawodnikami z polskich klubów',
    chart: 'serie meczów tylko z zawodnikami z polskich klubów',
    color: 'var(--kv-chart-league-pol)',
  },
  onlyForeign: {
    label: 'Tylko zagraniczne',
    title: `Mecze z rzędu, w których zagrali tylko zawodnicy z zagranicznych klubów — żadnego z polskiego. ${SQUAD_RULE}`,
    words: MATCH_WORDS,
    suffix: 'tylko z zawodnikami z zagranicznych klubów',
    lastHit: 'Ostatni mecz tylko z zawodnikami z zagranicznych klubów',
    chart: 'serie meczów tylko z zawodnikami z zagranicznych klubów',
    color: 'var(--kv-chart-league-ger)',
  },
  club: {
    label: 'Z zawodnikiem klubu',
    title: 'Mecze Polski z rzędu, w których zagrał co najmniej jeden zawodnik klubu (klub z dnia meczu); mecz bez zawodnika klubu przerywa serię.',
    words: MATCH_WORDS,
    suffix: 'z zawodnikiem klubu',
    lastHit: 'Ostatni mecz z zawodnikiem klubu',
    chart: 'serie meczów z zawodnikiem klubu',
    color: 'var(--kv-chart-win)',
  },
  clubCountry: {
    label: 'Z klubem z kraju',
    title: 'Mecze Polski z rzędu, w których zagrał zawodnik klubu z danego kraju (kraj klubu z dnia meczu — Pogoń Lwów w 1921 r. to klub polski); mecz bez takiego zawodnika przerywa serię.',
    words: MATCH_WORDS,
    suffix: 'z zawodnikiem z klubu z tego kraju',
    lastHit: 'Ostatni mecz z zawodnikiem z klubu z tego kraju',
    chart: 'serie meczów z zawodnikiem z klubu z tego kraju',
    color: 'var(--kv-chart-win)',
  },
  birthCity: {
    label: 'Z urodzonym w mieście',
    title: 'Mecze Polski z rzędu, w których zagrał zawodnik urodzony w danym mieście; mecz bez takiego zawodnika przerywa serię.',
    words: MATCH_WORDS,
    suffix: 'z zawodnikiem urodzonym w tym mieście',
    lastHit: 'Ostatni mecz z zawodnikiem urodzonym w tym mieście',
    chart: 'serie meczów z zawodnikiem urodzonym w tym mieście',
    color: 'var(--kv-chart-win)',
  },
  carded: {
    label: 'Z kartką',
    title: `Mecze z rzędu, w których zawodnik Polski dostał kartkę — żółtą, drugą żółtą albo czerwoną. ${CARD_RULE}`,
    words: MATCH_WORDS,
    suffix: 'z kartką',
    lastHit: 'Ostatni mecz z kartką',
    chart: 'serie meczów z kartką',
    color: 'var(--kv-chart-card-yellow)',
  },
  noCard: {
    label: 'Bez kartki',
    title: `Mecze z rzędu bez kartki zawodnika Polski. ${CARD_RULE}`,
    words: MATCH_WORDS,
    suffix: 'bez kartki',
    lastHit: 'Ostatni mecz bez kartki',
    chart: 'serie meczów bez kartki',
    color: 'var(--kv-chart-win)',
  },
  noRed: {
    label: 'Bez czerwonej',
    title: `Mecze z rzędu bez czerwonej kartki zawodnika Polski (druga żółta albo bezpośrednia czerwona). ${CARD_RULE}`,
    words: MATCH_WORDS,
    suffix: 'bez czerwonej kartki',
    lastHit: 'Ostatni mecz bez czerwonej kartki',
    chart: 'serie meczów bez czerwonej kartki',
    color: 'var(--kv-chart-win)',
  },
}

// „od 2 meczów” / „od 90 minut” / „od 2 goli” — najmniejsza seria na liście.
function minimumText(kind: Kind): string {
  return KIND_META[kind].minutes ? `od ${MIN_MINUTES} minut` : KIND_META[kind].run ? `od ${MIN_STREAK} goli` : `od ${MIN_STREAK} meczów`
}

function kindOptions(tab: Tab, view: View) {
  return kindsOf(tab, view).map((key) => ({ key, label: KIND_META[key].label, title: KIND_META[key].title }))
}
// Przy wykresie ten sam wybór w belce „Na wykresie” — dymek mówi, co pokaże wykres.
function kindChartOptions(tab: Tab, view: View) {
  return kindsOf(tab, view).map((key) => ({
    key,
    label: KIND_META[key].label,
    title: `Na wykresie ${KIND_META[key].chart} (${minimumText(key)})`,
  }))
}
// Co znaczy kwadracik paska formy w zakładce.
const STRIP_CELL: Record<Tab, string> = {
  results: 'zwycięstwo, remis albo porażka',
  goals: 'mecz z golem albo bez (strzelonym albo straconym — według wybranej serii; przy 2+ golach także 1 gol)',
  cards: 'mecz bez kartki, z żółtą albo z czerwoną kartką Polski',
  squad: 'mecz z debiutantem albo bez, a przy klubach — tylko polskie kluby, polskie i zagraniczne albo tylko zagraniczne (według wybranej serii)',
}

function chartFormsOf(tab: Tab): ReadonlyArray<{ key: ChartForm; label: string; title: string }> {
  return [
    { key: 'strip', label: 'Pasek formy', title: `Mecze rok po roku — kwadracik = ${STRIP_CELL[tab]}; serie wyróżnione, pozostałe mecze bledsze` },
    { key: 'timeline', label: 'Oś czasu', title: 'Serie na osi lat — słupek = seria (szerokość: od pierwszego do ostatniego meczu, wysokość: długość serii); najdłuższe do 10 w pełnym kolorze' },
  ]
}

const VIEW_OPTIONS: ReadonlyArray<{ key: View; label: string; title: string }> = [
  { key: 'all', label: 'Wszystkie', title: 'Wszystkie serie Polski — od najdłuższej; nad tabelą seria, która trwa teraz, z miejscem w historii' },
  { key: 'rivals', label: 'Z rywalami', title: 'Najdłuższa seria z każdym rywalem (kolejne mecze z tym rywalem — ZSRR liczony z Rosją, jak na karcie Rywale) i seria, która trwa teraz' },
  { key: 'stadiums', label: 'Na stadionach', title: 'Najdłuższa seria na każdym stadionie (kolejne mecze Polski na tym stadionie) i seria, która trwa teraz' },
  {
    key: 'minutes',
    label: 'W minutach',
    title: 'Serie mierzone w minutach — bez straconego i bez strzelonego gola, od gola do gola przez kolejne mecze (bez doliczonego czasu); nad tabelą seria, która trwa teraz',
  },
  {
    key: 'runs',
    label: 'Gole z rzędu',
    title: 'Gole jednej drużyny z rzędu — strzelone bez gola rywala albo stracone bez gola Polski, także przez kolejne mecze; nad tabelą seria, która trwa teraz',
  },
  {
    key: 'clubs',
    label: 'Kluby',
    title: 'Najdłuższa seria każdego klubu — kolejne mecze Polski, w których zagrał zawodnik klubu (klub z dnia meczu), i seria, która trwa teraz',
  },
  {
    key: 'countries',
    label: 'Kraje klubów',
    title: 'Najdłuższa seria każdego kraju klubów — kolejne mecze Polski, w których zagrał zawodnik klubu z tego kraju (kraj z dnia meczu), i seria, która trwa teraz',
  },
  {
    key: 'births',
    label: 'Miasta urodzenia',
    title: 'Najdłuższa seria każdego miasta — kolejne mecze Polski, w których zagrał zawodnik urodzony w tym mieście, i seria, która trwa teraz',
  },
]

// Pokaż w zakładce: Skład — Wszystkie · Kluby · Kraje klubów · Miasta urodzenia; Gole — z W minutach i Gole z rzędu.
function viewOptionsOf(tab: Tab) {
  if (tab === 'squad') return VIEW_OPTIONS.filter((option) => SQUAD_VIEWS.includes(option.key))
  return VIEW_OPTIONS.filter((option) => !isSquadGroupView(option.key) && (tab === 'goals' || !GOAL_VIEWS.includes(option.key)))
}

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
  twoPlus: { good: 'twoPlus', goodLabel: '2+ gole', badLabel: 'Bez gola' },
  blank: { good: 'scored', goodLabel: 'Z golem', badLabel: 'Bez gola' },
  clean: { good: 'clean', goodLabel: 'Bez straconego', badLabel: 'Ze straconym' },
  conceded: { good: 'clean', goodLabel: 'Bez straconego', badLabel: 'Ze straconym' },
}
const GOOD_LEVEL = { color: 'var(--kv-chart-win)', ink: 'var(--kv-chart-win-ink)' }
const BAD_LEVEL = { color: 'var(--kv-chart-loss)', ink: 'var(--kv-chart-loss-ink)' }
// 2+ gole — trzy poziomy: 2+ gole, 1 gol (szary), bez gola (czerwony, jak w całej zakładce).
const TWO_PLUS_LEVELS: readonly FormLevel[] = [
  { label: '2+ gole', ...GOOD_LEVEL },
  { label: '1 gol', color: 'var(--kv-chart-draw)', ink: 'var(--kv-chart-draw-ink)' },
  { label: 'Bez gola', ...BAD_LEVEL },
]
// Pasek formy w Kartkach (decyzja użytkownika 2027-01-01): kwadracik w kolorze kartek Polski w meczu — jeden pasek dla
// wszystkich trzech rodzajów, różnią się wyróżnionymi seriami.
const CARD_LEVELS: readonly FormLevel[] = [
  { label: 'Bez kartki', ...GOOD_LEVEL },
  { label: 'Żółta kartka', color: 'var(--kv-chart-card-yellow)', ink: 'var(--kv-chart-card-yellow-ink)' },
  { label: 'Czerwona kartka', ...BAD_LEVEL },
]

// Pasek formy w Składzie: debiutanci — z debiutantem / bez; kluby — tylko polskie · polskie i zagraniczne · tylko
// zagraniczne (kolory polskiej i niemieckiej ligi z karty Kluby, środek szary).
const DEBUT_LEVELS: readonly FormLevel[] = [
  { label: 'Z debiutantem', ...GOOD_LEVEL },
  { label: 'Bez debiutanta', color: 'var(--kv-chart-draw)', ink: 'var(--kv-chart-draw-ink)' },
]
const CLUB_LEVELS: readonly FormLevel[] = [
  { label: 'Tylko polskie kluby', color: 'var(--kv-chart-league-pol)', ink: '#ffffff' },
  { label: 'Polskie i zagraniczne', color: 'var(--kv-chart-draw)', ink: 'var(--kv-chart-draw-ink)' },
  { label: 'Tylko zagraniczne kluby', color: 'var(--kv-chart-league-ger)', ink: '#ffffff' },
]

function formMarksOf(kind: Kind, flows: ReadonlyMap<number, MatchFlow> | null, squad: SquadIndex | null): FormMarks | undefined {
  if (isSquadKind(kind)) {
    if (!squad) return undefined
    const meta = KIND_META[kind]
    const debutKind = kind === 'debut' || kind === 'noDebut'
    return {
      levels: debutKind ? DEBUT_LEVELS : CLUB_LEVELS,
      levelOf: (match) => {
        const entries = squad.get(match.idx)
        if (!entries || entries.length === 0) return -1
        if (debutKind) return entries.some((entry) => entry.debut) ? 0 : 1
        const balance = squadBalance(entries)
        return balance.foreign === 0 ? 0 : balance.polish === 0 ? 2 : 1
      },
      column: meta.label,
      counts: squadHit(kind, squad),
      phrase: `mecze ${meta.suffix}`,
      yearNote: (matches) => {
        const entries = matches.flatMap((match) => squad.get(match.idx) ?? [])
        if (debutKind) return `debiutanci: ${entries.filter((entry) => entry.debut).length}`
        const balance = squadBalance(entries)
        return `występy z klubów polskich : zagranicznych ${balance.polish}:${balance.foreign}`
      },
    }
  }
  if (isCardKind(kind)) {
    if (!flows) return undefined
    const meta = KIND_META[kind]
    return {
      levels: CARD_LEVELS,
      levelOf: (match) => {
        const flow = flows.get(match.idx)
        const cards = flow ? matchCards(flow).poland : null
        return !cards ? -1 : cards.reds > 0 ? 2 : cards.cards > 0 ? 1 : 0
      },
      column: meta.label,
      counts: cardHit(kind, flows),
      phrase: `mecze ${meta.suffix}`,
      yearNote: (matches) => `kartki ${cardsBalance(cardsOfMatches(matches, flows))} (Polska : rywale)`,
    }
  }
  if (!(kind in FORM_PAIRS)) return undefined
  const goalKind = kind as GoalStreakKind
  const pair = FORM_PAIRS[goalKind]
  const good = goalHit(pair.good)
  if (goalKind === 'twoPlus') {
    return {
      levels: TWO_PLUS_LEVELS,
      levelOf: (match) => Math.max(0, 2 - goalsOfSide(match, match.polandSide)),
      column: KIND_META.twoPlus.label,
      counts: good,
      phrase: `mecze ${KIND_META.twoPlus.suffix}`,
    }
  }
  return {
    levels: [{ label: pair.goodLabel, ...GOOD_LEVEL }, { label: pair.badLabel, ...BAD_LEVEL }],
    levelOf: (match) => (good(match) ? 0 : 1),
    column: KIND_META[goalKind].label,
    counts: goalHit(goalKind),
    phrase: `mecze ${KIND_META[goalKind].suffix}`,
  }
}

// --- Kartki ---

type CardsBalance = { poland: CardTally; rival: CardTally }

// Kartki Polski i rywali w meczach (bez przebiegu — pominięte).
function cardsOfMatches(matches: readonly PublicMatch[], flows: ReadonlyMap<number, MatchFlow>): CardsBalance {
  const poland = { cards: 0, yellows: 0, reds: 0 }
  const rival = { cards: 0, yellows: 0, reds: 0 }
  for (const match of matches) {
    const flow = flows.get(match.idx)
    if (!flow) continue
    const cards = matchCards(flow)
    for (const [sum, tally] of [[poland, cards.poland], [rival, cards.rival]] as const) {
      sum.cards += tally.cards
      sum.yellows += tally.yellows
      sum.reds += tally.reds
    }
  }
  return { poland, rival }
}

function cardsBalance(balance: CardsBalance): string {
  return `${balance.poland.cards}:${balance.rival.cards}`
}

function cardsBalanceTitle(balance: CardsBalance, rivals = 'rywali'): string {
  const line = (who: string, tally: CardTally) => `${who}: ${formatNumber(tally.cards)} ${pluralPl(tally.cards, 'kartka', 'kartki', 'kartek')} — żółte ${tally.yellows}, czerwone ${tally.reds}`
  return `${line('Polska', balance.poland)}\n${line(rivals === 'rywali' ? 'Rywale' : rivals, balance.rival)}\n(druga żółta liczy się jako żółta i czerwona)`
}

const CARD_KIND_NAME: Record<FlowCard['kind'], string> = { yellow: 'żółta', second: 'druga żółta', red: 'czerwona' }

function CardKindIcon({ kind, className = 'h-4 w-4 shrink-0' }: { kind: FlowCard['kind']; className?: string }) {
  if (kind === 'red') return <RedCardIcon className={className} />
  if (kind === 'second') return <SecondYellowCardIcon className={className} />
  return <YellowCardIcon className={className} />
}

function cardMinuteText(card: FlowCard): string {
  return card.minute === null ? '' : `${card.minute}${card.extra ? `+${card.extra}` : ''}′`
}

// „Roman Szewczyk 58′ — czerwona”.
function cardText(card: FlowCard): string {
  const name = card.player ? displayName(card.player) : 'nieznany zawodnik'
  const minute = cardMinuteText(card)
  return `${name}${minute ? ` ${minute}` : ''} — ${CARD_KIND_NAME[card.kind]}`
}

// Kartka, która przerwała serię Bez kartki / Bez czerwonej: pierwsza kartka Polski (czerwona — pierwsza czerwona)
// w meczu, który przerwał serię.
function breakerCardOf(kind: Kind, streak: Streak, flows: ReadonlyMap<number, MatchFlow> | null): FlowCard | null {
  if ((kind !== 'noCard' && kind !== 'noRed') || !streak.breaker || !flows) return null
  const cards = flows.get(streak.breaker.idx)?.cards ?? []
  return cards.find((card) => card.polish && (kind === 'noCard' || card.kind !== 'yellow')) ?? null
}

// Przerwał (Bez kartki / Bez czerwonej): ikonka kartki, nazwisko i minuta; w dymku kartka i mecz.
function CardBreaker({ card, match }: { card: FlowCard; match: PublicMatch }) {
  const minute = cardMinuteText(card)
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5" data-tooltip={`Kartka: ${cardText(card)}\n${matchText(match)}`}>
      <CardKindIcon kind={card.kind} />
      <span className="truncate text-[14px] font-semibold">{card.player ? shortDisplayName(card.player) : '–'}</span>
      {minute ? <span className="shrink-0 text-[13px] font-bold tabular-nums">{minute}</span> : null}
    </span>
  )
}

// Rozwinięcie: kartki Polski w meczu — ikonki (liczba przy kilku takich samych), w dymku ukarani z minutą.
function MatchCardIcons({ cards }: { cards: readonly FlowCard[] }) {
  const polish = cards.filter((card) => card.polish)
  if (polish.length === 0) return <span className="shrink-0 text-[12px] text-[var(--kv-text-subtle)]" data-tooltip="Bez kartki Polski">–</span>
  const kinds = (['yellow', 'second', 'red'] as const).map((kind) => [kind, polish.filter((card) => card.kind === kind).length] as const).filter(([, count]) => count > 0)
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5" data-tooltip={`Kartki Polski:\n${polish.map(cardText).join('\n')}`}>
      {kinds.map(([kind, count]) => (
        <span key={kind} className="inline-flex items-center gap-0.5">
          <CardKindIcon kind={kind} className="h-3.5 w-3.5 shrink-0" />
          {count > 1 ? <span className="text-[12px] font-bold tabular-nums">{count}</span> : null}
        </span>
      ))}
    </span>
  )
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

// „15.11.2011 · Węgry · 78′” (Od / Do w podsumowaniu); bez minuty — bez ostatniego członu.
function minuteEdgeText(match: PublicMatch, minute: string | null): string {
  return `${formatDate(match.date)} · ${rivalNameOf(match)}${minute ? ` · ${minute}` : ''}`
}

// Serie minut i gole z rzędu: minuta początku i końca (seria minut, która trwa — bez końca) oraz gol, który przerwał
// serię, z jego meczem (seria minut — ostatni mecz serii, gole z rzędu — mecz, który przerwał).
type StreakEdges = { from: string; to: string | null; goal: FlowGoal | null; goalMatch: PublicMatch | null }

function edgesOf(streak: Streak): StreakEdges | null {
  const span = streak.minutes
  if (span) return { from: `${span.from}′`, to: streak.live ? null : `${span.to}′`, goal: span.goal, goalMatch: span.goal ? streak.last : null }
  const run = streak.run
  if (!run || run.goals.length === 0) return null
  return {
    from: goalMinuteText(run.goals[0].goal),
    to: goalMinuteText(run.goals[run.goals.length - 1].goal),
    goal: run.breakerGoal,
    goalMatch: run.breakerGoal ? streak.breaker : null,
  }
}

// Start serii w meczu (sortowanie równych serii z tym samym pierwszym meczem).
function startOf(streak: Streak): number {
  const first = streak.run?.goals[0]?.goal
  return streak.minutes?.from ?? (first ? (first.minute ?? 0) * 100 + first.extra : 0)
}

// Gole z rzędu — gole serii w meczu (rozwinięcie): pierwszy strzelec z minutą, „+2” przy kilku; w dymku wszystkie.
function RunGoalsCell({ streak, match }: { streak: Streak; match: PublicMatch }) {
  const goals = (streak.run?.goals ?? []).filter((item) => item.match.id === match.id).map((item) => item.goal)
  if (goals.length === 0) return <span className="shrink-0 text-[12px] text-[var(--kv-text-subtle)]" data-tooltip="W tym meczu nie padł gol — seria trwa dalej">–</span>
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5" data-tooltip={`Gole serii w tym meczu:\n${goals.map((goal) => goalText(goal, match)).join('\n')}`}>
      <GoalIcon className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">{scorerOf(goals[0], true)}</span>
      <span className="shrink-0 font-bold">{goalMinuteText(goals[0])}</span>
      {goals.length > 1 ? <span className="shrink-0 text-[12px] font-bold text-[var(--kv-text-muted)]">+{goals.length - 1}</span> : null}
    </span>
  )
}

// --- Skład ---

// „Robert Lewandowski — Bayern Monachium (Niemcy)”: klub i kraj z dnia meczu.
function squadEntryText(entry: SquadEntry): string {
  const club = entry.clubName ? `${entry.clubName}${entry.country?.name ? ` (${entry.country.name})` : ''}` : 'bez klubu'
  return `${displayName(entry.player)} — ${club}`
}

// Zawodnicy w komórce: pierwszy (nazwisko), „+N” przy kilku; w dymku wszyscy z klubem z dnia meczu (i mecz).
function SquadNames({ entries, heading, empty, flag = false, match }: { entries: readonly SquadEntry[]; heading: string; empty: string; flag?: boolean; match?: PublicMatch }) {
  if (entries.length === 0) return <span className="shrink-0 text-[12px] text-[var(--kv-text-subtle)]" data-tooltip={empty}>–</span>
  const first = entries[0]
  const tooltip = `${heading}:\n${entries.map(squadEntryText).join('\n')}${match ? `\n${matchText(match)}` : ''}`
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5" data-tooltip={tooltip}>
      {flag ? <CountryFlag fifaCode={first.country?.fifa ?? null} countryName={first.country?.name ?? ''} glossy className={SMALL_FLAG} /> : null}
      <span className="truncate font-semibold">{shortDisplayName(first.player)}</span>
      {entries.length > 1 ? <span className="shrink-0 text-[12px] font-bold text-[var(--kv-text-muted)]">+{entries.length - 1}</span> : null}
    </span>
  )
}

// Dymek bilansu klubów: zawodnicy z polskich i zagranicznych klubów (bez klubu — osobno).
function squadBalanceTitle(entries: readonly SquadEntry[]): string {
  const part = (title: string, list: readonly SquadEntry[]) => (list.length > 0 ? [`${title} (${list.length}):`, ...list.map(squadEntryText)] : [])
  return [
    ...part('Z polskich klubów', entries.filter((entry) => entry.location === 'polish')),
    ...part('Z zagranicznych klubów', entries.filter((entry) => entry.location === 'foreign')),
    ...part('Bez klubu', entries.filter((entry) => entry.location === null)),
  ].join('\n')
}

// Rozwinięcie (kluby): występy z polskich : zagranicznych klubów w meczu.
function SquadBalanceCell({ entries }: { entries: readonly SquadEntry[] }) {
  const balance = squadBalance(entries)
  return <span className="shrink-0 font-bold tabular-nums" data-tooltip={squadBalanceTitle(entries)}>{balance.polish}:{balance.foreign}</span>
}

// Kto przerwał serię „bez / tylko” (nagłówek dymku).
const SQUAD_BREAKER_HEADING: Partial<Record<SquadStreakKind, string>> = {
  noDebut: 'Debiutanci',
  onlyPolish: 'Zawodnicy z zagranicznych klubów',
  onlyForeign: 'Zawodnicy z polskich klubów',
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
  // Gole z rzędu.
  runGoals: { key: 'length', label: 'Gole', title: 'Długość serii — gole jednej drużyny z rzędu, bez gola drugiej (przez kolejne mecze)', width: '4.5rem', filters: 'applied' },
  runGames: { key: 'games', label: 'Mecze', title: 'Ile meczów obejmuje seria — od meczu z pierwszym do meczu z ostatnim golem (także mecze bez gola po drodze)', width: '4.5rem', sortable: false },
  runBreaker: {
    key: 'goal',
    label: 'Przerwał',
    title: 'Gol drugiej drużyny, który przerwał serię — strzelec i minuta (w dymku mecz); seria, która trwa — „–”',
    width: '11rem',
    sortable: false,
  },
  // Skład.
  debutants: { key: 'debutants', label: 'Debiutanci', title: 'Debiutanci w meczach serii — zawodnicy, którzy zagrali w kadrze pierwszy raz (w dymku — kto)', width: '5.5rem', sortable: false },
  squadPlayers: { key: 'players', label: 'Zawodnicy', title: 'Różni zawodnicy, którzy zagrali w meczach serii', width: '5.5rem', sortable: false },
  clubsBalance: { key: 'clubs', label: 'Kluby', title: 'Występy zawodników z klubów polskich : zagranicznych w meczach serii (klub z dnia meczu; w dymku — bez klubu)', width: '5.5rem', sortable: false },
  squadBreaker: {
    key: 'breaker',
    label: 'Przerwał',
    title: 'Co przerwało serię: Bez debiutanta — debiutant; Tylko polskie / Tylko zagraniczne kluby — zawodnik z klubu drugiego rodzaju (w dymku klub i mecz); seria, która trwa — „–”',
    width: '11rem',
    sortable: false,
  },
  // Kartki.
  cards: { key: 'cards', label: 'Kartki', title: 'Kartki Polski i rywali w meczach serii — żółte (z drugą żółtą) i bezpośrednie czerwone, tylko zawodnicy', width: '5rem', sortable: false },
  cardBreaker: {
    key: 'breaker',
    label: 'Przerwał',
    title: 'Co przerwało serię: Z kartką — mecz bez kartki (rywal i wynik); Bez kartki / Bez czerwonej — ukarany zawodnik Polski i minuta (w dymku mecz); seria, która trwa — „–”',
    width: '11rem',
    sortable: false,
  },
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

// Skład → Kluby / Kraje klubów / Miasta urodzenia: wiersz z klubu, kraju albo miasta (ostatni zawodnik grupy — jego
// klub / kraj / miasto); `players` — zawodnicy grupy (wyszukiwarka).
function squadGroupRowOf(
  view: SquadGroupView,
  group: StreakGroup,
  info: { entry: SquadEntry; players: Set<string> } | undefined,
  listed: (streak: Streak) => boolean,
  inPeriod: (match: PublicMatch) => boolean
): GroupRow | null {
  const record = groupRecord(group.streaks, listed, MIN_STREAK)
  if (!record || !info) return null
  const records = group.streaks.filter((streak) => streak.size === record.best.size && listed(streak))
  const matches = group.matches.filter(inPeriod).length
  const base = { key: group.key, record, current: group.current, matches, records }
  const players = [...info.players]
  const { entry } = info
  if (view === 'clubs' && entry.club) {
    const club = entry.club
    const former = [...new Set(club.periods.map((period) => period.name))].filter((name) => name !== club.name)
    return {
      ...base,
      name: club.name,
      detail: null,
      tooltip: former.length > 0 ? `Dawniej: ${former.join(', ')}` : undefined,
      search: [...club.searchNames, ...players],
      fifa: club.fifa,
      flagName: club.countryName ?? '',
      href: `/clubs?q=${encodeURIComponent(club.name)}`,
    }
  }
  if (view === 'countries' && entry.country) {
    const name = entry.country.name ?? entry.country.fifa ?? '–'
    return { ...base, name, detail: null, tooltip: undefined, search: [name, ...players], fifa: entry.country.fifa, flagName: name, href: '' }
  }
  if (view === 'births' && entry.city) {
    const city = entry.city
    return {
      ...base,
      name: city.name,
      detail: city.voivodeship ?? city.countryName,
      tooltip: undefined,
      search: [city.name, ...players],
      fifa: city.countryFifa ?? (city.voivodeship ? 'POL' : null),
      flagName: city.countryName ?? 'Polska',
      href: `/cities?tab=births&q=${encodeURIComponent(city.name)}`,
    }
  }
  return null
}

// Teksty widoku grup: rywale, stadiony, kluby, kraje klubów, miasta urodzenia.
type GroupTexts = {
  words: readonly [string, string, string]
  empty: string
  // Dymki: „Najdłuższa seria z tym rywalem: …”, „Teraz z tym rywalem: …”.
  lead: string
  nowLead: string
  noneNow: string
  recordHead: string
  currentHead: string
  matchesHead: string
  link: string
}

function groupTextsOf(view: View): GroupTexts {
  if (view === 'clubs' || view === 'countries' || view === 'births') {
    const who = view === 'clubs' ? 'zawodnik klubu' : view === 'countries' ? 'zawodnik klubu z tego kraju' : 'zawodnik urodzony w tym mieście'
    const nobody = view === 'clubs' ? 'nikt z klubu' : view === 'countries' ? 'nikt z klubu z tego kraju' : 'nikt urodzony w tym mieście'
    return {
      words: view === 'clubs' ? CLUB_WORDS : view === 'countries' ? COUNTRY_WORDS : CITY_WORDS,
      empty: view === 'clubs' ? 'Brak klubów z serią pasujących do filtrów.' : view === 'countries' ? 'Brak krajów z serią pasujących do filtrów.' : 'Brak miast z serią pasujących do filtrów.',
      lead: 'Najdłuższa seria',
      nowLead: 'Teraz',
      noneNow: `brak serii — w ostatnim meczu nie zagrał ${nobody}`,
      recordHead: `Najdłuższa seria — kolejne mecze Polski, w których zagrał ${who}${view === 'births' ? '' : ' (z dnia meczu)'}; przy równych — najnowsza, w dymku ile razy`,
      currentHead: `Seria, która trwa teraz — ${who} zagrał w ostatnim meczu; „–” — w ostatnim meczu nie zagrał ${nobody}`,
      matchesHead: `Mecze, w których zagrał ${who} (filtry i okres)`,
      link: view === 'clubs' ? 'Klub na karcie Kluby' : view === 'births' ? 'Miasto na karcie Miasta' : '',
    }
  }
  const where = view === 'rivals' ? 'z tym rywalem' : 'na tym stadionie'
  return {
    words: view === 'rivals' ? RIVAL_WORDS : STADIUM_WORDS,
    empty: view === 'rivals' ? 'Brak rywali z serią pasujących do filtrów.' : 'Brak stadionów z serią pasujących do filtrów.',
    lead: `Najdłuższa seria ${where}`,
    nowLead: `Teraz ${where}`,
    noneNow: `brak serii — ostatni mecz ${where} ją przerwał`,
    recordHead: `Najdłuższa seria ${where} (kolejne mecze ${where}; przy równych — najnowsza, w dymku ile razy)`,
    currentHead: `Seria ${where}, która trwa teraz (ostatni mecz ${where} jej nie przerwał); „–” — przerwana`,
    matchesHead: `Wszystkie mecze ${where} (filtry i okres)`,
    link: view === 'rivals' ? 'Strona rywala' : 'Mecze na stadionie',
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
  squad,
  squadStatus,
  onSquadNeeded,
}: {
  data: StreaksData | null
  error: string | null
  initialSearch: string
  // Przebieg meczów (minuty goli, kartki) — serie minut w Golach i zakładka Kartki; null — jeszcze nie wczytany.
  flows: ReadonlyMap<number, MatchFlow> | null
  flowsStatus: FlowsStatus
  onFlowsNeeded: () => void
  // Skład meczów (zawodnicy, którzy zagrali, z klubem z dnia meczu) — zakładka Skład; null — jeszcze nie wczytany.
  squad: SquadIndex | null
  squadStatus: FlowsStatus
  onSquadNeeded: () => void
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
  // Skład → Kluby / Kraje klubów / Miasta urodzenia.
  const squadGroupView = isSquadGroupView(view) ? view : null
  // Z rywalami / Na stadionach i grupy Składu (W minutach, Gole z rzędu — lista serii jak Wszystkie).
  const grouped = view === 'rivals' || view === 'stadiums' || squadGroupView !== null
  const meta = KIND_META[kind]
  const chartOn = ui.as === 'chart' && !grouped
  const minuteKind = isMinuteKind(kind)
  const runKind = isRunKind(kind)
  // Serie minut i gole z rzędu: kolumny z minutami (początek i koniec w trakcie meczu).
  const edgeKind = minuteKind || runKind
  // Serie minut i gole z rzędu — tylko oś czasu (pasek formy pokazuje całe mecze).
  const chartForm: ChartForm = edgeKind ? 'timeline' : ui.form
  // Najmniejsza seria na liście: 2 mecze, 90 minut albo 2 gole.
  const minSize = minuteKind ? MIN_MINUTES : MIN_STREAK
  // Kartki: cała zakładka z przebiegu meczów.
  const cardsTab = ui.tab === 'cards'
  const needsFlows = edgeKind || cardsTab
  const flowsMissing = needsFlows && !flows
  // Skład: składy meczów (zbiory piłkarzy, klubów i miejsc urodzenia) — doczytywane po wejściu w zakładkę.
  const squadTab = ui.tab === 'squad'
  const squadMissing = squadTab && !squad
  // Serie Wszystkich w Składzie (kolumny, Przerwał, rozwinięcie).
  const squadKind = isSquadKind(kind) && squad ? kind : null
  const loc = ui.loc

  useEffect(() => {
    if (needsFlows) onFlowsNeeded()
  }, [needsFlows, onFlowsNeeded])

  useEffect(() => {
    if (squadTab) onSquadNeeded()
  }, [squadTab, onSquadNeeded])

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
  // Kartki — tylko mecze od 31 maja 1970 r. (wcześniej nie było kartek).
  const sequence = useMemo(() => {
    const list = streakSequence(catalog, allowedMatches(catalog, sequenceFilters, 'poland'))
    return cardsTab ? list.filter((match) => cardsCount(match.date)) : list
  }, [catalog, sequenceFilters, cardsTab])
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
    if (isRunKind(kind)) {
      const side = kind === 'runScored' ? 'scored' : 'conceded'
      return (matches: readonly PublicMatch[]) => (flows ? findGoalRuns(matches, flows, side) : NO_STREAKS)
    }
    if (isCardKind(kind)) {
      if (!flows) return () => NO_STREAKS
      const hit = cardHit(kind, flows)
      return (matches: readonly PublicMatch[]) => findStreaks(matches, hit)
    }
    if (isSquadKind(kind)) {
      if (!squad) return () => NO_STREAKS
      const hit = squadHit(kind, squad)
      return (matches: readonly PublicMatch[]) => findStreaks(matches, hit)
    }
    // Grupy Składu — serie obecności (`presenceGroups`), nie lista.
    if (isSquadGroupKind(kind)) return () => NO_STREAKS
    const hit = hitOf(kind)
    return (matches: readonly PublicMatch[]) => findStreaks(matches, hit)
  }, [kind, flows, squad])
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
      || Boolean(streak.run && [...streak.run.goals.map((item) => item.goal), ...(streak.run.breakerGoal ? [streak.run.breakerGoal] : [])]
        .some((goal) => goal.scorer !== null && normalizeText(displayName(goal.scorer)).includes(query)))
      || (cardsTab && flows !== null && [...streak.matches, ...(streak.breaker ? [streak.breaker] : [])].some((match) =>
        (flows.get(match.idx)?.cards ?? []).some((card) => card.polish && card.player !== null && normalizeText(displayName(card.player)).includes(query))))
      || (squadTab && squad !== null && [...streak.matches, ...(streak.breaker ? [streak.breaker] : [])].some((match) =>
        (squad.get(match.idx) ?? []).some((entry) => normalizeText(displayName(entry.player)).includes(query))))
    const factor = sortDir === 'asc' ? -1 : 1
    return periodStreaks
      .filter(matchesQuery)
      .sort((a, b) => (sortKey === 'from'
        ? factor * compareMatchesChronologically(b.first, a.first) || factor * (startOf(b) - startOf(a))
        : factor * (b.size - a.size) || compareMatchesChronologically(a.first, b.first) || startOf(a) - startOf(b)))
  }, [grouped, periodStreaks, query, sortKey, sortDir, cardsTab, flows, squadTab, squad])

  // --- Z rywalami / Na stadionach ---

  // Skład → grupy: zawodnik się liczy, gdy przechodzi przełącznik (Kluby — klub polski / zagraniczny z dnia meczu,
  // Miasta urodzenia — urodzony w Polsce / za granicą).
  const squadPasses = useMemo(
    () => (entry: SquadEntry) => !loc || (squadGroupView === 'clubs' ? entry.location === loc : squadGroupView === 'births' ? entry.bornInPoland === (loc === 'polish') : true),
    [loc, squadGroupView]
  )

  const groupRows = useMemo<GroupRow[]>(() => {
    if (!grouped) return []
    const listed = (streak: Streak) => streakInPeriod(streak, fromYear, toYear)
    const inPeriod = (match: PublicMatch) => (fromYear === null || match.year >= fromYear) && (toYear === null || match.year <= toYear)
    const matchesQuery = (row: GroupRow) => !query || row.search.some((text) => normalizeText(text).includes(query))
    const factor = sortDir === 'asc' ? -1 : 1
    let rows: Array<GroupRow | null>
    if (squadGroupView) {
      if (!squad) return []
      const groupKind = SQUAD_GROUP_KIND[squadGroupView]
      // Klucze meczu (po kolei — `info` kończy na ostatnim zawodniku grupy: jego klub, kraj, miasto).
      const info = new Map<string, { entry: SquadEntry; players: Set<string> }>()
      const keysOf = (match: PublicMatch) => {
        const keys = new Set<string>()
        for (const entry of squad.get(match.idx) ?? []) {
          if (!squadPasses(entry)) continue
          const key = squadGroupKey(groupKind, entry)
          if (!key) continue
          keys.add(key)
          const item = info.get(key)
          if (item) {
            item.entry = entry
            item.players.add(displayName(entry.player))
          } else {
            info.set(key, { entry, players: new Set([displayName(entry.player)]) })
          }
        }
        return keys
      }
      rows = presenceGroups(sequence, keysOf).map((group) => squadGroupRowOf(squadGroupView, group, info.get(group.key), listed, inPeriod))
    } else {
      const keyOf = view === 'rivals' ? opponentKeyOf : (match: PublicMatch) => match.venueStadiumId
      rows = groupStreaks(sequence, keyOf, findIn).map((group) => groupRowOf(view, group, listed, inPeriod, minSize))
    }
    return rows
      .filter((row): row is GroupRow => row !== null && matchesQuery(row))
      .sort((a, b) =>
        factor * (groupValue(b, sortKey) - groupValue(a, sortKey))
        || groupValue(b, 'record') - groupValue(a, 'record')
        || groupValue(b, 'current') - groupValue(a, 'current')
        || b.matches - a.matches
        || a.name.localeCompare(b.name, 'pl'))
  }, [grouped, view, squadGroupView, squad, squadPasses, sequence, findIn, minSize, fromYear, toYear, query, sortKey, sortDir])

  // Miejsce w grupach — według sortowanej kolumny (równe wartości — to samo miejsce).
  const groupPlaces = useMemo(
    () => numberInOrder(groupRows.map((row) => [row.key, groupValue(row, sortKey)] as const), (a, b) => (sortDir === 'asc' ? a - b : b - a)),
    [groupRows, sortKey, sortDir]
  )

  // --- Dekady (tylko Wszystkie: wiersz = seria, dekada jej pierwszego meczu) ---

  const decadesMeaning = 'dekada pierwszego meczu serii'
  const GROUP_ROWS_WORD: Record<string, string> = { rivals: 'rywale', stadiums: 'stadiony', clubs: 'kluby', countries: 'kraje klubów', births: 'miasta urodzenia' }
  const decadesReason = grouped ? kvDecadesRowsReason(GROUP_ROWS_WORD[view] ?? 'grupy') : kvDecadesReason(chartOn ? 'chart' : 'table')
  const decadesOn = useKvDecades() && !decadesReason

  // --- Pasek formy: wyróżnione serie = serie z tabeli (filtry, okres, szukaj) ---

  const chartStreakOf = useMemo(() => {
    const map = new Map<string, Streak>()
    if (!chartOn) return map
    for (const streak of listedStreaks) for (const match of streak.matches) map.set(match.id, streak)
    return map
  }, [chartOn, listedStreaks])
  const formMarks = useMemo(() => formMarksOf(kind, flows, squad), [kind, flows, squad])
  // Kartki serii (kolumna Kartki, Teraz, podsumowanie, wykres).
  const cardsOf = (streak: Streak): CardsBalance | null => (cardsTab && flows ? cardsOfMatches(streak.matches, flows) : null)
  // Skład: trzecia kolumna — debiutanci (Z debiutantem), różni zawodnicy (Bez debiutanta) albo występy z klubów
  // polskich : zagranicznych (kluby).
  const squadExtraOf = (streak: Streak): { label: string; value: string; title: string; short: string } | null => {
    if (!squadKind || !squad) return null
    const entries = streak.matches.flatMap((match) => squad.get(match.idx) ?? [])
    if (squadKind === 'debut') {
      const debutants = entries.filter((entry) => entry.debut)
      return {
        label: 'Debiutanci',
        value: formatNumber(debutants.length),
        title: `Debiutanci w serii (${debutants.length}):\n${debutants.map((entry) => displayName(entry.player)).join(', ')}`,
        short: `debiutanci ${debutants.length}`,
      }
    }
    if (squadKind === 'noDebut') {
      const players = new Set(entries.map((entry) => entry.player.id)).size
      return { label: 'Zawodnicy', value: formatNumber(players), title: `Różni zawodnicy w meczach serii: ${players}`, short: `zawodnicy ${players}` }
    }
    const balance = squadBalance(entries)
    return {
      label: 'Kluby',
      value: `${balance.polish}:${balance.foreign}`,
      title: `Występy zawodników z polskich klubów: ${balance.polish}\nz zagranicznych klubów: ${balance.foreign}${balance.none > 0 ? `\nbez klubu: ${balance.none}` : ''}\n(klub z dnia meczu)`,
      short: `kluby ${balance.polish}:${balance.foreign} (polskie : zagraniczne)`,
    }
  }
  // Zawodnicy, którzy przerwali serię „bez / tylko” (debiutanci, zawodnicy z klubu drugiego rodzaju).
  const squadBreakersOf = (streak: Streak): SquadEntry[] => (squadKind && squad && streak.breaker ? squadBreakers(squadKind, squad.get(streak.breaker.idx) ?? []) : [])
  // Druga liczba serii: gole, (Kartki) kartki Polska : rywale albo (Skład) trzecia kolumna.
  const extraText = (streak: Streak) => {
    const cards = cardsOf(streak)
    if (cards) return `kartki ${cardsBalance(cards)}`
    return squadExtraOf(streak)?.short ?? `gole ${goalsText(streak)}`
  }

  // Oś czasu: lata osi — mecze ciągu w okresie (seria sprzed okresu jest ucięta na brzegu).
  const axisFrom = periodMatches[0]?.year ?? fromYear ?? 0
  const axisTo = periodMatches[periodMatches.length - 1]?.year ?? toYear ?? axisFrom

  function timelineDetails(streak: Streak) {
    const rank = ranks.get(streak.key)
    const breaker = streak.breaker
    const edges = edgesOf(streak)
    const title = `${streakPhrase(kind, streak.size)}${rank !== undefined ? ` · ${rank}. miejsce` : ''}`
    if (edges) {
      return {
        title,
        lines: [
          `${formatDate(streak.first.date)} ${edges.from} – ${formatDate(streak.last.date)}${edges.to ? ` ${edges.to}` : ''}${streak.live ? ' · trwa' : ''}`,
          `${formatNumber(streak.length)} ${pluralPl(streak.length, ...MATCH_WORDS)}`,
          `Trener: ${coachesText(streak)}`,
          edges.goal && edges.goalMatch
            ? `Przerwał: ${goalText(edges.goal, edges.goalMatch)}${edges.goalMatch.id !== streak.last.id ? ` · ${formatDate(edges.goalMatch.date)}` : ''}`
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
        `Z-R-P ${balanceText(streak)} · ${extraText(streak)}`,
        `Trener: ${coachesText(streak)}`,
        breaker
          ? `Przerwał: ${formatDate(breaker.date)} ${breaker.homeTeamName} – ${breaker.awayTeamName} ${breaker.finalScore ?? ''}`.trim()
            + (breakerCardOf(kind, streak, flows) ? ` · ${cardText(breakerCardOf(kind, streak, flows) as FlowCard)}` : '')
            + (squadBreakersOf(streak).length > 0 ? ` · ${squadBreakersOf(streak).map((entry) => shortDisplayName(entry.player)).join(', ')}` : '')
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
  // Skład → grupy: liczba klubów / krajów / miast z serią i najdłuższa seria wśród nich.
  const squadGroupLabel = squadGroupView === 'clubs' ? 'Kluby' : squadGroupView === 'countries' ? 'Kraje' : 'Miasta'
  const groupBest = squadGroupView ? groupRows.reduce<GroupRow | null>((best, row) => (!best || row.record.best.size > best.record.best.size ? row : best), null) : null
  const squadGroupStats: [KvStatsItem, KvStatsItem] = [
    {
      value: squadMissing ? '–' : formatNumber(groupRows.length),
      label: squadGroupLabel,
      title: `${squadGroupLabel} z serią od ${MIN_STREAK} meczów (filtry, okres, przełączniki i wyszukiwarka)`,
      filters: 'applied',
    },
    {
      value: groupBest ? formatNumber(groupBest.record.best.size) : '–',
      label: 'Rekord',
      title: groupBest
        ? `Najdłuższa seria: ${groupBest.name} — ${streakPhrase(kind, groupBest.record.best.size)} (${formatDate(groupBest.record.best.first.date)} – ${formatDate(groupBest.record.best.last.date)})`
        : 'Najdłuższa seria',
      filters: 'applied',
    },
  ]
  const stats: [KvStatsItem, KvStatsItem, KvStatsItem] = squadGroupView ? [
    { value: formatNumber(periodMatches.length), label: 'Mecze', title: 'Mecze Polski na liście — rozegrane, bez walkowerów (filtry i okres)', filters: 'applied' },
    ...squadGroupStats,
  ] : [
    {
      value: formatNumber(periodMatches.length),
      label: 'Mecze',
      title: cardsTab
        ? 'Mecze Polski od 31 maja 1970 r. (kartki) — rozegrane, bez walkowerów (filtry i okres)'
        : 'Mecze Polski na liście — rozegrane, bez walkowerów (filtry i okres)',
      filters: 'applied',
    },
    {
      value: flowsMissing || squadMissing ? '–' : formatNumber(periodStreaks.length),
      label: 'Serie',
      title: `Serie (${minimumText(kind)}): ${runKind ? `gole z rzędu — ${meta.label.toLowerCase()}` : meta.label.toLowerCase()} — choć jednym meczem w okresie`,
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
  function renderStreakExpansion(
    streak: Streak,
    hidden: ReadonlyArray<readonly [string, ReactNode]>,
    top?: ReactNode,
    link?: ReactNode,
    // Grupy Składu: komórka meczu — zawodnicy klubu / kraju / miasta.
    cellOverride?: (match: PublicMatch) => ReactNode
  ) {
    const coachOf = (match: PublicMatch, index: number) => {
      const coach = match.polandCoach ?? ''
      const previous = index > 0 ? streak.matches[index - 1].polandCoach ?? '' : null
      return coach && coach !== previous ? <span className="truncate text-[var(--kv-text-muted)] max-md:hidden" data-tooltip="Trener Polski">{coach}</span> : null
    }
    const indexOf = new Map(streak.matches.map((match, index) => [match.id, index]))
    const span = streak.minutes
    const run = streak.run
    const breakerCard = breakerCardOf(kind, streak, flows)
    const breakerPlayers = squadBreakersOf(streak)
    // Gole z rzędu: gol, który przerwał serię w jej ostatnim meczu — jedna linijka (mecz jest wyżej na liście).
    const footerGoal = span?.goal ?? (run?.breakerGoal && streak.breaker?.id === streak.last.id ? run.breakerGoal : null)
    const cellOf = (match: PublicMatch) => {
      const index = indexOf.get(match.id) ?? 0
      if (cellOverride) return cellOverride(match)
      // Gole z rzędu — bez trenera (kolumna Trener), komórka na gole serii.
      if (run) return <RunGoalsCell streak={streak} match={match} />
      // Skład: debiutanci meczu albo występy z klubów polskich : zagranicznych.
      if (squadKind && squad) {
        const entries = squad.get(match.idx) ?? []
        return (
          <>
            {coachOf(match, index)}
            {squadKind === 'debut' || squadKind === 'noDebut'
              ? <SquadNames entries={entries.filter((entry) => entry.debut)} heading="Debiutanci" empty="Bez debiutanta" />
              : <SquadBalanceCell entries={entries} />}
          </>
        )
      }
      if (cardsTab && flows) {
        return (
          <>
            {coachOf(match, index)}
            <MatchCardIcons cards={flows.get(match.idx)?.cards ?? []} />
          </>
        )
      }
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
            {footerGoal ? (
              <div className="kv-row flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-dashed border-[var(--kv-row-border)] px-4 py-2 text-[13px] max-md:px-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">Przerwał</span>
                <span className="font-semibold">Gol: {goalText(footerGoal, streak.last)}</span>
              </div>
            ) : streak.breaker ? (
              <div className="border-t border-dashed border-[var(--kv-row-border)]">
                <KvMatchLine
                  match={streak.breaker}
                  score={<MatchScore match={streak.breaker} />}
                  cell={
                    <>
                      <span
                        className="text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]"
                        data-tooltip={run && !run.breakerGoal ? 'Ten mecz przerwał serię — nie ma pewnego przebiegu (minut goli)' : 'Ten mecz przerwał serię'}
                      >
                        Przerwał
                      </span>
                      {breakerCard ? <CardBreaker card={breakerCard} match={streak.breaker} /> : null}
                      {run?.breakerGoal ? <GoalBreaker goal={run.breakerGoal} match={streak.breaker} /> : null}
                      {breakerPlayers.length > 0 && squadKind ? (
                        <SquadNames entries={breakerPlayers} heading={SQUAD_BREAKER_HEADING[squadKind] ?? 'Zawodnicy'} empty="" flag={squadKind !== 'noDebut'} />
                      ) : null}
                    </>
                  }
                />
              </div>
            ) : (
              <div className="kv-row border-t border-dashed border-[var(--kv-row-border)] px-4 py-2 text-[13px] font-semibold text-[var(--kv-green-bright)]">
                {span || run ? 'Seria trwa — nie przerwał jej jeszcze żaden gol.' : 'Seria trwa.'}
              </div>
            )}
            {link}
          </>
        }
      />
    )
  }

  function streakSummary(streak: Streak): Array<[string, ReactNode]> {
    const edges = edgesOf(streak)
    if (edges) {
      return [
        ['Od', minuteEdgeText(streak.first, edges.from)],
        ['Do', `${minuteEdgeText(streak.last, edges.to)}${streak.live ? ' · trwa' : ''}`],
        ...(streak.run ? [['Gole', formatNumber(streak.size)] as [string, ReactNode]] : []),
        ['Mecze', formatNumber(streak.length)],
        ['Trener', coachesText(streak)],
        ...(edges.goal ? [['Przerwał', `${scorerOf(edges.goal, true)} ${goalMinuteText(edges.goal)}`] as [string, ReactNode]] : []),
      ]
    }
    return [
      ['Od', `${formatDate(streak.first.date)} · ${rivalNameOf(streak.first)}`],
      ['Do', `${formatDate(streak.last.date)} · ${rivalNameOf(streak.last)}`],
      ['Z-R-P', balanceText(streak)],
      cardsOf(streak)
        ? ['Kartki', cardsBalance(cardsOf(streak) as CardsBalance)]
        : squadExtraOf(streak) ? [squadExtraOf(streak)?.label ?? '', squadExtraOf(streak)?.value ?? ''] : ['Gole', goalsText(streak)],
      ['Trener', coachesText(streak)],
      ...(streak.breaker
        ? [['Przerwał', breakerCardOf(kind, streak, flows)
            ? <CardBreaker key="b" card={breakerCardOf(kind, streak, flows) as FlowCard} match={streak.breaker} />
            : squadBreakersOf(streak).length > 0 && squadKind
              ? <SquadNames key="b" entries={squadBreakersOf(streak)} heading={SQUAD_BREAKER_HEADING[squadKind] ?? 'Zawodnicy'} empty="" flag={squadKind !== 'noDebut'} match={streak.breaker} />
              : <RivalScore key="b" match={streak.breaker} />] as [string, ReactNode]]
        : []),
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
          { key: 'length', label: minuteKind ? 'Minuty (długość serii)' : runKind ? 'Gole (długość serii)' : 'Mecze (długość serii)' },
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
      // Gole z rzędu: ostatni gol tej drużyny — ostatni gol ostatniej serii.
      const lastRunGoal = runKind ? streaks[streaks.length - 1]?.run?.goals.at(-1) ?? null : null
      return (
        <div className={`${frame} flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2`}>
          {label}
          <span className="text-[15px] font-bold">Brak serii</span>
          <span className="text-[13px] font-semibold text-[var(--kv-text-muted)]">
            {lastRunGoal
              ? `${meta.lastHit}: ${scorerOf(lastRunGoal.goal)} ${goalMinuteText(lastRunGoal.goal)} — ${matchText(lastRunGoal.match)}`
              : lastHit && !runKind ? `${meta.lastHit}: ${matchText(lastHit)}` : `${meta.lastHit}: brak w tych meczach`}
          </span>
          {outOfPeriod ? <span className="text-[12px] text-[var(--kv-text-subtle)]">Okres nie obejmuje ostatniego meczu</span> : null}
        </div>
      )
    }
    const firstGame = `${streak.first.homeTeamName} – ${streak.first.awayTeamName} ${streak.first.finalScore ?? ''}`.trim()
    const edges = edgesOf(streak)
    const since = edges
      ? `od ${edges.from} meczu ${firstGame} (${formatDate(streak.first.date)})`
      : streak.length === 1 ? matchText(streak.first) : `od ${formatDate(streak.first.date)} (${firstGame})`
    const noPlace = minuteKind
      ? `Serią jest co najmniej ${MIN_MINUTES} minut — ta ma na razie ${formatNumber(streak.size)}`
      : runKind ? `Serią są co najmniej ${MIN_STREAK} gole — ta ma na razie jeden` : `Serią są co najmniej ${MIN_STREAK} mecze — ta ma na razie jeden`
    return (
      <div className={`${frame} overflow-hidden`}>
        <div
          {...expandableRowProps('now')}
          className="kv-row flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2"
        >
          {label}
          <span className="text-[16px] font-bold">{streakPhrase(kind, streak.size)}</span>
          <span className="min-w-0 text-[13px] font-semibold text-[var(--kv-text-muted)]">{since}</span>
          <LiveBadge minutes={edgeKind} />
          {streak.length > 1 && !edges ? <span className="text-[13px] font-semibold tabular-nums text-[var(--kv-text-muted)] max-md:hidden">Z-R-P {balanceText(streak)} · {extraText(streak)}</span> : null}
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
    if (edgeKind) return renderMinutes()
    // # | Okres (od – do) | Mecze | Z-R-P | Gole (Kartki: Kartki) | Trener | Przerwał. Telefon: # | Okres (lata) | Mecze.
    // Skład: Przerwał — zawodnik przy seriach „bez / tylko”, przy pozostałych mecz.
    const personBreaker = squadKind === 'noDebut' || squadKind === 'onlyPolish' || squadKind === 'onlyForeign'
    const extraCol = cardsTab
      ? COL.cards
      : squadKind ? (squadKind === 'debut' ? COL.debutants : squadKind === 'noDebut' ? COL.squadPlayers : COL.clubsBalance) : COL.goals
    const breakerCol = cardsTab ? COL.cardBreaker : personBreaker ? COL.squadBreaker : COL.breaker
    const desktop = `2.75rem minmax(15rem,1fr) ${COL.length.width} ${COL.balance.width} ${extraCol.width} minmax(7rem,11rem) ${breakerCol.width}`
    const gridStyle = kvGridStyle(desktop, `2rem minmax(0,1fr) ${MOBILE_COL}`)
    const minRem = Math.ceil(2.75 + 15 + 4.5 + 5.5 + Number.parseFloat(extraCol.width) + 7 + Number.parseFloat(breakerCol.width) + 0.75 * 7 + 2)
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
        <KvHeadGroup columns={[extraCol]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={[COL.coach]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={[breakerCol]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
      </>
    )
    const visible = listedStreaks.slice(0, visibleCount)
    const rows = visible.map((streak) => {
      const key = `s:${streak.key}`
      const open = expandedKey === key
      const rank = ranks.get(streak.key)
      const periodTitle = `Od: ${matchText(streak.first)}\nDo: ${matchText(streak.last)}${streak.live ? '\nSeria trwa' : ''}`
      const cards = cardsOf(streak)
      const breakerCard = breakerCardOf(kind, streak, flows)
      const squadExtra = squadExtraOf(streak)
      const breakerPlayers = squadBreakersOf(streak)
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
            {cards ? (
              <span className="text-center text-[15px] font-semibold tabular-nums text-[var(--kv-text-muted)] max-md:hidden" data-tooltip={cardsBalanceTitle(cards)}>{cardsBalance(cards)}</span>
            ) : squadExtra ? (
              <span className="text-center text-[15px] font-semibold tabular-nums text-[var(--kv-text-muted)] max-md:hidden" data-tooltip={squadExtra.title}>{squadExtra.value}</span>
            ) : (
              <span className="text-center text-[15px] font-semibold tabular-nums text-[var(--kv-text-muted)] max-md:hidden">{goalsText(streak)}</span>
            )}
            <span className="min-w-0 truncate text-[14px] font-semibold text-[var(--kv-text-muted)] max-md:hidden" data-tooltip={streak.coaches.length > 1 ? streak.coaches.join('\n') : undefined}>{coachesText(streak)}</span>
            <span className="flex min-w-0 justify-center max-md:hidden">
              {breakerCard && streak.breaker ? (
                <CardBreaker card={breakerCard} match={streak.breaker} />
              ) : breakerPlayers.length > 0 && streak.breaker && squadKind ? (
                <span className="flex min-w-0 text-[14px]">
                  <SquadNames entries={breakerPlayers} heading={SQUAD_BREAKER_HEADING[squadKind] ?? 'Zawodnicy'} empty="" flag={squadKind !== 'noDebut'} match={streak.breaker} />
                </span>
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

  // Serie minut i gole z rzędu: # | Okres (data, flaga i minuta początku – końca) | Minuty / Gole | Mecze | Trener |
  // Przerwał (strzelec i minuta gola). Telefon: # | Okres (lata) | Minuty / Gole.
  function renderMinutes() {
    const sizeCol = runKind ? COL.runGoals : COL.minutes
    const gamesCol = runKind ? COL.runGames : COL.games
    const goalCol = runKind ? COL.runBreaker : COL.goal
    const desktop = `2.75rem minmax(17rem,1fr) ${sizeCol.width} ${gamesCol.width} minmax(7rem,11rem) ${goalCol.width}`
    const gridStyle = kvGridStyle(desktop, `2rem minmax(0,1fr) ${MOBILE_COL}`)
    const minRem = Math.ceil(2.75 + 17 + 4.5 + 4.5 + 7 + 11 + 0.75 * 6 + 2)
    const header = (
      <>
        <span />
        <span className="flex min-w-0 items-end justify-between gap-2">
          <KvHeadCount count={listedStreaks.length} words={SERIES_WORDS} />
          <KvHeadGroup columns={[COL.from]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        </span>
        <KvHeadGroup columns={[{ ...sizeCol, width: undefined }]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={[{ ...sizeCol, width: undefined }]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="md:hidden" sortHint />
        <KvHeadGroup columns={[gamesCol]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={[COL.coach]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={[goalCol]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
      </>
    )
    const minuteChip = (minute: string) => <span className="shrink-0 text-[12px] font-bold tabular-nums text-[var(--kv-text-muted)]">{minute}</span>
    const visible = listedStreaks.slice(0, visibleCount)
    const rows = visible.map((streak) => {
      const key = `s:${streak.key}`
      const open = expandedKey === key
      const rank = ranks.get(streak.key)
      const edges = edgesOf(streak)
      if (!edges) return null
      const periodTitle = `Od ${edges.from}: ${matchText(streak.first)}\n${edges.to ? `Do ${edges.to}: ` : 'Trwa: '}${matchText(streak.last)}${streak.live && edges.to ? '\nSeria trwa' : ''}`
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
                {minuteChip(edges.from)}
                <span className="px-0.5 text-[var(--kv-text-subtle)]">–</span>
                <DateChip date={streak.last.date} />
                <RivalFlag match={streak.last} />
                {edges.to ? minuteChip(edges.to) : null}
              </span>
              <span className="truncate text-[15px] font-bold tabular-nums md:hidden">{formatYearRange(streak.first.year, streak.last.year)}</span>
              {streak.live ? <LiveBadge minutes /> : null}
              <KvExpandChevron open={open} />
            </span>
            <span className="text-center text-[17px] font-bold tabular-nums">{formatNumber(streak.size)}</span>
            <span className="text-center text-[15px] font-semibold tabular-nums text-[var(--kv-text-muted)] max-md:hidden">{formatNumber(streak.length)}</span>
            <span className="min-w-0 truncate text-[14px] font-semibold text-[var(--kv-text-muted)] max-md:hidden" data-tooltip={streak.coaches.length > 1 ? streak.coaches.join('\n') : undefined}>{coachesText(streak)}</span>
            <span className="flex min-w-0 justify-center max-md:hidden">
              {edges.goal && edges.goalMatch ? (
                <GoalBreaker goal={edges.goal} match={edges.goalMatch} />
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
    const texts = groupTextsOf(view)
    if (groupRows.length === 0) return <KvPanelMessage>{texts.empty}</KvPanelMessage>
    const recordCol: KvHeadColumn = { ...COL.record, title: texts.recordHead }
    const currentCol: KvHeadColumn = { ...COL.current, title: texts.currentHead }
    const matchesCol: KvHeadColumn = { ...COL.matches, title: texts.matchesHead }
    // Grupy Składu: w rozwinięciu zawodnicy grupy w meczu (klub z dnia meczu).
    const groupKind = squadGroupView ? SQUAD_GROUP_KIND[squadGroupView] : null
    const groupCell = (key: string) => (groupKind && squad
      ? (match: PublicMatch) => (
          <SquadNames
            entries={(squad.get(match.idx) ?? []).filter((entry) => squadPasses(entry) && squadGroupKey(groupKind, entry) === key)}
            heading={squadGroupView === 'births' ? 'Zagrali urodzeni w tym mieście' : 'Zagrali'}
            empty="–"
            flag={squadGroupView === 'countries'}
          />
        )
      : undefined)
    const columnOf = (key: GroupVariable) => (key === 'current' ? currentCol : matchesCol)
    // # | Rywal / stadion | Rekord | Okres | Teraz | Mecze. Telefon: # | nazwa | Rekord | kolumna zmienna.
    const desktop = `2.75rem minmax(12rem,1fr) ${COL.record.width} ${COL.period.width} ${COL.current.width} ${COL.matches.width}`
    const gridStyle = kvGridStyle(desktop, `2rem minmax(0,1fr) calc(${MOBILE_COL} + ${MOBILE_COL} + 1px)`)
    const minRem = Math.ceil(2.75 + 12 + 4.5 + 8.5 + 4.5 + 4.5 + 0.75 * 6 + 2)
    const header = (
      <>
        <span />
        <KvHeadCount count={groupRows.length} words={texts.words} />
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
      const lines = [`${texts.lead}: ${streakPhrase(kind, best.size)} — ${formatDate(best.first.date)} – ${formatDate(best.last.date)}${best.live ? ' (trwa)' : ''}`]
      if (count > 1) lines.push(`Tyle samo ${count} razy: ${row.records.map((streak) => formatYearRange(streak.first.year, streak.last.year)).join(', ')}`)
      return lines.join('\n')
    }
    const currentTitle = (row: GroupRow) => (row.current
      ? `${texts.nowLead}: ${streakPhrase(kind, row.current.size)} — od ${formatDate(row.current.first.date)}`
      : `${texts.nowLead}: ${texts.noneNow}`)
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
          {open ? renderStreakExpansion(best, hidden, top, row.href && texts.link ? <KvExpansionLink href={row.href}>{texts.link}</KvExpansionLink> : undefined, groupCell(row.key)) : null}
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
    { key: 'cards', label: 'Kartki', icon: (cls) => <YellowCardIcon className={cls} />, keepIconColors: true },
    { key: 'squad', label: 'Skład', icon: (cls) => <LineupIcon className={cls} /> },
  ]
  const locLabel = loc === 'polish' ? 'Polskie' : loc === 'foreign' ? 'Zagraniczne' : null
  const viewLabel = [VIEW_OPTIONS.find((option) => option.key === view)?.label ?? '', squadGroupView ? null : meta.label, locLabel, kvPresentationLabel(chartOn ? 'chart' : 'table')].filter(Boolean).join(' · ')
  const searchPlaceholder = view === 'rivals'
    ? 'Szukaj: rywal…'
    : view === 'stadiums'
      ? 'Szukaj: stadion, miasto…'
      : view === 'clubs'
        ? 'Szukaj: klub, zawodnik…'
        : view === 'countries'
          ? 'Szukaj: kraj, zawodnik…'
          : view === 'births'
            ? 'Szukaj: miasto, zawodnik…'
            : squadTab ? 'Szukaj: rywal, trener, zawodnik…' : edgeKind ? 'Szukaj: rywal, trener, strzelec…' : cardsTab ? 'Szukaj: rywal, trener, zawodnik…' : 'Szukaj: rywal, trener…'
  const chartForms = chartFormsOf(ui.tab)
  const presentationOptions: KvPresentationOption[] = grouped
    ? []
    : minuteKind
      ? [{ key: 'chart', title: 'oś czasu — serie minut na osi lat (szerokość: od pierwszego do ostatniego meczu, wysokość: minuty); najdłuższe do 10 w pełnym kolorze' }]
      : runKind
        ? [{ key: 'chart', title: 'oś czasu — gole z rzędu na osi lat (szerokość: od pierwszego do ostatniego meczu, wysokość: gole); najdłuższe do 10 w pełnym kolorze' }]
      : [{ key: 'chart', title: `pasek formy — mecze rok po roku, kwadracik = ${STRIP_CELL[ui.tab]}; serie z tabeli wyróżnione` }]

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
        // Widok (Pokaż) i filtry zostają — te same na każdej zakładce (W minutach tylko w Golach — wtedy Wszystkie);
        // rodzaj serii, sortowanie i forma od nowa.
        const nextView = viewIn(next, view)
        update({ tab: next, view: nextView, kind: defaultKindOf(next, nextView), sort: null, dir: 'desc', show: null, as: 'table', form: 'strip', loc: null })
      }}
    >
      <KvViewBar<View>
        ariaLabel="Pokaż — lista serii"
        active={view}
        onChange={(next) => {
          setExpandedKey(null)
          // Nowy widok zaczyna się od tabeli (zasada serwisu 2026-12-16); rodzaju, którego w widoku nie ma — pierwszy
          // rodzaj widoku (Gole ↔ W minutach, Kartki: Bez czerwonej → Z kartką w grupach).
          const nextKind = kindsOf(ui.tab, next).includes(kind) ? kind : defaultKindOf(ui.tab, next)
          update({ view: next, kind: nextKind, sort: null, dir: 'desc', show: null, as: 'table', loc: null })
        }}
        options={viewOptionsOf(ui.tab)}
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
        options={chartOn ? kindChartOptions(ui.tab, view) : kindOptions(ui.tab, view)}
        // Serie minut i gole z rzędu — jedna forma (oś czasu), bez przycisków formy.
        forms={chartOn && !edgeKind ? { options: chartForms, active: chartForm, onChange: (next) => update({ form: next === 'timeline' ? 'timeline' : 'strip' }) } : undefined}
        // Skład → Kluby / Miasta urodzenia: Polskie · Zagraniczne (jak na kartach Kluby i Miasta).
        toggles={squadGroupView === 'clubs' || squadGroupView === 'births' ? [
          {
            key: 'polish',
            label: 'Polskie',
            title: squadGroupView === 'clubs' ? 'Tylko zawodnicy z polskich klubów (klub z dnia meczu)' : 'Tylko zawodnicy urodzeni w Polsce (jak na karcie Miasta)',
            active: loc === 'polish',
            onToggle: () => update({ loc: loc === 'polish' ? null : 'polish' }),
          },
          {
            key: 'foreign',
            label: 'Zagraniczne',
            title: squadGroupView === 'clubs' ? 'Tylko zawodnicy z zagranicznych klubów (klub z dnia meczu)' : 'Tylko zawodnicy urodzeni za granicą',
            active: loc === 'foreign',
            onToggle: () => update({ loc: loc === 'foreign' ? null : 'foreign' }),
          },
        ] : undefined}
      />
      {!data ? (
        <KvPanelMessage>{error ? `Nie udało się wczytać danych (${error}). Odśwież stronę.` : 'Wczytywanie meczów…'}</KvPanelMessage>
      ) : flowsMissing ? (
        <KvPanelMessage>
          {flowsStatus === 'error' ? 'Nie udało się wczytać przebiegu meczów. Odśwież stronę.' : cardsTab ? 'Wczytywanie przebiegu meczów (kartki)…' : 'Wczytywanie przebiegu meczów (minuty goli)…'}
        </KvPanelMessage>
      ) : squadMissing ? (
        <KvPanelMessage>{squadStatus === 'error' ? 'Nie udało się wczytać składów meczów. Odśwież stronę.' : 'Wczytywanie składów meczów…'}</KvPanelMessage>
      ) : cardsTab && periodMatches.length === 0 ? (
        <KvPanelMessage>{NO_CARD_MATCHES_MESSAGE}</KvPanelMessage>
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
              height={minuteKind ? 'minuty' : runKind ? 'gole' : 'liczba meczów'}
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

