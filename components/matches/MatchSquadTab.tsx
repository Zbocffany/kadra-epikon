'use client'

// Mecze → Skład (2026-12-22, propozycja zaakceptowana przez użytkownika; uwagi testerów: „liczba zmian w meczu”,
// „stabilność składu wg lat i mecze jeden po drugim z najmniejszą i największą liczbą zmian”, „wykres debiuty na mecz wg
// lat”): skład Polski w meczach, liczony w przeglądarce z przebiegów — zbiór „podsumowanie meczu” w formacie 5 (migracja
// 100; lib/public/matches/squad.ts). Moduł zakładki karty Mecze (PublicMatchesV2), zbudowany jak Kartki
// (MatchCardsTab): stan w adresie (`parseSquadUi` / `writeSquadUi` — te same nazwy parametrów), pasek „Pokaż”, belki,
// tabele, ramka i wykresy. Filtry, szukaj i układ karty — PublicMatchesV2.
//
// Nazwy jak u Trenerów: „Zmiany” = zmiany w trakcie meczu, „Rotacja składu” = zmiany w 1. składzie z meczu na mecz.
// Rotacja — dwa tryby (decyzje użytkownika 2026-12-22, etap 2): mecz po meczu (domyślnie, poprzedni mecz reprezentacji)
// i ☑ „Rotacja w edycji” w pasku Pokaż (`rot=ed`; mecz MŚ / ME / LN — z poprzednim meczem tej samej edycji i fazy,
// towarzyski i IO — z poprzednim meczem; lib/public/matches/editions.ts). Tryb widać w kafelku, tytule wykresu i dymkach.
// Filtry i szukaj tylko ukrywają wiersze. Debiutanci — pierwszy mecz na boisku, bez filtrów.
//
// Widoki (pasek „Pokaż”, spójnie z Golami i Kartkami; bez Dom / wyjazd — decyzja użytkownika 2026-12-22: zmiany i rotacja
// prawie nie zależą od miejsca meczu, różnice robi udział meczów towarzyskich):
// - Wszystkie — mecz · Doświadczenie · Zmiany w meczu: Polska · Rywal · Rotacja · Debiutanci (nazwiska w dymkach;
//   doświadczenie zamiast formacji — decyzja użytkownika 2026-12-22: sortowanie po formacji niewiele dawało, formacje
//   mają własny widok); rozwinięcie — 1. skład linia po linii (formacja, kapitan, debiutanci), zmiany Polski po kolei,
//   minuty zmian rywala, kto doszedł do składu i kto wypadł. Wykres — Mecze wg liczby zmian (Polska w górę, rywal w dół).
// - Rekordy — jak w Kartkach (liczone z bieżącej listy; rozwinięcie — mecze najbliżej rekordu); rotacja — liczba meczów
//   z całym nowym i z tym samym składem (bez takiego meczu — najbliższy wynik) i najdłuższa seria tym samym składem
//   (uwagi użytkownika 2026-12-22: „11” i „0” jako wartości rekordu nic nie mówiły); zmiana bramkarza — liczba meczów;
//   najbardziej i najmniej doświadczony skład (prośby użytkownika 2026-12-22).
// - Zmiennicy (zamiast Wg minut, decyzje użytkownika 2026-12-22) — belka „Zmiennicy”: Gole i asysty (na start) — mecze
//   z golem albo asystą zmiennika Polski: Gole · Asysty · Bez nich (wynik bez goli zmienników) · Pkt (ile punktów dały;
//   kolejność ▼ od najwięcej); kafelki — gole i asysty zmienników, punkty z ich goli; wykres — Co zmieniły ich gole
//   (porażka → wygrana, remis → wygrana, porażka → remis, wygrana i bez nich, porażka mimo nich). Wg minut — dawny widok:
//   zmiany Polski i rywali w przedziałach po 15 minut, przerwa (46. minuta) osobno. Na wykresie belka „Zmiennicy” znika —
//   wybór w belce „Na wykresie” (jak Kartki → Czerwone). Gol zmiennika — jak Piłkarze → Gole → Z ławki (squad.ts → benchOf).
//   Rozwinięcie meczu (każdy widok): przy zmienniku — gol i asysta z minutą, pod zmianami — ile punktów dały jego gole.
// - Wg lat / Wg dekad / Wg rozgrywek — Mecze · Zawodnicy · Formacja (najczęstsza) · Doświadczenie (występy 1. składu
//   przed meczem, średnio) · Zmiany na mecz · Rotacja (średnio) · Debiutanci (razem, na mecz); rozwinięcie — mecze (lata,
//   dekady, rozgrywki: na górze skrót „Jedenastka →” do Mecze → Jedenastka tej grupy). Wykres Wg lat / Wg dekad — belka
//   „Na wykresie”: Zmiany na mecz (słupki nałożone) · Rotacja składu · Doświadczenie (dwie linie na zawodnika: 1. skład
//   i zmiennicy — makieta użytkownika 2026-12-22) · Debiutanci na mecz (słupki i średnia); Wg lat — pole „Wygładź”
//   przy każdym z czterech (rok ± 2 lata z sum — pooledSums, lib/public/smoothing.ts; zasady — copilot-instructions §28).
//   Wykres Wg rozgrywek — Zmiany na mecz · Doświadczenie (1. skład i zmiennicy obok siebie, na zawodnika — prośba
//   użytkownika: „czy na turniejach są większe doświadczenia niż w towarzyskich”) · Debiutanci na mecz; bez rotacji
//   (etap 2).
// - Wg doświadczenia (prośba użytkownika 2026-12-22) — przedziały co 10 występów przed meczem średnio na zawodnika
//   1. składu (najpierw po 100 razem — użytkownik wolał średnią na piłkarza): Mecze ·
//   % meczów · % o stawkę · Z R P · Pkt/mecz · Bramki (średnio na mecz) · Na zawodnika (średnio; mecz w rozwinięciu —
//   jego liczba; zamiast kolumny „Występy”, która „nic nie wnosiła” — uwaga użytkownika). Wykres — belka „Na wykresie”:
//   Punkty na mecz (przyciski Słupki / Linia — 2026-12-23: słupki przedziałów i średnia albo płynna linia: punkty ze 100
//   meczów o najbliższym doświadczeniu z pasmem niepewności, bez sztywnych przedziałów — makieta użytkownika;
//   MovingAverageChart; oś 0–3 w obu formach; wcześniej osobny wykres „Średnia punktów — wygładzona”, potem pole
//   Wygładź) · Wyniki Z / R / P (100%) ·
//   Przedziały w dekadach (100% w dekadzie — jak doświadczenie zmieniało się z latami; ShareSplitChart).
// Kolory wykresów Polska / rywal — jak w Golach: zieleń i czerwień (rywal nałożony — bladoczerwony z kreską; uwaga
// użytkownika 2026-12-22: szarość na zieleni przy prawie równych liczbach dawała wyblakły słupek).
// - Formacje — formacja 1. składu: Mecze · % meczów · Z R P · Pkt/mecz · Bramki (średnio na mecz, sumy w dymkach) ·
//   Ostatnio. Wykres — Z / R / P (100%).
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
import { AssistIcon, GoalIcon } from '@/components/icons'
import type { CardCountBucket, CardsChartSeries, CardsChartSlot } from '@/components/matches/CardsCharts'
import type { ResultSplitRow, SharePart, ShareSplitRow } from '@/components/matches/ResultsCharts'
import type { SubTimingRow } from '@/components/matches/SubTimingChart'
import MatchTimeline from '@/components/matches/MatchTimeline'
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
import type { TournamentMarks } from '@/lib/public/matches/tournaments'
import type { RecordValue } from '@/lib/public/matches/goals'
import { decadeStartForYear } from '@/lib/public/matches/periods'
import type { FlowSub, MatchFlow, ResultState } from '@/lib/public/matches/results'
import {
  BENCH_EFFECTS,
  BENCH_OUTCOME_WORDS,
  benchGoalLine,
  debutLine,
  debutMap,
  EXPERIENCE_BUCKETS,
  experienceBucketOf,
  experienceLine,
  experienceMap,
  experiencePerPlayer,
  firstPolandSub,
  FULL_XI,
  isHalftimeSub,
  keeperIds,
  lineupLines,
  matchSquad,
  playersUsed,
  rotationMap,
  sameLineupRuns,
  SUB_BUCKETS,
  subBucketOf,
  subLine,
  subStateOf,
  squadRecordValue,
  type Bench,
  type DebutEntry,
  type Experience,
  type MatchSquad,
  type Rotation,
  type RotationGap,
  type SquadRecordKey,
} from '@/lib/public/matches/squad'
import { formatGoalMinute, type SummaryPerson } from '@/lib/public/matches/summary'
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
  type PooledSums,
} from '@/lib/public/smoothing'
import type { PlayerPosition } from '@/lib/public/players/players'
import { shortDisplayName } from '@/lib/public/people'

// ---------------------------------------------------------------------------
// Stan w adresie
// ---------------------------------------------------------------------------

// 'subs' — Zmiennicy → Gole i asysty, 'minutes' — Zmiennicy → Wg minut (jeden przycisk „Zmiennicy” w pasku Pokaż).
export type SquadView = 'none' | 'records' | 'subs' | 'minutes' | 'year' | 'decade' | 'competition' | 'experience' | 'formations'
export const SQUAD_VIEWS: readonly SquadView[] = ['none', 'records', 'subs', 'minutes', 'year', 'decade', 'competition', 'experience', 'formations']
// Na wykresie — Wg lat / Wg dekad: zmiany na mecz (Polska i rywale, słupki nałożone), rotacja składu, doświadczenie
// (1. skład i zmiennicy), debiutanci na mecz; Wg doświadczenia: punkty na mecz (z polem Wygładź — płynna linia), wyniki
// Z / R / P, przedziały w dekadach.
// Zmiennicy → Wg minut: 'sides' — zmiany Polski i rywali w przedziałach, 'when' — kiedy Polska zmienia (wynik w chwili zmiany).
type SquadChartShow = 'subs' | 'rotation' | 'experience' | 'debuts' | 'ppm' | 'split' | 'decades' | 'sides' | 'when'
const CHART_SHOW_KEYS: readonly SquadChartShow[] = ['subs', 'rotation', 'experience', 'debuts', 'ppm', 'split', 'decades', 'sides', 'when']
// Widoki z belką wyboru wykresu (`cshow`): wykresy widoku, pierwszy — na start.
const PERIOD_CHARTS: readonly SquadChartShow[] = ['subs', 'rotation', 'experience', 'debuts']
// Wg rozgrywek — rotacja od etapu 2 (z polem „Rotacja w edycji” — stabilność składu w turniejach i eliminacjach).
const COMPETITION_CHARTS: readonly SquadChartShow[] = ['subs', 'rotation', 'experience', 'debuts']
const CHART_SHOW_BY_VIEW: Partial<Record<SquadView, readonly SquadChartShow[]>> = { year: PERIOD_CHARTS, decade: PERIOD_CHARTS, competition: COMPETITION_CHARTS, experience: ['ppm', 'split', 'decades'], minutes: ['sides', 'when'] }
type SortDir = 'asc' | 'desc'
// `date` — pierwsza kolumna widoku (data, rok, dekada, rozgrywki, przedział minut, formacja).
type SquadSortKey =
  | 'date' | 'formation' | 'subsPoland' | 'subsRival' | 'rotation' | 'debutants' | 'matches' | 'players' | 'pmPoland' | 'pmRival'
  | 'debutantsPm' | 'poland' | 'rival' | 'total' | 'sharePoland' | 'shareRival' | 'share' | 'wins' | 'draws' | 'losses' | 'ppm'
  | 'scored' | 'conceded' | 'last' | 'experience' | 'perPlayer' | 'competitive' | 'benchGoals' | 'benchAssists' | 'benchWithout' | 'benchPoints'
const SORT_KEYS: readonly SquadSortKey[] = [
  'date', 'formation', 'subsPoland', 'subsRival', 'rotation', 'debutants', 'matches', 'players', 'pmPoland', 'pmRival', 'debutantsPm',
  'poland', 'rival', 'total', 'sharePoland', 'shareRival', 'share', 'wins', 'draws', 'losses', 'ppm', 'scored', 'conceded', 'last',
  'experience', 'perPlayer', 'competitive', 'benchGoals', 'benchAssists', 'benchPoints',
]

export type SquadUi = {
  view: SquadView
  sort: SquadSortKey | null
  dir: SortDir
  show: SquadSortKey | null
  as: 'table' | 'chart'
  cshow: SquadChartShow | null
  // ☑ „Wygładź” (wykresy Wg lat): rok ± 2 lata — przełącznik, zostaje przy zmianie widoku.
  smooth: boolean
  // Forma „Linia” (przyciski Słupki / Linia, Wg doświadczenia → Punkty na mecz; `line=1`): płynna linia zamiast słupków.
  line: boolean
  // ☑ „Rotacja w edycji” (pasek Pokaż, `rot=ed`): rotacja w obrębie edycji MŚ / ME / LN; zostaje przy zmianie widoku.
  rotEd: boolean
}

export const DEFAULT_SQUAD_UI: SquadUi = { view: 'none', sort: null, dir: 'desc', show: null, as: 'table', cshow: null, smooth: false, line: false, rotEd: false }

function asSortKey(value: string | null): SquadSortKey | null {
  return value && (SORT_KEYS as readonly string[]).includes(value) ? (value as SquadSortKey) : null
}

export function parseSquadUi(params: URLSearchParams): SquadUi {
  const rawView = params.get('view')
  const cshow = params.get('cshow')
  // Dawny wykres „Średnia punktów — wygładzona” (`cshow=rolling`, do 2026-12-23) — Punkty na mecz w formie Linia.
  const legacyRolling = cshow === 'rolling'
  return {
    view: SQUAD_VIEWS.find((view) => view === rawView) ?? 'none',
    sort: asSortKey(params.get('sort')),
    dir: params.get('dir') === 'asc' ? 'asc' : 'desc',
    show: asSortKey(params.get('show')),
    as: params.get('as') === 'chart' ? 'chart' : 'table',
    cshow: legacyRolling ? 'ppm' : CHART_SHOW_KEYS.find((key) => key === cshow) ?? null,
    smooth: params.get('smooth') === '1',
    line: legacyRolling || params.get('line') === '1',
    rotEd: params.get('rot') === 'ed',
  }
}

export function writeSquadUi(params: URLSearchParams, state: SquadUi) {
  if (state.view !== 'none') params.set('view', state.view)
  if (state.sort) params.set('sort', state.sort)
  if (state.sort && state.dir === 'asc') params.set('dir', 'asc')
  if (state.show) params.set('show', state.show)
  if (state.as === 'chart') params.set('as', 'chart')
  const charts = CHART_SHOW_BY_VIEW[state.view]
  if (state.as === 'chart' && charts && state.cshow && charts.includes(state.cshow) && state.cshow !== charts[0]) params.set('cshow', state.cshow)
  if (state.smooth && state.as === 'chart' && state.view === 'year') params.set('smooth', '1')
  if (state.line && state.as === 'chart' && state.view === 'experience' && (state.cshow === null || state.cshow === 'ppm')) params.set('line', '1')
  if (state.rotEd) params.set('rot', 'ed')
}

// ---------------------------------------------------------------------------
// Dane
// ---------------------------------------------------------------------------

