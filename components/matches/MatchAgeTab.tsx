'use client'

// Mecze → Wiek (2026-12-22, propozycja zaakceptowana przez użytkownika; uwagi testerów: „zależność śr. punktów od wieku
// składu”, „wiek 1. jedenastki i wiek po zmianach”, „Wg lat i Wg dekad wraz z wykresami — także wiek strzelców”, „Rekordy:
// najmłodszy, najstarszy strzelec, z żółtą, z czerwoną”): wiek Polaków w meczach, liczony w przeglądarce z przebiegów
// (zbiór „podsumowanie meczu” — 1. skład i zmiany) i dat urodzenia ze zbioru piłkarzy (lib/public/matches/age.ts). Moduł
// zakładki karty Mecze (PublicMatchesV2), zbudowany jak Skład (MatchSquadTab): stan w adresie (`parseAgeUi` /
// `writeAgeUi` — te same nazwy parametrów), pasek „Pokaż”, belki, tabele, ramka i wykresy. Filtry, szukaj i układ karty
// — PublicMatchesV2.
//
// Widoki (pasek „Pokaż”):
// - Wszystkie — mecz · Średni wiek: 1. skład · Zmiennicy (zamiast „wieku po zmianach” — decyzja użytkownika) · Na boisku:
//   Najmłodszy · Najstarszy (wiek w latach, nazwisko i wiek co do dnia — w dymku); rozwinięcie — 1. skład linia po linii
//   z wiekiem każdego, zmiennicy, strzelcy i kartki z wiekiem.
// - Rekordy — jak w Składzie (liczone z bieżącej listy; rozwinięcie — mecze najbliżej rekordu): najmłodszy i najstarszy
//   1. skład, największa różnica wieku w składzie, najmłodszy i najstarszy 1. skład rywala, Polska młodsza / starsza od
//   rywala o najwięcej, najmłodszy i najstarszy zawodnik, strzelec, z żółtą kartką, z czerwoną (także za dwie żółte),
//   kapitan — osoba w rozwinięciu raz (w swoim rekordowym meczu).
// - Wg lat / Wg dekad — Mecze · Średni wiek: 1. skład · Zmiennicy · Strzelcy (na gola) · 1. skład: Najmłodszy · Najstarszy
//   (średni wiek najmłodszego i najstarszego składu okresu); rozwinięcie — mecze. Wykres (belka „Na wykresie”): Wiek
//   składu — kropki: 1. skład z kreską od najmłodszego do najstarszego składu i zmiennicy (jak Trenerzy → Wiek składu;
//   słupki od zera przy wieku 25–28 lat wyglądałyby tak samo) · Wiek strzelców — kropka z kreską od najmłodszego do
//   najstarszego strzelca. Oś nie od zera, stała przy ☑ Wygładź (Wg lat; rok ± 2 lata z sum — §28).
// - Wg wieku (2026-12-23, decyzja użytkownika „zrób te wykresy w Wg wieku”; uwaga testerów „zależność śr. punktów od
//   wieku składu”) — przedziały średniego wieku 1. składu po roku, końce razem (poniżej 25 … 29 i więcej): Mecze ·
//   % meczów · % o stawkę · Z R P · Pkt/mecz · Bramki (na mecz) · Średni wiek; rozwinięcie — mecze (jak Skład → Wg
//   doświadczenia). Wykres — Punkty na mecz (przyciski Słupki / Linia — płynna linia bez przedziałów, MovingAverageChart,
//   oś x od danych, oś y 0–3 w obu formach; wcześniej osobny wykres „Średnia punktów — wygładzona”, potem pole Wygładź)
//   · Wyniki Z / R / P · Wiek a dekada · Wiek a doświadczenie (mapy — AgeMapChart; kliknięcie pola — przedział w tabeli tylko
//   z meczami tego pola, „Pokaż wszystkie” wraca do całego przedziału).
// - Polska a rywale (2026-12-23, propozycja zaakceptowana przez użytkownika: „lista meczów ze średnim wiekiem 11, bez
//   zmienników, i wykres różnic w wieku”) — mecze z wiekiem obu jedenastek (rywal — migracja 102): Średni wiek 1. składu:
//   Polska · Rywal · Różnica (Polska − rywal); rozwinięcie — jak w Wszystkie. Wykres — Średni wiek wg lat (dwie linie,
//   ☑ Wygładź; tylko na komputerze) · Średni wiek wg dekad (dwie kropki połączone kreską) · Punkty a różnica wieku
//   (Słupki / Linia) ·
//   Wyniki a różnica wieku (przedziały GAP_BUCKETS; w wierszu także pkt/mecz i % o stawkę). Kliknięcie — lista tylko
//   z meczami roku, dekady albo przedziału i pasek „Z wykresu: … · Pokaż wszystkie”.
// Nowy widok zaczyna się od tabeli (zasada serwisu); wykres tylko z ikonki, zawsze z belką „Na wykresie”.

