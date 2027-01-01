// Rejestr publicznych zbiorów danych (Kadra V2) — jedno miejsce, które opisuje, jakie dane
// przeglądarka może pobrać i która strona ich potrzebuje. Bez zależności serwerowych:
// używany przez API (serwer), stronę (serwer) i przeglądarkę (pobieranie, pamięć, prefetch).
//
// Nowa karta publiczna = nowy wpis tutaj (+ źródło w server.ts i funkcja SQL), a nie nowy mechanizm.

export const PUBLIC_DATASETS = {
  // Wspólny katalog meczów: słowniki + krotki meczów; inne zbiory wskazują mecze jego numerami.
  // Format 2 (069): kraje rozegrania z kodem FIFA. Format 3 (070): kraj rywala, jego następca i konfederacja rywala.
  // Format 4 (086): miasto z województwem i dzisiejszym krajem (mapa Frekwencji). Format 5 (098): minuta przerwania
  // meczu, w którym zaliczono wynik z boiska (długość meczu, minuty gry, notka przy wyniku). Format 6 (101): rok edycji
  // MŚ / ME / LN (rotacja „w edycji”, druga linijka wiersza meczu). Format 7 (103): stadion z krótką nazwą i dawnymi
  // nazwami z okresami (nazwa z dnia meczu). Format 8 (108): współrzędne miasta (mapa miast).
  'match-catalog': { format: 8 },
  // Piłkarze Polski / rywali: osoby + fakty (występy) z numerami meczów z katalogu.
  'players-poland': { format: 1 },
  'players-rivals': { format: 1 },
  // Trenerzy Polski i rywali (jeden mały zbiór): osoby + fakty „trener w meczu” z numerami meczów z katalogu.
  coaches: { format: 1 },
  // Sędziowie meczów Polski: osoby + fakty „sędzia w meczu” z numerami meczów z katalogu.
  referees: { format: 1 },
  // Miasta urodzenia reprezentantów Polski (zakładka Urodzeni): [personId, cityIdx] + słownik miast.
  // Format 2 (077): miasto z województwem i dzisiejszym krajem. Format 3 (108): współrzędne miasta.
  'player-birthplaces': { format: 3 },
  // Klub zawodnika w meczu (karta Kluby, migracja 072): [personIdx, matchIdx, clubIdx] + kluby i ich dawne nazwy.
  // Dwie części jak piłkarze: Polska (od razu) i rywale (po przełączeniu). Format 2 (104): miasto i województwo klubu
  // oraz kraj miasta klubu w okresach (Polskie / Zagraniczne wg dnia meczu). Format 3 (105): konfederacje krajów
  // klubów — obecna i okresy (widok „Wg konfederacji”).
  'player-clubs-poland': { format: 3 },
  'player-clubs-rivals': { format: 3 },
  // Indeks nazw dla wyszukiwarki w górnej belce (migracja 073): osoby, kluby, kraje, miasta, stadiony.
  // Pobierany dopiero po otwarciu wyszukiwarki (nie ma go w PAGE_DATASETS). Format 2 (074): wagi krajów, miast, stadionów.
  // Format 3 (103): dawne nazwy stadionów.
  'search-index': { format: 3 },
  // Wszystkie kraje z bazy — kod FIFA i nazwa (migracja 087): mapy Europy i świata nazywają po wskazaniu także kraj bez
  // danych. Pobierany dopiero po otwarciu mapy (nie ma go w PAGE_DATASETS).
  countries: { format: 1 },
  // Podsumowanie meczu (migracja 093): gole po kolei (minuta, drużyna, rodzaj, strzelec) i wynik do przerwy — zakładki
  // Wyniki, Gole, Kartki i Skład karty Mecze. Pobierany dopiero na tych zakładkach (nie ma go w PAGE_DATASETS).
  // Format 2 (094): asystent przy golu i niewykorzystane rzuty karne w meczu. Format 3 (095): kolejność
  // zdarzeń, kartki zawodników, zmiany, wyjściowe składy i sędzia główny z krajem. Format 4 (096): minuta wejścia
  // ukaranego zmiennika i minuta zejścia wchodzącego (Kartki → Zmiennicy). Format 5 (100): wyjściowy skład Polski
  // (pozycje, kapitan) i nazwiska przy zmianach Polski (Skład). Format 6 (102): średni wiek 1. składu rywala
  // (Wiek → Polska a rywale).
  'match-summary': { format: 6 },
} as const satisfies Record<string, { format: number }>

export type PublicDatasetName = keyof typeof PUBLIC_DATASETS

export function isPublicDatasetName(value: string): value is PublicDatasetName {
  return Object.prototype.hasOwnProperty.call(PUBLIC_DATASETS, value)
}

// Zbiory potrzebne stronie od razu. Menu pobiera je „na zamiar” (najechanie, fokus, dotyk),
// a strona — przy wejściu. Rywale piłkarzy są pobierani dopiero po przełączeniu.
export const PAGE_DATASETS: Record<string, readonly PublicDatasetName[]> = {
  '/matches': ['match-catalog'],
  '/players': ['match-catalog', 'players-poland'],
  '/coaches': ['match-catalog', 'coaches'],
  '/referees': ['match-catalog', 'referees'],
  // Miasta i stadiony: zakładka Mecze z samego katalogu; Urodzeni dociąga piłkarzy dopiero po otwarciu.
  '/cities': ['match-catalog'],
  '/stadiums': ['match-catalog'],
  // Kraje: zakładka Mecze liczona z samego katalogu.
  '/countries': ['match-catalog'],
  // Kluby: fakty piłkarzy Polski + kluby z dnia meczu; Rywale dociągają piłkarzy rywali dopiero po przełączeniu.
  '/clubs': ['match-catalog', 'players-poland', 'player-clubs-poland'],
  // Okrągłe liczby: Reprezentacja z katalogu + sędziowie (sędzia N-tego meczu); piłkarze i trenerzy — dopiero
  // na zakładkach, które ich potrzebują.
  '/milestones': ['match-catalog', 'referees'],
  // Serie: Drużynowe → Wyniki z samego katalogu meczów.
  '/streaks': ['match-catalog'],
}

export function datasetsForPath(href: string): readonly PublicDatasetName[] {
  const path = href.split('?')[0].split('#')[0]
  return PAGE_DATASETS[path] ?? []
}

// Adres zawiera wersję danych (v) i numer formatu (f): nowa wersja albo nowy format = nowy adres,
// więc odpowiedź dla aktualnego adresu może długo leżeć w CDN i w przeglądarce.
export function publicDatasetUrl(name: PublicDatasetName, version: number | string): string {
  return `/api/public/data/${name}?v=${version}&f=${PUBLIC_DATASETS[name].format}`
}