// gap — powód braku porównania w rotacji (dymek „–”); null, gdy mecz ma rotację.
type SquadEntry = { match: PublicMatch; number: number | null; flow: MatchFlow; squad: MatchSquad; gap: RotationGap | null }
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
  // Wg lat / dekad (wykres Doświadczenie): sumy do liczb na zawodnika — występy 1. składu i mecze z pełnym składem,
  // występy zmienników i ich wejścia z ławki (wygładzanie liczy z sum sąsiednich lat).
  experienceRaw?: { caps: number; lineups: number; benchCaps: number; benchPlayers: number }
  // Wg lat / dekad (wykres Rotacja składu, Wygładź): nowi w 1. składzie razem i mecze z porównaniem.
  rotationRaw?: { sum: number; count: number }
  // Wg minut (mapa „Kiedy Polska zmienia”): zmiany Polski w przedziale według wyniku w chwili zmiany.
  when?: Record<ResultState, number>
}

// Występy przed meczem na zawodnika: 1. skład i zmiennicy (null — brak danych).
const perStarterOf = (raw: SquadGroup['experienceRaw']) => (raw && raw.lineups ? raw.caps / (FULL_XI * raw.lineups) : null)
const perSubOf = (raw: SquadGroup['experienceRaw']) => (raw && raw.benchPlayers ? raw.benchCaps / raw.benchPlayers : null)
// Dymek słupka / punktu Doświadczenie (Wg lat, Wg dekad, Wg rozgrywek): 1. skład i zmiennicy na zawodnika.
function experienceSlotLines(group: SquadGroup): string[] {
  const experienceValue = group.values.experience ?? null
  const ownSub = perSubOf(group.experienceRaw)
  const subsUsed = group.experienceRaw?.benchPlayers ?? 0
  const lineups = group.experienceRaw?.lineups ?? 0
  const n = group.values.matches ?? 0
  return [
    experienceValue !== null
      ? `1. skład: śr. ${experiencePerPlayer(experienceValue)} występu w kadrze na zawodnika (razem ${capsText(Math.round(experienceValue))} na mecz)`
      : '1. skład: brak pełnego składu w danych',
    ownSub !== null
      ? `Zmiennicy: śr. ${formatDecimal(ownSub, 1)} występu na zawodnika (${formatNumber(subsUsed)} ${pluralPl(subsUsed, 'wejście', 'wejścia', 'wejść')} z ławki)`
      : 'Zmiennicy: nikt nie wszedł z ławki w meczach z pełnym składem',
    lineups < n ? `${matchesText(n)}, z pełnym 1. składem w danych — ${formatNumber(lineups)}` : matchesText(n),
  ]
}

const MATCH_WORDS = ['mecz', 'mecze', 'meczów'] as const
const SUB_WORDS = ['zmiana', 'zmiany', 'zmian'] as const
const PLAYER_WORDS = ['zawodnik', 'zawodnicy', 'zawodników'] as const
const DEBUT_WORDS = ['debiutant', 'debiutanci', 'debiutantów'] as const
const CAP_WORDS = ['występ', 'występy', 'występów'] as const
// Polska i rywal jak w Golach (zieleń i czerwień; nałożony słupek rywala — krycie czerwieni z Goli), jedna liczba
// (rotacja, debiutanci) — zieleń wykresów.
const POLAND_COLOR = 'var(--kv-chart-win)'
const RIVAL_COLOR = 'var(--kv-chart-loss)'
const RIVAL_OVERLAY_OPACITY = 'var(--kv-chart-overlay-opacity, 0.3)'
const SINGLE_COLOR = 'var(--kv-chart-mark)'
// Doświadczenie Wg lat / dekad: 1. skład — zieleń (linia ciągła), zmiennicy — błękit (przerywana); para kolorów z wykresów
// Dom / wyjazd (sprawdzona dla daltonistów).
const EXPERIENCE_SERIES: CardsChartSeries[] = [{ label: '1. skład', color: 'var(--kv-chart-home)' }, { label: 'Zmiennicy (z ławki)', color: 'var(--kv-chart-away)' }]
// ☑ Wygładź (Wg lat): z czego liczona jest liczba wykresu (dymek pola).
// Wg doświadczenia → Punkty na mecz: przyciski formy (Słupki / Linia).
const LINE_FORMS = chartFormOptions('punkty na mecz w przedziałach co 10 występów na zawodnika, pod osią liczba meczów', matchWindowText('doświadczeniu 1. składu'))
const SMOOTH_WHAT: Record<'subs' | 'rotation' | 'experience' | 'debuts', string> = {
  subs: 'zmiany i mecze',
  rotation: 'nowi w 1. składzie i mecze z porównaniem',
  experience: 'występy i zawodnicy (1. skład, zmiennicy)',
  debuts: 'debiutanci i mecze',
}
// Przedziały w dekadach: jedna barwa (zieleń wyników) zmieszana z tłem wiersza — od jasnej (najmniej doświadczeni) do
// pełnej (najbardziej); w jasnym motywie zieleń ciemna, w ciemnym — jaskrawa (więcej = jaśniej). Napis na dwóch
// najmocniejszych — kolor napisu na zieleni wykresów, na reszcie — tekst strony (kontrast w obu motywach).
const EXPERIENCE_STRENGTHS = [20, 36, 52, 68, 84, 100]
const EXPERIENCE_PARTS: SharePart[] = EXPERIENCE_BUCKETS.map((bucket, index) => ({
  key: bucket.key,
  label: bucket.short,
  name: `średnio ${bucket.label} występów na zawodnika`,
  color: `color-mix(in srgb, var(--kv-chart-win) ${EXPERIENCE_STRENGTHS[index] ?? 100}%, var(--kv-row-bg))`,
  ink: (EXPERIENCE_STRENGTHS[index] ?? 100) >= 84 ? 'var(--kv-chart-win-ink)' : 'var(--kv-text)',
}))

const matchesText = (count: number) => `${formatNumber(count)} ${pluralPl(count, ...MATCH_WORDS)}`
const subsText = (count: number) => `${formatNumber(count)} ${pluralPl(count, ...SUB_WORDS)}`
const capsText = (count: number) => `${formatNumber(count)} ${pluralPl(count, ...CAP_WORDS)}`
const matchesIn = (count: number) => `w ${formatNumber(count)} ${count === 1 ? 'meczu' : 'meczach'}`
const matchesOf = (count: number) => `z ${formatNumber(count)} ${count === 1 ? 'meczu' : 'meczów'}`
const ppmOf = (wins: number, draws: number, matches: number) => (matches ? (3 * wins + draws) / matches : null)
const average = (sum: number, count: number) => (count ? sum / count : null)
const formatDecimal = (value: number | null, digits = 2) => (value === null ? '–' : value.toFixed(digits).replace('.', ','))
const opponentOf = (match: PublicMatch) => (match.polandSide === 1 ? match.awayTeamName : match.homeTeamName)
// Formacja jako liczba (kolejność): obrońcy · 100 + pomocnicy · 10 + napastnicy — ▼ od najwięcej obrońców.
const formationCode = (formation: string | null) => (formation ? Number(formation.split('-').join('')) : null)

const matchName = (match: PublicMatch) => `${match.homeTeamName} – ${match.awayTeamName}, ${formatDate(match.date)}`

// Dymek rotacji meczu: z jakim meczem porównanie (w edycji — poprzedni mecz tej samej fazy edycji), kto doszedł, kto
// wypadł; bez porównania — dlaczego.
function rotationGapReason(gap: RotationGap | null): string {
  if (gap?.kind === 'noLineup') return 'brak pełnego 1. składu w danych'
  if (gap?.kind === 'prevNoLineup') return `mecz porównania (${matchName(gap.previous)}) bez pełnego 1. składu w danych`
  if (gap?.kind === 'first' && gap.phase) return `pierwszy mecz ${gap.phase} (rotacja w edycji)`
  return 'pierwszy mecz reprezentacji w danych'
}

function rotationTitle(rotation: Rotation | null, gap: RotationGap | null): string {
  if (!rotation) {
    const reason = rotationGapReason(gap)
    return `${reason.charAt(0).toUpperCase()}${reason.slice(1)} — brak porównania`
  }
  const people = (list: readonly SummaryPerson[]) => (list.length ? list.map((person) => shortDisplayName(person)).join(', ') : 'nikt')
  const versus = rotation.phase ? `Względem poprzedniego meczu ${rotation.phase}` : 'Względem poprzedniego meczu'
  return `${versus} (${matchName(rotation.previous)})${rotation.newCoach ? ', nowy trener' : ''}: nowi w 1. składzie — ${people(rotation.newcomers)}; wypadli — ${people(rotation.dropped)}`
}

const debutsTitle = (debutants: readonly DebutEntry[]) => (debutants.length ? `Debiutanci: ${debutants.map(debutLine).join(', ')}` : 'Bez debiutanta')
const polandSubsTitle = (subs: readonly FlowSub[]) => (subs.length ? subs.map(subLine).join(' · ') : 'Bez zmiany Polski')
const rivalSubsTitle = (subs: readonly FlowSub[]) => (subs.length ? `Zmiany rywala: ${subs.map((sub) => (sub.minute !== null ? formatGoalMinute(sub) : 'bez minuty')).join(', ')}` : 'Bez zmiany rywala')

type PeriodView = 'year' | 'decade' | 'competition'
const isPeriodView = (view: SquadView): view is PeriodView => view === 'year' || view === 'decade' || view === 'competition'

// ☑ Wygładź (Wg lat, wszystkie cztery wykresy): rok ± 2 lata z sum — a ÷ aOf (Polska / nowi w składzie / występy
// 1. składu / debiutanci) i b ÷ bOf (rywale / występy zmienników); lata bez danych wykresu (rotacji, pełnego składu)
// nie wchodzą do sum i zakresu lat; rok bez nich — bez liczby.
type PeriodSumKey = 'a' | 'aOf' | 'b' | 'bOf'
type PeriodPooled = ReadonlyMap<number, PooledSums<PeriodSumKey>>

function periodPooled(groups: readonly SquadGroup[], show: SquadChartShow): PeriodPooled {
  return pooledSums(groups.map((group) => ({
    at: Number(group.id),
    present: show === 'rotation' ? (group.rotationRaw?.count ?? 0) > 0 : show === 'experience' ? (group.experienceRaw?.lineups ?? 0) > 0 : true,
    sums: {
      a: show === 'subs' ? group.values.poland ?? 0 : show === 'rotation' ? group.rotationRaw?.sum ?? 0 : show === 'experience' ? group.experienceRaw?.caps ?? 0 : group.values.debutants ?? 0,
      aOf: show === 'rotation' ? group.rotationRaw?.count ?? 0 : show === 'experience' ? FULL_XI * (group.experienceRaw?.lineups ?? 0) : group.values.matches ?? 0,
      b: show === 'subs' ? group.values.rival ?? 0 : show === 'experience' ? group.experienceRaw?.benchCaps ?? 0 : 0,
      bOf: show === 'subs' ? group.values.matches ?? 0 : show === 'experience' ? group.experienceRaw?.benchPlayers ?? 0 : 0,
    },
  })), SMOOTH_RADIUS)
}

const ratioOf = (part: number, whole: number) => (whole > 0 ? part / whole : null)

// Punkt wykresu Wg lat / dekad (Rotacja — też Wg rozgrywek): liczby samego roku — a: Polska / rotacja / 1. skład (na
// zawodnika) / debiutanci, b: rywale / zmiennicy — i z `pooled` (☑ Wygładź) wygładzone.
function periodPoint(group: SquadGroup | undefined, at: number, show: SquadChartShow, pooled: PeriodPooled | null) {
  const raw = group?.experienceRaw
  const ownStarter = perStarterOf(raw)
  const ownSub = perSubOf(raw)
  const ownValue = !group ? null
    : show === 'subs' ? group.values.pmPoland ?? null
      : show === 'rotation' ? group.values.rotation ?? null
        : show === 'experience' ? ownStarter
          : group.values.debutantsPm ?? null
  const ownSecond = !group ? null
    : show === 'subs' ? group.values.pmRival ?? null
      : show === 'experience' ? ownSub
        : null
  const window = ownValue !== null ? pooled?.get(at) : undefined
  const smooth = window ? { a: ratioOf(window.sums.a, window.sums.aOf), b: ratioOf(window.sums.b, window.sums.bOf), aOf: window.sums.aOf, years: smoothYears(window.from, window.to) } : null
  return {
    ownStarter,
    ownSub,
    smooth,
    value: smooth ? smooth.a : ownValue,
    second: smooth ? (show === 'subs' || show === 'experience' ? smooth.b : null) : ownSecond,
  }
}

// Skala wykresów grup: wartości punktów bez wygładzenia i — gdy `withSmooth` — także wygładzone (pola Wygładź
// i „Rotacja w edycji” zmieniają słupki, nie oś; uwagi użytkownika 2026-12-22).
function periodScaleValues(groups: readonly SquadGroup[], show: SquadChartShow, withSmooth: boolean): number[] {
  const pooled = withSmooth ? periodPooled(groups, show) : null
  const values: number[] = []
  for (const group of groups) {
    const at = Number(group.id)
    for (const point of pooled ? [periodPoint(group, at, show, null), periodPoint(group, at, show, pooled)] : [periodPoint(group, at, show, null)]) {
      if (point.value !== null) values.push(point.value)
      if (point.second !== null) values.push(point.second)
    }
  }
  return values
}
// Widoki z rotacją — przy nich pole „Rotacja w edycji” w pasku Pokaż.
const ROTATION_VIEWS: readonly SquadView[] = ['none', 'records', 'year', 'decade', 'competition']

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
    let experienceSum = 0
    let experienceCount = 0
    let benchCaps = 0
    let benchPlayers = 0
    let mostExperienced: SquadEntry | null = null
    const players = new Set<string>()
    for (const entry of group.entries) {
      poland += entry.squad.poland.length
      rival += entry.squad.rival.length
      const experience = entry.squad.experience
      if (experience) {
        experienceSum += experience.total
        experienceCount += 1
        benchCaps += experience.bench.caps
        benchPlayers += experience.bench.players
        if (!mostExperienced || experience.total > (mostExperienced.squad.experience?.total ?? 0)) mostExperienced = entry
      }
      if (entry.squad.rotation) {
        rotationSum += entry.squad.rotation.count
        rotationCount += 1
      }
      debutants += entry.squad.debutants.length
      for (const person of playersUsed(entry.flow)) players.add(person.id)
    }
    const matches = group.entries.length
    const top = topFormation(group.entries)
    const experienceAverage = average(experienceSum, experienceCount)
    return {
      key: `${view}-${group.id}`,
      id: group.id,
      label: group.label,
      title: group.title,
      entries: group.entries,
      formation: top.formation,
      formationTitle: top.title,
      experienceRaw: { caps: experienceSum, lineups: experienceCount, benchCaps, benchPlayers },
      rotationRaw: { sum: rotationSum, count: rotationCount },
      values: {
        date: group.order,
        matches,
        players: players.size,
        pmPoland: poland / matches,
        pmRival: rival / matches,
        rotation: average(rotationSum, rotationCount),
        experience: experienceAverage,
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
        experience: experienceAverage !== null && mostExperienced
          ? `Średnio ${experiencePerPlayer(experienceAverage)} występu w kadrze na zawodnika 1. składu przed meczem (razem ${capsText(Math.round(experienceAverage))} na mecz) — ${matchesText(experienceCount)} z pełnym składem. Najwięcej: ${matchTooltip(mostExperienced.match)} — ${experiencePerPlayer(mostExperienced.squad.experience?.total ?? 0)} na zawodnika`
          : 'Brak meczów z pełnym 1. składem w danych',
        debutants: `${formatNumber(debutants)} ${pluralPl(debutants, ...DEBUT_WORDS)} ${matchesIn(matches)}`,
        debutantsPm: `${formatNumber(debutants)} ${pluralPl(debutants, ...DEBUT_WORDS)} ${matchesIn(matches)}`,
      },
    }
  })
}

