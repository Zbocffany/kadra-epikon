// Rywale → Kartki (2026-12-29, tabela 9 punktów zaakceptowana przez użytkownika — wariant B: widoki Wszyscy · Wg
// konfederacji · Najwięcej kartek, czerwone kartki w kolumnach i w rozwinięciu, bez osobnego widoku): kartki Polski
// i rywala w meczach z każdym rywalem. Mecze jak w Ogólne (isCountryStatsMatch), ale tylko od 31 maja 1970 r. — zasada
// wszystkich kart (lib/public/cards.ts) — i z przebiegiem w zbiorze „podsumowanie meczu” (results.ts). Liczenie jak
// w Mecze → Kartki (matchCards): kartki = żółte (z drugą żółtą) + bezpośrednie czerwone; czerwone = druga żółta +
// bezpośrednia czerwona; tylko kartki zawodników.

import { outcomeForSide, type PublicMatch } from '@/lib/public/matches/catalog'
import { cardsCount } from '@/lib/public/cards'
import { isRedCard, matchCards, type CardTally, type MatchCards } from '@/lib/public/matches/cards'
import type { FlowCard, MatchFlow } from '@/lib/public/matches/results'
import type { SummaryPerson } from '@/lib/public/matches/summary'
import { displayName, POLISH_COLLATOR } from '@/lib/public/people'

type Flows = ReadonlyMap<number, MatchFlow>

// Mecze z kartkami: od 31 maja 1970 r. i z przebiegiem w danych (bez przebiegów — żadnego).
export function cardMatches(matches: readonly PublicMatch[], flows: Flows | null): PublicMatch[] {
  if (!flows) return []
  return matches.filter((match) => cardsCount(match.date) && flows.has(match.idx))
}

// Kartki meczu (mecz bez przebiegu — zera).
const NO_CARDS: MatchCards = { poland: { cards: 0, yellows: 0, reds: 0 }, rival: { cards: 0, yellows: 0, reds: 0 }, total: 0 }

export function cardsOf(match: PublicMatch, flows: Flows | null): MatchCards {
  const flow = flows?.get(match.idx)
  return flow ? matchCards(flow) : NO_CARDS
}

// ---------------------------------------------------------------------------
// Kartki z rywalem
// ---------------------------------------------------------------------------

export type RivalCardStats = {
  matches: number
  poland: CardTally
  rival: CardTally
  // Mecze bez kartki Polski / rywala.
  polandClean: number
  rivalClean: number
  // Mecze z czerwoną kartką Polaka / rywala / którejkolwiek drużyny.
  polandRedMatches: number
  rivalRedMatches: number
  redMatches: number
}

function addTally(total: CardTally, item: CardTally) {
  total.cards += item.cards
  total.yellows += item.yellows
  total.reds += item.reds
}

export function rivalCardStats(matches: readonly PublicMatch[], flows: Flows | null): RivalCardStats {
  const stats: RivalCardStats = {
    matches: 0,
    poland: { cards: 0, yellows: 0, reds: 0 },
    rival: { cards: 0, yellows: 0, reds: 0 },
    polandClean: 0,
    rivalClean: 0,
    polandRedMatches: 0,
    rivalRedMatches: 0,
    redMatches: 0,
  }
  for (const match of matches) {
    const flow = flows?.get(match.idx)
    if (!flow) continue
    const cards = matchCards(flow)
    stats.matches += 1
    addTally(stats.poland, cards.poland)
    addTally(stats.rival, cards.rival)
    if (cards.poland.cards === 0) stats.polandClean += 1
    if (cards.rival.cards === 0) stats.rivalClean += 1
    if (cards.poland.reds > 0) stats.polandRedMatches += 1
    if (cards.rival.reds > 0) stats.rivalRedMatches += 1
    if (cards.poland.reds + cards.rival.reds > 0) stats.redMatches += 1
  }
  return stats
}

