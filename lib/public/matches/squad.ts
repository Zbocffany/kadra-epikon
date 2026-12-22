// Mecze → Skład (2026-12-22, propozycja zaakceptowana przez użytkownika): skład Polski w meczu — formacja, zmiany w meczu
// (Polska z nazwiskami, rywal — liczba i minuty), rotacja składu z meczu na mecz, debiutanci i zawodnicy użyci w meczu.
// Liczone w przeglądarce ze zbioru „podsumowanie meczu” w formacie 5 (migracja 100): wyjściowy skład Polski z pozycjami
// i opaską oraz nazwiska przy zmianach Polski (lib/public/matches/summary.ts → MatchFlow).
//
// Zasady (decyzje użytkownika 2026-12-22):
// - Rotacja składu = ilu zawodników 1. składu nie zaczynało poprzedniego meczu (oba mecze z pełną jedenastką). Poprzedni
//   mecz — w łańcuchu wyznaczonym przez filtry rodzaju meczu (Rozgrywki, Etap): przy „O stawkę” mecz porównujemy
//   z poprzednim meczem o stawkę (towarzyskie pomiędzy się nie liczą — „trzon składu krystalizuje się w meczach
//   o stawkę”). Pozostałe filtry (lata, miejsce, rywal, konfederacja) i szukaj tylko ukrywają wiersze — nie zmieniają,
//   z czym mecz jest porównywany (`rotationMap` dostaje łańcuch od wywołującego). Ta sama zasada u Trenerów (tam
//   dodatkowo w obrębie kadencji).
// - Debiutant = pierwszy mecz na boisku (1. skład albo wejście z ławki) ze wszystkich meczów liczonych do statystyk, bez
//   filtrów — jak Piłkarze → Debiuty.
// - Formacja = obrońcy-pomocnicy-napastnicy 1. składu (4 linie: 4-2-3-1 to 4-5-1) — tylko przy 11 zawodnikach, jednym
//   bramkarzu i znanych pozycjach (jak Jedenastka, lib/public/players/bestEleven.ts).
// - Zmiany w przerwie = zmiany zapisane w 46. minucie (bez doliczonego czasu).
// - Doświadczenie 1. składu (prośba użytkownika 2026-12-22) = suma występów w reprezentacji zawodników 1. składu przed
//   meczem (występ = mecz na boisku: 1. skład albo wejście z ławki), ze wszystkich meczów liczonych do statystyk, bez
//   filtrów — jak debiutanci; tylko mecze z pełną jedenastką. Obok — doświadczenie zmienników (wchodzących z ławki)
//   i przedziały po 100 występów (widok Wg doświadczenia).
// - Zmiana bramkarza (prośba użytkownika 2026-12-22) = zmiana Polski, w której zszedł bramkarz 1. składu albo wszedł
//   bramkarz — zawodnik, który w innym meczu zaczynał w bramce (bramkarz z ławki po czerwonej kartce wchodzi za gracza
//   z pola, np. P. Tytoń za R. Rybusa na ME 2012).

import type { PublicMatch } from '@/lib/public/matches/catalog'
import type { FlowSub, MatchFlow } from '@/lib/public/matches/results'
import type { RecordValue } from '@/lib/public/matches/goals'
import { formatGoalMinute, type SummaryLineupPlayer, type SummaryPerson } from '@/lib/public/matches/summary'
import type { PlayerPosition } from '@/lib/public/players/players'
import { comparePeopleByName, shortDisplayName } from '@/lib/public/people'

export const FULL_XI = 11

export function hasFullLineup(flow: MatchFlow): boolean {
  return flow.lineup.length === FULL_XI
}

// ---------------------------------------------------------------------------
// Formacja i linie
// ---------------------------------------------------------------------------

// „4-4-2”; null — skład niepełny, bez jednego bramkarza albo z zawodnikiem bez pozycji.
export function formationOf(lineup: readonly SummaryLineupPlayer[]): string | null {
  if (lineup.length !== FULL_XI) return null
  const counts: Record<PlayerPosition, number> = { GK: 0, DEF: 0, MID: 0, ATT: 0 }
  for (const player of lineup) {
    if (!player.position) return null
    counts[player.position] += 1
  }
  if (counts.GK !== 1 || counts.DEF + counts.MID + counts.ATT !== FULL_XI - 1) return null
  return `${counts.DEF}-${counts.MID}-${counts.ATT}`
}

