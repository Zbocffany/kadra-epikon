# Lista do zrobienia

Jedno miejsce na zadania na później. Po zrobieniu: usunąć punkt stąd i dopisać wpis do kroniki
w [PUBLIC_PERFORMANCE_PLAN.md](PUBLIC_PERFORMANCE_PLAN.md). Zasady techniczne: [.github/copilot-instructions.md](.github/copilot-instructions.md).

Stan na 2026-12-02. Karta Piłkarze gotowa na ten etap (wzór kart V2; kronika — wpis z 2026-12-02); możliwe
drobne poprawki po testach testerów.

## Najbliżej

### 1. Piłkarze — dublety i hat-tricki

Dopisane 2026-12-04. Mecze, w których piłkarz strzelił dwa gole (dublet) i trzy lub więcej
(hat-trick). Przed wdrożeniem ustalić: gdzie je pokazać (np. zakładka Gole, rozwinięcie wiersza), czy hat-trick to
„3 i więcej” i czy liczą się gole z karnych.

### 2. Piłkarze — wykres rozkładu liczby występów

Dopisane 2026-12-04. Ilu piłkarzy ma 1 występ, ilu 2, ilu 3 itd. Przed wdrożeniem ustalić: miejsce na karcie
(np. zakładka Występy → Wykres), grupowanie przy dużych liczbach (np. przedziały 11–20, 21–50) i czy wykres ma
reagować na filtry.

### 3. Piłkarze i Trenerzy — porządkowanie zakładek

Dopisane 2026-12-04. Przejrzeć zakładki obu kart i usunąć zbędne kolumny. Przykład: zbędne kolumny w widoku
Samobójcze (Piłkarze). Przed zmianami — lista kolumn do usunięcia, zakładka po zakładce, do potwierdzenia.

### 4. Przebudowa pozostałych kart na wzór Piłkarzy

Każdą kartę przebudować raz, w całości, według zasad z sekcji 7 i 18 dokumentacji. Kolejność (ustalona 2026-12-02):
**Trenerzy** (karta osobowa jak Piłkarze — wzór przenosi się najprościej) → **Sędziowie** → **Mecze** → **Kraje** (razem
z mapą świata) → **Kluby** → **Miasta i stadiony**.

Przed każdą kartą — tabela ustaleń z użytkownikiem (lista 9 punktów z sekcji 18: kolumna rozpoznawcza, kolumna stała,
statystyki w „Pokaż”, kolumna zmienna i kolejność na start, opis kolejności słowami, trzy liczby, Widok / progi /
grupowania, rozwinięcie wiersza, inne formy — wykres / mapa / animacja). Na każdej karcie:

- **Szkielet zakładek**: belka nagłówkowa tabeli tej samej wysokości (`KV_HEAD_HEIGHT`), bez ramek wokół grup kolumn,
  podpis grupy małą linijką; pasek „Widok” zawsze (Wszyscy / Wszystkie, progi jako przełączniki, grupowania; z prawej
  formy prezentacji, jeśli są).
- **Trzy liczby według zakładki**: pierwsza = liczba pozycji na liście (po filtrach), dwie najważniejsze dla zakładki;
  dodatkowe informacje w dymku. Liczby drużyny (mecze, gole) z katalogu meczów, bez walkowerów (zgodne z kartą Mecze).
- **Tabela na telefonie**: poniżej 768 px bez przewijania w bok — „Pokaż” + kolumna stała + jedna zmienna, nazwa
  w jednej linijce; bilans w jednej kolumnie („30-12-14” w kolorach Z / R / P); pozostałe liczby w rozwinięciu.
  Wiersz meczu w jednej linijce: data · skróty FIFA · wynik z flagami.
- **Rozwijane wiersze** (`KadraV2Expand`) zamiast dzisiejszych własnych list w rozwinięciach.


| Karta / zakładka | Kolumny na telefonie (propozycja z 2026-11-29 — do potwierdzenia w tabeli ustaleń) |
|---|---|
| Trenerzy — Ogólne | Nr · nazwisko · Mecze · bilans |
| Trenerzy — Chronologia / Wiek | nazwisko · okres / wiek · M albo wynik |
| Sędziowie — Ogólne / Wiek | nazwisko · Mecze · bilans / wiek · wynik |
| Mecze — lista | data · mecz skrótami FIFA · wynik z flagami |
| Mecze — Wg lat / dekad… | rok · Mecze · bilans |
| Kraje | kraj · Mecze · bilans |
| Kluby | klub · Zawodnicy · Występy |
| Miasta i stadiony — Mecze / Urodzeni | nazwa · Mecze · bilans / Piłkarze · Występy |

Ustalenia panelu filtrów (2026-11-30, obowiązują przy przebudowie każdej karty):

- Sekcja = nagłówek z podsumowaniem wyboru, pod nim najczęstsze przyciski, rzadsze po rozwinięciu; włączony filtr
  nigdy nie jest schowany; kliknięcie filtra niczego nie przesuwa (stały „Skasuj filtry (N)”, „×” w nagłówku sekcji).
- Panel zależny od karty, zakładki i przełącznika, opisany w danych; filtry nieaktywne — **wyszarzone z dymkiem**,
  nie schowane; ustawiona wartość wraca po powrocie; „Skasuj filtry (N)” liczy tylko działające.
- Stały układ w obrębie karty; między kartami wspólne sekcje wyglądają tak samo i są w tej samej kolejności.
- Sekcja „Rywal” (Reprezentacja + Konfederacja); na karcie Kraje wyszarzona; „Rosja” = także ZSRR.

