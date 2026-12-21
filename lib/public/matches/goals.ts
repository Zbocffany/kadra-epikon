// Mecze → Gole (2026-12-16): gole meczów Polski z perspektywy Polski — przedziały minut (po 15 minut albo połowy),
// strzelcy w wierszu meczu, rzuty karne w meczu (wykorzystane / wszystkie), gole samobójcze, rodzaje goli (z gry /
// z karnego / samobójcze) i rekordy meczów. Liczone w przeglądarce z przebiegów meczów (results.ts) zbioru
// „podsumowanie meczu” (migracje 093 i 094).

import { displayName, shortDisplayName } from '@/lib/public/people'
import type { FlowGoal, MatchFlow } from '@/lib/public/matches/results'
import { formatGoalMinute, type SummaryPerson } from '@/lib/public/matches/summary'

// Przedziały po 15 minut; doliczony czas 1. i 2. połowy — w ostatnim przedziale połowy (45+2' w 31–45+, 90+4'
// w 76–90+); dogrywka (od 91. minuty) — osobno.
export type MinuteBucket = { key: string; label: string; title: string; order: number }
export const MINUTE_BUCKETS: readonly MinuteBucket[] = [
  { key: '1-15', label: '1–15', title: 'Od 1. do 15. minuty', order: 1 },
  { key: '16-30', label: '16–30', title: 'Od 16. do 30. minuty', order: 2 },
  { key: '31-45', label: '31–45+', title: 'Od 31. minuty do końca 1. połowy (z doliczonym czasem)', order: 3 },
  { key: '46-60', label: '46–60', title: 'Od 46. do 60. minuty', order: 4 },
  { key: '61-75', label: '61–75', title: 'Od 61. do 75. minuty', order: 5 },
  { key: '76-90', label: '76–90+', title: 'Od 76. minuty do końca 2. połowy (z doliczonym czasem)', order: 6 },
  { key: 'et', label: 'Dogrywka', title: 'Dogrywka (od 91. minuty, z doliczonym czasem)', order: 7 },
]
export const EXTRA_TIME_BUCKET = 'et'
// Połowy (Gole → Wg minut, belka „W tabeli”, 2026-12-16): doliczony czas — w swojej połowie, dogrywka osobno (ten sam
// klucz co w przedziałach po 15 minut).
export const HALF_BUCKETS: readonly MinuteBucket[] = [
  { key: 'h1', label: '1. połowa', title: 'Od 1. minuty do końca 1. połowy (z doliczonym czasem)', order: 1 },
  { key: 'h2', label: '2. połowa', title: 'Od 46. minuty do końca 2. połowy (z doliczonym czasem)', order: 2 },
  { key: EXTRA_TIME_BUCKET, label: 'Dogrywka', title: 'Dogrywka (od 91. minuty, z doliczonym czasem)', order: 3 },
]
export type MinuteSplit = 'fifteen' | 'halves'

export function minuteBuckets(split: MinuteSplit = 'fifteen'): readonly MinuteBucket[] {
  return split === 'halves' ? HALF_BUCKETS : MINUTE_BUCKETS
}

const LIMITS: ReadonlyArray<[number, number]> = [[15, 0], [30, 1], [45, 2], [60, 3], [75, 4], [90, 5]]

// Przedział minuty gola; null — gol bez minuty w danych.
export function minuteBucketOf(goal: { minute: number | null }, split: MinuteSplit = 'fifteen'): MinuteBucket | null {
  if (goal.minute === null) return null
  if (split === 'halves') return HALF_BUCKETS[goal.minute <= 45 ? 0 : goal.minute <= 90 ? 1 : 2]
  const limit = LIMITS.find(([max]) => goal.minute !== null && goal.minute <= max)
  return MINUTE_BUCKETS[limit ? limit[1] : 6]
}

export type BucketCount = { scored: number; conceded: number; stoppageScored: number; stoppageConceded: number }

