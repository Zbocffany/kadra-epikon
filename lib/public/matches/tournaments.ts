// Znaczniki turniejów pod osią lat (decyzja użytkownika 2026-12-23, punkt TODO z 2026-12-16 „„MŚ” przy 2018”): rok,
// w którym Polska grała w turnieju finałowym MŚ albo ME (bez eliminacji i baraży) albo w turnieju olimpijskim (mecze
// uznane za oficjalne — dokumentacja „Igrzyska Olimpijskie”). Rok kalendarzowy meczów (Euro 2020 — w 2021), nazwa
// z rokiem edycji („ME 2020”). Liczone ze wszystkich rozegranych meczów, bez filtrów karty — tło osi jak podziałka:
// filtr „Towarzyskie” nie zdejmuje znacznika MŚ 2018.

import type { PublicMatch } from '@/lib/public/matches/catalog'
import { editionShortName } from '@/lib/public/matches/editions'
import { polandOutcome } from '@/lib/public/matches/stats'
import { formatNumber, pluralPl } from '@/lib/public/format'

export type TournamentKind = 'WORLD_CUP' | 'EURO' | 'OLYMPICS'
export type TournamentPlay = { kind: TournamentKind; name: string; matches: number; wins: number; draws: number; losses: number }
// `lines` — linijki dymka roku („MŚ 2018 — turniej finałowy: 3 mecze (1-0-2)”).
export type TournamentYear = { year: number; plays: TournamentPlay[]; lines: string[] }
export type TournamentMarks = ReadonlyMap<number, TournamentYear>

const KIND_ORDER: Record<TournamentKind, number> = { WORLD_CUP: 0, EURO: 1, OLYMPICS: 2 }

type TournamentInput = Pick<PublicMatch, 'competitionKey' | 'competitionName' | 'stageKey' | 'editionYear' | 'year'>

// Turniej meczu; null — eliminacje, baraż, Liga Narodów, towarzyski.
export function tournamentOf(match: TournamentInput): { kind: TournamentKind; name: string } | null {
  if ((match.competitionKey === 'WORLD_CUP' || match.competitionKey === 'EURO') && match.stageKey === 'TOURNAMENT') {
    const short = match.competitionKey === 'WORLD_CUP' ? 'MŚ' : 'ME'
    return { kind: match.competitionKey, name: editionShortName(match) ?? `${short} ${match.year}` }
  }
  if (match.competitionName === 'Igrzyska Olimpijskie') return { kind: 'OLYMPICS', name: `IO ${match.year}` }
  return null
}

function playLine(play: TournamentPlay): string {
  const what = play.kind === 'OLYMPICS' ? 'turniej olimpijski' : 'turniej finałowy'
  return `${play.name} — ${what}: ${formatNumber(play.matches)} ${pluralPl(play.matches, 'mecz', 'mecze', 'meczów')} (${play.wins}-${play.draws}-${play.losses})`
}

export function tournamentYears(matches: readonly PublicMatch[]): Map<number, TournamentYear> {
  const byYear = new Map<number, Map<string, TournamentPlay>>()
  for (const match of matches) {
    if (match.polandSide === 0 || !match.isStatsMatch || match.status === 'SCHEDULED' || !match.finalScore) continue
    const tournament = tournamentOf(match)
    if (!tournament) continue
    const plays = byYear.get(match.year) ?? new Map<string, TournamentPlay>()
    const play = plays.get(tournament.name) ?? { kind: tournament.kind, name: tournament.name, matches: 0, wins: 0, draws: 0, losses: 0 }
    const outcome = polandOutcome(match)
    play.matches += 1
    if (outcome === 'WIN') play.wins += 1
    else if (outcome === 'DRAW') play.draws += 1
    else if (outcome === 'LOSS') play.losses += 1
    plays.set(tournament.name, play)
    byYear.set(match.year, plays)
  }
  const result = new Map<number, TournamentYear>()
  for (const [year, plays] of byYear) {
    const list = [...plays.values()].sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind])
    result.set(year, { year, plays: list, lines: list.map(playLine) })
  }
  return result
}