### 4a. Trenerzy — wykresy (propozycja 2026-12-02, do tabeli ustaleń przed wdrożeniem)

Kolejność: oś czasu → „Atak i obrona” (ten sam silnik wykresu punktowego od razu w Zawodnikach i Ogólnych).

- **Oś czasu kadencji** (Chronologia → Wykres): poziome paski kadencji na osi lat 1921–dziś, kolor = Pkt/mecz (jedna
  skala od słabego do dobrego), zastępstwa jako znaczniki; widać „złote okresy”, serie krótkich kadencji, przerwy
  (wojna). Dymek: daty, długość, bilans; kliknięcie rozwija wiersz kadencji (jak słupek w wykresie Debiutów).
- **„Atak i obrona”** (Bramki → Wykres): wykres punktowy — oś pozioma Zdob./mecz, pionowa Strac./mecz (odwrócona,
  „lepiej” u góry), wielkość kropki = mecze, linie średnich dzielą na ćwiartki; podpisy nazwisk przy kropkach.
  Rywale (266 kropek) — z przełącznikiem „>5”.
- **Ten sam wykres punktowy**: Zawodnicy — Zmiany/mecz a Pkt/mecz (czy stabilny skład idzie w parze z wynikami);
  Ogólne — Mecze a Pkt/mecz (długość kadencji a skuteczność).
- **Mapa** — nie mapa Polski (23 trenerów, część urodzona za granicą — województwa po 0–1). Później, razem z mapą
  świata z karty Kraje: Rywale → skąd pochodzą trenerzy rywali / bilans Polski przeciw trenerom z danego kraju.
- **„Wyścig”** (animowany ranking Meczów / Zwycięstw rok po roku) — dodatek, na końcu.

### 5. Szerokości pośrednie (tablet, wąskie okno, laptop z panelem filtrów)

Dziś trzy układy: poniżej 768 px telefon; 768–1023 px tabela komputerowa bez panelu filtrów (przy ok. 768–850 px
przewija się w bok); od 1024 px z panelem filtrów (przy ok. 1024–1130 px znowu przewija się w bok). Propozycja
(2026-12-01): o wyglądzie tabeli decyduje miejsce samej tabeli, nie szerokość ekranu (CSS container queries — mapa
już ich używa) — gdy wersja komputerowa się nie mieści, tabela sama przechodzi w zwartą. Najlepiej na Piłkarzach,
potem przy przebudowie kolejnych kart.

### 6. Piłkarze — poprawki po testach

Miejsce na uwagi testerów (telefon: „Filtry” po poprawce z 2026-12-02, mapy i pasek „Pokaż”, wykres Debiutów).
Do rozważenia: usunięcie przełącznika „Bramkarze” w Golach (jest zakładka Bramkarze; „Bez bramkarzy” zostaje).
Przy wpisywaniu meczów: dobitka po obronionym karnym = obroniony karny + zwykły gol; powtórzony karny — liczy się
ostatnie wykonanie.

## Później

- **Formy prezentacji** (mechanizm i wzór: Piłkarze, sekcja 18): mapa świata w Krajach (treść strony Statystyki) —
  razem z przebudową Krajów; potem zdjąć „Polska” i „Statystyki” z górnej belki (treść strony Polska jest już w mapach
  Piłkarzy); animacja „wyścig” rankingu występów / goli (przy dwóch formach w jednym widoku — małe menu na telefonie);
  mniejsze: Kartki — żółte na mecz w dekadach (od 1970), średni wiek wyjściowej jedenastki w czasie, wykres punktowy
  debiutantów (Wszyscy: data × wiek), rozkład goli wg minut (wymaga minut w zbiorze); inne karty — np. frekwencja
  według lat (Mecze).
- **Strony pojedyncze** (osoba, klub, miasto, kraj, mecz…) — duża przebudowa koncepcyjna na wzór kart V2.
  Strona osoby: pierwsze wejście bez cache ok. 7 s (kilkanaście zapytań zamiast zbioru danych).
- **Kolejne zakładki** na kartach, które mają jedną (Kraje, Kluby).
- **Osobne wersje danych dla grup** (mecze / osoby / geografia / kluby) — gdy kart przybędzie (dokumentacja: Roadmapa).
- **Odporność na niedostępną bazę**: strona ma pokazywać ostatnie dane z cache / CDN zamiast wisieć
  (awaria bazy 2026-11-28 na planie Free).
- **Logi produkcji** — sprawdzić źródła wpisów w logach (punkt z wcześniejszej rozmowy, do doprecyzowania).
- **Przed publicznym startem**: przejście Supabase na plan Pro; wydajność pod większy ruch i aplikację mobilną
  (dokumentacja: Roadmapa).
- **Kontrola niewykorzystanych karnych** (dopisane 2026-12-04): sprawdzić wpisane mecze, czy mają nietrafione
  i obronione karne w meczu (z bramkarzem, który obronił). Zakres i źródło porównania do ustalenia.

## Stałe czynności

- **Zrzut bazy co tydzień** (hasło „zrób zrzut”). Ostatni: 2026-11-28, następny ok. 2026-12-05.
  Kopie poza repozytorium: `C:\Vasco\Life\Kadra\backups`.
- **Rozmiar zbiorów** przy dopisywaniu meczów: ostrzeżenia `[public-data]` w logu serwera (1,5 MB / 3,5 MB).

## Odłożone (bez nowej decyzji nie robić)

- Mecze: grupowanie „Wg trenera”, kolumna „Debiutanci”.
- Trenerzy: „Rozpiętość” dla trenerów Polski, widok „Wszystkie mecze”, filtr „Status”.