export const LINE_ORDER: readonly (PlayerPosition | null)[] = ['GK', 'DEF', 'MID', 'ATT', null]
export type LineupLine = { position: PlayerPosition | null; players: SummaryLineupPlayer[] }

// Linie 1. składu (bramkarz, obrońcy, pomocnicy, napastnicy, bez pozycji) — tylko niepuste; w linii po nazwisku.
export function lineupLines(lineup: readonly SummaryLineupPlayer[]): LineupLine[] {
  return LINE_ORDER.map((position) => ({
    position,
    players: lineup.filter((player) => player.position === position).sort((a, b) => comparePeopleByName(a.person, b.person)),
  })).filter((line) => line.players.length > 0)
}

export function captainOf(lineup: readonly SummaryLineupPlayer[]): SummaryPerson | null {
  return lineup.find((player) => player.captain)?.person ?? null
}

// ---------------------------------------------------------------------------
// Zmiany
// ---------------------------------------------------------------------------

export function polandSubs(flow: MatchFlow): FlowSub[] {
  return flow.subs.filter((sub) => sub.polish)
}

export function rivalSubs(flow: MatchFlow): FlowSub[] {
  return flow.subs.filter((sub) => !sub.polish)
}

export const HALFTIME_MINUTE = 46

export function isHalftimeSub(sub: { minute: number | null; extra: number }): boolean {
  return sub.minute === HALFTIME_MINUTE && sub.extra === 0
}

// Przedziały minut zmian: jak w Golach i Kartkach (po 15 minut, doliczony czas w ostatnim przedziale połowy, dogrywka
// osobno), a przerwa (46. minuta) — osobny przedział między połowami.
export type SubBucket = { key: string; label: string; title: string; order: number }
export const SUB_BUCKETS: readonly SubBucket[] = [
  { key: '1-15', label: '1–15', title: 'Od 1. do 15. minuty', order: 1 },
  { key: '16-30', label: '16–30', title: 'Od 16. do 30. minuty', order: 2 },
  { key: '31-45', label: '31–45+', title: 'Od 31. minuty do końca 1. połowy (z doliczonym czasem)', order: 3 },
  { key: 'ht', label: 'Przerwa', title: 'W przerwie — zmiany zapisane w 46. minucie', order: 4 },
  { key: '47-60', label: '47–60', title: 'Od 47. do 60. minuty', order: 5 },
  { key: '61-75', label: '61–75', title: 'Od 61. do 75. minuty', order: 6 },
  { key: '76-90', label: '76–90+', title: 'Od 76. minuty do końca 2. połowy (z doliczonym czasem)', order: 7 },
  { key: 'et', label: 'Dogrywka', title: 'Dogrywka (od 91. minuty, także w przerwie przed dogrywką)', order: 8 },
]

// Przedział zmiany; null — zmiana bez minuty w danych.
export function subBucketOf(sub: { minute: number | null; extra: number }): SubBucket | null {
  const minute = sub.minute
  if (minute === null) return null
  if (minute <= 15) return SUB_BUCKETS[0]
  if (minute <= 30) return SUB_BUCKETS[1]
  if (minute <= 45) return SUB_BUCKETS[2]
  if (isHalftimeSub(sub)) return SUB_BUCKETS[3]
  if (minute <= 60) return SUB_BUCKETS[4]
  if (minute <= 75) return SUB_BUCKETS[5]
  if (minute <= 90) return SUB_BUCKETS[6]
  return SUB_BUCKETS[7]
}

// Pierwsza zmiana Polski w meczu (najwcześniejsza z minutą; kolejność zmian w zbiorze — po minucie).
export function firstPolandSub(flow: MatchFlow): FlowSub | null {
  let best: FlowSub | null = null
  for (const sub of flow.subs) {
    if (!sub.polish || sub.minute === null) continue
    if (!best || sub.minute * 100 + sub.extra < (best.minute ?? 0) * 100 + best.extra) best = sub
  }
  return best
}

const nameOf = (person: SummaryPerson | null, unknown: string) => (person ? shortDisplayName(person) : unknown)

// „60' wszedł A. Nowak, zszedł B. Kowalski” (dymki); bez nazwisk w danych — „zawodnik nieznany”.
export function subLine(sub: FlowSub): string {
  const minute = sub.minute !== null ? `${formatGoalMinute(sub)} ` : ''
  if (!sub.polish) return `${minute}zmiana rywala`
  return `${minute}wszedł ${nameOf(sub.on, 'zawodnik nieznany')}, zszedł ${nameOf(sub.off, 'zawodnik nieznany')}`
}

