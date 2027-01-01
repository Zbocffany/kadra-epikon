// Karta Serie (/streaks) — serie meczów z rzędu. Układ karty przyjęty przez użytkownika 2027-01-01 (tryby Drużynowe ·
// Indywidualne, zakładki po kolei — każda z własną tabelą 9 punktów; TODO → „Karta Serie”). Pierwsza zakładka:
// Drużynowe → Wyniki (tabela 9 punktów zaakceptowana 2027-01-01): Zwycięstwa · Bez porażki · Remisy · Bez zwycięstwa ·
// Porażki, widoki Wszystkie · Z rywalami · Na stadionach.
//
// Zasady liczenia:
// - ciąg = mecze Polski rozegrane, statystyczne, bez walkowerów (jak Okrągłe liczby), po kolei; filtry karty (Rozgrywki,
//   Miejsce, Rywal, Konfederacja) wybierają mecze ciągu — „u siebie” = kolejne mecze u siebie; Okres tylko zawęża listę
//   (seria, która choć jednym meczem jest w okresie), długości nie tnie;
// - seria = kolejne mecze ciągu spełniające warunek; na listach od 2 meczów (MIN_STREAK), obecna seria — także 1;
// - seria karnych = remis (jak w całym serwisie) — przerywa serię zwycięstw, należy do serii bez porażki;
// - miejsce w historii — równe serie mają to samo miejsce (ex aequo, `numberInOrder`, sekcja 22), liczone z całego ciągu
//   (bez Okresu).

import { compareMatchesChronologically, isMilestoneMatch } from '@/lib/public/milestones/milestones'
import { goalsOfSide, otherSide, outcomeForSide, type PublicMatch } from '@/lib/public/matches/catalog'
import { numberInOrder } from '@/lib/public/numbering'

export type ResultKind = 'wins' | 'unbeaten' | 'draws' | 'winless' | 'losses'
export const RESULT_KINDS: readonly ResultKind[] = ['wins', 'unbeaten', 'draws', 'winless', 'losses']

// Seria to co najmniej dwa mecze (jeden mecz nie jest serią — definicja, nie próg próby).
export const MIN_STREAK = 2

// Mecz ciągu: rozegrany, statystyczny, bez walkowerów, z Polską (jak Okrągłe liczby).
export function isStreakMatch(match: PublicMatch): boolean {
  return isMilestoneMatch(match)
}

// Mecze ciągu po kolei (data, potem numer meczu).
export function streakSequence(matches: readonly PublicMatch[], allowed?: Uint8Array): PublicMatch[] {
  return matches.filter((match) => isStreakMatch(match) && (!allowed || allowed[match.idx] === 1)).sort(compareMatchesChronologically)
}

export function polandOutcome(match: PublicMatch): 'W' | 'D' | 'L' | null {
  return outcomeForSide(match, match.polandSide)
}

// Warunek serii wyników (z perspektywy Polski; seria karnych = remis).
export function resultHit(kind: ResultKind): (match: PublicMatch) => boolean {
  return (match) => {
    const outcome = polandOutcome(match)
    if (outcome === null) return false
    switch (kind) {
      case 'wins':
        return outcome === 'W'
      case 'unbeaten':
        return outcome !== 'L'
      case 'draws':
        return outcome === 'D'
      case 'winless':
        return outcome !== 'W'
      case 'losses':
        return outcome === 'L'
    }
  }
}

export type Streak = {
  // Unikalny w ciągu: id pierwszego meczu.
  key: string
  matches: readonly PublicMatch[]
  first: PublicMatch
  last: PublicMatch
  length: number
  // Następny mecz ciągu — ten, który przerwał serię; null — seria trwa (doszła do ostatniego meczu ciągu).
  breaker: PublicMatch | null
  live: boolean
  wins: number
  draws: number
  losses: number
  // Gole Polski / rywali w meczach serii (wynik meczu, bez serii karnych).
  scored: number
  conceded: number
  // Trenerzy Polski w meczach serii, po kolei (bez powtórzeń; mecz z dwoma trenerami — obaj).
  coaches: string[]
}

function coachesOf(match: PublicMatch): string[] {
  return (match.polandCoach ?? '').split(',').map((name) => name.trim()).filter(Boolean)
}

function buildStreak(matches: PublicMatch[], breaker: PublicMatch | null): Streak {
  let wins = 0
  let draws = 0
  let losses = 0
  let scored = 0
  let conceded = 0
  const coaches: string[] = []
  for (const match of matches) {
    const outcome = polandOutcome(match)
    if (outcome === 'W') wins += 1
    else if (outcome === 'D') draws += 1
    else if (outcome === 'L') losses += 1
    scored += goalsOfSide(match, match.polandSide)
    conceded += goalsOfSide(match, otherSide(match.polandSide))
    for (const coach of coachesOf(match)) if (!coaches.includes(coach)) coaches.push(coach)
  }
  return {
    key: matches[0].id,
    matches,
    first: matches[0],
    last: matches[matches.length - 1],
    length: matches.length,
    breaker,
    live: breaker === null,
    wins,
    draws,
    losses,
    scored,
    conceded,
    coaches,
  }
}

