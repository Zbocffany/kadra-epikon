// Mecze → Kartki (2026-12-16, propozycja zaakceptowana przez użytkownika): kartki w meczach Polski od mistrzostw świata
// 1970 (lib/public/cards.ts) — liczby kartek Polski i rywala w meczu, gra w osłabieniu i w przewadze po czerwonych
// kartkach (minuty, gole, stan meczu w chwili kartki, punkty zyskane i stracone od tej chwili, 11 na 11 jako punkt
// odniesienia), kartki zmienników według czasu od wejścia, kartki zawodników
// z wyjściowego składu i zmienników na 90 minut gry oraz rekordy meczów. Liczone w przeglądarce z przebiegów meczów
// (results.ts) zbioru „podsumowanie meczu” w formacie 4 (migracje 095–096).
//
// Liczenie kartek jak na kartach Trenerzy i Piłkarze: kartki = żółte (z drugą żółtą) + bezpośrednie czerwone;
// żółte = żółta + druga żółta; czerwone = druga żółta + bezpośrednia czerwona. Tylko kartki zawodników.

import { shortDisplayName } from '@/lib/public/people'
import { minuteBucketOf, type RecordValue } from '@/lib/public/matches/goals'
import type { FlowCard, MatchFlow, ResultState } from '@/lib/public/matches/results'
import { formatGoalMinute } from '@/lib/public/matches/summary'

export type CardTally = {
  // Kartki: żółte (z drugą żółtą) + bezpośrednie czerwone.
  cards: number
  // Żółte: żółta + druga żółta.
  yellows: number
  // Czerwone: druga żółta + bezpośrednia czerwona.
  reds: number
}
export type MatchCards = { poland: CardTally; rival: CardTally; total: number }
// Strona w rozkładzie kartek: kartki Polski, rywala albo obu drużyn razem.
export type CardCountSide = 'poland' | 'rival' | 'both'

const tallies = new WeakMap<MatchFlow, MatchCards>()

function emptyTally(): CardTally {
  return { cards: 0, yellows: 0, reds: 0 }
}

// Kartki meczu Polski i rywala (liczone raz na przebieg).
export function matchCards(flow: MatchFlow): MatchCards {
  const cached = tallies.get(flow)
  if (cached) return cached
  const poland = emptyTally()
  const rival = emptyTally()
  for (const card of flow.cards) {
    const tally = card.polish ? poland : rival
    tally.cards += 1
    if (card.kind !== 'red') tally.yellows += 1
    if (card.kind !== 'yellow') tally.reds += 1
  }
  const result = { poland, rival, total: poland.cards + rival.cards }
  tallies.set(flow, result)
  return result
}

export function cardCountOf(flow: MatchFlow, side: CardCountSide): number {
  const cards = matchCards(flow)
  return side === 'poland' ? cards.poland.cards : side === 'rival' ? cards.rival.cards : cards.total
}

// Czerwona kartka (druga żółta albo bezpośrednia czerwona).
export function isRedCard(card: FlowCard): boolean {
  return card.kind !== 'yellow'
}

// Czerwona, która osłabiła drużynę: ukarany był na boisku (nie rezerwowy ani zawodnik już zmieniony), minuta w danych.
export function weakensTeam(card: FlowCard): boolean {
  return card.kind !== 'yellow' && card.onPitch !== 'off' && card.minute !== null
}

// Kolejność zdarzeń: minuta, doliczona, numer zdarzenia w meczu (gol i czerwona w tej samej minucie — co było pierwsze).
// Bez minuty — na końcu.
function timeKey(item: { minute: number | null; extra: number; order: number }): number {
  return (item.minute ?? 999) * 1e6 + item.extra * 1e3 + item.order
}

function stateOf(diff: number): ResultState {
  return diff > 0 ? 'lead' : diff < 0 ? 'trail' : 'draw'
}

