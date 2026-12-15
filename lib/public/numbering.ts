// Numer kolejnej osoby (zasada serwisu, 2026-12-15): kolejność pierwszego pojawienia się. Osoby, które pojawiły się
// w tym samym momencie, mają ten sam numer, a następna dostaje numer równy swojej pozycji — jak miejsca ex aequo:
// jedenastka z pierwszego meczu ma numer 1, kolejny debiutant — 12. Moment: piłkarz — mecz i minuta wejścia na boisko
// (1. skład razem; patrz lib/public/players/debuts.ts), trener i sędzia — mecz. Używają: Piłkarze → Debiuty, Nr trenera
// Polski i rywala, Nr sędziego, Okrągłe liczby (karta /milestones — tam okrągła liczba w środku remisu wskazuje grupę).

// `firsts` — osoba (klucz) i jej pierwszy moment; `compare` — kolejność momentów, 0 = ten sam moment.
export function numberInOrder<K, M>(firsts: Iterable<readonly [K, M]>, compare: (a: M, b: M) => number): Map<K, number> {
  const ordered = [...firsts].sort((a, b) => compare(a[1], b[1]))
  const numbers = new Map<K, number>()
  let number = 0
  let previous: M | null = null
  for (const [index, [key, moment]] of ordered.entries()) {
    if (previous === null || compare(previous, moment) !== 0) number = index + 1
    previous = moment
    numbers.set(key, number)
  }
  return numbers
}

// Grupy osób o tym samym momencie, w kolejności → numer każdej grupy (pozycja jej pierwszej osoby).
export function numberGroups<T>(groups: Iterable<readonly T[]>): Array<{ number: number; items: readonly T[] }> {
  const numbered: Array<{ number: number; items: readonly T[] }> = []
  let position = 0
  for (const items of groups) {
    if (items.length === 0) continue
    numbered.push({ number: position + 1, items })
    position += items.length
  }
  return numbered
}
