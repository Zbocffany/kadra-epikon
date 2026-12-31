// Panel admina → Kontrole → „Współrzędne miast” (prośba użytkownika 2026-12-30). Dwie listy miast bez współrzędnych
// (migracja 106) — takich miast nie ma na mapach: miasta meczów (mapy miast i stadionów) i miasta urodzenia
// reprezentantów Polski (zawodnik w kadrze meczowej Polski — mapa urodzeń). Szkice PARTIAL pominięte (jak w kontroli
// stadionów). Wiersz prowadzi do strony miasta (przycisk „Pobierz z Wikidata”). Czyste funkcje — serwer i testy.

import { pluralPl } from '@/lib/public/format'

export type CityCoordinatesCheckList = 'matches' | 'births'

export const CITY_COORDINATES_CHECK_LISTS: ReadonlyArray<{ key: CityCoordinatesCheckList; label: string; description: string }> = [
  {
    key: 'matches',
    label: 'Miasta meczów bez współrzędnych',
    description: 'Miasto meczu (także szkicu, bez PARTIAL) — nie ma go na mapach miast i stadionów.',
  },
  {
    key: 'births',
    label: 'Miasta urodzenia reprezentantów Polski bez współrzędnych',
    description: 'Miasto urodzenia zawodnika z kadry meczowej Polski (bez szkiców PARTIAL) — nie ma go na mapie urodzeń.',
  },
]

export type CityCoordinatesCheckRow = { list: CityCoordinatesCheckList; cityId: string; cityName: string; detail: string }

// Mecz w mieście bez współrzędnych (data ISO).
export type CheckMatchCity = { cityId: string; cityName: string; date: string }
// Reprezentant Polski urodzony w mieście bez współrzędnych (jeden wpis na osobę i miasto albo powtórzenia — scalane).
export type CheckBirthCity = { cityId: string; cityName: string; personId: string; personName: string }

const NAMES_SHOWN = 4
const formatDay = (iso: string) => iso.slice(0, 10).split('-').reverse().join('.')

/** Wiersze obu list: miasto raz na listę, najpierw z największą liczbą meczów / osób, potem alfabetycznie. */
export function buildCityCoordinatesCheck(matches: readonly CheckMatchCity[], births: readonly CheckBirthCity[]): CityCoordinatesCheckRow[] {
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'pl')

  const matchCities = new Map<string, { name: string; dates: string[] }>()
  for (const match of matches) {
    const entry = matchCities.get(match.cityId) ?? { name: match.cityName, dates: [] }
    entry.dates.push(match.date)
    matchCities.set(match.cityId, entry)
  }
  const matchRows = [...matchCities.entries()]
    .map(([cityId, { name, dates }]) => ({ cityId, name, count: dates.length, last: dates.sort().at(-1) ?? '' }))
    .sort((a, b) => b.count - a.count || byName(a, b))
    .map(({ cityId, name, count, last }): CityCoordinatesCheckRow => ({
      list: 'matches',
      cityId,
      cityName: name,
      detail: `${count} ${pluralPl(count, 'mecz', 'mecze', 'meczów')}${count > 1 ? `, ostatni ${formatDay(last)}` : ` — ${formatDay(last)}`}`,
    }))

  const birthCities = new Map<string, { name: string; people: Map<string, string> }>()
  for (const birth of births) {
    const entry = birthCities.get(birth.cityId) ?? { name: birth.cityName, people: new Map() }
    entry.people.set(birth.personId, birth.personName)
    birthCities.set(birth.cityId, entry)
  }
  const birthRows = [...birthCities.entries()]
    .map(([cityId, { name, people }]) => ({ cityId, name, people: [...people.values()].sort((a, b) => a.localeCompare(b, 'pl')) }))
    .sort((a, b) => b.people.length - a.people.length || byName(a, b))
    .map(({ cityId, name, people }): CityCoordinatesCheckRow => {
      const rest = people.length - NAMES_SHOWN
      return {
        list: 'births',
        cityId,
        cityName: name,
        detail: `${people.slice(0, NAMES_SHOWN).join(', ')}${rest > 0 ? ` i ${rest} ${pluralPl(rest, 'inny', 'innych', 'innych')}` : ''}`,
      }
    })

  return [...matchRows, ...birthRows]
}