// Okres gry z inną liczbą zawodników: minuty (od minuty czerwonej do końca meczu — 90, z dogrywką 120 — bez
// doliczonego czasu) i gole Polski / rywala w tym czasie.
export type StrengthPeriod = { minutes: number; scored: number; conceded: number }
// Stan meczu w chwili kartki: kartka, wynik z perspektywy Polski (gole przed kartką).
export type RedMoment = { card: FlowCard; scoreFor: number; scoreAgainst: number; state: ResultState }
export type MatchStrength = {
  // Polska w osłabieniu — mniej zawodników niż rywal.
  short: StrengthPeriod
  // Polska w przewadze.
  advantage: StrengthPeriod
  // Obie drużyny po czerwonych, tyle samo zawodników (np. 10 na 10).
  even: StrengthPeriod
  polishReds: FlowCard[]
  rivalReds: FlowCard[]
  // Chwila, w której Polska pierwszy raz miała mniej (więcej) zawodników niż rywal — liczy się liczba zawodników na
  // boisku, nie czyja kartka (decyzja użytkownika 2026-12-17): czerwona Polaka, gdy rywal grał już w dziesiątkę, tylko
  // wyrównuje (10 na 10) — Polska nie gra w osłabieniu. null — Polska nie grała w osłabieniu (w przewadze).
  shortStart: RedMoment | null
  advantageStart: RedMoment | null
}

const strengths = new WeakMap<MatchFlow, MatchStrength | null>()

function emptyPeriod(): StrengthPeriod {
  return { minutes: 0, scored: 0, conceded: 0 }
}

// Gra w osłabieniu i w przewadze; null — mecz bez czerwonej kartki, która osłabiła drużynę.
export function matchStrength(flow: MatchFlow): MatchStrength | null {
  if (strengths.has(flow)) return strengths.get(flow) ?? null
  const sendOffs = flow.cards.filter(weakensTeam)
  if (sendOffs.length === 0) {
    strengths.set(flow, null)
    return null
  }
  const end = flow.length
  const short = emptyPeriod()
  const advantage = emptyPeriod()
  const even = emptyPeriod()
  // Minuty: odcinki między minutami czerwonych (do końca meczu); w odcinku liczą się kartki do jego początku.
  const points = [...new Set([0, ...sendOffs.map((card) => Math.min(card.minute ?? 0, end)), end])].sort((a, b) => a - b)
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index]
    let balance = 0
    let count = 0
    for (const card of sendOffs) {
      if ((card.minute ?? 0) > start) continue
      balance += card.polish ? -1 : 1
      count += 1
    }
    const period = balance > 0 ? advantage : balance < 0 ? short : count > 0 ? even : null
    if (period) period.minutes += points[index + 1] - start
  }
  // Gole: stan w chwili gola (czerwone przed golem w kolejności zdarzeń).
  for (const goal of flow.goals) {
    if (goal.minute === null) continue
    const key = timeKey(goal)
    let balance = 0
    let before = false
    for (const card of sendOffs) {
      if (timeKey(card) >= key) continue
      balance += card.polish ? -1 : 1
      before = true
    }
    const period = balance > 0 ? advantage : balance < 0 ? short : before ? even : null
    if (!period) continue
    if (goal.polish) period.scored += 1
    else period.conceded += 1
  }
  const momentOf = (card: FlowCard | undefined): RedMoment | null => {
    if (!card) return null
    const key = timeKey(card)
    let scoreFor = 0
    let scoreAgainst = 0
    for (const goal of flow.goals) {
      if (goal.minute === null || timeKey(goal) >= key) continue
      if (goal.polish) scoreFor += 1
      else scoreAgainst += 1
    }
    return { card, scoreFor, scoreAgainst, state: stateOf(scoreFor - scoreAgainst) }
  }
  // Początek gry w osłabieniu / w przewadze: kartki po kolei, pierwsza, po której Polska ma mniej (więcej) zawodników.
  let shortCard: FlowCard | undefined
  let advantageCard: FlowCard | undefined
  let balance = 0
  for (const card of [...sendOffs].sort((a, b) => timeKey(a) - timeKey(b))) {
    balance += card.polish ? -1 : 1
    if (balance < 0 && !shortCard) shortCard = card
    if (balance > 0 && !advantageCard) advantageCard = card
  }
  const polishReds = sendOffs.filter((card) => card.polish)
  const rivalReds = sendOffs.filter((card) => !card.polish)
  const result = { short, advantage, even, polishReds, rivalReds, shortStart: momentOf(shortCard), advantageStart: momentOf(advantageCard) }
  strengths.set(flow, result)
  return result
}

