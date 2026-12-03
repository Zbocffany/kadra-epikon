/**
 * Gotowe historie przynależności miast (2026-12-03).
 *
 * Miasta z historią w bazie mają w większości te same ciągi okresów (np. „Czechosłowacja do 31.12.1992 →
 * Słowacja od 01.01.1993” ma kilkadziesiąt miast). Przy zakładaniu nowego miasta admin wybiera taki ciąg
 * jednym kliknięciem zamiast wpisywać okresy ręcznie (`CityPeriodsBuilder`). Ciągi liczone są na bieżąco
 * z `tbl_City_Country_Periods` — bez osobnej tabeli wzorców, więc nowe historie same trafiają na listę.
 *
 * Funkcja jest czysta (bez dostępu do bazy) — testowana w `cityHistoryPatterns.test.ts`.
 */

export type CityHistoryPeriod = {
  country_id: string
  valid_from: string | null
  valid_to: string | null
}

export type CityHistoryPattern = {
  /** Klucz ciągu: kraje i daty wszystkich okresów (opis okresu nie wchodzi). */
  key: string
  /** Okresy w kolejności chronologicznej. */
  periods: CityHistoryPeriod[]
  /** Kraj okresu otwartego (bez daty „Do”) — dzisiejszy kraj miast z tą historią. */
  currentCountryId: string | null
  cityCount: number
  /** Kilka miast z tą historią (alfabetycznie) — żeby admin rozpoznał ciąg. */
  examples: string[]
}

type PeriodRow = CityHistoryPeriod & { city_id: string }

// Chronologia: okres bez daty „Od” na początku, otwarty (bez „Do”) na końcu.
function compareChronologically(a: CityHistoryPeriod, b: CityHistoryPeriod): number {
  const aFrom = a.valid_from ?? ''
  const bFrom = b.valid_from ?? ''
  if (aFrom !== bFrom) return aFrom < bFrom ? -1 : 1
  const aTo = a.valid_to ?? '9999-12-31'
  const bTo = b.valid_to ?? '9999-12-31'
  return aTo < bTo ? -1 : aTo > bTo ? 1 : 0
}

export function groupCityHistoryPatterns(
  rows: readonly PeriodRow[],
  cityNames: ReadonlyMap<string, string>,
  exampleLimit = 3
): CityHistoryPattern[] {
  const byCity = new Map<string, CityHistoryPeriod[]>()
  for (const row of rows) {
    const list = byCity.get(row.city_id) ?? []
    list.push({ country_id: row.country_id, valid_from: row.valid_from, valid_to: row.valid_to })
    byCity.set(row.city_id, list)
  }

  const patterns = new Map<string, { periods: CityHistoryPeriod[]; cities: string[] }>()
  for (const [cityId, periods] of byCity) {
    const sorted = [...periods].sort(compareChronologically)
    const key = sorted.map((p) => `${p.country_id}:${p.valid_from ?? ''}:${p.valid_to ?? ''}`).join('|')
    const entry = patterns.get(key) ?? { periods: sorted, cities: [] }
    entry.cities.push(cityNames.get(cityId) ?? '')
    patterns.set(key, entry)
  }

  return [...patterns.entries()]
    .map(([key, { periods, cities }]) => {
      const open = periods.find((p) => p.valid_to === null) ?? periods[periods.length - 1]
      return {
        key,
        periods,
        currentCountryId: open?.country_id ?? null,
        cityCount: cities.length,
        examples: cities
          .filter((name) => name !== '')
          .sort((a, b) => a.localeCompare(b, 'pl'))
          .slice(0, exampleLimit),
      }
    })
    .sort((a, b) => b.cityCount - a.cityCount || a.key.localeCompare(b.key))
}
