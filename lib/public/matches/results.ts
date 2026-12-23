// Mecze → Wyniki (2026-12-15): przebieg wyniku meczu z perspektywy Polski — do przerwy, pierwszy gol, najwyższe
// prowadzenie i strata, mecze odwrócone i roztrwonione, gol rozstrzygający w końcówce. Liczone w przeglądarce
// z katalogu meczów i zbioru „podsumowanie meczu” (lib/public/matches/summary.ts, migracja 093). Od formatu 3 (095)
// przebieg niesie też kartki, zmiany, wyjściowe składy i sędziego — zakładka Kartki (lib/public/matches/cards.ts).

import { goalsOfSide, otherSide, outcomeForSide, type PublicMatch } from '@/lib/public/matches/catalog'
import type { MatchSummary, SummaryCard, SummaryGoal, SummaryLineupPlayer, SummaryMiss, SummaryReferee, SummarySub } from '@/lib/public/matches/summary'
import { matchRegularEnd } from '@/lib/matches/length'

export type ResultState = 'lead' | 'draw' | 'trail'
// Co dał gol rozstrzygający w końcówce: zwycięstwo (z remisu), remis (z porażki), remis zamiast zwycięstwa, porażka
// (z remisu). Jeden gol zmienia wynik najwyżej o jedną kategorię.
export type LateEffect = 'win' | 'draw' | 'lostWin' | 'loss'

// Końcówka: od 85. minuty (z doliczonym czasem; w dogrywce — każdy gol po 85. minucie też).
export const LATE_MINUTE = 85

export type FlowGoal = SummaryGoal & {
  // Gol zaliczony Polsce (także samobójczy rywala).
  polish: boolean
  // Wynik po tym golu z perspektywy Polski.
  scoreFor: number
  scoreAgainst: number
}

// Niewykorzystany rzut karny w meczu (migracja 094); `polish` — wykonywała Polska.
export type FlowMiss = SummaryMiss & { polish: boolean }
// Kartka zawodnika (migracja 095); `polish` — ukarany Polak.
export type FlowCard = SummaryCard & { polish: boolean }
// Zmiana (migracja 095); `polish` — zmiana Polski.
export type FlowSub = SummarySub & { polish: boolean }


export type MatchFlow = {
  goals: FlowGoal[]
  // Niewykorzystane rzuty karne obu drużyn po kolei (obronione i chybione; bez serii karnych).
  misses: FlowMiss[]
  // Liczba goli w danych zgodna z wynikiem meczu — inaczej przebieg niepewny (pierwszy gol, prowadzenie, końcówka = brak).
  complete: boolean
  htFor: number | null
  htAgainst: number | null
  htState: ResultState | null
  // Pierwszy gol meczu; null — mecz bez goli albo przebieg niepewny.
  firstGoal: FlowGoal | null
  // Najwyższe prowadzenie i największa strata Polski w trakcie meczu (0 = nigdy); null — przebieg niepewny.
  maxLead: number | null
  maxDeficit: number | null
  // Zwroty (Huśtawki, 2026-12-15): ile goli zmieniło stan meczu — prowadzenie / remis / strata. 0:0 — 0; 1:0, 2:0, 2:1
  // — 1; 2:2 — 2; kolejny gol — 3. null — przebieg niepewny.
  turns: number | null
  // Wynik końcowy (seria karnych = remis, jak wszędzie).
  outcome: 'W' | 'D' | 'L'
  // Przegrywali, a nie przegrali / prowadzili, a nie wygrali.
  comeback: boolean
  blown: boolean
  // Gol, który ustalił wynik (ostatnia zmiana Z / R / P), jeśli padł w końcówce.
  late: { goal: FlowGoal; effect: LateEffect } | null
  // Kartki zawodników obu drużyn po kolei (minuta, doliczona, kolejność zdarzeń; bez minuty — na końcu).
  cards: FlowCard[]
  // Zmiany obu drużyn (do minut na boisku wyjściowego składu i zmienników).
  subs: FlowSub[]
  // Zawodnicy wyjściowego składu Polski i rywala (0 — brak składu w danych).
  startersFor: number
  startersAgainst: number
  // Wyjściowy skład Polski z pozycjami i opaską (format 5, migracja 100; pusta lista — brak składu w danych).
  lineup: SummaryLineupPlayer[]
  // Średni wiek 1. składu rywala w dniu meczu (dni; format 6, migracja 102); null — brak w danych.
  rivalXi: number | null
  referee: SummaryReferee | null
  // Długość meczu w minutach bez doliczonego czasu: 90, z dogrywką 120, złoty gol — minuta gola, mecz przerwany (wynik
  // z boiska, migracja 098) — minuta przerwania (do minut w przewadze i na boisku).
  length: number
}

function stateOf(diff: number): ResultState {
  return diff > 0 ? 'lead' : diff < 0 ? 'trail' : 'draw'
}

const EFFECTS: Record<string, LateEffect> = {
  'draw>lead': 'win',
  'trail>draw': 'draw',
  'lead>draw': 'lostWin',
  'draw>trail': 'loss',
}