// Czerwone → Punkty i gole (decyzja użytkownika 2026-12-17): punkty, które Polska zyskała (+) albo straciła (−) od
// chwili kartki — wynik końcowy wobec wyniku w chwili kartki („prowadziła 1:0, skończyło się 1:1” — −2). Punkty jak
// w Pkt/mecz: 3 za zwycięstwo, 1 za remis (karne = remis). Gdy grupy liczą się po liczbie zawodników na boisku
// (`shortStart` / `advantageStart`), w dzisiejszych danych to w każdym meczu tyle samo, ile zmieniły gole strzelone
// w osłabieniu (w przewadze) — sprawdzone 2026-12-17. null — przebieg niepewny (gole w danych niezgodne z wynikiem).
const STATE_POINTS: Record<ResultState, number> = { lead: 3, draw: 1, trail: 0 }
const OUTCOME_POINTS: Record<MatchFlow['outcome'], number> = { W: 3, D: 1, L: 0 }

export function pointsChange(flow: MatchFlow, moment: RedMoment): number | null {
  if (!flow.complete) return null
  return OUTCOME_POINTS[flow.outcome] - STATE_POINTS[moment.state]
}

// 11 na 11 — od początku meczu do pierwszej czerwonej, która osłabiła drużynę (mecz bez takiej czerwonej — cały):
// minuty (bez doliczonego czasu) i gole w tym czasie. Punkt odniesienia dla gry w osłabieniu i w przewadze (wykres
// Gole na 90 minut).
export function fullStrength(flow: MatchFlow): StrengthPeriod {
  const sendOffs = flow.cards.filter(weakensTeam)
  const first = sendOffs.reduce<FlowCard | null>((best, card) => (!best || timeKey(card) < timeKey(best) ? card : best), null)
  const end = first ? timeKey(first) : Infinity
  const period: StrengthPeriod = { minutes: first ? Math.min(first.minute ?? 0, flow.length) : flow.length, scored: 0, conceded: 0 }
  for (const goal of flow.goals) {
    if (goal.minute === null || timeKey(goal) >= end) continue
    if (goal.polish) period.scored += 1
    else period.conceded += 1
  }
  return period
}

// Minuty na boisku i kartki zawodników z wyjściowego składu i zmienników w przedziałach po 15 minut (MINUTE_BUCKETS:
// 1–15 … 76–90+, dogrywka; doliczony czas — w ostatnim przedziale połowy). Minuty bez doliczonego czasu: zawodnik
// z wyjściowego składu gra od początku do zejścia (zmiana, czerwona kartka) albo do końca meczu, zmiennik — od wejścia.
// `noMinute` — kartki bez minuty w danych: liczą się do kartek na 90 minut, nie do przedziałów.
export type ExposureBuckets = { minutes: number[]; cards: number[]; noMinute: number }
export type TeamExposure = { starters: ExposureBuckets; subs: ExposureBuckets }

const BUCKET_LIMITS: ReadonlyArray<[number, number]> = [[0, 15], [15, 30], [30, 45], [45, 60], [60, 75], [75, 90], [90, Infinity]]
// Wyjściowy skład — tylko mecze z pełną jedenastką w danych (inaczej minuty zmienników i wyjściowych byłyby zaniżone).
export const FULL_LINEUP = 11

export function emptyExposure(): TeamExposure {
  const buckets = () => ({ minutes: BUCKET_LIMITS.map(() => 0), cards: BUCKET_LIMITS.map(() => 0), noMinute: 0 })
  return { starters: buckets(), subs: buckets() }
}

