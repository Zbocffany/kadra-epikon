// Duety (Piłkarze → Gole → Duety, Polska, 2026-12-17): strzelec i asystent przy golach Polski. Para w kolejności —
// „A ← B” (B podał, A strzelił) to inny duet niż „B ← A”. Liczą się tylko zwykłe gole Polski: asystę wpisuje się
// tylko przy nich (karny i samobój — bez asysty). Mecze w zakresie wybiera `inScope` (filtry karty).
//
// % goli strzelca — gole duetu / wszystkie gole strzelca BEZ karnych (decyzja użytkownika: karny nie ma asysty, więc
// strzelec karnych miałby zaniżony procent). % asyst asystenta — gole duetu / wszystkie asysty asystenta. Oba
// mianowniki w tym samym zakresie meczów co gole duetu.

import type { Side } from '@/lib/public/matches/catalog'
import type { MatchSummary, SummaryGoal, SummaryPerson } from '@/lib/public/matches/summary'
import { matchRegularEnd } from '@/lib/matches/length'

type DuetMatch = { idx: number; date: string; polandSide: Side }

export type DuetGoal<M extends DuetMatch> = { match: M; goal: SummaryGoal }

export type Duet<M extends DuetMatch> = {
  // `${strzelec}>${asystent}` — klucz wiersza (rozwinięcie, React).
  key: string
  scorer: SummaryPerson
  assist: SummaryPerson
  // Gole duetu chronologicznie (w meczu — według minuty i kolejności zdarzeń).
  goals: DuetGoal<M>[]
  // Mecze z co najmniej jednym golem duetu.
  matches: number
  scorerGoals: number
  assistTotal: number
  goalShare: number
  assistShare: number
}

// Gol bez minuty — na końcu meczu.
const minuteOf = (goal: SummaryGoal) => (goal.minute ?? 999) * 100 + goal.extra

export function buildDuets<M extends DuetMatch>(
  matches: readonly M[],
  summaries: ReadonlyMap<number, MatchSummary>,
  inScope: (match: M) => boolean,
): Duet<M>[] {
  const scorerGoals = new Map<string, number>()
  const assistTotals = new Map<string, number>()
  const byKey = new Map<string, { scorer: SummaryPerson; assist: SummaryPerson; goals: DuetGoal<M>[] }>()
  const ordered = [...matches].filter(inScope).sort((a, b) => a.date.localeCompare(b.date) || a.idx - b.idx)
  for (const match of ordered) {
    const summary = summaries.get(match.idx)
    if (!summary) continue
    const goals = summary.goals
      .filter((goal) => goal.side === match.polandSide && goal.kind === 'goal' && goal.scorer)
      .sort((a, b) => minuteOf(a) - minuteOf(b) || a.order - b.order)
    for (const goal of goals) {
      const scorer = goal.scorer as SummaryPerson
      scorerGoals.set(scorer.id, (scorerGoals.get(scorer.id) ?? 0) + 1)
      const assist = goal.assist
      // Asystent = strzelec (błąd danych) — nie duet.
      if (!assist || assist.id === scorer.id) continue
      assistTotals.set(assist.id, (assistTotals.get(assist.id) ?? 0) + 1)
      const key = `${scorer.id}>${assist.id}`
      const duet = byKey.get(key) ?? { scorer, assist, goals: [] }
      duet.goals.push({ match, goal })
      byKey.set(key, duet)
    }
  }
  return [...byKey.entries()].map(([key, { scorer, assist, goals }]) => {
    const scorerTotal = scorerGoals.get(scorer.id) ?? goals.length
    const assistTotal = assistTotals.get(assist.id) ?? goals.length
    return {
      key,
      scorer,
      assist,
      goals,
      matches: new Set(goals.map(({ match }) => match.idx)).size,
      scorerGoals: scorerTotal,
      assistTotal,
      goalShare: goals.length / scorerTotal,
      assistShare: goals.length / assistTotal,
    }
  })
}

