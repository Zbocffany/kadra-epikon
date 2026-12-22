'use client'

// Mecze → Skład (2026-12-22, propozycja zaakceptowana przez użytkownika; uwagi testerów: „liczba zmian w meczu”,
// „stabilność składu wg lat i mecze jeden po drugim z najmniejszą i największą liczbą zmian”, „wykres debiuty na mecz wg
// lat”): skład Polski w meczach, liczony w przeglądarce z przebiegów — zbiór „podsumowanie meczu” w formacie 5 (migracja
// 100; lib/public/matches/squad.ts). Moduł zakładki karty Mecze (PublicMatchesV2), zbudowany jak Kartki
// (MatchCardsTab): stan w adresie (`parseSquadUi` / `writeSquadUi` — te same nazwy parametrów), pasek „Pokaż”, belki,
// tabele, ramka i wykresy. Filtry, szukaj i układ karty — PublicMatchesV2.
//
// Nazwy jak u Trenerów: „Zmiany” = zmiany w trakcie meczu, „Rotacja składu” = zmiany w 1. składzie z meczu na mecz.
// Rotacja względem poprzedniego meczu w łańcuchu filtrów rodzaju meczu (Rozgrywki, Etap) — decyzja użytkownika
// 2026-12-22 („trzon składu krystalizuje się w meczach o stawkę”); pozostałe filtry tylko ukrywają wiersze (`chain`
// z PublicMatchesV2). Debiutanci — pierwszy mecz na boisku, bez filtrów.
//
// Widoki (pasek „Pokaż”, spójnie z Golami i Kartkami; bez Dom / wyjazd — decyzja użytkownika 2026-12-22: zmiany i rotacja
// prawie nie zależą od miejsca meczu, różnice robi udział meczów towarzyskich):
// - Wszystkie — mecz · Formacja · Zmiany w meczu: Polska · Rywal · Rotacja · Debiutanci (nazwiska w dymkach);
//   rozwinięcie — 1. skład linia po linii (kapitan, debiutanci), zmiany Polski po kolei, minuty zmian rywala, kto doszedł
//   do składu i kto wypadł. Wykres — Mecze wg liczby zmian (Polska w górę, rywal w dół).
// - Rekordy — jak w Kartkach (liczone z bieżącej listy; rozwinięcie — mecze najbliżej rekordu); rotacja — liczba meczów
//   z całym nowym i z tym samym składem (bez takiego meczu — najbliższy wynik) i najdłuższa seria tym samym składem
//   (uwagi użytkownika 2026-12-22: „11” i „0” jako wartości rekordu nic nie mówiły).
// - Wg minut — zmiany Polski i rywali w przedziałach po 15 minut, przerwa (46. minuta) osobno.
// - Wg lat / Wg dekad / Wg rozgrywek — Mecze · Zawodnicy · Formacja (najczęstsza) · Zmiany na mecz ·
//   Rotacja (średnio) · Debiutanci (razem, na mecz); rozwinięcie — mecze (lata, dekady, rozgrywki: na górze skrót
//   „Jedenastka →” do Mecze → Jedenastka tej grupy). Wykres Wg lat / Wg dekad — belka „Na wykresie”: Zmiany na mecz
//   (słupki nałożone) · Rotacja składu · Debiutanci na mecz (słupki i średnia).
// Kolory wykresów Polska / rywal — jak w Golach: zieleń i czerwień (rywal nałożony — bladoczerwony z kreską; uwaga
// użytkownika 2026-12-22: szarość na zieleni przy prawie równych liczbach dawała wyblakły słupek).
// - Formacje — formacja 1. składu: Mecze · % meczów · Z R P · Pkt/mecz · Bramki · Ostatnio. Wykres — Z / R / P (100%).
// Nowy widok zaczyna się od tabeli (zasada serwisu); wykres tylko z ikonki, zawsze z belką „Na wykresie”.