// Gole meczu w przedziałach (zdobyte / stracone przez Polskę i ile z nich w doliczonym czasie); bez goli bez minuty.
export function goalsByBucket(flow: MatchFlow, split: MinuteSplit = 'fifteen'): Map<string, BucketCount> {
  const counts = new Map<string, BucketCount>()
  for (const goal of flow.goals) {
    const bucket = minuteBucketOf(goal, split)
    if (!bucket) continue
    const count = counts.get(bucket.key) ?? { scored: 0, conceded: 0, stoppageScored: 0, stoppageConceded: 0 }
    if (goal.polish) {
      count.scored += 1
      if (goal.extra > 0) count.stoppageScored += 1
    } else {
      count.conceded += 1
      if (goal.extra > 0) count.stoppageConceded += 1
    }
    counts.set(bucket.key, count)
  }
  return counts
}

// Nazwisko w wierszu meczu (pseudonim ma pierwszeństwo, jak displayName).
export function surnameOf(person: SummaryPerson): string {
  return person.nickname?.trim() || person.last_name?.trim() || displayName(person)
}

// Strzelec drużyny w meczu: gole w kolejności; samobójcze rywala — jedna pozycja „sam.”.
export type ScorerLine = { key: string; short: string; full: string; goals: FlowGoal[]; own: boolean }

// Strzelcy Polski (`polish`) albo rywala — w kolejności pierwszego gola.
export function scorersOf(flow: MatchFlow, polish: boolean): ScorerLine[] {
  const lines = new Map<string, ScorerLine>()
  for (const goal of flow.goals) {
    if (goal.polish !== polish) continue
    const own = goal.kind === 'own'
    const key = own ? 'own' : goal.scorer?.id ?? 'unknown'
    const line = lines.get(key)
    if (line) {
      line.goals.push(goal)
      continue
    }
    lines.set(key, {
      key,
      short: own ? 'sam.' : goal.scorer ? surnameOf(goal.scorer) : 'nieznany',
      full: own ? 'samobójcze' : goal.scorer ? displayName(goal.scorer) : 'strzelec nieznany',
      goals: [goal],
      own,
    })
  }
  return [...lines.values()]
}

// „Lewandowski 2, Zieliński, sam.” — wiersz meczu (komputer).
export function scorersText(lines: readonly ScorerLine[]): string {
  return lines.map((line) => (line.goals.length > 1 ? `${line.short} ${line.goals.length}` : line.short)).join(', ')
}

// Dymek: pełne nazwiska z minutami — „Robert Lewandowski 12', 45+1' (k.) · samobójcze: John Smith 80'”.
export function scorersTitle(lines: readonly ScorerLine[]): string {
  return lines
    .map((line) => {
      const minutes = line.goals
        .map((goal) => `${formatGoalMinute(goal)}${goal.kind === 'penalty' ? ' (k.)' : ''}${line.own && goal.scorer ? ` ${displayName(goal.scorer)}` : ''}`)
        .join(', ')
      return line.own ? `samobójcze: ${minutes}` : `${line.full} ${minutes}`
    })
    .join(' · ')
}

// Rzuty karne w meczu (bez serii karnych): wykorzystane i wszystkie (z obronionymi i chybionymi, migracja 094).
export type PenaltyCount = { scored: number; taken: number }
export function penaltiesOf(flow: MatchFlow): { poland: PenaltyCount; rival: PenaltyCount } {
  const poland = { scored: 0, taken: 0 }
  const rival = { scored: 0, taken: 0 }
  for (const goal of flow.goals) {
    if (goal.kind !== 'penalty') continue
    const count = goal.polish ? poland : rival
    count.scored += 1
    count.taken += 1
  }
  for (const miss of flow.misses) (miss.polish ? poland : rival).taken += 1
  return { poland, rival }
}

// Gole samobójcze w meczu: zaliczone Polsce (strzelił rywal) i rywalowi (strzelił Polak).
export function ownGoalsOf(flow: MatchFlow): { forPoland: number; forRival: number } {
  let forPoland = 0
  let forRival = 0
  for (const goal of flow.goals) {
    if (goal.kind !== 'own') continue
    if (goal.polish) forPoland += 1
    else forRival += 1
  }
  return { forPoland, forRival }
}