// Wszystkie serie ciągu (także jednomeczowe), po kolei.
export function findStreaks(sequence: readonly PublicMatch[], hit: (match: PublicMatch) => boolean): Streak[] {
  const streaks: Streak[] = []
  let run: PublicMatch[] = []
  for (const match of sequence) {
    if (hit(match)) {
      run.push(match)
    } else if (run.length > 0) {
      streaks.push(buildStreak(run, match))
      run = []
    }
  }
  if (run.length > 0) streaks.push(buildStreak(run, null))
  return streaks
}

// Miejsce w historii: od najdłuższej, równe serie — to samo miejsce (1, 1, 3). Tylko serie od MIN_STREAK meczów.
export function rankStreaks(streaks: readonly Streak[]): Map<string, number> {
  return numberInOrder(
    streaks.filter((streak) => streak.length >= MIN_STREAK).map((streak) => [streak.key, streak.length] as const),
    (a, b) => b - a
  )
}

// Seria ma choć jeden mecz w okresie (lata włącznie; null — bez ograniczenia).
export function streakInPeriod(streak: Streak, fromYear: number | null, toYear: number | null): boolean {
  return (fromYear === null || streak.last.year >= fromYear) && (toYear === null || streak.first.year <= toYear)
}

// Najdłuższe serie (oś czasu, decyzja użytkownika 2027-01-01): „do `limit`, bez dzielenia równych” — długości od
// najdłuższej, dopóki wszystkie serie danej długości mieszczą się w limicie (np. Remisy: 4 i sześć po 3 = 7, nie 27
// z dwumeczowymi). Najdłuższa długość — zawsze, choćby serii było więcej niż limit (rekord zawsze wyróżniony).
export function topStreakKeys(streaks: readonly Streak[], limit: number): Set<string> {
  const counts = new Map<number, number>()
  for (const streak of streaks) counts.set(streak.length, (counts.get(streak.length) ?? 0) + 1)
  const lengths = [...counts.keys()].sort((a, b) => b - a)
  let total = 0
  const chosen = new Set<number>()
  for (const length of lengths) {
    const count = counts.get(length) ?? 0
    if (chosen.size > 0 && total + count > limit) break
    chosen.add(length)
    total += count
  }
  return new Set(streaks.filter((streak) => chosen.has(streak.length)).map((streak) => streak.key))
}

// Kolejność listy: od najdłuższej, równe — od najstarszej (kto pierwszy osiągnął).
export function compareStreaks(a: Streak, b: Streak): number {
  return b.length - a.length || compareMatchesChronologically(a.first, b.first)
}

export type CurrentStreak = {
  // Seria, która trwa (doszła do ostatniego meczu ciągu; także jeden mecz) — null: ostatni mecz ją przerwał.
  streak: Streak | null
  // Miejsce w historii (tylko seria od MIN_STREAK meczów).
  rank: number | null
  // Ostatni mecz ciągu i ostatni mecz spełniający warunek („Ostatnie zwycięstwo: …”, gdy serii nie ma).
  lastMatch: PublicMatch | null
  lastHit: PublicMatch | null
}

export function currentStreak(streaks: readonly Streak[], ranks: ReadonlyMap<string, number>, sequence: readonly PublicMatch[]): CurrentStreak {
  const last = streaks[streaks.length - 1] ?? null
  const streak = last?.live ? last : null
  return {
    streak,
    rank: streak ? ranks.get(streak.key) ?? null : null,
    lastMatch: sequence[sequence.length - 1] ?? null,
    lastHit: last?.last ?? null,
  }
}

// Widoki Z rywalami / Na stadionach: ciąg każdej grupy osobno (kolejne mecze z tym rywalem / na tym stadionie).
export type StreakGroup = {
  key: string
  // Mecze grupy w ciągu, po kolei.
  matches: readonly PublicMatch[]
  // Serie grupy (wszystkie, także jednomeczowe), po kolei.
  streaks: readonly Streak[]
  // Seria, która trwa (ostatni mecz grupy ją ciągnie); null — ostatni mecz z rywalem / na stadionie ją przerwał.
  current: Streak | null
}

export function groupStreaks(
  sequence: readonly PublicMatch[],
  keyOf: (match: PublicMatch) => string | null,
  hit: (match: PublicMatch) => boolean
): StreakGroup[] {
  const byKey = new Map<string, PublicMatch[]>()
  for (const match of sequence) {
    const key = keyOf(match)
    if (!key) continue
    const list = byKey.get(key)
    if (list) list.push(match)
    else byKey.set(key, [match])
  }
  return [...byKey].map(([key, matches]) => {
    const streaks = findStreaks(matches, hit)
    const last = streaks[streaks.length - 1]
    return { key, matches, streaks, current: last?.live ? last : null }
  })
}

// Rekord grupy wśród serii z listy (np. w okresie): najdłuższa, przy równych — najnowsza; `count` — ile serii ma tę
// długość („2 razy”). null — grupa bez serii od MIN_STREAK meczów.
export function groupRecord(streaks: readonly Streak[], listed: (streak: Streak) => boolean = () => true): { best: Streak; count: number } | null {
  let best: Streak | null = null
  let count = 0
  for (const streak of streaks) {
    if (streak.length < MIN_STREAK || !listed(streak)) continue
    if (!best || streak.length > best.length) {
      best = streak
      count = 1
    } else if (streak.length === best.length) {
      best = streak
      count += 1
    }
  }
  return best ? { best, count } : null
}