// Minuty gry [from, to) (minuta x to (x+1). minuta meczu) rozdzielone na przedziały.
function addRange(minutes: number[], from: number, to: number, sign: number) {
  if (to <= from) return
  BUCKET_LIMITS.forEach(([low, high], index) => {
    const overlap = Math.min(to, high) - Math.max(from, low)
    if (overlap > 0) minutes[index] += sign * overlap
  })
}

// Minuty i kartki jednej drużyny w meczu; null — wyjściowy skład niepełny w danych.
export function matchExposure(flow: MatchFlow, polish: boolean): TeamExposure | null {
  if ((polish ? flow.startersFor : flow.startersAgainst) !== FULL_LINEUP) return null
  const end = flow.length
  const exposure = emptyExposure()
  const { starters, subs } = exposure
  addRange(starters.minutes, 0, end, FULL_LINEUP)
  for (const sub of flow.subs) {
    if (sub.polish !== polish || sub.minute === null) continue
    const at = Math.min(sub.minute, end)
    addRange(subs.minutes, at, end, 1)
    if (sub.offRole === 'starter') addRange(starters.minutes, at, end, -1)
    else if (sub.offRole === 'sub') addRange(subs.minutes, at, end, -1)
  }
  for (const card of flow.cards) {
    if (card.polish !== polish || (card.onPitch !== 'starter' && card.onPitch !== 'sub')) continue
    const group = card.onPitch === 'starter' ? starters : subs
    if (card.kind !== 'yellow' && card.minute !== null) addRange(group.minutes, Math.min(card.minute, end), end, -1)
    const bucket = minuteBucketOf(card)
    if (!bucket) {
      group.noMinute += 1
      continue
    }
    group.cards[bucket.order - 1] += 1
  }
  return exposure
}

export function addExposure(total: TeamExposure, item: TeamExposure) {
  for (const key of ['starters', 'subs'] as const) {
    item[key].minutes.forEach((value, index) => { total[key].minutes[index] += value })
    item[key].cards.forEach((value, index) => { total[key].cards[index] += value })
    total[key].noMinute += item[key].noMinute
  }
}

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)

// Kartki na 90 minut gry; null — bez minut.
export function per90(cards: number, minutes: number): number | null {
  return minutes > 0 ? (cards / minutes) * 90 : null
}

// Wszystkie kartki (także bez minuty) i minuty grupy.
export function exposureTotals(buckets: ExposureBuckets): { cards: number; minutes: number } {
  return { cards: sum(buckets.cards) + buckets.noMinute, minutes: sum(buckets.minutes) }
}

// Zmiennicy wobec wyjściowych „w tych samych minutach”: ile kartek dostaliby zmiennicy, gdyby w każdym przedziale
// karano ich tak często jak zawodników z wyjściowego składu (zmiennicy grają głównie w końcówkach, gdy kartek jest
// najwięcej — bez tego porównanie na 90 minut przesadza). `actual` — kartki zmienników w tych przedziałach.
export function sameMinuteComparison(exposure: TeamExposure): { expected: number; actual: number } {
  let expected = 0
  let actual = 0
  exposure.subs.minutes.forEach((minutes, index) => {
    const starterMinutes = exposure.starters.minutes[index]
    if (starterMinutes <= 0 || minutes <= 0) return
    expected += (minutes * exposure.starters.cards[index]) / starterMinutes
    actual += exposure.subs.cards[index]
  })
  return { expected, actual }
}