// Polacy, którzy zagrali w meczu: 1. skład i wchodzący z ławki (bez powtórzeń).
export function playersUsed(flow: MatchFlow): SummaryPerson[] {
  const seen = new Map<string, SummaryPerson>()
  for (const player of flow.lineup) seen.set(player.person.id, player.person)
  for (const sub of flow.subs) {
    if (sub.polish && sub.on && !seen.has(sub.on.id)) seen.set(sub.on.id, sub.on)
  }
  return [...seen.values()]
}

// ---------------------------------------------------------------------------
// Debiutanci
// ---------------------------------------------------------------------------

// `start` — debiut w 1. składzie; inaczej wejście z ławki w minucie `minute` (null — bez minuty w danych).
export type DebutEntry = { person: SummaryPerson; start: boolean; minute: number | null; extra: number }

const chronological = (a: PublicMatch, b: PublicMatch) => (a.date !== b.date ? (a.date < b.date ? -1 : 1) : a.idx - b.idx)

// Debiutanci każdego meczu: pierwszy mecz na boisku ze wszystkich meczów z przebiegiem (bez filtrów). W meczu — najpierw
// 1. skład (po nazwisku), potem wchodzący w kolejności zmian.
export function debutMap(matches: readonly PublicMatch[], flows: ReadonlyMap<number, MatchFlow>): Map<number, DebutEntry[]> {
  const seen = new Set<string>()
  const result = new Map<number, DebutEntry[]>()
  const ordered = matches.filter((match) => flows.has(match.idx)).sort(chronological)
  for (const match of ordered) {
    const flow = flows.get(match.idx)
    if (!flow) continue
    const list: DebutEntry[] = []
    const starters = [...flow.lineup].sort((a, b) => comparePeopleByName(a.person, b.person))
    for (const player of starters) {
      if (seen.has(player.person.id)) continue
      seen.add(player.person.id)
      list.push({ person: player.person, start: true, minute: null, extra: 0 })
    }
    for (const sub of flow.subs) {
      if (!sub.polish || !sub.on || seen.has(sub.on.id)) continue
      seen.add(sub.on.id)
      list.push({ person: sub.on, start: false, minute: sub.minute, extra: sub.extra })
    }
    if (list.length > 0) result.set(match.idx, list)
  }
  return result
}

// ---------------------------------------------------------------------------
// Doświadczenie 1. składu
// ---------------------------------------------------------------------------

// `caps` — występy w reprezentacji przed meczem (debiutant — 0); zawodnicy od najwięcej występów, przy równych po nazwisku.
export type ExperiencePlayer = { person: SummaryPerson; caps: number }
// `bench` — zmiennicy Polski (weszli z ławki, spoza 1. składu): razem występów przed meczem i ilu ich było (wykres
// „1. skład i zmiennicy” Wg lat / Wg dekad — na zawodnika; prośba użytkownika 2026-12-22).
export type Experience = { total: number; players: ExperiencePlayer[]; bench: { caps: number; players: number } }

// Doświadczenie 1. składu każdego meczu z pełną jedenastką: kolejność meczów jak u debiutantów (data, potem numer meczu),
// występ liczy się po meczu — także zawodnikom spoza listy wyjściowej, którzy weszli z ławki.
export function experienceMap(matches: readonly PublicMatch[], flows: ReadonlyMap<number, MatchFlow>): Map<number, Experience> {
  const caps = new Map<string, number>()
  const result = new Map<number, Experience>()
  const ordered = matches.filter((match) => flows.has(match.idx)).sort(chronological)
  for (const match of ordered) {
    const flow = flows.get(match.idx)
    if (!flow) continue
    if (hasFullLineup(flow)) {
      const players = flow.lineup
        .map((player) => ({ person: player.person, caps: caps.get(player.person.id) ?? 0 }))
        .sort((a, b) => b.caps - a.caps || comparePeopleByName(a.person, b.person))
      const starters = new Set(players.map((player) => player.person.id))
      const bench = new Set<string>()
      let benchCaps = 0
      for (const sub of polandSubs(flow)) {
        if (!sub.on || starters.has(sub.on.id) || bench.has(sub.on.id)) continue
        bench.add(sub.on.id)
        benchCaps += caps.get(sub.on.id) ?? 0
      }
      result.set(match.idx, { total: players.reduce((sum, player) => sum + player.caps, 0), players, bench: { caps: benchCaps, players: bench.size } })
    }
    for (const person of playersUsed(flow)) caps.set(person.id, (caps.get(person.id) ?? 0) + 1)
  }
  return result
}

