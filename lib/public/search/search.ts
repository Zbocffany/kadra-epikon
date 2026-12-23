// Wyszukiwarka w górnej belce: indeks nazw (zbiór search-index, migracja 073) i dopasowanie w przeglądarce.
// Dopasowanie: każde wpisane słowo musi być początkiem któregoś słowa jednej z nazw (bez polskich znaków,
// kolejność dowolna: „urban jan” = „jan urban”). Kluby i stadiony szukane także po dawnych nazwach.

import { normalizeText } from '@/lib/public/format'

// Format 2 (migracja 074): wagi także krajów, miast i stadionów — kolejność podpowiedzi od najważniejszych.
export type SearchIndexDataset = {
  version: number
  // [id, nazwa, kod FIFA, waga = mecze publiczne z udziałem kraju]
  countries: Array<[string, string, string | null, number]>
  // [id, imię, nazwisko, pseudonim, rok urodzenia, [kody FIFA], role (1 piłkarz, 2 trener, 4 sędzia), waga]
  people: Array<[string, string | null, string | null, string | null, number | null, string[] | null, number, number]>
  // [id, obecna nazwa, dawne nazwy „|” albo null, miasto, kod FIFA, waga]
  clubs: Array<[string, string, string | null, string | null, string | null, number]>
  // [id, nazwa, kod FIFA, waga = mecze w mieście + urodzeni w nim]
  cities: Array<[string, string, string | null, number]>
  // [id, nazwa, miasto, kod FIFA, waga = mecze na stadionie, dawne nazwy „|” albo null (od formatu 3, migracja 103)]
  stadiums: Array<[string, string, string | null, string | null, number, (string | null)?]>
}

export type SearchKind = 'person' | 'club' | 'country' | 'city' | 'stadium'

export type SearchFlag = { fifa: string | null; name: string }

export type SearchEntry = {
  kind: SearchKind
  id: string
  href: string
  label: string
  flags: SearchFlag[]
  // Rok urodzenia (osoby).
  year: number | null
  // Funkcje osoby: „Piłkarz”, „Trener”, „Sędzia”.
  roles: string[]
  // Dodatkowy opis (miasto klubu / stadionu).
  detail: string | null
  formerNames: string[]
  weight: number
  // Znormalizowane nazwy: [0] = obecna, dalej dawne (kluby, stadiony), u stadionu na końcu nazwa z miastem.
  names: string[]
}

export type SearchHit = SearchEntry & {
  // Dawna nazwa, po której znaleziono klub albo stadion (pokazywana w podpowiedzi).
  matchedFormer: string | null
}

export const SEARCH_KIND_LABELS: Record<SearchKind, string> = {
  person: 'Osoby',
  club: 'Kluby',
  country: 'Kraje',
  city: 'Miasta',
  stadium: 'Stadiony',
}

const KIND_ORDER: readonly SearchKind[] = ['person', 'club', 'country', 'city', 'stadium']
const ROLE_LABELS: Array<[number, string]> = [[1, 'Piłkarz'], [2, 'Trener'], [4, 'Sędzia']]

const decoded = new WeakMap<SearchIndexDataset, SearchEntry[]>()