export function cardsPerMatch(value: number, stats: { matches: number }): number | null {
  return stats.matches > 0 ? value / stats.matches : null
}

// ---------------------------------------------------------------------------
// Najwięcej kartek w meczu
// ---------------------------------------------------------------------------

// Razem (obu drużyn), Polski, rywala. Ex aequo — mecze z tą samą liczbą kartek, od najnowszego (pokazywany pierwszy).
// Mecz bez kartek (danej strony) nie jest rekordem — brak.
export type MostCardsKey = 'total' | 'poland' | 'rival'
export const MOST_CARDS_KEYS: readonly MostCardsKey[] = ['total', 'poland', 'rival']
export type MostCardsRecord = { value: number; matches: PublicMatch[] }
export type MostCards = Record<MostCardsKey, MostCardsRecord | null>

export function mostCardsValue(key: MostCardsKey, cards: MatchCards): number {
  return key === 'total' ? cards.total : key === 'poland' ? cards.poland.cards : cards.rival.cards
}

export function mostCards(matches: readonly PublicMatch[], flows: Flows | null): MostCards {
  const records: MostCards = { total: null, poland: null, rival: null }
  const newestFirst = [...matches].reverse()
  for (const key of MOST_CARDS_KEYS) {
    for (const match of newestFirst) {
      const flow = flows?.get(match.idx)
      if (!flow) continue
      const value = mostCardsValue(key, matchCards(flow))
      if (value === 0) continue
      const best = records[key]
      if (!best || value > best.value) records[key] = { value, matches: [match] }
      else if (value === best.value) best.matches.push(match)
    }
  }
  return records
}

// ---------------------------------------------------------------------------
// Ukarani zawodnicy, czerwone kartki, bilans przy czerwonej
// ---------------------------------------------------------------------------

export type BookedPlayer = { player: SummaryPerson; cards: number; reds: number }

// Ukarani zawodnicy Polski albo rywala — od największej liczby kartek (przy tej samej — więcej czerwonych, potem nazwisko).
// Kartka bez zawodnika w danych — pominięta.
export function bookedPlayers(matches: readonly PublicMatch[], flows: Flows | null, polish: boolean): BookedPlayer[] {
  const byId = new Map<string, BookedPlayer>()
  for (const match of matches) {
    const flow = flows?.get(match.idx)
    if (!flow) continue
    for (const card of flow.cards) {
      if (card.polish !== polish || !card.player) continue
      let entry = byId.get(card.player.id)
      if (!entry) {
        entry = { player: card.player, cards: 0, reds: 0 }
        byId.set(card.player.id, entry)
      }
      entry.cards += 1
      if (isRedCard(card)) entry.reds += 1
    }
  }
  return [...byId.values()].sort((a, b) => b.cards - a.cards || b.reds - a.reds || POLISH_COLLATOR.compare(displayName(a.player), displayName(b.player)))
}

// Czerwone kartki meczu (druga żółta i bezpośrednia czerwona) w kolejności z danych.
export function redCards(flow: MatchFlow): FlowCard[] {
  return flow.cards.filter(isRedCard)
}

export type OutcomeCount = { W: number; D: number; L: number }

// Bilans Polski w meczach z czerwoną kartką Polaka / rywala (mecz z czerwonymi obu drużyn — w obu; karne = remis).
export function redCardOutcomes(matches: readonly PublicMatch[], flows: Flows | null): { poland: OutcomeCount; rival: OutcomeCount } {
  const result = { poland: { W: 0, D: 0, L: 0 }, rival: { W: 0, D: 0, L: 0 } }
  for (const match of matches) {
    const flow = flows?.get(match.idx)
    if (!flow) continue
    const outcome = outcomeForSide(match, match.polandSide)
    if (!outcome) continue
    const cards = matchCards(flow)
    if (cards.poland.reds > 0) result.poland[outcome] += 1
    if (cards.rival.reds > 0) result.rival[outcome] += 1
  }
  return result
}