// Średnio na zawodnika 1. składu, z jednym miejscem po przecinku („37,5”).
export function experiencePerPlayer(total: number): string {
  return (total / FULL_XI).toFixed(1).replace('.', ',')
}

// Przedziały doświadczenia — widok Wg doświadczenia (prośba użytkownika 2026-12-22): średnio na zawodnika 1. składu
// co 10 występów („poniżej 10”, „10–19”, …), od 50 — jeden przedział (rekord to 60,2). Najpierw były po 100 występów
// razem — użytkownik wolał średnią na piłkarza (ten sam dzień). Przedział z liczb całkowitych: 10–19 = razem 110–219
// (średnio od 10,0 do 19,9). `order` — miejsce na liście (od najmniej ogranych).
export type ExperienceBucket = { key: string; order: number; from: number; to: number | null; label: string; short: string; title: string }

const EXPERIENCE_STEP = 10
const EXPERIENCE_LAST_FROM = 50

export const EXPERIENCE_BUCKETS: readonly ExperienceBucket[] = Array.from({ length: EXPERIENCE_LAST_FROM / EXPERIENCE_STEP + 1 }, (_, order) => {
  const from = order * EXPERIENCE_STEP
  const to = from >= EXPERIENCE_LAST_FROM ? null : from + EXPERIENCE_STEP - 1
  const label = from === 0 ? `poniżej ${EXPERIENCE_STEP}` : to === null ? `${from} i więcej` : `${from}–${to}`
  const totals = from === 0
    ? `do ${EXPERIENCE_STEP * FULL_XI - 1}`
    : to === null ? `od ${from * FULL_XI}` : `${from * FULL_XI}–${(to + 1) * FULL_XI - 1}`
  return {
    key: String(from),
    order,
    from,
    to,
    label,
    short: from === 0 ? `<${EXPERIENCE_STEP}` : to === null ? `${from}+` : label,
    title: `Zawodnicy 1. składu mieli przed meczem średnio ${label} występów w reprezentacji (razem ${totals})`,
  }
})

// Przedział meczu z sumy występów 1. składu (`Experience.total`).
export function experienceBucketOf(total: number): ExperienceBucket {
  const order = Math.floor(total / (EXPERIENCE_STEP * FULL_XI))
  return EXPERIENCE_BUCKETS[Math.min(EXPERIENCE_BUCKETS.length - 1, Math.max(0, order))]
}

// „R. Lewandowski 158, W. Szczęsny 84, …” (dymki).
export function experienceLine(experience: Experience): string {
  return experience.players.map((player) => `${shortDisplayName(player.person)} ${player.caps}`).join(', ')
}

// ---------------------------------------------------------------------------
// Zmiana bramkarza
// ---------------------------------------------------------------------------

// Bramkarze: zawodnicy, którzy w którymkolwiek meczu zaczynali w bramce (pozycja w 1. składzie).
export function keeperIds(flows: ReadonlyMap<number, MatchFlow>): Set<string> {
  const ids = new Set<string>()
  for (const flow of flows.values()) {
    for (const player of flow.lineup) if (player.position === 'GK') ids.add(player.person.id)
  }
  return ids
}

// Zmiany bramkarza Polski w meczu: zszedł bramkarz 1. składu albo wszedł bramkarz (`keepers`).
export function keeperSubs(flow: MatchFlow, keepers: ReadonlySet<string>): FlowSub[] {
  const starter = flow.lineup.find((player) => player.position === 'GK')?.person.id ?? null
  return polandSubs(flow).filter((sub) => (sub.off !== null && sub.off.id === starter) || (sub.on !== null && keepers.has(sub.on.id)))
}

export function debutLine(debut: DebutEntry): string {
  const name = shortDisplayName(debut.person)
  if (debut.start) return `${name} (1. skład)`
  return debut.minute !== null ? `${name} (wszedł ${formatGoalMinute(debut)})` : `${name} (z ławki)`
}

// ---------------------------------------------------------------------------
// Rotacja składu
// ---------------------------------------------------------------------------

