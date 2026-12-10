// Nazwy wszystkich krajów z bazy (zbiór `countries`, migracja 087) — mapy Europy i świata pokazują po wskazaniu także
// kraj bez danych („Gwinea · 0 meczów”, decyzja użytkownika 2026-12-10). W bazie są wszystkie kraje z federacją
// piłkarską, także te, z którymi Polska nie grała. Nazwy jak w całym serwisie (np. „USA”), nie z przeglądarki.

export type CountriesDataset = {
  version: number
  // [kod FIFA, nazwa] — kolejność po nazwie.
  countries: Array<[fifa: string, name: string]>
}

// Kod FIFA → nazwa.
export function countryNamesByFifa(dataset: CountriesDataset): Map<string, string> {
  return new Map(dataset.countries.map(([fifa, name]) => [fifa.trim(), name]))
}
