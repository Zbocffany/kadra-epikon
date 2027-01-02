// Karta Serie (/streaks) — serie meczów z rzędu. Układ karty przyjęty przez użytkownika 2027-01-01 (tryby Drużynowe ·
// Indywidualne, zakładki po kolei — każda z własną tabelą 9 punktów; TODO → „Karta Serie”). Zakładki:
// - Drużynowe → Wyniki (2027-01-01): Zwycięstwa · Bez porażki · Remisy · Bez zwycięstwa · Porażki;
// - Drużynowe → Gole (tabela 9 punktów zaakceptowana 2027-01-01): Z golem · 2+ gole · Bez gola · Bez straconego · Ze straconym
//   (wynik meczu: z dogrywką, samobójcze rywala — Polsce, bez serii karnych) i serie w minutach — bez strzelonego
//   i bez straconego gola (`findMinuteStreaks`, z przebiegu meczów) oraz gole z rzędu — strzelone i stracone
//   (`findGoalRuns`, widok „Gole z rzędu”, tabela 9 punktów zaakceptowana 2027-01-01);
// - Drużynowe → Kartki (tabela 9 punktów zaakceptowana 2027-01-01): Z kartką · Bez kartki · Bez czerwonej (`cardHit`,
//   kartki zawodników Polski z przebiegu meczów; ciąg — tylko mecze od 31 maja 1970 r., `cardsCount`);
// - Drużynowe → Skład (tabela 9 punktów zaakceptowana 2027-01-02): skład meczu — lib/public/streaks/squad.ts; serie
//   obecności klubu / kraju klubu / miasta urodzenia w kolejnych meczach całego ciągu — `presenceGroups`.
// Widoki Wszystkie · Z rywalami · Na stadionach.
//
// Zasady liczenia:
// - ciąg = mecze Polski rozegrane, statystyczne, bez walkowerów (jak Okrągłe liczby), po kolei; filtry karty (Rozgrywki,
//   Miejsce, Rywal, Konfederacja) wybierają mecze ciągu — „u siebie” = kolejne mecze u siebie; Okres tylko zawęża listę
//   (seria, która choć jednym meczem jest w okresie), długości nie tnie;
// - seria = kolejne mecze ciągu spełniające warunek; na listach od 2 meczów (MIN_STREAK), obecna seria — także 1;
// - seria karnych = remis (jak w całym serwisie) — przerywa serię zwycięstw, należy do serii bez porażki;
// - miejsce w historii — równe serie mają to samo miejsce (ex aequo, `numberInOrder`, sekcja 22), liczone z całego ciągu
//   (bez Okresu);
// - „rozmiar” serii (`size`) — liczba meczów, a w seriach minut — minuty; od niego miejsca, rekordy i kolejność.
// Minuty (Gole, decyzje użytkownika 2027-01-01): minuty bez doliczonego czasu (gol w 90+3 = 90′, w 45+2 = 45′), mecz
// z dogrywką — 120, przerwany / złoty gol — do tej minuty (`MatchFlow.length`); seria biegnie od gola do gola przez
// kolejne mecze ciągu; na liście od 90 minut (MIN_MINUTES); mecz bez pewnych minut goli kończy serię (bez gola).

import { compareMatchesChronologically, isMilestoneMatch } from '@/lib/public/milestones/milestones'
import { goalsOfSide, otherSide, outcomeForSide, type PublicMatch } from '@/lib/public/matches/catalog'
import type { FlowGoal, MatchFlow } from '@/lib/public/matches/results'
import { matchCards } from '@/lib/public/matches/cards'
import { numberInOrder } from '@/lib/public/numbering'

export type ResultKind = 'wins' | 'unbeaten' | 'draws' | 'winless' | 'losses'
export const RESULT_KINDS: readonly ResultKind[] = ['wins', 'unbeaten', 'draws', 'winless', 'losses']

// Seria to co najmniej dwa mecze (jeden mecz nie jest serią — definicja, nie próg próby).
export const MIN_STREAK = 2
// Seria minut — co najmniej pełny mecz (krótszy odcinek między golami to nie seria).
export const MIN_MINUTES = 90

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

// Gole: seria meczów z golem / z co najmniej 2 golami (prośba użytkownika 2027-01-01) / bez gola / bez straconego / ze
// straconym (wynik meczu).
export type GoalStreakKind = 'scored' | 'twoPlus' | 'blank' | 'clean' | 'conceded'

