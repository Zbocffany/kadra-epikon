// Bilans Polski liczony z katalogu meczów (karta Mecze: nagłówek i belki lat).

import { outcomeForSide, goalsOfSide, otherSide, type PublicMatch } from '@/lib/public/matches/catalog'

export type PolandResultStats = {
  totalMatches: number
  wins: number
  draws: number
  losses: number
  goalsScored: number
  goalsConceded: number
}

// Belka roku: wszystkie mecze poza walkowerami (jak dotychczasowe getPolandResultStats);
// zwycięstwa / remisy / porażki i bramki tylko z meczów z wynikiem.
export function polandResultStats(matches: readonly PublicMatch[]): PolandResultStats {
  const stats: PolandResultStats = { totalMatches: 0, wins: 0, draws: 0, losses: 0, goalsScored: 0, goalsConceded: 0 }
  for (const match of matches) {
    if (match.resultType === 'WALKOVER') continue
    stats.totalMatches += 1
    if (!match.finalScore || match.polandSide === 0) continue
    const outcome = outcomeForSide(match, match.polandSide)
    if (outcome === 'W') stats.wins += 1
    else if (outcome === 'D') stats.draws += 1
    else if (outcome === 'L') stats.losses += 1
    stats.goalsScored += goalsOfSide(match, match.polandSide)
    stats.goalsConceded += goalsOfSide(match, otherSide(match.polandSide))
  }
  return stats
}

// Nagłówek karty: tylko rozegrane mecze liczone do statystyk (bez walkowerów).
export function polandGlobalStats(matches: readonly PublicMatch[]): PolandResultStats {
  return polandResultStats(matches.filter((match) => match.status === 'FINISHED' && match.isStatsMatch))
}

// Obramowanie wyniku: Z / P z perspektywy Polski (null = brak Polski albo brak wyniku).
export function polandOutcome(match: PublicMatch): 'WIN' | 'DRAW' | 'LOSS' | null {
  if (!match.finalScore || match.polandSide === 0) return null
  if (match.resultType === 'WALKOVER' && match.walkoverWinnerSide !== 0) {
    return match.walkoverWinnerSide === match.polandSide ? 'WIN' : 'LOSS'
  }
  const outcome = outcomeForSide(match, match.polandSide)
  return outcome === 'W' ? 'WIN' : outcome === 'L' ? 'LOSS' : outcome === 'D' ? 'DRAW' : null
}