import { Fragment, useMemo, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import dynamic from 'next/dynamic'
import { kvPresentationLabel, KvPresentationSwitch, type KvPresentation } from '@/components/kadra-v2/KadraV2Presentation'
import { KvDivider, type KvStatsItem } from '@/components/kadra-v2/KadraV2Parts'
import { KV_PAGE_SIZE, KvPanelMessage, KvViewBar } from '@/components/kadra-v2/KadraV2Layout'
import { KvElevenShortcut, KvExpandChevron, KvExpansionActions, KvExpansionLink, kvGroupRowClass } from '@/components/kadra-v2/KadraV2Expand'
import { KvDecadeLegend, kvDecadeAttr, kvDecadesReason, kvDecadesRowsReason } from '@/components/kadra-v2/KadraV2Decades'
import {
  KV_ORDER_DATE,
  KV_TONE_CLASS,
  kvGridStyle,
  KvHeadCount,
  KvHeadGroup,
  KvMobileSort,
  type KvHeadColumn,
  type KvMobileSortOption,
  type KvOrderLabels,
} from '@/components/kadra-v2/KadraV2Table'
import { infoTooltip } from '@/components/kadra-v2/KadraV2Tooltip'
import type { CardCountBucket, CardsChartSeries, CardsChartSlot } from '@/components/matches/CardsCharts'
import type { ResultSplitRow } from '@/components/matches/ResultsCharts'
import { COMPETITION_KIND_ORDER, COMPETITION_KINDS, competitionKindOf, type CompetitionKind } from '@/components/matches/competitionKinds'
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
import type { RecordValue } from '@/lib/public/matches/goals'
import { decadeStartForYear } from '@/lib/public/matches/periods'
import type { FlowSub, MatchFlow } from '@/lib/public/matches/results'
import {
  debutLine,
  debutMap,
  firstPolandSub,
  FULL_XI,
  isHalftimeSub,
  lineupLines,
  matchSquad,
  playersUsed,
  rotationMap,
  sameLineupRuns,
  SUB_BUCKETS,
  subBucketOf,
  subLine,
  squadRecordValue,
  type DebutEntry,
  type MatchSquad,
  type Rotation,
  type SquadRecordKey,
} from '@/lib/public/matches/squad'
import { formatGoalMinute, type SummaryPerson } from '@/lib/public/matches/summary'
import type { PlayerPosition } from '@/lib/public/players/players'
import { shortDisplayName } from '@/lib/public/people'

// ---------------------------------------------------------------------------
// Stan w adresie
// ---------------------------------------------------------------------------

export type SquadView = 'none' | 'records' | 'minutes' | 'year' | 'decade' | 'competition' | 'formations'
export const SQUAD_VIEWS: readonly SquadView[] = ['none', 'records', 'minutes', 'year', 'decade', 'competition', 'formations']
// Na wykresie (Wg lat / Wg dekad): zmiany na mecz (Polska i rywale, słupki nałożone), rotacja składu, debiutanci na mecz.
type SquadChartShow = 'subs' | 'rotation' | 'debuts'
const CHART_SHOW_KEYS: readonly SquadChartShow[] = ['subs', 'rotation', 'debuts']
type SortDir = 'asc' | 'desc'
// `date` — pierwsza kolumna widoku (data, rok, dekada, rozgrywki, przedział minut, formacja).
type SquadSortKey =
  | 'date' | 'formation' | 'subsPoland' | 'subsRival' | 'rotation' | 'debutants' | 'matches' | 'players' | 'pmPoland' | 'pmRival'
  | 'debutantsPm' | 'poland' | 'rival' | 'total' | 'sharePoland' | 'shareRival' | 'share' | 'wins' | 'draws' | 'losses' | 'ppm'
  | 'scored' | 'conceded' | 'last'
const SORT_KEYS: readonly SquadSortKey[] = [
  'date', 'formation', 'subsPoland', 'subsRival', 'rotation', 'debutants', 'matches', 'players', 'pmPoland', 'pmRival', 'debutantsPm',
  'poland', 'rival', 'total', 'sharePoland', 'shareRival', 'share', 'wins', 'draws', 'losses', 'ppm', 'scored', 'conceded', 'last',
]

export type SquadUi = {
  view: SquadView
  sort: SquadSortKey | null
  dir: SortDir
  show: SquadSortKey | null
  as: 'table' | 'chart'
  cshow: SquadChartShow | null
}

export const DEFAULT_SQUAD_UI: SquadUi = { view: 'none', sort: null, dir: 'desc', show: null, as: 'table', cshow: null }

function asSortKey(value: string | null): SquadSortKey | null {
  return value && (SORT_KEYS as readonly string[]).includes(value) ? (value as SquadSortKey) : null
}

export function parseSquadUi(params: URLSearchParams): SquadUi {
  const rawView = params.get('view')
  const cshow = params.get('cshow')
  return {
    view: SQUAD_VIEWS.find((view) => view === rawView) ?? 'none',
    sort: asSortKey(params.get('sort')),
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
    show: asSortKey(params.get('show')),
    as: params.get('as') === 'chart' ? 'chart' : 'table',
    cshow: CHART_SHOW_KEYS.find((key) => key === cshow) ?? null,
  }
}

export function writeSquadUi(params: URLSearchParams, state: SquadUi) {
  if (state.view !== 'none') params.set('view', state.view)
  if (state.sort) params.set('sort', state.sort)
  if (state.sort && state.dir === 'asc') params.set('dir', 'asc')
  if (state.show) params.set('show', state.show)
  if (state.as === 'chart') params.set('as', 'chart')
  if (state.as === 'chart' && (state.view === 'year' || state.view === 'decade') && state.cshow && state.cshow !== CHART_SHOW_KEYS[0]) params.set('cshow', state.cshow)
}

// ---------------------------------------------------------------------------
// Dane
// ---------------------------------------------------------------------------

type SquadEntry = { match: PublicMatch; number: number | null; flow: MatchFlow; squad: MatchSquad }
type SquadStats = [KvStatsItem, KvStatsItem, KvStatsItem]

type SquadGroup = {
  key: string
  id: string
  label: string
  title?: string
  entries: SquadEntry[]
  values: Partial<Record<SquadSortKey, number | null>>
  titles?: Partial<Record<SquadSortKey, string>>
  // Najczęstsza formacja grupy (przy remisie — używana później) i jej dymek.
  formation?: string | null
  formationTitle?: string
}

const MATCH_WORDS = ['mecz', 'mecze', 'meczów'] as const
const SUB_WORDS = ['zmiana', 'zmiany', 'zmian'] as const
const PLAYER_WORDS = ['zawodnik', 'zawodnicy', 'zawodników'] as const
const DEBUT_WORDS = ['debiutant', 'debiutanci', 'debiutantów'] as const
// Polska i rywal jak w Golach (zieleń i czerwień; nałożony słupek rywala — krycie czerwieni z Goli), jedna liczba
// (rotacja, debiutanci) — zieleń wykresów.
const POLAND_COLOR = 'var(--kv-chart-win)'
const RIVAL_COLOR = 'var(--kv-chart-loss)'
const RIVAL_OVERLAY_OPACITY = 'var(--kv-chart-overlay-opacity, 0.3)'
const SINGLE_COLOR = 'var(--kv-chart-mark)'

const matchesText = (count: number) => `${formatNumber(count)} ${pluralPl(count, ...MATCH_WORDS)}`
const subsText = (count: number) => `${formatNumber(count)} ${pluralPl(count, ...SUB_WORDS)}`
const matchesIn = (count: number) => `w ${formatNumber(count)} ${count === 1 ? 'meczu' : 'meczach'}`
const matchesOf = (count: number) => `z ${formatNumber(count)} ${count === 1 ? 'meczu' : 'meczów'}`
const ppmOf = (wins: number, draws: number, matches: number) => (matches ? (3 * wins + draws) / matches : null)
const average = (sum: number, count: number) => (count ? sum / count : null)
const formatDecimal = (value: number | null, digits = 2) => (value === null ? '–' : value.toFixed(digits).replace('.', ','))
const opponentOf = (match: PublicMatch) => (match.polandSide === 1 ? match.awayTeamName : match.homeTeamName)
// Formacja jako liczba (kolejność): obrońcy · 100 + pomocnicy · 10 + napastnicy — ▼ od najwięcej obrońców.
const formationCode = (formation: string | null) => (formation ? Number(formation.split('-').join('')) : null)

function rotationTitle(rotation: Rotation | null, chainLabel: string): string {
  if (!rotation) return `Brak porównania — pierwszy mecz na liście porównań (${chainLabel}) albo mecz bez pełnego 1. składu w danych`
  const people = (list: readonly SummaryPerson[]) => (list.length ? list.map((person) => shortDisplayName(person)).join(', ') : 'nikt')
  const previous = rotation.previous
  return `Względem meczu ${previous.homeTeamName} – ${previous.awayTeamName}, ${formatDate(previous.date)}${rotation.newCoach ? ' (nowy trener)' : ''}: nowi w 1. składzie — ${people(rotation.newcomers)}; wypadli — ${people(rotation.dropped)}`
}

const debutsTitle = (debutants: readonly DebutEntry[]) => (debutants.length ? `Debiutanci: ${debutants.map(debutLine).join(', ')}` : 'Bez debiutanta')
const polandSubsTitle = (subs: readonly FlowSub[]) => (subs.length ? subs.map(subLine).join(' · ') : 'Bez zmiany Polski')
const rivalSubsTitle = (subs: readonly FlowSub[]) => (subs.length ? `Zmiany rywala: ${subs.map((sub) => (sub.minute !== null ? formatGoalMinute(sub) : 'bez minuty')).join(', ')}` : 'Bez zmiany rywala')

type PeriodView = 'year' | 'decade' | 'competition'
const isPeriodView = (view: SquadView): view is PeriodView => view === 'year' || view === 'decade' || view === 'competition'

function topFormation(entries: readonly SquadEntry[]): { formation: string | null; title: string } {
  const counts = new Map<string, { count: number; last: number }>()
  let known = 0
  for (const entry of entries) {
    const formation = entry.squad.formation
    if (!formation) continue
    known += 1
    const item = counts.get(formation) ?? { count: 0, last: 0 }
    item.count += 1
    item.last = Math.max(item.last, dateValue(entry.match))
    counts.set(formation, item)
  }
  const sorted = [...counts.entries()].sort((a, b) => b[1].count - a[1].count || b[1].last - a[1].last)
  if (sorted.length === 0) return { formation: null, title: 'Brak meczów ze znanym ustawieniem 1. składu' }
  const [formation, item] = sorted[0]
  const rest = sorted.slice(1, 4).map(([name, other]) => `${name} — ${other.count}`).join(', ')
  return { formation, title: `Najczęstsza formacja 1. składu: ${formation} — ${matchesText(item.count)} ${matchesOf(known)} ze znanym ustawieniem${rest ? `; dalej: ${rest}` : ''}` }
}

function periodGroups(entries: readonly SquadEntry[], view: PeriodView): SquadGroup[] {
  const byKey = new Map<string, { id: string; label: string; title?: string; order: number; entries: SquadEntry[] }>()
  for (const entry of entries) {
    const { match } = entry
    let id: string
    let label: string
    let title: string | undefined
    let order: number
    if (view === 'year' || view === 'decade') {
      const start = view === 'decade' ? decadeStartForYear(match.year) : match.year
      id = String(start)
      label = view === 'decade' ? `${start}–${start + 9}` : id
      order = start
    } else {
      const kind = competitionKindOf(match)
      id = kind
      label = COMPETITION_KINDS[kind].label
      title = COMPETITION_KINDS[kind].full
      order = -(COMPETITION_KIND_ORDER.indexOf(kind) + 1)
    }
    const group = byKey.get(id) ?? { id, label, title, order, entries: [] }
    group.entries.push(entry)
    byKey.set(id, group)
  }
  return [...byKey.values()].map((group) => {
    let poland = 0
    let rival = 0
    let rotationSum = 0
    let rotationCount = 0
    let debutants = 0
    const players = new Set<string>()
    for (const entry of group.entries) {
      poland += entry.squad.poland.length
      rival += entry.squad.rival.length
      if (entry.squad.rotation) {
        rotationSum += entry.squad.rotation.count
        rotationCount += 1
      }
      debutants += entry.squad.debutants.length
      for (const person of playersUsed(entry.flow)) players.add(person.id)
    }
    const matches = group.entries.length
    const top = topFormation(group.entries)
    return {
      key: `${view}-${group.id}`,
      id: group.id,
      label: group.label,
      title: group.title,
      entries: group.entries,
      formation: top.formation,
      formationTitle: top.title,
      values: {
        date: group.order,
        matches,
        players: players.size,
        pmPoland: poland / matches,
        pmRival: rival / matches,
        rotation: average(rotationSum, rotationCount),
        debutants,
        debutantsPm: debutants / matches,
        poland,
        rival,
      },
      titles: {
        players: `Polacy, którzy zagrali (1. skład i wchodzący z ławki): ${formatNumber(players.size)} ${pluralPl(players.size, ...PLAYER_WORDS)} ${matchesIn(matches)}`,
        pmPoland: `Polska: ${subsText(poland)} ${matchesIn(matches)}`,
        pmRival: `Rywale: ${subsText(rival)} ${matchesIn(matches)}`,
        rotation: rotationCount ? `Średnio z ${matchesText(rotationCount)} z porównaniem: ${formatNumber(rotationSum)} nowych w 1. składzie` : 'Brak meczów z porównaniem',
        debutants: `${formatNumber(debutants)} ${pluralPl(debutants, ...DEBUT_WORDS)} ${matchesIn(matches)}`,
        debutantsPm: `${formatNumber(debutants)} ${pluralPl(debutants, ...DEBUT_WORDS)} ${matchesIn(matches)}`,
      },
    }
  })
}

// Zmiany meczu w przedziale minut (Polska, rywal).
function bucketCounts(flow: MatchFlow, bucketKey: string): { poland: number; rival: number } {
  let poland = 0
  let rival = 0
  for (const sub of flow.subs) {
    if (subBucketOf(sub)?.key !== bucketKey) continue
    if (sub.polish) poland += 1
    else rival += 1
  }
  return { poland, rival }
}

function minuteGroups(entries: readonly SquadEntry[]): SquadGroup[] {
  const items = SUB_BUCKETS.map((bucket) => ({ bucket, entries: [] as SquadEntry[], poland: 0, rival: 0 }))
  let polandTotal = 0
  let rivalTotal = 0
  for (const entry of entries) {
    const touched = new Set<number>()
    for (const sub of entry.flow.subs) {
      const bucket = subBucketOf(sub)
      if (!bucket) continue
      const item = items[bucket.order - 1]
      if (sub.polish) {
        item.poland += 1
        polandTotal += 1
      } else {
        item.rival += 1
        rivalTotal += 1
      }
      touched.add(bucket.order - 1)
    }
    for (const index of touched) items[index].entries.push(entry)
  }
  return items.map((item) => ({
    key: `minutes-${item.bucket.key}`,
    id: item.bucket.key,
    label: item.bucket.label,
    title: item.bucket.title,
    entries: item.entries,
    values: {
      date: item.bucket.order,
      poland: item.poland,
      rival: item.rival,
      total: item.poland + item.rival,
      sharePoland: polandTotal ? item.poland / polandTotal : null,
      shareRival: rivalTotal ? item.rival / rivalTotal : null,
    },
  }))
}

function formationGroups(entries: readonly SquadEntry[]): SquadGroup[] {
  const byFormation = new Map<string, SquadEntry[]>()
  let known = 0
  for (const entry of entries) {
    const formation = entry.squad.formation
    if (!formation) continue
    known += 1
    const list = byFormation.get(formation) ?? []
    list.push(entry)
    byFormation.set(formation, list)
  }
  return [...byFormation.entries()].map(([formation, list]) => {
    let wins = 0
    let draws = 0
    let losses = 0
    let scored = 0
    let conceded = 0
    let last = 0
    for (const entry of list) {
      if (entry.flow.outcome === 'W') wins += 1
      else if (entry.flow.outcome === 'D') draws += 1
      else losses += 1
      const side = entry.match.polandSide
      scored += goalsOfSide(entry.match, side)
      conceded += goalsOfSide(entry.match, otherSide(side))
      last = Math.max(last, dateValue(entry.match))
    }
    const latest = list.reduce((best, entry) => (dateValue(entry.match) > dateValue(best.match) ? entry : best), list[0])
    const [line1, line2, line3] = formation.split('-')
    return {
      key: `formations-${formation}`,
      id: formation,
      label: formation,
      title: `Formacja ${formation}: ${line1} ${pluralPl(Number(line1), 'obrońca', 'obrońców', 'obrońców')}, ${line2} ${pluralPl(Number(line2), 'pomocnik', 'pomocników', 'pomocników')}, ${line3} ${pluralPl(Number(line3), 'napastnik', 'napastników', 'napastników')}`,
      entries: list,
      values: {
        date: formationCode(formation),
        matches: list.length,
        share: known ? list.length / known : null,
        wins,
        draws,
        losses,
        ppm: ppmOf(wins, draws, list.length),
        scored,
        conceded,
        last,
      },
      titles: {
        share: `${matchesText(list.length)} ${matchesOf(known)} ze znanym ustawieniem 1. składu`,
        scored: `Bramki Polski: ${formatNumber(scored)} — ${formatDecimal(average(scored, list.length))} na mecz`,
        conceded: `Bramki rywali: ${formatNumber(conceded)} — ${formatDecimal(average(conceded, list.length))} na mecz`,
        last: `Ostatni mecz w tej formacji: ${matchTooltip(latest.match)}`,
      },
    }
  })
}

// ---------------------------------------------------------------------------
// Kolumny
// ---------------------------------------------------------------------------

type Column = StatColumn<SquadSortKey>

const ROTATION_NOTE = 'Żeby zobaczyć stabilność składu w meczach o stawkę, wybierz w filtrach „O stawkę” — wtedy każdy mecz porównujemy z poprzednim meczem o stawkę (towarzyskie pomiędzy się nie liczą). Pozostałe filtry tylko ukrywają mecze.'
const FORMATION_NOTE = 'Formacja 1. składu: obrońcy-pomocnicy-napastnicy (4 linie — 4-2-3-1 to 4-5-1); tylko mecze z jednym bramkarzem i znanymi pozycjami wszystkich 11'

// Wszystkie (i mecze w otwartych grupach).
const FORMATION_COLUMNS: Column[] = [
  { key: 'formation', label: 'Formacja', title: `${FORMATION_NOTE}. Kolejność: ▼ od najwięcej obrońców`, width: '4.5rem' },
]
const SUB_COLUMNS: Column[] = [
  { key: 'subsPoland', label: 'Polska', title: 'Zmiany Polski w meczu (kto wszedł, kto zszedł — w dymku). Kolejność: ▼ od największej liczby', width: '3.75rem' },
  { key: 'subsRival', label: 'Rywal', title: 'Zmiany rywala w meczu (minuty — w dymku)', width: '3.5rem' },
]
const ROTATION_COLUMNS: Column[] = [
  { key: 'rotation', label: 'Rotacja', title: `Rotacja składu: ilu zawodników 1. składu nie zaczynało poprzedniego meczu (kto doszedł, kto wypadł i z jakim meczem porównanie — w dymku). 0 — ten sam skład, 11 — cały nowy. ${ROTATION_NOTE}`, width: '4.5rem' },
]
const DEBUT_COLUMNS: Column[] = [
  { key: 'debutants', label: 'Debiutanci', title: 'Polacy, którzy zagrali w reprezentacji pierwszy raz (w 1. składzie albo z ławki; nazwiska — w dymku)', width: '5rem' },
]
// Wg lat / dekad / rozgrywek.
const GROUP_COUNT_COLUMNS: Column[] = [
  { key: 'matches', label: 'Mecze', title: 'Mecze rozegrane (bez walkowerów)', width: '4rem' },
  { key: 'players', label: 'Zawodnicy', title: 'Ilu różnych Polaków zagrało (1. skład i wchodzący z ławki)', width: '5.25rem' },
]
const GROUP_FORMATION_COLUMNS: Column[] = [
  { key: 'formation', label: 'Formacja', title: `Najczęstsza formacja 1. składu (ile meczów — w dymku). ${FORMATION_NOTE}`, width: '4.5rem' },
]
const PM_COLUMNS: Column[] = [
  { key: 'pmPoland', label: 'Polska', title: 'Zmiany Polski na mecz (wszystkie zmiany ÷ mecze; ile — w dymku)', width: '3.75rem' },
  { key: 'pmRival', label: 'Rywal', title: 'Zmiany rywali na mecz', width: '3.5rem' },
]
const GROUP_ROTATION_COLUMNS: Column[] = [
  { key: 'rotation', label: 'Rotacja', title: `Rotacja składu — średnio ilu zawodników 1. składu nie zaczynało poprzedniego meczu. Mniej = stabilniejszy skład. ${ROTATION_NOTE}`, width: '4.5rem' },
]
const DEBUT_GROUP_COLUMNS: Column[] = [
  { key: 'debutants', label: 'Razem', title: 'Debiutanci — Polacy, którzy zagrali w reprezentacji pierwszy raz', width: '3.75rem' },
  { key: 'debutantsPm', label: 'Na mecz', title: 'Debiutanci na mecz (debiutanci ÷ mecze)', width: '3.75rem' },
]
// Wg minut.
const BUCKET_COLUMNS: Column[] = [
  { key: 'poland', label: 'Polska', title: 'Zmiany Polski w tym przedziale minut', width: '3.75rem' },
  { key: 'rival', label: 'Rywal', title: 'Zmiany rywali w tym przedziale minut', width: '3.5rem' },
  { key: 'total', label: 'Razem', title: 'Zmiany obu drużyn w tym przedziale minut', width: '3.75rem' },
]
const SHARE_COLUMNS: Column[] = [
  { key: 'sharePoland', label: 'Polska', title: 'Udział przedziału w zmianach Polski z listy (zmiany z minutą w danych)', width: '3.75rem' },
  { key: 'shareRival', label: 'Rywal', title: 'Udział przedziału w zmianach rywali z listy', width: '3.5rem' },
]
// Formacje.
const FORMATION_COUNT_COLUMNS: Column[] = [
  { key: 'matches', label: 'Mecze', title: 'Mecze, w których Polska zaczęła w tej formacji', width: '4rem' },
  { key: 'share', label: '% meczów', title: 'Odsetek meczów ze znanym ustawieniem 1. składu', width: '5rem' },
]
const BALANCE_COLUMNS: Column[] = [
  { key: 'wins', label: 'Z', title: 'Zwycięstwa', width: '2.75rem', tone: 'win' },
  { key: 'draws', label: 'R', title: 'Remisy (także mecze rozstrzygnięte w karnych)', width: '2.75rem', tone: 'draw' },
  { key: 'losses', label: 'P', title: 'Porażki', width: '2.75rem', tone: 'loss' },
]
const PPM_COLUMNS: Column[] = [
  { key: 'ppm', label: 'Pkt/mecz', title: 'Średnia punktów Polski na mecz (3 za zwycięstwo, 1 za remis; karne = remis)', width: '5rem' },
]
const GOAL_COLUMNS: Column[] = [
  { key: 'scored', label: '+', title: 'Bramki Polski (na mecz — w dymku)', width: '2.75rem' },
  { key: 'conceded', label: '−', title: 'Bramki rywali (na mecz — w dymku)', width: '2.75rem' },
]
const LAST_COLUMNS: Column[] = [
  { key: 'last', label: 'Ostatnio', title: 'Rok ostatniego meczu w tej formacji (mecz — w dymku)', width: '5rem' },
]

const PHONE_LABELS: Partial<Record<SquadSortKey, string>> = {
  subsPoland: 'Zmiany PL', subsRival: 'Zmiany ryw.', debutants: 'Debiut.', pmPoland: 'PL/mecz', pmRival: 'Ryw./mecz', debutantsPm: 'Debiut./mecz',
  players: 'Zawodn.', sharePoland: 'Udział PL', shareRival: 'Udział ryw.', share: '% meczów', scored: 'Bramki +', conceded: 'Bramki −',
}
// „Według” (telefon) — zaczyna się od napisu z nagłówka kolumny.
const SORT_LABELS: Record<SquadSortKey, string> = {
  date: 'Data', formation: 'Formacja', subsPoland: 'Polska (zmiany w meczu)', subsRival: 'Rywal (zmiany w meczu)', rotation: 'Rotacja składu',
  debutants: 'Debiutanci', matches: 'Mecze', players: 'Zawodnicy (ilu zagrało)', pmPoland: 'Polska (zmiany na mecz)', pmRival: 'Rywal (zmiany na mecz)',
  debutantsPm: 'Debiutanci na mecz', poland: 'Polska (zmiany)', rival: 'Rywal (zmiany)', total: 'Razem (zmiany obu drużyn)', sharePoland: 'Udział Polski',
  shareRival: 'Udział rywali', share: '% meczów', wins: 'Z (zwycięstwa)', draws: 'R (remisy)', losses: 'P (porażki)', ppm: 'Pkt/mecz (punkty Polski na mecz)',
  scored: '+ (bramki Polski)', conceded: '− (bramki rywali)', last: 'Ostatnio (ostatni mecz w tej formacji)',
}
const FIRST_LABELS: Record<SquadView, string> = {
  none: 'Data', records: 'Rekord', minutes: 'Minuty', year: 'Rok', decade: 'Dekada', competition: 'Rozgrywki', formations: 'Formacja',
}
const FIRST_ORDER: Record<SquadView, KvOrderLabels> = {
  none: KV_ORDER_DATE,
  records: KV_ORDER_DATE,
  minutes: { asc: 'od 1. minuty', desc: 'od końca meczu' },
  year: KV_ORDER_DATE,
  decade: KV_ORDER_DATE,
  competition: { desc: 'od turniejów', asc: 'odwrotnie' },
  formations: { desc: 'od najwięcej obrońców', asc: 'od najmniej obrońców' },
}
const PER_MATCH_KEYS = new Set<SquadSortKey>(['pmPoland', 'pmRival', 'debutantsPm', 'ppm'])
const SHARE_KEYS = new Set<SquadSortKey>(['share', 'sharePoland', 'shareRival'])

function sortKeysOf(view: SquadView): readonly SquadSortKey[] {
  switch (view) {
    case 'none': return ['date', 'formation', 'subsPoland', 'subsRival', 'rotation', 'debutants']
    case 'records': return []
    case 'minutes': return ['date', 'poland', 'rival', 'total', 'sharePoland', 'shareRival']
    case 'year':
    case 'decade':
    case 'competition': return ['date', 'matches', 'players', 'pmPoland', 'pmRival', 'rotation', 'debutants', 'debutantsPm']
    case 'formations': return ['date', 'matches', 'share', 'wins', 'draws', 'losses', 'ppm', 'scored', 'conceded', 'last']
  }
}
// Kolejność na start: data ▼; Wg minut — od 1. minuty; Formacje — od najczęstszej.
const DEFAULT_SORT: Record<SquadView, SquadSortKey> = {
  none: 'date', records: 'date', minutes: 'date', year: 'date', decade: 'date', competition: 'date', formations: 'matches',
}
const DEFAULT_DIR: Record<SquadView, SortDir> = {
  none: 'desc', records: 'desc', minutes: 'asc', year: 'desc', decade: 'desc', competition: 'desc', formations: 'desc',
}
// Telefon: kolumny stałe i kolumna zmienna na start.
type PhoneVariable = SquadSortKey | 'balance'
const FIXED_KEYS: Record<SquadView, readonly SquadSortKey[]> = {
  none: ['date'], records: [], minutes: ['date', 'poland'], year: ['date', 'matches'], decade: ['date', 'matches'], competition: ['date', 'matches'],
  formations: ['date', 'matches'],
}
const DEFAULT_VARIABLE: Record<SquadView, PhoneVariable> = {
  none: 'subsPoland', records: 'date', minutes: 'rival', year: 'pmPoland', decade: 'pmPoland', competition: 'pmPoland', formations: 'ppm',
}

// Siatki: mecz (pozycja, data, mecz, wynik) i kolumny widoku — w szerokości karty (ok. 59 rem); mecze w otwartej grupie
// są wcięte (md:pl-8), kolumny liczb stoją pod kolumnami grupy (prawa krawędź).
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
  // Mecz w otwartej grupie (lata, dekady, rozgrywki): zmiany, rotacja, debiutanci.
  | { kind: 'period' }
  // Mecz w otwartej formacji (uwaga użytkownika 2026-12-22: kolumny zmian pod Bilansem i Bramkami nic nie mówiły): jak
  // Mecze → Wg lat — punkty pod Pkt/mecz, gole Polski i rywala pod Bramkami (Z / R / P widać w ramce wyniku).
  | { kind: 'formation' }
  | { kind: 'bucket'; bucket: string }
  | { kind: 'record'; key: SquadRecordKey }

const ALL_SECTIONS = [FORMATION_COLUMNS, SUB_COLUMNS, ROTATION_COLUMNS, DEBUT_COLUMNS]
const NESTED_SECTIONS = [SUB_COLUMNS, ROTATION_COLUMNS, DEBUT_GROUP_COLUMNS]
const FORMATION_NESTED_SECTIONS = [PPM_COLUMNS, GOAL_COLUMNS, LAST_COLUMNS]

function rowGrid(kind: RowKind): { style: CSSProperties; minRem: number } {
  switch (kind.kind) {
    case 'all':
      return { style: kvGridStyle(`${LEAD} ${ALL_SECTIONS.map(groupWidth).join(' ')}`, PHONE_ROW), minRem: minRem([...LEAD_TRACKS, ...ALL_SECTIONS.map(groupRem)]) }
    case 'period':
      return { style: kvGridStyle(`${LEAD} ${NESTED_SECTIONS.map(groupWidth).join(' ')}`, PHONE_ROW), minRem: minRem([...LEAD_TRACKS, ...NESTED_SECTIONS.map(groupRem)]) }
    case 'formation':
      return { style: kvGridStyle(`${LEAD} ${FORMATION_NESTED_SECTIONS.map(groupWidth).join(' ')}`, PHONE_ROW), minRem: minRem([...LEAD_TRACKS, ...FORMATION_NESTED_SECTIONS.map(groupRem)]) }
    case 'bucket':
      return { style: kvGridStyle(`${LEAD} ${groupWidth(BUCKET_COLUMNS)} ${groupWidth(SHARE_COLUMNS)}`, PHONE_ROW), minRem: minRem([...LEAD_TRACKS, groupRem(BUCKET_COLUMNS), groupRem(SHARE_COLUMNS)]) }
    case 'record':
      return { style: kvGridStyle(`${LEAD} ${RECORD_VALUE_WIDTH}`, PHONE_ROW), minRem: minRem([...LEAD_TRACKS, rem(RECORD_VALUE_WIDTH)]) }
  }
}

const PERIOD_SECTIONS = [GROUP_COUNT_COLUMNS, GROUP_FORMATION_COLUMNS, PM_COLUMNS, GROUP_ROTATION_COLUMNS, DEBUT_GROUP_COLUMNS]
const PERIOD_GRID = kvGridStyle(`minmax(8rem,1fr) ${PERIOD_SECTIONS.map(groupWidth).join(' ')}`, PHONE_GROUP)
const PERIOD_MIN_REM = Math.max(minRem([8, ...PERIOD_SECTIONS.map(groupRem)]), rowGrid({ kind: 'period' }).minRem + 2)
const MINUTE_GRID = kvGridStyle(`minmax(8rem,1fr) ${groupWidth(BUCKET_COLUMNS)} ${groupWidth(SHARE_COLUMNS)}`, PHONE_GROUP)
const MINUTE_MIN_REM = Math.max(minRem([8, groupRem(BUCKET_COLUMNS), groupRem(SHARE_COLUMNS)]), rowGrid({ kind: 'bucket', bucket: '' }).minRem + 2)
const FORMATION_SECTIONS = [FORMATION_COUNT_COLUMNS, BALANCE_COLUMNS, PPM_COLUMNS, GOAL_COLUMNS, LAST_COLUMNS]
const FORMATIONS_GRID = kvGridStyle(`minmax(8rem,1fr) ${FORMATION_SECTIONS.map(groupWidth).join(' ')}`, PHONE_GROUP)
const FORMATIONS_MIN_REM = Math.max(minRem([8, ...FORMATION_SECTIONS.map(groupRem)]), rowGrid({ kind: 'formation' }).minRem + 2)
const RECORD_GRID = kvGridStyle('minmax(13rem,1fr) 6.5rem minmax(18rem,1.6fr)', `minmax(0,1fr) ${MOBILE_BALANCE_COL}`)
const RECORD_MIN_REM = Math.max(minRem([13, 6.5, 18]), rowGrid({ kind: 'record', key: 'subsTotal' }).minRem + 2)

// Rekordy: `match` — mecz z najlepszą wartością (squadRecordValue), `fresh` / `same` — ile meczów z całym nowym /
// z tym samym 1. składem (bez takiego meczu — najbliższy wynik i jego mecze), `streak` — najdłuższa seria tym samym
// składem. `record` — wartość w wierszach rozwinięcia.
type SquadRecordKind = 'match' | 'fresh' | 'same' | 'streak'
type SquadRecordDef = { key: string; kind: SquadRecordKind; record: SquadRecordKey; label: string; title: string }
const RECORD_DEFS: readonly SquadRecordDef[] = [
  { key: 'subsTotal', kind: 'match', record: 'subsTotal', label: 'Najwięcej zmian w meczu', title: 'Zmiany obu drużyn w meczu' },
  { key: 'subsPoland', kind: 'match', record: 'subsPoland', label: 'Najwięcej zmian Polski', title: 'Zmiany Polski w meczu' },
  { key: 'subsRival', kind: 'match', record: 'subsRival', label: 'Najwięcej zmian rywala', title: 'Zmiany rywala w meczu' },
  { key: 'fewestPoland', kind: 'match', record: 'fewestPoland', label: 'Najmniej zmian Polski', title: 'Najmniej zmian Polski w meczu (0 — cały mecz w 1. składzie)' },
  { key: 'halftime', kind: 'match', record: 'halftime', label: 'Najwięcej zmian w przerwie', title: 'Zmiany Polski w przerwie (zapisane w 46. minucie); w dopisku wchodzący' },
  { key: 'earliest', kind: 'match', record: 'earliest', label: 'Najwcześniejsza zmiana', title: 'Najwcześniejsza zmiana Polski w meczu; w dopisku kto wszedł i kto zszedł' },
  {
    key: 'fresh',
    kind: 'fresh',
    record: 'rotationMax',
    label: 'Cały nowy skład',
    title: 'Ile meczów, w których żaden zawodnik 1. składu nie zaczynał poprzedniego meczu (rotacja 11); w kolumnie Mecz — ostatni taki mecz, rozwinięcie — wszystkie. Bez takiego meczu — największa rotacja z listy i jej mecze',
  },
  {
    key: 'same',
    kind: 'same',
    record: 'rotationMin',
    label: 'Ten sam skład',
    title: 'Ile meczów z tym samym 1. składem co w poprzednim meczu (rotacja 0); w kolumnie Mecz — ostatni taki mecz, rozwinięcie — wszystkie. Bez takiego meczu — najmniejsza rotacja z listy i jej mecze',
  },
  {
    key: 'streak',
    kind: 'streak',
    record: 'rotationMin',
    label: 'Najdłuższa seria tym samym składem',
    title: 'Najwięcej meczów z rzędu z tym samym 1. składem (każdy następny — rotacja 0 względem poprzedniego meczu z listy; mecz ukryty filtrem przerywa serię); rozwinięcie — mecze serii',
  },
  { key: 'debutants', kind: 'match', record: 'debutants', label: 'Najwięcej debiutantów', title: 'Polacy, którzy zagrali w reprezentacji pierwszy raz (1. skład i z ławki); w dopisku nazwiska' },
]
const RECORD_ROWS_SHOWN = 10

// Wiersz Rekordów: wartość (komputer / telefon), mecz w kolumnie Mecz (data w ramce, nazwa — domyślnie gospodarz –
// gość, dopisek, „+N” z dymkiem) albo napis zamiast meczu; rozwinięcie — mecze i wartość w ich wierszach.
type RecordRow = {
  def: SquadRecordDef
  value: string | null
  phoneValue: string | null
  match: PublicMatch | null
  name: string | null
  detail: string | null
  tooltip: string | undefined
  phoneLine: string | null
  more: number
  moreTitle: string | undefined
  note: string | null
  open: SquadEntry[]
}

const newPlayers = (count: number) => `${count} ${pluralPl(count, 'nowy', 'nowych', 'nowych')}`
const versusText = (rotation: Rotation) => `względem meczu ${rotation.previous.homeTeamName} – ${rotation.previous.awayTeamName}${rotation.newCoach ? ' (nowy trener)' : ''}`
const opponentsOf = (run: readonly SquadEntry[]) => run.map((entry) => opponentOf(entry.match)).join(', ')

function buildRecordRow(def: SquadRecordDef, scope: readonly SquadEntry[]): RecordRow {
  const empty: RecordRow = {
    def, value: null, phoneValue: null, match: null, name: null, detail: null, tooltip: undefined, phoneLine: null, more: 0, moreTitle: undefined,
    note: 'Brak takiego meczu w zakresie filtrów', open: [],
  }
  if (def.kind === 'match') {
    // Kolejność listy (nowsze wyżej) zostaje przy równych wartościach — rekordzista to najnowszy z nich.
    const ranked = scope
      .flatMap((entry) => {
        const record = squadRecordValue(def.record, entry.squad)
        return record ? [{ entry, record }] : []
      })
      .sort((a, b) => b.record.value - a.record.value)
    const holder = ranked[0]
    if (!holder) return empty
    const ties = ranked.filter((item) => item.record.value === holder.record.value).length
    const others = ranked.slice(1, ties)
    const { match } = holder.entry
    const detail = holder.record.detail
    return {
      ...empty,
      value: holder.record.text,
      phoneValue: holder.record.text,
      match,
      detail,
      tooltip: `${matchTooltip(match)}${detail ? ` — ${detail}` : ''}`,
      phoneLine: `${opponentOf(match)}, ${match.year}${detail ? ` · ${detail}` : ''}${ties > 1 ? ` (+${ties - 1})` : ''}`,
      more: ties - 1,
      moreTitle: others.length ? `Tyle samo także: ${others.slice(0, 8).map(({ entry }) => matchTooltip(entry.match)).join('; ')}${others.length > 8 ? ` i jeszcze ${others.length - 8}` : ''}` : undefined,
      note: null,
      open: ranked.slice(0, Math.max(RECORD_ROWS_SHOWN, ties)).map(({ entry }) => entry),
    }
  }
  const compared = scope.filter((entry) => entry.squad.rotation)
  if (compared.length === 0) return { ...empty, note: 'Brak meczów z porównaniem w zakresie filtrów' }
  if (def.kind === 'streak') {
    const runs = sameLineupRuns(compared, (entry) => entry.match, (entry) => entry.squad.rotation)
    if (runs.length === 0) return { ...empty, note: 'Brak — żaden mecz z listy nie miał tego samego 1. składu co poprzedni' }
    const best = Math.max(...runs.map((run) => run.length))
    // Najnowsza seria najpierw; mecze serii — od najstarszego.
    const tied = runs.filter((run) => run.length === best).reverse()
    const top = tied[0]
    const first = top[0].match
    const last = top[top.length - 1].match
    const others = tied.slice(1)
    return {
      ...empty,
      value: matchesText(best),
      phoneValue: formatNumber(best),
      match: first,
      name: opponentsOf(top),
      detail: `do ${formatDate(last.date)}`,
      tooltip: top.map((entry) => matchTooltip(entry.match)).join('; '),
      phoneLine: `${opponentsOf(top)}, ${first.year}${others.length ? ` (+${others.length})` : ''}`,
      more: others.length,
      moreTitle: others.length
        ? `Tyle samo także: ${others.slice(0, 6).map((run) => `${formatDate(run[0].match.date)} – ${formatDate(run[run.length - 1].match.date)} (${opponentsOf(run)})`).join('; ')}${others.length > 6 ? ` i jeszcze ${others.length - 6}` : ''}`
        : undefined,
      note: null,
      open: tied.flat(),
    }
  }
  const target = def.kind === 'fresh' ? FULL_XI : 0
  const hits = compared.filter((entry) => entry.squad.rotation?.count === target)
  if (hits.length === 0) {
    // Bez takiego meczu — najbliższy wynik (największa / najmniejsza rotacja) i jego mecze w rozwinięciu.
    const counts = compared.map((entry) => entry.squad.rotation?.count ?? 0)
    const closest = def.kind === 'fresh' ? Math.max(...counts) : Math.min(...counts)
    const nearest = compared.filter((entry) => entry.squad.rotation?.count === closest)
    return {
      ...empty,
      value: matchesText(0),
      phoneValue: '0',
      note: `Brak; ${def.kind === 'fresh' ? 'najwięcej' : 'najmniej'} ${newPlayers(closest)} — ${matchesText(nearest.length)}`,
      phoneLine: `Brak; ${def.kind === 'fresh' ? 'najwięcej' : 'najmniej'} ${newPlayers(closest)} — ${matchesText(nearest.length)}`,
      open: nearest,
    }
  }
  const latest = hits[0]
  const rotation = latest.squad.rotation as Rotation
  return {
    ...empty,
    value: matchesText(hits.length),
    phoneValue: formatNumber(hits.length),
    match: latest.match,
    detail: `ostatni; ${versusText(rotation)}`,
    tooltip: `Ostatni taki mecz: ${matchTooltip(latest.match)} — ${versusText(rotation)}`,
    phoneLine: `ostatni: ${opponentOf(latest.match)}, ${latest.match.year}`,
    note: null,
    open: hits,
  }
}

const VIEW_OPTIONS: ReadonlyArray<{ key: SquadView; label: string; title: string }> = [
  { key: 'none', label: 'Wszystkie', title: 'Mecze: formacja, zmiany Polski i rywala, rotacja składu i debiutanci; rozwinięcie — 1. skład linia po linii i zmiany po kolei' },
  { key: 'records', label: 'Rekordy', title: 'Rekordy meczów: najwięcej i najmniej zmian, najwcześniejsza zmiana, cały nowy i ten sam skład, najwięcej debiutantów' },
  { key: 'minutes', label: 'Wg minut', title: 'Zmiany Polski i rywali w przedziałach po 15 minut meczu; przerwa osobno' },
  { key: 'year', label: 'Wg lat', title: 'Zmiany na mecz, rotacja składu (stabilność) i debiutanci w kolejnych latach' },
  { key: 'decade', label: 'Wg dekad', title: 'Zmiany na mecz, rotacja składu (stabilność) i debiutanci w kolejnych dekadach' },
  { key: 'competition', label: 'Wg rozgrywek', title: 'Zmiany na mecz, rotacja składu i debiutanci według rozgrywek — turnieje finałowe, eliminacje, baraże, Liga Narodów, towarzyskie' },
  { key: 'formations', label: 'Formacje', title: 'W jakim ustawieniu zaczynała Polska i z jakim skutkiem: mecze, bilans, punkty i bramki' },
]
const VIEW_LABELS = Object.fromEntries(VIEW_OPTIONS.map((option) => [option.key, option.label])) as Record<SquadView, string>
const CHART_SHOW_OPTIONS: ReadonlyArray<{ key: SquadChartShow; label: string; title: string }> = [
  { key: 'subs', label: 'Zmiany na mecz', title: 'Zmiany Polski i rywali na mecz — zielony słupek Polski, na nim bladoczerwony słupek rywali z kreską na ich poziomie' },
  { key: 'rotation', label: 'Rotacja składu', title: 'Rotacja składu — średnio ilu zawodników 1. składu nie zaczynało poprzedniego meczu; słupki i średnia. Mniej = stabilniejszy skład' },
  { key: 'debuts', label: 'Debiutanci na mecz', title: 'Debiutanci na mecz — słupki i średnia' },
]
const COMPETITION_SHORT: Record<CompetitionKind, string> = { tournament: 'Turnieje', qualifiers: 'Elim.', playoffs: 'Baraże', nations: 'LN', other: 'Inne', friendly: 'Tow.' }

type ChartBarOption = { key: string; label: string; title: string; patch: Partial<SquadUi> }
const CHART_BAR_OPTIONS: Record<Exclude<SquadView, 'records'>, readonly ChartBarOption[]> = {
  none: [{ key: 'count', label: 'Mecze wg liczby zmian', title: 'W ilu meczach Polska (słupki w górę) i rywal (słupki w dół) zrobili 0, 1, 2… zmian', patch: {} }],
  minutes: [{ key: 'sides', label: 'Polska / rywal', title: 'Zmiany Polski i rywali w przedziałach minut', patch: {} }],
  year: CHART_SHOW_OPTIONS.map((option) => ({ ...option, patch: { cshow: option.key } })),
  decade: CHART_SHOW_OPTIONS.map((option) => ({ ...option, patch: { cshow: option.key } })),
  competition: [{ key: 'pairs', label: 'Zmiany na mecz', title: 'Zmiany Polski i rywali na mecz w każdym rodzaju rozgrywek — dwa słupki obok siebie', patch: {} }],
  formations: [{ key: 'split', label: 'Wyniki (Z / R / P)', title: 'Wyniki Polski (zwycięstwa, remisy, porażki) w każdej formacji — słupki 100%', patch: {} }],
}

function chartTitleOf(view: SquadView): string {
  switch (view) {
    case 'none': return 'Wykres — w ilu meczach Polska i rywal zrobili 0, 1, 2… zmian'
    case 'minutes': return 'Wykres — zmiany Polski i rywali w przedziałach minut'
    case 'year': return 'Wykres — zmiany na mecz, rotacja składu i debiutanci w kolejnych latach (tylko na komputerze)'
    case 'decade': return 'Wykres — zmiany na mecz, rotacja składu i debiutanci w kolejnych dekadach'
    case 'competition': return 'Wykres — zmiany Polski i rywali na mecz według rozgrywek'
    case 'formations': return 'Wykres — wyniki Polski (Z / R / P) w każdej formacji'
    case 'records': return ''
  }
}

const CHART_LOADING = () => (
  <div className="flex h-[22rem] items-center justify-center rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] text-[15px] text-[var(--kv-text-muted)]">
    Wczytywanie wykresu…
  </div>
)
const CardsBarsChart = dynamic(() => import('@/components/matches/CardsCharts').then((module) => module.CardsBarsChart), { ssr: false, loading: CHART_LOADING })
const CardCountChart = dynamic(() => import('@/components/matches/CardsCharts').then((module) => module.CardCountChart), { ssr: false, loading: CHART_LOADING })
const ResultSplitChart = dynamic(() => import('@/components/matches/ResultsCharts').then((module) => module.ResultSplitChart), { ssr: false, loading: CHART_LOADING })

// ---------------------------------------------------------------------------
// Drobne komponenty
// ---------------------------------------------------------------------------

function CountValue({ value, title }: { value: number; title?: string }) {
  return <span className={value > 0 ? '' : 'text-[var(--kv-text-subtle)]'} data-tooltip={title}>{value}</span>
}

function RotationValue({ rotation, chainLabel }: { rotation: Rotation | null; chainLabel: string }) {
  if (!rotation) return <span className="text-[var(--kv-text-subtle)]" data-tooltip={rotationTitle(null, chainLabel)}>–</span>
  return <span data-tooltip={rotationTitle(rotation, chainLabel)}>{rotation.count}</span>
}

function FormationValue({ formation }: { formation: string | null }) {
  if (!formation) return <span className="text-[var(--kv-text-subtle)]" data-tooltip="Formacja nieznana — brak pełnego 1. składu z pozycjami w danych">–</span>
  return <span className="text-[15px]" data-tooltip={`Formacja 1. składu: ${formation}`}>{formation}</span>
}

const LINE_LABELS: Record<PlayerPosition | 'none', { one: string; many: string }> = {
  GK: { one: 'Bramkarz', many: 'Bramkarze' },
  DEF: { one: 'Obrońca', many: 'Obrońcy' },
  MID: { one: 'Pomocnik', many: 'Pomocnicy' },
  ATT: { one: 'Napastnik', many: 'Napastnicy' },
  none: { one: 'Bez pozycji', many: 'Bez pozycji' },
}

function DebutBadge() {
  return (
    <span className="ml-1 inline-flex items-center rounded bg-[var(--kv-green-bright)]/15 px-1 text-[11px] font-bold uppercase text-[var(--kv-green-bright)]" data-tooltip="Debiut w reprezentacji">
      debiut
    </span>
  )
}

// Rozwinięcie meczu: 1. skład linia po linii (kapitan, debiutanci), zmiany Polski po kolei (wszedł ▲ / zszedł ▼),
// minuty zmian rywala, rotacja względem poprzedniego meczu i odnośnik do strony meczu.
function MatchSquadDetails({ entry, href, nested, chainLabel }: { entry: SquadEntry; href: string; nested: boolean; chainLabel: string }) {
  const { flow, squad, match } = entry
  const debutIds = new Set(squad.debutants.map((debut) => debut.person.id))
  const lines = lineupLines(flow.lineup)
  const rotation = squad.rotation
  const rival = opponentOf(match)
  return (
    <div
      className={`border-t border-[var(--kv-row-border)] ${nested ? 'pl-6 md:pl-14' : 'pl-3 md:pl-8'} pr-2`}
      style={{ backgroundColor: 'var(--kv-row-bg)', backgroundImage: 'linear-gradient(var(--kv-marked-shade), var(--kv-marked-shade))' }}
    >
      <div className="grid max-w-[56rem] gap-x-8 gap-y-3 py-2.5 text-[14px] md:grid-cols-2">
        <div className="min-w-0">
          <div className="mb-1 text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">
            1. skład{squad.formation ? ` · ${squad.formation}` : ''}
          </div>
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
                      {/* Nazwisko z kapitanem i debiutem w jednym wierszu (telefon łamał „A. / Pyrka”). */}
                      <span className="whitespace-nowrap">
                        <span className="font-semibold text-[var(--kv-text)]">{shortDisplayName(player.person)}</span>
                        {player.captain ? <span className="ml-0.5 font-semibold text-[var(--kv-text-muted)]" data-tooltip="Kapitan">(k)</span> : null}
                        {debutIds.has(player.person.id) ? <DebutBadge /> : null}
                      </span>
                    </Fragment>
                  ))}
                </span>
              </div>
            )
          })}
          <div className="mt-2 text-[13px] text-[var(--kv-text-muted)]" data-tooltip={rotationTitle(rotation, chainLabel)}>
            {rotation ? (
              <>
                <span className="font-semibold text-[var(--kv-text)]">Rotacja {rotation.count}</span>
                {` względem meczu ${rotation.previous.homeTeamName} – ${rotation.previous.awayTeamName} (${formatDate(rotation.previous.date)})${rotation.newCoach ? ', nowy trener' : ''}`}
                {rotation.newcomers.length ? <span className="block">Doszli: {rotation.newcomers.map((person) => shortDisplayName(person)).join(', ')}</span> : null}
                {rotation.dropped.length ? <span className="block">Wypadli: {rotation.dropped.map((person) => shortDisplayName(person)).join(', ')}</span> : null}
              </>
            ) : (
              'Rotacja — brak meczu do porównania'
            )}
          </div>
        </div>
        <div className="min-w-0">
          <div className="mb-1 text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">Zmiany Polski</div>
          {squad.poland.length === 0 ? <div className="text-[var(--kv-text-muted)]">Bez zmian — cały mecz w 1. składzie.</div> : null}
          {squad.poland.map((sub, index) => (
            <div key={index} className="grid grid-cols-[3.25rem_minmax(0,1fr)] items-baseline gap-2 py-0.5">
              <span className="text-right font-semibold tabular-nums text-[var(--kv-text-muted)]">{sub.minute !== null ? formatGoalMinute(sub) : '–'}</span>
              <span className="min-w-0" data-tooltip={subLine(sub)}>
                <span className="text-[var(--kv-green-bright)]" aria-label="wszedł">▲</span>{' '}
                <span className="font-semibold text-[var(--kv-text)]">{sub.on ? shortDisplayName(sub.on) : 'nieznany'}</span>
                {sub.on && debutIds.has(sub.on.id) ? <DebutBadge /> : null}
                <span className="text-[var(--kv-text-subtle)]">{'  '}</span>
                <span className="ml-2 text-[var(--kv-loss)]" aria-label="zszedł">▼</span>{' '}
                <span className="text-[var(--kv-text-muted)]">{sub.off ? shortDisplayName(sub.off) : 'nieznany'}</span>
              </span>
            </div>
          ))}
          <div className="mt-2 text-[13px] text-[var(--kv-text-muted)]">
            <span className="font-semibold text-[var(--kv-text)]">{rival}</span>
            {squad.rival.length ? ` — ${subsText(squad.rival.length)}: ${squad.rival.map((sub) => (sub.minute !== null ? formatGoalMinute(sub) : 'bez minuty')).join(', ')}` : ' — bez zmian'}
          </div>
        </div>
      </div>
      <KvExpansionLink href={href}>Strona meczu</KvExpansionLink>
    </div>
  )
}

