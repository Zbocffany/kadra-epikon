// Piłkarze → Rywale → Ogólne → „Urodzeni w Polsce” (2026-12-21): rywale Polski urodzeni w Polsce.
//
// Urodzony w Polsce (decyzja użytkownika 2026-12-21) = w Polsce w dniu urodzenia ALBO w mieście, które dziś leży
// w Polsce. Oba kraje są w krotce osoby (zbiór piłkarzy, migracja 092): kraj z dnia urodzenia (historia miasta)
// i dzisiejszy. Przykłady: Klose (Opole 1978), Niemiec z Wrocławia 1930 („Wrocław, Niemcy (dziś Polska)”),
// zawodnik ZSRR ze Lwowa 1930 („Lwów, Polska (dziś Ukraina)”).
// Miasto urodzenia — ze zbioru „player-birthplaces” (od migracji 097 także dla tych rywali).

import type { PublicPersonBase } from '@/lib/public/people'
import type { BirthCity } from '@/lib/public/venues/birthplaces'

const POLAND = 'Polska'

type BirthCountries = Pick<PublicPersonBase, 'birth_country_name' | 'birth_country_current_name'>

export function isBornInPoland(person: BirthCountries): boolean {
  return person.birth_country_name === POLAND || person.birth_country_current_name === POLAND
}

// Miejsce urodzenia jak w całym serwisie: miasto i kraj z dnia urodzenia, z dopiskiem dzisiejszego, gdy inny
// („Weissensee, NRD (dziś Niemcy)”). W tym widoku „Polska” z dnia urodzenia i dziś jest oczywista — samo miasto.
// Bez miasta — sam kraj; bez miasta i kraju — null.
export function birthPlaceLabel(person: BirthCountries, city: Pick<BirthCity, 'name'> | null | undefined): string | null {
  const atBirth = person.birth_country_name
  const today = person.birth_country_current_name
  const onlyPoland = (atBirth ?? POLAND) === POLAND && (today ?? POLAND) === POLAND
  const country = onlyPoland && city
    ? null
    : atBirth && today && atBirth !== today ? `${atBirth} (dziś ${today})` : atBirth ?? today
  return [city?.name ?? null, country].filter(Boolean).join(', ') || null
}
