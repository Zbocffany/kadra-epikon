// Numer trenera Polski i chronologia kadencji — liczone z meczów (bez filtrów karty).
//
// Kadencja osoby = kolejne mecze Polski, które prowadziła jako trener (sama albo wspólnie).
//   * Przerywa ją mecz, w którym Polskę prowadził ktoś inny — chyba że tylko w zastępstwie
//     (flaga is_substitute_coach, migracja 066): wtedy kadencja trwa dalej (PZPN: Strejlau 1989–1993,
//     choć 3 mecze w grudniu 1991 poprowadził Ćmikiewicz).
//   * Mecze w zastępstwie tworzą osobny wiersz chronologii („w zastępstwie”) i liczą się do bilansu
//     trenera, który je poprowadził.
//   * Mecz bez wpisanego trenera Polski (luka w danych) nie przerywa niczyjej kadencji.
//
// Numer trenera (2026-12-15, uwaga testerów — Blaut): kolejność pierwszego meczu na ławce Polski, także
// w zastępstwie. Numer opisuje osobę, kadencja — okres: zastępstwo dostaje numer, ale nie jest kadencją i nie
// przerywa kadencji zastępowanego (Blaut — tylko zastępstwo 1985; Ćmikiewicz — zastępstwo 1991, numer od niego,
// i własna kadencja 1993). Osoby, które zaczęły w tym samym meczu (wspólne prowadzenie), mają ten sam numer,
// a następny trener pomija zajęte miejsca (jak ex aequo: 1, 1, 3 — zasada serwisu, lib/public/numbering.ts).
//
// Numer trenera rywala (2026-12-08): kolejność pierwszego meczu przeciw Polsce — osoba raz, niezależnie od
// reprezentacji (Stange: NRD, potem Białoruś); wspólny debiut — wspólny numer, jak wyżej. Zastępstw u rywali
// nie oznaczamy, więc numer ma każdy.
//
// Za kogo było zastępstwo: za trenera, w którego kadencji (od pierwszego do ostatniego meczu) się mieści.
// Zastępstwo poza czyjąkolwiek kadencją (np. przed pierwszym meczem nowego trenera) zostaje bez wskazania.

import { compareRowsChronologically, partnersOf, rowsOfMode, type CoachPartner, type CoachRow, type PublicCoach } from '@/lib/public/coaches/coaches'
import { numberInOrder } from '@/lib/public/numbering'
import { displayName } from '@/lib/public/people'

export type CoachTenure = {
  // Klucz wiersza: osoba + pierwszy mecz.
  key: string
  coach: PublicCoach
  // Mecze kadencji (albo zastępstwa), chronologicznie.
  rows: CoachRow[]
  substitute: boolean
  first: CoachRow
  last: CoachRow
  fromYear: number
  toYear: number
  // Dni od pierwszego do ostatniego meczu, z oboma dniami (kadencja z jednym meczem = 1 dzień).
  days: number
  partners: CoachPartner[]
  // Tylko zastępstwo: kadencja, w której trakcie było (klucz) i zastępowany trener.
  parentKey: string | null
  substituteFor: CoachPartner | null
}

type PolandMatchStaff = { idx: number; own: Set<string>; substitutes: Set<string> }

function polandSequence(coaches: readonly PublicCoach[]): PolandMatchStaff[] {
  const byIdx = new Map<number, PolandMatchStaff & { date: string }>()
  for (const coach of coaches) {
    for (const row of coach.rows) {
      if (!row.isPoland) continue
      let staff = byIdx.get(row.match.idx)
      if (!staff) {
        staff = { idx: row.match.idx, date: row.match.date, own: new Set(), substitutes: new Set() }
        byIdx.set(row.match.idx, staff)
      }
      ;(row.isSubstitute ? staff.substitutes : staff.own).add(coach.id)
    }
  }
  return [...byIdx.values()].sort((a, b) => a.date.localeCompare(b.date) || a.idx - b.idx)
}

function daysBetween(fromDate: string, toDate: string): number {
  const [fy, fm, fd] = fromDate.split('-').map(Number)
  const [ty, tm, td] = toDate.split('-').map(Number)
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000) + 1
}

