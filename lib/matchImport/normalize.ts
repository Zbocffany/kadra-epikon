/**
 * Porównywanie nazw przy imporcie meczu (2026-12-03): osoby, miasta, kluby i stadiony z pliku od ChatGPT
 * dopasowujemy do bazy, w której pisownia bywa różna (np. „Susić” zamiast „Sušić”, „Zavidovici”,
 * „Panczew” wg polskiej Wikipedii i „Pančev” wg źródeł serbskich).
 */

// Litery, których NFD nie rozkłada na literę bazową + znak diakrytyczny.
const SPECIAL_LETTERS: Record<string, string> = {
  ł: 'l',
  đ: 'd',
  ð: 'd',
  ø: 'o',
  ß: 'ss',
  æ: 'ae',
  œ: 'oe',
  ı: 'i',
  þ: 'th',
}

/** Małe litery bez znaków diakrytycznych; inne znaki niż litery i cyfry → spacja. „Łódź-Widzew” → „lodz widzew”. */
export function foldText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[łđðøßæœıþ]/g, (ch) => SPECIAL_LETTERS[ch] ?? ch)
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

// Zamiany transkrypcji (kolejność ma znaczenie: dłuższe najpierw). Cel: ten sam klucz dla
// „Panczew”/„Pančev”, „Błochin”/„Blokhin”, „Stanojkowik”/„Stanojković” (~ 1 litera różnicy).
const PHONETIC_RULES: ReadonlyArray<[RegExp, string]> = [
  [/sch/g, 's'],
  [/sz/g, 's'],
  [/sh/g, 's'],
  [/cz/g, 'c'],
  [/ch/g, 'h'],
  [/kh/g, 'h'],
  [/zh/g, 'z'],
  [/rz/g, 'z'],
  [/ts/g, 'c'],
  [/tz/g, 'c'],
  [/ck/g, 'k'],
  [/ph/g, 'f'],
  [/w/g, 'v'],
  [/[yj]/g, 'i'],
  [/q/g, 'k'],
  [/x/g, 'ks'],
  [/ou/g, 'u'],
  [/(.)\1+/g, '$1'],
]

/** Klucz „brzmieniowy” do porównań transkrypcji (po `foldText`). */
export function phoneticKey(value: string): string {
  let key = foldText(value)
  for (const [pattern, replacement] of PHONETIC_RULES) key = key.replace(pattern, replacement)
  return key
}

/** Odległość edycyjna (liczba wstawień, usunięć i zamian liter). */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const current = [i]
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    previous = current
  }
  return previous[b.length]
}

/** Podobne nazwy: ten sam klucz brzmieniowy albo różnica najwyżej `maxDistance` liter w kluczu. */
export function similarNames(a: string, b: string, maxDistance = 1): boolean {
  const ka = phoneticKey(a)
  const kb = phoneticKey(b)
  if (!ka || !kb) return false
  return ka === kb || levenshtein(ka, kb) <= maxDistance
}

// Konwencja bazy (2026-12-03): nazwy osób, miast, klubów i stadionów tylko polskimi literami —
// polskie znaki zostają, inne tracą znaki diakrytyczne („Sušić” → „Susić”, „Döschner” → „Doschner”).
const POLISH_LETTERS = new Set('ąćęłńóśźżĄĆĘŁŃÓŚŹŻ')
const FOREIGN_LETTERS: Record<string, string> = {
  ß: 'ss', æ: 'ae', Æ: 'Ae', ø: 'o', Ø: 'O', đ: 'd', Đ: 'D', ð: 'd', Ð: 'D', ı: 'i', œ: 'oe', Œ: 'Oe', þ: 'th', Þ: 'Th',
}

/** Tylko polskie litery: polskie znaki bez zmian, pozostałe litery bez znaków diakrytycznych. */
export function toPolishLetters(value: string): string {
  let out = ''
  for (const ch of value.normalize('NFC')) {
    if (POLISH_LETTERS.has(ch)) out += ch
    else if (FOREIGN_LETTERS[ch]) out += FOREIGN_LETTERS[ch]
    else out += ch.normalize('NFD').replace(/\p{Diacritic}/gu, '')
  }
  return out
}

/** Nazwa bez dopisku w nawiasie: „Duszniki (Wielkopolska)” → „Duszniki”. */
export function withoutQualifier(value: string): string {
  return value.replace(/\s*\([^)]*\)\s*$/, '').trim()
}