// Zmiennicy (Kartki → Zmiennicy; układ użytkownika 2026-12-16): wykres „Po wejściu” — kartki zmienników na 90 minut
// gry w przedziałach po 5 minut od wejścia (ostatni — ponad 45 minut: dalej grają tylko zmiennicy z wczesnych zmian,
// więc pojedyncze kartki mocno zmieniałyby słupki). Czas od wejścia w pełnych minutach (bez doliczonego czasu):
// kartka w minucie wejścia — 0. Przedział obejmuje minuty `from`…`to`; minuty gry zmienników (od wejścia do zejścia —
// zmiana, czerwona — albo do końca meczu) dzielone co pół minuty (0–5,5, 5,5–10,5…), żeby kartki na 90 minut
// w przedziałach były porównywalne.
export type AfterEntryBucket = { key: string; label: string; short: string; title: string; from: number; to: number }
const AFTER_ENTRY_STEP = 5
const AFTER_ENTRY_LAST = 45
export const AFTER_ENTRY_BUCKETS: readonly AfterEntryBucket[] = [
  ...Array.from({ length: AFTER_ENTRY_LAST / AFTER_ENTRY_STEP }, (_, index): AfterEntryBucket => {
    const from = index === 0 ? 0 : index * AFTER_ENTRY_STEP + 1
    const to = (index + 1) * AFTER_ENTRY_STEP
    return {
      key: `m${to}`,
      label: `${from}–${to} min`,
      short: String(to),
      title: index === 0 ? 'Kartka do 5 minut po wejściu na boisko (także w minucie wejścia)' : `Kartka ${from}–${to} minut po wejściu na boisko`,
      from,
      to,
    }
  }),
  {
    key: 'more',
    label: `Ponad ${AFTER_ENTRY_LAST} min`,
    short: `${AFTER_ENTRY_LAST}+`,
    title: `Kartka ponad ${AFTER_ENTRY_LAST} minut po wejściu na boisko (zmiennik wszedł w pierwszej połowie albo mecz z dogrywką)`,
    from: AFTER_ENTRY_LAST + 1,
    to: Infinity,
  },
]
// Kartki i minuty gry zmienników jednej drużyny w przedziałach czasu od wejścia; `noMinute` — kartki zmienników bez
// minuty kartki albo wejścia w danych (liczą się do kartek na 90 minut, nie do przedziałów).
export type AfterEntry = { minutes: number[]; cards: number[]; noMinute: number }
export type SubstituteCard = { card: FlowCard; after: number }

export function emptyAfterEntry(): AfterEntry {
  return { minutes: AFTER_ENTRY_BUCKETS.map(() => 0), cards: AFTER_ENTRY_BUCKETS.map(() => 0), noMinute: 0 }
}

export function afterEntryIndex(after: number): number {
  const index = AFTER_ENTRY_BUCKETS.findIndex((bucket) => after <= bucket.to)
  return index < 0 ? AFTER_ENTRY_BUCKETS.length - 1 : index
}

// Czas od wejścia zmiennika do kartki w pełnych minutach meczu, bez doliczonego czasu — chyba że wejście i kartka
// wypadły w tej samej minucie meczu (np. 90. i 90+4: 4 minuty); null — brak minuty kartki albo wejścia.
export function minutesAfterEntry(card: FlowCard): number | null {
  if (card.minute === null || card.entered === null) return null
  if (card.minute === card.entered) return Math.max(0, card.extra - card.enteredExtra)
  return Math.max(0, card.minute - card.entered)
}

// Wejście ukaranego zmiennika, np. „62'” albo „90+1'”.
export function formatEntryMinute(card: FlowCard): string {
  return formatGoalMinute({ minute: card.entered, extra: card.enteredExtra })
}

// Kartki zmienników w meczu (obu drużyn, po kolei) z czasem od wejścia; bez kartek bez minuty kartki albo wejścia.
export function substituteCards(flow: MatchFlow): SubstituteCard[] {
  const result: SubstituteCard[] = []
  for (const card of flow.cards) {
    const after = card.onPitch === 'sub' ? minutesAfterEntry(card) : null
    if (after !== null) result.push({ card, after })
  }
  return result
}

