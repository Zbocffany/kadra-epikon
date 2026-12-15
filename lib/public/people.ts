// Osoby w publicznych zbiorach danych: wspólny zwarty format krotki i jego dekodowanie.
// Bez zależności serwerowych i adminowych — działa tak samo na serwerze i w przeglądarce.

export type PublicPersonRole = 'PLAYER' | 'COACH' | 'REFEREE'

// [id, first_name, last_name, nickname, birth_date, death_date,
//  birthCountryIdx, birthCountryCurrentIdx, representedIdx[], coachedIdx[], rolesBits, contextBits]
// contextBits interpretuje zbiór (np. piłkarze: 1 = reprezentant Polski, 2 = grał przeciw Polsce, 4 = aktywny).
export type PublicPersonTuple = [
  string,
  string | null,
  string | null,
  string | null,
  string | null,
  string | null,
  number | null,
  number | null,
  number[],
  number[],
  number,
  number,
]

// [name, fifa_code]
export type PublicCountryTuple = [string, string | null]

export type PublicPersonBase = {
  id: string
  first_name: string | null
  last_name: string | null
  nickname: string | null
  birth_date: string | null
  death_date: string | null
  birth_country_name: string | null
  birth_country_fifa_code: string | null
  birth_country_current_name: string | null
  birth_country_current_fifa_code: string | null
  represented_country_names: string[]
  represented_country_fifa_codes: Array<string | null>
  coached_country_names: string[]
  coached_country_fifa_codes: Array<string | null>
  roles: PublicPersonRole[]
}

const ROLE_BITS: Array<[number, PublicPersonRole]> = [[1, 'PLAYER'], [2, 'COACH'], [4, 'REFEREE']]

// Jak getPersonDisplayName: pseudonim ma pierwszeństwo przed imieniem i nazwiskiem.
export function displayName(person: { first_name: string | null; last_name: string | null; nickname: string | null }): string {
  const fullName = `${person.first_name?.trim() ?? ''} ${person.last_name?.trim() ?? ''}`.trim()
  const nickname = person.nickname?.trim() ?? ''
  return nickname || fullName || '—'
}

// Telefon: inicjał imienia i nazwisko („R. Lewandowski”); pseudonim i osoby bez imienia lub nazwiska — jak displayName.
export function shortDisplayName(person: { first_name: string | null; last_name: string | null; nickname: string | null }): string {
  const first = person.first_name?.trim() ?? ''
  const last = person.last_name?.trim() ?? ''
  if (person.nickname?.trim() || !first || !last) return displayName(person)
  return `${first.charAt(0)}. ${last}`
}

function uniqueSortedByName<T extends { name: string }>(items: T[]): T[] {
  const seen = new Set<string>()
  return items
    .filter((item) => (seen.has(item.name) ? false : (seen.add(item.name), true)))
    .sort((a, b) => POLISH_COLLATOR.compare(a.name, b.name))
}

// Jeden obiekt porównujący zamiast localeCompare(…, 'pl') przy każdym porównaniu (szybciej przy tysiącach osób).
export const POLISH_COLLATOR = new Intl.Collator('pl')

// Alfabetycznie po nazwisku (osoby bez nazwiska — po tym, jak się wyświetlają), potem po całym zapisie — kolejność osób
// ze wspólnym numerem (debiutanci w tej samej minucie, Okrągłe liczby „+X”).
export function comparePeopleByName(
  a: { first_name: string | null; last_name: string | null; nickname: string | null },
  b: { first_name: string | null; last_name: string | null; nickname: string | null },
): number {
  return POLISH_COLLATOR.compare(a.last_name?.trim() || displayName(a), b.last_name?.trim() || displayName(b))
    || POLISH_COLLATOR.compare(displayName(a), displayName(b))
}

export type PersonAge = {
  // Pełne lata i dni od ostatnich urodzin (do wyświetlania).
  years: number
  days: number
  // Wiek w dniach (do sortowania: dwóch 52-latków ustawia się według dni).
  totalDays: number
}

// Wiek w dniu `date` (daty YYYY-MM-DD, liczone w UTC — bez przesunięć strefy czasowej).
export function ageOn(birthDate: string | null, date: string): PersonAge | null {
  if (!birthDate) return null
  const [by, bm, bd] = birthDate.split('-').map(Number)
  const [y, m, d] = date.split('-').map(Number)
  if (!by || !bm || !bd || !y || !m || !d) return null
  let years = y - by
  if (m < bm || (m === bm && d < bd)) years -= 1
  const day = Date.UTC(y, m - 1, d)
  const days = Math.round((day - Date.UTC(by + years, bm - 1, bd)) / 86_400_000)
  const totalDays = Math.round((day - Date.UTC(by, bm - 1, bd)) / 86_400_000)
  return { years, days, totalDays }
}

// Wiek w pełnym zapisie: „52 l. 117 dni” (jak w Debiutach Piłkarzy).
export function formatAge(age: PersonAge): string {
  return `${age.years} l. ${age.days} ${age.days === 1 ? 'dzień' : 'dni'}`
}

export function decodePersonBase(row: PublicPersonTuple, countries: PublicCountryTuple[]): PublicPersonBase {
  const [id, firstName, lastName, nickname, birthDate, deathDate, birthIdx, currentIdx, representedIdx, coachedIdx, rolesBits] = row
  const country = (idx: number | null) => (idx === null ? null : countries[idx] ?? null)
  const toCountries = (indexes: number[]) =>
    uniqueSortedByName(
      indexes
        .map((i) => country(i))
        .filter((c): c is PublicCountryTuple => Boolean(c))
        .map(([name, fifa]) => ({ name, fifa }))
    )
  const represented = toCountries(representedIdx)
  const coached = toCountries(coachedIdx)
  const birth = country(birthIdx)
  const current = country(currentIdx)
  return {
    id,
    first_name: firstName,
    last_name: lastName,
    nickname,
    birth_date: birthDate,
    death_date: deathDate,
    birth_country_name: birth?.[0] ?? null,
    birth_country_fifa_code: birth?.[1] ?? null,
    birth_country_current_name: current?.[0] ?? null,
    birth_country_current_fifa_code: current?.[1] ?? null,
    represented_country_names: represented.map((c) => c.name),
    represented_country_fifa_codes: represented.map((c) => c.fifa),
    coached_country_names: coached.map((c) => c.name),
    coached_country_fifa_codes: coached.map((c) => c.fifa),
    roles: ROLE_BITS.filter(([bit]) => (rolesBits & bit) !== 0).map(([, role]) => role),
  }
}