function RecordCell({ record }: { record: RecordValue | null }) {
  if (!record) return <span className="text-[14px] text-[var(--kv-text-subtle)] max-md:hidden">–</span>
  return (
    <span className="min-w-0 truncate text-[14px] max-md:hidden" data-tooltip={record.detail ?? undefined}>
      <span className="text-[16px] font-bold tabular-nums text-[var(--kv-text)]">{record.text}</span>
      {record.detail ? <span className="text-[var(--kv-text-muted)]"> · {record.detail}</span> : null}
    </span>
  )
}

function formatValue(key: SquadSortKey, value: number | null | undefined): string {
  if (value === null || value === undefined) return '–'
  if (key === 'rotation') return formatDecimal(value)
  if (key === 'last') return String(Math.floor(value / 1e8))
  if (PER_MATCH_KEYS.has(key)) return formatPerMatch(value)
  if (SHARE_KEYS.has(key)) return formatShare(value)
  return formatNumber(value)
}

function groupCell(group: SquadGroup, key: PhoneVariable): ReactNode {
  if (key === 'balance') {
    return (
      <>
        <span className={KV_TONE_CLASS.win}>{group.values.wins ?? 0}</span>-<span className={KV_TONE_CLASS.draw}>{group.values.draws ?? 0}</span>-<span className={KV_TONE_CLASS.loss}>{group.values.losses ?? 0}</span>
      </>
    )
  }
  if (key === 'formation') return <span className="text-[15px]" data-tooltip={group.formationTitle}>{group.formation ?? '–'}</span>
  const text = formatValue(key, group.values[key])
  const title = group.titles?.[key]
  return title ? <span data-tooltip={title}>{text}</span> : text
}