// Zmiennicy jednej drużyny w meczu; null — wyjściowy skład niepełny w danych (te same mecze co `matchExposure`, żeby
// zmiennicy i wyjściowi byli porównywani na tych samych meczach).
export function matchAfterEntry(flow: MatchFlow, polish: boolean): AfterEntry | null {
  if ((polish ? flow.startersFor : flow.startersAgainst) !== FULL_LINEUP) return null
  const end = flow.length
  const result = emptyAfterEntry()
  for (const sub of flow.subs) {
    if (sub.polish !== polish || sub.minute === null) continue
    const entry = Math.min(sub.minute, end)
    const played = Math.max(0, Math.min(sub.exit ?? end, end) - entry)
    // Minuty meczu są pełne (kartka i wejście w tej samej minucie = 0 min po wejściu), więc przedział „6–10 min” to
    // czas od wejścia 5,5–10,5 min; pierwszy przedział od 0 do 5,5.
    AFTER_ENTRY_BUCKETS.forEach((bucket, index) => {
      const overlap = Math.min(played, bucket.to + 0.5) - (index === 0 ? 0 : bucket.from - 0.5)
      if (overlap > 0) result.minutes[index] += overlap
    })
  }
  for (const card of flow.cards) {
    if (card.polish !== polish || card.onPitch !== 'sub') continue
    const after = minutesAfterEntry(card)
    if (after === null) {
      result.noMinute += 1
      continue
    }
    result.cards[afterEntryIndex(after)] += 1
  }
  return result
}

export function addAfterEntry(total: AfterEntry, item: AfterEntry) {
  item.minutes.forEach((value, index) => { total.minutes[index] += value })
  item.cards.forEach((value, index) => { total.cards[index] += value })
  total.noMinute += item.noMinute
}

// Pierwszy skład i zmiennicy jednej drużyny (tabela Kartki → Zmiennicy): występy, występy z kartką (zawodnik z kartką
// liczy się raz — druga żółta to ten sam występ), kartki (także bez minuty w danych) i minuty gry. Pierwszy skład —
// minuty z `matchExposure` (od początku do zejścia albo czerwonej), zmiennicy — z `matchAfterEntry` (od wejścia do
// zejścia, czerwonej albo końca meczu; te same minuty co na wykresie „Po wejściu”). Kartka zawodnika, który już zszedł,
// nie liczy się (jak w kartkach na 90 minut). null — wyjściowy skład niepełny w danych.
export type LineupTally = { appearances: number; booked: number; cards: number; minutes: number }
export type LineupCards = { starters: LineupTally; subs: LineupTally }

export function emptyLineupCards(): LineupCards {
  return {
    starters: { appearances: 0, booked: 0, cards: 0, minutes: 0 },
    subs: { appearances: 0, booked: 0, cards: 0, minutes: 0 },
  }
}

export function matchLineupCards(flow: MatchFlow, polish: boolean): LineupCards | null {
  const exposure = matchExposure(flow, polish)
  const afterEntry = matchAfterEntry(flow, polish)
  if (!exposure || !afterEntry) return null
  const starters = exposureTotals(exposure.starters)
  const bookedStarters = new Set<string>()
  const bookedSubs = new Set<string>()
  flow.cards.forEach((card, index) => {
    if (card.polish !== polish) return
    const key = card.player?.id ?? `#${index}`
    if (card.onPitch === 'starter') bookedStarters.add(key)
    else if (card.onPitch === 'sub') bookedSubs.add(key)
  })
  return {
    starters: { appearances: FULL_LINEUP, booked: bookedStarters.size, cards: starters.cards, minutes: starters.minutes },
    subs: {
      appearances: flow.subs.filter((sub) => sub.polish === polish && sub.minute !== null).length,
      booked: bookedSubs.size,
      cards: sum(afterEntry.cards) + afterEntry.noMinute,
      minutes: sum(afterEntry.minutes),
    },
  }
}

export function addLineupCards(total: LineupCards, item: LineupCards) {
  for (const key of ['starters', 'subs'] as const) {
    total[key].appearances += item[key].appearances
    total[key].booked += item[key].booked
    total[key].cards += item[key].cards
    total[key].minutes += item[key].minutes
  }
}

// Rekordy meczów (Kartki → Rekordy) — jak Gole → Rekordy: `value` do porównania (więcej = lepszy rekord; najszybsza
// kartka — minuta ze znakiem minus), `text` — wartość, `detail` — dopisek; null — mecz bez tej wartości.
export type CardRecordKey =
  | 'total' | 'poland' | 'rival' | 'reds' | 'redsPoland' | 'fastestPoland' | 'fastestSub' | 'fastestRedPoland'
  | 'fastestRedRival' | 'longestShort' | 'longestAdvantage'