// Przebieg meczu Polski. null — mecz bez Polski, nierozegrany albo walkower, albo bez podsumowania w zbiorze.
export function matchFlow(match: PublicMatch, summary: MatchSummary | undefined): MatchFlow | null {
  const side = match.polandSide
  if (!summary || side === 0 || match.resultType === 'WALKOVER') return null
  const outcome = outcomeForSide(match, side)
  if (!outcome) return null
  const goalsFor = goalsOfSide(match, side)
  const goalsAgainst = goalsOfSide(match, otherSide(side))

  let scoreFor = 0
  let scoreAgainst = 0
  let maxLead = 0
  let maxDeficit = 0
  let turns = 0
  let late: MatchFlow['late'] = null
  const goals: FlowGoal[] = []
  for (const goal of summary.goals) {
    const polish = goal.side === side
    const before = stateOf(scoreFor - scoreAgainst)
    if (polish) scoreFor += 1
    else scoreAgainst += 1
    const diff = scoreFor - scoreAgainst
    maxLead = Math.max(maxLead, diff)
    maxDeficit = Math.max(maxDeficit, -diff)
    const flowGoal: FlowGoal = { ...goal, polish, scoreFor, scoreAgainst }
    goals.push(flowGoal)
    const after = stateOf(diff)
    // Każda zmiana Z / R / P nadpisuje poprzednią — zostaje ta, która ustaliła wynik końcowy.
    if (before !== after) {
      turns += 1
      const effect = EFFECTS[`${before}>${after}`]
      late = effect && goal.minute !== null && goal.minute >= LATE_MINUTE ? { goal: flowGoal, effect } : null
    }
  }
  const complete = scoreFor === goalsFor && scoreAgainst === goalsAgainst

  // Do przerwy: z bazy (home_goals_ht / away_goals_ht); gdy nie wpisany — z goli do 45. minuty (pełny przebieg).
  const htFromDb = summary.htHome !== null && summary.htAway !== null
  const firstHalf = goals.filter((goal) => goal.minute !== null && goal.minute <= 45)
  const htFor = htFromDb ? (side === 1 ? summary.htHome : summary.htAway) : complete ? firstHalf.filter((goal) => goal.polish).length : null
  const htAgainst = htFromDb ? (side === 1 ? summary.htAway : summary.htHome) : complete ? firstHalf.filter((goal) => !goal.polish).length : null
  const regularEnd = matchRegularEnd(match.resultType, match.abandonedMinute)
  const goldenGoal = match.resultType === 'GOLDEN_GOAL' ? Math.max(0, ...goals.map((goal) => goal.minute ?? 0)) : 0

  return {
    goals,
    misses: summary.misses.map((miss) => ({ ...miss, polish: miss.side === side })),
    complete,
    htFor,
    htAgainst,
    htState: htFor !== null && htAgainst !== null ? stateOf(htFor - htAgainst) : null,
    firstGoal: complete ? goals[0] ?? null : null,
    maxLead: complete ? maxLead : null,
    maxDeficit: complete ? maxDeficit : null,
    turns: complete ? turns : null,
    outcome,
    comeback: complete && maxDeficit > 0 && outcome !== 'L',
    blown: complete && maxLead > 0 && outcome !== 'W',
    late: complete ? late : null,
    cards: summary.cards.map((card) => ({ ...card, polish: card.side === side })),
    subs: summary.subs.map((sub) => ({ ...sub, polish: sub.side === side })),
    startersFor: side === 1 ? summary.starters[0] : summary.starters[1],
    startersAgainst: side === 1 ? summary.starters[1] : summary.starters[0],
    lineup: summary.lineup,
    rivalXi: summary.rivalXi,
    referee: summary.referee,
    length: goldenGoal > 90 ? Math.min(goldenGoal, regularEnd) : regularEnd,
  }
}

// Huśtawka: co najmniej dwa zwroty — po pierwszym golu wynik choć raz się odwrócił (wyrównanie). Obejmuje wszystkie
// mecze odwrócone i roztrwonione.
export const SWING_TURNS = 2
export function isSwing(flow: MatchFlow): boolean {
  return flow.turns !== null && flow.turns >= SWING_TURNS
}

// Kto strzelił pierwszego gola: Polska (także samobójczy rywala), rywal, nikt (0:0). null — przebieg niepewny.
export type FirstGoalSide = 'poland' | 'rival' | 'none'
export function firstGoalSide(flow: MatchFlow): FirstGoalSide | null {
  if (!flow.complete) return null
  return flow.firstGoal ? (flow.firstGoal.polish ? 'poland' : 'rival') : 'none'
}

// Gol w końcówce dał punkty (zwycięstwo z remisu, remis z porażki) albo je odebrał.
export function lateGained(effect: LateEffect): boolean {
  return effect === 'win' || effect === 'draw'
}

// Bilans grupy meczów z przebiegiem (karne = remis).
export type FlowBalance = { matches: number; wins: number; draws: number; losses: number }
export function flowBalance(flows: readonly MatchFlow[]): FlowBalance {
  const balance = { matches: flows.length, wins: 0, draws: 0, losses: 0 }
  for (const flow of flows) {
    if (flow.outcome === 'W') balance.wins += 1
    else if (flow.outcome === 'D') balance.draws += 1
    else balance.losses += 1
  }
  return balance
}

// Przebiegi meczów po numerze meczu (mecze bez przebiegu pominięte).
export function matchFlows(matches: readonly PublicMatch[], summaries: ReadonlyMap<number, MatchSummary> | null): Map<number, MatchFlow> {
  const flows = new Map<number, MatchFlow>()
  if (!summaries) return flows
  for (const match of matches) {
    const flow = matchFlow(match, summaries.get(match.idx))
    if (flow) flows.set(match.idx, flow)
  }
  return flows
}