// Rodzaje goli drużyny: z gry, z rzutu karnego, samobójcze przeciwnika (zaliczone tej drużynie).
export type GoalKindCount = { play: number; penalty: number; own: number }
export function goalKinds(flows: Iterable<MatchFlow>): { poland: GoalKindCount; rival: GoalKindCount } {
  const poland = { play: 0, penalty: 0, own: 0 }
  const rival = { play: 0, penalty: 0, own: 0 }
  for (const flow of flows) {
    for (const goal of flow.goals) {
      const count = goal.polish ? poland : rival
      if (goal.kind === 'penalty') count.penalty += 1
      else if (goal.kind === 'own') count.own += 1
      else count.play += 1
    }
  }
  return { poland, rival }
}

// Rekordy meczów (Gole → Rekordy, 2026-12-16). `value` — do porównania (więcej = lepszy rekord; najszybszy gol —
// minuta ze znakiem minus), `text` — wartość w tabeli, `detail` — dopisek (strzelec, wynik do przerwy…); null — mecz
// nie ma tej wartości (np. Najwyższe zwycięstwo — mecz bez zwycięstwa).
export type RecordKey =
  | 'win' | 'loss' | 'draw' | 'bestHalf' | 'worstHalf' | 'total' | 'scored' | 'conceded' | 'halftime' | 'scorers'
  | 'topScorer' | 'penalties' | 'fastestFor' | 'fastestAgainst' | 'latestFor' | 'latestAgainst'
export type RecordMatch = { scored: number | null; conceded: number | null; flow: MatchFlow | null }
// `score` — wynik do ramki wyniku (gole Polski, rywala), gdy wartością jest wynik części meczu (połowa).
export type RecordValue = { value: number; text: string; detail: string | null; score?: [number, number] }

const minuteKey = (goal: FlowGoal) => (goal.minute ?? 0) * 100 + goal.extra

function goalAuthor(goal: FlowGoal): string {
  const name = goal.scorer ? shortDisplayName(goal.scorer) : 'strzelec nieznany'
  return goal.kind === 'own' ? `${name} (sam.)` : goal.kind === 'penalty' ? `${name} (k.)` : name
}

// Najwcześniejszy albo najpóźniejszy gol drużyny z minutą w danych.
function edgeGoal(flow: MatchFlow, polish: boolean, latest: boolean): FlowGoal | null {
  let best: FlowGoal | null = null
  for (const goal of flow.goals) {
    if (goal.polish !== polish || goal.minute === null) continue
    if (!best || (latest ? minuteKey(goal) > minuteKey(best) : minuteKey(goal) < minuteKey(best))) best = goal
  }
  return best
}

// Strzelcy Polski w meczu (bez samobójczych rywali): liczba goli każdego.
function polishScorers(flow: MatchFlow): { name: string; goals: number }[] {
  const byId = new Map<string, { name: string; goals: number }>()
  for (const goal of flow.goals) {
    if (!goal.polish || goal.kind === 'own' || !goal.scorer) continue
    const item = byId.get(goal.scorer.id) ?? { name: shortDisplayName(goal.scorer), goals: 0 }
    item.goals += 1
    byId.set(goal.scorer.id, item)
  }
  return [...byId.values()]
}

// Wynik obu połów meczu [gole Polski, gole rywala] (Najlepsza / najgorsza połowa, 2026-12-21): 1. połowa — wynik do
// przerwy; 2. połowa — wynik meczu minus do przerwy, a po dogrywce — gole z minut 46–90 (tylko pełny przebieg z minutami).
// Doliczony czas — w swojej połowie, dogrywka się nie liczy. null — połowy nie da się policzyć.
type HalfScore = [number, number]
function halfScores(item: RecordMatch): [HalfScore | null, HalfScore | null] {
  const { scored, conceded, flow } = item
  if (!flow || flow.htFor === null || flow.htAgainst === null) return [null, null]
  const first: HalfScore = [flow.htFor, flow.htAgainst]
  let second: HalfScore | null = null
  if (flow.length <= 90) {
    if (scored !== null && conceded !== null && scored >= first[0] && conceded >= first[1]) second = [scored - first[0], conceded - first[1]]
  } else if (flow.complete && flow.goals.every((goal) => goal.minute !== null)) {
    const inSecond = flow.goals.filter((goal) => goal.minute !== null && goal.minute > 45 && goal.minute <= 90)
    second = [inSecond.filter((goal) => goal.polish).length, inSecond.filter((goal) => !goal.polish).length]
  }
  return [first, second]
}

