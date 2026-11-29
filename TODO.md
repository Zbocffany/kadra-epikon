# Lista do zrobienia

Jedno miejsce na zadania na później. Po zrobieniu: usunąć punkt stąd i dopisać wpis do kroniki
w [PUBLIC_PERFORMANCE_PLAN.md](PUBLIC_PERFORMANCE_PLAN.md). Zasady techniczne: [.github/copilot-instructions.md](.github/copilot-instructions.md).

Stan na 2026-11-29.

## Najbliżej

### 1. Tabele na telefonie — pozostałe karty

Wzorzec i technika: karta Piłkarze (zrobione 2026-11-29), zasady w sekcji 18 dokumentacji. Ustalenia:

- Poniżej 768 px tabela mieści się w szerokości ekranu, bez przewijania w bok: pozycja, nazwa, 2–3 najważniejsze liczby.
- Kolumna, według której sortujemy, zawsze widoczna; nad tabelą „Pokaż: X” (wybór statystyki spośród wszystkich
  kolumn) i przycisk kolejności opisany słowami pasującymi do statystyki (najwięcej / najnowsze / najmłodsi…).
- Bilans (karty z bilansem) w jednej kolumnie: „30-12-14” w kolorach Z / R / P.
- Pozostałe liczby w pierwszej linijce rozwinięcia wiersza.
- Wiersz meczu w **jednej** linijce: data · skróty FIFA („POL – SCO”) · wynik z flagami (nie dwie linijki z pełnymi nazwami).

| Karta / zakładka | Kolumny na telefonie |
|---|---|
| Mecze — lista | data · mecz skrótami FIFA · wynik z flagami |
| Mecze — Wg lat / dekad… | rok · Mecze · bilans |
| Trenerzy — Ogólne | Nr · nazwisko · Mecze · bilans |
| Trenerzy — Chronologia / Wiek | nazwisko · okres / wiek · M albo wynik |
| Sędziowie — Ogólne / Wiek | nazwisko · Mecze · bilans / wiek · wynik |
| Kraje | kraj · Mecze · bilans |
| Kluby | klub · Zawodnicy · Występy |
| Miasta i stadiony — Mecze / Urodzeni | nazwa · Mecze · bilans / Piłkarze · Występy |

Do rozważenia przy okazji: między 768 px a ok. 1100 px (tablet, laptop z panelem filtrów) tabele w wersji
komputerowej nadal przewijają się w bok.

## Później

- **Przełącznik Tabela / Wykres / Mapa** w wybranych widokach (np. frekwencja według lat). Tu trafi treść obecnych
  stron Polska i Statystyki — docelowo nie będą osobnymi kartami (znikną też ich pozycje w górnej belce).
- **Strony pojedyncze** (osoba, klub, miasto, kraj, mecz…) — duża przebudowa koncepcyjna na wzór kart V2.
  Strona osoby: pierwsze wejście bez cache ok. 7 s (kilkanaście zapytań zamiast zbioru danych).
- **Kolejne zakładki** na kartach, które mają jedną (Kraje, Kluby).
- **Osobne wersje danych dla grup** (mecze / osoby / geografia / kluby) — gdy kart przybędzie (dokumentacja: Roadmapa).
- **Odporność na niedostępną bazę**: strona ma pokazywać ostatnie dane z cache / CDN zamiast wisieć
  (awaria bazy 2026-11-28 na planie Free).
- **Logi produkcji** — sprawdzić źródła wpisów w logach (punkt z wcześniejszej rozmowy, do doprecyzowania).
- **Przed publicznym startem**: przejście Supabase na plan Pro; wydajność pod większy ruch i aplikację mobilną
  (dokumentacja: Roadmapa).

## Stałe czynności

- **Zrzut bazy co tydzień** (hasło „zrób zrzut”). Ostatni: 2026-11-28, następny ok. 2026-12-05.
  Kopie poza repozytorium: `C:\Vasco\Life\Kadra\backups`.
- **Rozmiar zbiorów** przy dopisywaniu meczów: ostrzeżenia `[public-data]` w logu serwera (1,5 MB / 3,5 MB).

## Odłożone (bez nowej decyzji nie robić)

- Mecze: grupowanie „Wg trenera”, kolumna „Debiutanci”.
- Trenerzy: „Rozpiętość” dla trenerów Polski, widok „Wszystkie mecze”, filtr „Status”.
