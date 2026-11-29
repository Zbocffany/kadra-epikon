# Lista do zrobienia

Jedno miejsce na zadania na później. Po zrobieniu: usunąć punkt stąd i dopisać wpis do kroniki
w [PUBLIC_PERFORMANCE_PLAN.md](PUBLIC_PERFORMANCE_PLAN.md). Zasady techniczne: [.github/copilot-instructions.md](.github/copilot-instructions.md).

Stan na 2026-11-29.

## Najbliżej

### 1. Spójny szkielet zakładek (najpierw wzór na Piłkarzach, potem razem z punktem 2 na każdej karcie)

Wzór gotowy na karcie Piłkarze (2026-11-29, zasady w sekcji 7 dokumentacji). Zostały pozostałe karty — każdą
przebudować raz, razem z punktem 2; przed tym tabela propozycji trzech liczb dla każdej zakładki.

Ustalone 2026-11-29:

- **Belka nagłówkowa tabeli**: ta sama wysokość na każdej karcie i zakładce (dziś 48–72 px). Bez ramek wokół grup
  kolumn — kolumny oddzielone kreskami jak w wierszach; ikona obok napisu (nie nad nim); podpis grupy (np. „BRAMKI”)
  małą linijką nad kolumnami, z miejscem zarezerwowanym także w tabelach bez grup.
- **Sekcja „Widok” zawsze** (każda karta, każda zakładka): po lewej „Wszyscy” / „Wszystkie” + „>1” (jeśli dotyczy)
  + grupowania (Wg lat, Wg dekad…); po prawej później Tabela / Wykres / Mapa.
  - „>1” = tylko pozycje z więcej niż jednym wystąpieniem głównej liczby zakładki: mecze (trenerzy, sędziowie,
    kraje, miasta, stadiony), występy (piłkarze), zawodnicy (kluby); liczone po filtrach. Bez przycisku tam,
    gdzie zawsze jest 1 (np. Debiuty).
  - Na telefonie do rozważenia: „Widok” i „Pokaż” w jednym rzędzie.
- **Trzy statystyki według zakładki** (nie karty): pierwsza = liczba pozycji na liście poniżej (po filtrach),
  dwie pozostałe — najważniejsze dla zakładki. Podsumowania w belce nagłówkowej („441 zawodników + 45 bez występu”,
  „432 mecze”) znikają; dodatkowe informacje w dymku liczby. Zasada wyglądu bez zmian: 3 liczby o stałej szerokości.
  Piłkarze (zrobione): Ogólne — Zawodnicy · Mecze · Gole; Debiuty — Debiutanci · Średni wiek · Gole w debiucie;
  Kartki — Zawodnicy · Żółte · Czerwone. Pozostałe karty — tabela propozycji przed wdrożeniem.

### 2. Tabele na telefonie — pozostałe karty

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