// ---------------------------------------------------------------------------
// Zakładka
// ---------------------------------------------------------------------------

type SquadTabProps = {
  active: boolean
  decades: boolean
  state: SquadUi
  onChange: (patch: Partial<SquadUi>, push?: boolean) => void
  // Mecze z zakresu filtrów i szukaj (tryb Rozegrane).
  matches: readonly PublicMatch[]
  // Wszystkie rozegrane mecze (debiutanci — bez filtrów) i łańcuch rotacji (filtry rodzaju meczu: Rozgrywki, Etap).
  allMatches: readonly PublicMatch[]
  chain: readonly PublicMatch[]
  // Dymki rotacji: „poprzedni mecz reprezentacji” / „poprzedni mecz z wybranych rozgrywek”.
  chainLabel: string
  flows: ReadonlyMap<number, MatchFlow>
  numbers: ReadonlyMap<number, number>
  pending: boolean
  error: string | null
  matchHref: (match: PublicMatch) => string
  // Skrót „Jedenastka →” w rozwiniętym roku / dekadzie / rozgrywkach — Mecze → Jedenastka tej grupy.
  onEleven: (grouping: 'year' | 'decade' | 'competition', id: string) => void
  desktop: boolean
  resetKey: string
}

export function useMatchSquadTab({
  active,
  decades,
  state,
  onChange,
  matches,
  allMatches,
  chain,
  chainLabel,
  flows,
  numbers,
  pending,
  error,
  matchHref,
  onEleven,
  desktop,
  resetKey,
}: SquadTabProps): { stats: SquadStats; label: string; isDefault: boolean; content: ReactNode; decadesReason: string | undefined; decadesMeaning: string } {
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set())
  const [openMatch, setOpenMatch] = useState<string | null>(null)
  const [page, setPage] = useState({ key: resetKey, count: KV_PAGE_SIZE })
  const visibleCount = page.key === resetKey ? page.count : KV_PAGE_SIZE

  const view = state.view

  // Debiutanci — wszystkie rozegrane mecze (bez filtrów); rotacja — łańcuch filtrów rodzaju meczu.
  const debuts = useMemo(() => (active ? debutMap(allMatches, flows) : new Map<number, DebutEntry[]>()), [active, allMatches, flows])
  const rotations = useMemo(() => (active ? rotationMap(chain, flows) : new Map<number, Rotation>()), [active, chain, flows])

  const scope = useMemo(() => {
    if (!active) return []
    const list: SquadEntry[] = []
    for (const match of matches) {
      const flow = flows.get(match.idx)
      if (!flow) continue
      list.push({ match, number: numbers.get(match.idx) ?? null, flow, squad: matchSquad(flow, debuts.get(match.idx), rotations.get(match.idx) ?? null) })
    }
    return list.sort((a, b) => dateValue(b.match) - dateValue(a.match))
  }, [active, matches, flows, numbers, debuts, rotations])

  const sortKeys = sortKeysOf(view)
  const defaultSort = DEFAULT_SORT[view]
  const defaultDir = DEFAULT_DIR[view]
  const sortValid = state.sort !== null && sortKeys.includes(state.sort)
  const sortKey: SquadSortKey = sortValid && state.sort ? state.sort : defaultSort
  const sortDir: SortDir = sortValid ? state.dir : defaultDir
  const fixedKeys = FIXED_KEYS[view]
  const defaultVariable = DEFAULT_VARIABLE[view]
  const phoneVariable: PhoneVariable = fixedKeys.includes(sortKey)
    ? state.show && sortKeys.includes(state.show) && !fixedKeys.includes(state.show) ? state.show : defaultVariable
    : sortKey

  const presentationAvailable = view !== 'records'
  const presentation: KvPresentation = presentationAvailable && state.as === 'chart' && (view !== 'year' || desktop) ? 'chart' : 'table'
  const chartShow: SquadChartShow = CHART_SHOW_OPTIONS.find((option) => option.key === state.cshow)?.key ?? CHART_SHOW_OPTIONS[0].key
  // „Oznacz dekady kolorem”: Wszystkie i Rekordy — dekada meczu, Wg lat / Wg dekad — dekada wiersza; widoki bez „kiedy”
  // i wykres — pole wyszarzone.
  const decadeLessRows = view === 'competition' ? 'rozgrywki'
    : view === 'minutes' ? 'przedziały minut'
      : view === 'formations' ? 'formacje'
        : null
  const decadesReason = kvDecadesReason(presentation) ?? (decadeLessRows ? kvDecadesRowsReason(decadeLessRows) : undefined)
  const decadesOn = decades && !decadesReason
  const decadesMeaning = view === 'records'
    ? 'dekada meczu z rekordem; w rozwinięciu — dekada każdego meczu'
    : view === 'year' || view === 'decade' ? `${view === 'year' ? 'dekada roku wiersza' : 'dekada wiersza'}; mecze w rozwinięciu — dekada meczu` : 'dekada, w której rozegrano mecz'
  const decadeLegend = decadesOn ? <KvDecadeLegend meaning={decadesMeaning} /> : null

  // Wszystkie: mecze w kolejności sortowania (przy tej samej wartości — nowsze wyżej).
  const listEntries = useMemo(() => {
    if (view !== 'none') return []
    const factor = sortDir === 'asc' ? 1 : -1
    const value = (entry: SquadEntry): number => {
      switch (sortKey) {
        case 'formation': return formationCode(entry.squad.formation) ?? -Infinity
        case 'subsPoland': return entry.squad.poland.length
        case 'subsRival': return entry.squad.rival.length
        case 'rotation': return entry.squad.rotation ? entry.squad.rotation.count : factor > 0 ? Infinity : -Infinity
        case 'debutants': return entry.squad.debutants.length
        default: return dateValue(entry.match)
      }
    }
    return [...scope].sort((a, b) => factor * (value(a) - value(b)) || dateValue(b.match) - dateValue(a.match))
  }, [view, scope, sortKey, sortDir])

  const groups = useMemo<SquadGroup[]>(() => {
    let list: SquadGroup[]
    if (isPeriodView(view)) list = periodGroups(scope, view)
    else if (view === 'minutes') list = minuteGroups(scope)
    else if (view === 'formations') list = formationGroups(scope)
    else return []
    const factor = sortDir === 'asc' ? 1 : -1
    const order = (group: SquadGroup) => group.values.date ?? 0
    list.sort((a, b) => factor * ((a.values[sortKey] ?? -Infinity) - (b.values[sortKey] ?? -Infinity)) || (view === 'minutes' ? order(a) - order(b) : order(b) - order(a)))
    return list
  }, [view, scope, sortKey, sortDir])

  const recordRows = useMemo(() => (view === 'records' ? RECORD_DEFS.map((def) => buildRecordRow(def, scope)) : []), [view, scope])

  const totals = useMemo(() => {
    let poland = 0
    let rival = 0
    let rotationSum = 0
    let rotationCount = 0
    let debutants = 0
    let same = 0
    let fresh = 0
    for (const entry of scope) {
      poland += entry.squad.poland.length
      rival += entry.squad.rival.length
      debutants += entry.squad.debutants.length
      const rotation = entry.squad.rotation
      if (rotation) {
        rotationSum += rotation.count
        rotationCount += 1
        if (rotation.count === 0) same += 1
        if (rotation.count === 11) fresh += 1
      }
    }
    return { matches: scope.length, poland, rival, rotationSum, rotationCount, debutants, same, fresh }
  }, [scope])

  const stats = useMemo<SquadStats>(() => {
    const dash = (label: string, title: string): KvStatsItem => ({ value: '–', label, title, filters: 'applied' })
    if (!active || scope.length === 0) {
      return [dash('Mecze', 'Mecze rozegrane (bez walkowerów)'), dash('Zmiany na mecz', 'Zmiany Polski – rywali na mecz'), dash('Rotacja', 'Rotacja składu')]
    }
    if (view === 'records') {
      const tile = (key: string, label: string): KvStatsItem => {
        const row = recordRows.find((item) => item.def.key === key)
        if (!row || !row.match || !row.value) return dash(label, row?.def.title ?? label)
        return {
          value: row.value,
          label,
          title: `${row.def.label}: ${row.value}${row.detail ? ` (${row.detail})` : ''} — ${matchTooltip(row.match)}${row.more > 0 ? `; tyle samo — jeszcze ${matchesText(row.more)}` : ''}`,
          filters: 'applied',
        }
      }
      return [tile('subsPoland', 'Najwięcej zmian Polski'), tile('debutants', 'Najwięcej debiutantów'), tile('earliest', 'Najwcześniejsza zmiana')]
    }
    if (view === 'minutes') {
      let polandWith = 0
      let rivalWith = 0
      let polandHalf = 0
      let rivalHalf = 0
      let firstSum = 0
      let firstCount = 0
      const byBucket = SUB_BUCKETS.map(() => 0)
      for (const entry of scope) {
        for (const sub of entry.flow.subs) {
          const bucket = subBucketOf(sub)
          if (!bucket) continue
          byBucket[bucket.order - 1] += 1
          if (sub.polish) {
            polandWith += 1
            if (isHalftimeSub(sub)) polandHalf += 1
          } else {
            rivalWith += 1
            if (isHalftimeSub(sub)) rivalHalf += 1
          }
        }
        const first = firstPolandSub(entry.flow)
        if (first?.minute != null) {
          firstSum += first.minute
          firstCount += 1
        }
      }
      let top = 0
      byBucket.forEach((count, index) => {
        if (count > byBucket[top]) top = index
      })
      return [
        {
          value: `${formatNumber(polandWith)}-${formatNumber(rivalWith)}`,
          label: 'Zmiany',
          title: `Zmiany Polski – rywali z minutą w danych. Pierwsza zmiana Polski — średnio w ${firstCount ? Math.round(firstSum / firstCount) : '–'}. minucie (${matchesText(firstCount)} ze zmianą)`,
          filters: 'applied',
        },
        {
          value: `${formatNumber(polandHalf)}-${formatNumber(rivalHalf)}`,
          label: 'W przerwie',
          title: `Zmiany w przerwie (zapisane w 46. minucie): Polska ${formatNumber(polandHalf)} (${formatShare(polandWith ? polandHalf / polandWith : null)} jej zmian), rywale ${formatNumber(rivalHalf)} (${formatShare(rivalWith ? rivalHalf / rivalWith : null)})`,
          filters: 'applied',
        },
        {
          value: byBucket[top] > 0 ? SUB_BUCKETS[top].label : '–',
          label: 'Najczęściej',
          title: `Przedział z największą liczbą zmian obu drużyn: ${SUB_BUCKETS[top].title.toLowerCase()} — ${subsText(byBucket[top])}`,
          filters: 'applied',
        },
      ]
    }
    if (view === 'formations') {
      const known = scope.filter((entry) => entry.squad.formation).length
      const formations = groups.length
      const top = [...groups].sort((a, b) => (b.values.matches ?? 0) - (a.values.matches ?? 0))[0]
      return [
        { value: formatNumber(known), label: 'Mecze', title: `Mecze ze znanym ustawieniem 1. składu: ${formatNumber(known)} ${matchesOf(scope.length)}. ${FORMATION_NOTE}`, filters: 'applied' },
        { value: formatNumber(formations), label: 'Formacje', title: 'Ile różnych formacji 1. składu', filters: 'applied' },
        {
          value: top?.label ?? '–',
          label: 'Najczęstsza',
          title: top ? `Najczęstsza formacja: ${top.label} — ${matchesText(top.values.matches ?? 0)} (${formatShare(top.values.share ?? null)}), ${formatPerMatch(top.values.ppm ?? null)} pkt na mecz` : 'Najczęstsza formacja',
          filters: 'applied',
        },
      ]
    }
    const rotation = average(totals.rotationSum, totals.rotationCount)
    return [
      { value: formatNumber(totals.matches), label: 'Mecze', title: `Mecze w zakresie filtrów (bez walkowerów). Debiutanci: ${formatNumber(totals.debutants)}`, filters: 'applied' },
      {
        value: `${formatPerMatch(average(totals.poland, totals.matches))}-${formatPerMatch(average(totals.rival, totals.matches))}`,
        label: 'Zmiany na mecz',
        title: `Zmiany Polski – rywali na mecz: Polska ${subsText(totals.poland)}, rywale ${subsText(totals.rival)} ${matchesIn(totals.matches)}`,
        filters: 'applied',
      },
      {
        value: formatDecimal(rotation),
        label: 'Rotacja',
        title: `Rotacja składu — średnio ilu zawodników 1. składu nie zaczynało ${chainLabel}: ${formatDecimal(rotation)} (${matchesText(totals.rotationCount)} z porównaniem). Ten sam skład: ${matchesText(totals.same)}, cały nowy: ${matchesText(totals.fresh)}. ${ROTATION_NOTE}`,
        filters: 'applied',
      },
    ]
  }, [active, scope, view, recordRows, groups, totals, chainLabel])

  // Wykresy: dane dopiero przy formie „Wykres”.
  const chartData = useMemo(() => {
    if (presentation !== 'chart') return null
    if (view === 'none') {
      let max = 0
      for (const entry of scope) max = Math.max(max, entry.squad.poland.length, entry.squad.rival.length)
      const buckets: CardCountBucket[] = Array.from({ length: max + 1 }, (_, count) => ({ key: String(count), label: String(count), poland: 0, rival: 0 }))
      for (const entry of scope) {
        buckets[entry.squad.poland.length].poland += 1
        buckets[entry.squad.rival.length].rival += 1
      }
      return { kind: 'count' as const, buckets }
    }
    if (view === 'formations') {
      const rows: ResultSplitRow[] = [...groups]
        .sort((a, b) => (b.values.matches ?? 0) - (a.values.matches ?? 0))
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
    const series: CardsChartSeries[] = [{ label: 'Polska', color: POLAND_COLOR }, { label: 'Rywale', color: RIVAL_COLOR, overlayOpacity: RIVAL_OVERLAY_OPACITY }]
    if (view === 'minutes') {
      const slots: CardsChartSlot[] = [...groups]
        .sort((a, b) => (a.values.date ?? 0) - (b.values.date ?? 0))
        .map((group) => ({
          id: group.id,
          label: group.label,
          a: group.values.poland ?? 0,
          b: group.values.rival ?? 0,
          lines: [`Polska: ${subsText(group.values.poland ?? 0)}`, `Rywale: ${subsText(group.values.rival ?? 0)}`],
        }))
      return { kind: 'bars' as const, mode: 'pairs' as const, slots, series, decimals: 0, average: null, time: false }
    }
    if (view === 'year' || view === 'decade') {
      const byStart = new Map(groups.map((group) => [Number(group.id), group]))
      const starts = [...byStart.keys()]
      const step = view === 'decade' ? 10 : 1
      const first = Math.min(...starts)
      const last = Math.max(...starts)
      const slots: CardsChartSlot[] = []
      for (let start = first; starts.length > 0 && start <= last; start += step) {
        const group = byStart.get(start)
        const n = group?.values.matches ?? 0
        const label = view === 'decade' ? `${start}–${start + 9}` : String(start)
        const value = !group ? null : chartShow === 'subs' ? group.values.pmPoland ?? null : chartShow === 'rotation' ? group.values.rotation ?? null : group.values.debutantsPm ?? null
        slots.push({
          id: String(start),
          label,
          short: view === 'decade' ? `${String(start).slice(2)}–${String(start + 9).slice(2)}` : undefined,
          note: view === 'decade' ? matchesText(n) : undefined,
          noteShort: view === 'decade' ? formatNumber(n) : undefined,
          a: value,
          b: group && chartShow === 'subs' ? group.values.pmRival ?? null : null,
          lines: group
            ? chartShow === 'subs'
              ? [matchesText(n), `Polska: ${formatPerMatch(group.values.pmPoland ?? null)} na mecz (${subsText(group.values.poland ?? 0)})`, `Rywale: ${formatPerMatch(group.values.pmRival ?? null)} na mecz (${subsText(group.values.rival ?? 0)})`]
              : chartShow === 'rotation'
                ? [`Rotacja składu: ${formatDecimal(group.values.rotation ?? null)}`, matchesText(n)]
                : [`Debiutanci na mecz: ${formatPerMatch(group.values.debutantsPm ?? null)}`, `${formatNumber(group.values.debutants ?? 0)} ${pluralPl(group.values.debutants ?? 0, ...DEBUT_WORDS)} ${matchesIn(n)}`]
            : ['Brak meczów'],
        })
      }
      const subs = chartShow === 'subs'
      return {
        kind: 'bars' as const,
        mode: subs ? ('overlay' as const) : ('total' as const),
        slots,
        series: subs ? series : [{ label: chartShow === 'rotation' ? 'Rotacja składu' : 'Debiutanci na mecz', color: SINGLE_COLOR }],
        decimals: 2,
        average: subs ? null : chartShow === 'rotation' ? average(totals.rotationSum, totals.rotationCount) : average(totals.debutants, totals.matches),
        time: view === 'year',
      }
    }
    // Wg rozgrywek: wiersze tabeli w stałej kolejności.
    const slots: CardsChartSlot[] = [...groups]
      .sort((a, b) => (b.values.date ?? 0) - (a.values.date ?? 0))
      .map((group) => ({
        id: group.id,
        label: group.label,
        short: view === 'competition' ? COMPETITION_SHORT[group.id as CompetitionKind] : undefined,
        a: group.values.pmPoland ?? null,
        b: group.values.pmRival ?? null,
        lines: [
          matchesText(group.values.matches ?? 0),
          `Polska: ${formatPerMatch(group.values.pmPoland ?? null)} na mecz (${subsText(group.values.poland ?? 0)})`,
          `Rywale: ${formatPerMatch(group.values.pmRival ?? null)} na mecz (${subsText(group.values.rival ?? 0)})`,
        ],
      }))
    return { kind: 'bars' as const, mode: 'pairs' as const, slots, series, decimals: 2, average: null, time: false }
  }, [presentation, view, scope, groups, chartShow, totals])

  // -------------------------------------------------------------------------
  // Zmiany stanu
  // -------------------------------------------------------------------------

  function change(patch: Partial<SquadUi>, push = false) {
    onChange(patch, push)
  }

  function changeSort(key: SquadSortKey) {
    const firstDir: SortDir = key === 'date' ? DEFAULT_DIR[view] : 'desc'
    const nextDir: SortDir = sortKey !== key ? firstDir : sortDir === 'desc' ? 'asc' : 'desc'
    if (key === sortKey && nextDir === sortDir) return
    const show = fixedKeys.includes(key) && phoneVariable !== defaultVariable && phoneVariable !== 'balance' ? phoneVariable : null
    if (key === defaultSort && nextDir === defaultDir) change({ sort: null, dir: 'desc', show })
    else change({ sort: key, dir: nextDir, show })
  }
  const headSort = (key: string) => changeSort(key as SquadSortKey)

  function toggleGroup(key: string) {
    setOpenGroups((previous) => {
      const next = new Set(previous)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function openFromChart(key: string, patch: Partial<SquadUi> = {}) {
    setOpenGroups((previous) => new Set(previous).add(key))
    change({ ...patch, as: 'table' }, true)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.querySelector(`[data-group="${key}"]`)?.scrollIntoView({ block: 'center' })
    }))
  }

  const headColumns = (columns: readonly StatColumn[]): KvHeadColumn[] =>
    columns.map((column) => ({ ...column, sortable: (sortKeys as readonly string[]).includes(column.key), filters: 'applied' }))

  function phoneHead(key: PhoneVariable, width: string, columns: readonly Column[]): KvHeadColumn {
    if (key === 'balance') return { key, label: 'Bilans', title: 'Bilans: zwycięstwa – remisy – porażki', width, sortable: false, filters: 'applied' }
    const column = columns.find((item) => item.key === key)
    return {
      key,
      label: PHONE_LABELS[key] ?? column?.label ?? SORT_LABELS[key],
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

  function matchValue(entry: SquadEntry, key: PhoneVariable): ReactNode {
    const { squad } = entry
    switch (key) {
      case 'formation': return <FormationValue formation={squad.formation} />
      case 'subsRival': return <CountValue value={squad.rival.length} title={rivalSubsTitle(squad.rival)} />
      case 'rotation': return <RotationValue rotation={squad.rotation} chainLabel={chainLabel} />
      case 'debutants': return <CountValue value={squad.debutants.length} title={debutsTitle(squad.debutants)} />
      default: return <CountValue value={squad.poland.length} title={polandSubsTitle(squad.poland)} />
    }
  }

  function renderMatchRow(entry: SquadEntry, index: number, kind: RowKind, place: string, nested: boolean) {
    const { match, flow, squad } = entry
    const openKey = `${place}:${match.idx}`
    const isOpen = openMatch === openKey
    const toggle = () => setOpenMatch((current) => (current === openKey ? null : openKey))
    const grid = rowGrid(kind)
    let phone: ReactNode = null
    let cells: ReactNode = null
    const subCells = (
      <ValueCells columns={SUB_COLUMNS} activeKey={kind.kind === 'all' ? sortKey : ''} values={[matchValue(entry, 'subsPoland'), matchValue(entry, 'subsRival')]} className="max-md:hidden" />
    )
    switch (kind.kind) {
      case 'all':
        cells = (
          <>
            <ValueCells columns={FORMATION_COLUMNS} activeKey={sortKey} values={[matchValue(entry, 'formation')]} className="max-md:hidden" />
            {subCells}
            <ValueCells columns={ROTATION_COLUMNS} activeKey={sortKey} values={[matchValue(entry, 'rotation')]} className="max-md:hidden" />
            <ValueCells columns={DEBUT_COLUMNS} activeKey={sortKey} values={[matchValue(entry, 'debutants')]} className="max-md:hidden" />
          </>
        )
        phone = matchValue(entry, phoneVariable)
        break
      case 'period':
        cells = (
          <>
            {subCells}
            <ValueCells columns={ROTATION_COLUMNS} activeKey="" values={[matchValue(entry, 'rotation')]} className="max-md:hidden" />
            <ValueCells columns={DEBUT_GROUP_COLUMNS} activeKey="" values={[matchValue(entry, 'debutants'), '']} className="max-md:hidden" />
          </>
        )
        phone = matchValue(entry, 'subsPoland')
        break
      case 'formation': {
        const side = match.polandSide
        const scored = goalsOfSide(match, side)
        const conceded = goalsOfSide(match, otherSide(side))
        const points = flow.outcome === 'W' ? 3 : flow.outcome === 'D' ? 1 : 0
        const pointsCell = <span data-tooltip="Punkty Polski w meczu (3 za zwycięstwo, 1 za remis; karne = remis)">{points}</span>
        cells = (
          <>
            <ValueCells columns={PPM_COLUMNS} activeKey="" values={[pointsCell]} className="max-md:hidden" />
            <ValueCells columns={GOAL_COLUMNS} activeKey="" values={[scored, conceded]} className="max-md:hidden" />
            <span className="max-md:hidden" aria-hidden />
          </>
        )
        // Telefon: to, co pokazuje kolumna zmienna grup (bramki albo punkty).
        phone = phoneVariable === 'scored' ? scored : phoneVariable === 'conceded' ? conceded : pointsCell
        break
      }
      case 'bucket': {
        const counts = bucketCounts(flow, kind.bucket)
        cells = (
          <>
            <ValueCells
              columns={BUCKET_COLUMNS}
              activeKey=""
              values={[<CountValue key="pl" value={counts.poland} />, <CountValue key="rv" value={counts.rival} />, counts.poland + counts.rival]}
              className="max-md:hidden"
            />
            <span className="max-md:hidden" aria-hidden />
          </>
        )
        phone = <span data-tooltip="Zmiany w tym przedziale: Polska – rywal">{counts.poland}-{counts.rival}</span>
        break
      }
      case 'record': {
        const record = squadRecordValue(kind.key, squad)
        cells = <RecordCell record={record} />
        phone = <span className="text-[15px] font-bold" data-tooltip={record?.detail ?? undefined}>{record?.text ?? '–'}</span>
        break
      }
    }
    return (
      <Fragment key={openKey}>
        <div
          role="button"
          tabIndex={0}
          aria-expanded={isOpen}
          aria-label={`${match.homeTeamName} – ${match.awayTeamName}, ${formatDate(match.date)}: ${isOpen ? 'zwiń' : 'rozwiń'} skład meczu`}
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
        {isOpen ? <MatchSquadDetails entry={entry} href={matchHref(match)} nested={nested} chainLabel={chainLabel} /> : null}
      </Fragment>
    )
  }

  // -------------------------------------------------------------------------
  // Tabele
  // -------------------------------------------------------------------------

  function groupHeader(first: { label: string; title: string }, sections: ReadonlyArray<{ label?: string; columns: Column[] }>, phoneFixed: SquadSortKey) {
    const all = sections.flatMap((section) => section.columns)
    return (
      <>
        <KvHeadGroup columns={[{ key: 'date', ...first, filters: 'applied' }]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="justify-self-start" />
        {sections.map((section, index) => (
          <KvHeadGroup key={index} label={section.label} columns={headColumns(section.columns)} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        ))}
        <KvHeadGroup
          columns={[phoneHead(phoneFixed, MOBILE_COL, all), phoneHead(phoneVariable, MOBILE_BALANCE_COL, all)]}
          activeKey={sortKey}
          dir={sortDir}
          onSort={headSort}
          className="md:hidden"
          sortHint
        />
      </>
    )
  }

  function renderGroup(group: SquadGroup, style: CSSProperties, sections: ReadonlyArray<{ columns: Column[] }>, phoneFixed: SquadSortKey, kind: RowKind) {
    const isOpen = openGroups.has(group.key)
    const empty = group.entries.length === 0
    const toggle = () => toggleGroup(group.key)
    const variableActive = sortKey === phoneVariable
    const variableTone = phoneVariable === 'wins' ? 'win' : phoneVariable === 'draws' ? 'draw' : phoneVariable === 'losses' ? 'loss' : undefined
    const eleven = isOpen && (view === 'year' || view === 'decade' || view === 'competition') ? view : null
    const what = view === 'year' ? `w roku ${group.label}` : view === 'decade' ? `w dekadzie ${group.label}` : `w grupie „${group.label}”`
    return (
      <Fragment key={group.key}>
        <div
          role={empty ? undefined : 'button'}
          tabIndex={empty ? undefined : 0}
          aria-expanded={empty ? undefined : isOpen}
          onClick={empty ? undefined : toggle}
          onKeyDown={empty ? undefined : keyboardToggle(toggle)}
          className={`${empty ? `${ROW_BASE} pl-1 md:pl-2` : GROUP_ROW_CLASS} ${kvGroupRowClass(isOpen)}`}
          style={style}
          data-group={group.key}
          {...kvDecadeAttr(decadesOn && (view === 'year' || view === 'decade') && !isOpen, decadeOfYear(Number(group.id)))}
        >
          <span className="flex min-w-0 items-center gap-1.5 whitespace-nowrap pl-1 text-[17px] font-bold tabular-nums">
            <span className="min-w-0 truncate" data-tooltip={group.title}>{group.label}</span>
            {empty ? null : <KvExpandChevron open={isOpen} />}
          </span>
          {sections.map((section, index) => (
            <ValueCells key={index} columns={section.columns} activeKey={sortKey} values={section.columns.map((column) => groupCell(group, column.key))} className="max-md:hidden" />
          ))}
          <div className="flex md:hidden">
            <span className={`shrink-0 text-center text-[16px] tabular-nums ${sortKey === phoneFixed ? 'font-bold' : 'font-semibold'} ${toneClass(undefined, sortKey === phoneFixed)}`} style={{ width: MOBILE_COL }}>
              {groupCell(group, phoneFixed)}
            </span>
            <KvDivider className="h-5 self-center" />
            <span className={`shrink-0 text-center text-[16px] tabular-nums ${variableActive ? 'font-bold' : 'font-semibold'} ${toneClass(variableTone, variableActive)}`} style={{ width: MOBILE_BALANCE_COL }}>
              {groupCell(group, phoneVariable)}
            </span>
          </div>
        </div>
        {eleven ? (
          <KvExpansionActions>
            <KvElevenShortcut title={`Jedenastka: najczęściej grający Polacy ${what}, w najczęstszej formacji (zakładka Mecze)`} onClick={() => onEleven(eleven, group.id)} />
          </KvExpansionActions>
        ) : null}
        {isOpen ? [...group.entries].sort((a, b) => dateValue(b.match) - dateValue(a.match)).map((entry, index) => renderMatchRow(entry, index, kind, group.key, true)) : null}
      </Fragment>
    )
  }

  function mobileSort() {
    if (sortKeys.length === 0) return null
    const options: KvMobileSortOption<SquadSortKey>[] = sortKeys.map((key) => ({
      key,
      label: key === 'date' ? FIRST_LABELS[view] : view === 'minutes' && (key === 'poland' || key === 'rival' || key === 'total') ? SORT_LABELS[key].replace(')', ' w przedziale)') : SORT_LABELS[key],
      order: key === 'date' ? FIRST_ORDER[view] : key === 'formation' ? FIRST_ORDER.formations : undefined,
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

  function renderAll() {
    const visible = listEntries.slice(0, visibleCount)
    const grid = rowGrid({ kind: 'all' })
    const header = (
      <>
        <span className="max-md:hidden" />
        <KvHeadGroup columns={[{ key: 'date', label: 'Data', title: 'Data meczu' }]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="justify-self-start" />
        <span className="@container min-w-0 self-end pb-0.5" {...infoTooltip('Mecze rozegrane (bez walkowerów)', undefined, null)}>
          <KvHeadCount count={listEntries.length} words={MATCH_WORDS} className="hidden truncate text-[12px] @min-[3.75rem]:block" />
          <span className="block truncate text-[12px] font-semibold text-[var(--kv-text-muted)] @min-[3.75rem]:hidden">{formatNumber(listEntries.length)}</span>
        </span>
        <KvHeadGroup columns={[{ key: 'score', label: 'Wynik', title: 'Wynik meczu (ramka: zielona — zwycięstwo Polski, czerwona — porażka)', sortable: false }]} activeKey={sortKey} dir={sortDir} onSort={headSort} />
        <KvHeadGroup columns={headColumns(FORMATION_COLUMNS)} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup label="Zmiany w meczu" columns={headColumns(SUB_COLUMNS)} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={headColumns(ROTATION_COLUMNS)} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={headColumns(DEBUT_COLUMNS)} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={[phoneHead(phoneVariable, MOBILE_WIDE_COL, [...FORMATION_COLUMNS, ...SUB_COLUMNS, ...ROTATION_COLUMNS, ...DEBUT_COLUMNS])]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="md:hidden" sortHint />
      </>
    )
    return (
      <>
        {mobileSort()}
        {decadeLegend}
        <MatchTable
          gridStyle={grid.style}
          minRem={grid.minRem}
          header={header}
          rows={visible.map((entry, index) => renderMatchRow(entry, index, { kind: 'all' }, 'list', false))}
          remaining={listEntries.length - visible.length}
          onMore={() => setPage({ key: resetKey, count: visibleCount + KV_PAGE_SIZE })}
        />
      </>
    )
  }

  function renderRecords() {
    const valueTitle = 'Wartość rekordu: liczba zmian, minuta zmiany, liczba debiutantów, liczba meczów albo długość serii'
    const header = (
      <>
        <KvHeadGroup columns={[{ key: 'record', label: 'Rekord', title: 'Rekordy meczów z listy (te same filtry i szukaj) w stałej kolejności; rozwinięcie — mecze najbliżej rekordu', sortable: false, filters: 'applied' }]} activeKey={null} dir="desc" onSort={headSort} className="justify-self-start" />
        <KvHeadGroup columns={[{ key: 'value', label: 'Wartość', title: valueTitle, width: '6.5rem', sortable: false }]} activeKey={null} dir="desc" onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={[{ key: 'match', label: 'Mecz', title: 'Mecz z rekordem — przy kilku z tą samą wartością najnowszy; „+2” — tyle samo jeszcze w innych meczach (w dymku). Liczba meczów — ostatni taki mecz; seria — jej mecze', sortable: false }]} activeKey={null} dir="desc" onSort={headSort} className="justify-self-start max-md:hidden" />
        <KvHeadGroup columns={[{ key: 'value', label: 'Wartość', title: valueTitle, width: MOBILE_BALANCE_COL, sortable: false }]} activeKey={null} dir="desc" onSort={headSort} className="md:hidden" />
      </>
    )
    const rows = recordRows.map((row) => {
      const { def, match } = row
      const key = `records-${def.key}`
      const expandable = row.open.length > 0
      const isOpen = expandable && openGroups.has(key)
      const toggle = () => toggleGroup(key)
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
              {row.phoneLine ? <span className="block truncate text-[12px] text-[var(--kv-text-muted)] md:hidden">{row.phoneLine}</span> : null}
            </span>
            <span className="flex justify-center whitespace-nowrap text-[18px] font-bold tabular-nums">
              {row.value === null ? <span className="text-[var(--kv-text-subtle)]">–</span> : <><span className="max-md:hidden">{row.value}</span><span className="md:hidden">{row.phoneValue}</span></>}
            </span>
            <span className="flex min-w-0 items-center gap-2 max-md:hidden">
              {match ? (
                <>
                  <span className="kv-chip inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">{formatDate(match.date)}</span>
                  <span className="min-w-0 truncate text-[15px]" data-tooltip={row.tooltip}>
                    <span className="font-semibold">{row.name ?? `${match.homeTeamName} – ${match.awayTeamName}`}</span>
                    {row.detail ? <span className="text-[var(--kv-text-muted)]"> · {row.detail}</span> : null}
                  </span>
                  {row.more > 0 ? <span className="shrink-0 text-[13px] font-semibold text-[var(--kv-text-muted)]" data-tooltip={row.moreTitle}>+{row.more}</span> : null}
                </>
              ) : (
                <span className="min-w-0 truncate text-[14px] text-[var(--kv-text-subtle)]">{row.note}</span>
              )}
            </span>
          </div>
          {isOpen ? row.open.map((entry, index) => renderMatchRow(entry, index, { kind: 'record', key: def.record }, key, true)) : null}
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
    if (isPeriodView(view)) {
      const first = view === 'year'
        ? { label: 'Rok', title: 'Rok rozegrania meczów' }
        : view === 'decade'
          ? { label: 'Dekada', title: 'Dekada rozegrania meczów (1921–1930, 1931–1940…)' }
          : { label: 'Rozgrywki', title: 'Rozgrywki — turnieje finałowe, eliminacje i baraże MŚ i ME razem (baraże także Ligi Narodów), Liga Narodów, inne, towarzyskie. Kolejność stała: ▼ od turniejów, ▲ odwrotnie' }
      const sections = [
        { columns: GROUP_COUNT_COLUMNS },
        { columns: GROUP_FORMATION_COLUMNS },
        { label: 'Zmiany na mecz', columns: PM_COLUMNS },
        { columns: GROUP_ROTATION_COLUMNS },
        { label: 'Debiutanci', columns: DEBUT_GROUP_COLUMNS },
      ]
      return (
        <>
          {mobileSort()}
          {decadeLegend}
          <MatchTable gridStyle={PERIOD_GRID} minRem={PERIOD_MIN_REM} header={groupHeader(first, sections, 'matches')} rows={groups.map((group) => renderGroup(group, PERIOD_GRID, sections, 'matches', { kind: 'period' }))} />
        </>
      )
    }
    if (view === 'minutes') {
      const first = { label: 'Minuty', title: 'Przedział minut zmiany: po 15 minut, doliczony czas — w ostatnim przedziale połowy (45+2′ w 31–45+), przerwa (zmiany zapisane w 46. minucie) i dogrywka osobno; zmiany bez minuty w danych — poza tabelą. Kolejność stała: ▲ od 1. minuty, ▼ od końca meczu' }
      const sections = [{ label: 'Zmiany', columns: BUCKET_COLUMNS }, { label: 'Udział', columns: SHARE_COLUMNS }]
      return (
        <>
          {mobileSort()}
          <MatchTable
            gridStyle={MINUTE_GRID}
            minRem={MINUTE_MIN_REM}
            header={groupHeader(first, sections, 'poland')}
            rows={groups.map((group) => renderGroup(group, MINUTE_GRID, sections, 'poland', { kind: 'bucket', bucket: group.id }))}
          />
        </>
      )
    }
    const first = { label: 'Formacja', title: `${FORMATION_NOTE}; rozwinięcie — mecze w tej formacji. Kolejność: ▼ od najwięcej obrońców, ▲ od najmniej` }
    const sections = [
      { columns: FORMATION_COUNT_COLUMNS },
      { label: 'Bilans', columns: BALANCE_COLUMNS },
      { columns: PPM_COLUMNS },
      { label: 'Bramki', columns: GOAL_COLUMNS },
      { columns: LAST_COLUMNS },
    ]
    return (
      <>
        {mobileSort()}
        <MatchTable gridStyle={FORMATIONS_GRID} minRem={FORMATIONS_MIN_REM} header={groupHeader(first, sections, 'matches')} rows={groups.map((group) => renderGroup(group, FORMATIONS_GRID, sections, 'matches', { kind: 'formation' }))} />
      </>
    )
  }

  function renderChart() {
    if (!chartData) return null
    if (chartData.kind === 'count') {
      return <CardCountChart buckets={chartData.buckets} matches={scope.length} title="Mecze według liczby zmian — Polska i rywal" words={SUB_WORDS} verb="zrobili" colors={{ poland: POLAND_COLOR, rival: RIVAL_COLOR }} />
    }
    if (chartData.kind === 'split') {
      return <ResultSplitChart title="Wyniki Polski według formacji 1. składu" rows={chartData.rows} onSelect={(id) => openFromChart(`formations-${id}`)} />
    }
    const title = view === 'minutes'
      ? 'Zmiany w przedziałach minut'
      : view === 'year' || view === 'decade'
        ? chartShow === 'subs' ? 'Zmiany na mecz — Polska i rywale' : chartShow === 'rotation' ? 'Rotacja składu — nowi w 1. składzie na mecz' : 'Debiutanci na mecz'
        : 'Zmiany na mecz — Polska i rywale'
    const period = view === 'year' ? 'roku' : view === 'decade' ? 'dekady' : view === 'minutes' ? 'przedziału' : 'kolumny'
    const selectWhat = view === 'year' ? 'mecze z tego roku' : view === 'decade' ? 'mecze z tej dekady' : view === 'minutes' ? 'mecze ze zmianą w tym przedziale' : 'te mecze'
    return (
      <CardsBarsChart
        title={title}
        mode={chartData.mode}
        slots={chartData.slots}
        series={chartData.series}
        decimals={chartData.decimals}
        average={chartData.average}
        time={chartData.time}
        touchWord={period}
        selectWhat={selectWhat}
        onSelect={(id) => openFromChart(`${view}-${id}`)}
        ariaLabel={title}
      />
    )
  }

  function renderBody() {
    if (error) return <KvPanelMessage>{`Nie udało się wczytać składów meczów (${error}). Odśwież stronę.`}</KvPanelMessage>
    if (pending) return <KvPanelMessage>Wczytywanie składów meczów…</KvPanelMessage>
    if (scope.length === 0) return <KvPanelMessage>Brak meczów pasujących do filtrów.</KvPanelMessage>
    if (presentation === 'chart') return renderChart()
    if (view === 'none') return renderAll()
    if (view === 'records') return renderRecords()
    return renderGroups()
  }

  // -------------------------------------------------------------------------
  // Paski
  // -------------------------------------------------------------------------

  const viewBar = (
    <KvViewBar<SquadView>
      ariaLabel="Pokaż — skład"
      active={view}
      onChange={(next) => {
        if (next === view) return
        change({ view: next, as: 'table', cshow: null, sort: null, dir: 'desc', show: null })
      }}
      options={VIEW_OPTIONS}
      presentation={presentationAvailable ? (
        <KvPresentationSwitch
          active={presentation}
          options={[{ key: 'chart', title: chartTitleOf(view), desktopOnly: view === 'year' }]}
          onChange={(next) => change(next === 'chart' ? { as: 'chart', cshow: null } : { as: 'table' })}
        />
      ) : undefined}
    />
  )
  const chartBarOptions = view === 'records' ? [] : CHART_BAR_OPTIONS[view]
  const chartBarActive = view === 'year' || view === 'decade' ? chartShow : chartBarOptions[0]?.key ?? null
  const chartBar = presentation === 'chart' && chartBarOptions.length > 0 ? (
    <KvViewBar<string>
      label="Na wykresie"
      ariaLabel="Na wykresie — co pokazać"
      active={chartBarActive}
      onChange={(next) => {
        const option = chartBarOptions.find((item) => item.key === next)
        if (option && next !== chartBarActive) change(option.patch)
      }}
      options={chartBarOptions}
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