const CARD_KIND_WORDS: Record<FlowCard['kind'], string> = { yellow: 'żółta', second: 'druga żółta', red: 'czerwona' }

function cardAuthor(card: FlowCard): string {
  return `${card.player ? shortDisplayName(card.player) : 'zawodnik nieznany'} (${CARD_KIND_WORDS[card.kind]})`
}

const minuteKey = (card: FlowCard) => (card.minute ?? 0) * 100 + card.extra

function earliestCard(flow: MatchFlow, test: (card: FlowCard) => boolean): FlowCard | null {
  let best: FlowCard | null = null
  for (const card of flow.cards) {
    if (card.minute === null || !test(card)) continue
    if (!best || minuteKey(card) < minuteKey(best)) best = card
  }
  return best
}

function tallyText(tally: CardTally): string {
  return `żółte ${tally.yellows}, czerwone ${tally.reds}`
}

export function cardRecordValue(key: CardRecordKey, flow: MatchFlow): RecordValue | null {
  const cards = matchCards(flow)
  switch (key) {
    case 'total':
      return cards.total ? { value: cards.total, text: String(cards.total), detail: `Polska ${cards.poland.cards}, rywal ${cards.rival.cards}` } : null
    case 'poland':
      return cards.poland.cards ? { value: cards.poland.cards, text: String(cards.poland.cards), detail: tallyText(cards.poland) } : null
    case 'rival':
      return cards.rival.cards ? { value: cards.rival.cards, text: String(cards.rival.cards), detail: tallyText(cards.rival) } : null
    case 'reds': {
      const reds = cards.poland.reds + cards.rival.reds
      return reds ? { value: reds * 100 + cards.total, text: String(reds), detail: `Polska ${cards.poland.reds}, rywal ${cards.rival.reds}` } : null
    }
    case 'redsPoland': {
      // Czerwone Polaków (prośba użytkownika 2026-12-16); przy tej samej liczbie — więcej kartek Polski. Dopisek — ukarani.
      const reds = cards.poland.reds
      if (!reds) return null
      const names = flow.cards.filter((card) => card.polish && isRedCard(card)).map((card) => (card.player ? shortDisplayName(card.player) : 'zawodnik nieznany'))
      return { value: reds * 100 + cards.poland.cards, text: String(reds), detail: names.join(', ') }
    }
    case 'fastestSub': {
      // Zmiennik Polski — najmniej minut od wejścia do kartki (prośba użytkownika 2026-12-16).
      let best: SubstituteCard | null = null
      for (const item of substituteCards(flow)) {
        if (item.card.polish && (!best || item.after < best.after)) best = item
      }
      if (!best || best.card.entered === null) return null
      return {
        value: -best.after,
        text: `${best.after} min`,
        detail: `${cardAuthor(best.card)} — wszedł ${formatEntryMinute(best.card)}, kartka ${formatGoalMinute(best.card)}`,
      }
    }
    case 'fastestPoland':
    case 'fastestRedPoland':
    case 'fastestRedRival': {
      const polish = key !== 'fastestRedRival'
      const card = earliestCard(flow, (item) => item.polish === polish && (key === 'fastestPoland' || isRedCard(item)))
      return card ? { value: -minuteKey(card), text: formatGoalMinute(card), detail: cardAuthor(card) } : null
    }
    case 'longestShort':
    case 'longestAdvantage': {
      const strength = matchStrength(flow)
      const period = strength ? (key === 'longestShort' ? strength.short : strength.advantage) : null
      if (!strength || !period || period.minutes <= 0) return null
      const first = key === 'longestShort' ? strength.shortStart : strength.advantageStart
      const goals = period.scored + period.conceded > 0 ? ` · gole ${period.scored}:${period.conceded}` : ''
      return {
        value: period.minutes,
        text: `${period.minutes} min`,
        detail: first ? `${cardAuthor(first.card)} ${formatGoalMinute(first.card)}${goals}` : null,
      }
    }
  }
}