// Zmiany meczu w przedziale minut (Polska, rywal) i zmiany Polski według wyniku w chwili zmiany.
function bucketCounts(flow: MatchFlow, bucketKey: string): { poland: number; rival: number; when: Record<ResultState, number> } {
  let poland = 0
  let rival = 0
  const when: Record<ResultState, number> = { lead: 0, draw: 0, trail: 0 }
  for (const sub of flow.subs) {
    if (subBucketOf(sub)?.key !== bucketKey) continue
    if (sub.polish) {
      poland += 1
      const state = subStateOf(flow, sub)
      if (state) when[state] += 1
    } else {
      rival += 1
    }
  }
  return { poland, rival, when }
}

// Wg minut — zmiany Polski według wyniku w chwili zmiany (dymek liczby zmian Polski; cała mapa — na wykresie
// „Kiedy Polska zmienia”: trzy kolumny w tabeli nie mieściły się obok wierszy meczów, 2026-12-22).
const WHEN_STATES: ReadonlyArray<{ state: ResultState; when: string }> = [
  { state: 'lead', when: 'gdy prowadziła' },
  { state: 'draw', when: 'przy remisie' },
  { state: 'trail', when: 'gdy przegrywała' },
]
const whenText = (when: Record<ResultState, number>) => WHEN_STATES.map((item) => `${item.when}: ${formatNumber(when[item.state])}`).join(', ')

function minuteGroups(entries: readonly SquadEntry[]): SquadGroup[] {
  const items = SUB_BUCKETS.map((bucket) => ({ bucket, entries: [] as SquadEntry[], poland: 0, rival: 0, when: { lead: 0, draw: 0, trail: 0 } as Record<ResultState, number> }))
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
        const state = subStateOf(entry.flow, sub)
        if (state) item.when[state] += 1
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
    when: item.when,
    titles: {
      poland: `${item.bucket.label}: ${subsText(item.poland)} Polski — ${whenText(item.when)} (wynik w chwili zmiany; mapa — na wykresie „Kiedy Polska zmienia”)`,
    },
  }))
}

// Bilans grupy meczów (Formacje, Wg doświadczenia): Z R P, punkty i bramki Polski, ostatni mecz.
function resultBalance(list: readonly SquadEntry[]) {
  let wins = 0
  let draws = 0
  let losses = 0
  let scored = 0
  let conceded = 0
  let latest: SquadEntry | null = null
  for (const entry of list) {
    if (entry.flow.outcome === 'W') wins += 1
    else if (entry.flow.outcome === 'D') draws += 1
    else losses += 1
    const side = entry.match.polandSide
    scored += goalsOfSide(entry.match, side)
    conceded += goalsOfSide(entry.match, otherSide(side))
    if (!latest || dateValue(entry.match) > dateValue(latest.match)) latest = entry
  }
  return {
    // Bramki — na mecz (uwaga użytkownika 2026-12-22: wiersze mają różną liczbę meczów, sumy nie dają się porównać).
    values: { matches: list.length, wins, draws, losses, ppm: ppmOf(wins, draws, list.length), scored: average(scored, list.length), conceded: average(conceded, list.length), last: latest ? dateValue(latest.match) : null },
    titles: {
      scored: `Bramki Polski: ${formatDecimal(average(scored, list.length))} na mecz — razem ${formatNumber(scored)} ${matchesIn(list.length)}`,
      conceded: `Bramki rywali: ${formatDecimal(average(conceded, list.length))} na mecz — razem ${formatNumber(conceded)} ${matchesIn(list.length)}`,
    },
    latest,
  }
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
    const balance = resultBalance(list)
    const [line1, line2, line3] = formation.split('-')
    return {
      key: `formations-${formation}`,
      id: formation,
      label: formation,
      title: `Formacja ${formation}: ${line1} ${pluralPl(Number(line1), 'obrońca', 'obrońców', 'obrońców')}, ${line2} ${pluralPl(Number(line2), 'pomocnik', 'pomocników', 'pomocników')}, ${line3} ${pluralPl(Number(line3), 'napastnik', 'napastników', 'napastników')}`,
      entries: list,
      values: { ...balance.values, date: formationCode(formation), share: known ? list.length / known : null },
      titles: {
        ...balance.titles,
        share: `${matchesText(list.length)} ${matchesOf(known)} ze znanym ustawieniem 1. składu`,
        last: balance.latest ? `Ostatni mecz w tej formacji: ${matchTooltip(balance.latest.match)}` : undefined,
      },
    }
  })
}

// Wg doświadczenia: wszystkie przedziały (pusty — bez meczów, jak przedziały minut), tylko mecze z pełnym 1. składem.
function experienceGroups(entries: readonly SquadEntry[]): SquadGroup[] {
  const items = EXPERIENCE_BUCKETS.map((bucket) => ({ bucket, entries: [] as SquadEntry[], caps: 0, competitive: 0 }))
  let known = 0
  for (const entry of entries) {
    const experience = entry.squad.experience
    if (!experience) continue
    known += 1
    const item = items[experienceBucketOf(experience.total).order]
    item.entries.push(entry)
    item.caps += experience.total
    if (entry.match.competitionKey !== 'FRIENDLY') item.competitive += 1
  }
  return items.map(({ bucket, entries: list, caps, competitive }) => {
    const balance = resultBalance(list)
    const mean = average(caps, list.length)
    return {
      key: `experience-${bucket.key}`,
      id: bucket.key,
      label: bucket.label,
      title: bucket.title,
      entries: list,
      values: {
        ...balance.values,
        date: bucket.order,
        share: known ? list.length / known : null,
        competitive: list.length ? competitive / list.length : null,
        perPlayer: mean === null ? null : mean / FULL_XI,
      },
      titles: {
        ...balance.titles,
        share: `${matchesText(list.length)} ${matchesOf(known)} z pełnym 1. składem w danych`,
        competitive: list.length ? `O stawkę: ${matchesText(competitive)} ${matchesOf(list.length)}; towarzyskie: ${formatNumber(list.length - competitive)}` : 'Brak meczów w tym przedziale',
        perPlayer: mean === null ? 'Brak meczów w tym przedziale' : `Średnio ${experiencePerPlayer(mean)} występu w kadrze na zawodnika 1. składu przed meczem (razem ${capsText(Math.round(mean))} na mecz)`,
      },
    }
  })
}

// ---------------------------------------------------------------------------
// Kolumny
// ---------------------------------------------------------------------------

type Column = StatColumn<SquadSortKey>

const ROTATION_NOTE = 'Mecz po meczu — względem poprzedniego meczu reprezentacji. Z polem „Rotacja w edycji” (pasek Pokaż) mecz MŚ, ME albo Ligi Narodów — względem poprzedniego meczu tej samej edycji (eliminacje z barażami i turniej osobno; pierwszy mecz — „–”), towarzyski i IO — względem poprzedniego meczu. Filtry tylko ukrywają mecze.'
const rotationModeNote = (edition: boolean) => (edition ? 'Teraz: rotacja w edycji.' : 'Teraz: mecz po meczu.')
const FORMATION_NOTE = 'Formacja 1. składu: obrońcy-pomocnicy-napastnicy (4 linie — 4-2-3-1 to 4-5-1); tylko mecze z jednym bramkarzem i znanymi pozycjami wszystkich 11'
const EXPERIENCE_NOTE = 'występ = mecz na boisku (1. skład albo wejście z ławki), liczony ze wszystkich meczów reprezentacji, bez filtrów'