export function goalHit(kind: GoalStreakKind): (match: PublicMatch) => boolean {
  return (match) => {
    const scored = goalsOfSide(match, match.polandSide)
    const conceded = goalsOfSide(match, otherSide(match.polandSide))
    switch (kind) {
      case 'scored':
        return scored > 0
      case 'twoPlus':
        return scored >= 2
      case 'blank':
        return scored === 0
      case 'clean':
        return conceded === 0
      case 'conceded':
        return conceded > 0
    }
  }
}

// Kartki: seria meczów z kartką zawodnika Polski / bez kartki / bez czerwonej kartki. Kartka — żółta, druga żółta albo
// bezpośrednia czerwona; czerwona — druga żółta albo bezpośrednia czerwona (jak karty Trenerzy i Piłkarze). Mecz bez
// przebiegu nie należy do żadnej serii (przerywa ją). Ciąg zawęża do meczów od 1970 r. wołający (`cardsCount`).
export type CardStreakKind = 'carded' | 'noCard' | 'noRed'

export function cardHit(kind: CardStreakKind, flows: ReadonlyMap<number, MatchFlow>): (match: PublicMatch) => boolean {
  return (match) => {
    const flow = flows.get(match.idx)
    if (!flow) return false
    const { poland } = matchCards(flow)
    switch (kind) {
      case 'carded':
        return poland.cards > 0
      case 'noCard':
        return poland.cards === 0
      case 'noRed':
        return poland.reds === 0
    }
  }
}

// Seria minut: gdzie się zaczęła i skończyła, minuty w każdym meczu, gol, który ją przerwał.
export type MinuteSpan = {
  // Minuta pierwszego meczu, od której biegnie (0 — od początku meczu; inaczej minuta poprzedniego gola).
  from: number
  // Minuta ostatniego meczu, w której się skończyła (gol) albo koniec meczu (seria trwa / mecz bez pewnych minut).
  to: number
  // Minuty serii w kolejnych meczach (jak `matches`).
  perMatch: readonly number[]
  // Gol, który przerwał serię (w ostatnim meczu); null — seria trwa albo przerwał ją mecz bez pewnych minut.
  goal: FlowGoal | null
}

// Gole z rzędu: gole serii po kolei (z meczem) i gol drugiej drużyny, który ją przerwał.
export type GoalRun = {
  goals: ReadonlyArray<{ goal: FlowGoal; match: PublicMatch }>
  // Gol, który przerwał serię (jego mecz — `breaker`); null — seria trwa albo przerwał ją mecz bez pewnego przebiegu.
  breakerGoal: FlowGoal | null
}