export function decodeSearchIndex(dataset: SearchIndexDataset): SearchEntry[] {
  const cached = decoded.get(dataset)
  if (cached) return cached

  const countryNameByFifa = new Map<string, string>()
  for (const [, name, fifa] of dataset.countries) if (fifa) countryNameByFifa.set(fifa, name)
  const flag = (fifa: string | null): SearchFlag[] => (fifa ? [{ fifa, name: countryNameByFifa.get(fifa) ?? fifa }] : [])
  const entry = (partial: Omit<SearchEntry, 'names' | 'formerNames' | 'year' | 'roles' | 'detail' | 'weight'> & Partial<SearchEntry>): SearchEntry => ({
    year: null,
    roles: [],
    detail: null,
    formerNames: [],
    weight: 0,
    names: [normalizeText(partial.label), ...(partial.formerNames ?? []).map(normalizeText)],
    ...partial,
  })

  const entries: SearchEntry[] = []
  for (const [id, first, last, nickname, year, codes, roles, weight] of dataset.people) {
    const fullName = `${first?.trim() ?? ''} ${last?.trim() ?? ''}`.trim()
    const label = nickname?.trim() || fullName || '—'
    const result = entry({
      kind: 'person',
      id,
      href: `/people/${id}`,
      label,
      flags: (codes ?? []).slice(0, 2).flatMap(flag),
      year: year ?? null,
      roles: ROLE_LABELS.filter(([bit]) => (roles & bit) !== 0).map(([, roleLabel]) => roleLabel),
      weight,
    })
    // Pseudonim i pełne imię i nazwisko — szukanie po obu.
    if (nickname?.trim() && fullName) result.names.push(normalizeText(fullName))
    entries.push(result)
  }
  for (const [id, name, former, city, fifa, weight] of dataset.clubs) {
    entries.push(entry({ kind: 'club', id, href: `/clubs/${id}`, label: name, flags: flag(fifa), detail: city, formerNames: former ? former.split('|') : [], weight }))
  }
  for (const [id, name, fifa, weight] of dataset.countries) {
    entries.push(entry({ kind: 'country', id, href: `/countries/${id}`, label: name, flags: flag(fifa), weight }))
  }
  for (const [id, name, fifa, weight] of dataset.cities) {
    entries.push(entry({ kind: 'city', id, href: `/cities/${id}`, label: name, flags: flag(fifa), weight }))
  }
  for (const [id, name, city, fifa, weight, former = null] of dataset.stadiums) {
    const stadium = entry({ kind: 'stadium', id, href: `/stadiums?q=${encodeURIComponent(name)}`, label: name, flags: flag(fifa), detail: city, formerNames: former ? former.split('|') : [], weight })
    // Stadion znajduje się też po mieście („Warszawa” → Stadion Narodowy).
    if (city) stadium.names.push(normalizeText(`${name} ${city}`))
    entries.push(stadium)
  }

  decoded.set(dataset, entries)
  return entries
}

function words(text: string): string[] {
  return text.split(/[\s\-–/.,'’()]+/).filter(Boolean)
}

// Ocena dopasowania jednej nazwy: 0 = nazwa zaczyna się od zapytania, 1 = pierwsze słowo zapytania zaczyna
// pierwsze słowo nazwy, 2 = pozostałe dopasowania; null = brak (któreś słowo zapytania nie pasuje).
function scoreName(name: string, query: string, queryWords: string[]): number | null {
  const nameWords = words(name)
  if (!queryWords.every((queryWord) => nameWords.some((nameWord) => nameWord.startsWith(queryWord)))) return null
  if (name.startsWith(query)) return 0
  return nameWords[0]?.startsWith(queryWords[0]) ? 1 : 2
}

// hits = wszystkie dopasowania grupy (od najlepszego); ile pokazać od razu — searchGroupLimit.
export type SearchGroup = { kind: SearchKind; label: string; hits: SearchHit[] }

// Ile podpowiedzi grupy widać przed „Pokaż wszystkie”: jedna grupa — więcej, wiele grup — po kilka.
// Jedna grupa: 12 wierszy + „Pokaż wszystkie” mieszczą się w liście bez przewijania (SiteSearch: max-h 40rem).
export function searchGroupLimit(groupCount: number): number {
  return groupCount <= 1 ? 12 : groupCount === 2 ? 7 : 5
}

// Po rozwinięciu grupy — najwyżej tyle (dalej: „wpisz więcej liter”).
export const SEARCH_EXPANDED_LIMIT = 100

export function searchEntries(entries: readonly SearchEntry[], rawQuery: string): SearchGroup[] {
  const query = normalizeText(rawQuery.trim())
  const queryWords = words(query)
  if (queryWords.length === 0) return []

  const scored: Array<{ hit: SearchHit; score: number }> = []
  for (const entry of entries) {
    let best: number | null = null
    let matchedFormer: string | null = null
    entry.names.forEach((name, index) => {
      const score = scoreName(name, query, queryWords)
      if (score === null) return
      // Dawna nazwa liczy się trochę słabiej niż obecna (nazwa stadionu z miastem — jak obecna).
      const former = index > 0 ? entry.formerNames[index - 1] ?? null : null
      const adjusted = former ? score + 0.5 : score
      if (best === null || adjusted < best) {
        best = adjusted
        matchedFormer = former
      }
    })
    if (best !== null) scored.push({ hit: { ...entry, matchedFormer }, score: best })
  }

  return KIND_ORDER.map((kind) => ({
    kind,
    label: SEARCH_KIND_LABELS[kind],
    hits: scored
      .filter((item) => item.hit.kind === kind)
      .sort((a, b) => a.score - b.score || b.hit.weight - a.hit.weight || a.hit.label.localeCompare(b.hit.label, 'pl'))
      .map((item) => item.hit),
  })).filter((group) => group.hits.length > 0)
}