// Wszystkie (i mecze w otwartych grupach). Doświadczenie zamiast formacji (decyzja użytkownika 2026-12-22).
const EXPERIENCE_COLUMNS: Column[] = [
  { key: 'experience', label: 'Doświadczenie', title: `Doświadczenie 1. składu — ile występów w reprezentacji miał przed meczem przeciętny zawodnik 1. składu (razem i każdy z osobna — w dymku; ${EXPERIENCE_NOTE}). Więcej = bardziej ograny skład. Kolejność: ▼ od najbardziej doświadczonego`, width: '6.5rem' },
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
// Przed kolumnami zmian — mecze w otwartej grupie mają kolumny tylko od „Zmian na mecz” (doświadczenie meczu — w rozwinięciu).
const GROUP_EXPERIENCE_COLUMNS: Column[] = [
  { key: 'experience', label: 'Doświadczenie', title: `Doświadczenie 1. składu — ile występów w reprezentacji miał przed meczem przeciętny zawodnik 1. składu (razem na mecz — w dymku; ${EXPERIENCE_NOTE}). Więcej = bardziej ograny skład`, width: '6.5rem' },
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
// Zmiennicy → Gole i asysty (decyzje użytkownika 2026-12-22): mecze z golem albo asystą zmiennika.
const BENCH_COLUMNS: Column[] = [
  { key: 'benchGoals', label: 'Gole', title: 'Gole zmienników — Polaków, którzy weszli z ławki (także z karnych; bez samobójczych). Kto i w której minucie — w dymku', width: '3.75rem' },
  { key: 'benchAssists', label: 'Asysty', title: 'Asysty zmienników (kto i przy czyim golu — w dymku)', width: '4rem' },
  { key: 'benchWithout', label: 'Bez nich', title: 'Wynik meczu bez goli zmienników (gospodarz : gość, jak w ramce wyniku); „–” — zmiennik tylko asystował, wynik ten sam', width: '5.25rem' },
  { key: 'benchPoints', label: 'Pkt', title: 'Punkty, które dały gole zmienników: punkty Polski w meczu minus punkty bez ich goli — remis → wygrana +2, porażka → remis +1, porażka → wygrana +3 (karne = remis). Kolejność: ▼ od najwięcej', width: '3.75rem' },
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
  { key: 'scored', label: '+', title: 'Bramki Polski na mecz (razem — w dymku); mecz w rozwinięciu — jego gole', width: '3.25rem' },
  { key: 'conceded', label: '−', title: 'Bramki rywali na mecz (razem — w dymku)', width: '3.25rem' },
]
const LAST_COLUMNS: Column[] = [
  { key: 'last', label: 'Ostatnio', title: 'Rok ostatniego meczu w tej formacji (mecz — w dymku)', width: '5rem' },
]
// Wg doświadczenia: jak Formacje, zamiast „Ostatnio” — występy na zawodnika 1. składu (w przedziale średnio, mecz
// w rozwinięciu — jego liczba; pierwszy mecz rozwinięcia to i tak ostatni z przedziału; uwaga użytkownika 2026-12-22:
// suma „Występy” była niejasna i powtarzała przedział); przed bilansem — udział meczów o stawkę (tłumaczy wyniki: niskie
// doświadczenie to głównie sparingi rezerwowych składów).
const EXPERIENCE_COUNT_COLUMNS: Column[] = [
  { key: 'matches', label: 'Mecze', title: 'Mecze, w których zawodnicy 1. składu mieli przed meczem średnio tyle występów w reprezentacji', width: '4rem' },
  { key: 'share', label: '% meczów', title: 'Odsetek meczów z pełnym 1. składem w danych', width: '5rem' },
]
const COMPETITIVE_COLUMNS: Column[] = [
  { key: 'competitive', label: '% o stawkę', title: 'Udział meczów o stawkę (wszystkie poza towarzyskimi; ile — w dymku). Mniej doświadczone składy grają głównie sparingi, bardziej — mecze o stawkę', width: '5.5rem' },
]
const EXPERIENCE_VALUE_COLUMNS: Column[] = [
  { key: 'perPlayer', label: 'Na zawodnika', title: `Występy w reprezentacji przed meczem na zawodnika 1. składu: w przedziale — średnio, mecz w rozwinięciu — jego (każdy zawodnik — w dymku). ${EXPERIENCE_NOTE}`, width: '6rem' },
]

const PHONE_LABELS: Partial<Record<SquadSortKey, string>> = {
  subsPoland: 'Zmiany PL', subsRival: 'Zmiany ryw.', debutants: 'Debiut.', pmPoland: 'PL/mecz', pmRival: 'Ryw./mecz', debutantsPm: 'Debiut./mecz',
  players: 'Zawodn.', sharePoland: 'Udział PL', shareRival: 'Udział ryw.', share: '% meczów', scored: 'Bramki +', conceded: 'Bramki −',
  experience: 'Doświadcz.', perPlayer: 'Na zawodn.', competitive: '% o stawkę', benchGoals: 'Gole zm.', benchAssists: 'Asysty zm.', benchWithout: 'Bez nich',
  benchPoints: 'Pkt',
}
// „Według” (telefon) — zaczyna się od napisu z nagłówka kolumny.
const SORT_LABELS: Record<SquadSortKey, string> = {
  date: 'Data', formation: 'Formacja', subsPoland: 'Polska (zmiany w meczu)', subsRival: 'Rywal (zmiany w meczu)', rotation: 'Rotacja składu',
  debutants: 'Debiutanci', matches: 'Mecze', players: 'Zawodnicy (ilu zagrało)', pmPoland: 'Polska (zmiany na mecz)', pmRival: 'Rywal (zmiany na mecz)',
  debutantsPm: 'Debiutanci na mecz', poland: 'Polska (zmiany)', rival: 'Rywal (zmiany)', total: 'Razem (zmiany obu drużyn)', sharePoland: 'Udział Polski',
  shareRival: 'Udział rywali', share: '% meczów', wins: 'Z (zwycięstwa)', draws: 'R (remisy)', losses: 'P (porażki)', ppm: 'Pkt/mecz (punkty Polski na mecz)',
  scored: '+ (bramki Polski na mecz)', conceded: '− (bramki rywali na mecz)', last: 'Ostatnio (ostatni mecz w tej formacji)',
  experience: 'Doświadczenie (występy 1. składu w kadrze)', perPlayer: 'Na zawodnika (występy w kadrze przed meczem)',
  competitive: '% o stawkę (udział meczów o stawkę)', benchGoals: 'Gole (zmienników)', benchAssists: 'Asysty (zmienników)',
  benchWithout: 'Bez nich (wynik bez goli zmienników)', benchPoints: 'Pkt (dzięki golom zmienników)',
}
const FIRST_LABELS: Record<SquadView, string> = {
  none: 'Data', records: 'Rekord', subs: 'Data', minutes: 'Minuty', year: 'Rok', decade: 'Dekada', competition: 'Rozgrywki', experience: 'Doświadczenie',
  formations: 'Formacja',
}
const FIRST_ORDER: Record<SquadView, KvOrderLabels> = {
  none: KV_ORDER_DATE,
  records: KV_ORDER_DATE,
  subs: KV_ORDER_DATE,
  minutes: { asc: 'od 1. minuty', desc: 'od końca meczu' },
  year: KV_ORDER_DATE,
  decade: KV_ORDER_DATE,
  competition: { desc: 'od turniejów', asc: 'odwrotnie' },
  experience: { asc: 'od najmniej doświadczonych', desc: 'od najbardziej doświadczonych' },
  formations: { desc: 'od najwięcej obrońców', asc: 'od najmniej obrońców' },
}
const PER_MATCH_KEYS = new Set<SquadSortKey>(['pmPoland', 'pmRival', 'debutantsPm', 'ppm', 'scored', 'conceded'])
const SHARE_KEYS = new Set<SquadSortKey>(['share', 'sharePoland', 'shareRival', 'competitive'])

function sortKeysOf(view: SquadView): readonly SquadSortKey[] {
  switch (view) {
    case 'none': return ['date', 'experience', 'subsPoland', 'subsRival', 'rotation', 'debutants']
    case 'records': return []
    case 'subs': return ['date', 'benchGoals', 'benchAssists', 'benchPoints']
    case 'minutes': return ['date', 'poland', 'rival', 'total', 'sharePoland', 'shareRival']
    case 'year':
    case 'decade':
    case 'competition': return ['date', 'matches', 'players', 'experience', 'pmPoland', 'pmRival', 'rotation', 'debutants', 'debutantsPm']
    case 'experience': return ['date', 'matches', 'share', 'competitive', 'wins', 'draws', 'losses', 'ppm', 'scored', 'conceded', 'perPlayer']
    case 'formations': return ['date', 'matches', 'share', 'wins', 'draws', 'losses', 'ppm', 'scored', 'conceded', 'last']
  }
}
// Kolejność na start: data ▼; Zmiennicy — od najwięcej punktów dzięki zmiennikom; Wg minut — od 1. minuty; Wg doświadczenia — od najmniej doświadczonych; Formacje — od
// najczęstszej.
const DEFAULT_SORT: Record<SquadView, SquadSortKey> = {
  none: 'date', records: 'date', subs: 'benchPoints', minutes: 'date', year: 'date', decade: 'date', competition: 'date', experience: 'date', formations: 'matches',
}
const DEFAULT_DIR: Record<SquadView, SortDir> = {
  none: 'desc', records: 'desc', subs: 'desc', minutes: 'asc', year: 'desc', decade: 'desc', competition: 'desc', experience: 'asc', formations: 'desc',
}
// Telefon: kolumny stałe i kolumna zmienna na start.
type PhoneVariable = SquadSortKey | 'balance'
const FIXED_KEYS: Record<SquadView, readonly SquadSortKey[]> = {
  none: ['date'], records: [], subs: ['date'], minutes: ['date', 'poland'], year: ['date', 'matches'], decade: ['date', 'matches'], competition: ['date', 'matches'],
  experience: ['date', 'matches'], formations: ['date', 'matches'],
}
const DEFAULT_VARIABLE: Record<SquadView, PhoneVariable> = {
  none: 'subsPoland', records: 'date', subs: 'benchPoints', minutes: 'rival', year: 'pmPoland', decade: 'pmPoland', competition: 'pmPoland', experience: 'ppm',
  formations: 'ppm',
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
  // Mecz w otwartej formacji albo przedziale doświadczenia (uwaga użytkownika 2026-12-22: kolumny zmian pod Bilansem
  // i Bramkami nic nie mówiły): jak Mecze → Wg lat — punkty pod Pkt/mecz, gole Polski i rywala pod Bramkami (Z / R / P
  // widać w ramce wyniku); pod ostatnią kolumną — pusto (Formacje) albo doświadczenie meczu (Wg doświadczenia).
  | { kind: 'results'; tail: 'last' | 'experience' }
  | { kind: 'bucket'; bucket: string }
  | { kind: 'record'; key: SquadRecordKey }
  // Zmiennicy → Gole i asysty.
  | { kind: 'bench' }

const ALL_SECTIONS = [EXPERIENCE_COLUMNS, SUB_COLUMNS, ROTATION_COLUMNS, DEBUT_COLUMNS]
const NESTED_SECTIONS = [SUB_COLUMNS, ROTATION_COLUMNS, DEBUT_GROUP_COLUMNS]
const resultSections = (tail: 'last' | 'experience') => [PPM_COLUMNS, GOAL_COLUMNS, tail === 'last' ? LAST_COLUMNS : EXPERIENCE_VALUE_COLUMNS]

function rowGrid(kind: RowKind): { style: CSSProperties; minRem: number } {
  switch (kind.kind) {
    case 'all':
      return { style: kvGridStyle(`${LEAD} ${ALL_SECTIONS.map(groupWidth).join(' ')}`, PHONE_ROW), minRem: minRem([...LEAD_TRACKS, ...ALL_SECTIONS.map(groupRem)]) }
    case 'period':
      return { style: kvGridStyle(`${LEAD} ${NESTED_SECTIONS.map(groupWidth).join(' ')}`, PHONE_ROW), minRem: minRem([...LEAD_TRACKS, ...NESTED_SECTIONS.map(groupRem)]) }
    case 'results': {
      const sections = resultSections(kind.tail)
      return { style: kvGridStyle(`${LEAD} ${sections.map(groupWidth).join(' ')}`, PHONE_ROW), minRem: minRem([...LEAD_TRACKS, ...sections.map(groupRem)]) }
    }
    case 'bucket':
      return { style: kvGridStyle(`${LEAD} ${groupWidth(BUCKET_COLUMNS)} ${groupWidth(SHARE_COLUMNS)}`, PHONE_ROW), minRem: minRem([...LEAD_TRACKS, groupRem(BUCKET_COLUMNS), groupRem(SHARE_COLUMNS)]) }
    case 'record':
      return { style: kvGridStyle(`${LEAD} ${RECORD_VALUE_WIDTH}`, PHONE_ROW), minRem: minRem([...LEAD_TRACKS, rem(RECORD_VALUE_WIDTH)]) }
    case 'bench':
      return { style: kvGridStyle(`${LEAD} ${groupWidth(BENCH_COLUMNS)}`, PHONE_ROW), minRem: minRem([...LEAD_TRACKS, groupRem(BENCH_COLUMNS)]) }
  }
}

const PERIOD_SECTIONS = [GROUP_COUNT_COLUMNS, GROUP_FORMATION_COLUMNS, GROUP_EXPERIENCE_COLUMNS, PM_COLUMNS, GROUP_ROTATION_COLUMNS, DEBUT_GROUP_COLUMNS]
const PERIOD_GRID = kvGridStyle(`minmax(8rem,1fr) ${PERIOD_SECTIONS.map(groupWidth).join(' ')}`, PHONE_GROUP)
const PERIOD_MIN_REM = Math.max(minRem([8, ...PERIOD_SECTIONS.map(groupRem)]), rowGrid({ kind: 'period' }).minRem + 2)
const MINUTE_GRID = kvGridStyle(`minmax(8rem,1fr) ${groupWidth(BUCKET_COLUMNS)} ${groupWidth(SHARE_COLUMNS)}`, PHONE_GROUP)
const MINUTE_MIN_REM = Math.max(minRem([8, groupRem(BUCKET_COLUMNS), groupRem(SHARE_COLUMNS)]), rowGrid({ kind: 'bucket', bucket: '' }).minRem + 2)
const FORMATION_SECTIONS = [FORMATION_COUNT_COLUMNS, BALANCE_COLUMNS, PPM_COLUMNS, GOAL_COLUMNS, LAST_COLUMNS]
const FORMATIONS_GRID = kvGridStyle(`minmax(8rem,1fr) ${FORMATION_SECTIONS.map(groupWidth).join(' ')}`, PHONE_GROUP)
const FORMATIONS_MIN_REM = Math.max(minRem([8, ...FORMATION_SECTIONS.map(groupRem)]), rowGrid({ kind: 'results', tail: 'last' }).minRem + 2)
const EXPERIENCE_SECTIONS = [EXPERIENCE_COUNT_COLUMNS, COMPETITIVE_COLUMNS, BALANCE_COLUMNS, PPM_COLUMNS, GOAL_COLUMNS, EXPERIENCE_VALUE_COLUMNS]
const EXPERIENCE_GRID = kvGridStyle(`minmax(8rem,1fr) ${EXPERIENCE_SECTIONS.map(groupWidth).join(' ')}`, PHONE_GROUP)
const EXPERIENCE_MIN_REM = Math.max(minRem([8, ...EXPERIENCE_SECTIONS.map(groupRem)]), rowGrid({ kind: 'results', tail: 'experience' }).minRem + 2)
const RECORD_GRID = kvGridStyle('minmax(13rem,1fr) 6.5rem minmax(18rem,1.6fr)', `minmax(0,1fr) ${MOBILE_BALANCE_COL}`)
const RECORD_MIN_REM = Math.max(minRem([13, 6.5, 18]), rowGrid({ kind: 'record', key: 'subsTotal' }).minRem + 2)

// Rekordy: `match` — mecz z najlepszą wartością (squadRecordValue), `fresh` / `same` — ile meczów z całym nowym /
// z tym samym 1. składem (bez takiego meczu — najbliższy wynik i jego mecze), `streak` — najdłuższa seria tym samym
// składem, `keeper` — ile meczów ze zmianą bramkarza. `record` — wartość w wierszach rozwinięcia.
type SquadRecordKind = 'match' | 'fresh' | 'same' | 'streak' | 'keeper'
type SquadRecordDef = { key: string; kind: SquadRecordKind; record: SquadRecordKey; label: string; title: string }
const RECORD_DEFS: readonly SquadRecordDef[] = [
  { key: 'subsTotal', kind: 'match', record: 'subsTotal', label: 'Najwięcej zmian w meczu', title: 'Zmiany obu drużyn w meczu' },
  { key: 'subsPoland', kind: 'match', record: 'subsPoland', label: 'Najwięcej zmian Polski', title: 'Zmiany Polski w meczu' },
  { key: 'subsRival', kind: 'match', record: 'subsRival', label: 'Najwięcej zmian rywala', title: 'Zmiany rywala w meczu' },
  { key: 'fewestPoland', kind: 'match', record: 'fewestPoland', label: 'Najmniej zmian Polski', title: 'Najmniej zmian Polski w meczu (0 — cały mecz w 1. składzie)' },
  { key: 'halftime', kind: 'match', record: 'halftime', label: 'Najwięcej zmian w przerwie', title: 'Zmiany Polski w przerwie (zapisane w 46. minucie); w dopisku wchodzący' },
  { key: 'earliest', kind: 'match', record: 'earliest', label: 'Najwcześniejsza zmiana', title: 'Najwcześniejsza zmiana Polski w meczu; w dopisku kto wszedł i kto zszedł' },
  {
    key: 'keeper',
    kind: 'keeper',
    record: 'keeper',
    label: 'Zmiana bramkarza',
    title: 'Ile meczów, w których Polska zmieniła bramkarza: zszedł bramkarz 1. składu albo wszedł bramkarz (np. z ławki po czerwonej kartce bramkarza — za gracza z pola); w kolumnie Mecz — ostatni taki mecz, rozwinięcie — wszystkie z minutą zmiany',
  },
  { key: 'benchGoals', kind: 'match', record: 'benchGoals', label: 'Najwięcej goli zmienników', title: 'Gole Polaków, którzy weszli z ławki, w jednym meczu (także z karnych; bez samobójczych); w dopisku strzelcy i minuty' },
  { key: 'benchFastest', kind: 'match', record: 'benchFastest', label: 'Najszybszy gol zmiennika', title: 'Najmniej minut od wejścia z ławki do gola (doliczony czas liczony jak kolejne minuty); w dopisku kto, minuta wejścia i gola' },
  {
    key: 'fresh',
    kind: 'fresh',
    record: 'rotationMax',
    label: 'Cały nowy skład',
    title: 'Ile meczów, w których żaden zawodnik 1. składu nie zaczynał meczu porównania (rotacja 11; z polem „Rotacja w edycji” — poprzedniego meczu tej samej edycji); w kolumnie Mecz — ostatni taki mecz, rozwinięcie — wszystkie. Bez takiego meczu — największa rotacja z listy i jej mecze',
  },
  {
    key: 'same',
    kind: 'same',
    record: 'rotationMin',
    label: 'Ten sam skład',
    title: 'Ile meczów z tym samym 1. składem co w meczu porównania (rotacja 0; z polem „Rotacja w edycji” — co w poprzednim meczu tej samej edycji); w kolumnie Mecz — ostatni taki mecz, rozwinięcie — wszystkie. Bez takiego meczu — najmniejsza rotacja z listy i jej mecze',
  },
  {
    key: 'streak',
    kind: 'streak',
    record: 'rotationMin',
    label: 'Najdłuższa seria tym samym składem',
    title: 'Najwięcej meczów z rzędu z tym samym 1. składem (każdy następny — rotacja 0 względem meczu porównania; mecz porównania ukryty filtrem przerywa serię; z polem „Rotacja w edycji” towarzyskie pomiędzy meczami edycji serii nie przerywają); rozwinięcie — mecze serii',
  },
  {
    key: 'experienceMax',
    kind: 'match',
    record: 'experienceMax',
    label: 'Najbardziej doświadczony skład',
    title: `Najwięcej występów w reprezentacji przed meczem średnio na zawodnika 1. składu (${EXPERIENCE_NOTE}); w dopisku razem i najbardziej doświadczony z nich`,
  },
  {
    key: 'experienceMin',
    kind: 'match',
    record: 'experienceMin',
    label: 'Najmniej doświadczony skład',
    title: `Najmniej występów w reprezentacji przed meczem średnio na zawodnika 1. składu (${EXPERIENCE_NOTE}); w dopisku razem i najbardziej doświadczony z nich. Mecze z innej epoki — filtr Okres`,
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
const versusText = (rotation: Rotation) => `względem meczu ${rotation.previous.homeTeamName} – ${rotation.previous.awayTeamName}${rotation.phase ? ` (${rotation.phase})` : ''}${rotation.newCoach ? ' (nowy trener)' : ''}`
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
  if (def.kind === 'keeper') {
    // Lista jest od najnowszego meczu — pierwszy trafiony to ostatnia zmiana bramkarza.
    const hits = scope.filter((entry) => entry.squad.keeperSubs.length > 0)
    if (hits.length === 0) return { ...empty, value: matchesText(0), phoneValue: '0', note: 'Brak — w meczach z listy Polska nie zmieniała bramkarza', phoneLine: 'Brak' }
    const latest = hits[0]
    const line = subLine(latest.squad.keeperSubs[0])
    return {
      ...empty,
      value: matchesText(hits.length),
      phoneValue: formatNumber(hits.length),
      match: latest.match,
      detail: `ostatni; ${line}`,
      tooltip: `Ostatnia zmiana bramkarza: ${matchTooltip(latest.match)} — ${line}`,
      phoneLine: `ostatni: ${opponentOf(latest.match)}, ${latest.match.year}`,
      note: null,
      open: hits,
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
  { key: 'none', label: 'Wszystkie', title: 'Mecze: doświadczenie 1. składu, zmiany Polski i rywala, rotacja składu i debiutanci; rozwinięcie — 1. skład linia po linii (z formacją) i zmiany po kolei' },
  { key: 'records', label: 'Rekordy', title: 'Rekordy meczów: najwięcej i najmniej zmian, najwcześniejsza zmiana, zmiana bramkarza, gole zmienników i najszybszy gol zmiennika, cały nowy i ten sam skład, najbardziej i najmniej doświadczony skład, najwięcej debiutantów' },
  { key: 'subs', label: 'Zmiennicy', title: 'Zmiennicy: mecze, w których Polak wchodzący z ławki strzelił gola albo asystował — wynik bez ich goli i punkty, które dały; w belce „Zmiennicy” także zmiany Polski i rywali według minut' },
  { key: 'year', label: 'Wg lat', title: 'Doświadczenie składu, zmiany na mecz, rotacja składu (stabilność) i debiutanci w kolejnych latach' },
  { key: 'decade', label: 'Wg dekad', title: 'Doświadczenie składu, zmiany na mecz, rotacja składu (stabilność) i debiutanci w kolejnych dekadach' },
  { key: 'competition', label: 'Wg rozgrywek', title: 'Doświadczenie składu, zmiany na mecz, rotacja składu i debiutanci według rozgrywek — turnieje finałowe, eliminacje, baraże, Liga Narodów, towarzyskie' },
  { key: 'experience', label: 'Wg doświadczenia', title: 'Wyniki Polski według doświadczenia 1. składu (ile występów w kadrze mieli zawodnicy przed meczem, średnio na zawodnika — przedziały co 10): mecze, bilans, punkty i bramki' },
  { key: 'formations', label: 'Formacje', title: 'W jakim ustawieniu zaczynała Polska i z jakim skutkiem: mecze, bilans, punkty i bramki' },
]
const VIEW_LABELS = { ...Object.fromEntries(VIEW_OPTIONS.map((option) => [option.key, option.label])), minutes: 'Zmiennicy · Wg minut' } as Record<SquadView, string>
// Belka „Zmiennicy” (pod paskiem Pokaż; na wykresie — wybór w belce „Na wykresie”).
const BENCH_BAR_OPTIONS: ReadonlyArray<{ key: 'subs' | 'minutes'; label: string; title: string }> = [
  { key: 'subs', label: 'Gole i asysty', title: 'Mecze, w których zmiennik Polski strzelił gola albo asystował: gole, asysty, wynik bez goli zmienników i punkty, które dały' },
  { key: 'minutes', label: 'Wg minut', title: 'Zmiany Polski i rywali w przedziałach po 15 minut meczu (przerwa osobno); w dymku liczby zmian Polski — przy jakim wyniku zmieniała (mapa „Kiedy Polska zmienia” — na wykresie)' },
]
const OUTCOME_WORDS = BENCH_OUTCOME_WORDS
const CHART_SHOW_OPTIONS: ReadonlyArray<{ key: SquadChartShow; label: string; title: string }> = [
  { key: 'subs', label: 'Zmiany na mecz', title: 'Zmiany Polski i rywali na mecz — zielony słupek Polski, na nim bladoczerwony słupek rywali z kreską na ich poziomie' },
  { key: 'rotation', label: 'Rotacja składu', title: 'Rotacja składu — średnio ilu zawodników 1. składu nie zaczynało poprzedniego meczu; słupki i średnia. Mniej = stabilniejszy skład' },
  { key: 'experience', label: 'Doświadczenie', title: 'Doświadczenie — ile występów w reprezentacji miał przed meczem przeciętny zawodnik 1. składu (linia ciągła) i przeciętny zmiennik, który wszedł z ławki (linia przerywana)' },
  { key: 'debuts', label: 'Debiutanci na mecz', title: 'Debiutanci na mecz — słupki i średnia' },
]
const COMPETITION_SHORT: Record<CompetitionKind, string> = { tournament: 'Turnieje', qualifiers: 'Elim.', playoffs: 'Baraże', nations: 'LN', other: 'Inne', friendly: 'Tow.' }

type ChartBarOption = { key: string; label: string; title: string; patch: Partial<SquadUi> }
// Zmiennicy na wykresie: wybór między dwiema tabelami belki „Zmiennicy” (belka znika przy wykresie).
const BENCH_CHART_OPTIONS: readonly ChartBarOption[] = [
  { key: 'effect', label: 'Co zmieniły ich gole', title: 'Mecze z golem zmiennika według tego, co zmieniły jego gole: wynik bez nich → wynik meczu (porażka → wygrana, remis → wygrana, porażka → remis, wygrana i bez nich, porażka mimo nich)', patch: { view: 'subs', sort: null, dir: 'desc', show: null, cshow: null } },
  { key: 'sides', label: 'Zmiany wg minut', title: 'Zmiany Polski i rywali w przedziałach minut', patch: { view: 'minutes', sort: null, dir: 'desc', show: null, cshow: null } },
  { key: 'when', label: 'Kiedy Polska zmienia', title: 'Mapa: w których minutach Polska robiła zmiany, gdy prowadziła, przy remisie i gdy przegrywała (wynik w chwili zmiany; każda kolumna = 100% zmian przy tym wyniku)', patch: { view: 'minutes', sort: null, dir: 'desc', show: null, cshow: 'when' } },
]
const CHART_BAR_OPTIONS: Record<Exclude<SquadView, 'records'>, readonly ChartBarOption[]> = {
  none: [{ key: 'count', label: 'Mecze wg liczby zmian', title: 'W ilu meczach Polska (słupki w górę) i rywal (słupki w dół) zrobili 0, 1, 2… zmian', patch: {} }],
  subs: BENCH_CHART_OPTIONS,
  minutes: BENCH_CHART_OPTIONS,
  year: CHART_SHOW_OPTIONS.map((option) => ({ ...option, patch: { cshow: option.key } })),
  decade: CHART_SHOW_OPTIONS.map((option) => ({ ...option, patch: { cshow: option.key } })),
  competition: [
    { key: 'subs', label: 'Zmiany na mecz', title: 'Zmiany Polski i rywali na mecz w każdym rodzaju rozgrywek — dwa słupki obok siebie', patch: { cshow: 'subs' } },
    { key: 'rotation', label: 'Rotacja składu', title: 'Rotacja składu w każdym rodzaju rozgrywek — średnio ilu zawodników 1. składu nie zaczynało meczu porównania; słupki i średnia. Z polem „Rotacja w edycji” — stabilność składu w obrębie edycji (turnieje, eliminacje)', patch: { cshow: 'rotation' } },
    { key: 'experience', label: 'Doświadczenie', title: 'Doświadczenie w każdym rodzaju rozgrywek — ile występów w reprezentacji miał przed meczem przeciętny zawodnik 1. składu i przeciętny zmiennik, który wszedł z ławki; dwa słupki obok siebie (prośba użytkownika: czy na turniejach grają bardziej doświadczeni niż w towarzyskich)', patch: { cshow: 'experience' } },
    { key: 'debuts', label: 'Debiutanci na mecz', title: 'Debiutanci na mecz w każdym rodzaju rozgrywek — słupki i średnia', patch: { cshow: 'debuts' } },
  ],
  experience: [
    { key: 'ppm', label: 'Punkty na mecz', title: 'Średnia punktów Polski na mecz według doświadczenia 1. składu; przerywana linia — średnia wszystkich meczów z listy; słupki przedziałów albo płynna linia bez przedziałów', patch: { cshow: 'ppm' } },
    { key: 'split', label: 'Wyniki (Z / R / P)', title: 'Wyniki Polski (zwycięstwa, remisy, porażki) w każdym przedziale doświadczenia — słupki 100%', patch: { cshow: 'split' } },
    { key: 'decades', label: 'Przedziały w dekadach', title: 'Jak często Polska grała składem o danym doświadczeniu w każdej dekadzie — słupki 100%, od najmniej (jasne) do najbardziej doświadczonych (ciemne)', patch: { cshow: 'decades' } },
  ],
  formations: [{ key: 'split', label: 'Wyniki (Z / R / P)', title: 'Wyniki Polski (zwycięstwa, remisy, porażki) w każdej formacji — słupki 100%', patch: {} }],
}

function chartTitleOf(view: SquadView): string {
  switch (view) {
    case 'none': return 'Wykres — w ilu meczach Polska i rywal zrobili 0, 1, 2… zmian'
    case 'subs': return 'Wykres — co zmieniły gole zmienników (wynik bez nich → wynik meczu)'
    case 'minutes': return 'Wykres — zmiany Polski i rywali w przedziałach minut i mapa „Kiedy Polska zmienia” (wynik w chwili zmiany)'
    case 'year': return 'Wykres — zmiany na mecz, rotacja składu, doświadczenie (1. skład i zmiennicy) i debiutanci w kolejnych latach (tylko na komputerze)'
    case 'decade': return 'Wykres — zmiany na mecz, rotacja składu, doświadczenie (1. skład i zmiennicy) i debiutanci w kolejnych dekadach'
    case 'competition': return 'Wykres — zmiany na mecz, rotacja składu, doświadczenie (1. skład i zmiennicy) i debiutanci według rozgrywek'
    case 'experience': return 'Wykres — punkty na mecz (słupki albo linia) i wyniki Polski według doświadczenia 1. składu, przedziały w dekadach'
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
const ShareSplitChart = dynamic(() => import('@/components/matches/ResultsCharts').then((module) => module.ShareSplitChart), { ssr: false, loading: CHART_LOADING })
const SubTimingChart = dynamic(() => import('@/components/matches/SubTimingChart'), { ssr: false, loading: CHART_LOADING })
const MovingAverageChart = dynamic(() => import('@/components/matches/MovingAverageChart').then((module) => module.MovingAverageChart), { ssr: false, loading: CHART_LOADING })

// ---------------------------------------------------------------------------
// Drobne komponenty
// ---------------------------------------------------------------------------

function CountValue({ value, title }: { value: number; title?: string }) {
  return <span className={value > 0 ? '' : 'text-[var(--kv-text-subtle)]'} data-tooltip={title}>{value}</span>
}

function RotationValue({ rotation, gap }: { rotation: Rotation | null; gap: RotationGap | null }) {
  if (!rotation) return <span className="text-[var(--kv-text-subtle)]" data-tooltip={rotationTitle(null, gap)}>–</span>
  return <span data-tooltip={rotationTitle(rotation, null)}>{rotation.count}</span>
}

// Doświadczenie meczu (Wszystkie, mecze w grupach i przedziałach): średnio na zawodnika 1. składu (decyzja użytkownika
// 2026-12-22 — wszędzie na zawodnika); w dymku — razem i każdy z 1. składu.
function experienceTitle(experience: Experience): string {
  if (experience.players[0].caps === 0) return 'Cały 1. skład w debiucie — nikt nie grał wcześniej w reprezentacji'
  return `Występy w reprezentacji przed meczem: śr. ${experiencePerPlayer(experience.total)} na zawodnika, razem ${capsText(experience.total)} — ${experienceLine(experience)}`
}

function ExperienceValue({ experience }: { experience: Experience | null }) {
  if (!experience) return <span className="text-[var(--kv-text-subtle)]" data-tooltip="Brak pełnego 1. składu w danych — bez doświadczenia">–</span>
  return <span data-tooltip={experienceTitle(experience)}>{experiencePerPlayer(experience.total)}</span>
}

// Zmiennicy: dymki komórek — kto strzelił i kiedy wszedł, kto asystował; wynik bez goli zmienników i punkty.
const minuteText = (event: { minute: number | null; extra: number }) => (event.minute !== null ? formatGoalMinute(event) : '–')
const benchGoalsTitle = (bench: Bench) =>
  bench.goals.length ? `Gole zmienników: ${bench.goals.map((item) => `${benchGoalLine(item)} (wszedł ${minuteText(item.sub)})`).join(', ')}` : 'Bez gola zmiennika'
const benchAssistsTitle = (bench: Bench) =>
  bench.assists.length
    ? `Asysty zmienników: ${bench.assists.map((item) => `${item.sub.on ? shortDisplayName(item.sub.on) : 'zmiennik'} przy golu ${item.goal.scorer ? shortDisplayName(item.goal.scorer) : '?'}${item.goal.minute !== null ? ` ${formatGoalMinute(item.goal)}` : ''}`).join(', ')}`
    : 'Bez asysty zmiennika'
// „bez goli zmienników 0:1 — porażka; z nimi 2:1 — wygrana”; null — bez goli zmienników albo bez wyniku meczu.
function benchSummary(match: PublicMatch, bench: Bench): string | null {
  if (!bench.without || !bench.outcome || !bench.outcomeWithout) return null
  return `bez goli zmienników ${bench.without.home}:${bench.without.away} — ${OUTCOME_WORDS[bench.outcomeWithout]}; z nimi ${match.homeGoals}:${match.awayGoals} — ${OUTCOME_WORDS[bench.outcome]}`
}
const benchFallback = (bench: Bench) => (bench.goals.length ? 'Brak wyniku meczu w danych' : 'Zmiennik tylko asystował — wynik bez zmian')

function BenchWithoutValue({ match, bench }: { match: PublicMatch; bench: Bench }) {
  const summary = benchSummary(match, bench)
  if (!bench.without || !summary) return <span className="text-[var(--kv-text-subtle)]" data-tooltip={benchFallback(bench)}>–</span>
  return <span data-tooltip={`Wynik ${summary}${bench.points > 0 ? ` (+${bench.points} pkt)` : ''}`}>{bench.without.home}:{bench.without.away}</span>
}

function BenchPointsValue({ match, bench }: { match: PublicMatch; bench: Bench }) {
  const summary = benchSummary(match, bench) ?? benchFallback(bench)
  if (bench.points <= 0) {
    const title = bench.goals.length ? `${bench.goals.length === 1 ? 'Gol zmiennika nie zmienił' : 'Gole zmienników nie zmieniły'} wyniku: ${summary}` : 'Bez gola zmiennika — 0 pkt'
    return <span className="text-[var(--kv-text-subtle)]" data-tooltip={title}>0</span>
  }
  return <span data-tooltip={`${bench.goals.length === 1 ? 'Gol zmiennika dał' : 'Gole zmienników dały'} ${bench.points} pkt: ${summary}`}>+{bench.points}</span>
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

// Rozwinięcie meczu: 1. skład linia po linii (kapitan, debiutanci), zmiany Polski po kolei (wszedł ▲ / zszedł ▼,
// dopisek przy zmianie bramkarza), minuty zmian rywala, rotacja względem poprzedniego meczu, doświadczenie 1. składu
// (występy każdego — w dymku) i odnośnik do strony meczu.
function MatchSquadDetails({ entry, href, nested }: { entry: SquadEntry; href: string; nested: boolean }) {
  const { flow, squad, match } = entry
  const debutIds = new Set(squad.debutants.map((debut) => debut.person.id))
  const lines = lineupLines(flow.lineup)
  const rotation = squad.rotation
  const rival = opponentOf(match)
  const rivalShort = (match.polandSide === 2 ? match.homeFifa : match.awayFifa) ?? rival
  const bench = squad.bench
  return (
    <div
      className={`border-t border-[var(--kv-row-border)] ${nested ? 'pl-6 md:pl-14' : 'pl-3 md:pl-8'} pr-2`}
      style={{ backgroundColor: 'var(--kv-row-bg)', backgroundImage: 'linear-gradient(var(--kv-marked-shade), var(--kv-marked-shade))' }}
    >
      <MatchTimeline flow={flow} match={match} bench={bench} rival={{ name: rival, short: rivalShort }} />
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
          <div className="mt-2 text-[13px] text-[var(--kv-text-muted)]" data-tooltip={rotationTitle(rotation, entry.gap)}>
            {rotation ? (
              <>
                <span className="font-semibold text-[var(--kv-text)]">Rotacja {rotation.count}</span>
                {` względem meczu ${rotation.previous.homeTeamName} – ${rotation.previous.awayTeamName} (${formatDate(rotation.previous.date)}${rotation.phase ? `; poprzedni w ${rotation.phase}` : ''})${rotation.newCoach ? ', nowy trener' : ''}`}
                {rotation.newcomers.length ? <span className="block">Doszli: {rotation.newcomers.map((person) => shortDisplayName(person)).join(', ')}</span> : null}
                {rotation.dropped.length ? <span className="block">Wypadli: {rotation.dropped.map((person) => shortDisplayName(person)).join(', ')}</span> : null}
              </>
            ) : (
              `Rotacja — brak porównania: ${rotationGapReason(entry.gap)}`
            )}
          </div>
          {squad.experience ? (
            <div className="mt-1 text-[13px] text-[var(--kv-text-muted)]" data-tooltip={`Występy w reprezentacji przed meczem: ${experienceLine(squad.experience)}`}>
              {squad.experience.players[0].caps === 0 ? (
                <><span className="font-semibold text-[var(--kv-text)]">Doświadczenie 0</span> — cały 1. skład w debiucie</>
              ) : (
                <>
                  <span className="font-semibold text-[var(--kv-text)]">Doświadczenie śr. {experiencePerPlayer(squad.experience.total)}</span>
                  {` występu w kadrze na zawodnika (razem ${capsText(squad.experience.total)}); najwięcej — ${shortDisplayName(squad.experience.players[0].person)} (${squad.experience.players[0].caps})`}
                </>
              )}
            </div>
          ) : null}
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
                {bench.goals.filter((item) => item.sub === sub).map((item, goalIndex) => (
                  <span
                    key={`g${goalIndex}`}
                    className="ml-1.5 inline-flex items-center gap-0.5 whitespace-nowrap align-middle text-[13px] font-semibold text-[var(--kv-text)]"
                    data-tooltip={`Gol ${minuteText(item.goal)}${item.goal.kind === 'penalty' ? ' z karnego' : ''}${item.after === null ? '' : item.after === 0 ? ' — w minucie wejścia' : ` — ${item.after} min po wejściu`}`}
                  >
                    <GoalIcon className="h-3.5 w-3.5" aria-label="gol" />
                    {minuteText(item.goal)}{item.goal.kind === 'penalty' ? ' (k.)' : ''}
                  </span>
                ))}
                {bench.assists.filter((item) => item.sub === sub).map((item, assistIndex) => (
                  <span
                    key={`a${assistIndex}`}
                    className="ml-1.5 inline-flex items-center gap-0.5 whitespace-nowrap align-middle text-[13px] font-semibold text-[var(--kv-text-muted)]"
                    data-tooltip={`Asysta przy golu ${item.goal.scorer ? shortDisplayName(item.goal.scorer) : '?'} ${minuteText(item.goal)}`}
                  >
                    <AssistIcon className="h-3.5 w-3.5" aria-label="asysta" />
                    {minuteText(item.goal)}
                  </span>
                ))}
                <span className="text-[var(--kv-text-subtle)]">{'  '}</span>
                <span className="ml-2 text-[var(--kv-loss)]" aria-label="zszedł">▼</span>{' '}
                <span className="text-[var(--kv-text-muted)]">{sub.off ? shortDisplayName(sub.off) : 'nieznany'}</span>
                {squad.keeperSubs.includes(sub) ? <span className="ml-1.5 whitespace-nowrap text-[12px] text-[var(--kv-text-subtle)]">· zmiana bramkarza</span> : null}
              </span>
            </div>
          ))}
          {bench.goals.length && bench.without && bench.outcomeWithout ? (
            <div className="mt-2 text-[13px] text-[var(--kv-text-muted)]" data-tooltip={`Wynik ${benchSummary(match, bench) ?? ''}`}>
              <span className="font-semibold text-[var(--kv-text)]">
                {bench.points > 0
                  ? `${bench.goals.length === 1 ? 'Gol zmiennika dał' : 'Gole zmienników dały'} ${bench.points} pkt`
                  : `${bench.goals.length === 1 ? 'Gol zmiennika nie zmienił' : 'Gole zmienników nie zmieniły'} wyniku`}
              </span>
              {` — bez ${bench.goals.length === 1 ? 'niego' : 'nich'} ${bench.without.home}:${bench.without.away} (${bench.points > 0 ? OUTCOME_WORDS[bench.outcomeWithout] : `też ${OUTCOME_WORDS[bench.outcomeWithout]}`})`}
            </div>
          ) : null}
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
  // Grupy trzymają średnią sumę 1. składu (sortowanie, wykresy) — pokazujemy na zawodnika.
  if (key === 'experience') return experiencePerPlayer(value)
  if (key === 'perPlayer') return formatDecimal(value, 1)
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
  // Wszystkie rozegrane mecze (debiutanci i doświadczenie — bez filtrów, rotacja — mecz po meczu albo w edycji).
  allMatches: readonly PublicMatch[]
  flows: ReadonlyMap<number, MatchFlow>
  numbers: ReadonlyMap<number, number>
  pending: boolean
  error: string | null
  matchHref: (match: PublicMatch) => string
  // Skrót „Jedenastka →” w rozwiniętym roku / dekadzie / rozgrywkach — Mecze → Jedenastka tej grupy.
  onEleven: (grouping: 'year' | 'decade' | 'competition', id: string) => void
  desktop: boolean
  resetKey: string
  // Lata turniejów (MŚ, ME, IO) — znaczniki pod osią wykresów Wg lat (ze wszystkich rozegranych meczów).
  marks: TournamentMarks
}

export function useMatchSquadTab({
  active,
  decades,
  state,
  onChange,
  matches,
  allMatches,
  flows,
  numbers,
  pending,
  error,
  matchHref,
  onEleven,
  desktop,
  resetKey,
  marks,
}: SquadTabProps): { stats: SquadStats; label: string; isDefault: boolean; content: ReactNode; decadesReason: string | undefined; decadesMeaning: string } {
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set())
  const [openMatch, setOpenMatch] = useState<string | null>(null)
  const [page, setPage] = useState({ key: resetKey, count: KV_PAGE_SIZE })
  const visibleCount = page.key === resetKey ? page.count : KV_PAGE_SIZE

  const view = state.view

  // Debiutanci, doświadczenie i rotacja — wszystkie rozegrane mecze (bez filtrów; rotacja w trybie z pola „Rotacja
  // w edycji”); bramkarze — kto zaczynał w bramce w którymkolwiek meczu.
  const debuts = useMemo(() => (active ? debutMap(allMatches, flows) : new Map<number, DebutEntry[]>()), [active, allMatches, flows])
  const experiences = useMemo(() => (active ? experienceMap(allMatches, flows) : new Map<number, Experience>()), [active, allMatches, flows])
  const keepers = useMemo(() => (active ? keeperIds(flows) : new Set<string>()), [active, flows])
  const rotationEdition = state.rotEd
  const rotationIndex = useMemo(() => (active ? rotationMap(allMatches, flows, rotationEdition ? 'edition' : 'match') : null), [active, allMatches, flows, rotationEdition])

  const scope = useMemo(() => {
    if (!active) return []
    const list: SquadEntry[] = []
    for (const match of matches) {
      const flow = flows.get(match.idx)
      if (!flow) continue
      const squad = matchSquad(flow, debuts.get(match.idx), rotationIndex?.rotations.get(match.idx) ?? null, { experience: experiences.get(match.idx) ?? null, keepers, match })
      list.push({ match, number: numbers.get(match.idx) ?? null, flow, squad, gap: rotationIndex?.gaps.get(match.idx) ?? null })
    }
    return list.sort((a, b) => dateValue(b.match) - dateValue(a.match))
  }, [active, matches, flows, numbers, debuts, rotationIndex, experiences, keepers])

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
  const chartShows = CHART_SHOW_BY_VIEW[view] ?? PERIOD_CHARTS
  const chartShow: SquadChartShow = chartShows.find((key) => key === state.cshow) ?? chartShows[0]
  // ☑ Wygładź — Wg lat: rok ± 2 lata (wykresy liczb na mecz). Wg doświadczenia → Punkty na mecz: przyciski Słupki / Linia
  // (2026-12-23 — płynna linia zamiast słupków w przedziałach; wcześniej osobny wykres, potem pole Wygładź).
  const lineAvailable = presentation === 'chart' && view === 'experience' && chartShow === 'ppm'
  const lineOn = lineAvailable && state.line
  const smoothAvailable = presentation === 'chart' && view === 'year' && (chartShow === 'subs' || chartShow === 'rotation' || chartShow === 'experience' || chartShow === 'debuts')
  const smoothOn = smoothAvailable && state.smooth
  // „Oznacz dekady kolorem”: Wszystkie i Rekordy — dekada meczu, Wg lat / Wg dekad — dekada wiersza; widoki bez „kiedy”
  // i wykres — pole wyszarzone.
  const decadeLessRows = view === 'competition' ? 'rozgrywki'
    : view === 'minutes' ? 'przedziały minut'
      : view === 'formations' ? 'formacje'
        : view === 'experience' ? 'przedziały doświadczenia'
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
        case 'experience': return entry.squad.experience ? entry.squad.experience.total : factor > 0 ? Infinity : -Infinity
        case 'subsPoland': return entry.squad.poland.length
        case 'subsRival': return entry.squad.rival.length
        case 'rotation': return entry.squad.rotation ? entry.squad.rotation.count : factor > 0 ? Infinity : -Infinity
        case 'debutants': return entry.squad.debutants.length
        default: return dateValue(entry.match)
      }
    }
    return [...scope].sort((a, b) => factor * (value(a) - value(b)) || dateValue(b.match) - dateValue(a.match))
  }, [view, scope, sortKey, sortDir])

  // Zmiennicy → Gole i asysty: mecze z golem albo asystą zmiennika w kolejności sortowania (punkty — przy równych
  // więcej goli zmienników wyżej; potem nowsze wyżej).
  const benchEntries = useMemo(() => {
    if (view !== 'subs') return []
    const factor = sortDir === 'asc' ? 1 : -1
    const value = (entry: SquadEntry): number => {
      const { bench } = entry.squad
      switch (sortKey) {
        case 'benchGoals': return bench.goals.length
        case 'benchAssists': return bench.assists.length
        case 'benchPoints': return bench.points
        default: return dateValue(entry.match)
      }
    }
    return scope
      .filter((entry) => entry.squad.bench.goals.length + entry.squad.bench.assists.length > 0)
      .sort((a, b) =>
        factor * (value(a) - value(b))
        || (sortKey === 'benchPoints' ? b.squad.bench.goals.length - a.squad.bench.goals.length : 0)
        || dateValue(b.match) - dateValue(a.match))
  }, [view, scope, sortKey, sortDir])

  const groups = useMemo<SquadGroup[]>(() => {
    let list: SquadGroup[]
    if (isPeriodView(view)) list = periodGroups(scope, view)
    else if (view === 'minutes') list = minuteGroups(scope)
    else if (view === 'formations') list = formationGroups(scope)
    else if (view === 'experience') list = experienceGroups(scope)
    else return []
    const factor = sortDir === 'asc' ? 1 : -1
    const order = (group: SquadGroup) => group.values.date ?? 0
    list.sort((a, b) => factor * ((a.values[sortKey] ?? -Infinity) - (b.values[sortKey] ?? -Infinity)) || (view === 'minutes' || view === 'experience' ? order(a) - order(b) : order(b) - order(a)))
    return list
  }, [view, scope, sortKey, sortDir])

  // Skala wykresów Wg lat / dekad / rozgrywek: oś obejmuje wartości z Wygładź i bez (Wg lat), a przy Rotacji — także
  // drugiego trybu (mecz po meczu / w edycji). Pola zmieniają słupki, nie oś (uwagi użytkownika 2026-12-22: skala
  // skakała przy kliknięciu i myliła).
  const chartScaleMax = useMemo(() => {
    if (!active || presentation !== 'chart' || !isPeriodView(view)) return null
    const values = smoothAvailable ? periodScaleValues(groups, chartShow, true) : []
    if (chartShow === 'rotation') {
      const other = rotationMap(allMatches, flows, rotationEdition ? 'match' : 'edition')
      const otherScope = scope.map((entry) => ({ ...entry, squad: { ...entry.squad, rotation: other.rotations.get(entry.match.idx) ?? null } }))
      values.push(...periodScaleValues(periodGroups(otherScope, view), 'rotation', smoothAvailable))
    }
    return values.length > 0 ? Math.max(...values) : null
  }, [active, presentation, view, smoothAvailable, groups, chartShow, allMatches, flows, rotationEdition, scope])

  const recordRows = useMemo(() => (view === 'records' ? RECORD_DEFS.map((def) => buildRecordRow(def, scope)) : []), [view, scope])

  const totals = useMemo(() => {
    let poland = 0
    let rival = 0
    let rotationSum = 0
    let rotationCount = 0
    let debutants = 0
    let same = 0
    let fresh = 0
    let experienceSum = 0
    let experienceCount = 0
    for (const entry of scope) {
      poland += entry.squad.poland.length
      rival += entry.squad.rival.length
      debutants += entry.squad.debutants.length
      if (entry.squad.experience) {
        experienceSum += entry.squad.experience.total
        experienceCount += 1
      }
      const rotation = entry.squad.rotation
      if (rotation) {
        rotationSum += rotation.count
        rotationCount += 1
        if (rotation.count === 0) same += 1
        if (rotation.count === 11) fresh += 1
      }
    }
    return { matches: scope.length, poland, rival, rotationSum, rotationCount, debutants, same, fresh, experienceSum, experienceCount }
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
    if (view === 'subs') {
      let goals = 0
      let assists = 0
      let points = 0
      let polish = 0
      let goalMatches = 0
      let assistMatches = 0
      const effects = new Map<string, number>()
      for (const entry of scope) {
        const { bench } = entry.squad
        goals += bench.goals.length
        assists += bench.assists.length
        points += bench.points
        if (bench.goals.length) goalMatches += 1
        if (bench.assists.length) assistMatches += 1
        if (bench.effect) effects.set(bench.effect, (effects.get(bench.effect) ?? 0) + 1)
        for (const goal of entry.flow.goals) if (goal.polish && goal.kind !== 'own') polish += 1
      }
      const gained = BENCH_EFFECTS.filter((effect) => effect.points > 0).map((effect) => `${effect.label.toLowerCase()} — ${matchesText(effects.get(effect.key) ?? 0)}`).join(', ')
      return [
        {
          value: formatNumber(goals),
          label: 'Gole zmienników',
          title: `Gole Polaków, którzy weszli z ławki (także z karnych; bez samobójczych): ${formatNumber(goals)} z ${formatNumber(polish)} goli Polaków (${formatShare(polish ? goals / polish : null)}) ${matchesIn(goalMatches)}`,
          filters: 'applied',
        },
        { value: formatNumber(assists), label: 'Asysty zmienników', title: `Asysty zmienników: ${formatNumber(assists)} ${matchesIn(assistMatches)}`, filters: 'applied' },
        {
          value: formatNumber(points),
          label: 'Punkty z ich goli',
          title: `Punkty, które dały gole zmienników — bez nich Polska miałaby o ${formatNumber(points)} pkt mniej: ${gained}`,
          filters: 'applied',
        },
      ]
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
    if (view === 'experience') {
      const mean = average(totals.experienceSum, totals.experienceCount)
      const top = [...groups].sort((a, b) => (b.values.matches ?? 0) - (a.values.matches ?? 0) || (a.values.date ?? 0) - (b.values.date ?? 0))[0]
      const topBucket = top ? EXPERIENCE_BUCKETS.find((bucket) => bucket.key === top.id) : undefined
      return [
        { value: formatNumber(totals.experienceCount), label: 'Mecze', title: `Mecze z pełnym 1. składem w danych: ${formatNumber(totals.experienceCount)} ${matchesOf(scope.length)}`, filters: 'applied' },
        {
          value: mean === null ? '–' : experiencePerPlayer(mean),
          label: 'Doświadczenie',
          title: mean === null ? 'Brak meczów z pełnym 1. składem' : `Średnio ${experiencePerPlayer(mean)} występu w kadrze na zawodnika 1. składu przed meczem (razem ${capsText(Math.round(mean))}). ${EXPERIENCE_NOTE}`,
          filters: 'applied',
        },
        {
          value: top && topBucket && (top.values.matches ?? 0) > 0 ? topBucket.short : '–',
          label: 'Najczęściej',
          title: top && (top.values.matches ?? 0) > 0
            ? `Najczęstszy przedział: średnio ${top.label} występów na zawodnika — ${matchesText(top.values.matches ?? 0)} (${formatShare(top.values.share ?? null)}), ${formatPerMatch(top.values.ppm ?? null)} pkt na mecz`
            : 'Najczęstszy przedział doświadczenia',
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
        label: rotationEdition ? 'Rotacja w edycji' : 'Rotacja',
        title: `Rotacja składu ${rotationEdition ? 'w edycji' : 'mecz po meczu'} — średnio ilu zawodników 1. składu nie zaczynało ${rotationEdition ? 'meczu porównania (mecz MŚ / ME / LN — poprzedniego meczu tej samej edycji, towarzyski i IO — poprzedniego meczu)' : 'poprzedniego meczu reprezentacji'}: ${formatDecimal(rotation)} (${matchesText(totals.rotationCount)} z porównaniem). Ten sam skład: ${matchesText(totals.same)}, cały nowy: ${matchesText(totals.fresh)}. ${ROTATION_NOTE}`,
        filters: 'applied',
      },
    ]
  }, [active, scope, view, recordRows, groups, totals, rotationEdition])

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
    if (view === 'experience') {
      // Przedziały od najmniej doświadczonych; pusty przedział — puste miejsce na osi (jak lata bez meczów).
      const ordered = [...groups].sort((a, b) => (a.values.date ?? 0) - (b.values.date ?? 0))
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
      const withExperience = scope.filter((entry) => entry.squad.experience)
      const allWins = withExperience.filter((entry) => entry.flow.outcome === 'W').length
      const allDraws = withExperience.filter((entry) => entry.flow.outcome === 'D').length
      if (chartShow === 'ppm' && lineOn) {
        const points = withExperience.map((entry) => ({ x: (entry.squad.experience?.total ?? 0) / FULL_XI, y: entry.flow.outcome === 'W' ? 3 : entry.flow.outcome === 'D' ? 1 : 0 }))
        const size = movingWindowSize(points.length)
        return { kind: 'rolling' as const, windows: movingAverageByX(points, size), size, average: ppmOf(allWins, allDraws, withExperience.length) }
      }
      if (chartShow === 'decades') {
        const byDecade = new Map<number, { counts: Record<string, number>; total: number; caps: number }>()
        for (const entry of withExperience) {
          const start = decadeStartForYear(entry.match.year)
          const item = byDecade.get(start) ?? { counts: {}, total: 0, caps: 0 }
          const key = experienceBucketOf(entry.squad.experience?.total ?? 0).key
          item.counts[key] = (item.counts[key] ?? 0) + 1
          item.total += 1
          item.caps += entry.squad.experience?.total ?? 0
          byDecade.set(start, item)
        }
        const rows: ShareSplitRow[] = [...byDecade.entries()]
          .sort((a, b) => a[0] - b[0])
          .map(([start, item]) => ({
            id: String(start),
            label: `${start}–${start + 9}`,
            total: item.total,
            values: item.counts,
            detail: `śr. ${experiencePerPlayer(item.caps / item.total)} występu na zawodnika (razem ${formatNumber(Math.round(item.caps / item.total))})`,
          }))
        return { kind: 'share' as const, rows }
      }
      let wins = 0
      let draws = 0
      let known = 0
      const slots: CardsChartSlot[] = ordered.map((group) => {
        const n = group.values.matches ?? 0
        wins += group.values.wins ?? 0
        draws += group.values.draws ?? 0
        known += n
        return {
          id: group.id,
          label: group.label,
          short: EXPERIENCE_BUCKETS.find((bucket) => bucket.key === group.id)?.short,
          note: matchesText(n),
          noteShort: formatNumber(n),
          a: n ? group.values.ppm ?? null : null,
          b: null,
          lines: n
            ? [`${formatPerMatch(group.values.ppm ?? null)} pkt na mecz`, `${matchesText(n)}: ${group.values.wins ?? 0}-${group.values.draws ?? 0}-${group.values.losses ?? 0} (Z-R-P)`, group.title ?? '']
            : ['Brak meczów w tym przedziale'],
        }
      })
      return { kind: 'bars' as const, mode: 'total' as const, slots, series: [{ label: 'Punkty na mecz', color: SINGLE_COLOR }], decimals: 2, average: ppmOf(wins, draws, known), time: false }
    }
    if (view === 'subs') {
      // Co zmieniły gole zmienników: mecze z golem zmiennika według wyniku bez nich → wyniku meczu (stała kolejność).
      const counts = new Map<string, { matches: number; goals: number }>()
      for (const entry of scope) {
        const { bench } = entry.squad
        if (!bench.effect) continue
        const item = counts.get(bench.effect) ?? { matches: 0, goals: 0 }
        item.matches += 1
        item.goals += bench.goals.length
        counts.set(bench.effect, item)
      }
      const slots: CardsChartSlot[] = BENCH_EFFECTS.map((effect) => {
        const item = counts.get(effect.key) ?? { matches: 0, goals: 0 }
        return {
          id: effect.key,
          label: effect.label,
          short: effect.short,
          note: effect.points ? `+${effect.points} pkt` : '0 pkt',
          noteShort: effect.points ? `+${effect.points}` : '0',
          a: item.matches,
          b: null,
          lines: [
            `${effect.label}: ${matchesText(item.matches)}`,
            effect.title,
            ...(item.matches ? [`Gole zmienników: ${formatNumber(item.goals)}${effect.points ? `; razem +${formatNumber(effect.points * item.matches)} pkt` : ''}`] : []),
          ],
        }
      })
      return { kind: 'bars' as const, mode: 'total' as const, slots, series: [{ label: 'Mecze z golem zmiennika', color: SINGLE_COLOR }], decimals: 0, average: null, time: false }
    }
    const series: CardsChartSeries[] = [{ label: 'Polska', color: POLAND_COLOR }, { label: 'Rywale', color: RIVAL_COLOR, overlayOpacity: RIVAL_OVERLAY_OPACITY }]
    if (view === 'minutes' && chartShow === 'when') {
      const rows: SubTimingRow[] = [...groups]
        .sort((a, b) => (a.values.date ?? 0) - (b.values.date ?? 0))
        .map((group) => ({
          id: group.id,
          label: group.label,
          title: group.title ?? group.label,
          counts: group.when ?? { lead: 0, draw: 0, trail: 0 },
        }))
      return { kind: 'when' as const, rows }
    }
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
      // ☑ Wygładź — periodPooled / periodPoint (te same funkcje liczą wspólną skalę, `chartScaleMax`).
      const pooled = smoothOn ? periodPooled(groups, chartShow) : null
      const slots: CardsChartSlot[] = []
      for (let start = first; starts.length > 0 && start <= last; start += step) {
        const group = byStart.get(start)
        const n = group?.values.matches ?? 0
        const label = view === 'decade' ? `${start}–${start + 9}` : String(start)
        const { ownStarter, ownSub, smooth, value, second } = periodPoint(group, start, chartShow, pooled)
        const one = (value: number | null) => (value === null ? '–' : formatDecimal(value, 1))
        const two = (value: number | null) => formatPerMatch(value)
        slots.push({
          id: String(start),
          label,
          short: view === 'decade' ? `${String(start).slice(2)}–${String(start + 9).slice(2)}` : undefined,
          note: view === 'decade' ? matchesText(n) : undefined,
          noteShort: view === 'decade' ? formatNumber(n) : undefined,
          a: value,
          b: second,
          lines: !group
            ? ['Brak meczów']
            : chartShow === 'subs'
              ? [
                ...(smooth ? [`Wygładzone (${smooth.years}, ${matchesText(smooth.aOf)}): Polska ${two(smooth.a)} · rywale ${two(smooth.b)} na mecz`, 'W samym roku:'] : []),
                matchesText(n),
                `Polska: ${formatPerMatch(group.values.pmPoland ?? null)} na mecz (${subsText(group.values.poland ?? 0)})`,
                `Rywale: ${formatPerMatch(group.values.pmRival ?? null)} na mecz (${subsText(group.values.rival ?? 0)})`,
              ]
              : chartShow === 'rotation'
                ? smooth
                  ? [`Wygładzone (${smooth.years}, ${matchesText(smooth.aOf)} z porównaniem): rotacja ${two(smooth.a)}`, `W samym roku: ${formatDecimal(group.values.rotation ?? null)}`, matchesText(n)]
                  : [`Rotacja składu: ${formatDecimal(group.values.rotation ?? null)}`, matchesText(n)]
                : chartShow === 'experience' && smooth
                  ? [
                    `Wygładzone (${smooth.years}): 1. skład ${one(smooth.a)} · zmiennicy ${one(smooth.b)} występu na zawodnika`,
                    `W samym roku: 1. skład ${one(ownStarter)} · zmiennicy ${one(ownSub)}`,
                    matchesText(n),
                  ]
                  : chartShow === 'experience'
                    ? experienceSlotLines(group)
                    : [
                      ...(smooth ? [`Wygładzone (${smooth.years}, ${matchesText(smooth.aOf)}): ${two(smooth.a)} debiutanta na mecz`, 'W samym roku:'] : []),
                      `Debiutanci na mecz: ${formatPerMatch(group.values.debutantsPm ?? null)}`,
                      `${formatNumber(group.values.debutants ?? 0)} ${pluralPl(group.values.debutants ?? 0, ...DEBUT_WORDS)} ${matchesIn(n)}`,
                    ],
        })
      }
      const subs = chartShow === 'subs'
      const experience = chartShow === 'experience'
      return {
        kind: 'bars' as const,
        mode: subs ? ('overlay' as const) : experience ? ('lines' as const) : ('total' as const),
        slots,
        series: subs ? series
          : experience ? EXPERIENCE_SERIES
            : [{ label: CHART_SHOW_OPTIONS.find((option) => option.key === chartShow)?.label ?? '', color: SINGLE_COLOR }],
        decimals: experience ? 1 : 2,
        average: subs || experience ? null
          : chartShow === 'rotation' ? average(totals.rotationSum, totals.rotationCount)
            : average(totals.debutants, totals.matches),
        time: view === 'year',
      }
    }
    // Wg rozgrywek: wiersze tabeli w stałej kolejności. Doświadczenie — 1. skład i zmiennicy obok siebie, na zawodnika
    // (prośba użytkownika 2026-12-22: „czy na turniejach są większe doświadczenia niż w towarzyskich”); Debiutanci —
    // słupek i średnia.
    const slots: CardsChartSlot[] = [...groups]
      .sort((a, b) => (b.values.date ?? 0) - (a.values.date ?? 0))
      .map((group) => {
        const n = group.values.matches ?? 0
        const base = { id: group.id, label: group.label, short: COMPETITION_SHORT[group.id as CompetitionKind] }
        if (chartShow === 'experience') return { ...base, a: perStarterOf(group.experienceRaw), b: perSubOf(group.experienceRaw), lines: experienceSlotLines(group) }
        if (chartShow === 'rotation') {
          const raw = group.rotationRaw ?? { sum: 0, count: 0 }
          return {
            ...base,
            a: group.values.rotation ?? null,
            b: null,
            lines: raw.count
              ? [`Rotacja ${formatDecimal(group.values.rotation ?? null)} — nowi w 1. składzie na mecz`, `${formatNumber(raw.sum)} nowych w ${matchesIn(raw.count).replace(/^w /, '')} z porównaniem`]
              : ['Brak meczów z porównaniem'],
          }
        }
        if (chartShow === 'debuts') {
          return {
            ...base,
            a: group.values.debutantsPm ?? null,
            b: null,
            lines: [`Debiutanci na mecz: ${formatPerMatch(group.values.debutantsPm ?? null)}`, `${formatNumber(group.values.debutants ?? 0)} ${pluralPl(group.values.debutants ?? 0, ...DEBUT_WORDS)} ${matchesIn(n)}`],
          }
        }
        return {
          ...base,
          a: group.values.pmPoland ?? null,
          b: group.values.pmRival ?? null,
          lines: [
            matchesText(n),
            `Polska: ${formatPerMatch(group.values.pmPoland ?? null)} na mecz (${subsText(group.values.poland ?? 0)})`,
            `Rywale: ${formatPerMatch(group.values.pmRival ?? null)} na mecz (${subsText(group.values.rival ?? 0)})`,
          ],
        }
      })
    if (chartShow === 'experience') return { kind: 'bars' as const, mode: 'pairs' as const, slots, series: EXPERIENCE_SERIES, decimals: 1, average: null, time: false }
    if (chartShow === 'rotation') {
      return { kind: 'bars' as const, mode: 'total' as const, slots, series: [{ label: 'Rotacja składu', color: SINGLE_COLOR }], decimals: 2, average: average(totals.rotationSum, totals.rotationCount), time: false }
    }
    if (chartShow === 'debuts') {
      return { kind: 'bars' as const, mode: 'total' as const, slots, series: [{ label: 'Debiutanci na mecz', color: SINGLE_COLOR }], decimals: 2, average: average(totals.debutants, totals.matches), time: false }
    }
    return { kind: 'bars' as const, mode: 'pairs' as const, slots, series, decimals: 2, average: null, time: false }
  }, [presentation, view, scope, groups, chartShow, totals, smoothOn, lineOn])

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

  // Rotacja: na końcu opisu — tryb („Teraz: mecz po meczu / rotacja w edycji”).
  const headColumns = (columns: readonly StatColumn[]): KvHeadColumn[] =>
    columns.map((column) => ({
      ...column,
      title: column.key === 'rotation' ? `${column.title} ${rotationModeNote(rotationEdition)}` : column.title,
      sortable: (sortKeys as readonly string[]).includes(column.key),
      filters: 'applied',
    }))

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
      case 'experience': return <ExperienceValue experience={squad.experience} />
      case 'perPlayer': return <ExperienceValue experience={squad.experience} />
      case 'subsRival': return <CountValue value={squad.rival.length} title={rivalSubsTitle(squad.rival)} />
      case 'rotation': return <RotationValue rotation={squad.rotation} gap={entry.gap} />
      case 'debutants': return <CountValue value={squad.debutants.length} title={debutsTitle(squad.debutants)} />
      case 'benchGoals': return <CountValue value={squad.bench.goals.length} title={benchGoalsTitle(squad.bench)} />
      case 'benchAssists': return <CountValue value={squad.bench.assists.length} title={benchAssistsTitle(squad.bench)} />
      case 'benchWithout': return <BenchWithoutValue match={entry.match} bench={squad.bench} />
      case 'benchPoints': return <BenchPointsValue match={entry.match} bench={squad.bench} />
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
            <ValueCells columns={EXPERIENCE_COLUMNS} activeKey={sortKey} values={[matchValue(entry, 'experience')]} className="max-md:hidden" />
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
      case 'results': {
        const side = match.polandSide
        const scored = goalsOfSide(match, side)
        const conceded = goalsOfSide(match, otherSide(side))
        const points = flow.outcome === 'W' ? 3 : flow.outcome === 'D' ? 1 : 0
        const pointsCell = <span data-tooltip="Punkty Polski w meczu (3 za zwycięstwo, 1 za remis; karne = remis)">{points}</span>
        cells = (
          <>
            <ValueCells columns={PPM_COLUMNS} activeKey="" values={[pointsCell]} className="max-md:hidden" />
            <ValueCells columns={GOAL_COLUMNS} activeKey="" values={[scored, conceded]} className="max-md:hidden" />
            {kind.tail === 'experience'
              ? <ValueCells columns={EXPERIENCE_VALUE_COLUMNS} activeKey="" values={[matchValue(entry, 'perPlayer')]} className="max-md:hidden" />
              : <span className="max-md:hidden" aria-hidden />}
          </>
        )
        // Telefon: to, co pokazuje kolumna zmienna grup (bramki, doświadczenie albo punkty).
        phone = phoneVariable === 'scored' ? scored
          : phoneVariable === 'conceded' ? conceded
            : phoneVariable === 'perPlayer' && kind.tail === 'experience' ? matchValue(entry, 'perPlayer')
              : pointsCell
        break
      }
      case 'bucket': {
        const counts = bucketCounts(flow, kind.bucket)
        cells = (
          <>
            <ValueCells
              columns={BUCKET_COLUMNS}
              activeKey=""
              values={[
                <CountValue key="pl" value={counts.poland} title={counts.poland ? `Zmiany Polski w tym przedziale: ${counts.poland} — ${whenText(counts.when)}` : undefined} />,
                <CountValue key="rv" value={counts.rival} />,
                counts.poland + counts.rival,
              ]}
              className="max-md:hidden"
            />
            <span className="max-md:hidden" aria-hidden />
          </>
        )
        phone = <span data-tooltip="Zmiany w tym przedziale: Polska – rywal">{counts.poland}-{counts.rival}</span>
        break
      }
      case 'bench':
        cells = <ValueCells columns={BENCH_COLUMNS} activeKey={sortKey} values={BENCH_COLUMNS.map((column) => matchValue(entry, column.key))} className="max-md:hidden" />
        phone = matchValue(entry, phoneVariable)
        break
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
        {isOpen ? <MatchSquadDetails entry={entry} href={matchHref(match)} nested={nested} /> : null}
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
      label: key === 'date' ? FIRST_LABELS[view]
        : view === 'minutes' && (key === 'poland' || key === 'rival' || key === 'total') ? SORT_LABELS[key].replace(')', ' w przedziale)')
          : SORT_LABELS[key],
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
        <KvHeadGroup columns={headColumns(EXPERIENCE_COLUMNS)} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup label="Zmiany w meczu" columns={headColumns(SUB_COLUMNS)} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={headColumns(ROTATION_COLUMNS)} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={headColumns(DEBUT_COLUMNS)} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={[phoneHead(phoneVariable, MOBILE_WIDE_COL, [...EXPERIENCE_COLUMNS, ...SUB_COLUMNS, ...ROTATION_COLUMNS, ...DEBUT_COLUMNS])]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="md:hidden" sortHint />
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

  function renderBench() {
    if (benchEntries.length === 0) return <KvPanelMessage>Brak meczów z golem albo asystą zmiennika w zakresie filtrów.</KvPanelMessage>
    const visible = benchEntries.slice(0, visibleCount)
    const grid = rowGrid({ kind: 'bench' })
    const header = (
      <>
        <span className="max-md:hidden" />
        <KvHeadGroup columns={[{ key: 'date', label: 'Data', title: 'Data meczu' }]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="justify-self-start" />
        <span className="@container min-w-0 self-end pb-0.5" {...infoTooltip('Mecze, w których zmiennik Polski strzelił gola albo asystował', undefined, null)}>
          <KvHeadCount count={benchEntries.length} words={MATCH_WORDS} className="hidden truncate text-[12px] @min-[3.75rem]:block" />
          <span className="block truncate text-[12px] font-semibold text-[var(--kv-text-muted)] @min-[3.75rem]:hidden">{formatNumber(benchEntries.length)}</span>
        </span>
        <KvHeadGroup columns={[{ key: 'score', label: 'Wynik', title: 'Wynik meczu (ramka: zielona — zwycięstwo Polski, czerwona — porażka)', sortable: false }]} activeKey={sortKey} dir={sortDir} onSort={headSort} />
        <KvHeadGroup label="Zmiennicy" columns={headColumns(BENCH_COLUMNS)} activeKey={sortKey} dir={sortDir} onSort={headSort} className="max-md:hidden" />
        <KvHeadGroup columns={[phoneHead(phoneVariable, MOBILE_WIDE_COL, BENCH_COLUMNS)]} activeKey={sortKey} dir={sortDir} onSort={headSort} className="md:hidden" sortHint />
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
          rows={visible.map((entry, index) => renderMatchRow(entry, index, { kind: 'bench' }, 'bench', false))}
          remaining={benchEntries.length - visible.length}
          onMore={() => setPage({ key: resetKey, count: visibleCount + KV_PAGE_SIZE })}
        />
      </>
    )
  }

  function renderRecords() {
    const valueTitle = 'Wartość rekordu: liczba zmian, minuta zmiany, liczba goli zmienników, minuty od wejścia do gola, liczba debiutantów, występy 1. składu w kadrze, liczba meczów albo długość serii'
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
        { columns: GROUP_EXPERIENCE_COLUMNS },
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
    if (view === 'experience') {
      const first = { label: 'Doświadczenie', title: `Doświadczenie 1. składu — ile występów w reprezentacji mieli zawodnicy 1. składu przed meczem, średnio na zawodnika, w przedziałach co 10 (razem — w dymku; ${EXPERIENCE_NOTE}); tylko mecze z pełnym 1. składem w danych; rozwinięcie — mecze z przedziału. Kolejność stała: ▲ od najmniej doświadczonych, ▼ od najbardziej` }
      const sections = [
        { columns: EXPERIENCE_COUNT_COLUMNS },
        { columns: COMPETITIVE_COLUMNS },
        { label: 'Bilans', columns: BALANCE_COLUMNS },
        { columns: PPM_COLUMNS },
        { label: 'Bramki', columns: GOAL_COLUMNS },
        { columns: EXPERIENCE_VALUE_COLUMNS },
      ]
      return (
        <>
          {mobileSort()}
          <MatchTable gridStyle={EXPERIENCE_GRID} minRem={EXPERIENCE_MIN_REM} header={groupHeader(first, sections, 'matches')} rows={groups.map((group) => renderGroup(group, EXPERIENCE_GRID, sections, 'matches', { kind: 'results', tail: 'experience' }))} />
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
        <MatchTable gridStyle={FORMATIONS_GRID} minRem={FORMATIONS_MIN_REM} header={groupHeader(first, sections, 'matches')} rows={groups.map((group) => renderGroup(group, FORMATIONS_GRID, sections, 'matches', { kind: 'results', tail: 'last' }))} />
      </>
    )
  }

  function renderChart() {
    if (!chartData) return null
    if (chartData.kind === 'when') {
      return <SubTimingChart title="Kiedy Polska zmienia — przedziały minut a wynik w chwili zmiany" rows={chartData.rows} onSelect={(id) => openFromChart(`minutes-${id}`)} />
    }
    if (chartData.kind === 'count') {
      return <CardCountChart buckets={chartData.buckets} matches={scope.length} title="Mecze według liczby zmian — Polska i rywal" words={SUB_WORDS} verb="zrobili" colors={{ poland: POLAND_COLOR, rival: RIVAL_COLOR }} />
    }
    if (chartData.kind === 'rolling') {
      const { size } = chartData
      const of = size >= 100 && size < 200 ? 'ze' : 'z'
      // Oś x — średnio na zawodnika (jak przedziały); w dymku zakres składów okna.
      const describe = (window: MovingWindow) => [
        window.from === window.to
          ? `Składy ze średnio ${formatDecimal(window.from, 1)} występu na zawodnika`
          : `Składy ze średnio ${formatDecimal(window.from, 1)}–${formatDecimal(window.to, 1)} występu na zawodnika`,
        `${formatPerMatch(window.mean)} pkt na mecz — średnia ${of} ${matchesText(window.count)}`,
        window.margin > 0 ? `Zakres niepewności: ${formatPerMatch(Math.max(0, window.mean - window.margin))}–${formatPerMatch(Math.min(3, window.mean + window.margin))}` : 'Jeden mecz — bez zakresu niepewności',
      ]
      const title = `Punkty na mecz według doświadczenia 1. składu${LINE_TITLE_SUFFIX}`
      return (
        <MovingAverageChart
          title={title}
          legend={{ line: `Średnia ${of} ${matchesText(size)} o najbliższym doświadczeniu`, band: 'Zakres niepewności' }}
          windows={chartData.windows}
          average={chartData.average}
          yMax={3}
          yStep={0.5}
          xStep={10}
          xCaption="Występy w kadrze przed meczem — średnio na zawodnika 1. składu"
          color={SINGLE_COLOR}
          describe={describe}
          touchWord="linii"
          selectWhat="mecze z tego przedziału"
          onSelect={(window) => openFromChart(`experience-${experienceBucketOf(window.x * FULL_XI).key}`)}
          ariaLabel={title}
        />
      )
    }
    if (chartData.kind === 'share') {
      return (
        <ShareSplitChart
          title="Przedziały doświadczenia w dekadach — ile meczów zagrał skład o takim doświadczeniu (występy w kadrze przed meczem, średnio na zawodnika 1. składu)"
          parts={EXPERIENCE_PARTS}
          rows={chartData.rows}
          note="Liczby — w dymkach odcinków; od lewej najmniej doświadczone składy (jasne), od prawej najbardziej (ciemne)."
        />
      )
    }
    if (chartData.kind === 'split') {
      return view === 'experience'
        ? <ResultSplitChart title="Wyniki Polski według doświadczenia 1. składu (występy w kadrze przed meczem, średnio na zawodnika)" rows={chartData.rows} onSelect={(id) => openFromChart(`experience-${id}`)} />
        : <ResultSplitChart title="Wyniki Polski według formacji 1. składu" rows={chartData.rows} onSelect={(id) => openFromChart(`formations-${id}`)} />
    }
    const title = view === 'subs'
      ? 'Co zmieniły gole zmienników — wynik bez nich → wynik meczu (mecze z golem zmiennika)'
      : view === 'minutes'
      ? 'Zmiany w przedziałach minut'
      : view === 'experience'
        ? 'Punkty na mecz według doświadczenia 1. składu (występy w kadrze przed meczem, średnio na zawodnika)'
        : view === 'year' || view === 'decade'
          ? `${chartShow === 'subs' ? 'Zmiany na mecz — Polska i rywale'
            : chartShow === 'rotation' ? `Rotacja składu — nowi w 1. składzie na mecz${rotationEdition ? ' — w edycji' : ''}`
              : chartShow === 'experience' ? 'Doświadczenie — występy w kadrze przed meczem, średnio na zawodnika'
                : 'Debiutanci na mecz'}${smoothOn ? SMOOTH_TITLE_SUFFIX : ''}`
          : view === 'competition' && chartShow === 'rotation' ? `Rotacja składu według rozgrywek — nowi w 1. składzie na mecz${rotationEdition ? ' — w edycji' : ''}`
          : view === 'competition' && chartShow === 'experience' ? 'Doświadczenie według rozgrywek — występy w kadrze przed meczem, średnio na zawodnika'
            : view === 'competition' && chartShow === 'debuts' ? 'Debiutanci na mecz według rozgrywek'
              : 'Zmiany na mecz — Polska i rywale'
    const period = view === 'year' ? 'roku' : view === 'decade' ? 'dekady' : view === 'minutes' || view === 'experience' ? 'przedziału' : 'kolumny'
    const selectWhat = view === 'subs' ? null : view === 'year' ? 'mecze z tego roku' : view === 'decade' ? 'mecze z tej dekady' : view === 'minutes' ? 'mecze ze zmianą w tym przedziale' : view === 'experience' ? 'mecze z tego przedziału' : 'te mecze'
    return (
      <CardsBarsChart
        title={title}
        mode={chartData.mode}
        slots={chartData.slots}
        series={chartData.series}
        decimals={chartData.decimals}
        average={chartData.average}
        time={chartData.time}
        marks={marks}
        scaleMax={chartScaleMax}
        // Wg doświadczenia → Punkty na mecz: oś 0–3 jak w formie Linia (przy zmianie formy nie skacze).
        axis={view === 'experience' ? PPM_AXIS : null}
        touchWord={period}
        selectWhat={selectWhat}
        onSelect={(id) => (view === 'subs' ? change({ as: 'table' }, true) : openFromChart(`${view}-${id}`))}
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
    if (view === 'subs') return renderBench()
    if (view === 'records') return renderRecords()
    return renderGroups()
  }

  // -------------------------------------------------------------------------
  // Paski
  // -------------------------------------------------------------------------

  // Zmiennicy → Wg minut: w pasku Pokaż świeci „Zmiennicy”.
  const barView: SquadView = view === 'minutes' ? 'subs' : view
  const viewBar = (
    <KvViewBar<SquadView>
      ariaLabel="Pokaż — skład"
      active={barView}
      onChange={(next) => {
        if (next === barView) return
        change({ view: next, as: 'table', cshow: null, sort: null, dir: 'desc', show: null })
      }}
      options={VIEW_OPTIONS}
      toggles={ROTATION_VIEWS.includes(view) ? [{
        key: 'rotEd',
        label: 'Rotacja w edycji',
        title: 'Rotacja składu w obrębie edycji: mecz MŚ, ME albo Ligi Narodów porównujemy z poprzednim meczem tej samej edycji (eliminacje z barażami i turniej osobno — pierwszy mecz turnieju bez porównania), towarzyski i IO — z poprzednim meczem. Bez zaznaczenia — mecz po meczu (poprzedni mecz reprezentacji)',
        active: rotationEdition,
        onToggle: () => change({ rotEd: !rotationEdition }),
      }] : undefined}
      presentation={presentationAvailable ? (
        <KvPresentationSwitch
          active={presentation}
          options={[{ key: 'chart', title: chartTitleOf(view), desktopOnly: view === 'year' }]}
          onChange={(next) => change(next === 'chart' ? { as: 'chart', cshow: null, smooth: false, line: false } : { as: 'table' })}
        />
      ) : undefined}
    />
  )
  // Belka „Zmiennicy”: Gole i asysty · Wg minut — tylko przy tabeli (na wykresie wybór w belce „Na wykresie”).
  const benchBar = presentation !== 'chart' && barView === 'subs' ? (
    <KvViewBar<'subs' | 'minutes'>
      label="Zmiennicy"
      ariaLabel="Zmiennicy — co pokazać"
      active={view === 'minutes' ? 'minutes' : 'subs'}
      onChange={(next) => {
        if (next !== view) change({ view: next, sort: null, dir: 'desc', show: null, as: 'table', cshow: null })
      }}
      options={BENCH_BAR_OPTIONS}
    />
  ) : null
  const chartBarOptions = view === 'records' ? [] : CHART_BAR_OPTIONS[view]
  const chartBarActive = view === 'subs' ? 'effect' : CHART_SHOW_BY_VIEW[view] ? chartShow : chartBarOptions[0]?.key ?? null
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
      forms={lineAvailable ? {
        options: LINE_FORMS,
        active: lineOn ? 'line' : 'bars',
        onChange: (next) => change({ line: (next as ChartForm) === 'line' }),
      } : undefined}
      toggles={smoothAvailable ? [{
        key: 'smooth',
        label: SMOOTH_LABEL,
        title: smoothToggleTitle(SMOOTH_WHAT[chartShow as keyof typeof SMOOTH_WHAT]),
        active: state.smooth,
        onToggle: () => change({ smooth: !state.smooth }),
      }] : undefined}
    />
  ) : null

  const rotationLabel = rotationEdition && ROTATION_VIEWS.includes(view) ? 'Rotacja w edycji' : null
  const label = [VIEW_LABELS[view], rotationLabel, kvPresentationLabel(presentation)].filter(Boolean).join(' · ')

  return {
    stats,
    label,
    isDefault: view === 'none' && !rotationLabel && presentation === 'table',
    decadesReason,
    decadesMeaning,
    content: active ? (
      <>
        {viewBar}
        {benchBar}
        {chartBar}
        {renderBody()}
      </>
    ) : null,
  }
}