// Względem poprzedniego meczu łańcucha: nowi w 1. składzie i ci, którzy z niego wypadli (po nazwisku); `newCoach` —
// inny trener Polski niż w poprzednim meczu.
export type Rotation = { previous: PublicMatch; count: number; newcomers: SummaryPerson[]; dropped: SummaryPerson[]; newCoach: boolean }

// `chain` — mecze łańcucha (filtry rodzaju meczu, bez walkowerów), w dowolnej kolejności; para liczy się, gdy oba mecze
// mają pełną jedenastkę w danych (inaczej mecz bez rotacji, a następny porównuje się z nim — też bez rotacji).
// Nowy trener — tylko gdy obaj są znani i się różnią (mecz bez wpisanego trenera to brak danych, nie zmiana trenera).
function newCoachBetween(previous: PublicMatch, match: PublicMatch): boolean {
  return previous.polandCoach !== null && match.polandCoach !== null && previous.polandCoach !== match.polandCoach
}

export function rotationMap(chain: readonly PublicMatch[], flows: ReadonlyMap<number, MatchFlow>): Map<number, Rotation> {
  const result = new Map<number, Rotation>()
  const ordered = chain.filter((match) => flows.has(match.idx)).sort(chronological)
  for (let index = 1; index < ordered.length; index += 1) {
    const previous = ordered[index - 1]
    const match = ordered[index]
    const before = flows.get(previous.idx)
    const now = flows.get(match.idx)
    if (!before || !now || !hasFullLineup(before) || !hasFullLineup(now)) continue
    const beforeIds = new Set(before.lineup.map((player) => player.person.id))
    const nowIds = new Set(now.lineup.map((player) => player.person.id))
    const newcomers = now.lineup.filter((player) => !beforeIds.has(player.person.id)).map((player) => player.person).sort(comparePeopleByName)
    const dropped = before.lineup.filter((player) => !nowIds.has(player.person.id)).map((player) => player.person).sort(comparePeopleByName)
    result.set(match.idx, { previous, count: newcomers.length, newcomers, dropped, newCoach: newCoachBetween(previous, match) })
  }
  return result
}

// ---------------------------------------------------------------------------
// Skład meczu
// ---------------------------------------------------------------------------

export type MatchSquad = {
  full: boolean
  formation: string | null
  captain: SummaryPerson | null
  poland: FlowSub[]
  rival: FlowSub[]
  // Zmiany Polski w przerwie (46. minuta).
  halftime: number
  // Polacy, którzy zagrali (1. skład i wchodzący).
  players: number
  debutants: DebutEntry[]
  rotation: Rotation | null
  // Doświadczenie 1. składu (null — skład niepełny); zmiany bramkarza Polski.
  experience: Experience | null
  keeperSubs: FlowSub[]
}

export type MatchSquadExtras = { experience?: Experience | null; keepers?: ReadonlySet<string> }

export function matchSquad(flow: MatchFlow, debutants: readonly DebutEntry[] | undefined, rotation: Rotation | null, extras: MatchSquadExtras = {}): MatchSquad {
  const poland = polandSubs(flow)
  return {
    full: hasFullLineup(flow),
    formation: formationOf(flow.lineup),
    captain: captainOf(flow.lineup),
    poland,
    rival: rivalSubs(flow),
    halftime: poland.filter(isHalftimeSub).length,
    players: playersUsed(flow).length,
    debutants: debutants ? [...debutants] : [],
    rotation,
    experience: extras.experience ?? null,
    keeperSubs: keeperSubs(flow, extras.keepers ?? new Set()),
  }
}

// Serie meczów tym samym składem (Rekordy, prośba użytkownika 2026-12-22): kolejne mecze listy (chronologicznie), w których
// 1. skład był ten sam co w poprzednim meczu listy — rotacja 0 względem właśnie tego meczu (mecz ukryty filtrem lat albo
// szukaj przerywa serię). Zwraca serie co najmniej dwóch meczów, każda od najstarszego.
export function sameLineupRuns<T>(items: readonly T[], matchOf: (item: T) => PublicMatch, rotationOf: (item: T) => Rotation | null): T[][] {
  const ordered = [...items].sort((a, b) => chronological(matchOf(a), matchOf(b)))
  const runs: T[][] = []
  let run: T[] = []
  for (const item of ordered) {
    const rotation = rotationOf(item)
    const previous = run[run.length - 1]
    if (previous !== undefined && rotation && rotation.count === 0 && rotation.previous.idx === matchOf(previous).idx) {
      run.push(item)
      continue
    }
    if (run.length > 1) runs.push(run)
    run = [item]
  }
  if (run.length > 1) runs.push(run)
  return runs
}

