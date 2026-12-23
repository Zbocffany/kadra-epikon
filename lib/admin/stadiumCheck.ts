// Panel admina → Kontrole → „Stadiony” (decyzja użytkownika 2026-12-23, migracja 103). Trzy listy do przejrzenia:
// mecz w innym mieście niż jego stadion (miasto meczu = miasto stadionu), długa nazwa bez krótkiej (ponad 30 znaków —
// stadion albo dawna nazwa) i stadion bez meczów (zwykle zostaje, gdy jest stadionem domowym klubu). Szkice PARTIAL
// pomija (import zapisuje tylko miasto). Czyste funkcje — serwer i testy.

import { pluralPl } from '@/lib/public/format'
import { stadiumNeedsShortName, type StadiumNamePeriod } from '@/lib/stadiums/stadiumName'

const chars = (text: string) => `${text.length} ${pluralPl(text.length, 'znak', 'znaki', 'znaków')}`

export type StadiumCheckList = 'city' | 'short' | 'unused'

export const STADIUM_CHECK_LISTS: ReadonlyArray<{ key: StadiumCheckList; label: string; description: string }> = [
  {
    key: 'city',
    label: 'Mecz w innym mieście niż jego stadion',
    description: 'Miasto meczu powinno być miastem stadionu (Solna, nie Sztokholm). Szkice PARTIAL pominięte.',
  },
  {
    key: 'short',
    label: 'Długa nazwa bez krótkiej',
    description: 'Nazwa (obecna albo dawna) ma ponad 30 znaków, a krótkiej nazwy brak — tabele na telefonie i wykresy pokażą pełną.',
  },
  {
    key: 'unused',
    label: 'Stadion bez meczów',
    description: 'Do usunięcia albo do sprawdzenia — chyba że to stadion domowy klubu.',
  },
]

export type StadiumCheckStadium = {
  id: string
  name: string
  shortName: string | null
  cityId: string | null
  cityName: string | null
  periods: Array<StadiumNamePeriod & { id: string }>
  // Kluby, dla których to stadion domowy.
  clubs: string[]
}

export type StadiumCheckMatch = {
  id: string
  date: string
  editorialStatus: string
  cityId: string | null
  cityName: string | null
  stadiumId: string | null
}

export type StadiumCheckRow = {
  list: StadiumCheckList
  // Id do odnośnika: mecz (lista „city”) albo stadion.
  matchId: string | null
  stadiumId: string
  stadiumName: string
  detail: string
}

export function buildStadiumCheck(stadiums: readonly StadiumCheckStadium[], matches: readonly StadiumCheckMatch[]): StadiumCheckRow[] {
  const rows: StadiumCheckRow[] = []
  const byId = new Map(stadiums.map((stadium) => [stadium.id, stadium]))
  const used = new Set<string>()

  for (const match of [...matches].sort((a, b) => a.date.localeCompare(b.date))) {
    if (!match.stadiumId) continue
    used.add(match.stadiumId)
    const stadium = byId.get(match.stadiumId)
    if (!stadium || match.editorialStatus === 'PARTIAL' || match.cityId === stadium.cityId) continue
    rows.push({
      list: 'city',
      matchId: match.id,
      stadiumId: stadium.id,
      stadiumName: stadium.name,
      detail: `${match.date}: miasto meczu ${match.cityName ?? 'brak'}, stadion w mieście ${stadium.cityName ?? 'brak'}`,
    })
  }

  for (const stadium of stadiums) {
    if (!stadium.shortName && stadiumNeedsShortName(stadium.name)) {
      rows.push({ list: 'short', matchId: null, stadiumId: stadium.id, stadiumName: stadium.name, detail: `obecna nazwa — ${chars(stadium.name)}` })
    }
    for (const period of stadium.periods) {
      if (period.short_name || !stadiumNeedsShortName(period.name)) continue
      rows.push({ list: 'short', matchId: null, stadiumId: stadium.id, stadiumName: stadium.name, detail: `dawna nazwa „${period.name}” — ${chars(period.name)}` })
    }
    if (!used.has(stadium.id)) {
      rows.push({
        list: 'unused',
        matchId: null,
        stadiumId: stadium.id,
        stadiumName: stadium.name,
        detail: stadium.clubs.length > 0 ? `stadion domowy: ${stadium.clubs.join(', ')}` : `${stadium.cityName ?? 'bez miasta'}`,
      })
    }
  }
  return rows
}