import { Fragment, useMemo, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import dynamic from 'next/dynamic'
import { kvPresentationLabel, KvPresentationSwitch, type KvPresentation } from '@/components/kadra-v2/KadraV2Presentation'
import { KvDivider, type KvStatsItem } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvPanelMessage, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
import { KvExpandChevron, KvExpansionLink, kvGroupRowClass } from '@/components/kadra-v2/KadraV2Expand'
import { KvDecadeLegend, kvDecadeAttr, kvDecadesReason, kvDecadesRowsReason } from '@/components/kadra-v2/KadraV2Decades'
import {
  KV_ORDER_DATE,
  kvGridStyle,
  KvHeadCount,
  KvHeadGroup,
  KvMobileSort,
  type KvHeadColumn,
  type KvMobileSortOption,
  type KvOrderLabels,
} from '@/components/kadra-v2/KadraV2Table'
import { infoTooltip } from '@/components/kadra-v2/KadraV2Tooltip'
import { GoalIcon, PenaltyGoalIcon, RedCardIcon, SecondYellowCardIcon, YellowCardIcon } from '@/components/icons'
import type { CardsChartSeries, CardsChartSlot } from '@/components/matches/CardsCharts'
import type { ResultSplitRow } from '@/components/matches/ResultsCharts'
import type { AgeMapAxis, AgeMapCell } from '@/components/matches/AgeMapChart'
import {
  dateValue,
  formatPerMatch,
  formatShare,
  GROUP_ROW_CLASS,
  groupRem,
  groupWidth,
  keyboardToggle,
  MatchLeadCells,
  MatchTable,
  matchTooltip,
  MOBILE_BALANCE_COL,
  MOBILE_COL,
  MOBILE_DATE_COL,
  MOBILE_SCORE_COL,
  MOBILE_WIDE_COL,
  rem,
  ROW_BASE,
  toneClass,
  ValueCells,
  type StatColumn,
} from '@/components/matches/matchTableParts'
import { formatDate } from '@/lib/matches/display'
import { decadeOfYear } from '@/lib/public/decades'
import { formatNumber, pluralPl } from '@/lib/public/format'
import { goalsOfSide, otherSide, type PublicMatch } from '@/lib/public/matches/catalog'
import type { TournamentMarks } from '@/lib/public/matches/tournaments'
import { decadeStartForYear } from '@/lib/public/matches/periods'
import type { MatchFlow } from '@/lib/public/matches/results'
import {
  AGE_BUCKETS,
  ageBucketOf,
  ageRecordHits,
  DAYS_PER_YEAR,
  formatAgeYears,
  formatGap,
  GAP_BUCKETS,
  gapBucketOf,
  gapSentence,
  gapYears,
  isTeamRecordKey,
  matchAge,
  scorersAverage,
  type AgedGoal,
  type AgedPerson,
  type AgeRecordHit,
  type AgeRecordKey,
  type MatchAge,
} from '@/lib/public/matches/age'
import { EXPERIENCE_BUCKETS, experienceBucketOf, experienceMap, lineupLines } from '@/lib/public/matches/squad'
import { formatGoalMinute } from '@/lib/public/matches/summary'
import {
  movingAverageByX,
  movingWindowSize,
  pooledSums,
  SMOOTH_LABEL,
  SMOOTH_RADIUS,
  SMOOTH_TITLE_SUFFIX,
  smoothToggleTitle,
  smoothYears,
  chartFormOptions,
  LINE_TITLE_SUFFIX,
  matchWindowText,
  PPM_AXIS,
  type ChartForm,
  type MovingWindow,
} from '@/lib/public/smoothing'
import type { PlayerPosition } from '@/lib/public/players/players'
import { formatAge, shortDisplayName } from '@/lib/public/people'

// ---------------------------------------------------------------------------
// Stan w adresie
// ---------------------------------------------------------------------------

export type AgeView = 'none' | 'records' | 'year' | 'decade' | 'ages' | 'rivals'
export const AGE_VIEWS: readonly AgeView[] = ['none', 'records', 'year', 'decade', 'ages', 'rivals']
// Na wykresie: Wg lat / Wg dekad — wiek składu (1. skład i zmiennicy), wiek strzelców; Wg wieku — punkty na mecz,
// wyniki (punkty: słupki albo linia) i dwie mapy; Polska a rywale — wiek obu jedenastek wg lat i dekad, punkty (słupki
// albo linia) i wyniki według różnicy wieku.
type AgeChartShow = 'xi' | 'scorers' | 'ppm' | 'split' | 'decades' | 'experience' | 'rYears' | 'rDecades' | 'gapPpm' | 'gapSplit'
const CHART_SHOW_KEYS: readonly AgeChartShow[] = ['xi', 'scorers', 'ppm', 'split', 'decades', 'experience', 'rYears', 'rDecades', 'gapPpm', 'gapSplit']
type ChartView = 'year' | 'decade' | 'ages' | 'rivals'
const VIEW_CHARTS: Record<ChartView, readonly AgeChartShow[]> = {
  year: ['xi', 'scorers'],
  decade: ['xi', 'scorers'],
  ages: ['ppm', 'split', 'decades', 'experience'],
  rivals: ['rYears', 'rDecades', 'gapPpm', 'gapSplit'],
}
// Wykresy tylko na komputerze (oś lat — na telefonie za wąsko, jak cały wykres Wg lat); na telefonie pierwszy z reszty.
const DESKTOP_CHARTS: ReadonlySet<AgeChartShow> = new Set(['rYears'])
type SortDir = 'asc' | 'desc'
// `date` — pierwsza kolumna widoku (data, rok, dekada, przedział wieku).
type AgeSortKey = 'date' | 'xi' | 'subsAge' | 'youngest' | 'oldest' | 'matches' | 'scorersAge' | 'youngestXi' | 'oldestXi'
  | 'share' | 'competitive' | 'wins' | 'draws' | 'losses' | 'ppm' | 'scored' | 'conceded' | 'rivalAge' | 'gap'
const SORT_KEYS: readonly AgeSortKey[] = [
  'date', 'xi', 'subsAge', 'youngest', 'oldest', 'matches', 'scorersAge', 'youngestXi', 'oldestXi',
  'share', 'competitive', 'wins', 'draws', 'losses', 'ppm', 'scored', 'conceded', 'rivalAge', 'gap',
]

export type AgeUi = {
  view: AgeView
  sort: AgeSortKey | null
  dir: SortDir
  show: AgeSortKey | null
  as: 'table' | 'chart'
  cshow: AgeChartShow | null
  // ☑ „Wygładź” — przełącznik, zostaje przy zmianie wykresu: wykresy Wg lat i Polska a rywale → Średni wiek wg lat — rok
  // ± 2 lata.
  smooth: boolean
  // Forma „Linia” (przyciski Słupki / Linia, `line=1`; zostaje przy zmianie wykresu): Wg wieku → Punkty na mecz i Polska
  // a rywale → Punkty a różnica wieku — płynna linia zamiast słupków w przedziałach.
  line: boolean
}

export const DEFAULT_AGE_UI: AgeUi = { view: 'none', sort: null, dir: 'desc', show: null, as: 'table', cshow: null, smooth: false, line: false }

function asSortKey(value: string | null): AgeSortKey | null {
  return value && (SORT_KEYS as readonly string[]).includes(value) ? (value as AgeSortKey) : null
}

export function parseAgeUi(params: URLSearchParams): AgeUi {
  const rawView = params.get('view')
  const cshow = params.get('cshow')
  // Dawny wykres „Średnia punktów — wygładzona” (`cshow=rolling`, do 2026-12-23) — Punkty na mecz w formie Linia.
  const legacyRolling = cshow === 'rolling'
  return {
    view: AGE_VIEWS.find((view) => view === rawView) ?? 'none',
    sort: asSortKey(params.get('sort')),
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
    show: asSortKey(params.get('show')),
    as: params.get('as') === 'chart' ? 'chart' : 'table',
    cshow: legacyRolling ? 'ppm' : CHART_SHOW_KEYS.find((key) => key === cshow) ?? null,
    smooth: params.get('smooth') === '1',
    line: legacyRolling || params.get('line') === '1',
  }
}

export function writeAgeUi(params: URLSearchParams, state: AgeUi) {
  if (state.view !== 'none') params.set('view', state.view)
  if (state.sort) params.set('sort', state.sort)
  if (state.sort && state.dir === 'asc') params.set('dir', 'asc')
  if (state.show) params.set('show', state.show)
  const chart = state.as === 'chart' && isChartView(state.view)
  if (chart) params.set('as', 'chart')
  const shows = isChartView(state.view) ? VIEW_CHARTS[state.view] : []
  if (chart && state.cshow && shows.includes(state.cshow) && state.cshow !== shows[0]) params.set('cshow', state.cshow)
  const smoothChart = state.view === 'year' || (state.view === 'rivals' && (state.cshow === null || state.cshow === 'rYears'))
  if (chart && state.smooth && smoothChart) params.set('smooth', '1')
  const lineChart = (state.view === 'ages' && (state.cshow === null || state.cshow === 'ppm')) || (state.view === 'rivals' && state.cshow === 'gapPpm')
  if (chart && state.line && lineChart) params.set('line', '1')
}

// ---------------------------------------------------------------------------
// Dane
// ---------------------------------------------------------------------------

type AgeEntry = { match: PublicMatch; number: number | null; flow: MatchFlow; age: MatchAge }
type AgeStats = [KvStatsItem, KvStatsItem, KvStatsItem]
type PeriodView = 'year' | 'decade'
const isPeriodView = (view: AgeView): view is PeriodView => view === 'year' || view === 'decade'
const isChartView = (view: AgeView): view is ChartView => view === 'year' || view === 'decade' || view === 'ages' || view === 'rivals'

// Gol z meczem (najmłodszy / najstarszy strzelec okresu).
type GoalHit = AgedGoal & { entry: AgeEntry }

type AgeGroup = {
  key: string
  id: string
  label: string
  // Dymek nazwy wiersza (przedział wieku).
  title?: string
  entries: AgeEntry[]
  values: Partial<Record<AgeSortKey, number | null>>
  titles: Partial<Record<AgeSortKey, string>>
  // Sumy (dni) i liczby do średnich i Wygładź: 1. składy (mecze), wejścia z ławki, gole.
  raw: { xi: number; xiOf: number; subs: number; subsOf: number; goals: number; goalsOf: number }
  youngestXi: AgeEntry | null
  oldestXi: AgeEntry | null
  youngestGoal: GoalHit | null
  oldestGoal: GoalHit | null
}

// Pole mapy (Wg wieku): otwarty przedział wieku pokazuje tylko mecze tej dekady albo tego przedziału doświadczenia.
type MapFocus = { group: string; kind: 'decade' | 'experience'; id: string; label: string }
// Klucz pola mapy: przedział wieku i kolumna.
const cellKey = (row: string, column: string) => `${row}|${column}`
// Polska a rywale: kliknięcie wykresu — lista tylko z meczami roku, dekady albo przedziału różnicy wieku (stan tylko na
// stronie, jak pole mapy; znika przy zmianie widoku i przejściu na wykres).
type ListFocus = { kind: 'year' | 'decade' | 'gap'; id: string; label: string }

function listFocusTest(target: ListFocus, entry: AgeEntry): boolean {
  if (target.kind === 'year') return entry.match.year === Number(target.id)
  if (target.kind === 'decade') return decadeStartForYear(entry.match.year) === Number(target.id)
  return entry.age.gap !== null && gapBucketOf(entry.age.gap).key === target.id
}

const MATCH_WORDS = ['mecz', 'mecze', 'meczów'] as const
const GOAL_WORDS = ['gol', 'gole', 'goli'] as const
const ENTRY_WORDS = ['wejście', 'wejścia', 'wejść'] as const
const matchesText = (count: number) => `${formatNumber(count)} ${pluralPl(count, ...MATCH_WORDS)}`
const goalsText = (count: number) => `${formatNumber(count)} ${pluralPl(count, ...GOAL_WORDS)}`
const entriesText = (count: number) => `${formatNumber(count)} ${pluralPl(count, ...ENTRY_WORDS)} z ławki`
const average = (sum: number, count: number) => (count ? sum / count : null)
const ppmOf = (wins: number, draws: number, matches: number) => (matches ? (3 * wins + draws) / matches : null)
const matchesIn = (count: number) => `w ${formatNumber(count)} ${count === 1 ? 'meczu' : 'meczach'}`
const matchesOf = (count: number) => `z ${formatNumber(count)} ${count === 1 ? 'meczu' : 'meczów'}`
const pointsOf = (entry: AgeEntry) => (entry.flow.outcome === 'W' ? 3 : entry.flow.outcome === 'D' ? 1 : 0)
// Lata z jednym miejscem (oś wygładzonej średniej — x w latach).
const years1 = (value: number) => value.toFixed(1).replace('.', ',')
// „26,9 l.” — średni wiek (dni) w latach.
const yearsText = (days: number | null) => (days === null ? '–' : `${formatAgeYears(days)} l.`)
const toYears = (days: number | null) => (days === null ? null : days / DAYS_PER_YEAR)
const opponentOf = (match: PublicMatch) => (match.polandSide === 1 ? match.awayTeamName : match.homeTeamName)
// „K. Potulski (18 l. 226 dni)”.
const personAge = (aged: AgedPerson) => `${shortDisplayName(aged.person)} (${formatAge(aged.age)})`

function periodGroups(entries: readonly AgeEntry[], view: PeriodView): AgeGroup[] {
  const byKey = new Map<string, { id: string; label: string; order: number; entries: AgeEntry[] }>()
  for (const entry of entries) {
    const start = view === 'decade' ? decadeStartForYear(entry.match.year) : entry.match.year
    const id = String(start)
    const group = byKey.get(id) ?? { id, label: view === 'decade' ? `${start}–${start + 9}` : id, order: start, entries: [] }
    group.entries.push(entry)
    byKey.set(id, group)
  }
  return [...byKey.values()].map((group) => {
    const raw = { xi: 0, xiOf: 0, subs: 0, subsOf: 0, goals: 0, goalsOf: 0 }
    let youngestXi: AgeEntry | null = null
    let oldestXi: AgeEntry | null = null
    let youngestGoal: GoalHit | null = null
    let oldestGoal: GoalHit | null = null
    for (const entry of group.entries) {
      const { age } = entry
      if (age.xi !== null) {
        raw.xi += age.xi
        raw.xiOf += 1
        if (!youngestXi || age.xi < (youngestXi.age.xi ?? Infinity)) youngestXi = entry
        if (!oldestXi || age.xi > (oldestXi.age.xi ?? -Infinity)) oldestXi = entry
      }
      for (const sub of age.subs) {
        raw.subs += sub.age.totalDays
        raw.subsOf += 1
      }
      for (const goal of age.goals) {
        const days = goal.aged.age.totalDays
        raw.goals += days
        raw.goalsOf += 1
        if (!youngestGoal || days < youngestGoal.aged.age.totalDays) youngestGoal = { ...goal, entry }
        if (!oldestGoal || days > oldestGoal.aged.age.totalDays) oldestGoal = { ...goal, entry }
      }
    }
    const matches = group.entries.length
    const xi = average(raw.xi, raw.xiOf)
    const subs = average(raw.subs, raw.subsOf)
    const goals = average(raw.goals, raw.goalsOf)
    const where = view === 'year' ? `w roku ${group.label}` : `w dekadzie ${group.label}`
    return {
      key: `${view}-${group.id}`,
      id: group.id,
      label: group.label,
      entries: group.entries,
      raw,
      youngestXi,
      oldestXi,
      youngestGoal,
      oldestGoal,
      values: {
        date: group.order,
        matches,
        xi,
        subsAge: subs,
        scorersAge: goals,
        youngestXi: youngestXi?.age.xi ?? null,
        oldestXi: oldestXi?.age.xi ?? null,
      },
      titles: {
        xi: xi === null ? 'Brak meczów z pełnym 1. składem w danych' : `Średni wiek 1. składu ${where}: ${yearsText(xi)} — ${matchesText(raw.xiOf)}${raw.xiOf < matches ? ` z pełnym składem (z ${formatNumber(matches)})` : ''}`,
        subsAge: subs === null ? 'Nikt nie wszedł z ławki' : `Średni wiek zmienników ${where}: ${yearsText(subs)} — ${entriesText(raw.subsOf)}`,
        scorersAge: goals === null
          ? 'Bez gola Polaka ze znanym strzelcem'
          : `Średni wiek strzelców w dniu meczu ${where}: ${yearsText(goals)} — ${goalsText(raw.goalsOf)}${youngestGoal && oldestGoal ? `. Najmłodszy: ${personAge(youngestGoal.aged)}, najstarszy: ${personAge(oldestGoal.aged)}` : ''}`,
        youngestXi: youngestXi ? `Najmłodszy 1. skład ${where}: ${yearsText(youngestXi.age.xi)} — ${matchTooltip(youngestXi.match)}` : 'Brak meczów z pełnym 1. składem w danych',
        oldestXi: oldestXi ? `Najstarszy 1. skład ${where}: ${yearsText(oldestXi.age.xi)} — ${matchTooltip(oldestXi.match)}` : 'Brak meczów z pełnym 1. składem w danych',
      },
    }
  })
}

// Wyniki grupy meczów (Wg wieku): bilans, punkty i bramki na mecz — jak Skład → Wg doświadczenia.
function resultBalance(list: readonly AgeEntry[]) {
  let wins = 0
  let draws = 0
  let losses = 0
  let scored = 0
  let conceded = 0
  for (const entry of list) {
    if (entry.flow.outcome === 'W') wins += 1
    else if (entry.flow.outcome === 'D') draws += 1
    else losses += 1
    const side = entry.match.polandSide
    scored += goalsOfSide(entry.match, side)
    conceded += goalsOfSide(entry.match, otherSide(side))
  }
  return {
    values: { matches: list.length, wins, draws, losses, ppm: ppmOf(wins, draws, list.length), scored: average(scored, list.length), conceded: average(conceded, list.length) },
    titles: {
      scored: `Bramki Polski: ${formatPerMatch(average(scored, list.length))} na mecz — razem ${formatNumber(scored)} ${matchesIn(list.length)}`,
      conceded: `Bramki rywali: ${formatPerMatch(average(conceded, list.length))} na mecz — razem ${formatNumber(conceded)} ${matchesIn(list.length)}`,
    },
  }
}

// Wg wieku: wszystkie przedziały (pusty — bez meczów, jak w Składzie → Wg doświadczenia), tylko mecze ze średnim wiekiem
// 1. składu.
function ageBinGroups(entries: readonly AgeEntry[]): AgeGroup[] {
  const items = AGE_BUCKETS.map((bucket) => ({ bucket, entries: [] as AgeEntry[] }))
  let known = 0
  for (const entry of entries) {
    if (entry.age.xi === null) continue
    known += 1
    items[ageBucketOf(entry.age.xi).order].entries.push(entry)
  }
  return items.map(({ bucket, entries: list }) => {
    const balance = resultBalance(list)
    let xi = 0
    let competitive = 0
    for (const entry of list) {
      xi += entry.age.xi ?? 0
      if (entry.match.competitionKey !== 'FRIENDLY') competitive += 1
    }
    const mean = average(xi, list.length)
    return {
      key: `ages-${bucket.key}`,
      id: bucket.key,
      label: bucket.label,
      title: bucket.title,
      entries: list,
      raw: { xi, xiOf: list.length, subs: 0, subsOf: 0, goals: 0, goalsOf: 0 },
      youngestXi: null,
      oldestXi: null,
      youngestGoal: null,
      oldestGoal: null,
      values: {
        ...balance.values,
        date: bucket.order,
        share: known ? list.length / known : null,
        competitive: list.length ? competitive / list.length : null,
        xi: mean,
      },
      titles: {
        ...balance.titles,
        share: `${matchesText(list.length)} ${matchesOf(known)} ze średnim wiekiem 1. składu`,
        competitive: list.length ? `O stawkę: ${matchesText(competitive)} ${matchesOf(list.length)}; towarzyskie: ${formatNumber(list.length - competitive)}` : 'Brak meczów w tym przedziale',
        xi: mean === null ? 'Brak meczów w tym przedziale' : `Średni wiek 1. składu w meczach z tego przedziału: ${yearsText(mean)}`,
      },
    }
  })
}

// ---------------------------------------------------------------------------
// Kolumny
// ---------------------------------------------------------------------------

type Column = StatColumn<AgeSortKey>

const XI_NOTE = 'pełna jedenastka, co najmniej 9 zawodników z datą urodzenia'
// Wszystkie (i mecze w otwartych grupach).
const ALL_AGE_COLUMNS: Column[] = [
  { key: 'xi', label: '1. skład', title: `Średni wiek zawodników 1. składu w dniu meczu (każdy — w dymku; ${XI_NOTE}). Kolejność: ▲ od najmłodszego składu`, width: '5rem' },
  { key: 'subsAge', label: 'Zmiennicy', title: 'Średni wiek Polaków, którzy weszli z ławki (kto i ile miał lat — w dymku); „–” — bez zmian', width: '5.75rem' },
]
const ALL_PITCH_COLUMNS: Column[] = [
  { key: 'youngest', label: 'Najmłodszy', title: 'Najmłodszy Polak na boisku (1. skład albo z ławki): wiek w latach, nazwisko i wiek co do dnia — w dymku', width: '6.25rem' },
  { key: 'oldest', label: 'Najstarszy', title: 'Najstarszy Polak na boisku (1. skład albo z ławki): wiek w latach, nazwisko i wiek co do dnia — w dymku', width: '6.25rem' },
]
// Wg lat / Wg dekad.
const GROUP_COUNT_COLUMNS: Column[] = [
  { key: 'matches', label: 'Mecze', title: 'Mecze rozegrane (bez walkowerów)', width: '4rem' },
]
const GROUP_AGE_COLUMNS: Column[] = [
  { key: 'xi', label: '1. skład', title: `Średni wiek 1. składu — średnia z meczów (${XI_NOTE}); mecz w rozwinięciu — jego`, width: '5rem' },
  { key: 'subsAge', label: 'Zmiennicy', title: 'Średni wiek zmienników — każde wejście z ławki osobno', width: '5.75rem' },
  { key: 'scorersAge', label: 'Strzelcy', title: 'Średni wiek strzelców w dniu meczu — każdy gol osobno (także z karnych, bez samobójczych rywali; najmłodszy i najstarszy — w dymku)', width: '5.25rem' },
]
const GROUP_RANGE_COLUMNS: Column[] = [
  { key: 'youngestXi', label: 'Najmłodszy', title: 'Najmłodszy 1. skład okresu — jego średni wiek (mecz — w dymku)', width: '6.25rem' },
  { key: 'oldestXi', label: 'Najstarszy', title: 'Najstarszy 1. skład okresu — jego średni wiek (mecz — w dymku)', width: '6.25rem' },
]
// Wg wieku (jak Skład → Wg doświadczenia; mecz w rozwinięciu — jego punkty, bramki i średni wiek).
const AGES_COUNT_COLUMNS: Column[] = [
  { key: 'matches', label: 'Mecze', title: `Mecze, w których średni wiek 1. składu był w tym przedziale (${XI_NOTE})`, width: '4rem' },
  { key: 'share', label: '% meczów', title: 'Odsetek meczów ze średnim wiekiem 1. składu (z listy)', width: '5rem' },
]
const COMPETITIVE_COLUMNS: Column[] = [
  { key: 'competitive', label: '% o stawkę', title: 'Udział meczów o stawkę (wszystkie poza towarzyskimi; ile — w dymku)', width: '5.5rem' },
]
const BALANCE_COLUMNS: Column[] = [
  { key: 'wins', label: 'Z', title: 'Zwycięstwa', width: '2.75rem', tone: 'win' },
  { key: 'draws', label: 'R', title: 'Remisy (także mecze rozstrzygnięte w karnych)', width: '2.75rem', tone: 'draw' },
  { key: 'losses', label: 'P', title: 'Porażki', width: '2.75rem', tone: 'loss' },
]
const PPM_COLUMNS: Column[] = [
  { key: 'ppm', label: 'Pkt/mecz', title: 'Średnia punktów Polski na mecz (3 za zwycięstwo, 1 za remis; karne = remis); mecz w rozwinięciu — jego punkty', width: '5rem' },
]
const GOAL_COLUMNS: Column[] = [
  { key: 'scored', label: '+', title: 'Bramki Polski na mecz (razem — w dymku); mecz w rozwinięciu — jego gole', width: '3.25rem' },
  { key: 'conceded', label: '−', title: 'Bramki rywali na mecz (razem — w dymku)', width: '3.25rem' },
]
const AGES_VALUE_COLUMNS: Column[] = [
  { key: 'xi', label: 'Średni wiek', title: 'Średni wiek 1. składu: w przedziale — średnio, mecz w rozwinięciu — jego (każdy zawodnik — w dymku)', width: '5.75rem' },
]
// Polska a rywale — wiek obu jedenastek w dniu meczu i różnica.
const RIVAL_AGE_COLUMNS: Column[] = [
  { key: 'xi', label: 'Polska', title: `Średni wiek 1. składu Polski w dniu meczu (każdy zawodnik — w dymku; ${XI_NOTE}). Kolejność: ▲ od najmłodszego składu`, width: '5rem' },
  { key: 'rivalAge', label: 'Rywal', title: `Średni wiek 1. składu rywala w dniu meczu (${XI_NOTE}; bez zmienników). Kolejność: ▲ od najmłodszego składu`, width: '5rem' },
]
const RIVAL_GAP_COLUMNS: Column[] = [
  { key: 'gap', label: 'Różnica', title: 'Różnica średniego wieku 1. składów: Polska − rywal, w latach (minus — Polska młodsza, plus — starsza). Kolejność: ▲ od meczów, w których Polska była młodsza o najwięcej', width: '5.5rem' },
]

const PHONE_LABELS: Partial<Record<AgeSortKey, string>> = {
  xi: '1. skład', subsAge: 'Zmienn.', youngest: 'Najmł.', oldest: 'Najst.', scorersAge: 'Strzelcy', youngestXi: 'Najmł. skł.', oldestXi: 'Najst. skł.',
  share: '% meczów', competitive: '% o stawkę', scored: 'Bramki +', conceded: 'Bramki −', rivalAge: 'Rywal', gap: 'Różnica',
}
// „Według” (telefon) — zaczyna się od napisu z nagłówka kolumny.
const SORT_LABELS: Record<AgeSortKey, string> = {
  date: 'Data', xi: '1. skład (średni wiek)', subsAge: 'Zmiennicy (średni wiek)', youngest: 'Najmłodszy na boisku', oldest: 'Najstarszy na boisku',
  matches: 'Mecze', scorersAge: 'Strzelcy (średni wiek)', youngestXi: 'Najmłodszy 1. skład', oldestXi: 'Najstarszy 1. skład',
  share: '% meczów', competitive: '% o stawkę (udział meczów o stawkę)', wins: 'Z (zwycięstwa)', draws: 'R (remisy)', losses: 'P (porażki)',
  ppm: 'Pkt/mecz (średnia punktów)', scored: '+ (bramki Polski na mecz)', conceded: '− (bramki rywali na mecz)',
  rivalAge: 'Rywal (średni wiek 1. składu)', gap: 'Różnica (Polska − rywal)',
}
const FIRST_LABELS: Record<AgeView, string> = { none: 'Data', records: 'Rekord', year: 'Rok', decade: 'Dekada', ages: 'Wiek', rivals: 'Data' }
const FIRST_ORDER: Record<AgeView, KvOrderLabels> = {
  none: KV_ORDER_DATE,
  records: KV_ORDER_DATE,
  year: KV_ORDER_DATE,
  decade: KV_ORDER_DATE,
  ages: { asc: 'od najmłodszych', desc: 'od najstarszych' },
  rivals: KV_ORDER_DATE,
}
// Pierwsze kliknięcie: wiek — od najmłodszych (jak Trenerzy → Wiek składu), najstarsi i mecze — od najwięcej; różnica —
// od meczów, w których Polska była młodsza o najwięcej.
const FIRST_DIR: Partial<Record<AgeSortKey, SortDir>> = { xi: 'asc', subsAge: 'asc', youngest: 'asc', scorersAge: 'asc', youngestXi: 'asc', rivalAge: 'asc', gap: 'asc' }

function sortKeysOf(view: AgeView): readonly AgeSortKey[] {
  switch (view) {
    case 'none': return ['date', 'xi', 'subsAge', 'youngest', 'oldest']
    case 'records': return []
    case 'year':
    case 'decade': return ['date', 'matches', 'xi', 'subsAge', 'scorersAge', 'youngestXi', 'oldestXi']
    case 'ages': return ['date', 'matches', 'share', 'competitive', 'wins', 'draws', 'losses', 'ppm', 'scored', 'conceded', 'xi']
    case 'rivals': return ['date', 'xi', 'rivalAge', 'gap']
  }
}
// Telefon: kolumny stałe i kolumna zmienna na start.
const FIXED_KEYS: Record<AgeView, readonly AgeSortKey[]> = { none: ['date'], records: [], year: ['date', 'matches'], decade: ['date', 'matches'], ages: ['date', 'matches'], rivals: ['date'] }
const DEFAULT_VARIABLE: Record<AgeView, AgeSortKey> = { none: 'xi', records: 'date', year: 'xi', decade: 'xi', ages: 'ppm', rivals: 'gap' }

// Siatki: mecz (pozycja, data, mecz, wynik) i kolumny widoku — jak w Składzie.
const LEAD = '2.25rem 6.5rem minmax(12rem,1fr) 9.5rem'
const LEAD_TRACKS = [2.25, 6.5, 12, 9.5]
const RECORD_VALUE_WIDTH = '15rem'
const PHONE_ROW = `${MOBILE_DATE_COL} minmax(0,1fr) ${MOBILE_SCORE_COL} ${MOBILE_WIDE_COL}`
const PHONE_GROUP = `minmax(0,1fr) calc(${MOBILE_COL} + ${MOBILE_BALANCE_COL} + 1px)`

function minRem(tracks: readonly number[]): number {
  return Math.ceil(tracks.reduce((sum, width) => sum + width, 0) + 0.75 * (tracks.length - 1) + 1.75)
}

type RowKind =
  | { kind: 'all' }
  // Polska a rywale: wiek obu 1. składów i różnica.
  | { kind: 'rival' }
  // Mecz w otwartym roku / dekadzie: kolumny wieku pod kolumnami grupy (pod Najmłodszym / Najstarszym — pusto).
  | { kind: 'period' }
  // Mecz w otwartym przedziale wieku: jego punkty, bramki i średni wiek pod kolumnami przedziału.
  | { kind: 'results' }
  | { kind: 'record'; hit: AgeRecordHit<AgeEntry>; def: AgeRecordDef }

const ALL_SECTIONS = [ALL_AGE_COLUMNS, ALL_PITCH_COLUMNS]
const NESTED_SECTIONS = [GROUP_AGE_COLUMNS, GROUP_RANGE_COLUMNS]
const RESULT_SECTIONS = [PPM_COLUMNS, GOAL_COLUMNS, AGES_VALUE_COLUMNS]
const RIVAL_SECTIONS = [RIVAL_AGE_COLUMNS, RIVAL_GAP_COLUMNS]

function rowGrid(kind: RowKind): { style: CSSProperties; minRem: number } {
  switch (kind.kind) {
    case 'all':
      return { style: kvGridStyle(`${LEAD} ${ALL_SECTIONS.map(groupWidth).join(' ')}`, PHONE_ROW), minRem: minRem([...LEAD_TRACKS, ...ALL_SECTIONS.map(groupRem)]) }
    case 'rival':
      return { style: kvGridStyle(`${LEAD} ${RIVAL_SECTIONS.map(groupWidth).join(' ')}`, PHONE_ROW), minRem: minRem([...LEAD_TRACKS, ...RIVAL_SECTIONS.map(groupRem)]) }
    case 'period':
      return { style: kvGridStyle(`${LEAD} ${NESTED_SECTIONS.map(groupWidth).join(' ')}`, PHONE_ROW), minRem: minRem([...LEAD_TRACKS, ...NESTED_SECTIONS.map(groupRem)]) }
    case 'results':
      return { style: kvGridStyle(`${LEAD} ${RESULT_SECTIONS.map(groupWidth).join(' ')}`, PHONE_ROW), minRem: minRem([...LEAD_TRACKS, ...RESULT_SECTIONS.map(groupRem)]) }
    case 'record':
      return { style: kvGridStyle(`${LEAD} ${RECORD_VALUE_WIDTH}`, PHONE_ROW), minRem: minRem([...LEAD_TRACKS, rem(RECORD_VALUE_WIDTH)]) }
  }
}

const PERIOD_SECTIONS = [GROUP_COUNT_COLUMNS, GROUP_AGE_COLUMNS, GROUP_RANGE_COLUMNS]
const PERIOD_GRID = kvGridStyle(`minmax(8rem,1fr) ${PERIOD_SECTIONS.map(groupWidth).join(' ')}`, PHONE_GROUP)
const PERIOD_MIN_REM = Math.max(minRem([8, ...PERIOD_SECTIONS.map(groupRem)]), rowGrid({ kind: 'period' }).minRem + 2)
const AGES_SECTIONS = [AGES_COUNT_COLUMNS, COMPETITIVE_COLUMNS, BALANCE_COLUMNS, PPM_COLUMNS, GOAL_COLUMNS, AGES_VALUE_COLUMNS]
const AGES_GRID = kvGridStyle(`minmax(8rem,1fr) ${AGES_SECTIONS.map(groupWidth).join(' ')}`, PHONE_GROUP)
const AGES_MIN_REM = Math.max(minRem([8, ...AGES_SECTIONS.map(groupRem)]), rowGrid({ kind: 'results' }).minRem + 2)
const RECORD_GRID = kvGridStyle('minmax(13rem,1fr) 8.5rem minmax(18rem,1.6fr)', `minmax(0,1fr) ${MOBILE_BALANCE_COL}`)
const RECORD_MIN_REM = Math.max(minRem([13, 8.5, 18]), minRem([...LEAD_TRACKS, rem(RECORD_VALUE_WIDTH)]) + 2)

// ---------------------------------------------------------------------------
// Rekordy
// ---------------------------------------------------------------------------

type AgeRecordDef = { key: AgeRecordKey; label: string; title: string; tile?: string }
const PERSON_NOTE = 'wiek w dniu meczu (lata i dni); rozwinięcie — kolejni, każdy raz (w swoim rekordowym meczu)'
const RECORD_DEFS: readonly AgeRecordDef[] = [
  { key: 'xiYoung', label: 'Najmłodszy 1. skład', tile: 'Najmłodszy skład', title: `Mecz z najniższym średnim wiekiem 1. składu (${XI_NOTE}); w dopisku najmłodszy i najstarszy z niego` },
  { key: 'xiOld', label: 'Najstarszy 1. skład', tile: 'Najstarszy skład', title: `Mecz z najwyższym średnim wiekiem 1. składu (${XI_NOTE}); w dopisku najmłodszy i najstarszy z niego` },
  { key: 'spread', label: 'Największa różnica wieku', title: 'Mecz z największą różnicą wieku między najstarszym a najmłodszym zawodnikiem 1. składu (wszyscy z datą urodzenia); w dopisku obaj' },
  { key: 'rivalYoung', label: 'Najmłodszy 1. skład rywala', title: `Mecz z najniższym średnim wiekiem 1. składu rywala (${XI_NOTE}; bez zmienników); w dopisku średni wiek 1. składu Polski` },
  { key: 'rivalOld', label: 'Najstarszy 1. skład rywala', title: `Mecz z najwyższym średnim wiekiem 1. składu rywala (${XI_NOTE}; bez zmienników); w dopisku średni wiek 1. składu Polski` },
  { key: 'gapYoung', label: 'Polska młodsza o najwięcej', title: 'Mecz, w którym 1. skład Polski był młodszy od 1. składu rywala o najwięcej — różnica średniego wieku w latach; w dopisku wiek obu składów' },
  { key: 'gapOld', label: 'Polska starsza o najwięcej', title: 'Mecz, w którym 1. skład Polski był starszy od 1. składu rywala o najwięcej — różnica średniego wieku w latach; w dopisku wiek obu składów' },
  { key: 'playerYoung', label: 'Najmłodszy zawodnik', title: `Najmłodszy Polak na boisku (1. skład albo z ławki) — ${PERSON_NOTE}` },
  { key: 'playerOld', label: 'Najstarszy zawodnik', title: `Najstarszy Polak na boisku (1. skład albo z ławki) — ${PERSON_NOTE}` },
  { key: 'scorerYoung', label: 'Najmłodszy strzelec', tile: 'Najmłodszy strzelec', title: `Najmłodszy Polak, który strzelił gola (także z karnego) — ${PERSON_NOTE}` },
  { key: 'scorerOld', label: 'Najstarszy strzelec', title: `Najstarszy Polak, który strzelił gola (także z karnego) — ${PERSON_NOTE}` },
  { key: 'yellowYoung', label: 'Najmłodszy z żółtą kartką', title: `Najmłodszy Polak z żółtą kartką — ${PERSON_NOTE}` },
  { key: 'yellowOld', label: 'Najstarszy z żółtą kartką', title: `Najstarszy Polak z żółtą kartką — ${PERSON_NOTE}` },
  { key: 'redYoung', label: 'Najmłodszy z czerwoną kartką', title: `Najmłodszy Polak z czerwoną kartką (także za dwie żółte) — ${PERSON_NOTE}` },
  { key: 'redOld', label: 'Najstarszy z czerwoną kartką', title: `Najstarszy Polak z czerwoną kartką (także za dwie żółte) — ${PERSON_NOTE}` },
  { key: 'captainYoung', label: 'Najmłodszy kapitan', title: `Najmłodszy kapitan Polski (z opaską od początku meczu) — ${PERSON_NOTE}` },
  { key: 'captainOld', label: 'Najstarszy kapitan', title: `Najstarszy kapitan Polski (z opaską od początku meczu) — ${PERSON_NOTE}` },
]
const RECORD_ROWS_SHOWN = 10
const isTeamRecord = isTeamRecordKey

// Wartość i dopisek trafienia (wiersz Rekordów i mecze w rozwinięciu).
function hitValue(def: AgeRecordDef, hit: AgeRecordHit<AgeEntry>): { text: string; phone: string; detail: string } {
  const { age } = hit.entry
  const youngest = age.starters[age.starters.length - 1]
  const oldest = age.starters[0]
  if (def.key === 'spread') {
    return {
      text: yearsText(hit.days),
      phone: yearsText(hit.days),
      detail: oldest && youngest ? `${shortDisplayName(oldest.person)} ${oldest.age.years} l. – ${shortDisplayName(youngest.person)} ${youngest.age.years} l.` : '',
    }
  }
  if (def.key === 'rivalYoung' || def.key === 'rivalOld') {
    return { text: yearsText(hit.days), phone: yearsText(hit.days), detail: age.xi !== null ? `Polska ${yearsText(age.xi)}` : '' }
  }
  if (def.key === 'gapYoung' || def.key === 'gapOld') {
    return { text: yearsText(hit.days), phone: yearsText(hit.days), detail: `Polska ${yearsText(age.xi)}, rywal ${yearsText(age.rival)}` }
  }
  if (isTeamRecord(def.key)) {
    return {
      text: yearsText(hit.days),
      phone: yearsText(hit.days),
      detail: oldest && youngest ? `najmłodszy ${shortDisplayName(youngest.person)} (${youngest.age.years} l.), najstarszy ${shortDisplayName(oldest.person)} (${oldest.age.years} l.)` : '',
    }
  }
  const aged = hit.aged as AgedPerson
  return { text: formatAge(aged.age), phone: `${aged.age.years} l. ${aged.age.days} d.`, detail: shortDisplayName(aged.person) }
}

type RecordRow = { def: AgeRecordDef; hits: AgeRecordHit<AgeEntry>[]; ties: number }

function buildRecordRow(def: AgeRecordDef, scope: readonly AgeEntry[]): RecordRow {
  const hits = ageRecordHits(def.key, scope, (entry) => entry.age)
  const ties = hits.length ? hits.filter((hit) => hit.days === hits[0].days).length : 0
  return { def, hits: hits.slice(0, Math.max(RECORD_ROWS_SHOWN, ties)), ties }
}

// ---------------------------------------------------------------------------
// Widoki i wykresy
// ---------------------------------------------------------------------------

const VIEW_OPTIONS: ReadonlyArray<{ key: AgeView; label: string; title: string }> = [
  { key: 'none', label: 'Wszystkie', title: 'Mecze: średni wiek 1. składu i zmienników, najmłodszy i najstarszy Polak na boisku; rozwinięcie — 1. skład z wiekiem każdego, zmiennicy, strzelcy i kartki' },
  { key: 'records', label: 'Rekordy', title: 'Rekordy wieku: najmłodszy i najstarszy 1. skład, największa różnica wieku w składzie, najmłodszy i najstarszy 1. skład rywala, największa różnica wieku między składami, najmłodszy i najstarszy zawodnik, strzelec, z żółtą i z czerwoną kartką, kapitan' },
  { key: 'year', label: 'Wg lat', title: 'Średni wiek 1. składu, zmienników i strzelców oraz najmłodszy i najstarszy skład w kolejnych latach' },
  { key: 'decade', label: 'Wg dekad', title: 'Średni wiek 1. składu, zmienników i strzelców oraz najmłodszy i najstarszy skład w kolejnych dekadach' },
  { key: 'ages', label: 'Wg wieku', title: 'Wyniki Polski według średniego wieku 1. składu (przedziały po roku): mecze, bilans, punkty i bramki; wykresy — punkty na mecz (słupki albo linia), wyniki i mapy: wiek a dekada, wiek a doświadczenie' },
  { key: 'rivals', label: 'Polska a rywale', title: 'Średni wiek 1. składu Polski i rywala w każdym meczu i różnica (bez zmienników); wykresy — wiek obu jedenastek wg lat i dekad, punkty i wyniki według różnicy wieku' },
]
const VIEW_LABELS = Object.fromEntries(VIEW_OPTIONS.map((option) => [option.key, option.label])) as Record<AgeView, string>
const CHART_SHOW_OPTIONS: ReadonlyArray<{ key: AgeChartShow; label: string; title: string }> = [
  { key: 'xi', label: 'Wiek składu', title: 'Średni wiek 1. składu (kropka z kreską od najmłodszego do najstarszego składu okresu) i zmienników, którzy weszli z ławki' },
  { key: 'scorers', label: 'Wiek strzelców', title: 'Średni wiek strzelców w dniu meczu (kropka) z kreską od najmłodszego do najstarszego strzelca okresu' },
]
const AGES_CHART_OPTIONS: ReadonlyArray<{ key: AgeChartShow; label: string; title: string }> = [
  { key: 'ppm', label: 'Punkty na mecz', title: 'Średnia punktów Polski na mecz w każdym przedziale wieku 1. składu; przerywana linia — średnia wszystkich meczów z listy; słupki przedziałów albo płynna linia bez przedziałów' },
  { key: 'split', label: 'Wyniki (Z / R / P)', title: 'Wyniki Polski (zwycięstwa, remisy, porażki) w każdym przedziale wieku 1. składu — słupki 100%' },
  { key: 'decades', label: 'Wiek a dekada', title: 'Mapa: punkty na mecz w każdym przedziale wieku 1. składu w kolejnych dekadach — pole: średnia punktów i liczba meczów; kolor od czerwonego (mniej punktów) do zielonego (więcej)' },
  { key: 'experience', label: 'Wiek a doświadczenie', title: 'Mapa: punkty na mecz według średniego wieku i doświadczenia 1. składu (występy w kadrze przed meczem, średnio na zawodnika) — pole: średnia punktów i liczba meczów' },
]
const RIVALS_CHART_OPTIONS: ReadonlyArray<{ key: AgeChartShow; label: string; title: string }> = [
  { key: 'rYears', label: 'Średni wiek wg lat', title: 'Średni wiek 1. składu Polski (linia ciągła) i rywali (przerywana) w kolejnych latach — mecze z wiekiem obu jedenastek' },
  { key: 'rDecades', label: 'Średni wiek wg dekad', title: 'Średni wiek 1. składu Polski i rywali w kolejnych dekadach — dwie kropki połączone kreską (długość kreski — różnica)' },
  { key: 'gapPpm', label: 'Punkty a różnica wieku', title: 'Średnia punktów Polski na mecz według różnicy wieku 1. składów — od meczów, w których Polska była młodsza o 2 lata i więcej, do starszej o 2 lata i więcej; przerywana linia — średnia wszystkich meczów z listy; słupki przedziałów albo płynna linia bez przedziałów' },
  { key: 'gapSplit', label: 'Wyniki a różnica wieku', title: 'Wyniki Polski (zwycięstwa, remisy, porażki) według różnicy wieku 1. składów — słupki 100%; w wierszu także punkty na mecz i udział meczów o stawkę' },
]
const CHART_OPTIONS: Record<ChartView, ReadonlyArray<{ key: AgeChartShow; label: string; title: string }>> = {
  year: CHART_SHOW_OPTIONS,
  decade: CHART_SHOW_OPTIONS,
  ages: AGES_CHART_OPTIONS,
  rivals: RIVALS_CHART_OPTIONS,
}
const SMOOTH_WHAT = { xi: 'wiek zawodników (1. skład, zmiennicy) i ich liczba', scorers: 'wiek strzelców i gole', rivals: 'wiek 1. składów Polski i rywali i liczba meczów' }
// Punkty na mecz w przedziałach — przyciski formy Słupki / Linia (`chartFormOptions`).
const LINE_FORMS: Partial<Record<AgeChartShow, ReturnType<typeof chartFormOptions>>> = {
  ppm: chartFormOptions('punkty na mecz w przedziałach średniego wieku 1. składu po roku, pod osią liczba meczów', matchWindowText('średnim wieku 1. składu')),
  gapPpm: chartFormOptions('punkty na mecz w pięciu przedziałach różnicy wieku 1. składów, pod osią liczba meczów', matchWindowText('różnicy wieku 1. składów')),
}
// Wg wieku: słupki i linia punktów — zieleń wykresów (jak Skład → Wg doświadczenia).
const SINGLE_COLOR = 'var(--kv-chart-mark)'
const MAP_NOTE = 'Pole — średnia punktów Polski na mecz, pod nią liczba meczów; kolor: czerwony — mniej punktów, szary — połowa skali (1,5), zielony — więcej (stała skala 0–3). Kliknij pole, aby zobaczyć te mecze w tabeli.'
// 1. skład i zmiennicy — kolory linii Doświadczenia w Składzie (para sprawdzona dla daltonistów); strzelcy — zieleń wykresów.
const XI_SERIES: CardsChartSeries[] = [{ label: '1. skład (kreska — od najmłodszego do najstarszego składu)', color: 'var(--kv-chart-home)' }, { label: 'Zmiennicy (z ławki)', color: 'var(--kv-chart-away)' }]
const SCORER_SERIES: CardsChartSeries[] = [{ label: 'Strzelcy (kreska — od najmłodszego do najstarszego)', color: 'var(--kv-chart-mark)' }]
// Polska a rywale — kolory jak Polska i rywal w Kartkach (zieleń wykresów i szarość; rywal — linia przerywana).
const POLAND_COLOR = 'var(--kv-chart-mark)'
const RIVAL_COLOR = 'var(--kv-chart-draw)'
const RIVAL_LINE_SERIES: CardsChartSeries[] = [{ label: 'Polska', color: POLAND_COLOR }, { label: 'Rywale', color: RIVAL_COLOR }]
const RIVAL_DOT_SERIES: CardsChartSeries[] = [{ label: 'Polska (kreska — różnica do rywali)', color: POLAND_COLOR }, { label: 'Rywale', color: RIVAL_COLOR }]

function chartTitleOf(view: AgeView): string {
  if (view === 'year') return 'Wykres — średni wiek 1. składu, zmienników i strzelców w kolejnych latach (tylko na komputerze)'
  if (view === 'decade') return 'Wykres — średni wiek 1. składu, zmienników i strzelców w kolejnych dekadach'
  if (view === 'ages') return 'Wykres — punkty na mecz (słupki albo linia) i wyniki Polski według średniego wieku 1. składu, mapy: wiek a dekada, wiek a doświadczenie'
  if (view === 'rivals') return 'Wykres — średni wiek 1. składu Polski i rywali wg lat i dekad, punkty i wyniki według różnicy wieku'
  return ''
}

const CHART_LOADING = () => (
  <div className="flex h-[22rem] items-center justify-center rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] text-[15px] text-[var(--kv-text-muted)]">
    Wczytywanie wykresu…
  </div>
)
const CardsBarsChart = dynamic(() => import('@/components/matches/CardsCharts').then((module) => module.CardsBarsChart), { ssr: false, loading: CHART_LOADING })
const ResultSplitChart = dynamic(() => import('@/components/matches/ResultsCharts').then((module) => module.ResultSplitChart), { ssr: false, loading: CHART_LOADING })
const MovingAverageChart = dynamic(() => import('@/components/matches/MovingAverageChart').then((module) => module.MovingAverageChart), { ssr: false, loading: CHART_LOADING })
const AgeMapChart = dynamic(() => import('@/components/matches/AgeMapChart').then((module) => module.AgeMapChart), { ssr: false, loading: CHART_LOADING })

// ---------------------------------------------------------------------------
// Drobne komponenty
// ---------------------------------------------------------------------------

const DASH = <span className="text-[var(--kv-text-subtle)]">–</span>

// Średni wiek meczu: lata z jednym miejscem; w dymku — kto i ile miał lat.
function AverageValue({ days, title, empty }: { days: number | null; title: string; empty: string }) {
  if (days === null) return <span className="text-[var(--kv-text-subtle)]" data-tooltip={empty}>–</span>
  return <span data-tooltip={title}>{formatAgeYears(days)}</span>
}

function PersonValue({ aged, what }: { aged: AgedPerson | null; what: string }) {
  if (!aged) return <span className="text-[var(--kv-text-subtle)]" data-tooltip="Ktoś z grających bez daty urodzenia w danych — nie wiadomo, kto był najmłodszy i najstarszy">–</span>
  return <span data-tooltip={`${what}: ${personAge(aged)}`}>{formatAgeYears(aged.age.totalDays)}</span>
}

const listAges = (list: readonly AgedPerson[]) => list.map((item) => `${shortDisplayName(item.person)} ${item.age.years}`).join(', ')
const xiTitle = (age: MatchAge) =>
  `Średni wiek 1. składu: ${yearsText(age.xi)}${age.starters.length < 11 ? ` (z ${age.starters.length} zawodników z datą urodzenia)` : ''} — od najstarszego: ${listAges(age.starters)}`
const subsTitle = (age: MatchAge) =>
  `Średni wiek zmienników: ${yearsText(age.subsAvg)} — ${listAges(age.subs)}${age.subs.length < age.subsUsed ? ` (bez daty urodzenia: ${age.subsUsed - age.subs.length})` : ''}`

const LINE_LABELS: Record<PlayerPosition | 'none', { one: string; many: string }> = {
  GK: { one: 'Bramkarz', many: 'Bramkarze' },
  DEF: { one: 'Obrońca', many: 'Obrońcy' },
  MID: { one: 'Pomocnik', many: 'Pomocnicy' },
  ATT: { one: 'Napastnik', many: 'Napastnicy' },
  none: { one: 'Bez pozycji', many: 'Bez pozycji' },
}

function YearsTag({ aged }: { aged: AgedPerson | undefined }) {
  if (!aged) return <span className="ml-1 text-[var(--kv-text-subtle)]" data-tooltip="Bez daty urodzenia w danych">?</span>
  return <span className="ml-1 tabular-nums text-[var(--kv-text-muted)]" data-tooltip={formatAge(aged.age)}>{aged.age.years}</span>
}

// Rozwinięcie meczu: 1. skład linia po linii z wiekiem każdego (lata; co do dnia — w dymku), najmłodszy i najstarszy na
// boisku, zmiennicy, strzelcy i kartki z wiekiem; odnośnik do strony meczu.
function MatchAgeDetails({ entry, href, nested }: { entry: AgeEntry; href: string; nested: boolean }) {
  const { flow, age } = entry
  const agedById = new Map([...age.starters, ...age.subs].map((item) => [item.person.id, item]))
  const lines = lineupLines(flow.lineup)
  const polandSubs = flow.subs.filter((sub) => sub.polish && sub.on)
  return (
    <div
      className={`border-t border-[var(--kv-row-border)] ${nested ? 'pl-6 md:pl-14' : 'pl-3 md:pl-8'} pr-2`}
      style={{ backgroundColor: 'var(--kv-row-bg)', backgroundImage: 'linear-gradient(var(--kv-marked-shade), var(--kv-marked-shade))' }}
    >
      <div className="grid max-w-[56rem] gap-x-8 gap-y-3 py-2.5 text-[14px] md:grid-cols-2">
        <div className="min-w-0">
          <div className="mb-1 text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">1. skład{age.xi !== null ? ` · śr. ${yearsText(age.xi)}` : ''}</div>
          {lines.length === 0 ? <div className="text-[var(--kv-text-muted)]">Brak 1. składu w danych.</div> : null}
          {lines.map((line) => {
            const labels = LINE_LABELS[line.position ?? 'none']
            return (
              <div key={line.position ?? 'none'} className="grid grid-cols-[6.25rem_minmax(0,1fr)] gap-2 py-0.5">
                <span className="text-[var(--kv-text-muted)]">{line.players.length === 1 ? labels.one : labels.many}</span>
                <span className="min-w-0">
                  {line.players.map((player, index) => (
                    <Fragment key={player.person.id}>
                      {index > 0 ? <span className="text-[var(--kv-text-subtle)]">, </span> : null}
                      <span className="whitespace-nowrap">
                        <span className="font-semibold text-[var(--kv-text)]">{shortDisplayName(player.person)}</span>
                        {player.captain ? <span className="ml-0.5 font-semibold text-[var(--kv-text-muted)]" data-tooltip="Kapitan">(k)</span> : null}
                        <YearsTag aged={agedById.get(player.person.id)} />
                      </span>
                    </Fragment>
                  ))}
                </span>
              </div>
            )
          })}
          <div className="mt-2 text-[13px] text-[var(--kv-text-muted)]">
            {age.youngest && age.oldest ? (
              <>
                <span className="block"><span className="font-semibold text-[var(--kv-text)]">Najmłodszy na boisku:</span> {personAge(age.youngest)}</span>
                <span className="block"><span className="font-semibold text-[var(--kv-text)]">Najstarszy na boisku:</span> {personAge(age.oldest)}</span>
              </>
            ) : 'Najmłodszy i najstarszy — nie wiadomo (ktoś z grających bez daty urodzenia w danych)'}
            {age.spread !== null ? <span className="block">Różnica wieku w 1. składzie: {yearsText(age.spread)}</span> : null}
            {age.rival !== null ? (
              <span className="block">
                <span className="font-semibold text-[var(--kv-text)]">Rywal — średni wiek 1. składu:</span> {yearsText(age.rival)}
                {age.gap !== null ? ` (${gapSentence(age.gap)})` : ''}
              </span>
            ) : null}
          </div>
        </div>
        <div className="min-w-0">
          <div className="mb-1 text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">Zmiennicy{age.subsAvg !== null ? ` · śr. ${yearsText(age.subsAvg)}` : ''}</div>
          {polandSubs.length === 0 ? <div className="text-[var(--kv-text-muted)]">Bez zmian — cały mecz w 1. składzie.</div> : null}
          {polandSubs.map((sub, index) => (
            <div key={index} className="grid grid-cols-[3.25rem_minmax(0,1fr)] items-baseline gap-2 py-0.5">
              <span className="text-right font-semibold tabular-nums text-[var(--kv-text-muted)]">{sub.minute !== null ? formatGoalMinute(sub) : '–'}</span>
              <span className="min-w-0">
                <span className="text-[var(--kv-green-bright)]" aria-label="wszedł">▲</span>{' '}
                <span className="font-semibold text-[var(--kv-text)]">{sub.on ? shortDisplayName(sub.on) : 'nieznany'}</span>
                {sub.on ? <YearsTag aged={agedById.get(sub.on.id)} /> : null}
              </span>
            </div>
          ))}
          {age.goals.length ? (
            <>
              <div className="mb-1 mt-3 text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">Strzelcy</div>
              {age.goals.map((item, index) => (
                <div key={index} className="grid grid-cols-[3.25rem_minmax(0,1fr)] items-baseline gap-2 py-0.5">
                  <span className="text-right font-semibold tabular-nums text-[var(--kv-text-muted)]">{item.goal.minute !== null ? formatGoalMinute(item.goal) : '–'}</span>
                  <span className="inline-flex min-w-0 items-center gap-1">
                    {item.goal.kind === 'penalty' ? <PenaltyGoalIcon className="h-3.5 w-3.5 shrink-0" aria-label="gol z karnego" /> : <GoalIcon className="h-3.5 w-3.5 shrink-0" aria-label="gol" />}
                    <span className="font-semibold text-[var(--kv-text)]">{shortDisplayName(item.aged.person)}</span>
                    <span className="tabular-nums text-[var(--kv-text-muted)]">{formatAge(item.aged.age)}</span>
                  </span>
                </div>
              ))}
            </>
          ) : null}
          {age.cards.length ? (
            <>
              <div className="mb-1 mt-3 text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">Kartki</div>
              {age.cards.map((item, index) => (
                <div key={index} className="grid grid-cols-[3.25rem_minmax(0,1fr)] items-baseline gap-2 py-0.5">
                  <span className="text-right font-semibold tabular-nums text-[var(--kv-text-muted)]">{item.card.minute !== null ? formatGoalMinute(item.card) : '–'}</span>
                  <span className="inline-flex min-w-0 items-center gap-1">
                    {item.card.kind === 'yellow'
                      ? <YellowCardIcon className="h-3.5 w-3.5 shrink-0" aria-label="żółta kartka" />
                      : item.card.kind === 'second'
                        ? <SecondYellowCardIcon className="h-3.5 w-3.5 shrink-0" aria-label="druga żółta kartka" />
                        : <RedCardIcon className="h-3.5 w-3.5 shrink-0" aria-label="czerwona kartka" />}
                    <span className="font-semibold text-[var(--kv-text)]">{shortDisplayName(item.aged.person)}</span>
                    <span className="tabular-nums text-[var(--kv-text-muted)]">{formatAge(item.aged.age)}</span>
                  </span>
                </div>
              ))}
            </>
          ) : null}
        </div>
      </div>
      <KvExpansionLink href={href}>Strona meczu</KvExpansionLink>
    </div>
  )
}

const COUNT_KEYS = new Set<AgeSortKey>(['matches', 'wins', 'draws', 'losses'])
const PER_MATCH_KEYS = new Set<AgeSortKey>(['ppm', 'scored', 'conceded'])
const SHARE_KEYS = new Set<AgeSortKey>(['share', 'competitive'])

function groupCell(group: AgeGroup, key: AgeSortKey): ReactNode {
  const value = group.values[key] ?? null
  if (COUNT_KEYS.has(key)) return formatNumber(value ?? 0)
  const text = PER_MATCH_KEYS.has(key) ? formatPerMatch(value) : SHARE_KEYS.has(key) ? formatShare(value) : value === null ? '–' : formatAgeYears(value)
  const title = group.titles[key]
  return title ? <span className={text === '–' ? 'text-[var(--kv-text-subtle)]' : ''} data-tooltip={title}>{text}</span> : text
}

// ---------------------------------------------------------------------------
// Zakładka
// ---------------------------------------------------------------------------

type AgeTabProps = {
  active: boolean
  decades: boolean
  state: AgeUi
  onChange: (patch: Partial<AgeUi>, push?: boolean) => void
  // Mecze z zakresu filtrów i szukaj (tryb Rozegrane).
  matches: readonly PublicMatch[]
  // Wszystkie rozegrane mecze — doświadczenie 1. składu (mapa Wiek a doświadczenie) bez filtrów, jak w Składzie.
  allMatches: readonly PublicMatch[]
  flows: ReadonlyMap<number, MatchFlow>
  // Daty urodzenia Polaków (zbiór piłkarzy); null — jeszcze się wczytują.
  births: ReadonlyMap<string, string | null> | null
  numbers: ReadonlyMap<number, number>
  pending: boolean
  error: string | null
  matchHref: (match: PublicMatch) => string
  desktop: boolean
  resetKey: string
  // Lata turniejów (MŚ, ME, IO) — znaczniki pod osią wykresów Wg lat (ze wszystkich rozegranych meczów).
  marks: TournamentMarks
}

export function useMatchAgeTab({
  active,
  decades,
  state,
  onChange,
  matches,
  allMatches,
  flows,
  births,
  numbers,
  pending,
  error,
  matchHref,
  desktop,
  resetKey,
  marks,
}: AgeTabProps): { stats: AgeStats; label: string; isDefault: boolean; content: ReactNode; decadesReason: string | undefined; decadesMeaning: string } {
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set())
  const [openMatch, setOpenMatch] = useState<string | null>(null)
  // Pole mapy (Wg wieku → Wiek a dekada / Wiek a doświadczenie): otwarty przedział pokazuje tylko mecze tego pola.
  const [focus, setFocus] = useState<MapFocus | null>(null)
  // Polska a rywale: rok, dekada albo przedział różnicy wieku z kliknięcia wykresu — lista tylko z tymi meczami.
  const [listFocus, setListFocus] = useState<ListFocus | null>(null)
  const [page, setPage] = useState({ key: resetKey, count: KV_PAGE_SIZE })
  const visibleCount = page.key === resetKey ? page.count : KV_PAGE_SIZE

  const view = state.view

  const scope = useMemo(() => {
    if (!active || !births) return []
    const list: AgeEntry[] = []
    for (const match of matches) {
      const flow = flows.get(match.idx)
      if (!flow) continue
      list.push({ match, number: numbers.get(match.idx) ?? null, flow, age: matchAge(match, flow, births) })
    }
    return list.sort((a, b) => dateValue(b.match) - dateValue(a.match))
  }, [active, births, matches, flows, numbers])
  // Polska a rywale: mecze z wiekiem obu 1. składów (pozostałe — poza porównaniem, jak mecze bez wieku w Wg wieku).
  const rivalScope = useMemo(() => (view === 'rivals' ? scope.filter((entry) => entry.age.gap !== null) : []), [view, scope])
  // Doświadczenie 1. składu (mapa Wiek a doświadczenie, pole mapy w tabeli) — ze wszystkich rozegranych meczów.
  const experiences = useMemo(() => (active && view === 'ages' ? experienceMap(allMatches, flows) : null), [active, view, allMatches, flows])

  const sortKeys = sortKeysOf(view)
  const defaultSort: AgeSortKey = 'date'
  // Wg wieku — od najmłodszych (stała kolejność przedziałów), pozostałe — od najnowszych.
  const defaultDir: SortDir = view === 'ages' ? 'asc' : 'desc'
  const sortValid = state.sort !== null && sortKeys.includes(state.sort)
  const sortKey: AgeSortKey = sortValid && state.sort ? state.sort : defaultSort
  const sortDir: SortDir = sortValid ? state.dir : defaultDir
  const fixedKeys = FIXED_KEYS[view]
  const defaultVariable = DEFAULT_VARIABLE[view]
  const phoneVariable: AgeSortKey = fixedKeys.includes(sortKey)
    ? state.show && sortKeys.includes(state.show) && !fixedKeys.includes(state.show) ? state.show : defaultVariable
    : sortKey

  const presentationAvailable = isChartView(view)
  const presentation: KvPresentation = presentationAvailable && state.as === 'chart' && (view !== 'year' || desktop) ? 'chart' : 'table'
  const chartShows = isChartView(view) ? VIEW_CHARTS[view] : []
  const chartAllowed = (key: AgeChartShow) => desktop || !DESKTOP_CHARTS.has(key)
  const chartShow: AgeChartShow = chartShows.find((key) => key === state.cshow && chartAllowed(key)) ?? chartShows.find(chartAllowed) ?? 'xi'
  const smoothAvailable = presentation === 'chart' && (view === 'year' || (view === 'rivals' && chartShow === 'rYears'))
  const smoothOn = smoothAvailable && state.smooth
  // Słupki / Linia (2026-12-23 — zamiast pola Wygładź, które tu robiło co innego niż na osi lat).
  const lineAvailable = presentation === 'chart' && ((view === 'ages' && chartShow === 'ppm') || (view === 'rivals' && chartShow === 'gapPpm'))
  const lineOn = lineAvailable && state.line
  // „Oznacz dekady kolorem”: Wszystkie i Rekordy — dekada meczu, Wg lat / Wg dekad — dekada wiersza; Wg wieku (wiersze bez „kiedy”) i wykres — pole wyszarzone.
  const decadesReason = kvDecadesReason(presentation) ?? (view === 'ages' ? kvDecadesRowsReason('przedziały wieku') : undefined)
  const decadesOn = decades && !decadesReason
  const decadesMeaning = view === 'records'
    ? 'dekada meczu z rekordem; w rozwinięciu — dekada każdego meczu'
    : isPeriodView(view) ? `${view === 'year' ? 'dekada roku wiersza' : 'dekada wiersza'}; mecze w rozwinięciu — dekada meczu` : 'dekada, w której rozegrano mecz'
  const decadeLegend = decadesOn ? <KvDecadeLegend meaning={decadesMeaning} /> : null

  // Wszystkie i Polska a rywale: mecze w kolejności sortowania (bez wartości — na końcu; przy tej samej wartości — nowsze
  // wyżej); Polska a rywale z kliknięcia wykresu — tylko mecze roku, dekady albo przedziału różnicy.
  const listEntries = useMemo(() => {
    if (view !== 'none' && view !== 'rivals') return []
    const base = view === 'rivals' ? (listFocus ? rivalScope.filter((entry) => listFocusTest(listFocus, entry)) : rivalScope) : scope
    const factor = sortDir === 'asc' ? 1 : -1
    const value = (entry: AgeEntry): number | null => {
      const { age } = entry
      switch (sortKey) {
        case 'xi': return age.xi
        case 'subsAge': return age.subsAvg
        case 'youngest': return age.youngest?.age.totalDays ?? null
        case 'oldest': return age.oldest?.age.totalDays ?? null
        case 'rivalAge': return age.rival
        case 'gap': return age.gap
        default: return dateValue(entry.match)
      }
    }
    return [...base].sort((a, b) => {
      const va = value(a)
      const vb = value(b)
      if (va === null || vb === null) return va === vb ? dateValue(b.match) - dateValue(a.match) : va === null ? 1 : -1
      return factor * (va - vb) || dateValue(b.match) - dateValue(a.match)
    })
  }, [view, scope, rivalScope, listFocus, sortKey, sortDir])

  // Wg lat / Wg dekad / Wg wieku; przy tej samej wartości — nowsze okresy wyżej, przedziały wieku — od najmłodszych.
  const groups = useMemo<AgeGroup[]>(() => {
    if (!isPeriodView(view) && view !== 'ages') return []
    const list = view === 'ages' ? ageBinGroups(scope) : periodGroups(scope, view)
    const factor = sortDir === 'asc' ? 1 : -1
    const tie = view === 'ages' ? 1 : -1
    const order = (group: AgeGroup) => group.values.date ?? 0
    return list.sort((a, b) => {
      const va = a.values[sortKey] ?? null
      const vb = b.values[sortKey] ?? null
      if (va === null || vb === null) return va === vb ? tie * (order(a) - order(b)) : va === null ? 1 : -1
      return factor * (va - vb) || tie * (order(a) - order(b))
    })
  }, [view, scope, sortKey, sortDir])

  const recordRows = useMemo(() => (view === 'records' ? RECORD_DEFS.map((def) => buildRecordRow(def, scope)) : []), [view, scope])

  const totals = useMemo(() => {
    let xi = 0
    let xiOf = 0
    let subs = 0
    let subsOf = 0
    for (const entry of scope) {
      if (entry.age.xi !== null) {
        xi += entry.age.xi
        xiOf += 1
      }
      for (const sub of entry.age.subs) {
        subs += sub.age.totalDays
        subsOf += 1
      }
    }
    return { matches: scope.length, xi: average(xi, xiOf), xiOf, subs: average(subs, subsOf), subsOf }
  }, [scope])

  // Polska a rywale: średni wiek obu jedenastek, średnia różnica i w ilu meczach Polska była młodsza (po zaokrągleniu do
  // 0,1 roku — jak na ekranie).
  const rivalTotals = useMemo(() => {
    let xi = 0
    let rival = 0
    let gap = 0
    let younger = 0
    let older = 0
    let wins = 0
    let draws = 0
    for (const entry of rivalScope) {
      xi += entry.age.xi ?? 0
      rival += entry.age.rival ?? 0
      gap += entry.age.gap ?? 0
      const years = gapYears(entry.age.gap ?? 0)
      if (years < 0) younger += 1
      else if (years > 0) older += 1
      if (entry.flow.outcome === 'W') wins += 1
      else if (entry.flow.outcome === 'D') draws += 1
    }
    const n = rivalScope.length
    return { n, xi: average(xi, n), rival: average(rival, n), gap: average(gap, n), younger, older, ppm: ppmOf(wins, draws, n) }
  }, [rivalScope])

  const stats = useMemo<AgeStats>(() => {
    const dash = (label: string, title: string): KvStatsItem => ({ value: '–', label, title, filters: 'applied' })
    if (!active || scope.length === 0) {
      return [dash('Mecze', 'Mecze rozegrane (bez walkowerów)'), dash('Wiek 1. składu', 'Średni wiek 1. składu'), dash('Zmiennicy', 'Średni wiek zmienników')]
    }
    if (view === 'records') {
      const tile = (key: AgeRecordKey): KvStatsItem => {
        const row = recordRows.find((item) => item.def.key === key)
        const label = row?.def.tile ?? row?.def.label ?? key
        const hit = row?.hits[0]
        if (!row || !hit) return dash(label, row?.def.title ?? label)
        const value = hitValue(row.def, hit)
        return {
          value: isTeamRecord(key) ? value.text : `${(hit.aged as AgedPerson).age.years} l.`,
          label,
          title: `${row.def.label}: ${value.text}${value.detail ? ` (${value.detail})` : ''} — ${matchTooltip(hit.entry.match)}${row.ties > 1 ? `; tyle samo — jeszcze ${matchesText(row.ties - 1)}` : ''}`,
          filters: 'applied',
        }
      }
      return [tile('xiYoung'), tile('xiOld'), tile('scorerYoung')]
    }
    if (view === 'rivals') {
      const t = rivalTotals
      return [
        { value: formatNumber(t.n), label: 'Mecze', title: `Mecze z wiekiem obu 1. składów (${XI_NOTE}): ${formatNumber(t.n)} ${matchesOf(totals.matches)}`, filters: 'applied' },
        {
          value: t.gap === null ? '–' : `${formatGap(t.gap)} l.`,
          label: 'Średnia różnica',
          title: t.gap === null
            ? 'Średnia różnica wieku 1. składów (Polska − rywal)'
            : `Średnia różnica wieku 1. składów (Polska − rywal): ${formatGap(t.gap)} roku — 1. skład Polski średnio ${yearsText(t.xi)}, rywali ${yearsText(t.rival)} (${matchesText(t.n)})`,
          filters: 'applied',
        },
        {
          value: t.n ? formatShare(t.younger / t.n) : '–',
          label: 'Polska młodsza',
          title: `Polska młodsza od rywala w ${formatNumber(t.younger)} ${matchesOf(t.n)}, starsza — w ${formatNumber(t.older)}, ten sam średni wiek (różnica poniżej 0,1 roku) — w ${formatNumber(t.n - t.younger - t.older)}`,
          filters: 'applied',
        },
      ]
    }
    if (view === 'ages') {
      const top = [...groups].sort((a, b) => (b.values.matches ?? 0) - (a.values.matches ?? 0) || (a.values.date ?? 0) - (b.values.date ?? 0))[0]
      const topBucket = top ? AGE_BUCKETS.find((bucket) => bucket.key === top.id) : undefined
      return [
        { value: formatNumber(totals.xiOf), label: 'Mecze', title: `Mecze ze średnim wiekiem 1. składu (${XI_NOTE}): ${formatNumber(totals.xiOf)} ${matchesOf(totals.matches)}`, filters: 'applied' },
        { value: yearsText(totals.xi), label: 'Wiek 1. składu', title: `Średni wiek 1. składu w dniu meczu: ${yearsText(totals.xi)} — średnia z ${matchesText(totals.xiOf)}`, filters: 'applied' },
        {
          value: top && topBucket && (top.values.matches ?? 0) > 0 ? topBucket.short : '–',
          label: 'Najczęściej',
          title: top && (top.values.matches ?? 0) > 0
            ? `Najczęstszy przedział: średni wiek 1. składu ${top.label} lat — ${matchesText(top.values.matches ?? 0)} (${formatShare(top.values.share ?? null)}), ${formatPerMatch(top.values.ppm ?? null)} pkt na mecz`
            : 'Najczęstszy przedział wieku 1. składu',
          filters: 'applied',
        },
      ]
    }
    return [
      { value: formatNumber(totals.matches), label: 'Mecze', title: 'Mecze w zakresie filtrów (bez walkowerów)', filters: 'applied' },
      {
        value: yearsText(totals.xi),
        label: 'Wiek 1. składu',
        title: `Średni wiek 1. składu w dniu meczu: ${yearsText(totals.xi)} — średnia z ${matchesText(totals.xiOf)} (${XI_NOTE})`,
        filters: 'applied',
      },
      {
        value: yearsText(totals.subs),
        label: 'Zmiennicy',
        title: `Średni wiek zmienników w dniu meczu: ${yearsText(totals.subs)} — ${entriesText(totals.subsOf)} (każde wejście osobno)`,
        filters: 'applied',
      },
    ]
  }, [active, scope, view, recordRows, groups, totals, rivalTotals])

  // Wykres Wg lat / Wg dekad (kropki): wartość okresu (z ☑ Wygładź — z sum lat rok ± 2) i kreska od najmłodszego do
  // najstarszego (składu albo strzelca) — zawsze z samego okresu. Oś z liczb samych okresów: pole zmienia kropki, nie oś.
  const chartData = useMemo(() => {
    if (presentation !== 'chart' || !isPeriodView(view)) return null
    const scorers = chartShow === 'scorers'
    const byStart = new Map(groups.map((group) => [Number(group.id), group]))
    const starts = [...byStart.keys()]
    const first = Math.min(...starts)
    const last = Math.max(...starts)
    const step = view === 'decade' ? 10 : 1
    const pooled = smoothOn
      ? pooledSums(groups.map((group) => ({
        at: Number(group.id),
        present: scorers ? group.raw.goalsOf > 0 : group.raw.xiOf > 0,
        sums: { a: scorers ? group.raw.goals : group.raw.xi, aOf: scorers ? group.raw.goalsOf : group.raw.xiOf, b: scorers ? 0 : group.raw.subs, bOf: scorers ? 0 : group.raw.subsOf },
      })), SMOOTH_RADIUS)
      : null
    const scale: number[] = []
    const slots: CardsChartSlot[] = []
    for (let start = first; starts.length > 0 && start <= last; start += step) {
      const group = byStart.get(start)
      const label = view === 'decade' ? `${start}–${start + 9}` : String(start)
      const n = group?.entries.length ?? 0
      const ownA = !group ? null : scorers ? group.values.scorersAge ?? null : group.values.xi ?? null
      const ownB = !group || scorers ? null : group.values.subsAge ?? null
      const lowHit = !group ? null : scorers ? group.youngestGoal?.aged.age.totalDays ?? null : group.values.youngestXi ?? null
      const highHit = !group ? null : scorers ? group.oldestGoal?.aged.age.totalDays ?? null : group.values.oldestXi ?? null
      for (const value of [ownA, ownB, lowHit, highHit]) if (value !== null) scale.push(value / DAYS_PER_YEAR)
      const window = ownA !== null ? pooled?.get(start) : undefined
      const smooth = window && window.sums.aOf > 0
        ? { a: window.sums.a / window.sums.aOf, b: window.sums.bOf > 0 ? window.sums.b / window.sums.bOf : null, aOf: window.sums.aOf, years: smoothYears(window.from, window.to) }
        : null
      const own: string[] = !group
        ? ['Brak meczów']
        : scorers
          ? [
            ownA === null ? 'Bez gola Polaka ze znanym strzelcem' : `Strzelcy: śr. ${yearsText(ownA)} (${goalsText(group.raw.goalsOf)})`,
            ...(group.youngestGoal && group.oldestGoal ? [`Najmłodszy: ${personAge(group.youngestGoal.aged)}`, `Najstarszy: ${personAge(group.oldestGoal.aged)}`] : []),
            matchesText(n),
          ]
          : [
            ownA === null ? '1. skład: brak pełnego składu w danych' : `1. skład: śr. ${yearsText(ownA)} (od ${yearsText(lowHit)} do ${yearsText(highHit)} — najmłodszy i najstarszy skład)`,
            ownB === null ? 'Zmiennicy: nikt nie wszedł z ławki' : `Zmiennicy: śr. ${yearsText(ownB)} (${entriesText(group.raw.subsOf)})`,
            matchesText(n),
          ]
      slots.push({
        id: String(start),
        label,
        short: view === 'decade' ? `${String(start).slice(2)}–${String(start + 9).slice(2)}` : undefined,
        note: view === 'decade' ? matchesText(n) : undefined,
        noteShort: view === 'decade' ? formatNumber(n) : undefined,
        a: toYears(smooth ? smooth.a : ownA),
        b: scorers ? null : toYears(smooth ? smooth.b : ownB),
        low: toYears(lowHit),
        high: toYears(highHit),
        lines: smooth
          ? [
            scorers
              ? `Wygładzone (${smooth.years}, ${goalsText(smooth.aOf)}): strzelcy śr. ${yearsText(smooth.a)}`
              : `Wygładzone (${smooth.years}, ${matchesText(smooth.aOf)}): 1. skład śr. ${yearsText(smooth.a)} · zmiennicy ${yearsText(smooth.b)}`,
            'W samym roku:',
            ...own,
          ]
          : own,
      })
    }
    return {
      slots,
      series: scorers ? SCORER_SERIES : XI_SERIES,
      scaleMin: scale.length ? Math.min(...scale) : null,
      scaleMax: scale.length ? Math.max(...scale) : null,
    }
  }, [presentation, view, groups, chartShow, smoothOn])

  // Wykresy Wg wieku: punkty na mecz (słupki albo linia), wyniki 100% i dwie mapy (przedziały wieku — wiersze, najstarsze
  // u góry; dekady — tylko te z meczami, doświadczenie — wszystkie przedziały).
  const agesChart = useMemo(() => {
    if (presentation !== 'chart' || view !== 'ages') return null
    const ordered = [...groups].sort((a, b) => (a.values.date ?? 0) - (b.values.date ?? 0))
    const aged = scope.filter((entry) => entry.age.xi !== null)
    const allPpm = ppmOf(aged.filter((entry) => entry.flow.outcome === 'W').length, aged.filter((entry) => entry.flow.outcome === 'D').length, aged.length)
    if (chartShow === 'split') {
      const rows: ResultSplitRow[] = ordered
        .filter((group) => (group.values.matches ?? 0) > 0)
        .map((group) => ({
          id: group.id,
          label: group.label,
          title: group.title,
          matches: group.values.matches ?? 0,
          wins: group.values.wins ?? 0,
          draws: group.values.draws ?? 0,
          losses: group.values.losses ?? 0,
          extra: `${formatPerMatch(group.values.ppm ?? null)} pkt/mecz`,
        }))
      return { kind: 'split' as const, rows }
    }
    if (chartShow === 'ppm' && lineOn) {
      const points = aged.map((entry) => ({ x: (entry.age.xi ?? 0) / DAYS_PER_YEAR, y: pointsOf(entry) }))
      const size = movingWindowSize(points.length)
      return { kind: 'rolling' as const, windows: movingAverageByX(points, size), size, average: allPpm }
    }
    if (chartShow === 'decades' || chartShow === 'experience') {
      const decadesMap = chartShow === 'decades'
      const columnOf = (entry: AgeEntry): string | null => {
        if (decadesMap) return String(decadeStartForYear(entry.match.year))
        const experience = experiences?.get(entry.match.idx)
        return experience ? experienceBucketOf(experience.total).key : null
      }
      const cells = new Map<string, AgeMapCell>()
      const rowCounts = new Map<string, number>()
      const columnCounts = new Map<string, number>()
      for (const entry of aged) {
        const column = columnOf(entry)
        if (column === null) continue
        const row = ageBucketOf(entry.age.xi ?? 0).key
        const key = cellKey(row, column)
        const cell = cells.get(key) ?? { matches: 0, wins: 0, draws: 0, losses: 0, scored: 0, conceded: 0, ageDays: 0 }
        cell.matches += 1
        if (entry.flow.outcome === 'W') cell.wins += 1
        else if (entry.flow.outcome === 'D') cell.draws += 1
        else cell.losses += 1
        cell.scored += goalsOfSide(entry.match, entry.match.polandSide)
        cell.conceded += goalsOfSide(entry.match, otherSide(entry.match.polandSide))
        cell.ageDays += entry.age.xi ?? 0
        cells.set(key, cell)
        rowCounts.set(row, (rowCounts.get(row) ?? 0) + 1)
        columnCounts.set(column, (columnCounts.get(column) ?? 0) + 1)
      }
      const rows: AgeMapAxis[] = [...AGE_BUCKETS].reverse().map((bucket) => ({ id: bucket.key, label: bucket.label, short: bucket.short, title: bucket.title, matches: rowCounts.get(bucket.key) ?? 0 }))
      const columns: AgeMapAxis[] = decadesMap
        ? [...columnCounts.keys()].map(Number).sort((a, b) => a - b).map((start) => ({
          id: String(start),
          label: `${start}–${start + 9}`,
          short: String(start),
          title: `Dekada ${start}–${start + 9}`,
          matches: columnCounts.get(String(start)) ?? 0,
        }))
        : EXPERIENCE_BUCKETS.map((bucket) => ({ id: bucket.key, label: bucket.label, short: bucket.short, title: bucket.title, matches: columnCounts.get(bucket.key) ?? 0 }))
      return { kind: 'map' as const, map: decadesMap ? ('decade' as const) : ('experience' as const), rows, columns, cells }
    }
    const slots: CardsChartSlot[] = ordered.map((group) => {
      const n = group.values.matches ?? 0
      return {
        id: group.id,
        label: group.label,
        short: AGE_BUCKETS.find((bucket) => bucket.key === group.id)?.short,
        note: matchesText(n),
        noteShort: formatNumber(n),
        a: n ? group.values.ppm ?? null : null,
        b: null,
        lines: n
          ? [`${formatPerMatch(group.values.ppm ?? null)} pkt na mecz`, `${matchesText(n)}: ${group.values.wins ?? 0}-${group.values.draws ?? 0}-${group.values.losses ?? 0} (Z-R-P)`, `Średni wiek 1. składu: ${yearsText(group.values.xi ?? null)}`]
          : ['Brak meczów w tym przedziale'],
      }
    })
    return { kind: 'bars' as const, slots, average: allPpm }
  }, [presentation, view, groups, scope, chartShow, experiences, lineOn])

  // Wykresy Polska a rywale: średni wiek obu jedenastek wg lat (dwie linie, ☑ Wygładź — z sum lat rok ± 2) i wg dekad
  // (dwie kropki połączone kreską); oś z liczb samych okresów (pole zmienia linie, nie oś). Przedziały różnicy wieku —
  // słupki punktów (średnia listy — przerywana linia) i wyniki 100% z pkt/mecz i % o stawkę w wierszu.
  const rivalChart = useMemo(() => {
    if (presentation !== 'chart' || view !== 'rivals') return null
    if (chartShow === 'rYears' || chartShow === 'rDecades') {
      const decade = chartShow === 'rDecades'
      const byStart = new Map<number, { xi: number; rival: number; n: number }>()
      for (const entry of rivalScope) {
        const start = decade ? decadeStartForYear(entry.match.year) : entry.match.year
        const item = byStart.get(start) ?? { xi: 0, rival: 0, n: 0 }
        item.xi += entry.age.xi ?? 0
        item.rival += entry.age.rival ?? 0
        item.n += 1
        byStart.set(start, item)
      }
      const starts = [...byStart.keys()]
      const pooled = smoothOn && !decade
        ? pooledSums([...byStart].map(([at, item]) => ({ at, present: item.n > 0, sums: { a: item.xi, b: item.rival, n: item.n } })), SMOOTH_RADIUS)
        : null
      const scale: number[] = []
      const slots: CardsChartSlot[] = []
      const step = decade ? 10 : 1
      const last = starts.length ? Math.max(...starts) : 0
      for (let start = starts.length ? Math.min(...starts) : 1; start <= last; start += step) {
        const item = byStart.get(start)
        const ownA = item ? item.xi / item.n : null
        const ownB = item ? item.rival / item.n : null
        for (const value of [ownA, ownB]) if (value !== null) scale.push(value / DAYS_PER_YEAR)
        const window = item ? pooled?.get(start) : undefined
        const smooth = window && window.sums.n > 0
          ? { a: window.sums.a / window.sums.n, b: window.sums.b / window.sums.n, n: window.sums.n, years: smoothYears(window.from, window.to) }
          : null
        const a = smooth ? smooth.a : ownA
        const b = smooth ? smooth.b : ownB
        const own = item && ownA !== null && ownB !== null
          ? [`Polska: śr. ${yearsText(ownA)}`, `Rywale: śr. ${yearsText(ownB)}`, gapSentence(ownA - ownB), matchesText(item.n)]
          : ['Brak meczów']
        slots.push({
          id: String(start),
          label: decade ? `${start}–${start + 9}` : String(start),
          short: decade ? `${String(start).slice(2)}–${String(start + 9).slice(2)}` : undefined,
          note: decade ? matchesText(item?.n ?? 0) : undefined,
          noteShort: decade ? formatNumber(item?.n ?? 0) : undefined,
          a: toYears(a),
          b: toYears(b),
          low: decade && a !== null && b !== null ? toYears(Math.min(a, b)) : null,
          high: decade && a !== null && b !== null ? toYears(Math.max(a, b)) : null,
          lines: smooth
            ? [`Wygładzone (${smooth.years}, ${matchesText(smooth.n)}): Polska ${yearsText(smooth.a)} · rywale ${yearsText(smooth.b)}`, 'W samym roku:', ...own]
            : own,
        })
      }
      return {
        kind: 'period' as const,
        decade,
        slots,
        scaleMin: scale.length ? Math.min(...scale) : null,
        scaleMax: scale.length ? Math.max(...scale) : null,
      }
    }
    // Punkty a różnica wieku w formie Linia — płynna linia według różnicy w latach (bez pięciu przedziałów).
    if (chartShow === 'gapPpm' && lineOn) {
      const points = rivalScope.map((entry) => ({ x: (entry.age.gap ?? 0) / DAYS_PER_YEAR, y: pointsOf(entry) }))
      const size = movingWindowSize(points.length)
      return { kind: 'rolling' as const, windows: movingAverageByX(points, size), size, average: rivalTotals.ppm }
    }
    const buckets = GAP_BUCKETS.map((bucket) => ({ bucket, entries: [] as AgeEntry[] }))
    for (const entry of rivalScope) buckets[gapBucketOf(entry.age.gap ?? 0).order].entries.push(entry)
    const rows = buckets.map(({ bucket, entries: list }) => {
      const balance = resultBalance(list).values
      const competitive = list.filter((entry) => entry.match.competitionKey !== 'FRIENDLY').length
      const gap = average(list.reduce((sum, entry) => sum + (entry.age.gap ?? 0), 0), list.length)
      return { bucket, n: list.length, balance, competitive, gap }
    })
    if (chartShow === 'gapSplit') {
      const split: ResultSplitRow[] = rows
        .filter((row) => row.n > 0)
        .map((row) => ({
          id: row.bucket.key,
          label: row.bucket.label,
          title: row.bucket.title,
          matches: row.n,
          wins: row.balance.wins,
          draws: row.balance.draws,
          losses: row.balance.losses,
          extra: `${formatPerMatch(row.balance.ppm)} pkt/mecz · ${formatShare(row.competitive / row.n)} o stawkę`,
        }))
      return { kind: 'split' as const, rows: split }
    }
    const slots: CardsChartSlot[] = rows.map((row) => ({
      id: row.bucket.key,
      label: row.bucket.label,
      short: row.bucket.short,
      note: matchesText(row.n),
      noteShort: formatNumber(row.n),
      a: row.n ? row.balance.ppm : null,
      b: null,
      lines: row.n
        ? [
          `${formatPerMatch(row.balance.ppm)} pkt na mecz`,
          `${matchesText(row.n)}: ${row.balance.wins}-${row.balance.draws}-${row.balance.losses} (Z-R-P)`,
          `O stawkę: ${formatShare(row.competitive / row.n)} (${formatNumber(row.competitive)} ${matchesOf(row.n)})`,
          `Średnia różnica: ${formatGap(row.gap)} roku`,
        ]
        : ['Brak meczów w tym przedziale'],
    }))
    return { kind: 'bars' as const, slots, average: rivalTotals.ppm }
  }, [presentation, view, chartShow, rivalScope, smoothOn, lineOn, rivalTotals])

  // -------------------------------------------------------------------------
  // Zmiany stanu
  // -------------------------------------------------------------------------

  function change(patch: Partial<AgeUi>, push = false) {
    onChange(patch, push)
  }

  function changeSort(key: AgeSortKey) {
    const firstDir: SortDir = key === 'date' ? defaultDir : FIRST_DIR[key] ?? 'desc'
    const nextDir: SortDir = sortKey !== key ? firstDir : sortDir === 'desc' ? 'asc' : 'desc'
    if (key === sortKey && nextDir === sortDir) return
    const show = fixedKeys.includes(key) && phoneVariable !== defaultVariable ? phoneVariable : null
    if (key === defaultSort && nextDir === defaultDir) change({ sort: null, dir: 'desc', show })
    else change({ sort: key, dir: nextDir, show })
  }
  const headSort = (key: string) => changeSort(key as AgeSortKey)

  function toggleGroup(key: string) {
    if (focus?.group === key && openGroups.has(key)) setFocus(null)
    setOpenGroups((previous) => {
      const next = new Set(previous)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function openFromChart(key: string) {
    setOpenGroups((previous) => new Set(previous).add(key))
    change({ as: 'table' }, true)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.querySelector(`[data-group="${key}"]`)?.scrollIntoView({ block: 'center' })
    }))
  }

  // Słupek, odcinek albo linia Wg wieku — cały przedział; pole mapy — przedział tylko z meczami tego pola.
  function openBin(key: string) {
    setFocus(null)
    openFromChart(key)
  }

  function openFromMap(rowId: string, columnId: string, kind: MapFocus['kind']) {
    const key = `ages-${rowId}`
    const bucket = EXPERIENCE_BUCKETS.find((item) => item.key === columnId)
    const label = kind === 'decade' ? `dekada ${columnId}–${Number(columnId) + 9}` : `doświadczenie ${bucket?.label ?? columnId} występów na zawodnika`
    setFocus({ group: key, kind, id: columnId, label })
    openFromChart(key)
  }

  // Polska a rywale: punkt, kropka, słupek albo wiersz wykresu — lista tylko z tymi meczami.
  function focusList(next: ListFocus) {
    setListFocus(next)
    change({ as: 'table' }, true)
  }

  function focusGap(id: string) {
    const bucket = GAP_BUCKETS.find((item) => item.key === id)
    if (bucket) focusList({ kind: 'gap', id, label: bucket.label.toLowerCase() })
  }

  function focusTest(target: MapFocus, entry: AgeEntry): boolean {
    if (target.kind === 'decade') return decadeStartForYear(entry.match.year) === Number(target.id)
    const experience = experiences?.get(entry.match.idx)
    return experience ? experienceBucketOf(experience.total).key === target.id : false
  }

  const headColumns = (columns: readonly Column[]): KvHeadColumn[] =>
    columns.map((column) => ({ ...column, sortable: (sortKeys as readonly string[]).includes(column.key), filters: 'applied' }))

  function phoneHead(key: AgeSortKey, width: string, columns: readonly Column[]): KvHeadColumn {
    const column = columns.find((item) => item.key === key)
    return {
      key,
      label: view === 'ages' && key === 'xi' ? 'Śr. wiek' : view === 'rivals' && column ? column.label : PHONE_LABELS[key] ?? column?.label ?? SORT_LABELS[key],
      title: column?.title ?? SORT_LABELS[key],
      width,
      tone: column?.tone,
      sortable: sortKeys.includes(key),
      filters: 'applied',
    }
  }

  // -------------------------------------------------------------------------
  // Wiersz meczu
  // -------------------------------------------------------------------------

  function matchValue(entry: AgeEntry, key: AgeSortKey): ReactNode {
    const { age } = entry
    switch (key) {
      case 'subsAge': return <AverageValue days={age.subsAvg} title={subsTitle(age)} empty={age.subsUsed ? 'Zmiennicy bez daty urodzenia w danych' : 'Bez zmian — cały mecz w 1. składzie'} />
      case 'youngest': return <PersonValue aged={age.youngest} what="Najmłodszy na boisku" />
      case 'oldest': return <PersonValue aged={age.oldest} what="Najstarszy na boisku" />
      case 'rivalAge':
        return <AverageValue days={age.rival} title={`Średni wiek 1. składu rywala (${opponentOf(entry.match)}): ${yearsText(age.rival)}`} empty="Brak pełnego 1. składu rywala z datami urodzenia w danych" />
      case 'gap':
        return age.gap === null
          ? <span className="text-[var(--kv-text-subtle)]" data-tooltip="Brak średniego wieku jednej z jedenastek w danych">–</span>
          : <span data-tooltip={`${gapSentence(age.gap)}: ${yearsText(age.xi)} wobec ${yearsText(age.rival)} (${opponentOf(entry.match)})`}>{formatGap(age.gap)}</span>
      case 'scorersAge': {
        const days = scorersAverage(age)
        return <AverageValue days={days} title={`Strzelcy: ${age.goals.map((item) => `${shortDisplayName(item.aged.person)} ${item.goal.minute !== null ? formatGoalMinute(item.goal) : ''} (${formatAge(item.aged.age)})`).join(', ')}`} empty="Bez gola Polaka" />
      }
      default: return <AverageValue days={age.xi} title={xiTitle(age)} empty="Brak pełnego 1. składu z datami urodzenia w danych" />
    }
  }

  function renderMatchRow(entry: AgeEntry, index: number, kind: RowKind, place: string, nested: boolean) {
    const { match } = entry
    const openKey = `${place}:${match.idx}`
    const isOpen = openMatch === openKey
    const toggle = () => setOpenMatch((current) => (current === openKey ? null : openKey))
    const grid = rowGrid(kind)
    let phone: ReactNode = null
    let cells: ReactNode = null
    switch (kind.kind) {
      case 'all':
        cells = (
          <>
            <ValueCells columns={ALL_AGE_COLUMNS} activeKey={sortKey} values={ALL_AGE_COLUMNS.map((column) => matchValue(entry, column.key))} className="max-md:hidden" />
            <ValueCells columns={ALL_PITCH_COLUMNS} activeKey={sortKey} values={ALL_PITCH_COLUMNS.map((column) => matchValue(entry, column.key))} className="max-md:hidden" />
          </>
        )
        phone = matchValue(entry, phoneVariable)
        break
      case 'rival':
        cells = (
          <>
            <ValueCells columns={RIVAL_AGE_COLUMNS} activeKey={sortKey} values={RIVAL_AGE_COLUMNS.map((column) => matchValue(entry, column.key))} className="max-md:hidden" />
            <ValueCells columns={RIVAL_GAP_COLUMNS} activeKey={sortKey} values={[matchValue(entry, 'gap')]} className="max-md:hidden" />
          </>
        )
        phone = matchValue(entry, phoneVariable)
        break
      case 'period':
        cells = (
          <>
            <ValueCells columns={GROUP_AGE_COLUMNS} activeKey="" values={GROUP_AGE_COLUMNS.map((column) => matchValue(entry, column.key))} className="max-md:hidden" />
            <span className="max-md:hidden" aria-hidden />
          </>
        )
        phone = matchValue(entry, phoneVariable === 'subsAge' || phoneVariable === 'scorersAge' ? phoneVariable : 'xi')
        break
      case 'results': {
        const side = match.polandSide
        const scored = goalsOfSide(match, side)
        const conceded = goalsOfSide(match, otherSide(side))
        const pointsCell = <span data-tooltip="Punkty Polski w meczu (3 za zwycięstwo, 1 za remis; karne = remis)">{pointsOf(entry)}</span>
        cells = (
          <>
            <ValueCells columns={PPM_COLUMNS} activeKey="" values={[pointsCell]} className="max-md:hidden" />
            <ValueCells columns={GOAL_COLUMNS} activeKey="" values={[scored, conceded]} className="max-md:hidden" />
            <ValueCells columns={AGES_VALUE_COLUMNS} activeKey="" values={[matchValue(entry, 'xi')]} className="max-md:hidden" />
          </>
        )
        // Telefon: to, co pokazuje kolumna zmienna przedziałów (bramki, średni wiek albo punkty).
        phone = phoneVariable === 'scored' ? scored : phoneVariable === 'conceded' ? conceded : phoneVariable === 'xi' ? matchValue(entry, 'xi') : pointsCell
        break
      }
      case 'record': {
        const value = hitValue(kind.def, kind.hit)
        cells = (
          <span className="min-w-0 truncate text-[14px] max-md:hidden" data-tooltip={value.detail || undefined}>
            <span className="text-[16px] font-bold tabular-nums text-[var(--kv-text)]">{value.text}</span>
            {value.detail ? <span className="text-[var(--kv-text-muted)]"> · {value.detail}</span> : null}
          </span>
        )
        phone = <span className="text-[13px] font-bold" data-tooltip={`${value.text}${value.detail ? ` — ${value.detail}` : ''}`}>{value.phone}</span>
        break
      }
    }
    return (
      <Fragment key={openKey}>
        <div
          role="button"
          tabIndex={0}
          aria-expanded={isOpen}
          aria-label={`${match.homeTeamName} – ${match.awayTeamName}, ${formatDate(match.date)}: ${isOpen ? 'zwiń' : 'rozwiń'} wiek zawodników`}
          onClick={toggle}
          onKeyDown={keyboardToggle(toggle)}
          className={`${ROW_BASE} cursor-pointer pl-1 ${nested ? 'md:pl-7' : 'md:pl-2'} ${kvGroupRowClass(isOpen)}`}
          style={grid.style}
          {...kvDecadeAttr(decadesOn && !isOpen, decadeOfYear(match.year))}
        >
          <MatchLeadCells match={match} index={index} number={entry.number} expandable open={isOpen} />
          {cells}
          <span className="flex items-center justify-center text-center text-[16px] font-semibold tabular-nums md:hidden">{phone}</span>
        </div>
        {isOpen ? <MatchAgeDetails entry={entry} href={matchHref(match)} nested={nested} /> : null}
      </Fragment>
    )
  }

  // -------------------------------------------------------------------------
  // Tabele
  // -------------------------------------------------------------------------

  function mobileSort() {
    if (sortKeys.length === 0) return null
    const options: KvMobileSortOption<AgeSortKey>[] = sortKeys.map((key) => ({
      key,
      label: key === 'date' ? FIRST_LABELS[view] : view === 'ages' && key === 'xi' ? 'Średni wiek (1. składu)' : view === 'rivals' && key === 'xi' ? 'Polska (średni wiek 1. składu)' : SORT_LABELS[key],
      order: key === 'date' ? FIRST_ORDER[view] : undefined,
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

  function renderList(kind: 'all' | 'rival') {
    const rival = kind === 'rival'
    const visible = listEntries.slice(0, visibleCount)
    const grid = rowGrid({ kind })
    const columns = rival ? [...RIVAL_AGE_COLUMNS, ...RIVAL_GAP_COLUMNS] : [...ALL_AGE_COLUMNS, ...ALL_PITCH_COLUMNS]
    const header = (
      <>
        <span className="max-md:hidden" />
        <KvHeadGroup columns={[{ key: 'date', label: 'Data', title: 'Data meczu' }]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="justify-self-start" />
        <span className="@container min-w-0 self-end pb-0.5" {...infoTooltip(rival ? `Mecze z wiekiem obu 1. składów (${XI_NOTE})` : 'Mecze rozegrane (bez walkowerów)', undefined, null)}>
          <KvHeadCount count={listEntries.length} words={MATCH_WORDS} className="hidden truncate text-[12px] @min-[3.75rem]:block" />
          <span className="block truncate text-[12px] font-semibold text-[var(--kv-text-muted)] @min-[3.75rem]:hidden">{formatNumber(listEntries.length)}</span>
        </span>
        <KvHeadGroup columns={[{ key: 'score', label: 'Wynik', title: 'Wynik meczu (ramka: zielona — zwycięstwo Polski, czerwona — porażka)', sortable: false }]} activeKey={sortKey} dir={sortDir} onSort={headSort} />
        {rival ? (
          <>
            <KvHeadGroup label="Średni wiek 1. składu" columns={headColumns(RIVAL_AGE_COLUMNS)} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
            <KvHeadGroup columns={headColumns(RIVAL_GAP_COLUMNS)} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
          </>
        ) : (
          <>
            <KvHeadGroup label="Średni wiek" columns={headColumns(ALL_AGE_COLUMNS)} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
            <KvHeadGroup label="Na boisku" columns={headColumns(ALL_PITCH_COLUMNS)} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
          </>
        )}
        <KvHeadGroup columns={[phoneHead(phoneVariable, MOBILE_WIDE_COL, columns)]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="md:hidden" sortHint />
      </>
    )
    // Polska a rywale z kliknięcia wykresu — pasek nad meczami z przyciskiem powrotu do całej listy.
    const focusBar = rival && listFocus ? (
      <div key="focus" className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--kv-row-border)] py-2 pl-3 pr-2 text-[14px] md:pl-4" style={{ backgroundColor: 'var(--kv-row-bg)' }}>
        <span className="text-[var(--kv-text-muted)]">
          Z wykresu: <span className="font-semibold text-[var(--kv-text)]">{listFocus.label}</span> — {matchesText(listEntries.length)} z {formatNumber(rivalScope.length)}
        </span>
        <button type="button" onClick={() => setListFocus(null)} className="kv-chip rounded-md px-2 py-0.5 text-[13px] font-semibold">
          Pokaż wszystkie
        </button>
      </div>
    ) : null
    return (
      <>
        {mobileSort()}
        {decadeLegend}
        <MatchTable
          gridStyle={grid.style}
          minRem={grid.minRem}
          header={header}
          rows={[focusBar, ...visible.map((entry, index) => renderMatchRow(entry, index, { kind }, rival ? 'rivals' : 'list', false))]}
          remaining={listEntries.length - visible.length}
          onMore={() => setPage({ key: resetKey, count: visibleCount + KV_PAGE_SIZE })}
        />
      </>
    )
  }

  function renderRecords() {
    const valueTitle = 'Wartość rekordu: średni wiek 1. składu (Polski albo rywala), różnica wieku w składzie albo między składami (lata), wiek zawodnika w dniu meczu (lata i dni)'
    const header = (
      <>
        <KvHeadGroup columns={[{ key: 'record', label: 'Rekord', title: 'Rekordy wieku z listy meczów (te same filtry i szukaj) w stałej kolejności; rozwinięcie — mecze najbliżej rekordu (osoba raz)', sortable: false, filters: 'applied' }]} activeKey={null} dir="desc" onSort={headSort} className="justify-self-start" />
        <KvHeadGroup columns={[{ key: 'value', label: 'Wartość', title: valueTitle, width: '8.5rem', sortable: false }]} activeKey={null} dir="desc" onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={[{ key: 'match', label: 'Mecz', title: 'Mecz z rekordem — przy kilku z tą samą wartością najnowszy; „+2” — tyle samo jeszcze w innych meczach', sortable: false }]} activeKey={null} dir="desc" onSort={headSort} className="justify-self-start max-md:hidden" />
        <KvHeadGroup columns={[{ key: 'value', label: 'Wartość', title: valueTitle, width: MOBILE_BALANCE_COL, sortable: false }]} activeKey={null} dir="desc" onSort={headSort} className="md:hidden" />
      </>
    )
    const rows = recordRows.map((row) => {
      const { def, hits } = row
      const key = `records-${def.key}`
      const holder = hits[0]
      const expandable = hits.length > 0
      const isOpen = expandable && openGroups.has(key)
      const toggle = () => toggleGroup(key)
      const value = holder ? hitValue(def, holder) : null
      const match = holder?.entry.match ?? null
      const more = row.ties - 1
      const moreTitle = more > 0
        ? `Tyle samo także: ${hits.slice(1, row.ties).slice(0, 8).map((hit) => `${hit.aged ? `${shortDisplayName(hit.aged.person)}, ` : ''}${matchTooltip(hit.entry.match)}`).join('; ')}`
        : undefined
      return (
        <Fragment key={key}>
          <div
            role={expandable ? 'button' : undefined}
            tabIndex={expandable ? 0 : undefined}
            aria-expanded={expandable ? isOpen : undefined}
            onClick={expandable ? toggle : undefined}
            onKeyDown={expandable ? keyboardToggle(toggle) : undefined}
            className={`${ROW_BASE} pl-1 md:pl-2 ${expandable ? 'cursor-pointer' : ''} ${kvGroupRowClass(isOpen)}`}
            style={RECORD_GRID}
            data-group={key}
            {...kvDecadeAttr(decadesOn && !isOpen, match ? decadeOfYear(match.year) : null)}
          >
            <span className="min-w-0 pl-1 leading-tight">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-[16px] font-bold" {...infoTooltip(def.title, undefined, null)}>{def.label}</span>
                {expandable ? <KvExpandChevron open={isOpen} /> : null}
              </span>
              {match && value ? (
                <span className="block truncate text-[12px] text-[var(--kv-text-muted)] md:hidden">
                  {isTeamRecord(def.key) ? '' : `${value.detail}, `}{opponentOf(match)}, {match.year}{more > 0 ? ` (+${more})` : ''}
                </span>
              ) : null}
            </span>
            <span className="flex justify-center whitespace-nowrap text-[18px] font-bold tabular-nums">
              {value ? <><span className="max-md:hidden">{value.text}</span><span className="text-[15px] md:hidden">{value.phone}</span></> : DASH}
            </span>
            <span className="flex min-w-0 items-center gap-2 max-md:hidden">
              {match && value ? (
                <>
                  <span className="kv-chip inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(match.date)}</span>
                  <span className="min-w-0 truncate text-[15px]" data-tooltip={`${matchTooltip(match)}${value.detail ? ` — ${value.detail}` : ''}`}>
                    {isTeamRecord(def.key) ? <span className="font-semibold">{match.homeTeamName} – {match.awayTeamName}</span> : <span className="font-semibold">{value.detail}</span>}
                    <span className="text-[var(--kv-text-muted)]"> · {isTeamRecord(def.key) ? value.detail : `${match.homeTeamName} – ${match.awayTeamName}`}</span>
                  </span>
                  {more > 0 ? <span className="shrink-0 text-[13px] font-semibold text-[var(--kv-text-muted)]" data-tooltip={moreTitle}>+{more}</span> : null}
                </>
              ) : (
                <span className="min-w-0 truncate text-[14px] text-[var(--kv-text-subtle)]">Brak takiego meczu w zakresie filtrów</span>
              )}
            </span>
          </div>
          {isOpen ? hits.map((hit, index) => renderMatchRow(hit.entry, index, { kind: 'record', hit, def }, `${key}-${index}`, true)) : null}
        </Fragment>
      )
    })
    return (
      <>
        {decadeLegend}
        <MatchTable gridStyle={RECORD_GRID} minRem={RECORD_MIN_REM} header={header} rows={rows} />
      </>
    )
  }

  function renderGroups() {
    const ages = view === 'ages'
    const first = ages
      ? { label: 'Wiek', title: `Średni wiek 1. składu w dniu meczu — przedziały po roku, końce razem (${XI_NOTE}); rozwinięcie — mecze z przedziału. Kolejność stała: ▲ od najmłodszych, ▼ od najstarszych` }
      : view === 'year' ? { label: 'Rok', title: 'Rok rozegrania meczów' } : { label: 'Dekada', title: 'Dekada rozegrania meczów (1921–1930, 1931–1940…)' }
    const sections: ReadonlyArray<{ label?: string; columns: Column[] }> = ages
      ? [
        { columns: AGES_COUNT_COLUMNS },
        { columns: COMPETITIVE_COLUMNS },
        { label: 'Bilans', columns: BALANCE_COLUMNS },
        { columns: PPM_COLUMNS },
        { label: 'Bramki', columns: GOAL_COLUMNS },
        { columns: AGES_VALUE_COLUMNS },
      ]
      : [
        { columns: GROUP_COUNT_COLUMNS },
        { label: 'Średni wiek', columns: GROUP_AGE_COLUMNS },
        { label: '1. skład', columns: GROUP_RANGE_COLUMNS },
      ]
    const grid = ages ? AGES_GRID : PERIOD_GRID
    const nested: RowKind = ages ? { kind: 'results' } : { kind: 'period' }
    const all = sections.flatMap((section) => section.columns)
    const variableActive = sortKey === phoneVariable
    const variableTone = phoneVariable === 'wins' ? 'win' : phoneVariable === 'draws' ? 'draw' : phoneVariable === 'losses' ? 'loss' : undefined
    const header = (
      <>
        <KvHeadGroup columns={[{ key: 'date', ...first, filters: 'applied' }]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="justify-self-start" />
        {sections.map((section, index) => (
          <KvHeadGroup key={index} label={section.label} columns={headColumns(section.columns)} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        ))}
        <KvHeadGroup columns={[phoneHead('matches', MOBILE_COL, all), phoneHead(phoneVariable, MOBILE_BALANCE_COL, all)]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="md:hidden" sortHint />
      </>
    )
    const rows = groups.map((group) => {
      const empty = group.entries.length === 0
      const isOpen = !empty && openGroups.has(group.key)
      const toggle = () => toggleGroup(group.key)
      // Przedział otwarty z pola mapy — tylko mecze tego pola (dekada albo doświadczenie), z przyciskiem „Pokaż wszystkie”.
      const focused = isOpen && focus?.group === group.key ? focus : null
      const shown = focused ? group.entries.filter((entry) => focusTest(focused, entry)) : group.entries
      return (
        <Fragment key={group.key}>
          <div
            role={empty ? undefined : 'button'}
            tabIndex={empty ? undefined : 0}
            aria-expanded={empty ? undefined : isOpen}
            onClick={empty ? undefined : toggle}
            onKeyDown={empty ? undefined : keyboardToggle(toggle)}
            className={`${empty ? `${ROW_BASE} pl-1 md:pl-2` : GROUP_ROW_CLASS} ${kvGroupRowClass(isOpen)}`}
            style={grid}
            data-group={group.key}
            {...kvDecadeAttr(decadesOn && !ages && !isOpen, ages ? null : decadeOfYear(Number(group.id)))}
          >
            <span className="flex min-w-0 items-center gap-1.5 whitespace-nowrap pl-1 text-[17px] font-bold tabular-nums">
              <span className="min-w-0 truncate" data-tooltip={group.title}>{group.label}</span>
              {empty ? null : <KvExpandChevron open={isOpen} />}
            </span>
            {sections.map((section, index) => (
              <ValueCells key={index} columns={section.columns} activeKey={sortKey} values={section.columns.map((column) => groupCell(group, column.key))} className="max-md:hidden" />
            ))}
            <div className="flex md:hidden">
              <span className={`shrink-0 text-center text-[16px] tabular-nums ${sortKey === 'matches' ? 'font-bold' : 'font-semibold'} ${toneClass(undefined, sortKey === 'matches')}`} style={{ width: MOBILE_COL }}>
                {groupCell(group, 'matches')}
              </span>
              <KvDivider className="h-5 self-center" />
              <span className={`shrink-0 text-center text-[16px] tabular-nums ${variableActive ? 'font-bold' : 'font-semibold'} ${toneClass(variableTone, variableActive)}`} style={{ width: MOBILE_BALANCE_COL }}>
                {groupCell(group, phoneVariable)}
              </span>
            </div>
          </div>
          {focused ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--kv-row-border)] py-2 pl-3 pr-2 text-[14px] md:pl-10" style={{ backgroundColor: 'var(--kv-row-bg)' }}>
              <span className="text-[var(--kv-text-muted)]">
                Z mapy: <span className="font-semibold text-[var(--kv-text)]">{focused.label}</span> — {matchesText(shown.length)} z {formatNumber(group.entries.length)} w tym przedziale wieku
              </span>
              <button type="button" onClick={() => setFocus(null)} className="kv-chip rounded-md px-2 py-0.5 text-[13px] font-semibold">
                Pokaż wszystkie
              </button>
            </div>
          ) : null}
          {isOpen ? [...shown].sort((a, b) => dateValue(b.match) - dateValue(a.match)).map((entry, index) => renderMatchRow(entry, index, nested, group.key, true)) : null}
        </Fragment>
      )
    })
    return (
      <>
        {mobileSort()}
        {decadeLegend}
        <MatchTable gridStyle={grid} minRem={ages ? AGES_MIN_REM : PERIOD_MIN_REM} header={header} rows={rows} />
      </>
    )
  }

  function renderAgesChart() {
    if (!agesChart) return null
    if (agesChart.kind === 'split') {
      return <ResultSplitChart title="Wyniki Polski według średniego wieku 1. składu (lata)" rows={agesChart.rows} onSelect={(id) => openBin(`ages-${id}`)} />
    }
    if (agesChart.kind === 'rolling') {
      const { size } = agesChart
      const of = size >= 100 && size < 200 ? 'ze' : 'z'
      // Oś x — średni wiek 1. składu w latach (od pierwszego miejsca linii); w dymku zakres wieku składów okna.
      const describe = (window: MovingWindow) => [
        window.from === window.to
          ? `Składy ze średnim wiekiem ${years1(window.from)} l.`
          : `Składy ze średnim wiekiem ${years1(window.from)}–${years1(window.to)} l.`,
        `${formatPerMatch(window.mean)} pkt na mecz — średnia ${of} ${matchesText(window.count)}`,
        window.margin > 0 ? `Zakres niepewności: ${formatPerMatch(Math.max(0, window.mean - window.margin))}–${formatPerMatch(Math.min(3, window.mean + window.margin))}` : 'Jeden mecz — bez zakresu niepewności',
      ]
      const title = `Punkty na mecz według średniego wieku 1. składu (lata)${LINE_TITLE_SUFFIX}`
      return (
        <MovingAverageChart
          title={title}
          legend={{ line: `Średnia ${of} ${matchesText(size)} o najbliższym wieku 1. składu`, band: 'Zakres niepewności' }}
          windows={agesChart.windows}
          average={agesChart.average}
          yMax={3}
          yStep={0.5}
          xStep={1}
          xFromData
          xCaption="Średni wiek 1. składu w dniu meczu (lata)"
          color={SINGLE_COLOR}
          describe={describe}
          touchWord="linii"
          selectWhat="mecze z tego przedziału wieku"
          onSelect={(window) => openBin(`ages-${ageBucketOf(window.x * DAYS_PER_YEAR).key}`)}
          ariaLabel={title}
        />
      )
    }
    if (agesChart.kind === 'map') {
      const { cells, map } = agesChart
      const decadesMap = map === 'decade'
      const title = decadesMap
        ? 'Wiek a dekada — punkty na mecz według średniego wieku 1. składu w kolejnych dekadach'
        : 'Wiek a doświadczenie — punkty na mecz według średniego wieku i doświadczenia 1. składu'
      return (
        <AgeMapChart
          title={title}
          corner="Średni wiek 1. składu"
          caption={decadesMap ? 'Dekada' : 'Doświadczenie — występy w kadrze przed meczem, średnio na zawodnika 1. składu'}
          rows={agesChart.rows}
          columns={agesChart.columns}
          cellOf={(row, column) => cells.get(cellKey(row, column))}
          where={(column) => (decadesMap ? `dekada ${column.label}` : `doświadczenie ${column.label} występów na zawodnika`)}
          note={decadesMap ? MAP_NOTE : `${MAP_NOTE} Doświadczenie liczone ze wszystkich meczów reprezentacji, bez filtrów (jak w zakładce Skład).`}
          onSelect={(row, column) => openFromMap(row, column, map)}
        />
      )
    }
    const title = 'Punkty na mecz według średniego wieku 1. składu (lata)'
    return (
      <CardsBarsChart
        title={title}
        mode="total"
        slots={agesChart.slots}
        series={[{ label: 'Punkty na mecz', color: SINGLE_COLOR }]}
        decimals={2}
        average={agesChart.average}
        time={false}
        // Oś 0–3 jak w formie Linia (przy zmianie formy nie skacze).
        axis={PPM_AXIS}
        touchWord="przedziału"
        selectWhat="mecze z tego przedziału"
        onSelect={(id) => openBin(`ages-${id}`)}
        ariaLabel={title}
      />
    )
  }

  function renderRivalsChart() {
    if (!rivalChart) return null
    if (rivalChart.kind === 'rolling') {
      const { size } = rivalChart
      const of = size >= 100 && size < 200 ? 'ze' : 'z'
      const signed = (value: number) => (value > 0 ? `+${formatNumber(value)}` : value < 0 ? `−${formatNumber(-value)}` : '0')
      // Oś x — różnica w latach (+ Polska starsza); w dymku zakres różnic w oknie.
      const describe = (window: MovingWindow) => [
        window.from === window.to
          ? `Mecze z różnicą wieku ${formatGap(window.from * DAYS_PER_YEAR)} roku`
          : `Mecze z różnicą wieku od ${formatGap(window.from * DAYS_PER_YEAR)} do ${formatGap(window.to * DAYS_PER_YEAR)} roku`,
        `${formatPerMatch(window.mean)} pkt na mecz — średnia ${of} ${matchesText(window.count)}`,
        window.margin > 0 ? `Zakres niepewności: ${formatPerMatch(Math.max(0, window.mean - window.margin))}–${formatPerMatch(Math.min(3, window.mean + window.margin))}` : 'Jeden mecz — bez zakresu niepewności',
      ]
      const title = `Punkty na mecz według różnicy wieku 1. składów (Polska wobec rywala)${LINE_TITLE_SUFFIX}`
      return (
        <MovingAverageChart
          title={title}
          legend={{ line: `Średnia ${of} ${matchesText(size)} o najbliższej różnicy wieku`, band: 'Zakres niepewności' }}
          windows={rivalChart.windows}
          average={rivalChart.average}
          yMax={3}
          yStep={0.5}
          xStep={1}
          xFromData
          xCaption="Różnica średniego wieku 1. składów w latach: z lewej Polska młodsza, z prawej starsza"
          xFormat={signed}
          color={SINGLE_COLOR}
          describe={describe}
          touchWord="linii"
          selectWhat="mecze z tego przedziału różnicy"
          onSelect={(window) => focusGap(gapBucketOf(window.x * DAYS_PER_YEAR).key)}
          ariaLabel={title}
        />
      )
    }
    if (rivalChart.kind === 'split') {
      return <ResultSplitChart title="Wyniki Polski według różnicy wieku 1. składów (Polska wobec rywala)" rows={rivalChart.rows} onSelect={focusGap} />
    }
    if (rivalChart.kind === 'bars') {
      const title = 'Punkty na mecz według różnicy wieku 1. składów (Polska wobec rywala)'
      return (
        <CardsBarsChart
          title={title}
          mode="total"
          slots={rivalChart.slots}
          series={[{ label: 'Punkty na mecz', color: SINGLE_COLOR }]}
          decimals={2}
          average={rivalChart.average}
          time={false}
          axis={PPM_AXIS}
          touchWord="przedziału"
          selectWhat="te mecze na liście"
          onSelect={focusGap}
          ariaLabel={title}
        />
      )
    }
    const { decade } = rivalChart
    const title = decade
      ? 'Średni wiek 1. składu — Polska i rywale w kolejnych dekadach (kreska — różnica)'
      : `Średni wiek 1. składu — Polska i rywale w kolejnych latach${smoothOn ? SMOOTH_TITLE_SUFFIX : ''}`
    return (
      <CardsBarsChart
        title={title}
        mode={decade ? 'dots' : 'lines'}
        slots={rivalChart.slots}
        series={decade ? RIVAL_DOT_SERIES : RIVAL_LINE_SERIES}
        decimals={decade ? 0 : 1}
        time={!decade}
        marks={marks}
        scaleMin={rivalChart.scaleMin}
        scaleMax={rivalChart.scaleMax}
        touchWord={decade ? 'dekady' : 'roku'}
        selectWhat={decade ? 'mecze z tej dekady' : 'mecze z tego roku'}
        onSelect={(id) => focusList(decade ? { kind: 'decade', id, label: `dekada ${id}–${Number(id) + 9}` } : { kind: 'year', id, label: `rok ${id}` })}
        ariaLabel={title}
      />
    )
  }

  function renderChart() {
    if (view === 'ages') return renderAgesChart()
    if (view === 'rivals') return renderRivalsChart()
    if (!chartData) return null
    const scorers = chartShow === 'scorers'
    const title = `${scorers ? 'Wiek strzelców — średnio w dniu meczu, od najmłodszego do najstarszego' : 'Wiek składu — 1. skład (od najmłodszego do najstarszego składu) i zmiennicy'}${smoothOn ? SMOOTH_TITLE_SUFFIX : ''}`
    return (
      <CardsBarsChart
        title={title}
        mode="dots"
        slots={chartData.slots}
        series={chartData.series}
        decimals={0}
        time={view === 'year'}
        marks={marks}
        scaleMin={chartData.scaleMin}
        scaleMax={chartData.scaleMax}
        touchWord={view === 'year' ? 'roku' : 'dekady'}
        selectWhat={view === 'year' ? 'mecze z tego roku' : 'mecze z tej dekady'}
        onSelect={(id) => openFromChart(`${view}-${id}`)}
        ariaLabel={title}
      />
    )
  }

  function renderBody() {
    if (error) return <KvPanelMessage>{`Nie udało się wczytać składów i dat urodzenia (${error}). Odśwież stronę.`}</KvPanelMessage>
    if (pending || !births) return <KvPanelMessage>Wczytywanie składów i dat urodzenia…</KvPanelMessage>
    if (scope.length === 0) return <KvPanelMessage>Brak meczów pasujących do filtrów.</KvPanelMessage>
    if (view === 'rivals' && rivalScope.length === 0) return <KvPanelMessage>Brak meczów pasujących do filtrów.</KvPanelMessage>
    if (presentation === 'chart') return renderChart()
    if (view === 'none') return renderList('all')
    if (view === 'rivals') return renderList('rival')
    if (view === 'records') return renderRecords()
    return renderGroups()
  }

  // -------------------------------------------------------------------------
  // Paski
  // -------------------------------------------------------------------------

  const viewBar = (
    <KvViewBar<AgeView>
      ariaLabel="Pokaż — wiek"
      active={view}
      onChange={(next) => {
        if (next === view) return
        setFocus(null)
        setListFocus(null)
        change({ view: next, as: 'table', cshow: null, sort: null, dir: 'desc', show: null })
      }}
      options={VIEW_OPTIONS}
      presentation={presentationAvailable ? (
        <KvPresentationSwitch
          active={presentation}
          options={[{ key: 'chart', title: chartTitleOf(view), desktopOnly: view === 'year' }]}
          onChange={(next) => {
            if (next === 'chart') setListFocus(null)
            change(next === 'chart' ? { as: 'chart', cshow: null, smooth: false, line: false } : { as: 'table' })
          }}
        />
      ) : undefined}
    />
  )
  const chartBar = presentation === 'chart' ? (
    <KvViewBar<AgeChartShow>
      label="Na wykresie"
      ariaLabel="Na wykresie — co pokazać"
      active={chartShow}
      onChange={(next) => {
        if (next !== chartShow) change({ cshow: next })
      }}
      options={isChartView(view) ? CHART_OPTIONS[view].filter((option) => chartAllowed(option.key)) : []}
      forms={lineAvailable ? {
        options: LINE_FORMS[chartShow] ?? [],
        active: lineOn ? 'line' : 'bars',
        onChange: (next) => change({ line: (next as ChartForm) === 'line' }),
      } : undefined}
      toggles={smoothAvailable ? [{
        key: 'smooth',
        label: SMOOTH_LABEL,
        title: smoothToggleTitle(chartShow === 'scorers' ? SMOOTH_WHAT.scorers : chartShow === 'rYears' ? SMOOTH_WHAT.rivals : SMOOTH_WHAT.xi),
        active: state.smooth,
        onToggle: () => change({ smooth: !state.smooth }),
      }] : undefined}
    />
  ) : null

  const label = [VIEW_LABELS[view], kvPresentationLabel(presentation)].filter(Boolean).join(' · ')

  return {
    stats,
    label,
    isDefault: view === 'none' && presentation === 'table',
    decadesReason,
    decadesMeaning,
    content: active ? (
      <>
        {viewBar}
        {chartBar}
        {renderBody()}
      </>
    ) : null,
  }
}