// Najlepsza (`best`) albo najgorsza połowa meczu: wygrana / przegrana połowa z największą różnicą (przy tej samej —
// więcej goli Polski / rywala). Obie połowy z tą samą wartością — „1. i 2. połowa”.
function halfRecord(item: RecordMatch, best: boolean): RecordValue | null {
  let top: { value: number; score: HalfScore; halves: number[] } | null = null
  const halves = halfScores(item)
  for (let index = 0; index < halves.length; index += 1) {
    const score = halves[index]
    if (!score) continue
    const margin = best ? score[0] - score[1] : score[1] - score[0]
    if (margin <= 0) continue
    const value = margin * 100 + (best ? score[0] : score[1])
    if (!top || value > top.value) top = { value, score, halves: [index + 1] }
    else if (value === top.value) top.halves.push(index + 1)
  }
  if (!top) return null
  const { value, score } = top
  const match = item.scored !== null && item.conceded !== null ? `, mecz ${item.scored}:${item.conceded}` : ''
  return { value, text: `${score[0]}:${score[1]}`, score: [score[0], score[1]], detail: `${top.halves.map((half) => `${half}.`).join(' i ')} połowa${match}` }
}

export function recordValue(key: RecordKey, item: RecordMatch): RecordValue | null {
  const { scored, conceded, flow } = item
  const score = scored !== null && conceded !== null ? `${scored}:${conceded}` : ''
  switch (key) {
    case 'win':
      return scored !== null && conceded !== null && scored > conceded ? { value: (scored - conceded) * 100 + scored, text: score, detail: null } : null
    case 'loss':
      return scored !== null && conceded !== null && conceded > scored ? { value: (conceded - scored) * 100 + conceded, text: score, detail: null } : null
    case 'draw':
      return scored !== null && scored > 0 && scored === conceded ? { value: scored, text: score, detail: null } : null
    case 'total':
      return scored !== null && conceded !== null && scored + conceded > 0 ? { value: scored + conceded, text: String(scored + conceded), detail: score } : null
    case 'scored':
      return scored ? { value: scored, text: String(scored), detail: score } : null
    case 'conceded':
      return conceded ? { value: conceded, text: String(conceded), detail: score } : null
    case 'bestHalf':
    case 'worstHalf':
      return halfRecord(item, key === 'bestHalf')
  }
  if (!flow) return null
  switch (key) {
    case 'halftime':
      return flow.htFor ? { value: flow.htFor, text: String(flow.htFor), detail: `do przerwy ${flow.htFor}:${flow.htAgainst ?? 0}` } : null
    case 'scorers': {
      const scorers = polishScorers(flow)
      return scorers.length ? { value: scorers.length, text: String(scorers.length), detail: scorers.map((scorer) => scorer.name).join(', ') } : null
    }
    case 'topScorer': {
      const scorers = polishScorers(flow)
      const top = Math.max(0, ...scorers.map((scorer) => scorer.goals))
      if (top === 0) return null
      return { value: top, text: String(top), detail: scorers.filter((scorer) => scorer.goals === top).map((scorer) => scorer.name).join(', ') }
    }
    case 'penalties': {
      const { poland } = penaltiesOf(flow)
      return poland.taken ? { value: poland.taken * 100 + poland.scored, text: String(poland.taken), detail: `wykorzystane ${poland.scored} z ${poland.taken}` } : null
    }
    default: {
      const polish = key === 'fastestFor' || key === 'latestFor'
      const latest = key === 'latestFor' || key === 'latestAgainst'
      const goal = edgeGoal(flow, polish, latest)
      if (!goal) return null
      return { value: latest ? minuteKey(goal) : -minuteKey(goal), text: formatGoalMinute(goal), detail: goalAuthor(goal) }
    }
  }
}