// ---------------------------------------------------------------------------
// Rekordy
// ---------------------------------------------------------------------------

export type SquadRecordKey =
  | 'subsTotal' | 'subsPoland' | 'subsRival' | 'fewestPoland' | 'halftime' | 'earliest' | 'keeper' | 'rotationMax' | 'rotationMin'
  | 'experienceMax' | 'experienceMin' | 'debutants'

const listNames = (people: readonly SummaryPerson[], max = 3) =>
  `${people.slice(0, max).map((person) => shortDisplayName(person)).join(', ')}${people.length > max ? ` i jeszcze ${people.length - max}` : ''}`

// Wartość rekordu meczu (większa = lepsza; „najmniej” i „najwcześniej” — wartość ujemna); null — mecz się nie liczy.
export function squadRecordValue(key: SquadRecordKey, squad: MatchSquad): RecordValue | null {
  switch (key) {
    case 'subsTotal': {
      const total = squad.poland.length + squad.rival.length
      return total ? { value: total, text: String(total), detail: `Polska ${squad.poland.length}, rywal ${squad.rival.length}` } : null
    }
    case 'subsPoland':
      return squad.poland.length ? { value: squad.poland.length, text: String(squad.poland.length), detail: null } : null
    case 'subsRival':
      return squad.rival.length ? { value: squad.rival.length, text: String(squad.rival.length), detail: null } : null
    case 'fewestPoland':
      // Tylko mecze z pełnym składem w danych (bez składu nie wiadomo, czy zmian nie było).
      return squad.full ? { value: -squad.poland.length, text: String(squad.poland.length), detail: null } : null
    case 'halftime':
      return squad.halftime ? { value: squad.halftime, text: String(squad.halftime), detail: listNames(squad.poland.filter(isHalftimeSub).flatMap((sub) => (sub.on ? [sub.on] : []))) } : null
    case 'earliest': {
      let first: FlowSub | null = null
      for (const sub of squad.poland) {
        if (sub.minute !== null && (!first || sub.minute * 100 + sub.extra < (first.minute ?? 0) * 100 + first.extra)) first = sub
      }
      if (!first || first.minute === null) return null
      return { value: -(first.minute * 100 + first.extra), text: formatGoalMinute(first), detail: `wszedł ${nameOf(first.on, 'zawodnik nieznany')}, zszedł ${nameOf(first.off, 'zawodnik nieznany')}` }
    }
    case 'keeper': {
      // Wiersze rozwinięcia rekordu „Zmiana bramkarza” (wiersz rekordu to liczba meczów — MatchSquadTab): minuta pierwszej
      // takiej zmiany, kto wszedł i kto zszedł.
      const first = squad.keeperSubs[0]
      if (!first) return null
      const more = squad.keeperSubs.length > 1 ? `; jeszcze ${squad.keeperSubs.length - 1}` : ''
      return { value: squad.keeperSubs.length, text: first.minute !== null ? formatGoalMinute(first) : '–', detail: `wszedł ${nameOf(first.on, 'zawodnik nieznany')}, zszedł ${nameOf(first.off, 'zawodnik nieznany')}${more}` }
    }
    case 'experienceMax':
    case 'experienceMin': {
      const experience = squad.experience
      if (!experience) return null
      const top = experience.players[0]
      // Sami debiutanci (pierwszy mecz w historii) — bez „najwięcej … (0)”.
      const detail = top.caps === 0
        ? 'cały 1. skład w debiucie'
        : `śr. ${experiencePerPlayer(experience.total)} na zawodnika; najwięcej ${shortDisplayName(top.person)} (${top.caps})`
      return { value: key === 'experienceMax' ? experience.total : -experience.total, text: String(experience.total), detail }
    }
    case 'rotationMax':
    case 'rotationMin': {
      const rotation = squad.rotation
      if (!rotation) return null
      const detail = `względem meczu ${rotation.previous.homeTeamName} – ${rotation.previous.awayTeamName}${rotation.newCoach ? ' (nowy trener)' : ''}`
      return { value: key === 'rotationMax' ? rotation.count : -rotation.count, text: String(rotation.count), detail }
    }
    case 'debutants':
      return squad.debutants.length ? { value: squad.debutants.length, text: String(squad.debutants.length), detail: listNames(squad.debutants.map((debut) => debut.person)) } : null
  }
}