function makeTenure(coach: PublicCoach, rows: CoachRow[], substitute: boolean): CoachTenure {
  const first = rows[0]
  const last = rows[rows.length - 1]
  return {
    key: `${coach.id}:${first.match.id}`,
    coach,
    rows,
    substitute,
    first,
    last,
    fromYear: first.match.year,
    toYear: last.match.year,
    days: daysBetween(first.match.date, last.match.date),
    partners: partnersOf(rows),
    parentKey: null,
    substituteFor: null,
  }
}

// Zastępstwo mieści się w kadencji innego trenera (od jej pierwszego do ostatniego meczu).
function linkSubstitutes(tenures: CoachTenure[]): void {
  const own = tenures.filter((tenure) => !tenure.substitute)
  for (const tenure of tenures) {
    if (!tenure.substitute) continue
    const parent = own.find((candidate) =>
      candidate.coach.id !== tenure.coach.id
      && compareRowsChronologically(candidate.first, tenure.first) <= 0
      && compareRowsChronologically(candidate.last, tenure.last) >= 0
    )
    if (!parent) continue
    tenure.parentKey = parent.key
    tenure.substituteFor = { id: parent.coach.id, name: displayName(parent.coach) }
  }
}

// Wszystkie kadencje i zastępstwa trenerów Polski, chronologicznie (od najstarszej).
export function buildPolandTenures(coaches: readonly PublicCoach[]): CoachTenure[] {
  const sequence = polandSequence(coaches)
  const tenures: CoachTenure[] = []

  for (const coach of coaches) {
    const rowByIdx = new Map<number, CoachRow>()
    for (const row of coach.rows) if (row.isPoland) rowByIdx.set(row.match.idx, row)
    if (rowByIdx.size === 0) continue

    let own: CoachRow[] = []
    let substitute: CoachRow[] = []
    const closeOwn = () => {
      if (own.length > 0) tenures.push(makeTenure(coach, own, false))
      own = []
    }
    const closeSubstitute = () => {
      if (substitute.length > 0) tenures.push(makeTenure(coach, substitute, true))
      substitute = []
    }

    for (const staff of sequence) {
      const row = rowByIdx.get(staff.idx)
      if (staff.substitutes.has(coach.id) && row) {
        substitute.push(row)
      } else {
        closeSubstitute()
      }

      if (staff.own.has(coach.id) && row) {
        own.push(row)
      } else if (staff.own.size > 0) {
        // Polskę prowadził ktoś inny (nie w zastępstwie) — koniec kadencji.
        closeOwn()
      }
    }
    closeOwn()
    closeSubstitute()
  }

  linkSubstitutes(tenures)
  return tenures.sort((a, b) => compareRowsChronologically(a.first, b.first) || Number(a.substitute) - Number(b.substitute))
}

// Numer trenera Polski (patrz opis na górze pliku): pierwszy mecz — z kadencji albo zastępstwa.
export function numberPolandCoaches(tenures: readonly CoachTenure[]): Map<string, number> {
  const first = new Map<string, CoachRow>()
  for (const tenure of tenures) {
    const current = first.get(tenure.coach.id)
    if (!current || compareRowsChronologically(tenure.first, current) < 0) first.set(tenure.coach.id, tenure.first)
  }
  return numberInOrder(first, compareRowsChronologically)
}

// Trenerzy Polski tylko w zastępstwie (bez własnej kadencji) — przy numerze „Z”.
export function substituteOnlyCoaches(tenures: readonly CoachTenure[]): Set<string> {
  const withOwn = new Set(tenures.filter((tenure) => !tenure.substitute).map((tenure) => tenure.coach.id))
  return new Set(tenures.filter((tenure) => !withOwn.has(tenure.coach.id)).map((tenure) => tenure.coach.id))
}

export function numberRivalCoaches(coaches: readonly PublicCoach[]): Map<string, number> {
  const firstMatch = new Map<string, CoachRow>()
  for (const coach of coaches) {
    const [first] = rowsOfMode(coach, 'rivals')
    if (first) firstMatch.set(coach.id, first)
  }
  return numberInOrder(firstMatch, compareRowsChronologically)
}

// Zastępowany trener dla każdego meczu prowadzonego w zastępstwie (numer meczu z katalogu → trener).
export function substitutedCoachByMatch(tenures: readonly CoachTenure[]): Map<number, CoachPartner> {
  const result = new Map<number, CoachPartner>()
  for (const tenure of tenures) {
    if (!tenure.substituteFor) continue
    for (const row of tenure.rows) result.set(row.match.idx, tenure.substituteFor)
  }
  return result
}
