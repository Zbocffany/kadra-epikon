// Najmłodszy / najstarszy w meczu (Piłkarze → Wiek → „Najmłodszy / najstarszy”, tylko Polska; decyzja użytkownika
// 2026-12-14).
//
// W każdym meczu spośród zawodników Polski, którzy zagrali (także po wejściu z ławki): najmłodszy = najpóźniejsza data
// urodzenia, najstarszy = najwcześniejsza. Ten sam dzień urodzenia — liczy się każdemu z nich. Mecz, w którym ktoś
// z grających nie ma daty urodzenia, jest pomijany (nie wiadomo, kto był najmłodszy) — bez dopisku w interfejsie.
// Mecz z jednym zawodnikiem w danych też (nie ma z kim porównać).

import type { PlayerRow } from '@/lib/public/players/players'

export type ExtremeEntry<T> = { person: T; birthDate: string }

// Zawodnicy, którzy zagrali w meczu — od najstarszego (rosnąco po dacie urodzenia).
export type MatchExtremes<T> = { players: ExtremeEntry<T>[] }

export type ExtremeKind = 'young' | 'old'

// Mecze (numer meczu w katalogu) → zawodnicy, którzy w nim zagrali. `rows` — wiersze jednej drużyny (Polski).
export function buildMatchExtremes<T>(
  people: Iterable<{ person: T; birthDate: string | null; rows: readonly PlayerRow[] }>,
): Map<number, MatchExtremes<T>> {
  const byMatch = new Map<number, Array<{ person: T; birthDate: string | null }>>()
  for (const { person, birthDate, rows } of people) {
    for (const row of rows) {
      if (!row.played) continue
      const list = byMatch.get(row.match.idx)
      if (list) list.push({ person, birthDate })
      else byMatch.set(row.match.idx, [{ person, birthDate }])
    }
  }
  const result = new Map<number, MatchExtremes<T>>()
  for (const [idx, list] of byMatch) {
    if (list.length < 2 || list.some((item) => item.birthDate === null)) continue
    const players = (list as ExtremeEntry<T>[]).sort((a, b) => (a.birthDate < b.birthDate ? -1 : a.birthDate > b.birthDate ? 1 : 0))
    result.set(idx, { players })
  }
  return result
}

// Czy zawodnik urodzony `birthDate` (grał w tym meczu) był w nim najmłodszy / najstarszy.
export function isExtreme<T>(info: MatchExtremes<T>, birthDate: string, kind: ExtremeKind): boolean {
  const { players } = info
  return birthDate === (kind === 'young' ? players[players.length - 1] : players[0]).birthDate
}

// Ile razy zawodnik był najmłodszy i najstarszy w meczach z `rows` (tylko zagrane, tylko mecze z porównaniem).
export function countExtremes<T>(
  rows: readonly PlayerRow[],
  birthDate: string | null,
  extremes: ReadonlyMap<number, MatchExtremes<T>>,
): { young: number; old: number } {
  let young = 0
  let old = 0
  if (!birthDate) return { young, old }
  for (const row of rows) {
    if (!row.played) continue
    const info = extremes.get(row.match.idx)
    if (!info) continue
    if (isExtreme(info, birthDate, 'young')) young += 1
    if (isExtreme(info, birthDate, 'old')) old += 1
  }
  return { young, old }
}

// Sąsiedzi rekordu w meczu: inni z tym samym dniem urodzenia (ex aequo) i najbliższy po nich — drugi najmłodszy
// (starszy) / drugi najstarszy (młodszy); null, gdy nikogo takiego nie ma.
export function extremeNeighbours<T>(
  info: MatchExtremes<T>,
  self: T,
  birthDate: string,
  kind: ExtremeKind,
): { tied: T[]; next: ExtremeEntry<T> | null } {
  const ordered = kind === 'young' ? [...info.players].reverse() : info.players
  const tied = ordered.filter((item) => item.birthDate === birthDate && item.person !== self).map((item) => item.person)
  const next = ordered.find((item) => item.birthDate !== birthDate) ?? null
  return { tied, next }
}