// ---------------------------------------------------------------------------
// Razem (2026-12-17, decyzja użytkownika): para bez kolejności — gole jednego po podaniu drugiego w obie strony
// (A ← B i B ← A razem). Do tego mecze, w których obaj byli jednocześnie na boisku, i wszystkie gole Polski w tym
// czasie (także karne i samobóje rywala) — mianownik „% goli Polski”.
//
// Czas na boisku odtwarzany z występu (`pitchSpell`): 1. skład od początku, zmiennik od minuty wejścia (migracja 090);
// zejście = początek + minuty gry (jak `minute_count`: wejście w minucie m liczone od m − 1). Gol w minucie zejścia
// jeszcze się liczy (nie znamy doliczonej przy zejściu), w minucie wejścia — od doliczonej wejścia. Sprawdzian
// 2026-12-17: gole drużyny w czasie gry zawodnika zgodne z liczeniem bazy (`pitchGoalsFor`, migracja 079 — z kolejnością
// zdarzeń) w 99,8% występów (13 różnic na 7802: zmiana i gol w tej samej minucie, doliczony czas).
// Razem na boisku: każdy wszedł w minucie wcześniejszej niż ta, w której drugi zszedł — zmiennik, który wszedł w minucie
// zejścia partnera (zwykle za niego), nie grał z nim.

export type PitchSpell = { enterMinute: number; enterKey: number; exitMinute: number; exitKey: number }

type SpellRow = {
  played: boolean
  isStarting: boolean | null
  subOn: { minute: number; extra: number } | null
  minutes: number
  match: { resultType: string | null; abandonedMinute?: number | null }
}

const keyOf = (minute: number, extra: number) => minute * 100 + extra

// Czas gry zawodnika w meczu (null — nie zagrał albo nie wiadomo, kiedy wszedł).
export function pitchSpell(row: SpellRow): PitchSpell | null {
  if (!row.played) return null
  const starter = row.isStarting === true
  if (!starter && !(row.isStarting === false && row.subOn)) return null
  const subOn = row.subOn
  const start = starter || !subOn ? 0 : subOn.minute - 1
  const leave = start + row.minutes
  // Koniec meczu: 90, z dogrywką 120, mecz przerwany — minuta przerwania (098).
  const end = matchRegularEnd(row.match.resultType, row.match.abandonedMinute)
  const full = leave >= end
  return {
    enterMinute: starter || !subOn ? 0 : subOn.minute,
    enterKey: starter || !subOn ? 0 : keyOf(subOn.minute, subOn.extra),
    exitMinute: full ? Infinity : leave,
    exitKey: full ? Infinity : keyOf(leave, 99),
  }
}

export type PairGoal<M extends DuetMatch> = DuetGoal<M>

export type Pair<M extends DuetMatch> = {
  // Numery osób w kolejności alfabetycznej numerów, `${a}+${b}` — klucz wiersza.
  key: string
  // Pierwszy — ten, który strzelił więcej goli pary (przy równej liczbie — strzelec pierwszego gola).
  first: SummaryPerson
  second: SummaryPerson
  goals: PairGoal<M>[]
  firstGoals: number
  secondGoals: number
  // Mecze razem na boisku (także mecz z golem pary, gdy czasu gry nie da się odtworzyć).
  matches: number
  // Gole Polski, gdy obaj byli na boisku (wszystkie rodzaje; gole pary zawsze wliczone).
  teamGoals: number
  share: number
  perMatch: number
}

export type PitchPlayer = { id: string; spell: PitchSpell }

// Klucz pary (Razem) — także dekada pary przy „Oznacz dekady kolorem” (gole pary = gole duetów w obie strony).
export const pairKeyOf = (a: string, b: string) => (a < b ? `${a}+${b}` : `${b}+${a}`)

function pairKeyOfGoal(goal: SummaryGoal): string | null {
  if (goal.kind !== 'goal' || !goal.scorer || !goal.assist || goal.scorer.id === goal.assist.id) return null
  return pairKeyOf(goal.scorer.id, goal.assist.id)
}