export type Streak = {
  // Unikalny w ciągu: id pierwszego meczu (seria minut — z minutą początku, gole z rzędu — z pierwszym golem).
  key: string
  matches: readonly PublicMatch[]
  first: PublicMatch
  last: PublicMatch
  // Liczba meczów serii.
  length: number
  // Rozmiar serii — od niego miejsca i rekordy: mecze, w serii minut — minuty, w golach z rzędu — gole.
  size: number
  // Seria minut; null — inna seria.
  minutes: MinuteSpan | null
  // Gole z rzędu; null — inna seria.
  run: GoalRun | null
  // Następny mecz ciągu — ten, który przerwał serię; null — seria trwa (doszła do ostatniego meczu ciągu). Seria minut:
  // gol jest w `minutes.goal`, tu tylko mecz bez pewnych minut goli, który ją przerwał.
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

function buildStreak(
  matches: PublicMatch[],
  breaker: PublicMatch | null,
  minutes: MinuteSpan | null = null,
  live = breaker === null,
  run: GoalRun | null = null
): Streak {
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
  const firstGoal = run?.goals[0]?.goal
  return {
    key: minutes ? `${matches[0].id}:${minutes.from}` : firstGoal ? `${matches[0].id}:g${firstGoal.minute}.${firstGoal.extra}.${firstGoal.order}` : matches[0].id,
    matches,
    first: matches[0],
    last: matches[matches.length - 1],
    length: matches.length,
    size: minutes ? minutes.perMatch.reduce((sum, value) => sum + value, 0) : run ? run.goals.length : matches.length,
    minutes,
    run,
    breaker,
    live,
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

// Serie minut w ciągu: od gola do gola (`against`: 'conceded' — bez straconego, gole rywala przerywają; 'scored' — bez
// strzelonego, gole Polski). Mecz bez przebiegu albo z niepewnymi minutami (liczba goli niezgodna z wynikiem, gol bez
// minuty) kończy serię — następna zaczyna się w kolejnym meczu. Serie bez minut (gol w tej samej minucie) — pominięte.
export function findMinuteStreaks(
  sequence: readonly PublicMatch[],
  flows: ReadonlyMap<number, MatchFlow>,
  against: 'conceded' | 'scored'
): Streak[] {
  const streaks: Streak[] = []
  let matches: PublicMatch[] = []
  let perMatch: number[] = []
  let from = 0
  // Długość poprzedniego meczu — koniec serii, którą przerwał mecz bez pewnych minut.
  let previousLength = 90
  const add = (match: PublicMatch, value: number) => {
    // Seria zaczęta w ostatniej minucie meczu (gol w 90′) — zaczyna się od następnego meczu, od 0′.
    if (value <= 0 && matches.length === 0) {
      from = 0
      return
    }
    if (matches[matches.length - 1] === match) perMatch[perMatch.length - 1] += value
    else {
      matches.push(match)
      perMatch.push(value)
    }
  }
  const close = (to: number, goal: FlowGoal | null, breaker: PublicMatch | null, live: boolean) => {
    if (matches.length > 0 && perMatch.some((value) => value > 0)) streaks.push(buildStreak(matches, breaker, { from, to, perMatch, goal }, live))
    matches = []
    perMatch = []
  }
  for (const match of sequence) {
    const flow = flows.get(match.idx)
    const goals = flow ? flow.goals.filter((goal) => goal.polish === (against === 'scored')) : []
    if (!flow || !flow.complete || goals.some((goal) => goal.minute === null)) {
      // Mecz bez pewnych minut: przerywa serię (jak mecz) — następna od początku kolejnego meczu.
      close(previousLength, null, match, false)
      from = 0
      continue
    }
    let last = 0
    const sorted = [...goals].sort((a, b) => (a.minute ?? 0) - (b.minute ?? 0) || a.extra - b.extra || a.order - b.order)
    for (const goal of sorted) {
      const minute = Math.min(goal.minute ?? 0, flow.length)
      add(match, minute - last)
      close(minute, goal, null, false)
      from = minute
      last = minute
    }
    add(match, Math.max(0, flow.length - last))
    previousLength = flow.length
  }
  const lastMatch = sequence[sequence.length - 1]
  if (lastMatch) close(flows.get(lastMatch.idx)?.length ?? 90, null, null, true)
  return streaks
}

// Gole z rzędu (`side`: 'scored' — gole Polski, przerywa gol rywala; 'conceded' — gole rywala, przerywa gol Polski):
// kolejne gole jednej drużyny bez gola drugiej, także przez kolejne mecze ciągu. Gole w meczu po kolei (minuta,
// doliczona, kolejność zdarzeń); wynik meczu — z dogrywką, samobójczy liczy się drużynie, która zyskała gola, bez serii
// karnych. Mecze serii — od meczu z pierwszym do meczu z ostatnim golem (także bezbramkowe po drodze). Mecz bez pewnego
// przebiegu kończy serię (jak w minutach).
export function findGoalRuns(sequence: readonly PublicMatch[], flows: ReadonlyMap<number, MatchFlow>, side: 'scored' | 'conceded'): Streak[] {
  const streaks: Streak[] = []
  let goals: Array<{ goal: FlowGoal; match: PublicMatch }> = []
  let start = 0
  let end = 0
  const close = (breaker: PublicMatch | null, breakerGoal: FlowGoal | null, live: boolean) => {
    if (goals.length > 0) streaks.push(buildStreak(sequence.slice(start, end + 1), breaker, null, live, { goals, breakerGoal }))
    goals = []
  }
  for (let index = 0; index < sequence.length; index += 1) {
    const match = sequence[index]
    const flow = flows.get(match.idx)
    if (!flow || !flow.complete || flow.goals.some((goal) => goal.minute === null)) {
      close(match, null, false)
      continue
    }
    const sorted = [...flow.goals].sort((a, b) => (a.minute ?? 0) - (b.minute ?? 0) || a.extra - b.extra || a.order - b.order)
    for (const goal of sorted) {
      if (goal.polish === (side === 'scored')) {
        if (goals.length === 0) start = index
        goals.push({ goal, match })
        end = index
      } else {
        close(match, goal, false)
      }
    }
  }
  close(null, null, true)
  return streaks
}

// Miejsce w historii: od najdłuższej, równe serie — to samo miejsce (1, 1, 3). Tylko serie od `min` (mecze: MIN_STREAK,
// minuty: MIN_MINUTES).
export function rankStreaks(streaks: readonly Streak[], min = MIN_STREAK): Map<string, number> {
  return numberInOrder(
    streaks.filter((streak) => streak.size >= min).map((streak) => [streak.key, streak.size] as const),
    (a, b) => b - a
  )
}

// Seria ma choć jeden mecz w okresie (lata włącznie; null — bez ograniczenia).
export function streakInPeriod(streak: Streak, fromYear: number | null, toYear: number | null): boolean {
  return (fromYear === null || streak.last.year >= fromYear) && (toYear === null || streak.first.year <= toYear)
}

// Najdłuższe serie (oś czasu, decyzja użytkownika 2027-01-01): „do `limit`, bez dzielenia równych” — rozmiary od
// największego, dopóki wszystkie serie danego rozmiaru mieszczą się w limicie (np. Remisy: 4 i sześć po 3 = 7, nie 27
// z dwumeczowymi). Najdłuższa długość — zawsze, choćby serii było więcej niż limit (rekord zawsze wyróżniony).
export function topStreakKeys(streaks: readonly Streak[], limit: number): Set<string> {
  const counts = new Map<number, number>()
  for (const streak of streaks) counts.set(streak.size, (counts.get(streak.size) ?? 0) + 1)
  const lengths = [...counts.keys()].sort((a, b) => b - a)
  let total = 0
  const chosen = new Set<number>()
  for (const length of lengths) {
    const count = counts.get(length) ?? 0
    if (chosen.size > 0 && total + count > limit) break
    chosen.add(length)
    total += count
  }
  return new Set(streaks.filter((streak) => chosen.has(streak.size)).map((streak) => streak.key))
}

// Kolejność listy: od najdłuższej, równe — od najstarszej (kto pierwszy osiągnął).
export function compareStreaks(a: Streak, b: Streak): number {
  return b.size - a.size || compareMatchesChronologically(a.first, b.first)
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

// `find` — serie ciągu grupy: `(matches) => findStreaks(matches, hit)` albo serie minut.
export function groupStreaks(
  sequence: readonly PublicMatch[],
  keyOf: (match: PublicMatch) => string | null,
  find: (matches: readonly PublicMatch[]) => Streak[]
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
    const streaks = find(matches)
    const last = streaks[streaks.length - 1]
    return { key, matches, streaks, current: last?.live ? last : null }
  })
}

// Skład → Kluby / Kraje klubów / Miasta urodzenia: grupa = klucz (klub, kraj, miasto) obecny w meczu, a seria —
// kolejne mecze **całego ciągu**, w których ten klucz jest (np. zagrał zawodnik klubu); mecz bez niego przerywa serię
// (inaczej niż `groupStreaks`, gdzie ciąg grupy to tylko jej mecze). `matches` — mecze z kluczem.
export function presenceGroups(sequence: readonly PublicMatch[], keysOf: (match: PublicMatch) => ReadonlySet<string>): StreakGroup[] {
  const groups = new Map<string, { run: PublicMatch[]; matches: PublicMatch[]; streaks: Streak[] }>()
  const active = new Set<string>()
  for (const match of sequence) {
    const keys = keysOf(match)
    for (const key of active) {
      if (keys.has(key)) continue
      const group = groups.get(key)
      if (group) {
        group.streaks.push(buildStreak(group.run, match))
        group.run = []
      }
      active.delete(key)
    }
    for (const key of keys) {
      let group = groups.get(key)
      if (!group) {
        group = { run: [], matches: [], streaks: [] }
        groups.set(key, group)
      }
      group.run.push(match)
      group.matches.push(match)
      active.add(key)
    }
  }
  for (const key of active) {
    const group = groups.get(key)
    if (group) group.streaks.push(buildStreak(group.run, null))
  }
  return [...groups].map(([key, group]) => {
    const last = group.streaks[group.streaks.length - 1]
    return { key, matches: group.matches, streaks: group.streaks, current: last?.live ? last : null }
  })
}

// Rekord grupy wśród serii z listy (np. w okresie): najdłuższa, przy równych — najnowsza; `count` — ile serii ma ten
// rozmiar („2 razy”). null — grupa bez serii od `min` (mecze: MIN_STREAK, minuty: MIN_MINUTES).
export function groupRecord(streaks: readonly Streak[], listed: (streak: Streak) => boolean = () => true, min = MIN_STREAK): { best: Streak; count: number } | null {
  let best: Streak | null = null
  let count = 0
  for (const streak of streaks) {
    if (streak.size < min || !listed(streak)) continue
    if (!best || streak.size > best.size) {
      best = streak
      count = 1
    } else if (streak.size === best.size) {
      best = streak
      count += 1
    }
  }
  return best ? { best, count } : null
}