// `onPitch` — zawodnicy Polski z czasem gry według numeru meczu.
export function buildPairs<M extends DuetMatch>(
  matches: readonly M[],
  summaries: ReadonlyMap<number, MatchSummary>,
  onPitch: ReadonlyMap<number, readonly PitchPlayer[]>,
  inScope: (match: M) => boolean,
): Pair<M>[] {
  type Acc = { persons: Map<string, SummaryPerson>; goals: PairGoal<M>[]; matches: number; teamGoals: number }
  const byKey = new Map<string, Acc>()
  const ordered = [...matches].filter(inScope).sort((a, b) => a.date.localeCompare(b.date) || a.idx - b.idx)
  const polishGoals = new Map<number, SummaryGoal[]>()
  for (const match of ordered) {
    const summary = summaries.get(match.idx)
    if (!summary) continue
    const goals = summary.goals.filter((goal) => goal.side === match.polandSide).sort((a, b) => minuteOf(a) - minuteOf(b) || a.order - b.order)
    polishGoals.set(match.idx, goals)
    for (const goal of goals) {
      const key = pairKeyOfGoal(goal)
      const { scorer, assist } = goal
      if (!key || !scorer || !assist) continue
      const pair: Acc = byKey.get(key) ?? { persons: new Map(), goals: [], matches: 0, teamGoals: 0 }
      pair.persons.set(scorer.id, scorer)
      pair.persons.set(assist.id, assist)
      pair.goals.push({ match, goal })
      byKey.set(key, pair)
    }
  }
  for (const match of ordered) {
    const goals = polishGoals.get(match.idx) ?? []
    const counted = new Set<string>()
    const add = (key: string, pair: Acc, inPitch: (goal: SummaryGoal) => boolean) => {
      counted.add(key)
      pair.matches += 1
      pair.teamGoals += goals.filter((goal) => pairKeyOfGoal(goal) === key || inPitch(goal)).length
    }
    const players = onPitch.get(match.idx) ?? []
    for (let i = 0; i < players.length; i += 1) {
      for (let j = i + 1; j < players.length; j += 1) {
        const key = pairKeyOf(players[i].id, players[j].id)
        const pair = byKey.get(key)
        if (!pair || counted.has(key)) continue
        const a = players[i].spell
        const b = players[j].spell
        if (!(a.enterMinute < b.exitMinute && b.enterMinute < a.exitMinute)) continue
        const enter = Math.max(a.enterKey, b.enterKey)
        const exit = Math.min(a.exitKey, b.exitKey)
        add(key, pair, (goal) => goal.minute !== null && keyOf(goal.minute, goal.extra) >= enter && keyOf(goal.minute, goal.extra) <= exit)
      }
    }
    // Gol pary w meczu, w którym czasu gry obu nie da się odtworzyć albo wypada poza nim (niespójne dane) — mecz i gole
    // pary i tak się liczą.
    for (const goal of goals) {
      const key = pairKeyOfGoal(goal)
      const pair = key ? byKey.get(key) : undefined
      if (key && pair && !counted.has(key)) add(key, pair, () => false)
    }
  }
  return [...byKey.entries()].map(([key, pair]) => {
    const tally = new Map<string, number>()
    for (const { goal } of pair.goals) if (goal.scorer) tally.set(goal.scorer.id, (tally.get(goal.scorer.id) ?? 0) + 1)
    const [a, b] = [...pair.persons.values()]
    const goalsA = tally.get(a.id) ?? 0
    const goalsB = tally.get(b.id) ?? 0
    const aFirst = goalsA > goalsB || (goalsA === goalsB && pair.goals[0].goal.scorer?.id === a.id)
    const [first, second] = aFirst ? [a, b] : [b, a]
    return {
      key,
      first,
      second,
      goals: pair.goals,
      firstGoals: aFirst ? goalsA : goalsB,
      secondGoals: aFirst ? goalsB : goalsA,
      matches: pair.matches,
      teamGoals: pair.teamGoals,
      share: pair.goals.length / pair.teamGoals,
      perMatch: pair.goals.length / pair.matches,
    }
  })
}

