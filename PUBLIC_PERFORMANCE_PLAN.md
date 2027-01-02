# Plan refaktoru wydajności widoku publicznego

## Cel
Celem jest zbudowanie takiego modelu działania widoku publicznego, aby:
- przechodzenie między listami, filtrami i kartami było szybkie i przewidywalne,
- nowe funkcje publiczne można było dodawać bez psucia wydajności,
- serwis zachowywał się możliwie blisko „prawie realtime”, ale bez nadmiernego komplikowania architektury.

---

## Zasada prowadzenia tego pliku
**Po każdym zakończonym etapie trzeba dopisać tutaj:**
1. co zostało wdrożone,
2. jakie pliki / moduły objęła zmiana,
3. jaki był efekt wydajnościowy,
4. co zostało do następnego etapu.

Nie kasować historii wykonanych etapów — ten plik ma być stałą kroniką refaktoru.

---

## Stan obecny — rzeczy już zrobione

### ✅ Wdrożone wcześniej
- dodano cache / revalidate dla publicznych stron meczów,
- po zapisach w panelu admina publiczne widoki są odświeżane,
- przełączanie dekad w publicznej liście meczów zostało przeniesione na lokalne filtrowanie po stronie klienta,
- zniknął problem kilkusekundowego przeładowania przy zmianie dekady,
- część zbyt dużych zapytań do Supabase została już wcześniej porcjowana (chunking), żeby ograniczyć awarie i opóźnienia,
- publiczna karta meczu została odpięta od najcięższej części adminowego pobierania uczestników i osób,
- dodano reusable mechanizm szybszej nawigacji publicznej: inteligentny prefetch linków do meczów i zachowanie informacji, z którego widoku listy użytkownik wszedł w mecz,
- dodano cache-friendly public read functions oraz tagowane odświeżanie ich po zmianach w adminie.

### ⚠️ Nadal do poprawy
- karta konkretnego meczu nadal może wykonywać zbyt dużo pracy przy wejściu,
- publiczne widoki wciąż w kilku miejscach korzystają z logiki zbyt zbliżonej do adminowej,
- przy dalszym rozwoju statystyk i kolejnych kart bez wspólnej architektury wydajność znów zacznie siadać.

---

## Architektura docelowa
Docelowo publiczny serwis powinien działać w oparciu o 4 warstwy:

1. **Public UI**
   - szybki, prosty readonly frontend,
   - lokalne przełączanie filtrów, zakładek i sekcji tam, gdzie dane są już pobrane.

2. **Public Read Layer**
   - osobne funkcje / zapytania tylko pod publiczny odczyt,
   - żadnego nadmiarowego pobierania danych z logiki adminowej.

3. **Cache + selective invalidation**
   - cache dla stron publicznych,
   - odświeżanie tylko tych fragmentów, których naprawdę dotknęła zmiana.

4. **Precomputed data / snapshots**
   - gotowe agregaty i podsumowania liczone po zapisie,
   - publiczny frontend czyta dane już przygotowane, zamiast liczyć je w locie.

---

## ETAP 1 — Fundament wydajności publicznej
**Status:** częściowo zrobiony

### Zakres
- oddzielić myślenie „public” od „admin”,
- trzymać lekkie readonly flow dla list i prostych przejść,
- unikać pełnych przeładowań przy prostych interakcjach użytkownika.

### Co wchodzi w ten etap
- osobne lekkie funkcje danych dla widoków publicznych,
- dalsze przenoszenie prostych przełączeń na klienta,
- przegląd, które widoki publiczne robią zbędne zapytania.

### Co już zrobiono w ramach etapu 1
- publiczny selektor dekad działa już lokalnie i szybko,
- podstawowy cache publicznych tras już istnieje.

### Co jeszcze zostało w etapie 1
- dalej przeglądać kolejne publiczne widoki pod kątem współdzielenia z logiką adminową,
- ograniczać cięższe zapytania w następnych kartach i statystykach,
- utrzymywać zasadę, że nowe widoki publiczne dostają lekkie readonly query od początku.

---

## ETAP 2 — Szybka karta meczu i szybkie karty szczegółowe
**Status:** planowany

### Cel
Żeby wejście w konkretny mecz, a później także w inne publiczne karty, było szybkie niezależnie od rozbudowy danych.

### Plan
- zbudować lekkie publiczne query dla szczegółów meczu,
- ograniczyć liczbę równoległych odczytów do niezbędnego minimum,
- rozdzielić dane krytyczne od danych dodatkowych,
- cięższe sekcje ładować później lub dopiero po rozwinięciu.

### Efekt oczekiwany
- szybki pierwszy render,
- mniej opóźnień przy wejściu na kartę meczu,
- lepsza baza pod kolejne typy kart publicznych.

---

## ETAP 3 — Cache sterowany tagami
**Status:** planowany

### Cel
Odświeżać tylko to, co trzeba, zamiast czyścić większe fragmenty serwisu.

### Plan
- wprowadzić tagowanie cache dla widoków publicznych,
- osobno tagować:
  - listy meczów,
  - szczegóły meczu,
  - statystyki roczne,
  - przyszłe karty zawodników / krajów / rankingów,
- po zmianie danych w adminie odświeżać wyłącznie dotknięte tagi.

### Efekt oczekiwany
- szybsze aktualizacje,
- mniejsze koszty renderów,
- większa przewidywalność przy rozwoju funkcji.

---

## ETAP 4 — Public Read Model / Snapshoty / Agregaty
**Status:** planowany

### Cel
Nie liczyć ciężkich rzeczy przy każdym wejściu użytkownika.

### Plan
- przygotować warstwę danych tylko do odczytu publicznego,
- trzymać gotowe agregaty dla:
  - list meczów,
  - kart meczów,
  - statystyk per rok,
  - przyszłych statystyk zawodników i drużyny,
- rozważyć SQL views, materialized views albo dedykowane tabele snapshotów.

### Efekt oczekiwany
- publiczny frontend pobiera gotowe dane,
- nowe funkcje statystyczne nie obciążają tak mocno runtime,
- lepsza skalowalność na przyszłość.

---

## ETAP 5 — Model „prawie realtime”
**Status:** planowany na później

### Cel
Uzyskać efekt bardzo szybkiej aktualizacji po zmianach w adminie, bez przebudowy całego systemu w kierunku skomplikowanego realtime.

### Plan
- po zapisie danych uruchamiać przeliczenie tylko powiązanych agregatów,
- odświeżać precyzyjnie cache powiązanych widoków,
- dodać monitoring czasu odpowiedzi najważniejszych publicznych stron,
- w razie potrzeby dopiero później rozważyć bardziej zaawansowane mechanizmy typu background jobs.

### Efekt oczekiwany
- użytkownik publiczny widzi świeże dane bardzo szybko,
- serwis pozostaje prosty w utrzymaniu,
- wydajność nie degraduje się przy rozroście funkcji.

---

## Priorytet wdrożenia

### Teraz
1. domknąć etap 1,
2. wejść w etap 2 dla karty meczu,
3. przygotować miejsce pod etap 3.

### Później
4. wprowadzić public read model,
5. dobudować snapshoty / agregaty,
6. dołożyć monitoring i selektywną revalidację na większą skalę.

---

## Zasada dla wszystkich kolejnych funkcji publicznych
Każda nowa funkcja publiczna powinna być oceniana wg prostego pytania:

**czy ta funkcja pobiera dane w sposób lekki, cache-friendly i niezależny od ciężkiej logiki adminowej?**

Jeśli nie — trzeba ją od razu projektować zgodnie z tym planem.

---

## Miejsce na kolejne aktualizacje postępu

### Aktualizacja po następnym etapie
- Data: 2026-04-17
- Zakres: domknięcie bieżącego etapu fundamentów wydajności publicznej
- Co zrobiono: dodano lżejszy publiczny odczyt dla karty meczu i odłączono publiczny readonly view od najcięższej ścieżki adminowej pobierającej pełną listę osób oraz dodatkowe dane niepotrzebne w widoku publicznym.
- Efekt: wejście w publiczny szczegół meczu powinno być wyraźnie szybsze i bardziej odporne na rozrost danych.
- Co dalej: kolejny krok to dalsze porządkowanie public read layer i przygotowanie bardziej selektywnego cache dla kolejnych kart.

### Aktualizacja po etapie nawigacji i cache
- Data: 2026-04-17
- Zakres: optymalizacja przejścia lista meczów ⇄ karta meczu
- Co zrobiono: dodano wspólny mechanizm smart prefetch dla publicznych linków, zachowanie ścieżki powrotu do właściwej listy meczów, szybszy powrót z karty meczu do listy oraz cache’owane publiczne funkcje odczytu z tagowanym odświeżaniem po zmianach w adminie.
- Efekt: przechodzenie do meczu i z powrotem ma być odczuwalnie szybsze, a mechanizm jest już gotowy do użycia także w kolejnych publicznych kartach.
- Co dalej: można tym samym wzorcem obejmować następne sekcje publiczne i stopniowo rozbudowywać public read model.

## [2026-04-19] Plan: Publiczny widok piłkarzy (osób) i górne menu

1. Dodanie górnego menu w widoku publicznym
   - Stworzenie lekkiego, szybkiego komponentu menu (np. Home, Mecze, Osoby/Piłkarze, Kluby).
   - Implementacja menu w layoucie publicznym (app/layout.tsx).
   - Prefetch i cache/tag pattern dla szybkiego przełączania sekcji.

2. Przeniesienie kart/sekcji z admina do publicznego menu
   - Identyfikacja sekcji z admina, które mają sens w publicznym widoku (np. lista osób/piłkarzy, kluby).
   - Wykorzystanie istniejących widoków, ale z lekkim public read modelem i cache/tag pattern.

3. Publiczny widok osoby/piłkarza
   - Udostępnienie istniejącej karty osoby w trybie publicznym (np. /people/[id]).
   - Publiczny read model dla danych osoby (lekki, cache-friendly, tag-based invalidation).
   - Szybkie ładowanie i prefetching.

4. Klikalni piłkarze na podstronie meczu
   - W widoku meczu (publicznym i admin) nazwiska piłkarzy są klikalne (link do publicznego widoku osoby).
   - Bez zmiany czcionki ani stylu tekstu, tylko z ikoną klikalności.
   - Prefetch i szybkie przejście do widoku osoby.

5. Testy i optymalizacja
   - Weryfikacja szybkości działania i poprawności nawigacji.
   - Upewnienie się, że cache/tag invalidation działa dla osób/piłkarzy.
   - Aktualizacja planu i repozytorium.

## [2026-11-26] Wspólna warstwa danych publicznych (przed przebudową kolejnych kart)

- Zakres: punkty A–D z przeglądu wydajności kart Mecze i Piłkarze + reguła widoczności + granica Admin/Public.
- Co zrobiono:
  - A. Rejestr zbiorów danych (`lib/public/data/*`, API `/api/public/data/[name]`): jeden mechanizm pobierania, CDN,
    pamięci karty i prefetchu dla wszystkich kart. Prefetch tylko „na zamiar” z menu (usunięte pobieranie danych
    piłkarzy w wolnej chwili na każdej stronie).
  - B. Wspólny katalog meczów (`get_public_match_catalog`, widok `v_public_matches`, migracja 063). Piłkarze
    (`get_public_players_data`) wskazują mecze numerem z katalogu zamiast kopiować opis. Karta Mecze: pierwsza dekada
    renderowana na serwerze, reszta z katalogu (HTML nie rośnie z liczbą meczów).
  - C. Wspólny silnik filtrów meczów (`lib/public/filters/matchFilters.ts`) i panel `MatchFiltersPanel`,
    wyciągnięte z `PublicPlayersV2`; filtry liczone raz na mecz.
  - D. `publicDataChanged()` w akcjach admina: przeliczanie zbiorów w tle po zapisie; zbiory w cache w kawałkach
    (koniec limitu 2 MB na wpis); ostrzeżenia o rozmiarze w logu.
  - Widoczność: mecze inne niż COMPLETE/VERIFIED (poza zaplanowanymi) ukryte publicznie (063–064 + `lib/matches/visibility.ts`).
  - Granica Admin/Public: reguła `no-restricted-imports` w `eslint.config.mjs`.
- Efekt (pomiary z bazy produkcyjnej, 430 meczów):
  - opis meczów: 437 KB w każdej paczce piłkarzy (i drugi raz w paczce rywali) → wspólny katalog 106 KB pobierany raz;
  - funkcja SQL piłkarzy: ~2 s (pierwsza wersja zapytania 61 s przez złe szacunki planera — przebudowana na
    MATERIALIZED + złączenia po indeksach);
  - katalog ~0,9 s, statystyki roczne ~1 s.
- Co dalej: Trenerzy i Sędziowie na rejestrze i katalogu (zastąpienie `get_public_staff_payload`), potem Kluby,
  Miasta, Stadiony, Kraje (listy = zbiory, karty szczegółowe = cache per obiekt), Statystyki (mapa jako stały plik).
- Weryfikacja po migracjach 063–064 (lokalnie, na bazie produkcyjnej, wersja 39813): wszystkie 4 935 osób
  (485 Polska, 4 450 rywale) mają identyczne występy, gole, minuty, kartki i mecze jak w starej paczce;
  przesył karty Piłkarze (br) 27 KB katalog + 45 KB piłkarze (wcześniej 80 KB jedną paczką), rywale 182 KB (wcześniej 214 KB);
  HTML /matches 15 KB br (wcześniej 37 KB) — tylko mecze bieżącej dekady zamiast wszystkich; ukryty mecz = 404.

## Otwarte zadania (do zrobienia niezależnie od przebudowy kart)

> Od 2026-11-29 bieżąca lista zadań jest w [TODO.md](TODO.md); ta sekcja zostaje jako historia.

- DONE (2026-11-26): ukryte mecze (DRAFT / PARTIAL) usunięte z zestawień starych stron — strona osoby (nagłówek,
  statystyki roczne, gole wg lat), mini-statystyki na karcie meczu, Kluby (lista, statystyki, zawodnicy, rywale),
  Miasta (lista, profil) — zasady w `.github/copilot-instructions.md`, sekcja 11.
- DONE (2026-11-26): migracja 065 nałożona — funkcje SECURITY DEFINER wywołuje tylko service_role.
- Strona osoby (`/people/[id]`, kod admina z `isPublic`): pierwsze wejście bez cache ~7 s (lokalnie) — do przebudowy
  na kartę V2 (zbiór danych / cache per osoba zamiast kilkunastu zapytań przy każdym przeliczeniu).

## [2026-11-26] Pomiary produkcji po wdrożeniu warstwy danych (wersja 39813, 431 meczów publicznych)

- Przesył (br): katalog meczów 31 KB, piłkarze Polska 57 KB (wcześniej 109 KB jedną paczką), rywale 222 KB (wcześniej 267 KB),
  HTML /matches 21 KB (wcześniej 37 KB). Zbiór z CDN ~0,15 s; pierwsze pobranie nowej wersji bez rozgrzania ~2,5 s.

## [2026-11-26] Wspólny układ kart V2 i nowa karta Mecze

- Szkielet `KvCardLayout` (`components/kadra-v2/KadraV2Layout.tsx`): Mecze i Piłkarze mają identyczny układ
  (tytuł, przełącznik trybu, ramka 3 statystyk o stałej szerokości, lewy panel, zakładki, panel treści).
- Mecze: przełącznik Rozegrane / Najbliższe, pasek „Widok” (Wszystkie / Wg lat / Wg dekad), tabela z sortowaniem
  (data, bramki zdobyte / stracone / różnica, widzowie), te same filtry co Piłkarze; usunięte zakładki Trenerzy / Występy /
  Gole i zbiór `match-year-stats` (funkcja SQL `get_public_match_year_stats` zostaje w bazie nieużywana — do usunięcia
  w kolejnej migracji). Strona /matches nie wbudowuje już meczów w HTML — tylko szkielet, mecze z katalogu.
- Piłkarze: w ramce statystyk „Mecze” zamiast „Występy”; wczytywanie w tym samym szkielecie.


## [2026-11-27] Karta Trenerzy na warstwie danych V2 (migracja 066)

- Zbiór `coaches` (`get_public_coaches_data`): osoby + fakty „trener w meczu” z numerami meczów z katalogu
  (Polska i rywale w jednym zbiorze). Pomiar na bazie produkcyjnej przed migracją (odczyt): 288 trenerów,
  868 faktów, 51 KB JSON (przed kompresją), zapytanie ~2 s razem z połączeniem. Stara paczka trenerów
  (`get_public_staff_payload`) zostaje tylko dla Sędziów.
- Karta na `KvCardLayout`: Polska — Ogólne (numer trenera, bilans, bramki, punkty), Chronologia (kadencje
  i zastępstwa) i Wiek; Rywale — Ogólne (z okresem meczów przeciw Polsce) i Wiek. Ramka statystyk: Trenerzy | Polacy | Zagraniczni.
- Nowa kolumna `tbl_Match_Participants.is_substitute_coach` (trener w zastępstwie) + pole wyboru w adminie.
- Usunięta nieużywana funkcja `get_public_match_year_stats`.

## [2026-11-27] Karta Sędziowie na warstwie danych V2 (migracje 067–068)

- Zbiór `referees` (`get_public_referees_data`, 067): osoby + fakty „sędzia w meczu” z numerami meczów z katalogu.
  Pomiar na bazie produkcyjnej (odczyt): 326 sędziów, 431 faktów, 44 KB JSON (przed kompresją), zapytanie ~1,2 s.
- Karta na `KvCardLayout`: Ogólne (bilans i bramki Polski w meczach sędziego, wiek dziś, filtr kraju sędziego)
  i Wiek (każdy mecz osobno: sędzia, kraj, mecz, wiek w dniu meczu). Ramka statystyk: Sędziowie | Kraje | Mecze.
- Wspólne elementy tabel list osób przeniesione do `components/kadra-v2/KadraV2Table.tsx` (Trenerzy i Sędziowie).
- Usunięty stary kod list trenerów i sędziów (`PublicPeopleSearchTable`, `PublicStaffTable`, paczka
  `get_public_staff_payload` w kodzie); funkcję SQL usuwa migracja 068 — nałożyć po wdrożeniu kodu.

## [2026-11-28] Karta Miasta i stadiony na warstwie danych V2 (migracja 069)

- Zakładka Mecze bez nowego zbioru: liczona w przeglądarce z katalogu meczów (155 miast, 177 stadionów, 68 krajów).
  Katalog w formacie 2 dostał kod FIFA kraju rozegrania (flagi).
- Zakładka Urodzeni: nowy mały zbiór `player-birthplaces` (216 miast, 496 osób, 34 KB JSON przed kompresją; zapytanie
  ~1 s, plan sprawdzony EXPLAIN-em przed uruchomieniem — koszt ~324). Pobierany dopiero po wejściu na zakładkę,
  nie jest rozgrzewany po zapisie w adminie.
- Usunięte stare listy miast i stadionów (`PublicCitiesSearchTable`, `PublicStadiumsSearchTable`, `getPublicCityList`,
  `getPublicStadiums`). Strony pojedynczych miast (`/cities/[id]`) zostają do przebudowy.
- 2026-11-28: awaria bazy (instancja NANO na granicy pamięci + ciężkie zapytanie testowe przez `v_player_match_facts`).
  Zasada: nowe zapytania na produkcji najpierw przez EXPLAIN; podgląd lokalny na zbiorach z CDN / jednorazowych odczytach.
- 2026-11-28: koniec przeliczania zbiorów po każdym zapisie w adminie (`publicDataChanged()` tylko unieważnia wersję).
  Powód: mail Supabase o wyczerpanym budżecie Disk IO; jedna sesja wpisywania meczu (nowe kluby, osoby, składy,
  zdarzenia) dawała dziesiątki pełnych przeliczeń pięciu zbiorów, których nikt nie oglądał. Teraz zbiór liczy się
  przy pierwszym wejściu na kartę po zmianie (raz na wersję, dalej z cache / CDN). Koszt: pierwszy odwiedzający
  po zmianie czeka na funkcję SQL (~1–3 s). Admin czyta bez cache, więc zawsze widzi najnowsze dane.

## [2026-11-28] Karta Kraje na warstwie danych V2 (migracja 070)

- Zakładka Mecze bez nowego zbioru: liczona w przeglądarce z katalogu meczów (81 rywali, 431 meczów). Katalog w formacie 3:
  w każdym meczu kraj rywala, jego następca i konfederacja rywala z dnia meczu (3 liczby na mecz) + słownik konfederacji.
- Nowa tabela `tbl_Country_Federation_Periods` (wcześniejsze konfederacje) i funkcje `football_successor_of`,
  `federation_of_country_on`; dotychczasowe funkcje statystyk krajów korzystają z tej samej definicji następstwa.
- Filtr „Konfederacja rywala” na wszystkich kartach V2. Usunięta stara lista krajów (`app/countries/CountriesSearchTable.tsx`);
  liczby różnią się od starej listy, bo karta liczy mecze COMPLETE i VERIFIED (jak pozostałe karty), a stara tylko VERIFIED.

## [2026-11-29] Flagi: lżejsze pliki i długi cache

- 34 flagi z herbami (SVG > 10 KB, razem 1,2 MB) zamienione na WebP 128×96 (razem 56 KB); np. Serbia 53 KB → 1,6 KB,
  Meksyk 31 KB → 0,8 KB (po kompresji). Wygląd bez zmian przy 24 i 45 px. 186 prostych flag zostaje jako SVG (267 KB).
- `/flags/*` z `Cache-Control: public, max-age=31536000, immutable` zamiast domyślnego `max-age=0, must-revalidate`
  (wcześniej przeglądarka sprawdzała każdą flagę przy każdym wejściu — ok. 80 zapytań na karcie Kraje).

## [2026-11-29] Karta Kluby na warstwie danych V2 (migracja 072)

- Nowy lekki zbiór „klub zawodnika w meczu” bez `v_player_match_facts` (koszt planu ~310): części Polska (281 klubów,
  488 osób, 8,6 tys. wpisów, ok. 35 KB br) i Rywale (1139 klubów, 4,5 tys. osób, 6,6 tys. wpisów, ok. 140 KB br).
  Tryb Polska nie pobiera części rywali. Występy i gole z istniejących zbiorów piłkarzy (bez drugiej definicji).
- Usunięta stara lista klubów (`app/clubs/PublicClubsSearchTable.tsx`, `getPublicClubs`); strony pojedynczych klubów
  (`/clubs/[id]`) zostają do przebudowy.

## [2026-11-29] Nowa górna belka i wyszukiwarka (migracja 073)

- Indeks nazw `search-index`: 5,6 tys. osób, 1,2 tys. klubów, 2,9 tys. miast, 178 stadionów, 226 krajów; ok. 300 KB br
  (głównie identyfikatory, których nie da się skompresować). Pobierany tylko po otwarciu wyszukiwarki (i „na zamiar”
  przy najechaniu na przycisk), raz na wersję danych. Zapytanie: 0,16 s (plan i czas sprawdzone przed migracją).

## [2026-12-02] Karta Piłkarze — wzór kart V2 (migracje 075–077)

- Zakładki Polska: Ogólne · Występy · Gole · Karne · Kartki · Bramkarze · Debiuty; Rywale bez Występów i Debiutów.
  Widoki z własnymi kolumnami (1. skład, Ławka, Kapitan, Bez występu, Bez gola, Samobójcze, Seria karnych, karne
  bramkarzy…), progi „>0” / „>1” / „>5” i przełączniki („Po 1970”, „Bez bramkarzy”) jako przełączniki paska „Widok”.
  Dane: pozycja w meczu (075), rzadka tablica karnych, samobójów i liczb bramkarzy (076) — zbiór prawie nie urósł.
- Telefon: „Pokaż” + kolumna stała + jedna zmienna, inicjał imienia, nazwisko w jednej linijce; zakładki i „Widok”
  z „+”; rozwijane wiersze (mecze, z których powstały liczby wiersza; `KadraV2Expand`).
- Liczby karty zgodne z kartą Mecze: walkowery poza wszystkimi statystykami, mecze i gole drużyny z katalogu
  (z samobójami, także mecze bez składu rywala).
- Formy prezentacji (przełącznik w pasku „Widok”, kod ładowany po wyborze): wykres Debiutów (Wg lat / Wg dekad) i mapa
  „Skąd pochodzą” na każdej zakładce Polski poza Debiutami — skala viridis, pasek „Pokaż” z osobną listą dla mapy,
  średnie z sum województwa, urodzeni w ówczesnej Polsce i za granicą osobno (077: województwo i dzisiejszy kraj
  miasta w zbiorze miejsc urodzenia). Ścieżki województw jako gotowy moduł SVG (45 KB, bez d3 w przeglądarce).
- Poprawka telefonu: niewidoczne kopie do pomiaru szerokości poszerzały stronę (760 px przy ekranie 390 px),
  przez co panel filtrów „od dołu” lądował pod ekranem — kopie w pudełku 0×0 z przycinaniem.

## [2026-12-02] Karta Trenerzy — przebudowa na wzór Piłkarzy

- Zakładki Polska: Ogólne · Chronologia · Bramki · Zawodnicy (Wszyscy / Debiuty) · Kartki · Karne i dogrywki
  (W meczu / Seria karnych / Dogrywki) · Wiek; Rywale: Ogólne (Wszyscy / Wg reprezentacji) · Bramki · Karne
  i dogrywki (Seria karnych / Dogrywki) · Wiek. Polacy / Zagraniczni, progi „>1” / „>5” i „Po 1970” jako przełączniki.
- Dane bez nowych migracji: bilans, bramki, serie i dogrywki z `coaches` + katalogu meczów; zawodnicy, kapitanowie,
  kartki i karne z `players-poland` (pobierany dopiero na zakładkach, które go potrzebują), czerwone rywala
  z `players-rivals` (tylko Kartki). Ramka: sumy z różnych meczów, każdy mecz raz (wspólne prowadzenie).
- Telefon: Nr · nazwisko · Mecze · zmienna z „Pokaż”; rozwinięcie `KvExpansion` z komórką meczu według zakładki
  (kapitan, kartki, karne, wynik serii, rodzaj dogrywki). Chronologia: długość kadencji w latach i dniach.
- Rozwinięcia wierszy (Trenerzy i Piłkarze) według sortowania tabeli: na górze mecze z największą wartością sortowanej
  statystyki (lista bez zmian, tylko kolejność; wspólne `kvOrderExpansion`). Kartki rywala w rozwinięciu Trenerów
  w nawiasie, liczba kartek zawsze przy ikonie.
- Trenerzy → Zawodnicy: widok Kapitanowie (Kapitanowie · Główny kapitan · Z opaską) i nowa miara „Zmiany/mecz”
  (stabilność składu: zmiany w 1. składzie z meczu na mecz w tej samej kadencji) zamiast Kap./mecz.
- Piłkarze: zakładka „Karne i dogrywki” z widokiem „Dogrywki” (Dogrywki · Z · R · P · Minuty · Gole w dogrywce).
  Migracja 078: gole i minuty w dogrywce w `v_player_match_facts` i na końcu tablicy `extras` (zbiór rośnie
  o kilkadziesiąt wierszy; stary klient pomija nowe pola).
- Trenerzy → Bramki: widok „Strzelcy” (tylko Polska) — najlepszy strzelec za trenera z „+X” przy remisie, jego gole
  i % goli drużyny; po rozwinięciu ranking strzelców trenera.
- Piłkarze → Ogólne: widok „Bilans” (Polska i Rywale) — Z · R · P · Pkt/mecz · % zw. w meczach zawodnika i bramki
  w czasie jego gry (+ / − / +/−). Migracja 079: dwa pola na końcu krotki facts (zbiór rośnie o ok. 4 znaki na występ).
- Piłkarze → Rywale → Ogólne: widok „Rozpiętość” (Okres · Rozpiętość występów przeciw Polsce). Trenerzy → Rywale:
  bez przełączników Polacy / Zagraniczni; poprawka nagłówka zakładki Wiek u Rywali (brakowała pusta komórka nad „Lp”).
- Piłkarze → Rywale → Ogólne: widok „Wiek” (Wiek ▲ w pierwszym / ▼ w ostatnim meczu przeciw Polsce, Mecz z datą).
  Ujawnił 7 błędnych dat urodzenia rywali (np. rok 0982) — do poprawy w danych.

## [2026-12-03] Piłkarze — zakładka Wiek (rekordy)

- Polska i Rywale: Wszyscy · Strzelcy · Bramkarze · (Polska: 90 minut · Kapitanowie · Czerwone kartki) · Rozpiętość.
  Jeden wiersz na zawodnika — Wiek (▲ przy pierwszym takim meczu, ▼ przy ostatnim) i Mecz; ramka z rekordami
  (Najmłodszy / Najstarszy, nazwisko w dymku). Bez progów i mapy, filtry meczów działają. Widoki Wiek i Rozpiętość
  z Rywale → Ogólne przeniesione do zakładki (dawne adresy przekierowane). Przy wdrożeniu wyszły błędne dane rywali
  (Harry Wilson zamiast Marca Wilsona w meczu z Irlandią 2013, daty urodzenia m.in. B. Silvy i M. Al-Deayei).

## [2026-12-07] Piłkarze — dublety i hat-tricki: widoki „2+” w Golach (migracja 085)

- Zakładka Gole (Polska i Rywale): widoki „Gole 2+”, „Asysty 2+”, „Punkty 2+” (gol + asysta). Drugi pasek pod „Widok”:
  „Wg meczów” (wiersz = jeden mecz zawodnika: liczba, mecz, wiek w dniu meczu) / „Wg piłkarzy” (ranking: ile takich
  meczów — 2+, 3+, 4+, klasyczne) i przyciski progu: 3+, 4+, „Klasyczne” (tylko gole). Progi narastające — liczba
  „dokładnie 2” odrzucona jako mało przydatna. Bez mapy i progów występów. Szczegóły — sekcja Piłkarze w dokumentacji.
- Polska → Gole → Wszyscy: kolumna „% z golem” (mecze z co najmniej jednym golem / występy; liczby w dymku). Bez
  migracji — liczone z danych karty.

## [2026-12-07] Piłkarze — mapy okrojone, przygaszona ikonka nieaktywna

- Mapa tylko w widoku „Wszyscy” i tylko o temacie zakładki: Ogólne (Zawodnicy, Mecze, Gole), Występy (Zawodnicy,
  Mecze, Mecze na zawodnika), Gole (Gole, Gole na zawodnika, % strzelców), Kartki (Żółte na mecz), Bramkarze
  (Bramkarze, Mecze). Karne i ET — bez mapy (rzadkie zdarzenia: 0–3 na województwo). Wcześniej około 20 map, w tym
  udziały i rzadkie zdarzenia, które na mapie dawały przypadkowe kolory.
- Przygaszona ikonka formy (mapa w innych widokach, wykres w Debiutach) jest nieaktywna — wcześniej przenosiła do innego
  widoku, co myliło. Dymek mówi, gdzie forma jest; na telefonie pokazuje się po dotknięciu (`data-tooltip-tap`).
  Tego samego dnia zastąpione: ikonki form tylko w widokach, w których forma działa — przygaszona za mało różniła się
  od zwykłej (decyzja użytkownika); `data-tooltip-tap` usunięty.
- Kolumny według widoku: Gole → „Bez gola” — same Mecze, „Samobójcze” — Mecze · Gole · Samob.; Kartki → „Bez
  żółtej” — Mecze i Czerwone (bez sortowania). Widoki „2+”, Wg piłkarzy: sortowanie po innej kolumnie zdejmuje
  przycisk liczby.
- Nowa skala map (uwagi testerów — viridis nieintuicyjna): „jak mapa wysokości”, blady zielony → żółty → pomarańczowy →
  czerwony, to samo znaczenie w obu motywach; bezpieczna przy daltonizmie (sprawdzona walidatorem); w jasnym motywie
  cienki kontur Polski.
- Migracja 085: `get_public_players_data()` — nowy klucz `hatTricks` ([personIdx, matchIdx] występów z klasycznym
  hat-trickiem; trzy gole z rzędu w jednej połowie, bez innego gola pomiędzy). Dane bez migracji — przycisk
  „Klasyczne” pusty, reszta działa. Sprawdzone na kopii bazy z 2026-12-07: reszta zbioru bez zmian; klasyczne:
  Kryszałowicz 2004, Smolarek 2007, Lewandowski 2015, Grosicki 2020, Buksa 2021, u rywali Wasiluk 2001.

## [2026-12-07] Piłkarze — widok „Powroty” (Występy)

- Polska → Występy → Powroty: zawodnicy, którzy wrócili do gry w kadrze po co najmniej roku przerwy (między kolejnymi
  występami); wiersz = najdłuższa przerwa zawodnika. Przerwa (jedyne sortowanie), Lata, Opuszczone (mecze kadry
  w czasie przerwy), mecze i gole przed powrotem i po nim; w rozwinięciu wszystkie przerwy od roku. Dziś 206
  zawodników, na czele Madej (10 l. 35 dni, 2003 → 2014, 142 opuszczone), Dąbrowski, Kapustka. Bez wykresu (na razie).
- Wojna (pod mecze z lat 30. i 40.): przerwa liczona bez czasu, w którym kadra nie grała (27.08.1939 – 11.06.1946) —
  inaczej każdy zawodnik grający przed wojną i po niej miałby „powrót po 7 latach”. Rozpiętość w zakładce Wiek
  zostaje bez zmian (pełny czas — mówi o czym innym; decyzja użytkownika). Logika w `lib/public/players/comebacks.ts`
  z testami; na wykresie karier — szary pas wojny.
- Mecze i gole przed / po powrocie scalone w dwie kolumny „mecze/gole” (Przed · Po) — bez sortowania, więc można;
  tabela węższa o ok. 10 rem.

## [2026-12-07] Piłkarze — Rozpiętość z Wieku do Występów (Polska)

- Rozpiętość to długość kariery, nie wiek — u Polski widok w Występach, obok Powrotów i wykresu karier (wykres działa
  też w Rozpiętości: kariery od najdłuższej). Rywale nie mają Występów — u nich Rozpiętość zostaje w Wieku. Przełącznik
  Polska / Rywale zostaje w Rozpiętości (zmienia zakładkę); dawne adresy Polski `tab=age&view=span` prowadzą do Występów.

## [2026-12-07] Piłkarze — wykres „Kariery w kadrze” (Występy → Wszyscy → Wykres)

- Polska → Występy → Wszyscy, tylko komputer: forma „Wykres” obok mapy — kariery na osi lat, jeden wiersz na
  zawodnika z listy (kolejność tabeli, po 30), kreska = mecz. Widać pokolenia, przerwy i powroty (np. Boruc, Dudek,
  M. Lewandowski). Ta sama lista co tabela (filtry, progi, wyszukiwarka, sortowanie). Kliknięcie — wiersz w tabeli.
- Najpierw zrobiony i tego samego dnia zastąpiony wykres „ilu zawodników zagrało co najmniej N meczów” (nic nowego nie
  mówił). Przedziały (11–20, 21–50…) odrzucone wcześniej — słupki różnej szerokości były nieporównywalne.
- Na telefonie wykresu nie ma (decyzja użytkownika): opcja `desktopOnly` przełącznika form + `useKvDesktop()`.
- Telefon przy dwóch formach: chowa się ikonka bieżącej formy, zostają dwie (zamiast planowanego małego menu).

## [2026-12-07] Kraje osób — trzy pytania (migracje 081–084)

- Zasada (sekcja 19 dokumentacji): „gdzie się urodził” — miasto i kraj z dnia urodzenia z dopiskiem „dziś …”;
  „kogo reprezentował w tym meczu” — `person_country_on` (lista krajów osoby + historia miasta urodzenia + następcy;
  przy dwóch obywatelstwach kraj prowadzonej drużyny); „narodowość osoby” — `get_person_countries` (kraje z meczów).
- Strona meczu i wybór osoby w formularzu meczu: kod kraju sędziego i trenera z dnia meczu (Habermann 1989: NRD,
  Łobanowski 1989: ZSRR, Milutinović 1990: YUG). Karta Sędziowie: kraj w każdym meczu, flagi chronologicznie, filtr
  „Kraj sędziego” łączy następców jak karta Kraje („Czechy (w tym Czechosłowacja)”, NRD osobno). Strona osoby: flagi
  z meczów z latami w dymku. Ostrzeżenie o duplikatach: miejsce urodzenia jak wszędzie. Statystyki bez zmian.
- Dane: historie przynależności 25 miast (Słowacja, Słowenia, Serbia, Ukraina — m.in. Kijów, Bratysława, Lublana),
  miasta urodzenia 16 osób z Wikidata, scalony duplikat Thorshavn, listy krajów 70 zawodników (kraj urodzenia zamiast
  reprezentacji, m.in. Holandia u 16 reprezentantów Polski z lat 90.), poprawione składy: Héctor Moreno (Meksyk 2017)
  i Christian Günter (Niemcy 2014). Nazwa kraju „USA” zamiast „Stany Zjednoczone”.

## [2026-12-07] Trenerzy — okres przy nazwisku i wykres „Polacy a zagraniczni” (Ogólne)

- Polska, zakładki z liczbami (Ogólne, Bramki, Zawodnicy, Kartki, Karne i ET): lata kadencji w nawiasie za nazwiskiem
  i flagą, mniejszą szarą czcionką („(2013–2018)”, kilka kadencji po przecinku), w dymku dokładne daty — bez filtrów,
  jak numer trenera. Na telefonie okres na początku linijki w rozwinięciu (osobna kolumna złamałaby układ „kolumna stała
  + jedna zmienna”). Chronologia i Wiek bez zmian. Rywale — tak samo (lata meczów przeciw Polsce, wg filtrów) zamiast
  kolumny „Okres” w Ogólnych.
- Polska → Ogólne → Wszyscy: forma „Wykres” — „Polacy a zagraniczni”, średnie obu grup obok siebie (mecze na trenera,
  wiek w 1. meczu, punkty, gole, debiutanci, zmiany w składzie na mecz); także telefon. Pomysł testerów — zastąpił
  tego samego dnia wykres punktowy „Mecze a skuteczność” (kropka = trener), którego nie przyjęli. Słupki od zera,
  różnice bywają małe (punkty 1,59 a 1,61), więc większa wartość w wierszu jest wyróżniona.

## [2026-12-07] Trenerzy — Chronologia: Nr, okres przy nazwisku; wykresy słupkowe (Chronologia, Bramki)

- Kolumna Nr (numer trenera; zastępstwo „Z”) z sortowaniem chronologicznym — w jednym roku bywało kilku trenerów,
  same lata tego nie rozstrzygały. Okres kadencji w nawiasie za nazwiskiem jak w innych zakładkach (kolumna „Okres”
  zniknęła); telefon: Nr · nazwisko · Mecze · Długość, okres w rozwinięciu. Sortowanie także po Meczach.
- Forma „Wykres” (tylko komputer), pomysł użytkownika: słupek = kadencja, chronologicznie od lewej; belka „Pokaż”:
  Mecze (bilans Z / R / P w kolorach tabeli, zwycięstwa na dole) · Pkt/mecz (0–3, nad słupkiem liczba meczów) ·
  Długość (lata i dni). Najpierw zrobiona i tego samego dnia zastąpiona „Oś czasu kadencji” (kreska = mecz na osi
  lat od 1921) — przy dzisiejszych danych głównie pusta przestrzeń.
- Bramki → Wszyscy → Wykres: strzelone na mecz w górę (zielone), stracone w dół (czerwone), trenerzy chronologicznie;
  średnie Polski.
- Tego samego dnia (pomysł użytkownika) Mecze i Pkt/mecz przeniesione do Ogólnych → Wszyscy, per trener
  (chronologicznie): ta sama ikonka co „Polacy a zagraniczni”, belka „Pokaż”: Mecze · Pkt/mecz · Polacy
  a zagraniczni; działają filtry i przełączniki. Telefon — tylko „Polacy a zagraniczni”. W Chronologii została
  sama długość kadencji, bez belki.

## [2026-12-07] Trenerzy — Zawodnicy: widok „Ulubieni”, bez Polaków / Zagranicznych

- Pomysł użytkownika: widok „Ulubieni” — Mecze · Ulubiony zawodnik (najwięcej meczów trenera; remis — więcej w 1. składzie,
  potem alfabetycznie; „+X”) · Występy · % meczów (z meczów z wpisanym składem). Rozwinięcie — wszyscy zawodnicy trenera
  od najczęściej grającego (po 10, „Pokaż więcej”). Ramka: Trenerzy · Zawodnicy · Ulubiony: % meczów (ważone meczami).
  Domyślnie sortowanie po Występach — po % na górze byliby trenerzy jednego meczu (100%); progi „>1” / „>5” zostają.
- Polacy / Zagraniczni zniknęli z Zawodników (zagranicznych trenerów kilku, skład porównuje wykres „Polacy a zagraniczni”);
  `nat` z adresu pomijany, jak w Chronologii. Na wykresie „Polacy a zagraniczni” „>1” / „>5” zostają — zmieniają wynik
  (np. mecze na trenera: wszyscy 19,9 / 17,3, „>1” 22,1 / 22,7).

## [2026-12-08] Trenerzy — Bramki: Bez gola, Strzelcy (ilu różnych), sortowanie po „+”

- Wszyscy: Mecze w osobnej grupie nagłówka (jak w innych widokach); nowa kolumna „Bez gola” (mecze bez strzelonego
  gola) obok Czystych kont — w obu dymek z procentem meczów; domyślne sortowanie po „+” zamiast Zdob./mecz (na górze
  był Pawlak: 1 mecz, 4,00). Kolumny średnich zwężone, żeby tabela mieściła się przy 1440 px.
- Strzelcy: kolumna „Strzelcy” — ilu różnych zawodników strzelało u trenera (np. Janas 33, Nawałka 25).
- Tego samego dnia „Wszyscy” (9 kolumn — za dużo naraz) podzielony na widoki Bilans (+ · − · +/− · Gole/mecz), Atak
  (+ · Zdob./mecz · Bez gola %) i Obrona (− · Strac./mecz · Czyste konta %); wariant wybrany przez użytkownika spośród
  trzech (druga belka „Razem / Na mecz”, widoki tematyczne, usunięcie + / −). Wykres — w Bilansie; Rywale też mają
  trzy widoki (bez Strzelców); stary adres `view=all` → Bilans.
- Polacy / Zagraniczni tylko w Ogólnych (decyzja użytkownika): zniknęli z Bramek, Kartek, Karnych i ET, Wieku (wcześniej
  z Zawodników i Chronologii). Obie grupy porównuje wykres „Polacy a zagraniczni”; `nat` w adresie poza Ogólnymi pomijany.

## [2026-12-08] Trenerzy — Zawodnicy: wiek składu, wykres, rankingi kapitanów, debiuty wg meczu

- Wszyscy: kolumna „Wiek składu” (średni wiek 1. składu w dniu meczu, z dat urodzenia; w rozwinięciu przy meczu obok
  zmian), wykres (komputer) — słupek = trener chronologicznie, „Pokaż”: Zmiany/mecz · Wiek składu, średnia trenerów.
- Kapitanowie: rozwinięcie jako ranking kapitanów (jak Strzelcy, Ulubieni), remis głównego kapitana widoczny jako „+X”.
- Debiuty: rozwinięcie — jeden wiersz na mecz z nazwiskami pod spodem (dotąd mecz powtarzany przy każdym debiutancie).
- Wiek składu na wykresie — punktowy zamiast słupków (decyzja użytkownika): kropka = średni wiek 1. składu, kreska =
  od najmłodszego do najstarszego składu (np. Nawałka 25,1–29,3), oś przybliżona do pełnych lat; słupki od 15 lat
  i od średniej odrzucone.
- Uwaga: debiutanci Łazarka (32 w 8 meczach) i z 1921 r. zawyżeni — w bazie brak meczów 1922–1986; naprawi się po
  uzupełnieniu danych, w kodzie bez zmian.

## [2026-12-08] Trenerzy — Kartki: Polska / Polska a rywal, wykres par, bez „Po 1970”

- Dwa widoki zamiast jednego: Polska — Żółte · Czerwone · Kartki/mecz · Bez kartki (% meczów bez kartki Polski);
  Polska a rywal — Kartki: Polska · Rywal · +/− · Czerwone: Polska · Rywal (dotąd z rywala tylko czerwone, choć
  `players-rivals` ma też żółte). Porównanie w tych samych meczach jest uczciwsze niż sama średnia: kartek przybywa
  z dekady na dekadę (Polska ok. 1,3 na mecz w latach 90., ok. 1,9 w latach 20.); za większości trenerów Polska
  dostawała mniej kartek niż rywal, więcej — za Wójcika (+11), Piechniczka (+3), Michniewicza (+1).
- Ramka: Polska — Trenerzy · Kartki/mecz · Czerwone; Polska a rywal — Trenerzy · Polska/mecz (1,43) · Rywal/mecz (1,73).
- Rozwinięcie: Polska — mecze z kartką Polski; Polska a rywal — także kartki rywala w nawiasie („(rywal 🟨 2 🟥 1)”).
- Wykres (komputer, Polska a rywal; wariant A wybrany przez użytkownika): para słupków na trenera — Polska zielona,
  rywal szary, od zera, legenda, bez średnich (są w ramce).
- „Po 1970” usunięty: zakładka zawsze liczy tylko mecze od 31 maja 1970 r.; informacja w dymkach widoków (pomysł
  użytkownika — „po najechaniu na widok”), kolumny Mecze, Trenerzy w ramce i pod wykresem. Dziś zmienia to tylko
  mecz z 1921 r. (Pozsonyi znika z zakładki) — w bazie brak meczów 1922–1986.

## [2026-12-08] Trenerzy — Karne i ET: karne rywala, dogrywki i serie razem, bez Rywali

- Nowy widok „Karne rywala” (karne podyktowane przeciw Polsce, z `players-rivals`): Karne · Gole · Obronione (przez
  bramkarza Polski) · Spudłowane · Skuteczność; od 1987 r. 45 karnych rywala, 8 obronionych (np. Beenhakker — 7 karnych
  rywala, 4 Polski; Michniewicz — 0 goli z 3). „W meczu” przemianowane na „Karne Polski”.
- „Seria karnych” i „Dogrywki” w jednym widoku „Dogrywki i serie” (w bazie 4 serie i 3 dogrywki — osobne widoki miały
  po 2–3 trenerów); w rozwinięciu „dogrywka · karne 5:4”.
- Ramka: Karne Polski — Trenerzy · Karne · Skuteczność (81%); Karne rywala — Trenerzy · Karne · Obronione; Dogrywki
  i serie — Trenerzy · Dogrywki · Serie.
- Trenerzy rywali bez zakładki Karne i ET (decyzja użytkownika) — serie, dogrywki i karne rywali Polski w przyszłości
  w karcie Kraje → Rywale (TODO.md). Wykresu w tej zakładce nie ma: przy tak małych liczbach pokazywałby zera i jedynki.

## [2026-12-08] Trenerzy — Wiek: wykres kadencji (wiek i długość)

- Wykres w Wieku (tylko Polska, komputer): słupek = kadencja, chronologicznie (dwie kadencje = dwa słupki). „Pokaż”:
  Wiek — słupek od wieku w pierwszym do wieku w ostatnim meczu kadencji (`range` w `CoachesBarsChart`, oś przybliżona
  30–70 lat), średnia 50,9 l. w 1. meczu; Długość kadencji — ten sam wykres co w Chronologii (celowe powtórzenie).
- Najmłodszy: Szkolnikowski (32,8 l., 1921), z czasów nowszych Pawlak (39,3); najstarszy Santos (68,5); najdłuższy
  słupek wieku — Nawałka (56 → 61) i Beenhakker (64 → 67).
- Wspólne prowadzenie (1921, Pozsonyi + Szkolnikowski) — dwa słupki, dymek „Wspólnie z: …” (też w Chronologii).
- Kadencje w całości: filtry meczów wyszarzone („nie dotyczy”), progi schowane; ramka Kadencje · Śr. wiek · Śr. długość.

## [2026-12-08] Trenerzy rywali — Nr i trener po obu stronach

- Nr we wszystkich zakładkach Rywali (`numberRivalCoaches`): kolejność pierwszego meczu przeciw Polsce, osoba raz,
  wspólny debiut — wspólny numer (dziś dwa: Sigurvinsson + Ólafsson, Hipp + Griga). Dziś 285 trenerów: 1. Gyula Kiss
  (1921), 2. Stange (1987); po uzupełnieniu lat 1922–1986 numery się przesuną — bez dopisku, projekt na pełne dane.
- Trener po obu stronach — zasada z danych (dziś tylko Santos): mała flaga Polski u Rywali, dopisek „Przeciw Polsce:
  Grecja, Portugalia (2011–2018)” w dymku nazwiska u Polski.
- Naprawione „Wg reprezentacji”: osobna komórka lat reprezentacji przesuwała liczby belki o kolumnę (Pkt/mecz i % zw.
  spadały do drugiej linijki) — lata przy nazwie reprezentacji, jak okres przy nazwisku trenera.
- Wiek u Rywali: bez kolumny „Ostatni” (powtarzała rok z kolumny Mecz; punkt w czasie — Nr), Wiek i Rozpiętość węższe
  (7 rem) — nazwiska z flagami i datą urodzenia mieszczą się w całości (przy 1440 px żadne nie jest ucięte); bez progu
  „>1” (wiek to fakt, nie wskaźnik — próg z innych zakładek zostaje w adresie i tam wraca).

## [2026-12-08] Paski kart: „Widok” → „Pokaż”, drugi pasek według wyboru, telefon „Według”

- Pomysł użytkownika: „Widok” mylił się z formą prezentacji (ikonki Tabela / Wykres / Mapa z prawej strony tego samego
  paska), a przyciski wybierają, którą listę pokazać. Pasek widoków na wszystkich kartach V2 nazywa się teraz „Pokaż”
  (także w pasku karty: „Pokaż: Wszyscy · Mapa”); w kodzie nazwy bez zmian (`KvViewBar`, `view`).
- Drugi pasek podpisany według tego, co wybrano wyżej: „Na mapie” (Piłkarze), „Na wykresie” (Trenerzy: Ogólne,
  Zawodnicy, Wiek), nazwa widoku przy „Gole 2+” / „Asysty 2+” / „Punkty 2+” (jak dotąd).
- Telefon: wybór statystyki nad tabelą — „Według” zamiast „Pokaż” (inaczej dwa „Pokaż” jeden pod drugim).
- Podpis paska na komputerze ma stałą szerokość (najdłuższy — „Na wykresie”, 65 px) — przyciski obu pasków w jednej
  linii. Na telefonie szerokość naturalna: sprawdzone przy 390 px — stała szerokość chowała po jednym przycisku
  (Piłkarze → Ogólne „>1 >5”, Występy „Ławka”, Trenerzy „Zagraniczni”), a drugi pasek przesuwa się tylko o 8–22 px.
  Wysokość pasków bez zmian (39,5 px) na każdej zakładce; bez przewijania w bok na telefonie.
- Dymki przełączników: „Łączy się z każdym wyborem w »Pokaż«”; etykiety dla czytników ekranu: zakładki — „Zakładki
  karty …”, pasek — „Pokaż — lista …”.

## [2026-12-08] Czcionki przycisków i pól zgodne z klasami

- Przyczyna nierównych „Rozwiń” / „Zwiń” w panelu filtrów (uwaga użytkownika): reguła `button, input, select, textarea
  { font: inherit }` w `app/globals.css` stała poza warstwami Tailwinda i wygrywała z każdą klasą — przyciski i pola
  na wszystkich stronach miały 16 px i zwykłą grubość niezależnie od klas. Usunięta (preflight Tailwinda robi to samo
  w warstwie base).
- Teraz zgodnie z projektem: „Rozwiń” 12 px półgrube (równo z nagłówkiem sekcji), zakładki 17 px półgrube, Polska /
  Rywale pogrubione, przyciski górnej belki półgrube, „▼ najwięcej” 13 px, „Pokaż więcej” 15 px, pola wyboru według klas.
- Sprawdzone na wszystkich kartach (1440 i 390 px): niezgodnych czcionek 0 (wcześniej 14–22 na kartę); belka
  zakładek 51,5 px zamiast 50 (tak samo na każdej karcie), wiersz „Według” na telefonie 33,5 px zamiast 38; paski
  „Pokaż”, sekcje filtrów, belka i pasek karty bez zmian; liczba zakładek mieszczących się na telefonie bez zmian;
  bez przewijania w bok.

## [2026-12-08] Sędziowie — szkielet V2: Nr, Pkt/mecz, „Wg krajów”, Wiek na sędziego

- Tabela ustaleń (9 punktów) potwierdzona przez użytkownika z poprawkami: Pkt/mecz tak, % zwycięstw nie; dymek
  nazwiska — data i kraj urodzenia, bez wieku; tylko próg „>1”. Od razu także widok „Wg krajów” i Nr sędziego.
- Szkielet jak Trenerzy: belka nagłówkowa `KV_HEAD_HEIGHT` z podpisami grup (Bilans Polski · Bramki Polski · Pkt/mecz),
  pasek „Pokaż” (Wszyscy · Wg krajów · >1; Wiek — Wszyscy), telefon „Według” + Mecze + zmienna (Pkt/mecz), inicjał
  imienia, flaga także na telefonie; rozwinięcie `KvExpansion` (mecze od najnowszego, po 10, „Strona sędziego”).
- Okres przy nazwisku zamiast osobnej kolumny „Okres”; dzisiejszy wiek „(N l.)” usunięty.
- Nr (`numberReferees`): kolejność pierwszego meczu z Polską, bez filtrów (358 sędziów, numery bez powtórzeń).
- „Wg krajów”: 71 krajów (następcy jak karta Kraje: Czechy w tym Czechosłowacja); na górze Niemcy i Włochy (po 30 meczów).
- Wiek: wiersz = sędzia (do dziś wiersz = mecz); najmłodszy Treimanis (26 l. 9 dni, 2011), najstarszy Sliva (49 l. 205 dni, 1992).
- Sprawdzone w Edge (1440 i 390 px): belka nagłówkowa 56 px na obu zakładkach, bez przewijania w bok na telefonie,
  rozwinięcia wierszy i krajów, bez błędów w konsoli. tsc, eslint, testy `referees` (7) — bez błędów.

## [2026-12-08] Wiersze grup: zwinięta = wiersz, otwarta = belka

- Pytanie użytkownika: dlaczego „Wg krajów” (Sędziowie) i „Wg reprezentacji” (Trenerzy rywali) wyglądają inaczej niż
  pozostałe tabele. Powód: każda grupa była belką `kv-bar` (jak belka roku na liście meczów) — czerwony pasek, jaśniejsze
  tło, nazwa 17 px, flaga 27 px, duże okrągłe kółko; po zwinięciu cała tabela to ściana belek.
- Porównanie na zrzutach trzech wersji (dziś / zawsze wiersz z członkami w przyciemnionym polu / mieszana); wybrana
  mieszana: zwinięta grupa jak zwykły wiersz (16 px, flaga jak przy nazwiskach, mała strzałka), otwarta — tło belki
  z czerwonym paskiem. Wersja „zawsze wiersz” odrzucona: przyciemnienie pola prawie niewidoczne, przy dwóch otwartych
  grupach nie widać granicy (zwłaszcza na telefonie).
- Wspólna klasa `kvGroupRowClass(open)` (`KadraV2Expand.tsx`); pasek 4 px zawsze (zwinięty — przezroczysty) — przy
  otwieraniu nic się nie przesuwa (sprawdzone: wysokość 42 px, Lp i flaga w tym samym miejscu, 1440 i 390 px), tło
  belki działa także po najechaniu. Zasada w sekcji 18 dokumentacji.
- Także Piłkarze → Debiuty „Wg lat” / „Wg dekad” / „Wg meczu” (pytanie użytkownika — początkowo zostawione jako
  nagłówki chronologiczne; ten sam problem ściany belek): rok 17 px zamiast 20, mała strzałka przy roku / rywalu,
  usunięta ostatnia kolumna siatki (miejsce na okrągłą strzałkę) — na telefonie kolumna zmienna wiersza roku stoi teraz
  równo z kolumną zmienną zawodników (wcześniej 1,75 rem w lewo). Sprawdzone 1440 / 390 px: kolumny wiersza grupy
  i zawodnika równo, wysokość 44 px przed i po otwarciu, bez przewijania w bok.
- Karty jeszcze nieprzebudowane (Mecze, Kraje, Kluby, Miasta i stadiony) — przy przebudowie według nowej zasady.

## [2026-12-08] Liczba pozycji w belce nagłówkowej — na każdej karcie, w linii z kolumnami

- Pytanie użytkownika: dlaczego część kart ma w belce nagłówkowej liczbę („358 sędziów”, „71 krajów”), a część nie.
  Powód: Mecze (pierwsza karta V2) miały „N meczów” z dymkiem o walkowerach, Kraje / Kluby / Miasta i pierwsza wersja
  Trenerów to skopiowały; przy przebudowie Piłkarzy (2026-11-29) zapisano „bez podsumowań w belce nagłówkowej” (było
  „441 zawodników + 45 bez występu”) — liczbę przejęła ramka statystyk; Trenerzy przebudowani później zachowali swoją,
  Sędziowie skopiowali ją od Trenerów.
- Decyzja użytkownika: liczba wszędzie (mówi, czym jest wiersz — w widokach grupujących ramka liczy osoby, a wiersze to
  kraje), ale „wyrównaj jej wysokość”: miała 13 px i własny odstęp, więc linia pisma wypadała ok. 2 px wyżej niż napisy
  kolumn (zmierzone: środek 21,5 px od dołu belki zamiast 20).
- Wspólny `KvHeadCount` (`KadraV2Table.tsx`): 12 px jak napisy w `KvHeadGroup`, dół belki — Sędziowie, Trenerzy
  (z Chronologią „N kadencji + N zastępstw”), Piłkarze (ranking „N zawodników”; widoki „2+” Wg meczów „N występów” —
  wiersz to występ zawodnika w meczu). Debiuty: „Wszyscy” — „N debiutantów”, „Wg meczu” — „N meczów”; „Wg lat” /
  „Wg dekad” bez liczby (nad kolumną nazw stoi przycisk „Liczba debiutantów”). W belce Debiutów (przyciski 13 px
  wyśrodkowane w wierszu siatki) liczba 13 px w tej samej linii tekstu co przyciski.
- Sprawdzone w Edge 1440 / 390 px: każdy napis w belce (liczba, Nr, kolumny) ma ten sam środek — 20 px od dołu
  (Debiuty: jak „Data debiutu”).
- Karty ze starym nagłówkiem (Mecze, Kraje, Kluby, Miasta i stadiony; belka 74 px, liczba wyśrodkowana) — przy
  przebudowie na `KvHeadGroup` + `KvHeadCount`.

## [2026-12-08] Sędziowie — Kartki i karne, widok „Nieneutralni”; poprawki danych sędziów

- Dane (SQL uruchomiony przez użytkownika): scalony podwójny rekord Hermanna Albrechta (Niemcy, mecze 1996 i 2002 —
  zostaje rekord z datą urodzenia 1.09.1961), daty urodzenia Rocchiego, Clattenburga, Juga, Lindhouta, Kefalasa
  i Purcella. Po zmianie: 357 sędziów, 15 bez daty urodzenia.
- Zakładka Kartki i karne (ustalona z użytkownikiem): Mecze · Kartki Polski (żółta | czerwona) · Kartki rywala ·
  Kartki/mecz (obu drużyn) · Karne dla (Polski | Rywala). Konwencja kartek jak u Trenerów (żółte z drugą żółtą,
  czerwone razem z kartkami za drugą żółtą); kartki tylko od 31 maja 1970 r., karne (bez serii) ze wszystkich meczów.
  Kartki/mecz przesunięte przed Karne (w propozycji było na końcu) — stoi obok kolumn kartek, których dotyczy.
  Zbiory piłkarzy Polski i rywali dopiero po wejściu na zakładkę. Rozwinięcie — tylko mecze z kartką albo karnym,
  nazwiska w dymkach. Sumy zgodne z analizą danych: 1472 kartki (Polska 666, rywale 806), 103 karne (57 dla Polski,
  46 dla rywali).
- Widok „Nieneutralni” w pasku „Pokaż” (Ogólne, Kartki i karne) zamiast filtra bocznego (decyzja użytkownika): kraj
  sędziego w dniu meczu = Polska albo kraj rywala; dwie grupy „Z kraju rywala” (17 meczów, 16 sędziów, bilans 9-4-4)
  i „Z Polski” (Werner, Polska–Litwa 1993); na start zwinięte jak kraje (pierwsza wersja miała je otwarte — użytkownik
  wolał zwinięte), przy „Z kraju rywala” „flaga świata” (`WorldFlag`: niebieska z globusem, rozmiar flagi) — bez niej
  nazwa stała krzywo względem „Z Polski” z flagą Polski. Pomysł „listy zdarzeń zamiast rankingu” wycofany — ranking (np. kto
  podyktował najwięcej karnych przeciw Polsce) jest w kolumnach.
- Belka: kolumny kartek z samą ikoną (napisy nie mieszczą się przy 1280 px — kolumna nazwiska 194 px); pierwszy pomiar
  pokazał podpisy „Kartki Polski” / „Kartki rywala” 2 px niżej niż „Karne dla” (przycisk bez linijki tekstu był
  niższy) — napis z niewidocznej spacji wyrównał. Sprawdzone w Edge 1440 / 1280 / 390 px: bez przewijania w bok,
  wszystkie napisy kolumn ze środkiem 20 px od dołu belki, wysokość belki bez zmian (56 / 44 px).
- Dalej: przegląd pozostałych zakładek, potem mapa świata z sędziami.

## [2026-12-08] Kartki zawsze od 1970 r. — bez przełącznika „Po 1970” w Piłkarzach, jedna zasada dla kart

- Pomysł użytkownika: usunąć „Po 1970” z Piłkarze → Kartki, a informację o 1970 r. dać do dymku „Bez żółtej”.
  Zrobione szerzej (po ocenie zagrożeń, zgoda użytkownika): zakładka Kartki liczy zawsze tylko mecze od 31 maja 1970 r.
  — w obu trybach (Polska i Rywale; Rywale nie mieli przełącznika i liczyli wszystkie mecze).
- Dziś zmiana prawie niczego nie przesuwa: w danych jest 11 występów Polaków i 12 rywali sprzed 1970 r. i ani jednej
  kartki z tamtych lat. Ważna po uzupełnieniu składów 1922–1970: bez niej „Bez żółtej” objęłoby wszystkich zawodników
  sprzed 1970 r., a średnie (Śr. na mecz, Żółta/min) u grających przed i po 1970 r. byłyby zaniżone.
- Wspólny moduł `lib/public/cards.ts` (data, opis do dymków, komunikat pustej listy) zamiast trzech kopii stałej
  (Piłkarze, Trenerzy, Sędziowie); na nim też przyszłe kartki na kartach Kraje i Kluby.
- Dymki z dopiskiem o 1970 r.: „Bez żółtej”, kolumna Mecze na Kartkach (pokazuje tylko występy od 1970 r., u zawodników
  z obu epok mniej niż w Ogólnych), Zawodnicy / Mecze / Występy w ramce. Filtry kończące się przed 1970 r. — komunikat
  „Kartki liczone są od 31 maja 1970 r. … filtry nie obejmują żadnego meczu od tego dnia” zamiast „Brak zawodników”
  (Piłkarze, Trenerzy — także pod wykresem Kartek).
- Bez zmian (same liczby kartek, bez średnich i „bez kartki”): Debiuty → Kartki w debiucie, mapa województw
  w Statystykach, strona zawodnika.
- Sprawdzone w Edge: pasek „Pokaż” bez „Po 1970” (wysokość 39,5 px bez zmian), ramka Polski 658 żółtych / 25 czerwonych,
  Rywale 792 / 31, komunikat przy filtrze 1950–1969 (Piłkarze Polski i Rywali, Trenerzy), stary `since1970=1` pomijany.

## [2026-12-08] Mapa świata — kraje sędziów (Sędziowie → Ogólne), wspólny komponent `KvWorldMap`

- Prośba użytkownika: mapa świata z sędziami w tym samym stylu co mapa Polski. Uzgodnione: tylko Ogólne → Wszyscy,
  tylko Sędziowie · Mecze · Pkt/mecz („pozostałe statystyki średnio nadają się na mapę”), dwa ujęcia: Europa (na start)
  i Świat.
- `lib/public/maps/worldMap.ts` — kształty krajów (world-atlas 1:50 mln, bez Antarktydy; Wielka Brytania z home nations,
  Gujana Francuska osobno, Kosowo = KOS, kształty bez kodu ISO zostają lądem) i klasy koloru (`worldMapClasses`, do 5
  różnych wartości — każda osobno, inaczej kwantyle; zero jako wynik dla Pkt/mecz). Testy: 4.
- `components/kadra-v2/KvWorldMap.tsx` — mapa + ranking + szczegóły kraju (wzór: mapa Polski w Piłkarzach), ładowana
  przez `next/dynamic` dopiero po wyborze ikonki mapy (world-atlas ok. 240 KB po kompresji nie trafia do zwykłej paczki).
  Europa: rzut azymutalny równopolowy przycięty do ramki Islandia–Kaukaz–Izrael (ok. 90% meczów to sędziowie z UEFA);
  Świat: Equal Earth. Liczby w krajach, gdy się mieszczą; małe kraje — kółka bez nakładania; NRD — „poza mapą”.
- Mapa Statystyk (`WorldStatisticsMap`) korzysta z tych samych kształtów (usunięte lokalne kopie funkcji).
- Sprawdzone w Edge: oba paski 39,5 px (z ikonką mapy i bez), Europa 42 liczby + 3 znaczniki, Świat 17 + 20, telefon
  390 px bez poziomego przewijania, jasny i ciemny motyw, szczegóły kraju (Niemcy: 21 sędziów, 30 meczów, 1,67),
  powrót do tabeli przy zmianie zakładki i widoku, mapa Statystyk (244 kształty) bez błędów.

## [2026-12-08] Mapy: stałe pole pod mapą zamiast dymka; mapa świata na całą szerokość

- Uwagi użytkownika po pierwszej wersji mapy sędziów: dymek po najechaniu zasłaniał dużą część mapy, poruszał się
  nieprzewidywalnie i przy narożnikach zasłaniał kraj, który chciało się wskazać (256 px dymku przy 505 px mapy; przy
  prawej krawędzi cofany pod kursor). Mapa świata za mała (505×230 px przy 1440 px).
- Decyzje (wszystkie mapy, „ważne dla wielu kolejnych map świata i Europy”): liczby wskazanego obszaru w stałym polu
  pod mapą (`components/kadra-v2/KvMapReadout.tsx`, stała wysokość — 50 px szeroko, 66 px wąsko), także na mapie Polski
  w Piłkarzach. Telefon: pierwsze dotknięcie — pole, drugie — lista (wcześniej pierwsze od razu przewijało do listy).
- Mapa świata na całą szerokość karty, ranking pod nią w dwóch kolumnach, szczegóły kraju w dwóch kolumnach; Europa
  w kadrze 1,6 : 1 (tylko w szerokim pojemniku). Mapa Polski zostaje obok listy (decyzja użytkownika).
- Rozmiary po zmianie: 1440 px — Europa 960×600 (46 liczb w krajach, było 42), świat 960×438 (31 liczb, było 17);
  1280 px — 881×551 / 881×402; telefon 390 px — 338×293 / 338×154 (było 314 — mapa do krawędzi panelu).
- Sprawdzone w Edge: pole 50 px bez wskazania i ze wskazaniem, oba paski 39,5 px, dotyk (emulacja): pierwsze
  dotknięcie — pole bez otwierania listy, drugie — szczegóły; mapa Polski (najechanie, dotyk), jasny motyw, bez błędów.

## [2026-12-08] Skala kolorów map: liczby w naturalnych przerwach, średnie w kwantylach

- Uwaga użytkownika: na mapie sędziów 1–4 miało trzy kolory, a 10–21 jeden. Przyczyna: kwantyle (tyle samo krajów
  w kolorze) przy długim ogonie (32 z 71 krajów ma 1–2 sędziów). Po dopisaniu ok. 500 starszych meczów czołówka urośnie
  (symulacja ×2: najwyższa klasa 19–42).
- Porównane: kwantyle, naturalne przerwy, stałe progi 1-2-5 (przy filtrach cała mapa w 1–2 kolorach, po dopisaniu
  meczów do przestawienia), równe przedziały (44 z 71 krajów w najjaśniejszym kolorze), osobna skala dla ujęcia Europa
  (kraj zmieniałby kolor między ujęciami), więcej klas (paleta 5 kolorów sprawdzona pod daltonizm).
- Decyzja (po analizie map Polski — Zawodnicy, Mecze, Gole, mecze bramkarzy): jedna zasada dla wszystkich map —
  liczby (sumy) w naturalnych przerwach, średnie i procenty w kwantylach. Wspólny lekki moduł
  `lib/public/maps/mapClasses.ts` (Jenks na różnych wartościach z wagami, O(klasy · n²)); `worldMapClasses` i
  `birthMapClasses` z niego korzystają. Testy: 4 nowe (dane sędziów i województw z dnia zmiany).
- Wyniki: Sędziowie 1–2 · 3–5 · 6–9 · 10–15 · 16–21; Mecze sędziów 1–2 · 3–6 · 7–12 · 13–17 · 18–30; Polska — Gole
  1–16 · 17–40 · 41–84 · 85–124 · 125–155, Mecze 1–173 · … · 951–1338, Zawodnicy 1–12 · 13–24 · 25–34 · 35–59 · 60–74.
  Pkt/mecz, Gole na zawodnika i inne średnie — bez zmian.
- Przy okazji: odmiana po liczbie „74 zawodników” / „3 debiutantów” (wcześniej „zawodnicy”, „debiutanci” dla 2–4)
  w mapie Polski, wykresie Debiutów i opisie wykresu karier.

## [2026-12-08] Piłkarze: „nigdy” w kolumnach „co ile minut” (Pusz./min, Żółta/min, Gol/min)

- Uwaga użytkownika: bramkarz bez puszczonego gola miał w Pusz./min „–” i przy sortowaniu od najlepszych był na dole.
  Przyczyna: dzielenie przez zero dawało „brak wartości”, a braki są zawsze na końcu listy.
- Teraz zero zdarzeń przy rozegranych minutach = „nigdy” (wartość nieskończona): przy „najrzadziej” na górze, przy
  „najczęściej” na dole, między sobą po minutach (90 minut bez gola wyżej niż 2). Dymek z minutami. Ta sama zasada
  w Żółta/min (bez żółtej kartki) i Gol/min (bez gola). Bez minut — dalej „–”.
- Sprawdzone w Edge: Bramkarze ▼ — 9 bramkarzy z „nigdy” na górze (Nalepa, Tomala… Bledzewski 2 min na końcu grupy),
  potem Sandomierski 135, Przyrowski 131; ▲ — na dole; Kartki ▼ — Teodorczyk i Włodarczyk (tylko czerwona) na górze;
  telefon bez przewijania w bok.


## [2026-12-08] Pasek „Pokaż”: przełączniki jako pola wyboru, „Wszyscy” to widok

- Uwaga użytkownika: „Wszyscy” raz jest, raz go nie ma; czy to filtr jak „>1”? Przyczyna: widoki (wybór jednego)
  i przełączniki (łączą się z każdym widokiem) wyglądały tak samo, kreska między nimi znika na telefonie, a „Wszyscy”
  pełniło dwie role — widoku i „wyczyść przełączniki” (gasło przy włączonym „>1”, żaden widok się nie świecił).
- Porównanie zrzutów 4 wariantów (pola wyboru, wypukłe guziki, widoki zrośnięte w blok + przerywane ramki, połączenie);
  wybór użytkownika — pola wyboru (`KvViewCheck` w `KvViewBar`): kwadracik przed nazwą, bez tła, zaznaczony zielony
  z ptaszkiem. Koszt ok. 12 px na przełącznik; wysokość paska bez zmian (39,5 px na komputerze i telefonie).
- „Wszyscy” świeci się także przy zaznaczonym przełączniku i go nie wyłącza (Sędziowie, Trenerzy, Piłkarze).
- Sprawdzone w Edge: Sędziowie „Wszyscy” + ☑ „>1” → „Wg krajów” → „Wszyscy” — „>1” zostaje (`?min=1`); Trenerzy ☑ Polacy
  + ☑ „>5”, potem „>1” odznacza „>5”; Piłkarze → Gole ☑ Bez bramkarzy przez Bez gola → Wszyscy; jasny motyw (biały ptaszek);
  telefon — zwinięty pasek z „+N” bez przycięć.

## [2026-12-08] Piłkarze → Kartki: widok „Ukarani” zamiast „Wszyscy”

- Lista Kartek (Polska i Rywale) ma tylko zawodników z co najmniej jedną kartką — „Wszyscy” mówiło nieprawdę. Teraz
  „Ukarani” (dymek: z co najmniej jedną kartką, mecze od 1970 r.); także w pasku karty. Adres bez zmian (`view` domyślny).

## [2026-12-09] Piłkarze → Gole: widok „Z ławki”, wykres dekad, „Z ławki” w widokach „2+”

- Prośba użytkownika: ile goli strzelili zawodnicy z 1. składu, a ile po wejściu z ławki, procenty, gole 2+ rezerwowych.
  Dane: w każdym występie znacznik 1. skład / z ławki — liczone na karcie, bez zmian w bazie i zbiorach.
- Widok „Z ławki” (Polska): Wejścia · Gole | Gole · % z ławki (kolumnę „Gol/min z ławki” użytkownik usunął po
  pierwszym wypchnięciu — niepotrzebna, a nawet myląca; przy remisie goli z ławki teraz mniej wejść wyżej); ramka
  Zawodnicy · Gole z ławki · „% wszystkich goli” (dziś 387 · 118 · 16%); na górze Piątek 6, Buksa 5, Saganowski 5 (wszystkie z ławki).
- Wykres (forma „Wykres”, `SubGoalsChart`): gole według dekad, 1. skład + z ławki, procent nad słupkiem (1981–1990 14%,
  1991–2000 7%, 2001–2010 24%, 2011–2020 13%, 2021– 18%); dekada — liczby w dymku, bez przejścia do tabeli (zasada
  wykresów: bez filtra nakładanego z wykresu).
- Widoki „Gole 2+”, „Asysty 2+”, „Punkty 2+”: pole „Z ławki” (`sub=1`) — 6 meczów z 2+ golami po wejściu (Buksa 3
  z San Marino 2021, Rasiak dwa razy), Wg piłkarzy na górze Rasiak (2).
- Sprawdzone w Edge: komputer, telefon, jasny motyw, Rywale bez widoku i pola.
  Pasek Gole na laptopie 1280 px: „Bramkarze” pod „+1” (1440 px — wszystko w jednym rzędzie).

## [2026-12-09] Mecze → Wg rozgrywek

- Ustalenia z użytkownikiem 2026-12-09 (tabela 9 punktów): wiersz = grupa rozgrywek — MŚ i ME w fazach (turniej /
  eliminacje / baraże, nazwy jak w filtrze „Etap”), Liga Narodów, Towarzyskie, inne rozgrywki pod własną nazwą; kolumny
  jak Wg lat; lata w dymku nazwy; nagłówek „Rozgrywki” = stała kolejność ▼ / odwrotnie ▲; bez drugiej belki
  („Podział” — może po obejrzeniu).
- Dane (dev, 479 meczów bez walkowerów): MŚ — turniej 13 (4-1-8, 10:21), eliminacje 92 (47-18-27), baraże 3 (2-0-1);
  ME — turniej 17 (2-8-7), eliminacje 75 (39-19-17), baraże 2 (1-1-0); Liga Narodów 28 (6-7-15); Towarzyskie 249
  (113-71-65). Filtr MŚ zostawia trzy wiersze MŚ, Etap = Eliminacje — dwa wiersze eliminacji.
- „Według” w grupach (także Wg lat / dekad) w kolejności kolumn: nazwa, Mecze, Z, R, P, +, −, +/− (było: najpierw bramki).
- Sprawdzone w Edge: komputer 1440 px i telefon 390 px; pasek „Pokaż” 39,5 px i belka 56 / 44 px w tym samym miejscu
  co na Wszystkie; telefon bez przewijania w bok, „Wg rozgrywek” na wierzchu paska, reszta pod „+4”.
- Druga runda (uwagi użytkownika): Pkt/mecz w grupach Wg lat / dekad / rozgrywek (MŚ — turniej 1,00, ME — turniej
  0,82, Liga Narodów 0,89, eliminacje ME 1,81 / MŚ 1,73, towarzyskie 1,65). Tabela grup szersza o 5,75 rem (47 → 53 rem):
  z panelem filtrów mieści się od ok. 1225 px (było ok. 1125), przy 1100 / 1024 px wychodzi poza stronę — punkt 2 TODO.
  Ramka zależna od widoku: Dogrywki 3 (0-3-0, 2-2), Po karnych 4 (3 wygrane, 1 przegrana), Walkowery 1 (dla Polski).

## [2026-12-09] Mecze → Frekwencja (pierwsza nowa zakładka karty Mecze)

- Zakres i nazwy ustalone z użytkownikiem 2026-12-09 (tabela 9 punktów): Pokaż — Wszystkie · Wg lat · Wg dekad ·
  „Dom / wyjazd” (nie „Wg miejsca” — sugerowało miasto lub stadion) │ ☐ „Z meczami bez kibiców” (pomysł użytkownika:
  pole wyboru zamiast osobnego widoku, domyślnie bez tych meczów); ramka Mecze · Średnio · Rekord; wykres kropkowy
  ze średnią roczną. Druga linijka wiersza meczu bez trenera i stadionu — także na zakładce Mecze.
- Dane (dev, 2026-12-09): 466 meczów z widzami (474 z meczami bez kibiców — 8 meczów z 0 widzów, IX 2020 – III 2021),
  średnio 23 992, rekord 85 186 (Anglia – Polska, Wembley, 15.10.2013). Dom 214 / 27 750 średnio, Wyjazd 176 / 23 097,
  Neutralny 76 / 15 485.
- Średnia Widzów w Wg lat / dekad na zakładce Mecze też bez meczów bez kibiców (te same liczby na obu zakładkach).
- Dogrywki / Po karnych / Walkowery — decyzja: przejdą do przyszłej zakładki Wyniki (stare adresy `?view=…` — przekierowanie).
- Sprawdzone w Edge: komputer 1440 px i telefon 390 px, jasny motyw; pasek „Pokaż” 39,5 px i belka 56 / 44 px — te same
  na Meczach i Frekwencji (także z wykresem); telefon bez przewijania w bok. Na telefonie „Dom / wyjazd” i pole
  „Z meczami bez kibiców” są pod „+2” (wybrany widok zostaje na wierzchu).
- Wykres (druga runda tego samego dnia, decyzje użytkownika): kropkowy (mecz = kropka, średnia roczna) usunięty —
  zamiast niego słupki średniej w Wg lat (tylko komputer) i Wg dekad, jedna seria naraz (średnich nie da się składać
  w jeden słupek). Belka „Na wykresie”: Dom · Wyjazd i neutralny · Wszystkie = skrót filtra miejsca, na start Dom.
  Dom pokazuje wyraźną historię: lata 90. 6–20 tys., 2001–2011 15–25 tys., od 2012 (stadiony na Euro) 43–54 tys.;
  wyjazdy skaczą z roku na rok (4–49 tys.) zależnie od rywala i turnieju. Kliknięcie słupka — tabela z rozwiniętym
  rokiem / dekadą. Lint: tablice kluczy sortowania jako stałe modułu (React Compiler nie zachowywał `useMemo`).
- Poprawki użytkownika (ten sam dzień): filtr Dom ustawiony przez wykres zdejmowany po wyjściu z wykresu (wraca filtr
  sprzed wykresu; kliknięcie słupka go zostawia); zakładka Mecze **bez kolumny Widzowie** (lista i Wg lat / dekad;
  telefon — na start +/−). Najmniejsza szerokość tabeli Meczów: lista 51 → 45 rem, Wg lat 53 → 47 rem; przewijanie
  w bok (pomiar w Edge): telefon — nigdzie; z panelem filtrów lista mieści się od ok. 1095 px (było ok. 1190), Wg lat od
  ok. 1125 px (było ok. 1220); bez panelu (768–1023 px) — od ok. 835 / 865 px. Przy 1024 px tabele wszystkich kart
  wychodzą poza kartę (od 1024 px `overflow: visible` — dla przyklejonej belki), przy większym nadmiarze przewija się
  cała strona (Piłkarze, Sędziowie, Trenerzy też) — punkt 2 TODO „Szerokości pośrednie”.
- Na później (TODO): mapka na zakładce Frekwencja — pomysł po zatwierdzeniu wykresów.

## [2026-12-09] Mecze — uspójnienie tabeli z kartami wzorcowymi (przed przeglądem zakładek)

- Decyzja użytkownika: najpierw doprowadzić kartę Mecze do mechanizmów kart wzorcowych (Piłkarze, Trenerzy, Sędziowie),
  potem zakładki. Ustalone 2026-12-09: telefon jak w Debiutach, wiersz meczu dalej prowadzi do strony meczu (bez
  rozwinięcia), pasek „Pokaż” także w Najbliższych.
- Belka nagłówkowa: `KvHeadGroup` bez ramek, `KV_HEAD_HEIGHT` (56 px / telefon 44 px; było 74 px), podpisy grup małą
  linijką, „478 meczów” (`KvHeadCount`) w jednej linii z napisami kolumn; wszystkie środki napisów 20 px nad dołem belki
  — jak u Sędziów.
- Wg lat / Wg dekad: zwinięty rok = zwykły wiersz z małą strzałką przy roku, otwarty — tło belki z czerwonym paskiem,
  mecze wcięte (`kvGroupRowClass`; było: każdy rok jako belka z dużym kółkiem).
- Telefon: bez przewijania w bok (było 896 px tabeli na 340 px) — data · „POL – SWE” · wynik z małymi flagami · kolumna
  zmienna z „Według” (na start Widzowie); lata / dekady — rok · Mecze · bilans „7-2-1”; Po karnych — wynik karnych.
- Najbliższe: pasek „Pokaż” z samym „Wszystkie” (tabela nie podskakuje przy zmianie trybu), sortowanie po dacie
  w obie strony. Dziś brak zaplanowanych meczów — układ tej tabeli niesprawdzony na danych.
- Kod: wspólne elementy (`KV_TONE_CLASS`, `KvDiffValue`, `KvHeadGroup`, `KvMobileSort`, `kvGridStyle`) zamiast kopii;
  ramka statystyk bez zmian (w widokach Dogrywki / Po karnych / Walkowery — do ustalenia przy przeglądzie zakładek).

## [2026-12-09] Mecze → Frekwencja: mapa w widoku Dom / wyjazd

- Ustalenia z użytkownikiem 2026-12-09: mapa tylko w widoku Dom / wyjazd (tam jest podział na miejsca), druga belka
  „Na mapie”: Dom · Wyjazd · Neutralny — skrót filtra miejsca jak „Na wykresie” (wejście bez filtra = Dom, po wyjściu
  filtr wraca do stanu sprzed mapy). Dom — mapa województw ze średnią widzów, po wyborze miasta; Wyjazd / Neutralny —
  mapy Europy / świata ze średnią w kraju, po wyborze mecze kraju. Styl jak na istniejących mapach.
- Dane: katalog meczów w formacie 4 (migracja 086) — miasto z województwem i dzisiejszym krajem; kraj na mapie =
  dzisiejszy kraj miasta (Lipsk 1980 → Niemcy, z dopiskiem „W tym mecze w: NRD”). Sprawdzone na produkcji (tylko
  odczyt): 168 miast, 90 krajów, 480 meczów; wszystkie miasta meczów mają dzisiejszy kraj z kodem FIFA. Trzy miasta
  meczów domowych bez województwa (Bełchatów, Grodzisk Wlkp., Wronki) — uzupełnione przez użytkownika w panelu.
- Liczby (dev): Dom — 13 województw (Mazowieckie 34 652 średnio na górze), Wyjazd — 66 krajów (Anglia 73 802),
  Neutralny — 22 kraje (Katar 42 177).
- Kod: wspólne części map z obszarami wydzielone z `KvWorldMap` do `KvMapRegions.tsx` (zestawienie, legenda,
  szczegóły, kafelek); nowa `KvPolandMap` (mapa województw dla dowolnej miary); klasy kolorów obu map w
  `mapClasses.ts`. Mapa Sędziów po zmianie — zrzut bez różnic.
- Sprawdzone w Edge: komputer i telefon; belka „Na mapie” przestawia filtr, wyjście z mapy przywraca filtr sprzed
  mapy. Testy: vitest 181, tsc i eslint bez błędów.
- Wdrożenie: najpierw migracja 086 (bez niej `server.ts` odmawia zapisania katalogu bez nowych pól — karty publiczne
  pokazują błąd wczytania danych), potem kod. Migracja nałożona przez użytkownika 2026-12-09 (sprawdzone odczytem).
- Druga runda (uwaga użytkownika, ten sam dzień): mapy świata bez liczb w krajach i bez kółek przy małych krajach —
  pięciocyfrowe średnie mieściły się tylko w dużych krajach (część krajów z liczbą, część bez, małe z kółkiem — szum).
  Dotyczy wszystkich map świata (także Sędziowie). Mały kraj (poniżej 150 px²) wskazany albo wybrany — pierścień w jego
  miejscu (sprawdzone w Edge: Luksemburg na komputerze i telefonie). Mapy Polski bez zmian.
- Trzecia runda (uwaga użytkownika: przełączanie się nawzajem paska „Na mapie” i filtra w panelu jest mylące, ale
  podobało się łączenie Domu z filtra z mapą wyjazdów): pasek „Na mapie” nie zmienia już filtra — wybiera mecze mapy
  (`mvenue`), doszło „Wszystkie” (kraje ze wszystkimi meczami, Polska jako jeden z nich — 27 714 średnio, na górze
  Anglia 73 802). W widoku Dom / wyjazd przyciski Dom / Wyjazd / Neutralny w panelu nieaktywne z dymkiem (kraj, miasto,
  stadion działają); wybór zostaje w adresie i działa w innych widokach. Sprawdzone w Edge: `venue=HOME` w tym widoku —
  w tabeli trzy grupy (Dom 215, Wyjazd 176, Neutralny 76), bez pigułki; klik w przycisk panelu nic nie zmienia; po
  przejściu na Wszystkie filtr Dom znów działa; pasek „Na mapie” 39,5 px jak „Pokaż” (komputer i telefon, cztery
  przyciski w jednej linii). Wykres („Na wykresie”) zostaje skrótem filtra (użytkownik: wykresy Wg lat / dekad są
  w porządku — tabela tam nie dzieli meczów według miejsca, więc belka-filtr trzyma wykres, tabelę i ramkę razem).
- Mecze w rozwiniętej grupie (uwaga użytkownika): na górze mecz, z którego jest wartość kolumny — „Najmniej” zawsze
  od najmniejszej widowni (było: przy „Najmniej” ▼ od największej, 65 000 na górze w grupie Dom), „Najwięcej” zawsze
  od największej, Średnio i Razem w kierunku sortowania; dotyczy Dom / wyjazd, Wg lat i Wg dekad.

## [2026-12-09] Mecze → Frekwencja: widoki Wg krajów i Wg stadionów

- Decyzja użytkownika: mimo częściowego dublowania (lista pod mapą, przyszła karta Miasta i stadiony) — tabela daje
  więcej niż lista mapy (Mecze, Najwięcej, Najmniej, Razem, sortowanie, mecze po rozwinięciu); bez map i wykresów.
- Dane (dev, 467 meczów z widzami): 70 krajów (53 z ≥ 2 meczami), 192 stadiony (77 z ≥ 2), stadion wpisany przy
  każdym meczu. Na górze: Anglia 73 802 (7 meczów), Wembley 75 191 (6); Polska 27 714 (215), Stadion Narodowy 52 246 (52).
  Pole „>1”: kraje → 450 meczów w ramce, stadiony → 352.
- Sprawdzone w Edge: pasek „Pokaż” 39,5 px (komputer: treść 728 z 986 px; telefon: „Wszystkie · Wg stadionów · >1 · +5”),
  telefon bez przewijania w bok, dymki dawnych państw (Niemcy — NRD, Rosja — ZSRR, Czechy — Czechosłowacja), sortowanie
  A–Z, „Najmniej” ▼ z rozwiniętą grupą, szukaj „narodowy” (3 stadiony). Testy 181, tsc, eslint bez błędów.
- Poprawka (uwaga użytkownika): pozycja na liście na początku wiersza kraju / stadionu (komputer 2,25 rem, telefon
  1,75 rem — tam dłuższe nazwy stadionów ucina wcześniej, pełna nazwa w dymku).

## [2026-12-09] Trenerzy → Zawodnicy: „Zmiany/mecz” → „Rotacja składu”

- Uwaga użytkownika: „Zmiany/mecz” sugerowało zmiany w trakcie meczu (wejścia z ławki), a miara liczy, ilu zawodników
  z 1. składu nie zaczynało poprzedniego meczu trenera. Wybrana nazwa z trzech propozycji (Rotacja składu / Roszady/mecz
  / Zmiany składu) — para z „Wiek składu”. Zmienione wszędzie: kolumna, „Według” („Rotacja składu (zmiany w 1. składzie
  z meczu na mecz)”), ramka, pasek „Na wykresie”, tytuł i oś wykresu, dymek w rozwiniętym meczu, wykres „Polacy
  a zagraniczni”, kolejność na telefonie („największa / najmniejsza rotacja”). Wartości i klucz w adresie (`changesPm`)
  bez zmian. Sprawdzone w Edge: mieści się w kolumnie (6,5 rem), ramce i pasku telefonu.

## [2026-12-10] Ramka pasuje do widoku; „Najmniej” — pierwsze kliknięcie rosnąco

- Zasada użytkownika (zastępuje „widoki grupujące — ramka jak Wszystkie” z 2026-12-09): widok w „Pokaż” może mieć
  własne trzy liczby, jeśli to zasadne; nie każdy musi. Wdrożone: Mecze → Wg rozgrywek — O stawkę 231 · Towarzyskie
  249 · Wielkie turnieje 30 (suma dwóch pierwszych = 480 meczów widoku Wszystkie; w dymku bilans, np. turnieje 6-9-15);
  Frekwencja → Dom / wyjazd — 27 714 · 23 097 · 15 485 (Dom · Wyjazd · Neutralny); Wg krajów — Kraje 70 (z „>1” 53) ·
  Średnio · Rekord; Wg stadionów — Stadiony 192 · W Polsce 32 · Za granicą 160. Wg lat / dekad — bez zmian.
- Sortowanie (uwaga użytkownika: „klikam Najwięcej / Najmniej, a sortuje się odwrotnie, niż czytam”): pierwsze
  kliknięcie „Najmniej” — rosnąco (Wg krajów: Cypr, Hiszpania, Malta, Portugalia — mecze przy 100 widzach), drugie —
  malejąco; „Najwięcej” bez zmian (▼). Wzór: Trenerzy (Wiek, Rotacja składu). Użytkownik pokaże testerom UX.
- Sprawdzone w Edge: komputer i telefon (podpisy mieszczą się w pasku telefonu), błędów brak; tsc i eslint czyste.
- Przegląd ramek kart wzorcowych (użytkownik): Piłkarze → Polska → Występy → Powroty — „Średnia” (średnia najdłuższych
  przerw) nic nie mówiła; teraz Zawodnicy 206 · Powroty 294 · Najdłuższa (Madej, 10 l. 35 dni). W dymku Powrotów:
  68 zawodników wracało więcej niż raz, najwięcej razy (4) — Saganowski, Stolarczyk, Jegor, Kuszczak (od 2000: 135 ·
  189, rekordzista Kuszczak). Pozostałe ramki Piłkarzy, Trenerów i Sędziów — użytkownik uznał za dobre.
- Wypchnięte (da1db11..3325404, wdrożenie Vercela udane; produkcja: match-catalog w formacie 4, wersja 44402).

## [2026-12-10] Mecze → Wszystkie: mapa świata

- Decyzje użytkownika: wykresy i mapy zakładki Mecze w kolejności mapa → Wg rozgrywek → Wg lat / dekad; Dogrywki,
  Po karnych, Walkowery — bez wykresów i map (przejdą do Wyników). Mapa tylko w widoku Wszystkie, kraj rozegrania
  meczu (nie rywala — to karta Kraje), druga belka „Na mapie”: Mecze · Pkt/mecz · Pierwszy mecz.
- Dane lokalne: 481 meczów w 71 krajach (Polska 219 — u siebie, potem Niemcy 14, Francja i Hiszpania po 11); 30 krajów
  z jednym–dwoma meczami. Legenda Mecze: 1–2 · 3–5 · 6–9 · 10–14 · 15–219; Pkt/mecz w kwantylach; Pierwszy mecz —
  stałe epoki (dziś Węgry 1921, reszta od 1987 — brak meczów 1922–1986, liczby same się przesuną). Filtr Wyjazd:
  Anglia i Szwecja po 8.
- Wspólne części map: `MapMetric.fixed` (stałe klasy) i `lowerFirst` (mniej = więcej), `KvMapRegionDetails.lastWidth`
  (szersza ostatnia kolumna — rozgrywki meczu). Mapy Frekwencji i Sędziów bez zmian (sprawdzone).
- Sprawdzone w Edge: komputer i telefon, trzy miary, szczegóły kraju (Niemcy, Hiszpania), błędów brak; tsc, eslint,
  testy (181) czyste.
- Poprawki po obejrzeniu (uwagi użytkownika tego samego dnia):
  * kolory — algorytm ten sam co u Sędziów (naturalne przerwy dla liczb), problemem była Polska: 219 meczów, następne
    Niemcy 14 — sama w najciemniejszym kolorze, pozostałym 70 krajom zostały cztery (1–2 · 3–5 · 6–9 · 10–14 · 15–219;
    30 / 27 / 9 / 4 / 1). Zasada „wartość odstająca” (ponad 3× następna — poza wyznaczaniem klas, najwyższa klasa
    otwarta): 1–2 · 3–4 · 5–6 · 7–9 · od 10 (30 / 21 / 8 / 7 / 4 + Polska); paski zestawienia w skali bez Polski, jej
    pasek z przerwą. Sędziowie i Frekwencja bez zmian (brak wartości odstającej / średnie). Test w `mapClasses.test.ts`;
  * pole z główną liczbą na mapach Europy i świata (wszystkie karty): Europa — lewy górny róg, Świat — lewy dolny
    (w górnym rogu Alaska); tylko szeroko. Sprawdzone w Edge: Mecze, Sędziowie, Frekwencja; telefon — pole ukryte.
  * pole na mapie dwuwierszowe (flaga i kod FIFA / „Mecze: 5”; pełna nazwa w polu pod mapą), w obu ujęciach u góry —
    Świat szeroko z pustym pasem nad lądem (`WORLD_TOP_BAND`, 64 jednostki). Sprawdzone w Edge przy 1024–1920 px:
    pod polem 0 punktów lądu (Świat), 0–1 z 221 (Europa);
  * kraje bez danych z nazwą po wskazaniu (wszystkie mapy Europy i świata): „Uzbekistan · Mecze: 0 · Polska nie grała
    w tym kraju”, z filtrami „… w zakresie filtrów”; średnie i Pierwszy mecz — „–”. Nazwy ze zbioru `countries`
    (migracja 087, `get_public_countries` — 226 krajów z kodem FIFA, ok. 5 KB, pobierany dopiero przy mapie); bez
    migracji mapa działa jak dawniej. Sprawdzone w Edge z danymi z produkcji (zbiór podstawiony): Mecze (Europa,
    Świat, Pkt/mecz z filtrem), Sędziowie, Frekwencja, telefon — dotknięcie szarego kraju („Tunezja · Mecze: 0”).
  * Pkt/mecz usunięte z mapy Meczów (belka „Na mapie”: Mecze · Pierwszy mecz): na mapie miejsc czytało się jak bilans
    z krajem, a to mecze rozegrane w kraju, także z innymi rywalami. Podział: Mecze — „gdzie”, Kraje — „z kim” (mapa
    Kraje według rywala — uwaga w TODO). W szczegółach kraju kafelek Pkt/mecz zastąpiony kafelkiem Miasta (w dymku do
    10 miast z liczbą meczów); stare adresy z `mshow=ppm` otwierają mapę Mecze.

## [2026-12-10] Mecze → Wg lat / Wg dekad: belka „W tabeli” (ludzie okresu)

- Decyzje użytkownika: druga belka tabeli Wg lat / Wg dekad — Bilans · Strzelcy · Występy · Bramkarze · Trenerzy;
  z prawej zawsze liczba meczów okresu; sortowanie po nowych liczbach; rozwinięcie roku / dekady — wiersze osób
  dopasowane do widoku. Strzelcy bez samobójczych, % z wszystkich goli Polski; Występy — remis rozstrzygają minuty,
  potem alfabet; Bramkarze — liczba meczów; Trenerzy — chronologicznie z liczbą meczów.
- Ustalone przy wdrożeniu: nazwa belki „W tabeli” (jak „Na wykresie” / „Na mapie”); remis najlepszych strzelców —
  „+N” z nazwiskami w dymku; bramkarze przy remisie — minuty w bramce; Mecze bez sortowania; w wierszach osób kolumna
  Mecze = mecze strzelca / trenera (u zawodników i bramkarzy pusta — to samo co Występy / W bramce); do 20 osób,
  „Pokaż wszystkich (N)”; ramka statystyk bez zmian.
- Nowy moduł `lib/public/matches/periodPeople.ts` (+ 6 testów): indeks występów po id meczu (odporny na numerację),
  zawodnik = zagrał w barwach Polski, bramkarz = pozycja w meczu. Zbiór `players-poland` (~375 KB) wczytywany tylko
  w widokach zawodników; Trenerzy z katalogu (`polandCoach`, wspólnie prowadzący rozdzieleni).
- Dane lokalne: 480 meczów ze składami — w każdym bramkarz i zawodnicy; 7200 występów Polski.
- Sprawdzone w Edge: cztery widoki (komputer), sortowanie Gole / %, rozwinięcie dekady z „Pokaż wszystkich (46)”,
  dymek remisu („Po 5 goli: Robert Lewandowski, Arkadiusz Milik”), powrót do Bilansu (adres bez `gshow`), przełączenie
  na wykres i z powrotem, telefon (Strzelcy / Występy / Trenerzy, bez poziomego przewijania), jasny motyw; błędów brak.

## [2026-12-10] Mecze → Wg lat / Wg dekad: wykres

- Decyzje użytkownika: forma „Wykres” (Wg lat — komputer, Wg dekad — też telefon), belka „Na wykresie”: Bilans
  (słupki Z / R / P, na start) · Pkt/mecz (linia z kropkami, przerywana średnia) · Rozgrywki (słupki: turnieje MŚ / ME,
  eliminacje z barażami, Liga Narodów, inne, towarzyskie). Wg lat / dekad zrobione przed Wg rozgrywek.
- Nowy komponent `components/matches/MatchesChart.tsx` (wzór: wykres Frekwencji — oś lat z pustymi miejscami, dymek,
  pole pod wykresem na telefonie, kliknięcie → tabela z rozwiniętym rokiem). Adres: `as=chart`, `cshow=ppm|competitions`.
  Wykres nie zmienia filtrów.
- Kolory rozgrywek (`--kv-chart-comp-*`): walidator palety na tle `--kv-row-bg` w obu motywach — sąsiednie odcinki
  ΔE ≥ 12 (ciemny) / ≥ 10,5 (jasny) przy daltonizmie, ≥ 15,9 bez, kontrast ≥ 3 : 1; towarzyskie celowo szare (bez stawki).
- Dane lokalne: 41 lat z meczami (1921, 1987–2026), najwięcej 17 meczów w roku; średnia Pkt/mecz listy 1,60.
- Poprawka przy okazji: dymek wykresu Frekwencji „z tego dekady” → „z tej dekady”.
- Sprawdzone w Edge: komputer (trzy tryby, dymki, kliknięcie → wiersz 2012 w tabeli, Wg dekad), jasny motyw, telefon
  (Wg dekad, bez poziomego przewijania; Wg lat bez ikonki wykresu), błędów brak.

## [2026-12-13] Mecze → Wg lat / Wg dekad → Bramkarze: kolumna %

- Prośba użytkownika: kolumna procentów w widoku Bramkarze. Jak w Występach: mecze w bramce jako część meczów Polski
  w roku / dekadzie (bez walkowerów), także w rozwiniętych wierszach bramkarzy; sortowanie i „Według” na telefonie.
  Bramkarz wpuszczony z ławki liczy się jak ten, którego zmienił — suma w roku może przekroczyć 100% (napisane w dymku).
- Sprawdzone w Edge: Wg lat / Wg dekad, sortowanie po % w obie strony, rozwinięty 2002 (Dudek 46%, Majdan 38%…),
  telefon (Według %, bez poziomego przewijania); błędów brak.

## [2026-12-13] Mecze → Wg miesięcy / Wg dni tygodnia

- Pomysł użytkownika: widoki wg miesięcy, kwartałów, dni tygodnia i godzin, każdy z wykresem. Ustalone w rozmowie:
  widoki w „Pokaż”, nie nowa zakładka (te same wiersze co Wg lat — grupa meczów z bilansem); dwa osobne przyciski
  zamiast jednego widoku z belką „Podział” — przy wykresie z liczbą meczów (Z / R / P) i Pkt/mecz byłyby trzy belki;
  godziny i kwartały odpadły (kwartały sklejają terminy meczów kadry, godziny — decyzja użytkownika).
- Wdrożone: `view=month` / `view=weekday`, kolumny i rozwinięcie jak Wg lat, kolejność kalendarza na start (▲),
  wykres z belką „Na wykresie” jak w latach (Rozgrywki zostawione dla spójności belki), Pkt/mecz jako słupki.
  Nowe pomocnicze `monthOfDate`, `weekdayOfDate`, nazwy miesięcy i dni (`lib/public/matches/periods.ts` + 4 testy).
- Dane lokalne (522 mecze): najwięcej w czerwcu (83), najmniej w lipcu (5); środa — 206 meczów, najlepsza sobota
  (Pkt/mecz 1,97). Mecze ze stanem PARTIAL (np. 1981–1984 bez godzin) nie są publiczne — nie liczą się tu.
- Sprawdzone w Edge: oba widoki (komputer), sortowanie Miesiąc ▲/▼ i Pkt/mecz, rozwinięty czerwiec (od najnowszego),
  trzy tryby wykresu, dymek i kliknięcie słupka (środa → tabela z rozwiniętą środą), przejście z wykresu Wg lat,
  pasek „Pokaż” 39,5 px przy 1440 i 1280 px (mieszczą się wszystkie przyciski), telefon (tabela i wykresy, bez
  poziomego przewijania, „+7” w pasku); błędów brak.

## [2026-12-13] Piłkarze → Rywale: okres przy nazwisku

- Prośba użytkownika: okres za nazwiskiem, jak u Trenerów (Rywale). Lata pierwszego i ostatniego zagranego meczu
  przeciw Polsce, według filtrów (te same `firstDay` / `lastDay` co kolumna Okres w Rozpiętości), w nawiasie za
  flagami, dymek z datami („Mecze przeciw Polsce: 04.09.2020 – 14.11.2025”); telefon — „Okres” jako pierwsza pozycja
  w rozwinięciu. Zakładki z liczbami (Ogólne, Gole, Kartki, Bramkarze, Karne i ET), bez Wieku; Polska bez zmian.
- Sprawdzone w Edge: pięć zakładek z okresem, Wiek bez, Polska bez, dymek (Depay, Klose), telefon (rozwinięcie
  „Okres 2020–2025”, bez poziomego przewijania); błędów brak. Przy 1100 px strona Piłkarzy jest szersza od okna
  (1157 px) także w trybie Polska — tak było już wcześniej (Trenerzy: 1173 px).

## [2026-12-14] Piłkarze → Wiek → Najmłodszy / najstarszy

- Pytanie użytkownika: gdzie i jak liczyć występy jako najmłodszy / najstarszy w drużynie (tylko Polska). Ustalone:
  widok w Wieku (nie nowa zakładka), liczy się „zagrał” (także z ławki — z kadrą meczową rezerwowi bramkarze
  zawyżali „najstarszego”), ten sam dzień urodzenia — obaj, mecz bez daty urodzenia kogoś z grających — pominięty.
- Wdrożone: `view=ageExtremes` — Mecze · Najmłodszy (Mecze · %) · Najstarszy (Mecze · %), sortowanie po każdej
  kolumnie, progi „>1” / „>5”, rozwinięcie z meczami (znaczek, w dymku drugi w kolejności i różnica wieku, wiek),
  ramka Zawodnicy · Najczęściej najmłodszy · Najczęściej najstarszy. Liczenie: `lib/public/players/ageExtremes.ts`
  (+ 4 testy). Rywale — widok niedostępny (wraca „Wszyscy”).
- Dane lokalne (522 mecze, wszystkie z porównaniem): na liście 203 zawodników; najmłodszy — J. Kamiński 20/32 (63%),
  Soczyński 19/30, Olisadebe 17/25; najstarszy — J. Zieliński 34/60 (57%), Glik 29/103, Bąk 26/96; przy „>5”
  procentowo: Pietuszewski 6/6 (najmł.), Nawrocki 21/23 = 91% (najst.). Ex aequo — w jednym meczu (523 na 522).
- Sprawdzone w Edge: komputer (1440 / 1280 / 1100 px — pasek „Pokaż” 39,5 px, przy 1100 progi w „+2”), sortowanie
  po każdej kolumnie, dymki, rozwinięcie, filtr okresu i wyszukiwarka, ramka tej samej wysokości co w innych
  widokach Wieku, adres widoku u Rywali → „Wszyscy”; telefon 390 / 360 px (Najmł. + Najst., „Według”, bez poziomego
  przewijania; przy 360 px skróty drużyn w rozwinięciu bywają ucięte — jak w pozostałych widokach Wieku); błędów brak.

## [2026-12-14] Piłkarze / Trenerzy → Ogólne → „Też trener” / „Też piłkarz”, znaczki T / P

- Prośba użytkownika: ludzie, którzy byli dla Polski (albo przeciw niej) i piłkarzami, i trenerami — statystyki
  osobno według roli i łącznie, na obu kartach (nie wybierać jednej), u Piłkarzy najpierw rola piłkarza. Ustalone:
  widoki „Też trener” (Piłkarze) i „Też piłkarz” (Trenerzy) w Ogólnych; kolumny — mecze, pkt/mecz i gole jako
  piłkarz, mecze i pkt/mecz jako trener, łącznie mecze i pkt/mecz (bez goli); mały znaczek T / P w wierszu jako
  ostatni (za flagą, okresem i innymi znaczkami).
- Ta sama strona: Polska — grał w reprezentacji Polski i był jej trenerem; Rywale — grał przeciw Polsce i był
  trenerem rywala Polski. Liczenie: `lib/public/dualRoles.ts` (+ 5 testów) — występy tylko „zagrał”, łącznie każdy
  mecz raz, punkty 3/1/0 (karne = remis). Znaczek według ról osoby (bez dodatkowego zbioru), dymek z krajem i drogą
  do widoku; w samym widoku dwóch ról znaczek ukryty.
- Wdrożone: grupy kolumn Jako piłkarz / Jako trener / Łącznie (u Trenerów kolejność Jako trener / Jako piłkarz /
  Łącznie), domyślne sortowanie — Łącznie (mecze), dymki pkt/mecz z bilansem roli, rozwinięcie — mecze obu ról od
  najnowszego (znaczki P z minutami i golami, T ze zmiennikiem i współtrenerami), ramka: Zawodnicy / Trenerzy ·
  Mecze jako piłkarz · Mecze jako trener (najpierw rola karty). W widoku bez progów „>1” / „>5” i bez Polaków /
  Zagranicznych. Zbiór drugiej roli wczytywany dopiero po wejściu w widok (Trenerzy Rywale — `players-rivals`).
  Na liście tylko osoby z co najmniej jednym meczem w roli karty w ramach filtrów (np. Piłkarze od 2000 — pusto).
- Dane (bez filtrów): Polska — 6 osób (Urban 57+16, Brzęczek 42+24, Janas 1+51, Pawlak 27+1, Boniek 19+5,
  Majewski 7+2), razem 153 mecze jako piłkarz i 99 jako trener; Rywale — 46 osób (88 + 72), najwięcej Koeman 5+3,
  M. Olsen 1+6. Żadna osoba nie grała i nie prowadziła drużyny w tym samym meczu; mecze trenerów wszystkie
  z wynikiem (pkt/mecz = na rozstrzygnięty).
- Sprawdzone w Edge: komputer 1440 / 1280 / 1100 px (pasek „Pokaż” 39,5 px, ramka 69,8 px, liczby zgodne
  z przeliczeniem, sortowanie po kolumnach, dymki, rozwinięcie), znaczki T / P w Ogólnych, Debiutach, Golach,
  Chronologii i Wieku; telefon 390 px („Piłkarz | Łącznie” / „Trener | Łącznie”, bez poziomego przewijania);
  błędów brak.

## [2026-12-14] Mecze → Wg rozgrywek: belka „W tabeli” i koło

- Uwaga użytkownika: tabela nie pozwalała porównać meczów turniejowych z eliminacyjnymi niezależnie od MŚ / ME;
  druga belka ma podpowiadać, co da się zobaczyć (samymi filtrami też, ale trudniej). Ustalone: belka „W tabeli” —
  MŚ i ME razem (na start) · MŚ i ME osobno · O stawkę / towarzyskie · Fazy turniejów; nazwy przycisków mówią, co
  pokażą (użytkownik odrzucił „Rodzaje”); baraże osobnym wierszem, także baraże Ligi Narodów. Wykres — koło z własną
  belką „Na wykresie” (Mecze · Zwycięstwa · Gole), w miejscu belki tabeli, jak Wg lat / dekad (nie trzy belki naraz).
- Wdrożone: `csplit` / `pshow` w adresie; kategorie wspólne dla tabeli, koła i słupków „Rozgrywki” wykresu lat
  (`components/matches/competitionKinds.ts`, + 3 testy) — na wykresie lat baraże też osobnym odcinkiem (dotąd
  w eliminacjach). Koło (dziś `components/matches/CompetitionChart.tsx`): zawsze „MŚ i ME razem”, przy Meczach pierścień
  Z / R / P, obok zestawienie (liczba · % · Pkt/mecz, przy Golach — gole na mecz), kliknięcie — tabela z rozwiniętym
  wierszem. Nowy kolor baraży `--kv-chart-comp-playoffs` (malina; walidator palety: sąsiednie wycinki ΔE ≥ 10,4 przy
  daltonizmie w obu motywach). Ramka bez zmian (O stawkę · Towarzyskie · Wielkie turnieje).
- Dane (523 mecze): turnieje finałowe 34 (7-10-17, 0,91 pkt/mecz), eliminacje 180 (91-41-48, 1,74), baraże 5 (3-1-1,
  2,00), Liga Narodów 28 (0,89), towarzyskie 276 (1,62); o stawkę 247 (1,54); fazy — grupowa 30 (0,97), 1/8 finału 3,
  ćwierćfinał 1. Turnieje to 7% meczów i 3% zwycięstw.
- Sprawdzone w Edge: cztery podziały (adres, nagłówki, kolejność, sortowanie po Pkt/mecz, filtr „tylko MŚ”), koło
  w obu motywach (Mecze / Zwycięstwa / Gole, wskazanie, kliknięcie → tabela z rozwiniętym wierszem), przejścia tabela ↔
  wykres (podział tabeli zostaje) i między widokami z wykresem; telefon 390 / 360 px bez poziomego przewijania; błędów
  brak. Serwer deweloperski podawał stary globals.css (kolor baraży wstrzyknięty na czas sprawdzenia).
- Tego samego dnia, po obejrzeniu: przełączniki Zwycięstwa / Gole usunięte (uwaga użytkownika — niepotrzebne; koło
  pokazuje tylko mecze z pierścieniem Z / R / P, bez paska „Na wykresie”). Niewidoczny kolor baraży w ciemnym motywie —
  stary globals.css z serwera deweloperskiego (brak zmiennej → czarny wycinek), nie błąd kodu.
- Potem (decyzje użytkownika: „wszystko tak”): belka „Na wykresie” Mecze · Pkt/mecz · Bilans, zawsze „MŚ i ME razem”.
  Pkt/mecz — poziome słupki 0–3 w kolorach rozgrywek z przerywaną średnią wszystkich meczów (1,58); Bilans — słupki
  Z / R / P w % (turnieje 21 · 29 · 50, eliminacje 51 · 23 · 27). Koło i słupki w jednym komponencie
  (`components/matches/CompetitionChart.tsx`, wcześniej `CompetitionPie.tsx`). Sprawdzone w Edge: oba motywy,
  wskazanie i kliknięcie → tabela z rozwiniętym wierszem, telefon 390 / 360 px; błędów brak.

## [2026-12-14] Piłkarze → Występy → Rozpiętość: „% zagranych”

- Prośba użytkownika: procent meczów od debiutu do końca kariery reprezentacyjnej, tylko dla zawodników z co najmniej
  3 meczami. Ustalone (propozycja przyjęta): kolumny w Rozpiętości, nie osobny widok — Rozpiętość mówi, jak długo grał,
  procent, jak często; osobny widok wg procentu miałby na górze krótkie kariery (12 zawodników ze 100%, wszyscy po
  3–6 meczów), a i tak potrzebowałby kolumny Okres. Liczą się występy na boisku (ławka nie); nazwa widoku bez zmian.
- Wdrożone: grupa „Okres gry” — Okres · Rozpiętość · Mecze kadry · % zagranych (telefon: „M. kadry”, „% zagr.”;
  w „Według” i w rozwinięciu). Mecze kadry — od debiutu do ostatniego meczu, oba włącznie, rozegrane, bez walkowerów,
  w zakresie filtrów (te same daty co „Opuszczone” w Powrotach); w dymku procentu „Zagrał w 172 z 216 meczów kadry
  od debiutu do ostatniego meczu”. Poniżej 3 występów — „–”, na końcu. Kolejność na start wg rozpiętości; przy równym
  procencie wyżej więcej meczów. Liczenie: `lib/public/players/teamShare.ts` (+ 5 testów). Rywale (Wiek → Rozpiętość)
  — bez zmian.
- Dane (523 mecze): na liście 352 z 562 zawodników, mediana 36%; Lewandowski 172/216 (80%), Kiwior 50/51 (98%),
  Zieliński 113/152 (74%), Błaszczykowski 109/217 (50%), najniżej Madej 5/158 (3%).
- Sprawdzone w Edge: komputer (oba motywy, sortowanie w obie strony, „–” na końcu, wyszukiwarka, dymki, wykres karier),
  Rywale bez nowych kolumn, telefon 390 px („Według”, rozwinięcie, bez poziomego przewijania); błędów brak.

## [2026-12-14] Uwagi testerów: Mecze → mapa „Z kim grała Polska”, bez „Pierwszego meczu”

- Uwagi testerów (1, 2) i decyzje użytkownika: w Meczach była mapa „gdzie grała Polska”, a nie było „z kim”; mapa
  „Pierwszy mecz” (rok pierwszego meczu w kraju, kolory epok) nieintuicyjna — lepsza byłaby animacja (zapisana
  w TODO przy karcie Kraje: „kolejni rywale Polski”, po uzupełnieniu meczów 1922–1986).
- Wdrożone: Mecze → Wszystkie → Mapa, belka „Na mapie”: Rywale (na start) · Miejsca meczów; `mshow` w adresie tylko
  przy Miejscach, dawne wartości (`first`…) → Rywale. Rywale według dzisiejszego następcy (ZSRR → Rosja): pole pod
  mapą Mecze (pierwszy mecz w dopisku) · Bilans · Pkt/mecz, „W tym mecze z: ZSRR”; Polska bez danych — „Polska — na
  mapie jej rywale”. `KvWorldMap.emptyNote` może być funkcją kraju. Mechanizm stałych klas (`fixed` / `lowerFirst`)
  zostaje dla przyszłej animacji.
- Sprawdzone w Edge: 87 krajów, poza mapą Gibraltar 2 i NRD 2; Rosja 7 meczów 1-4-2, 1,00 pkt/mecz, z ZSRR (walkower
  2022 na liście, bez liczenia); stary adres `mshow=first` → Rywale; telefon 390 px; błędów brak.

## [2026-12-14] Uwagi testerów: nowe wykresy Występów, druga belka przy każdym wykresie

- Uwagi testerów (3, 4) i decyzje użytkownika: wykresy Piłkarze → Występy (Wszyscy, Rozpiętość) nieczytelne —
  zastąpić; przy każdej mapie i wykresie druga belka.
- Wdrożone (także telefon): Wszyscy — „Zawodnicy wg liczby meczów” (`AppsBracketsChart`, przedziały 1 · 2–5 · 6–10 ·
  11–25 · 26–50 · 51–99 · 100+; dziś 98 · 146 · 65 · 104 · 60 · 30 · 7); Rozpiętość — „Okres gry” (`CareersChart`
  przepisany: pasek od debiutu do ostatniego meczu, kropka przy jednym meczu, długość „18,2 l.”, po 20 wierszy).
  Druga belka: Debiuty — Debiutanci · Średni wiek (jeden panel zamiast dwóch, `cshow=age`); Gole → Z ławki — Gole ·
  % z ławki (`cshow=share`); wykresy z jedną miarą — jeden zapalony przycisk z nazwą (Występy, Trenerzy: Długość
  kadencji · Bramki na mecz · Kartki na mecz; Trenerzy → Ogólne na telefonie — „Polacy a zagraniczni”). Zasada
  w dokumentacji (sekcja 18).
- Sprawdzone w Edge: komputer i telefon 390 px (bez poziomego przewijania), belki 39,5 px, `cshow` w adresie; błędów
  brak.

## [2026-12-14] Piłkarze → Gole → „Najszybsi” (10 / 20 / 30 / 50 goli), migracja 088

- Uwaga testera (6) i decyzja użytkownika: kto najszybciej strzelił 10, 20 itd. goli — według meczów i minut, z migracją.
- Migracja 088 (`get_public_players_data()`, klucz `goalMinutes` w części Polska): minuta każdego gola w czasie gry
  strzelca — od wejścia na boisko, jak `minute_count` (wejście w minucie m liczy się od m − 1; bez doliczonego czasu).
  Sprawdzenie tylko do odczytu: 779 goli w 684 występach, każde wejście z ławki ze zmianą w danych, liczby goli zgodne
  z `facts`; czas treści funkcji (EXPLAIN ANALYZE) 3,84 s → 4,23 s (limit roli ~8 s).
- Wdrożone: widok „Najszybsi” (tylko Polska), drugi pasek 10 · 20 · 30 · 50 goli (`ng`), kolumny „Do N. gola”: Mecze ·
  Minuty · Mecz · Wiek; na start Mecze rosnąco („najszybciej”), przy równych mniej minut; ramka Zawodnicy · Najmniej
  meczów · Najmniej minut; rozwinięcie — mecze z golami do N-tego („16.–19. gol”). Filtry działają (N-ty gol w zakresie);
  bez progów i przełączników bramkarzy. Liczenie `lib/public/players/fastestGoals.ts` (+ 5 testów), dekoder (+ 1 test).
  Bez migracji minuty „–”, reszta działa.
- Dane (z podstawionymi minutami): 10 goli — 20 zawodników; Olisadebe 12 meczów / 875 min, Frankowski 16 / 683 (najmniej
  minut), Leśniak 18; 20 goli — Smolarek 46 / 3041, Lewandowski 62 / 4336, Błaszczykowski 99 / 7289; 50 goli —
  Lewandowski 90 / 6771. O stawkę, 10 goli: Juskowiak 14 meczów.
- Sprawdzone w Edge: komputer i telefon 390 px (paski 39,5 px, bez poziomego przewijania), sortowanie po minutach,
  progi, rozwinięcie, powrót do „Wszyscy” (próg znika z adresu), dane bez klucza (minuty „–”); błędów brak.
- Migracja 088 nałożona przez użytkownika tego samego dnia (wersja danych 46593): `goalMinutes` z bazy identyczne
  z danymi użytymi do sprawdzenia (684 występy, 779 goli, zgodne z `facts`; u Rywali pusta lista); widok w Edge na
  żywych danych — te same liczby, błędów brak.
- Po wdrożeniu pasek „Pokaż” Goli nie mieścił się na komputerze („+1”; przy szerokości od 1440 px brakowało 37 px).
  Decyzja użytkownika: krótsze nazwy — „Najszybciej” → „Najszybsi”, przełączniki „Bez bramkarzy” / „Bramkarze” →
  „W polu” / „W bramce” (dokładniejsze: liczą mecze zagrane w polu / w bramce, nie wykluczają osób). Razem 50 px — zapas
  13 px. Przy ok. 1280 px „+1” był już wcześniej i zostaje.

## [2026-12-14] Piłkarze → Gole: trzy widoki „2+” w jednym — „2+ w meczu”

- Decyzja użytkownika (po „+1” na pasku „Pokaż” Goli): zamiast trzech przycisków „Gole 2+” / „Asysty 2+” / „Punkty 2+”
  jeden — „2+ w meczu”; pod nim dwa paski: „2+ w meczu” (Gole · Asysty · Punkty + 3+ · 4+ · Klasyczne · Z ławki)
  i „W tabeli” (Mecze · Piłkarze — dawne „Wg meczów” / „Wg piłkarzy”).
- Zmiana miary zachowuje tabelę, próg (poza „Klasyczne”, które jest tylko przy Golach) i „Z ławki”; ponowne kliknięcie
  „2+ w meczu” na „Pokaż” nie zmienia miary. Adres bez zmian (`view=goals2|assists2|points2`, `mg`, `mc`, `sub`) —
  stare linki działają.
- Pasek „Pokaż” Goli mieści się na komputerze: zapas 133 px przy 1440 px i 54 px przy 1280 px (wcześniej −66 px,
  „+1”). Na telefonie jak na innych paskach — „+N”.
- Sprawdzone w Edge: trzy paski po 39,5 px, podpisy w jednej linii; przełączanie miar, progów, tabeli i „Z ławki”;
  stary adres `view=assists2&mg=player`; telefon 390 px bez poziomego przewijania; błędów brak.

## [2026-12-14] Nowa karta „Okrągłe liczby”, w menu zamiast Polski i Statystyk (+ „Serie”), migracja 089

- Uwaga testera nr 5 („jubileusze”: strzelec 100. gola, sędzia i trener 100. meczu, 100. mecz) i decyzje użytkownika:
  elastycznie (50. stadion, 100. miasto…), jedna nowa karta w miejscu kart Polska i Statystyki, nazwa „Okrągłe liczby”
  („Jubileusze” — zbyt szumna), obok w menu karta „Serie” (na razie pusta strona).
- Wdrożone: `/milestones` — zakładki Reprezentacja (Mecze · Zwycięstwa · Gole · Rywale), Piłkarze (Występy · Gole,
  z wiekiem), Trenerzy (Mecze · Zwycięstwa), Sędziowie (Mecze), Miejsca (Stadiony · Miasta · Kraje — nowe); pasek
  „Co ile” (5 · 10 · 25 · 50 · 100). Numeracja w zakresie filtrów Rozgrywki / Rywal / Miejsce, Okres tylko zawęża
  listę. Ramka: Na liście · suma · „Do 600.” (osoby: Najwięcej). Liczenie `lib/public/milestones/milestones.ts` (+ 8 testów).
- Menu: grupa „Ciekawostki” (Okrągłe liczby, Serie) zamiast „Polska” (Polska, Statystyki). Usunięte strony `/poland`
  i `/statistics` z komponentami (`components/statistics/*`, `lib/db/polandStats.ts`, część `lib/db/statistics.ts`);
  stare adresy → `/players?as=map` i `/matches?as=map`; `revalidatePath('/statistics')` w akcjach admina usunięte
  (tag `public-statistics` zostaje — używa go strona kraju). Funkcje SQL tamtych stron zostały w bazie.
- Migracja 089 (`get_public_players_data()`, klucz `teamGoals` w części Polska): gole Polski w meczu po kolei — strzelec
  N-tego gola. Sprawdzenie tylko do odczytu: 524 mecze, 791 goli (12 samobójczych rywali, 0 bez strzelca), w każdym
  meczu tyle goli w zdarzeniach, co w wyniku. Pierwsza wersja łączyła gole z listą osób przez CTE — planer wybrał pętlę
  zagnieżdżoną (5,39 s); słownik osób w jsonb — 4,91 s (088 przy pomiarze: 4,23 s; limit ok. 8 s).
- Dane (wersja 46647, strzelcy z podstawionego zbioru): 500. mecz — Chorwacja – Polska 1:0 (2024; Probierz, sędzia
  Letexier), 100. mecz w danych — Egipt – Polska 4:0 (1991); 200. zwycięstwo — Bośnia i Hercegowina 3:0 (2020);
  700. gol — Damian Szymański (Anglia 2021), 750. — Lewandowski (Francja, Euro 2024); 5. mecz z Niemcami — 2014;
  Lewandowski: 50. / 100. / 150. występ — 2012 / 2018 / 2024; 200. stadion — Bolonia (2018). Liczby reprezentacji
  i miejsc przestawią się same po uzupełnieniu meczów 1922–1986.
- Sprawdzone w Edge: wszystkie zakładki i miary, filtr rywala i okresu, wyszukiwarka, sortowanie po wieku; paski
  39,5 px; telefon 390 px bez poziomego przewijania; błędów brak.

## [2026-12-15] Okrągłe liczby: jubileusze reprezentacji, nie osób; pozycja 1., „Pokaż ostatni”, grupy „+X”

- Uwagi użytkownika po pierwszej wersji: na listach brakuje pozycji 1.; na pasku „Co ile” przycisk „Pokaż ostatni”;
  bez co 5 i co 25 („liczy się to, co jest interesujące i sprawdzane, nie równe odstępy”); w zakładkach z osobami
  nie jubileusze poszczególnych osób, tylko reprezentacji — kto był 50. sędzią, 10. trenerem Polski, 50. trenerem
  rywali. Przemyślany układ (propozycja przyjęta): karta zostaje (zakładki w sześciu kartach rozproszyłyby liczby,
  filtr działałby tylko na liście meczów), zakładki według tego, co liczymy — Mecze i gole · Ludzie · Rywale
  i miejsca; w Ludziach także Strzelcy; kilku nowych w jednym meczu — „+X” i alfabetycznie.
- Wdrożone: Mecze i gole (Mecze · Zwycięstwa · Gole), Ludzie (Reprezentanci · Strzelcy · Trenerzy Polski · Trenerzy
  rywali · Sędziowie, z wiekiem w dniu pierwszego meczu), Rywale i miejsca (Rywale · Stadiony · Miasta · Kraje);
  „Co ile”: 10 · 50 · 100 + pole „Pokaż ostatni” (`last=1`); zawsze pozycja 1. Liczenie: `countNewGroups` (tury
  kandydatów w meczu — kolejność tur znana, w turze nie; nowi jednej tury = grupa z kolejnymi numerami), `countMilestones`
  z pozycją 1. i ostatnią; usunięte liczby osób (`countPersonMilestones`, „Najwięcej”). Strzelcy w jednym meczu —
  w kolejności goli (089), reszta jedną grupą. Nagłówki Mecz / Trener / Sędzia / Rok bez sortowania, w linii z Nr.
- Migracja 089 nałożona przez użytkownika (zbiór 46660): 524 mecze, 792 gole (12 samobójczych rywali), w każdym meczu
  tyle goli w `teamGoals`, co w wyniku; 685 par mecz–strzelec zgodnych z golami w występach.
- Dane (wersja 46660): 524. mecz — Polska – Szwecja 1:1 (17.11.2026, Urban, sędzia Zwayer); 230. zwycięstwo — Rumunia
  6:0; 700. gol — Buksa (San Marino 2021), 792. — Benedyczak; 510 reprezentantów (500. — grupa czterech debiutantów
  z Ukrainą 31.05.2026, 1. i 10. — jedenastka z 1921), 187 strzelców, 24 trenerów Polski (1. — Pozsonyi
  i Szkolnikowski), 313 trenerów rywali (300. — Haberli), 399 sędziów, 87 rywali, 221 stadionów, 187 miast, 77 krajów.
  Numery trenerów i sędziów zgodne z Nr w kartach Trenerzy i Sędziowie (Urban 24, Hagi 313, Gishamer 399).
- Sprawdzone w Edge: wszystkie miary, „Pokaż ostatni”, filtr rywala, sortowanie po wieku, rozwinięcie grupy „+10”;
  paski 39,5 px; nagłówki w jednej linii; telefon 390 px bez poziomego przewijania (trzecia zakładka pod „+1”); błędów
  brak. Testy: milestones 11/11.

## [2026-12-15] Numeracja ex aequo w całym serwisie; numer trenera w zastępstwie; migracja 090 (minuty wejścia)

- Decyzje użytkownika: kto pojawia się w tym samym momencie, ma ten sam numer, następny pomija zajęte miejsca
  (jedenastka z 1921 — nr 1, następny debiutant — nr 12). Wyjątki: strzelcy w kolejności goli; brak minuty u nowego
  zmiennika — wszyscy nowi zmiennicy meczu jednym numerem; trener w zastępstwie dostaje numer (opisuje osobę), ale nie
  kadencję (uwaga testerów: „Czemu Blaut nie ma numeru?”; przypadek Ćmikiewicza — zastępstwo w 1991, własna kadencja
  w 1993). Wyświetlanie: Debiuty — wszyscy ze wspólnym numerem; Okrągłe liczby — „499. ex aequo · Wójcik +1”.
- Wdrożone: `lib/public/numbering.ts` (`numberInOrder`, `numberGroups`) — wspólne dla trenerów Polski i rywali,
  sędziów, debiutantów (`lib/public/players/debuts.ts`) i Okrągłych liczb (`countNewGroups` — miejsca grupy, numer
  pierwszego); trenerzy Polski numerowani od pierwszego meczu, także w zastępstwie (`substituteOnlyCoaches` — „Z”,
  dymek „numer ma, kadencji nie”; Chronologia — numer i „Z”); Trenerzy Polski w Okrągłych liczbach z zastępstwami;
  `PlayerRow.subOn` i klucz `subOn` w podziale zbioru; `comparePeopleByName` (alfabet w grupie).
- Migracja 090 (`get_public_players_data`, część `poland`: `subOn` — minuta i doliczona ostatniej zmiany wejścia
  zawodnika w meczu) — **do nałożenia przez użytkownika**. Pomiar na produkcji (tylko odczyt): EXPLAIN 7452 wobec
  7446 dla 089; EXPLAIN ANALYZE treści funkcji 5,69 s wobec 5,52 s dla 089 (limit ok. 8 s); 2038 wejść z ławki. Klucz
  `subOn` dodaje ok. 2 tys. krótkich wierszy do części `poland`.
- Dane (wersja 46660 + minuty z zapytania 090): wszystkie 257 debiutów z ławki mają minutę zmiany (żaden zawodnik
  nie ma dwóch wejść w meczu); 510 debiutantów → 375 numerów, 67 grup (15 — ta sama minuta z ławki); 215 z 510 numerów
  w Debiutach się zmienia; 500. reprezentant — grupa 499. (Wójcik, Żukowski, 46'); bez minut 298 numerów (499. —
  czterech zmienników z Ukrainą). Trenerzy Polski: 25 (Blaut 4., Ćmikiewicz 7., 10. — Pawlak, Urban 25.). Strzelcy:
  ani jednej pary nowych strzelców z tą samą minutą pierwszego gola w meczu.
- Sprawdzone w Edge (z podstawionym zbiorem z `subOn`): Debiuty, Okrągłe liczby (Reprezentanci, Trenerzy Polski,
  rozwinięcie „+10”), Trenerzy (Ogólne, Chronologia, dymki numeru i okresu); błędów brak. Poprawione przy okazji:
  podwójna kropka w dymku „+X”, dymki zastępstw u trenera tylko w zastępstwie („Zastępstwo”, „Mecz w zastępstwie …
  nie przerywa”). Testy: 235/235, tsc i eslint bez uwag.

## [2026-12-15] Okrągłe liczby: cztery zakładki (Mecze · Ludzie · Rywale · Miejsca), gole stracone; migracja 091

- Migracja 090 nałożona przez użytkownika (zbiór 46661): `subOn` — 2038 wejść z ławki; Debiuty — 375 numerów,
  499. Wójcik i Żukowski, jak w symulacji.
- Decyzje użytkownika: „Rywale i miejsca” rozdzielone na Rywale i Miejsca (brakowało „kto strzelił Polsce 100. gola”;
  trenerzy rywali przeniesieni z Ludzi do Rywali; kraje, w których graliśmy, zostają w Miejscach); „Mecze i gole” →
  „Mecze”, w Rywalach miara „Reprezentacje”; nowa miara Strzelcy rywali.
- Wdrożone: zakładki Mecze (Mecze · Zwycięstwa · Gole) · Ludzie (Reprezentanci · Strzelcy · Trenerzy Polski ·
  Sędziowie) · Rywale (Reprezentacje · Gole · Strzelcy rywali · Trenerzy rywali) · Miejsca (Stadiony ·
  Miasta · Kraje); Wiek i sortowanie po wieku według miary (`PERSON_MEASURES`); `players-rivals` wczytywany przy
  Golach rywali i Strzelcach rywali; `decodeTeamGoals` dla obu części. Po uwagach użytkownika: „Gole stracone” →
  „Gole” (myliło); komórka meczu wypełnia kolumnę — flagi i wynik w jednej linii w każdym widoku (zmierzone w Edge
  przy 1440 i 1100 px: jedno położenie na widok; wcześniej w Meczach i Zwycięstwach wynik stał za nazwami drużyn).
- Telefon (pomiar szerokości zakładek w Edge): „Mecze i gole” 131 px, „Mecze” 95, „Ludzie” 97, „Rywale” 101,
  „Miejsca” 103, „+N” 40, rząd 358 px przy 390. Z „Mecze i gole” — dwie zakładki i „+2”, z „Mecze” — trzy i „+1”
  (390 i 414 px), 360 px — dwie i „+2”.
- Dane (tylko odczyt): gole zaliczone rywalowi — 558 + 41 z karnych + 15 samobójczych Polaków = 614, każdy ze strzelcem;
  w każdym z 524 meczów liczba goli zgodna z wynikiem; 505 strzelców rywali. Okrągłe: 1. gol stracony — Szabó (1921),
  100. — Rotariu (1990), 500. — Jorginho (2018), 600. — Hoxha (2026), ostatni 614. — Hugo Larsson; 100. strzelec
  rywali — Papin (1991), 500. — Nygren (2026).
- Migracja 091 (`teamGoals` w części rivals) — **do nałożenia przez użytkownika**. Pierwsza wersja: 12,4 s (EXPLAIN
  ANALYZE treści funkcji) — sortowanie goli niosło w każdym wierszu słownik osób rywali (165 MB na dysku). Poprawka:
  numer strzelca liczony przed sortowaniem (także po stronie Polski): 5,29 s (090 — 5,69 s); gole rywali 22 ms,
  gole Polski 9 ms (było ok. 150 ms). EXPLAIN 7672 wobec 7452 dla 090.
- Sprawdzone w Edge (z podstawionym `players-rivals` z kolejnością goli z bazy): wszystkie zakładki i miary, sortowanie
  po wieku w Strzelcach rywali, telefon 414 / 390 / 360 px bez poziomego przewijania; bez podstawienia (przed 091) —
  „–” z dymkiem o migracji i wspólne numery strzelców rywali jednego meczu; błędów brak. Testy 235/235, tsc i eslint
  bez uwag.
- Migracja 091 nałożona przez użytkownika (zbiór 46662), sprawdzone na żywo: część rivals — 341 meczów z golami,
  614 goli (15 samobójczych Polaków), 0 bez strzelca, w każdym meczu liczba zgodna z wynikiem, 505 strzelców (100. Papin,
  500. Nygren); część poland po przebudowie bez zmian (792 gole, 12 samobójczych, 187 strzelców, 700. Buksa). Karta
  w Edge bez podstawionych danych — strzelcy przy golach rywali, błędów brak.

## [2026-12-15] Okrągłe liczby: prognoza w ramce zamiast „Na liście”

- Uwaga użytkownika: pierwsza liczba ramki („Na liście” — liczba wierszy przy wybranym kroku) nie jest statystyką.
  Propozycje z danymi: „W 2026”, tempo, prognoza, „Najwięcej w roku”; użytkownik wybrał prognozę.
- Wdrożone: ramka Suma · Do N. · Prognoza; `forecastMilestone` / `forecastWindowStart` (`lib/public/milestones`,
  testy 16/16) — tempo z 5 lat przed ostatnim meczem w danych, w zakresie filtrów numeracji; przy kolejnych nowych
  liczba sprzed okna tym samym liczeniem (`countNewGroups` na meczach do początku okna).
- Prognozy (zbiór 46662, krok na start): 600. mecz — 2033, 250. zwycięstwo — 2031, 800. gol — 2027, 600. reprezentant —
  2038, 200. strzelec — 2031, 30. trener Polski — 2033, 400. sędzia — 2027, 90. reprezentacja — „–” (bez nowych od
  5 lat), 700. gol rywali — 2032, 550. strzelec rywali — 2030, 350. trener rywali — 2033, 250. stadion — 2042,
  200. miasto — 2039, 80. kraj — 2034. Sprawdzone w Edge (komputer i telefon 390 px), błędów brak.

## [2026-12-15] Pomiar wczytywania zbiorów na każdej karcie; migracja 092 (hat-tricki w zbiorze piłkarzy)

- Pomiar na produkcji (zbiór 46662, 524 mecze; porównanie z 2026-11-26 — 430 meczów). Rozmiary br / surowe:
  `match-catalog` 40 / 122 KB; `players-poland` 95 / 438 KB (fakty 317 KB, 10 156); `players-rivals` 279 / 805 KB
  (osoby 526 KB, 5 287; fakty 251 KB); `coaches` 20 / 50; `referees` 21 / 49; `player-clubs-poland` 48 / 176;
  `player-clubs-rivals` 187 / 409; `search-index` 405 / 865 KB (osoby 531 KB, miasta 195 KB); `player-birthplaces`
  20 / 43; `countries` 2 / 5. HTML karty 7–9 KB br (26.11: 37–90 KB), JS na telefonie ok. 170–210 KB br.
- Czasy pobrania zbioru: z CDN 0,1–0,3 s; z pamięci serwera (ta sama wersja, nowy adres) 0,2–0,9 s; na zimno (pierwsze
  pobranie po zmianie danych): piłkarze 6,4–8,0 s, sędziowie 3,2 s, kluby piłkarzy 2,0 s, trenerzy i wyszukiwarka
  1,7 s, katalog meczów 0,35 s. Wersja danych 39 801 → 46 662 od 26.11 (podbicie przy każdym poleceniu SQL); po zapisie
  w panelu admina zbiorów nikt nie przelicza — robi to pierwszy odwiedzający.
- Karty w Edge (do pojawienia się wierszy tabeli, CDN rozgrzany): komputer 0,4–0,8 s; telefon 4G (procesor ×4)
  0,9–1,4 s; słaby 4G (1,6 Mb/s, 150 ms) 3,0–4,9 s — Mecze, Kraje, Miasta 3,0–3,2 s (40 KB), Trenerzy, Sędziowie,
  Okrągłe liczby 3,2–3,3 s (60 KB), Piłkarze 3,9–4,0 s (136 KB), Kluby 3,8 s (184 KB), Okrągłe liczby → Rywale
  4,9 s (340 KB); ok. +0,6 s na 100 KB. Dekodowanie i rysowanie po nadejściu danych ≤0,1 s na komputerze, ≤0,5 s na
  spowolnionym telefonie — kosztem są bajty i liczenie na zimno, nie przeglądarka.
- Szacunek zbioru „podsumowanie meczu”: w 524 meczach ok. 7 tys. zdarzeń (1 406 goli obu drużyn, ok. 1 550 kartek,
  ok. 4 tys. zmian, ok. 60 karnych), ok. 400 Polaków i 2–2,5 tys. zawodników rywali — ok. 45 KB br (bez zmian
  ok. 20 KB), na zimno poniżej 0,5 s (podobne fragmenty funkcji piłkarzy — ok. 20 ms); oba zbiory piłkarzy to 374 KB
  i 6–8 s.
- Funkcja piłkarzy (EXPLAIN ANALYZE treści): 5,3 s, z tego hat-tricki (085) 2 s — planer szacuje `part_facts` na
  1 wiersz i łączył je z `match_poland` pętlą (17 898 występów × 524 mecze). Koszt rośnie z kwadratem liczby meczów:
  przy ok. 880 meczach ok. 11 s całość, a `service_role` ma limit 8 s (`statement_timeout` roli `authenticator`).
- Migracja 092: `facts` niesie `match_id`, hat-tricki, minuty goli i wejścia
  z ławki łączą się ze zdarzeniami po `match_id`. Hat-tricki 2 038 → 41 ms, całość 5,27 → 3,75 s. Wynik sprawdzony:
  treści 091 i 092 w jednym zapytaniu tylko do odczytu — identyczny jsonb (1 584 934 znaki, 5 + 2 hat-tricki,
  685 wpisów minut goli, 2 038 wejść z ławki).
- Migracja 092 nałożona przez użytkownika (zbiór 46663), sprawdzone na żywo: pierwsze pobranie po zmianie (MISS,
  liczenie w bazie) — `players-poland` 4,39 s (było 6,38 s), `players-rivals` 3,84 s (było 8,05 s); drugie z CDN
  0,14–0,18 s. Oba zbiory identyczne z wersją 46662 poza numerem wersji (5 + 2 hat-tricki, 685 minut goli,
  2 038 wejść z ławki, 387 + 341 meczów z golami po kolei).
- Kolejność (decyzja użytkownika): 092 → rozgrzewanie zbiorów po zmianach w adminie → „podsumowanie meczu” → zakładki
  Meczów; później podział osób rywali i wyszukiwarki, osobne wersje dla grup (TODO, punkt 0a).

## [2026-12-15] Przegląd: Okrągłe liczby i numeracja ex aequo zaakceptowane; rozgrzewanie zbiorów odłożone

- Użytkownik i testerzy: karta Okrągłe liczby (cztery zakładki, prognoza w ramce) oraz numeracja ex aequo z numerem
  trenera w zastępstwie — w porządku, bez uwag; punkty zdjęte z TODO.
- Rozgrzewanie zbiorów po zmianach w adminie odłożone do publicznego startu (decyzja użytkownika): po 092 pierwsze
  wejście po zmianie czeka najwyżej ok. 4 s, a przeliczanie wszystkich zbiorów przy dzisiejszym ruchu to więcej pracy
  bazy niż liczenie na żądanie (budżet operacji dyskowych — przeliczanie po zapisie wyłączone 2026-11-28). Punkt
  w TODO → „Później”.

## [2026-12-15] Mecze → Frekwencja: „Rekord” zamiast „Najwięcej”, Rekord i Najmniej sortowane w jedną stronę

- Uwaga użytkownika i testerów (po zmianie z 2026-12-10 — „Najmniej” od najmniejszej przy pierwszym kliknięciu):
  nadal niezrozumiałe. Kolumny „Najwięcej” i „Najmniej” opisują jeden mecz grupy, a czytano je jak opis całego wiersza
  („rok z największą widownią”); drugie kliknięcie „Najwięcej” dawało „lata, w których największy mecz był
  najmniejszy” — wyglądało jak sortowanie po sąsiedniej „Najmniej”.
- Wdrożone: „Najwięcej” → „Rekord” (rekord frekwencji = jeden mecz; także w dymku obszaru mapy Dom / wyjazd i dymku
  wykresu Wg lat / dekad; ramka miała już „Rekord”); Rekord zawsze od największej widowni, Najmniej zawsze od
  najmniejszej (`FIXED_DIR`) — ponowne kliknięcie nic nie zmienia, stary adres z odwrotnym `dir` daje ten sam kierunek;
  na telefonie przy tych statystykach w „Według” bez przycisku kolejności (`KvMobileSortOption.fixed`). Średnio i Razem
  — jak dotąd, w obie strony.

## [2026-12-15] Mecze → Wyniki (nowa zakładka), zbiór „podsumowanie meczu” (migracja 093), wykres Zwycięstwa / porażki

- Propozycja zakładki Wyniki w tabeli 9 punktów — użytkownik: „przygotuj to, co proponujesz” plus dwa wykresy. Decyzje
  (pytania): remisy na wykresie w górę i w dół — **na środku osi**; ten wykres — **obok Bilansu w Meczach** (Wg lat /
  Wg dekad → „Na wykresie”); wykres Pkt/mecz w latach — **wystarczy obecny**.
- Dane: `get_public_match_summary()` (migracja 093, nałożona przez użytkownika 2026-12-15) — gole po kolei (minuta, doliczona,
  drużyna, rodzaj, strzelec) i wynik do przerwy z `tbl_Matches`; mecze statystyk bez walkowerów. Sprawdzone tylko do
  odczytu: wszystkie 524 mecze mają gole zgodne z wynikiem i wynik do przerwy zgodny z golami do 45. minuty, każdy gol
  ma minutę. EXPLAIN ANALYZE 307 ms; 710 osób, 1406 goli, 72 KB (ok. 27 KB br). Bez podbicia wersji (nowy zbiór).
  Przebieg z perspektywy Polski — `lib/public/matches/results.ts` (9 testów).
- Liczby (wszystkie mecze): do przerwy prowadzenie 149-29-5 (81% utrzymane), remis 69-89-49, strata 12-21-101 (25%
  odrobione); pierwszy gol Polski 210-56-17 (74% zwycięstw), rywala 20-35-138 (10%), bez goli 48; odwrócone 67 (23 Z,
  44 R), roztrwonione 76 (17 P, 59 R); końcówki 47 (24 zyskane, 23 stracone — gol, który ustalił wynik, nie ostatni
  gol: stąd 47, a nie 46); 39 różnych wyników, najczęstszy 1:1 (60).
- Wdrożone: zakładka Wyniki (Wszystkie · Do przerwy · Pierwszy gol · Odwrócone · Roztrwonione · Końcówki · Wg wyniku ·
  Dogrywki · Po karnych · Walkowery), rozwinięcie meczu gol po golu, wykresy `ResultSplitChart` (słupki 100%)
  i `ScoreGridChart` (siatka wyników; w jasnym motywie ciemny napis na szarości i czerwieni — `--kv-chart-*-ink`,
  biały miał kontrast < 3:1), ikonka `ScoreboardIcon`, w Meczach Wg lat / dekad → „Zwycięstwa / porażki”
  (`MatchesChart`, `cshow=updown`). Dogrywki / Po karnych / Walkowery zniknęły z zakładki Mecze; stare adresy otwierają
  Wyniki.
- Sprawdzone w Edge z podstawionym zbiorem (komputer i telefon 390 px, oba motywy): wszystkie widoki, rozwinięcia,
  wykresy, kliknięcie słupka / komórki → tabela z rozwiniętym wierszem, stary adres `?view=extra`; bez poziomego
  paska, bez błędów w konsoli. Na telefonie bez strzałki przy meczu — obcinała skrót rywala („POL – …”). tsc, eslint,
  vitest (248) czyste. Po nałożeniu 093 sprawdzone na żywo (bez podstawionego zbioru, wersja
  46663): ramki wszystkich widoków takie same jak na podstawionym zbiorze, bez błędów w konsoli.
- Uwagi użytkownika tego samego dnia (przed wdrożeniem):
  - Kolejność przy remisie wartości: Odwrócone — przy tej samej stracie wyżej zwycięstwa (im wyższe, tym wyżej), potem
    remisy; Roztrwonione — przy tym samym prowadzeniu wyżej porażki (im wyższe, tym wyżej), potem remisy; dopiero
    potem data. Odwrócony kierunek odwraca i tę kolejność (`Tiebreak` w `compareEntries`).
  - **Zmiany wyniku**: Odwrócone, Roztrwonione i Końcówki pod jednym przyciskiem z belką (jak „2+ w meczu”), plus nowy
    widok **Huśtawki** — liczba zwrotów (gol, który zmienił stan Z / R / P; 1:0, 2:0, 2:1 — 1, 2:2 — 2, kolejny gol —
    3), na liście mecze z co najmniej 2 zwrotami, przy tej samej liczbie wyżej mecze z większą liczbą goli. Nazwa
    „Huśtawki” / kolumna „Zwroty” zamiast „Zmian prowadzenia” — wyrównanie na 1:1 odbiera prowadzenie, a nie je
    zmienia. Pasek „Pokaż” — 8 przycisków zamiast 10. Adresy bez zmian.
  - Liczby (podstawiony zbiór): 184 huśtawki (56-91-37), rekord 5 zwrotów (11 meczów, m.in. Węgry – Polska 5:3 z 1987);
    nieparzysta liczba zwrotów = mecz rozstrzygnięty, parzysta = remis. Sprawdzone w Edge (komputer i telefon); tsc,
    eslint, vitest czyste.
- Po wdrożeniu (aaa9b5f), poprawka telefonu w całej karcie Meczów: skróty rywali się obcinały — przy 390 px kolumna nazwy
  miała 53 px (w Wynikach 49), przy 375 — 38, przy 360 — 23 („P…”), a najszerszy „POL – KUW” potrzebuje 58 px. Kolumna
  daty 76 → 66 px (ramka daty ma 65 px); rozwijany wiersz Wyników miał dwa lewe wcięcia (`pl-2` z `pl-1` — wygrywało
  większe, wiersz 4 px w prawo od nagłówka) — `ROW_BASE` bez wcięcia; kolumna nazwy węższa niż 60 px — sam skrót rywala
  i sama liczba w nagłówku (`@container`). Wynik: 390 px — 63 px, pełne „POL – SWE”; 360 / 375 px — „SWE”; nic nie
  obcięte (Mecze, Wyniki, Frekwencja, otwarta grupa roku); ostatnia kolumna bez zmian (nagłówek „Prowadzenie ▼”
  potrzebuje jej 68 px).

## [2026-12-16] Przegląd Meczów zaakceptowany; porządek w TODO

- Użytkownik: zakładka Wyniki, wykres Zwycięstwa / porażki i Wg rozgrywek (koło, belka „W tabeli”) — „wszystko jest
  ok, jeśli w przyszłości coś się pojawi, dam znać”. Bilans w górnym pasku ramki łamie się przy 360 px
  („230-139-155”) — na razie zostaje (decyzja użytkownika).
- TODO uporządkowane: usunięte zamknięte punkty (0 — przegląd kart wzorcowych z 2026-12-10, 0a — zbiór „podsumowanie
  meczu” i migracja 092, przekreślone zakładki Meczów, opisy gotowych zakładek Trenerów i Sędziów — wszystko w kronice);
  zasady kart (szkielet, telefon, panel filtrów, tabela 9 punktów) — odsyłacz do dokumentacji, sekcje 7 i 18. Otwarte
  zostały: Mecze → Gole / Kartki / Skład / Wiek, uwagi do karty Kraje, drobne pomysły (znaczniki turniejów na wykresie
  lat, % zapełnienia stadionu, nazwy stadionów). Następna: zakładka Gole.

## [2026-12-16] Mecze → Gole (nowa zakładka), migracja 094 (asysty, niewykorzystane karne), wykres goli

- Decyzje użytkownika: wszystkie sześć widoków (Wszystkie · Wg minut · Wg lat / Wg dekad · Czyste konta · Bez gola ·
  Karne), migracja z asystami i niewykorzystanymi karnymi, wykresy lat / dekad (gole na mecz i gole) oraz wykres goli
  wg minut — na osi X przedziały minut, widoki Strzelone · Stracone · Różnica.
- Dane: migracja 094 (`get_public_match_summary()`, format 2 zbioru `match-summary`) — w golu szóste pole: asystent
  (-1 bez asysty), w meczu piąte pole: niewykorzystane karne w meczu `[minuta, doliczona, strona, 0 obroniony /
  1 chybiony, wykonawca, bramkarz]`; w `people` także asystenci, wykonawcy i bramkarze. `split` w `server.ts` rzuca
  błąd, gdy funkcja zwraca stary kształt — **migrację trzeba nałożyć przed wysłaniem**. Nowy moduł
  `lib/public/matches/goals.ts` (przedziały minut — doliczony czas w swojej połowie, Dogrywka osobno; strzelcy
  w kolejności pierwszego gola, pseudonim przed nazwiskiem, samobójcze jako „sam.”; karne Polski i rywala), testy obok.
- Wdrożone (na razie lokalnie): zakładka Gole po Wynikach (ikonka `GoalIcon`), `GoalsChart` (słupki pojedyncze,
  słupki w górę / w dół, dwie linie z kółkami i kwadratami, podpisy na końcu linii; Różnica — oś od najniższej do
  najwyższej wartości, bez pustej połowy, gdy wszystkie przedziały są na plusie), rozwinięcie meczu z asystą
  i niewykorzystanym karnym (także w Wynikach). W rozwiniętej grupie roku / dekady mecze ze strzelcami Polski zamiast
  kolumn wyrównanych pod golami grupy (tabela miała ok. 65 rem i wychodziła poza kartę). Wiersz Dogrywka w Wg minut
  tylko wtedy, gdy na liście jest mecz z dogrywką. „Mecz bez goli.” tylko bez żadnego zdarzenia (0:0 z obronionym
  karnym pokazywał napis nad przebiegiem).
- Liczby (podstawiony zbiór z 094, 524 mecze): gole na mecz 1,51–1,17, 183 czyste konta (35%, 135-48-0), 137 meczów
  bez gola (26%, 48 × 0:0); 792 gole Polski z minutą, najwięcej 76–90+ (177), 32 w doliczonym czasie; różnica w każdym
  przedziale dodatnia (od +12 w 31–45+ do +43 w 1–15); karne: Polska 82% wykorzystanych, rywale 76% (103 mecze
  z karnym). Mecz z Meksykiem 2022 — „58' Robert Lewandowski — karny obroniony”.
- Sprawdzone w Edge z podstawionym zbiorem (komputer 1440 px i telefon 390 px, oba motywy): wszystkie widoki
  i wykresy, adresy z `gcshow`, rozwinięcia (rok, przedział minut, mecz z asystami, karne), kliknięcie słupka →
  tabela z rozwiniętym przedziałem, filtr „niemcy” (różnica na minusie); na telefonie bez obciętych napisów i bez
  poziomego paska; bez błędów w konsoli. tsc, eslint, vitest (254) czyste.
- Migracja 094 nałożona przez użytkownika tego samego dnia — na żywym zbiorze wszystkie siedem widoków z tymi samymi
  liczbami co na podstawionym, bez błędów.
- Prośba użytkownika po przeglądzie: „średnia ogółem” w Wg lat / Wg dekad (wybrane: gole obu drużyn na mecz; odrzucone —
  sama przerywana średnia z całego okresu na obecnych wykresach). W tabeli kolumna **Razem** w grupie „Na mecz”
  (telefon „Razem/mecz”, sortowanie — na górze 2015: 4,00), na wykresie przycisk **Razem na mecz** — słupki w ciepłej
  szarości i przerywana średnia całej listy (2,68; dekady od 2,48 w latach 80. do 2,99 w obecnej). Podpisy słupków
  przecinała linia średniej — rysowane po niej, z obwódką w kolorze tła. Dymek lat / dekad: „na mecz 1,69 – 0,94 ·
  razem 2,63”.
- Uwaga użytkownika: w Czystych kontach zamiast strzelców — bramkarz albo bramkarze Polski. Kolumna „Bramkarze Polski”
  ze zbioru zawodników (pozycja w meczu, wyjściowy skład, minuty; ten sam zbiór co belka „Bramkarze” w Wg lat —
  bez migracji), wczytywanego tylko w tym widoku; przy zmianie obaj („Drągowski, Grabara”, w dymku „z ławki — 45 min”;
  41 takich meczów wśród 183), wszystkie 183 mają bramkarza w danych.
- Nazwy na pasku „Na wykresie” Wg lat / Wg dekad (decyzja użytkownika): **PL/rywal na mecz** (było „Gole na mecz”),
  **Średnia goli** (było „Razem na mecz”), a słupki liczb goli („Gole” — zdobyte w górę, stracone w dół) zastąpił
  wykres **+/− na mecz** — różnica bramek na mecz, dodatnia zielona w górę, ujemna czerwona w dół (jak Różnica w Wg
  minut; podziałka ułamkowa 0,5 / 1). Dekady: 1921–1930 −1,00 (jeden mecz), lata 80. +0,07, 90. −0,11, potem +0,56,
  +0,75, +0,31; z Niemcami w obecnej dekadzie +1,00.
- Uwagi użytkownika do +/− na mecz: (1) w dymku najpierw różnica — dymek lat / dekad zaczyna się od dużej liczby
  wybranego wykresu („+/− na mecz +0,75” ze znacznikiem koloru; PL/rywal — „Polska 1,69 · rywale 0,94 na mecz”;
  Średnia goli — „średnia goli w meczu 2,63”), pod nią bramki „191–106 (+85)” i pozostałe liczby; (2) „nie zgadza się
  wysokość słupków” — sprawdzone pomiarem: wszystkie 41 słupków Wg lat zgadza się z tabelą (+ − mecze) co do setnej
  (3 lata z różnicą 0 bez słupka). Mylić mogła oś: podziałka co 1 i dół na −2, choć najniżej jest 1996 (−1,11; 1921 —
  −1,00 z jednego meczu). Teraz podziałka co 0,5 (lata −1,5 … +2,0). Bez wyjątków dla 1921 — wykres pisany pod pełne
  dane. Legenda i podpisy linii PL/rywal: „Polska” / „rywale” (było „zdobyte / stracone na mecz”).

## [2026-12-16] Gole — rekordy, rozgrywki i miejsce, samobójcze, połowy, rozkład i rodzaje goli

- Na pytanie o dalsze pomysły do Goli zaproponowałem pięć; użytkownik: „Wprowadź od 1 do 5”. Bez migracji — wszystko
  z `match-summary` (format 2).
- (1) **Rekordy** — 14 rekordów meczu z bieżącej listy (`recordValue` w `goals.ts`), kolumny Rekord · Wartość · Mecz,
  „+N” przy tej samej wartości, rozwinięcie — 10 najlepszych meczów. Na żywych danych: 10:0 z San Marino 2009,
  0:6 z Hiszpanią 2010, remis 3:3 (Chorwacja 2024, +2), 6 strzelców (San Marino 2009), 4 gole jednego Polaka
  (Lewandowski, Gibraltar 2014, +2), 3 karne (Singapur 2010, 3 z 3), najszybszy gol 1' (+4), najpóźniejszy 90+9'
  (Lewandowski z karnego, Francja 2022). Poprawione przy sprawdzaniu: strzelcy w dopisku skróconym imieniem
  („R. Lewandowski”) — same nazwiska dawały dwóch „Lewandowskich” (Robert i Mariusz).
- (2) **Rodzaje goli** (wykres Wszystkie) — dwa pierścienie: Polska 730 z gry / 50 z karnego / 12 samobójczych rywali
  (92 / 6 / 2%), rywale 558 / 41 / 15. Paleta `--kv-chart-kind-*` sprawdzona walidatorem (wszystkie pary): ciemny
  motyw ΔE ≥ 15,0 przy daltonizmie i ≥ 17,9 normalnie, jasny ≥ 13,2 i ≥ 16,0, kontrast ≥ 3:1; szary celowo neutralny
  (nie spełnia tylko progu nasycenia), #a8a29e odpadł w ciemnym (ΔE 13,9 ze złotym) — ciemniejszy #7f7a75. Do tego
  widok **Samobójcze** (27 meczów: 12 dla Polski, 15 dla rywali).
- (3) **Wg rozgrywek** i **Dom / wyjazd** — grupy z kolumnami Wg lat, wykresy jak lata / dekady, ale PL/rywal na mecz
  jako hantle. Rozgrywki: turnieje 0,74–1,44 (34 mecze), eliminacje 1,83–1,11, baraże 2,20–1,00, Liga Narodów
  1,21–1,68, towarzyskie 1,42–1,13. Miejsce: dom 1,71–0,93 (+0,77 na mecz), wyjazd 1,28–1,51 (−0,23), neutralny
  1,55–1,01. Filtr miejsca w widoku Dom / wyjazd wyłączony (`inert`), w Wg rozgrywek działa.
- (4) **Gole w meczu** (wykres Wszystkie, domyślny) — lustrzany rozkład: Polska 0–6+ goli w 137 / 174 / 104 / 64 / 26 /
  10 / 9 meczach, rywale 183 / 165 / 110 / 46 / 11 / 7 / 2 (obie strony = 524; 137 i 183 zgadzają się z Bez gola
  i Czystymi kontami).
- (5) **Połowy** w Wg minut (belka „W tabeli”, `mins=halves`, tylko tabela): 1. połowa 354–274, 2. połowa 438–340,
  dogrywka 0–0 w obecnych danych.
- Sprawdzone w Edge na żywych danych: komputer 1440 px, telefon 390 / 360 / 320 px (prawdziwy dotyk przez emulację),
  oba motywy; bez poziomego paska i bez błędów w konsoli. Poprawione przy sprawdzaniu: (a) na telefonie pierwsze
  dotknięcie karnych / samobójczych w Rodzajach goli od razu otwierało tabelę — przycisk dostawał fokus między
  dotknięciem a kliknięciem, a fokus zaznaczał wiersz; teraz liczy się stan z chwili dotknięcia; (b) panel opisu pod
  kołami zmieniał wysokość (66 → 52 → 63 px) — na telefonie trzy krótkie linie i stała wysokość 68 px; panel rozkładu
  podniesiony do 80 px (dymek miał 77 przy 76); (c) na 360 px „samobójcze” nachodziło na liczbę — na telefonie
  wiersz listy w dwóch liniach (nazwa, pod nią „liczba · %”). tsc, eslint, vitest (260) czyste.

## [2026-12-16] Gole — przycisk Szczególne, wykresy list w Szczególnych, pary słupków

- Uwagi użytkownika po przeglądzie: (1) Dom / wyjazd — zamiast hantli dwa słupki obok siebie dla każdego miejsca;
  (2) za dużo przycisków w „Pokaż” (11), a wykres Rodzaje goli był w Wszystkich, dane — w Karnych i Samobójczych;
  pogrupować Czyste konta, Bez gola, Karne i Samobójcze. Nazwa grupy — propozycja użytkownika: **Szczególne**.
- (1) PL/rywal na mecz w Wg rozgrywek i Dom / wyjazd — para słupków (Polska zielona z lewej, rywale czerwoni, 2 px
  odstępu, liczby nad słupkami; komputer do 2 × 44 px, telefon prawie cała kolumna, przy 320 px liczby tylko
  w dymku). Wg rozgrywek razem z Dom / wyjazd — ten sam rodzaj osi. Lata i dekady zostają z liniami.
- (2) „Pokaż”: Wszystkie · Rekordy · Wg minut · Wg lat · Wg dekad · Wg rozgrywek · Dom / wyjazd · Szczególne (8 zamiast
  11; telefon „+6” zamiast „+8”), pod Szczególnymi belka z czterema widokami (wzór: Zmiany wyniku w Wynikach), adresy
  bez zmian. Oba wykresy list przeniesione do Szczególnych i liczone ze wszystkich meczów z filtrów; Wszystkie bez
  wykresu. Gole w meczu → kliknięcie zera: zielony słupek — Bez gola (137), czerwony — Czyste konta (183); na start
  w Karnych i Samobójczych — Rodzaje goli. Wysokość panelu pod wykresem na telefonie stała (100 px, przy 320 px —
  120 px). React Compiler odrzucał wywołanie funkcji z rodzajem wykresu w treści komponentu („dependency may be
  modified later”) — tryb na start liczony tam bez wywołania.
- Sprawdzone w Edge na żywych danych (komputer 1440 px, telefon 414 / 390 / 375 / 360 / 320 px z prawdziwym dotykiem):
  przełączanie widoków w belce, przycisk Szczególne w widoku grupy nic nie zmienia, wykres zostaje przy przejściu
  z Wg minut, kliknięcia zer i wycinków prowadzą do właściwych widoków, podpisy słupków się nie nakładają; bez błędów
  w konsoli. tsc, eslint, vitest (260) czyste.

## [2026-12-16] Zasada serwisu: nowy widok zaczyna się od tabeli; Gole w meczu z powrotem w Wszystkich

- Uwaga testerów (ogólna): „wkurzające jest to, że wykresy czasami są, czasami nie ma, że gdy klikam na wykresie na
  inny widok, to czasami wyświetla się wykres, czasami tabela”. Przyczyna: forma zostawała przy przejściu między
  widokami z wykresem i znikała przy innych — użytkownik nie widzi, które widoki mają wykres. Odrzucone wcześniej:
  przygaszanie niedostępnych ikonek (testy). Odrzucone teraz: zwijane sekcje wykresów pod tabelą (przy mapach,
  wykresach i animacjach w jednym widoku — za dużo rozwijanych list).
- Decyzja użytkownika (cały serwis, każda karta): **nowy widok zawsze zaczyna się od tabeli**, wykres i mapa tylko po
  kliknięciu ikonki, wybór nie jest zapamiętywany. Nowy widok = inna tabela (inne kolumny, nie przefiltrowane dane):
  zakładka, tryb, przycisk w „Pokaż” i w belkach pod nim, kliknięcie wykresu prowadzące do innego widoku. Formy nie
  zmieniają filtry, szukaj, pola wyboru, sortowanie i „Według”, belki „Na wykresie” / „Na mapie”. Adres z `as=chart`
  (odnośnik, Wstecz) otwiera wykres. Wyjątek na przyszłość: widok bez tabeli — od swojej jedynej formy. Dokumentacja
  §18 (formy prezentacji).
- Przegląd kart (co było niezgodne): Mecze — wykres zostawał przy przejściu między Wg lat / dekad / miesięcy / dni /
  rozgrywek, w Wynikach i Golach między widokami z wykresem; Trenerzy — zmiana widoku w „Pokaż” nie zmieniała formy
  (`as=chart` zostawało w adresie widoku bez wykresu, powrót do Bilansu znów otwierał wykres), tryb wykresu `cshow`
  zostawał w adresie przy tabeli; Piłkarze — Występy
  → Wszyscy ↔ Rozpiętość i Debiuty Wg lat ↔ Wg dekad zostawały na wykresie; Sędziowie — zgodni (mapa tylko w Wszyscy).
- Zmiany: `KvViewBar` i `KvTabs` — kliknięcie aktywnego przycisku nic nie robi (przy nowej zasadzie zamykałoby wykres).
  Mecze — każda zmiana w „Pokaż”, Zmianach wyniku i Szczególnych przez `leaveFormPatch` (Frekwencja — z powrotem filtr
  miejsca sprzed wykresu). Trenerzy — widok, zakładka i tryb: tabela i `cshow` na start; ikonka wykresu — tryb na
  start; `cshow` w adresie tylko przy wykresie. Piłkarze — każdy widok w „Pokaż” i w Debiutach: tabela, `cshow`
  i `mshow` na start; ikonka formy — tryb i miara mapy na start. Sędziowie — tak samo (mapa od miary na start).
- Gole (decyzja użytkownika): **Gole w meczu wraca do Wszystkich** (kliknięcie zera — Bez gola / Czyste konta,
  w tabeli), **Rodzaje goli zostaje w Szczególnych** — przy każdym z czterech widoków, tytuł „Rodzaje goli — wszystkie
  mecze z filtrów” (koła nie zależą od widoku). Belka „Na wykresie” z jednym przyciskiem — nic nie przeskakuje przy
  wejściu na wykres. Stare adresy `gcshow=distribution|kinds` — ignorowane (wykres widoku).
- Sprawdzone w Edge na żywych danych (komputer 1440 px; telefon 390 / 320 px z dotykiem): wszystkie karty — przejście
  z wykresu / mapy do innego widoku, zakładki i trybu daje tabelę; kliknięcie aktywnego widoku — bez zmian; szukaj przy
  wykresie i mapie — forma zostaje; Wstecz po kliknięciu zera — wykres; ikonka po powrocie — tryb na start (Mecze
  Bilans, Trenerzy Mecze, Debiuty liczba, Z ławki gole, Sędziowie miara na start). Bez błędów w konsoli. tsc, eslint,
  vitest (260) czyste.

## [2026-12-16] Mecze → Dom / wyjazd (porównanie wyników według miejsca)

- Uwaga testerów: „brakuje w karcie Mecze porównania, jak nam szło lepiej — w domu kontra wyjazdy i neutralne”.
  Słuszna: Dom / wyjazd był na Golach (gole) i Frekwencji (widzowie), a na zakładce z bilansem — nie; zostawał filtr
  miejsca przełączany trzy razy i liczby w ramce.
- Zrobione (propozycja zaakceptowana przez użytkownika): widok „Dom / wyjazd” na zakładce Mecze za Wg rozgrywek —
  wiersze Dom · Wyjazd · Neutralny (stała kolejność), kolumny i rozwinięcie jak Wg rozgrywek, ramka Pkt/mecz w trzech
  miejscach, telefon — kolumna zmienna Pkt/mecz, filtr miejsca nieaktywny (jak w Golach i Frekwencji). Wykres —
  `CompetitionChart` uogólniony (wiersze, nazwy i kolory podaje karta; `topic` = rozgrywki / miejsce): koło meczów,
  Pkt/mecz, Bilans. Kolory miejsc `--kv-chart-venue-*` (granat, złoto, fiolet) — walidator palety w obu motywach
  (ΔE ≥ 14,4 przy daltonizmie, ≥ 19,3 bez); zieleń i szarość odpadły, bo to zwycięstwa i remisy w pierścieniu koła.
  Dymki nazw Dom / Wyjazd / Neutralny także na Golach i Frekwencji. Walkower bez miejsca — poza widokiem (był pusty
  wiersz „Bez danych” z zerami).
- Dane (wszystkie mecze): Dom 234 meczów, 121-64-49, 1,82 pkt/mecz · Wyjazd 207, 67-53-87, 1,23 · Neutralny 83,
  42-22-19, 1,78. Zastrzeżenie z rozmowy („neutralne to głównie turnieje”) okazało się nieprawdziwe — na neutralnym
  54 z 83 meczów to towarzyskie, 27 to turnieje finałowe; z filtrem O stawkę: 1,86 · 1,33 · 1,07. Dlatego bez
  dopisku w dymku — porównanie uczciwe daje filtr rozgrywek.
- Sprawdzone w Edge na żywych danych (komputer 1440 px w obu motywach; telefon 390 / 320 px z dotykiem): tabela,
  ramka, filtr miejsca nieaktywny, rozwinięcie, sortowanie po Pkt/mecz, trzy tryby wykresu, najechanie i kliknięcie
  (tabela z rozwiniętym wierszem, Wstecz — wykres), przejście do Wg rozgrywek — tabela; Wg rozgrywek bez zmian; pasek
  „Pokaż” 39,5 px, telefon bez przewijania w bok. Bez błędów w konsoli. tsc, eslint, vitest (260) czyste.

## [2026-12-16] Wyniki → Do przerwy / Pierwszy gol: kolejność meczów po rozwinięciu według kolumny

- Uwaga użytkownika: „sortowanie po rozwinięciu wiersza powinno pasować do sortowania w kolumnach” — mecze w otwartym
  wierszu były zawsze od najnowszego, także przy „Pierwszy gol ▼” (minuty 16', 24', 32', 43', 15'…) i przy Z / R / P.
- Teraz (`compareSplitEntries`): Z / R / P / Pkt/mecz — najpierw mecze z wynikiem kolumny (Z ▼ i Pkt/mecz ▼:
  zwycięstwa, remisy, porażki; R ▼: remisy, zwycięstwa, porażki; P ▼: porażki, remisy, zwycięstwa; ▲ — odwrotnie);
  nazwa wiersza i Mecze (mecz nie ma własnej liczby meczów) — wartość widoku z wiersza meczu: pierwszy gol od
  najszybszego, wynik do przerwy od najwyższego prowadzenia do najwyższej straty; ta wartość rozstrzyga też przy tym
  samym wyniku, na końcu data. Kierunek nazwy (▼ / ▲) odwraca tylko kolejność wierszy, nie meczów (jak Wg rozgrywek).
- Sprawdzone w Edge na żywych danych (Polska / Rywal, Prowadzenie / Strata; każda kolumna, Pkt/mecz w obie strony):
  kolejność jak wyżej, bez błędów w konsoli. tsc i eslint czyste.

## [2026-12-16] Walkower wyraźniej przygaszony; Wyniki bez „Wszystkie” — na start Wg wyniku

- Walkower na liście rozegranych (np. Wg rozgrywek → Baraże: Rosja – Polska) — `opacity-50 grayscale` zamiast
  `opacity-70` (uwaga użytkownika: za mało wyszarzony — zielona ramka wyniku i flagi wyglądały jak zwykły mecz).
- Wyniki → Wszystkie (uwaga użytkownika: „niemal taki sam jak Wszystkie z Mecze”). Opinia przed decyzją: kolumny były
  inne, ale nic z nich nie było tylko tam — wynik do przerwy (Do przerwy po rozwinięciu), 1. gol (Pierwszy gol,
  Gole → Rekordy), najwyższe prowadzenie / strata (Zmiany wyniku), przebieg gol po golu (Gole → Wszystkie), ramka
  Odwrócone · Roztrwonione (Zmiany wyniku); z wejściem na zakładkę tester widział trzecią taką samą listę 524 meczów.
  Decyzja użytkownika: usunąć, na start Wg wyniku (odpowiada na pytanie zakładki — jak kończą się mecze; własna ramka
  i siatka wyników). Pasek: Wg wyniku · Do przerwy · Pierwszy gol · Zmiany wyniku · Dogrywki · Po karnych · Walkowery
  (telefon — o jeden przycisk mniej). Zasada w dokumentacji §7: „Wszystkie” tylko tam, gdzie pełna lista pokazuje coś
  nowego; widok na start = pierwszy z listy widoków zakładki, bez `view` w adresie. Stracone: sortowanie wszystkich
  meczów po najwyższym prowadzeniu / stracie (np. 3:2 po 3:0 — są w Huśtawkach).
- Sprawdzone w Edge na żywych danych (komputer 1440 px, telefon 390 / 320 px): `?tab=results` — Wg wyniku zapalony,
  pasek karty „Pokaż Wg wyniku” jako widok na start, ramka 39 · 1:1 · 10:0; Do przerwy → `view=halftime`, z powrotem
  Wg wyniku → adres bez `view`; zakładka Wyniki z Mecze → Wszystkie i Wg lat — Wg wyniku; stare adresy (`sort=first`,
  `sort=lead&dir=asc`, `view=none`, `view=scores`) — Wg wyniku z kolejnością na start; `?view=extra` — Dogrywki;
  wykres siatki z ikonki; bez przewijania w bok, bez błędów w konsoli. tsc i eslint czyste.

## [2026-12-16] Mecze → Kartki (nowa zakładka), migracja 095 (kartki, zmiany, sędzia w podsumowaniu meczu)

- Zakres (propozycja zaakceptowana przez użytkownika, z jego uzupełnieniami): mecze od 31 maja 1970; pasek Pokaż —
  Wszystkie · Rekordy · Wg minut (Polska / rywal, Wyjściowi / zmiennicy) · Wg lat · Wg rozgrywek · Dom / wyjazd ·
  Kartki w meczu (Polski / Rywala / Obu drużyn — „0 kartek w ilu meczach, 1 w ilu…”, prośba użytkownika) · Czerwone
  (W osłabieniu / W przewadze — minuty, gole i wyniki w osłabieniu i w przewadze, stan meczu w chwili czerwonej;
  prośba użytkownika). Wg dekad pominięte (decyzja użytkownika). Nowy widok zaczyna się od tabeli, wykres z ikonki.
- Odstępstwo od propozycji: w Wszystkich osobne kolumny Czerwone i kolumna Sędzia nie zmieściły się w szerokości karty
  (ok. 59,5 rem; szersza tabela przewija się w bok) — czerwona to znaczek przy liczbie kartek (żółte i czerwone
  w dymku), sędzia w rozwinięciu wiersza na każdym ekranie (odnośnik do `/people/{id}` — nie ma strony sędziego).
- Migracja 095 (format 3 `match-summary`): kartki zawodników z rolą w składzie w chwili kartki (z wyjściowego składu /
  zmiennik po wejściu / poza boiskiem / brak w składzie), zmiany bez nazwisk, liczba zawodników wyjściowego składu,
  sędzia główny z krajem w dniu meczu, `event_order` przy golach, karnych i kartkach (gol i czerwona w tej samej
  minucie). Pierwsza wersja — 6,9 s (podzapytania na zdarzenie); po przebudowie na CTE `MATERIALIZED` i słowniki
  liczone przed sortowaniem — 196 ms (EXPLAIN ANALYZE). Rozmiar 85,2 KB brotli (094: 27 KB) — szacunek z 2026-12-15
  (45 KB) był za niski: zmiany i role w składzie to więcej zdarzeń niż same kartki. Kolejność wdrożenia: najpierw
  migracja, potem kod (`server.ts` odrzuca odpowiedź w starym formacie).
- Dane: kartki trenerów (7) pominięte — jak na kartach osób (kartki ze zbiorów zawodników). 523 mecze od 1970 (bez
  walkowerów): kartki Polska – rywale 699-840, czerwone 27-31; mecze bez kartki Polski 164. Najwięcej kartek w 76–90+,
  w doliczonym czasie 39-37. Kartki Polski na mecz: o stawkę 1,76, towarzyskie 0,96, turnieje finałowe 2,18; dom 1,19,
  wyjazd 1,47, neutralny 1,41. W osłabieniu 26 meczów (8-8-10, gole 4-19), w przewadze 29 meczów (16-9-4, 713 minut,
  gole 23-4).
- Pytanie użytkownika „czy wchodzący dostają kartki częściej niż zawodnicy z wyjściowego składu”: kartki na 90 minut
  gry — Polska: zmiennicy 0,17, wyjściowi 0,12; rywale 0,22 wobec 0,14. Ale zmiennicy grają głównie w końcówkach, gdy
  kartek jest najwięcej, więc porównanie w tych samych przedziałach minut: zmiennicy Polski 95 kartek wobec ok. 89
  oczekiwanych (+6% — prawie bez różnicy), rywale +28%. Ramka widoku Wyjściowi / zmiennicy pokazuje oba porównania
  (Zmiennicy · Wyjściowi · Te same minuty).
- Kod: `components/matches/MatchCardsTab.tsx` (moduł zakładki — stan w adresie, widoki, ramki, rozwinięcia),
  `components/matches/matchTableParts.tsx` (części wiersza meczu wydzielone z PublicMatchesV2), `CardsCharts.tsx`
  (pary słupków / linie / słupki ze średnią; kartki w meczu w górę i w dół), `lib/public/matches/cards.ts` z testami
  (liczenie kartek, osłabienie / przewaga, minuty wyjściowych i zmienników, rekordy); `summary.ts` i `results.ts`
  czytają format 3.
- Sprawdzone w Edge na lokalnej kopii odpowiedzi w formacie 3 (migracja jeszcze nienałożona — zapytanie tylko do
  odczytu z kopią funkcji, wersja jak katalog): komputer 1440 px (wszystkie widoki i belki, 9 wykresów, rozwinięcia,
  kliknięcie słupka → widok z rozwiniętym wierszem, sortowanie i „Według”), telefon 390 / 320 px (bez przewijania
  w bok; w Wyjściowi / zmiennicy przy 320 px nic nie jest obcięte), przełączanie zakładek (widok przechodzi, gdy istnieje
  na drugiej zakładce), filtr miejsca w Dom / wyjazd, filtry bez meczów od 1970 (komunikat), pozostałe zakładki Meczów
  bez zmian. Bez błędów w konsoli. tsc, eslint, vitest (lib/public: 170) czyste.

## [2026-12-16] Kartki po pierwszym przeglądzie: czerwone w nawiasie, rekord czerwonych Polaków, jedna belka przy wykresie

- Uwagi użytkownika: (1) „4▮” przy liczbie kartek czytało się jak cztery czerwone — teraz „4 (1▮)”: liczba kartek,
  w nawiasie liczba czerwonych z ikoną (mniejsza, szara cyfra); dymek bez zmian. Mieści się w kolumnach na komputerze
  i telefonie. (2) Rekordy — dodane „Najwięcej czerwonych Polaków” (przy tej samej liczbie — więcej kartek Polski;
  w dopisku ukarani): dziś 2 — Słowacja – Polska 1995 (R. Kosecki, P. Świerczewski). (3) Przy wykresie w Kartki w meczu
  została belka widoku „Kartki w meczu: Polski · Rywala · Obu drużyn” — wyglądała jak wybór kilku wykresów.
- To była już zasada (§18, 2026-12-14: każdy wykres ma belkę „Na wykresie”, także z jednym przyciskiem); Kartki ją
  łamały w sześciu widokach (Wszystkie, Wg minut — dwie belki naraz, Wg rozgrywek, Dom / wyjazd, Kartki w meczu,
  Czerwone), Wyniki — w trzech (Wg wyniku, Do przerwy, Pierwszy gol; od 2026-12-15). Poprawione: przy wykresie pod
  „Pokaż” zawsze tylko „Na wykresie”; belka widoku znika, a jej wybory, które zmieniają wykres, są przyciskami
  „Na wykresie” nazwanymi tym, co pokazuje wykres (Kartki Polski · Kartki rywala · Kartki obu drużyn; Polska / rywal ·
  Polska: wyjściowi / zmiennicy · Rywale: wyjściowi / zmiennicy; W osłabieniu · W przewadze) — ten sam stan w adresie
  (`side`, `cmin`, `cshow`, `red`), po powrocie do tabeli belka widoku pokazuje ten sam wybór. Wyniki: Siatka wyników,
  Wynik końcowy (po jednym przycisku). Wykres Wszystkich przemianowany z „Kartki w meczu” na „Mecze wg liczby kartek”
  (nazwa widoku z „Pokaż” myliła). Zasada §18 dopisana: przy wykresie tylko ta belka; nazwy wykresów nie powtarzają
  nazw widoków.
- Ryzyka (odpowiedź na pytanie użytkownika): jednoprzyciskowa belka wygląda na klikalną (kliknięcie nic nie robi — przycisk już
  świeci się, opis w dymku); długie nazwy wykresów na telefonie chowają się za „+2” (wybrany zawsze widoczny).
- Sprawdzone w Edge (lokalna kopia formatu 3; komputer 1440 px, telefon 390 / 320 px): każdy wykres Kartek i Wyników
  ma jedną belkę „Na wykresie” z zapalonym przyciskiem; przełączanie w belce zmienia wykres i adres, powrót do tabeli
  pokazuje ten sam wybór w belce widoku; kliknięcie jedynego przycisku nic nie zmienia; bez przewijania w bok; bez
  błędów w konsoli. tsc, eslint, vitest (lib/public: 171) czyste. Przy okazji znalezione: na 320 px wszystkie zakładki
  Meczów obcinają skrót rywala do jednej litery (kolumna nazwy 8 px) — TODO, do decyzji.

## [2026-12-16] Kartki → Zmiennicy (osobny widok), migracja 096; Wg minut bez belki

- Uwaga użytkownika: „Wyjściowi / zmiennicy” pod Wg minut było niejasne i nie na miejscu — „nie chodzi o minuty,
  w których zmiennik wszedł, ale jak długo po wejściu dostał kartkę”; bez podziału zmienników według minut meczu.
  Propozycja (osobny widok z liczbami) zaakceptowana.
- Nowy przycisk **Zmiennicy** w „Pokaż” (po Wg minut, razem 9). Wiersze — 5 stałych przedziałów czasu od wejścia:
  Do 5 min · 6–10 · 11–15 · 16–30 · Ponad 30 min; kolumny Kartki (Polska · Rywal) i Na 90 min gry (Polska · Rywal).
  Minuty gry zmiennika — od wejścia do zejścia (zmiana, czerwona / druga żółta) albo końca meczu, rozłożone na
  przedziały od wejścia z granicami co pół minuty (0–5,5, 5,5–10,5…: minuty meczu są pełne, kartka w minucie wejścia
  to 0); czas do kartki bez doliczonego, chyba że wejście i kartka wypadły w tej samej minucie meczu (90. i 90+4 →
  4 min). Tylko mecze z pełnym wyjściowym składem drużyny w danych (dziś wszystkie). Rozwinięcie — mecze z kartką
  zmiennika w przedziale („Lewandowski 88' → 90+2'”, pełny opis w dymku). Ramka: Zmiennicy na 90 min 0,17 ·
  Wyjściowi na 90 min 0,12 · Do 5 min po wejściu 26%; w dymku porównanie w tych samych minutach meczu (Polska +6%,
  rywale +28% — zmiennicy grają w końcówkach, gdy kartek najwięcej). Wykres — „Na wykresie: Na 90 min po wejściu”,
  pary słupków Polska / rywale. Telefon: Po wejściu · Polska · zmienna (PL/90 min, Ryw./90 min, Rywal). Rekordy —
  nowy „Najszybsza kartka zmiennika” (Polaka; dziś 0 min — A. Milik, Anglia – Polska 2021, wszedł 46', kartka 46').
- Liczby (Polska od 1970, 2038 wejść): kartki na 90 min w przedziałach 0,21 · 0,13 · 0,12 · 0,18 · 0,15 — najczęściej
  tuż po wejściu; rywale 0,21 · 0,25 · 0,12 · 0,18 · 0,36. Mediana czasu do kartki 16 min. Ramka liczy też 3 kartki
  zmienników bez minuty w danych (98 kartek w 52 742 min → 0,17; w propozycji 0,16 bez nich).
- Wg minut wraca do samych przedziałów meczu Polska / rywal (bez belki pod paskiem; `cmin` usunięty — stary adres
  `cmin=lineup` pokazuje zwykłe Wg minut).
- Dane: 095 była już nałożona, więc zmiany poszły do nowej migracji 096 (`get_public_match_summary`, format 4):
  na końcu krotki kartki minuta i doliczona minuta wejścia ukaranego zmiennika, na końcu krotki zmiany minuta zejścia
  wchodzącego. EXPLAIN — plan jak w 095; EXPLAIN ANALYZE ciała 0,25–0,27 s (pierwsze, zimne uruchomienie 0,9 s);
  298,6 KB, 86,9 KB br (format 3: 85,2 KB). `server.ts` odrzuca odpowiedź bez nowych pól („nałóż migracje 095 i 096”),
  format w rejestrze 3 → 4 (nowy klucz cache). Kolejność: najpierw 096, potem kod.
- Sprawdzone w Edge (lokalna kopia formatu 4 z bazy; komputer 1440 px, telefon 390 / 320 px): tabela, rozwinięcie,
  dymki, ramka, wykres z jedną belką, rekord, Wg minut bez belki; bez przewijania w bok, bez błędów w konsoli. tsc,
  eslint, vitest (lib/public: 173) czyste.

## [2026-12-16] Zmiennicy po testach: pierwszy skład / zmiennicy w tabeli, dwa wykresy

- Uwaga użytkownika po testach: przedziały czasu od wejścia w tabeli i pary słupków „to nie o to chodzi”. Jego
  układ: wiersze Pierwszy skład i Zmiennicy; kolumny Kartki na 90 minut · Co ile kartka · % występów z kartką; dwa
  wykresy — poziome słupki pierwszy skład / zmiennicy (szkic) i kartki na 90 minut w przedziałach po 5 minut od
  wejścia. Przyjęte z sześcioma zmianami (zaakceptowane): (1) kolumna Minut na występ — bez niej tabela wyglądała na
  sprzeczną (zmiennicy: więcej kartek na 90 minut, a mniej występów z kartką, bo grają ok. 26 minut); (2) każda
  kolumna Polska · Rywal; (3) wszystkie kartki, nie tylko żółte jak na szkicu; (4) w ramce „Te same minuty meczu” —
  różnica +44% na 90 minut to w tych samych minutach meczu tylko +6%; (5) ostatni przedział „Ponad 45 min” i linia
  pierwszego składu na wykresie Po wejściu; (6) belka „Na wykresie”: Pierwszy skład / zmiennicy · Po wejściu — Polska
  · Po wejściu — rywale.
- Liczby (Polska / rywale): na 90 min 0,12 / 0,14 (pierwszy skład) i 0,17 / 0,22 (zmiennicy); kartka co 777 / 654
  i 538 / 400 min; występy z kartką 10% / 12% i 5% / 6%; minut na występ 81 / 82 i 26 / 24. Ramka: +44% · +6% · 26%.
  Po wejściu (Polska, co 5 minut): 0,21 · 0,13 · 0,12 · 0,19 · 0,10 · 0,25 · 0,21 · 0,06 · 0,16 · 0,18 — linia
  pierwszego składu 0,12.
- Rozwinięcie wiersza — mecze z kartką zawodnika z tej grupy (Polak pierwszy; zmiennik „63' → 90+1'”); Pierwszy skład
  ma ok. 430 meczów. Telefon: PL/90 min i zmienna („PL co” na start); poniżej 360 px wiersz „1. skład”. Rekord
  „Najszybsza kartka zmiennika” bez zmian. Migracja 096 bez zmian (minuty wejścia i zejścia — wykres Po wejściu).
- Sprawdzone w Edge (lokalna kopia formatu 4; komputer 1440 px, telefon 390 / 320 px): tabela, rozwinięcia, dymki,
  ramka, trzy wykresy i przełączanie w belce, powrót do tabeli; bez przewijania w bok, bez błędów w konsoli. tsc,
  eslint, vitest (lib/public: 174) czyste.

## [2026-12-16] Kartki: „Kartki w meczu” → „Liczba kartek”, linia Pkt/mecz według kartek Polaków

- Nazwa widoku (propozycja użytkownika): „Liczba kartek” — wiersze to liczby 0, 1, 2… kartek, belka czyta się
  „Liczba kartek: Polski · Rywala · Obu drużyn”; „Kartki w meczu” mogło sugerować kartki jednego meczu. Zmienione:
  przycisk w „Pokaż”, belka, nagłówek pierwszej kolumny, dymek wykresu w Wszystkie. Adres bez zmian (`view=count`).
  Wykres w Wszystkie zostaje „Mecze wg liczby kartek” — te same dane, kliknięcie prowadzi do tego widoku.
- Nowy wykres (prośba użytkownika — brakowało zależności punktów od kartek): czwarty przycisk w belce „Na wykresie”
  **Pkt/mecz — kartki Polski** (`cshow=ppm`): linia punktów Polski na mecz przy 0, 1, 2… kartkach Polaków, przerywana
  średnia wszystkich meczów (1,59), pod osią liczba meczów każdego punktu. Dziś: 0 kartek 1,72 (164 mecze) · 1 — 1,60
  (151) · 2 — 1,59 (123) · 3 — 1,33 (51) · 4 — 1,36 (22) · 5 — 1,09 (11) · 6 — 0,00 (1 mecz). Punkt z jednego meczu
  nie jest ukryty (zasada: bez programowego progu próby) — liczby meczów pod osią pokazują, na czym stoi.
  `CardsBarsChart` ma formę `line` (jedna linia z kółkami i liczbami) i drugą linijkę pod osią (`note`).
- Sprawdzone w Edge (lokalna kopia formatu 4; komputer 1440 px, telefon 390 / 320 px): nazwa w pasku, belce
  i nagłówku; przełączanie w belce (także z powrotem na wyniki rywala); kliknięcie punktu — tabela z rozwiniętym
  wierszem; bez przewijania w bok, bez błędów w konsoli. tsc, eslint, vitest (lib/public: 174) czyste.
- 2026-12-17 (użytkownik): Pkt/mecz — kartki Polski pierwszy w belce „Na wykresie” i wykresem na start (jak pierwsze
  przyciski innych belek); wyniki Z / R / P — `cshow=split`.

## [2026-12-17] Kartki → Czerwone od nowa: Ogólne, Punkty i gole, Wynik przy kartce, dwa wykresy

- Uwagi testerów o pierwszej wersji (belka W osłabieniu / W przewadze, wiersze prowadzenie / remis / „strata”): długo
  trzeba się zastanawiać, co autor miał na myśli, „Strata” myli, a widok nie pokazuje najciekawszego — ile goli
  i punktów Polska straciła w osłabieniu, a ile zyskała w przewadze. Nowy układ (propozycja zaakceptowana, z jedną
  zmianą użytkownika — domyślny widok z ogólnymi liczbami czerwonych): belka „Czerwone” **Ogólne** · **Punkty
  i gole** · **Wynik przy kartce**; ramka Czerwone 27-31 · W osłabieniu −8 pkt · W przewadze +7 pkt; wykresy
  niezależne od tabel — **Gole na 90 minut** i **Wynik przy kartce**.
- Decyzje: (1) w osłabieniu / w przewadze liczy się liczba zawodników na boisku, nie czyja kartka — czerwona Polaka,
  gdy rywal grał już w dziesiątkę, tylko wyrównuje (22 mecze w osłabieniu zamiast 26 z pierwszą czerwoną Polaka,
  27 w przewadze zamiast 29); (2) punkty = wynik końcowy wobec wyniku w chwili kartki (3 / 1 / 0, karne = remis) —
  w dzisiejszych danych w każdym meczu tyle samo, ile zmieniły gole w osłabieniu / w przewadze; (3) zamiast diagramu
  przejść (Sankey) z propozycji — słupki 100% Z / R / P z wierszem Razem.
- Liczby (523 mecze od 1970): w osłabieniu 22 mecze, 8-5-9, 394 min, gole 4:19, punkty +0 / −8 (prowadziła 10 —
  8-2-0, −4; remis 7 — 0-3-4, −4; przegrywała 5 — 0-0-5); w przewadze 27 meczów, 15-9-3, 713 min, 23:4, +9 / −2
  (prowadziła 12 — 11-1-0, −2; remis 11 — 4-7-0, +8; przegrywała 4 — 0-1-3, +1). Gole na 90 minut: w osłabieniu
  0,91 : 4,34, 11 na 11 1,49 : 1,16, w przewadze 2,90 : 0,50. Ogólne: Polska 27 czerwonych (18 za drugą żółtą,
  9 bezpośrednich) w 26 meczach, rywale 31 (17 / 14) w 29; najwięcej w meczu 2 (Słowacja 1995) i 3 (Armenia 2001);
  najszybsza 34' (Boruc, Izrael 2005) i 1' (Cucu, Andora 2021); mecze z czerwoną 49, z czerwonymi obu drużyn 6.
- `lib/public/matches/cards.ts`: `MatchStrength.shortStart` / `advantageStart` zamiast pierwszej czerwonej Polaka /
  rywala, `pointsChange`, `fullStrength` (11 na 11 — do pierwszej czerwonej, która osłabiła drużynę). `CardsBarsChart`:
  kolumna `selectable: false` (bez kliknięcia i „Kliknij…”); `ResultSplitChart`: części (`section`) i dopisek po
  bilansie (`extra`). Adres: `red=points` / `red=state` (Ogólne bez parametru; stare `red=adv` → Ogólne).
- Przy okazji: dymki kartek „w 26 meczach”, „z 523 meczów” (było „w 26 mecze”, „z 523 mecze”).
- W danych: „Slawomir Peszko” bez „ł” (do poprawy w panelu).
- Sprawdzone w Edge (komputer 1440 px, telefon 390 / 320 px, jasny i ciemny motyw): trzy tabele, rozwinięcia,
  sortowanie (mecze w rozwinięciu według kolumny), dymki, ramka, oba wykresy, kliknięcie słupka → tabela
  z rozwiniętym wierszem, 11 na 11 bez kliknięcia; bez przewijania w bok, bez błędów w konsoli. tsc, eslint, vitest
  (275) czyste.

## [2026-12-17] Piłkarze → Gole → Duety: strzelec i asystent

- Pomysł użytkownika (razem z „grupami piłkarzy” — te później, TODO 1c). Decyzje: tylko Polska; % goli strzelca liczony
  **bez karnych** (przy karnym nie ma asysty — z karnymi procent byłby zaniżony; napisane w dymku kolumny i komórki);
  dodana kolumna % asyst asystenta.
- Widok `view=duets` (pasek Goli Polski: Wszyscy · Bez gola · Z ławki · Najszybsi · **Duety** · Samobójcze · 2+ w meczu
  — na 1280 px mieści się z przełącznikami, na 1024 px „2+ w meczu” w „+5”). Wiersz = para w kolejności (strzelec,
  asystent); kolumny Duet — Mecze · Gole | Część dorobku — % goli strzelca · % asyst asystenta. Szczegóły:
  dokumentacja, Piłkarze → Gole.
- Liczby (525 meczów): 780 goli Polski bez samobójczych, z tego 532 z asystentem (bez karnych); 441 duetów, 57 z co
  najmniej 2 golami, 17 z co najmniej 3. Na górze Lewandowski ← Grosicki: 7 goli w 5 meczach — 9% goli Lewandowskiego
  bez karnych (7 z 75), 33% asyst Grosickiego (7 z 21); dalej Lewandowski ← Błaszczykowski / Zieliński / Milik po 5.
  Asysty wpisane przy połowie goli lat 80. i przy ok. 3/4 goli od 2000 r.
- Dane: zbiór `match-summary` (strzelec i asystent przy golach) — Piłkarze pobierają go dopiero w tym widoku
  (`PublicPlayersTable`, `onSummariesNeeded`, jak trenerzy w „Też trener”); bez migracji. Liczenie:
  `lib/public/players/duets.ts` (testy obok).
- Telefon: strzelec nad asystentem (wiersz 48 px zamiast 42); od ok. 340 px nazwiska w całości, na 320 px dłuższe
  nazwisko strzelca obcięte („R. Lewand…”) — jak długie nazwiska na innych kartach przy tej szerokości.
- Sprawdzone w Edge (komputer 1440 / 1280 / 1024 px, telefon 390 / 360 / 320 px): kolejność, sortowanie po
  kolumnach, wyszukiwarka (strzelec albo asystent), „Tylko aktywni”, filtr okresu, rozwinięcie z minutami goli,
  dymki, ramka; wysokość pasków bez zmian; Rywale z `view=duets` w adresie → Wszyscy; bez przewijania w bok, bez
  błędów w konsoli. tsc, eslint, vitest (280) czyste.
- Tego samego dnia (uwagi użytkownika do pierwszej wersji): druga belka **Duety** — Kto komu · Razem, przełączniki
  >1 gol · >3 gole. **Razem**: para bez kolejności, gole z podania partnera w obie strony (wariant „wszystkie gole obu”
  odrzucony po analizie — 17 z 20 najlepszych par z Lewandowskim, Lewandowski + Szczęsny 44 gole). Kolumny: Mecze razem
  na boisku · Gole · % goli Polski (gdy obaj na boisku, z karnymi i samobójami) · Gole/mecz. Liczby: 410 par (62 z co
  najmniej 2 golami, 12 z co najmniej 4); Lewandowski i Grosicki 10 goli (7 + 3) w 75 meczach razem — 11% goli Polski,
  0,13 na mecz; Lewandowski i Milik 9 w 48 (14%, 0,19); Lewandowski i Błaszczykowski 9 w 82 (11%); Smolarek i Krzynówek
  6 w 35 (14%). Czas na boisku z występów (`pitchSpell`), bez migracji — zgodność z liczeniem bazy 99,8% występów.
- Nazwa „Kto komu” zamiast „Strzelec i asystent”: z przełącznikami nie mieściła się na telefonie 390 px („>3 gole”
  w „+1”). Na 360 px „>3 gole” w „+1”, na 320 px oba progi w „+2”. Rozwinięcie Razem na telefonie: nazwisko strzelca
  bez ikony, komórka węższa (poniżej 380 px nazwisko nad minutami) — przy 360 px skrót drużyn miał 20 px, teraz 44 px;
  te same kilka pikseli obcięcia (np. „POL – ROU” 45/49 px) jest już w Gole → Wszyscy — ogólne ograniczenie wiersza
  meczu w rozwinięciu przy 360 px.
- Sprawdzone w Edge (komputer 1440 px, telefon 390 / 360 / 320 px): obie belki, przełączanie Kto komu ↔ Razem, progi,
  adres (`dv=pair`, `dmin`), sortowanie po każdej kolumnie, wyszukiwarka, filtr okresu, pusta lista z progiem
  („Brak par z więcej niż 3 golami…”), rozwinięcia, dymki, ramka; wyjście z Duetów i powrót — od Kto komu bez progu;
  bez przewijania w bok, bez błędów w konsoli. tsc, eslint, vitest (286) czyste.

## [2026-12-17] Oznacz dekady kolorem (Piłkarze, Trenerzy, Sędziowie)

- Pomysł użytkownika: w tabelach osób trzeba czytać nazwiska albo daty, żeby wiedzieć, czy ktoś grał dawno. Decyzje:
  kolor według dekady z największą liczbą meczów osoby, delikatna skala (sepia), domyślnie wyłączony, włącznik
  w sekcji Okres panelu filtrów, zawsze widoczny (wyszarzony tam, gdzie nie działa), stan zapamiętany na całej
  stronie. Szczegóły: dokumentacja, §7 („Oznacz dekady kolorem”).
- Skala: 11 dekad (1920 … 2020) jako nakładka na tło wiersza, równe kroki od tła (OKLab). Pierwsza wersja (ciemny
  motyw do ΔE 20, jasny do 16; sąsiednie dekady 1,5–2,3 — prawie nie do odróżnienia) → podgląd czterech wariantów
  (makieta wszystkich dekad i zrzuty strony z podmienionymi kolorami; A obecny, B ×1,5, C ×2, D jak B z przejściem
  barwy) → użytkownik wybrał **B**: ciemny motyw do ΔE 30 (ciemniejsza, nasycona sepia — różnica bardziej barwą niż
  jasnością), jasny do 24; sąsiednie dekady 2,1–3,2, co trzy dekady 7–9. Kontrast tekstu sprawdzony skryptem (WCAG
  i APCA): w zabarwionych wierszach i paskach legendy własne odcienie liczb, szarego, zielonego i czerwonego —
  przy najstarszej dekadzie liczby ≥ 4,5 : 1, kolorowe ≥ 3 : 1, tekst główny ≥ 6 : 1 (wariant C odrzucony m.in.
  dlatego, że w ciemnym motywie tekst główny spadał do 4,1 : 1, a liczby musiałyby być prawie białe). Najechanie:
  własne przyciemnienie (bez niego nakładka zasłaniała zmianę tła).
- Dziś w danych przeważają mecze od lat 80. (braki 1922–1986), więc na listach widać głównie lata 80. – 2020.
  i delikatne różnice; mocniejsze odcienie pojawią się same po uzupełnieniu dawnych meczów.
- Sprawdzone w Edge (komputer 1440 px, telefon 390 / 360 px, oba motywy): włączenie i wyłączenie, zapamiętanie po
  przeładowaniu i na innej karcie, Piłkarze (Ogólne, Gole, Debiuty, Duety, Razem), Trenerzy (Ogólne, Chronologia —
  pole czynne mimo wyszarzonego okresu), Sędziowie; wykres / mapa — pole wyszarzone z dymkiem, bez legendy;
  legenda bez przewijania w bok; bez błędów w konsoli. tsc, eslint, vitest (294) czyste.

## [2026-12-18] Dekady kolorem — zasada „kiedy” (Mecze, Debiuty) i dekady jak w Wg dekad

- Uwaga użytkownika (zrzuty Debiutów Wg lat / Wg meczu): legenda nad tabelą, a wiersze bez koloru — wygląda na błąd;
  „w Meczach na Wg lat też by mogło być”. Decyzja: **kolor dostaje każdy wiersz, który ma „kiedy”** — osoba (dekada
  kariery, jak dotąd), rok i dekada (ich dekada), mecz (dekada meczu). Wiersze bez „kiedy” (kraje, reprezentacje,
  rozgrywki, miesiące, dni tygodnia, Dom / wyjazd, stadiony, wyniki, przedziały minut, grupy) — bez koloru; widok,
  w którym takie są wiersze tabeli, wyszarza pole z powodem w dymku („W tym widoku wiersze to …”), a mecze i osoby
  rozwinięte pod nimi też zostają bez koloru — legenda jest tylko tam, gdzie są kolorowe wiersze.
- Karta Mecze (wszystkie zakładki): pole w sekcji Okres; kolor w listach meczów (Wszystkie, Zmiany wyniku, Dogrywki,
  Po karnych, Walkowery, Szczególne, Kartki → Wszystkie), w Wg lat / Wg dekad (Mecze, Frekwencja, Gole, Kartki → Wg
  lat) z meczami w rozwinięciu, w osobach okresu (W tabeli: Strzelcy, Występy, Bramkarze, Trenerzy — dekada kariery
  ze wszystkich meczów, bez filtrów) i w Rekordach (Gole, Kartki — dekada meczu z rekordem; rekord sprzed lat od razu
  widać). Wyszarzone: Wg miesięcy, Wg dni tygodnia, Wg rozgrywek, Dom / wyjazd, Wg krajów, Wg stadionów, Wyniki → Wg
  wyniku / Do przerwy / Pierwszy gol, Gole → Wg minut, Kartki → Rozgrywki / Dom / wyjazd / Wg minut / Zmiennicy /
  Liczba kartek / Czerwone, Najbliższe, wykresy i mapy.
- Piłkarze → Debiuty: Wg lat / Wg dekad — wiersz roku / dekady, Wg meczu — dekada meczu; debiutanci w rozwinięciu —
  dekada kariery. Trenerzy rywali → Wg reprezentacji i Sędziowie → Wg krajów / Nieneutralni — pole wyszarzone (wcześniej
  kolorowały się osoby w rozwinięciu pod krajem).
- Dekady kolorów przestawione na układ strony (1921–1930 … 2021–2030, jak widoki Wg dekad w Meczach i Debiutach):
  wcześniej kolory liczyły 1920–1929, więc rok 2000 miałby inny odcień niż wiersz „1991–2000”. Legenda: 1921 … 2021.
- Sprawdzone w Edge (komputer 1440 px, telefon 390 px, oba motywy): 34 widoki — stan pola, powód w dymku, wiersze
  z dekadą, legenda; otwarty rok bez koloru, mecze w nim z dekadą; Strzelcy i Trenerzy okresu z dekadą kariery; bez
  przewijania w bok, bez błędów w konsoli. tsc, eslint, vitest (294) czyste.

## [2026-12-18] Mecze → Wykres → Zwycięstwa / porażki: sama różnica

- Prośba użytkownika (zrzut Wg lat): osie bez zmian, ale bez remisów — słupek = zwycięstwa minus porażki od osi zera:
  więcej zwycięstw — zielony w górę, więcej porażek — czerwony w dół. Po równo (z meczami) — krótka szara kreska na
  osi, żeby odróżnić od roku bez meczów. Podpis różnicy („+3” / „-2”) nad / pod słupkiem, gdy się mieści; skala ta sama
  w obie strony (największa różnica). Legenda: więcej zwycięstw / więcej porażek; dymek — różnica, Z / R / P, bramki,
  Pkt/mecz. Ten sam tryb w Wg dekad, Wg miesięcy i Wg dni tygodnia.
- Sprawdzone w Edge (komputer 1500 px, oba motywy; telefon 390 px — Wg dekad): słupki, kreski przy zerze, podpisy,
  dymek; bez przewijania w bok, bez błędów w konsoli. tsc, eslint czyste.

## [2026-12-19] Igrzyska Olimpijskie: mecze o stawkę bez własnych statystyk

- Przed importem 1971–1980 (12 meczów IO / eIO z „NF”). Decyzja użytkownika: nowe rozgrywki „Igrzyska Olimpijskie”,
  liczone do „O stawkę”, ale bez statystyk samego IO, bo dane IO są z zasady niepełne (część meczów PZPN uznaje za
  nieoficjalne). Zasady — copilot-instructions, sekcja 23.
- Filtr „Etap”: inne rozgrywki (IO) odpadają jak towarzyskie i Liga Narodów; przyciski Turniej / Eliminacje / Baraże
  dostały dymki („Turnieje finałowe MŚ i ME (bez turniejów olimpijskich)” …), dymek „O stawkę” wymienia turnieje
  olimpijskie. Wg rozgrywek → „MŚ i ME osobno”: jeden wiersz „Inne rozgrywki” zamiast wiersza z nazwą rozgrywek.
  Listy meczów: skrót „IO” (jak MŚ / ME / LN); stare sekcje admina (mecze osoby / trenera wg lat) korzystają teraz ze
  wspólnych `getCompetitionDisplay` / `getCompetitionLevelTooltip` zamiast własnych kopii.
- Import: skróty IO / eIO i etapy IO 1972 i 1976 wg daty; miasto przyjmowane tylko, gdy w dniu meczu leżało
  w oczekiwanym kraju (wyłapało Mendozę w USA i Santa Cruz w Chile zamiast Argentyny / Boliwii).
- tsc, eslint, vitest (filtry) czyste.

## [2026-12-20] Mecze → Gole → Wg lat / dekad: PL/rywal na mecz jako słupki nałożone

- Propozycja testerów, decyzja użytkownika: zamiast dwóch linii — zielony słupek goli Polski na mecz, a na nim słupek
  rywali tej samej szerokości, bladoczerwony i półprzezroczysty, z kreską 2 px w pełnym czerwonym na poziomie rywali
  (idzie po zaokrągleniu rogów). Ta sama szerokość, bo przy całej historii słupki mają ok. 6 px — węższy słupek
  rywali byłby niewidoczny. Bez osobnego znaku dla daltonistów — decyzja użytkownika.
- Krycie w `--kv-chart-overlay-opacity` (ciemny 0,3, jasny 0,25): przy 0,45 część wspólna robiła się oliwkowa
  i przeważała nad zielenią; wariant „czerwony pod zielonym” odrzucony — rywali prawie nie widać. Legenda w nagłówku
  (Polska / rywale z próbką nałożenia, ta sama próbka w dymku) zamiast podpisów na końcu linii; lata bez meczów —
  puste miejsce, mecze bez goli — kreska na osi. Wg rozgrywek / Dom / wyjazd bez zmian (pary słupków).
- Sprawdzone w Edge (komputer 1440 px, oba motywy; telefon 390 px — Wg dekad): słupki, kreski, dymek 2022, pary
  w Wg rozgrywek i Średnia goli bez zmian; bez przewijania w bok, bez błędów w konsoli. tsc, eslint czyste.

## [2026-12-20] Mecze → Kartki → Wg lat: PL/rywal na mecz jako słupki nałożone

- Prośba użytkownika — to samo co w Golach: zielony słupek kartek Polski na mecz, na nim słupek rywala tej samej
  szerokości w szarości kart Kartki (`--kv-chart-draw`), półprzezroczysty, z kreską w pełnym kolorze na poziomie
  rywala; legenda z próbką nałożenia zamiast nazw przy końcu linii. Tryb `CardsBarsChart` `lines` → `overlay`,
  klucz belki `lines` → `perMatch` (domyślny, w adresie go nie ma — stare linki działają).
- Krycie osobne dla szarości: `--kv-chart-overlay-gray-opacity` (ciemny 0,45, jasny 0,4). Przy kryciu czerwieni
  (0,3 / 0,25) część wspólna wyglądała jak sam słupek Polski — szarość tylko przygasza zieleń; próby 0,3 / 0,45 / 0,6
  na zbliżeniach, przy 0,6 cały wykres szarzał.
- Sprawdzone w Edge (komputer 1440 px, oba motywy): słupki, kreski, dymek 2022 (Polska 2,00, rywale 1,92), Razem
  na mecz i pary w Wg rozgrywek bez zmian; telefon — jak wcześniej sama tabela; bez przewijania w bok, bez błędów
  w konsoli. tsc, eslint czyste.

## [2026-12-20] Trenerzy — zakładka Chronologia → Kadencje

- Zmiana użytkownika: nazwa mówi, co jest w wierszach (kadencja albo zastępstwo; trener z dwiema kadencjami — dwa
  wiersze), a „Chronologia” opisywała tylko domyślną kolejność — po sortowaniu po Długości czy Meczach przestawała
  pasować; krótsza na pasku zakładek w telefonie. W adresie dalej `tab=chronology` (jak `view=count` przy Liczbie
  kartek), stary `view=tenure` też prowadzi do Kadencji. Dymek przycisku Wiek → Wykres → Długość kadencji: „jak wykres
  w zakładce Kadencje”; komentarze w kodzie i copilot-instructions zaktualizowane. Dymka na samej zakładce brak —
  zakładki kart V2 nie mają dymków nigdzie.
- Sprawdzone w Edge (komputer 1440 px, telefon 390 px): zakładka aktywna z `tab=chronology` i `view=tenure`, tabela
  i ramka bez zmian, bez przewijania w bok, bez błędów w konsoli. tsc, eslint czyste.

## [2026-12-21] Piłkarze → Rywale → Ogólne → „Urodzeni w Polsce” (migracja 097)

- Pomysł użytkownika (odłożony 2026-12-20 do czasu zasad historii miast — sekcja 19): rywale Polski urodzeni w Polsce
  z liczbami przeciw Polsce, w rozwinięciu mecze. Decyzje użytkownika 2026-12-21: urodzony w Polsce = w Polsce w dniu
  urodzenia ALBO w mieście dziś w Polsce (Niemiec z Wrocławia 1930 i zawodnik ZSRR ze Lwowa 1930 — obaj na liście),
  nazwa „Urodzeni w Polsce”. Dziś: Klose (Opole), Podolski (Gliwice), Trocha (Bytom, NRD), Radziński (Inowrocław, Kanada).
- Wybór osób bez migracji — oba kraje są w krotce osoby (`lib/public/players/bornInPoland`). Miasto: migracja 097
  rozszerza `get_public_player_birthplaces` o tych rywali (kraj w dniu urodzenia — okres miasta obejmujący datę, granice
  włącznie, jak 092). Sprawdzone na produkcji (tylko odczyt): koszt planu 749 (było ~324), zbiór 616 → 620 osób,
  250 → 251 miast, +350 B; dotychczasowe wpisy bez zmian. Zbiór pobierany dopiero w tym widoku (jak trenerzy w „Też
  trener”); mapa i karta Miasta → Urodzeni biorą tylko reprezentantów Polski.
- Kolumny: Urodzony → Miejsce (bez sortowania, 11 rem, do dwóch linijek) · Mecze · Gole · Żółte · Czerwone. Pierwsza
  wersja miała wszystkie kolumny „Wszyscy” i miejsce na 15 rem — tabela wychodziła o ~100 px poza kartę, nazwiska
  ucięte („Lukas Pod…”); bez Minut i Asyst (nie było ich w pomyśle użytkownika) szerokość jak „Wszyscy”.
- Sprawdzone w Edge (komputer 1440 px, oba motywy; telefon 390 px), z miastami podstawionymi z zapytania 097: wiersze,
  ramka 4 · 7 · 2, rozwinięcie, „Urodzony Opole” na telefonie, długa nazwa w dwóch linijkach, `view=bornPoland`
  w trybie Polska → Wszyscy; bez przewijania w bok, bez błędów w konsoli. tsc, eslint, testy czyste.

## [2026-12-21] Mecze → Gole → Rekordy: Najlepsza / Najgorsza połowa

- Uwaga testerów: w Wg minut → Połowy dało się tylko sortować mecze w jednej połowie. Dwa rekordy pod Najwyższym
  remisem (decyzja użytkownika — bez nowego widoku i bez dodatku Wygrane / Remisy / Przegrane połowy): wygrana /
  przegrana połowa z największą różnicą; 1. połowa = wynik do przerwy, 2. = wynik meczu minus do przerwy (po dogrywce —
  gole z minut 46–90), dogrywka się nie liczy. Mecz raz, z lepszą / gorszą połową; wynik połowy w ramce wyniku.
- Dziś: 6:0 — 2. połowa z Gibraltarem 2014 (+1 San Marino 2009); 0:5 — 2. połowa z Belgią 2022. Wszystkie 573 mecze
  mają wynik do przerwy i minuty goli. Bez nowych danych (`recordValue` w `goals.ts`).
- Sprawdzone w Edge (komputer 1440 px, oba motywy; telefon 390 px): wiersze, rozwinięcie (10 meczów), dymek, filtr
  „niemcy”; bez przewijania w bok, bez błędów w konsoli. tsc, eslint, vitest (301) czyste.

## [2026-12-21] Piłkarze → Gole → „2+ w meczu” → Mecze: Minuty do N. gola

- Uwaga testerów: „najszybszy hat-trick, najszybsze 2 gole” — dwa odczytania (rozpiętość od 1. gola / minuta od wejścia
  na boisko); decyzja użytkownika: obie kolumny w liście meczów „2+ w meczu”, bez nowego przycisku na pełnym pasku Goli.
  N z progu (2+ / 3+ / 4+ / Klasyczne). Dziś: hat-trick od 1. gola — Kryszałowicz 3 min (Wyspy Owcze 2004),
  Lewandowski 4 (Gruzja 2015), Smolarek 10; od wejścia — Iwan 32. minuta (Kolumbia 1980), Grosicki 38., Kryszałowicz 41.;
  2 gole — 1 minuta u pięciu zawodników (Kupcewicz, Kryszałowicz, Smolarek, Lewandowski; z rywali Šesták).
- Dane: zbiór `match-summary` (~330 KB bez kompresji) pobierany dopiero w tym układzie — jak w Duetach
  (`onSummariesNeeded`; adres z `view=goals2` bez `mg=player` — od razu); do wczytania w komórkach „…”, reszta tabeli
  od razu. Bez migracji. Liczenie: `lib/public/players/goalSpeed.ts` (testy obok).
- Sprawdzone w Edge (komputer 1440 px, oba motywy; telefon 390 px): kolejność po obu kolumnach przy 2+ i 3+, „Z ławki”
  (Buksa 49. minuta), Rywale (tylko Od 1. gola: Wasiluk 16, Lineker 28), Asysty bez grupy; dymki; bez przewijania
  w bok, bez błędów w konsoli. tsc, eslint, vitest czyste.

## [2026-12-21] Trenerzy → Kadencje → „Pierwszy mecz”

- Uwaga testerów „Pierwsze mecze trenerów” (ilu wygrało / zremisowało / przegrało, gole, ilu debiutowało o stawkę);
  zestaw przyjęty przez użytkownika: drugi widok Kadencji (Wszystkie · Pierwszy mecz, `view=firstMatch`) — tabela
  (Nr · trener · mecz z wynikiem · rozgrywki · bramki + − +/− · w kadrze: Mecze, Pkt/mecz), ramka Trenerzy · W 1.
  meczu · O stawkę, wykres pod ikonką: dwa słupki (o stawkę, towarzyskie) w liczbie trenerów z odcinkami Z / R / P
  i lista trenerów z pełnym bilansem w kadrze, zawężana kliknięciem (`components/people/CoachDebutsChart.tsx`).
- Dziś: 27 trenerów, pierwsze mecze 4-9-14 (15% zwycięstw; we wszystkich meczach Polski 44%); o stawkę 7 (2-3-2:
  Pawlak, Majewski, Brzęczek, Sousa, Santos, Probierz, Urban), towarzyskie 20 (2-6-12). Najlepszy pierwszy mecz —
  Pawlak 4:1 z Gruzją 1997. Bez nowych danych i migracji (wiersze trenerów i kadencje już w karcie).
- Sprawdzone w Edge (komputer 1440 px, oba motywy; telefon 390 px z dotykiem): sortowanie po Nr, +/−, Rozgrywkach,
  Pkt/mecz; rozwinięcie; wykres — pole przy najechaniu, wybór odcinka / słupka, „← Wszyscy”; dotyk — pierwsze
  dotknięcie pole, drugie wybór; Rywale i inne zakładki ignorują `view=firstMatch`; bez przewijania w bok, bez błędów
  w konsoli. tsc, eslint, vitest (305) czyste.

## [2026-12-21] Piłkarze → Debiuty i pożegnania → „Pożegnania”

- Uwaga testerów „gole w ostatnim meczu Polaka”; decyzje użytkownika: widok w Debiutach (obok „Gole w debiucie”),
  tylko zawodnicy z odznaczonym znacznikiem „Aktywna osoba” (= zakończyli karierę piłkarską; kto jeszcze gra, może
  wrócić do kadry — np. Grosicki, Szczęsny), pole „Z golem”. Lista jak Debiuty → Wszyscy (data,
  nazwisko, wiek, gole, kartki, wynik, dorobek), ostatni mecz z całej kariery, filtry wybierają, czyje ostatnie mecze
  widać; filtr Status nie dotyczy. Bez nowych danych i migracji.
- Dziś: 428 zawodników, 12 z golem w ostatnim meczu — Boguski 2 (San Marino 10:0, 2009), Paweł Brożek (Mołdawia,
  2014), Piotr Brożek i Tomasz Nowak (Singapur 6:1, 2010), Matusiak, Magdoń, Piechna, Moskal, Janik, Dziekanowski,
  Szarmach (Francja 3:2, MŚ 1982), Lubański.
- Sprawdzone w Edge (komputer 1440 px, oba motywy; telefon 390 px): lista, pole „Z golem” (adres `dgoal=1`), sortowanie
  po golach, rozwinięcie, wyszukiwarka, Okres 2000–2009, `status=active` w adresie pomijany, powrót do Wszyscy zdejmuje
  pole; bez przewijania w bok, bez błędów w konsoli. tsc, eslint, vitest (305) czyste.
- Po przeglądzie (decyzje użytkownika tego samego dnia): nagłówki „Gole w meczu” / „Kartki w meczu” (trzy linijki
  wychodziły ponad belkę); zakładka „Debiuty” → „Debiuty i pożegnania” w dwóch linijkach 13 px (`KvTab.lines` — tylko
  ta zakładka; pasek zakładek tej samej wysokości, zakładka węższa niż dawniej), w pasku „Wszyscy” → „Debiuty”,
  „Ostatni mecz” → „Pożegnania” (z opisami w dymkach). Sprawdzone w Edge: 1440 / 1280 / 1100 px (przy 1280 i 1100
  „+1” / „+2” jak wcześniej), telefon 390 px, oba motywy.

## [2026-12-21] Mecz przerwany z wynikiem z boiska — minuty gry (migracja 098)

- Uwaga użytkownika: Malta – Polska 0:2 (7.12.1980, el. MŚ) przerwano w 77. minucie, wynik z boiska zaliczono, a
  piłkarze mieli po 90 minut. Decyzja: „zrób porządnie — z liczeniem minut”. Nowa kolumna `tbl_Matches.abandoned_minute`
  (CHECK: tylko mecz zakończony, 1–89 / z dogrywką 1–119), pole „Przerwany w minucie” w panelu admina, długość meczu
  w jednym miejscu (`regular_end` w `v_player_match_facts`, `matchRegularEnd` w `lib/matches/length.ts` — zasady
  w instrukcjach, sekcja 24), katalog meczów format 5, notka przy wyniku (dymek na listach, strona meczu, przebieg).
- Skutki dla Malty 1980: 11 Polaków 90 → 77 minut (nadal pełny mecz, nie zejście; „90 minut” w Wieku już ich nie
  liczy), zmiennicy Malty 39 → 26 i 17 → 4; gole i wynik bez zmian. Sprawdzone przed nałożeniem: treść nowego widoku
  na bazie tylko do odczytu z minutą wpisaną na sztywno (EXPLAIN: koszt 92, tylko ten mecz) — minuty jak wyżej.
- tsc, eslint, vitest (312) czyste.
- Po nałożeniu 098 (2026-12-21, użytkownik): w bazie minuta 77, CHECK jest; katalog — wszystkie krotki po 27 pól,
  pierwsze 26 bez zmian; piłkarze Polski — zmieniło się dokładnie 11 występów (tylko minuty 90 → 77), Malta 77 / 51 /
  73 / 26 / 4. Edge (1440 px oba motywy, telefon 390 px): notka na stronie meczu, dymek wyniku (Mecze, Wyniki,
  Piłkarze, Trenerzy), notka pod przebiegiem (Wyniki); Lipka 1132 minuty, Wiek → 90 minut: Milewski wypadł, pierwszy
  taki mecz Smolarka — 2.05.1981; bez przewijania w bok, bez błędów w konsoli.

## [2026-12-21] Panel admina → Kontrole → Aktywność piłkarzy (migracja 099)

- Pomysł użytkownika: lista osób z podejrzanym znacznikiem „Aktywna osoba” (aktywny = jeszcze gra w piłkę) i przełącznik
  bez wchodzenia w edycję osoby. Zakładka „Kontrole” w panelu, funkcja `get_admin_activity_check` (progi 45 / 35 lat do
  zmiany na stronie), dwie listy, podział Polacy / Rywale, zapis od razu po kliknięciu (zasady — instrukcje, sekcja 25).
  Bez wyjątków (decyzja użytkownika); lista 36–45 lat odłożona.
- Sprawdzone przed nałożeniem: treść funkcji na bazie tylko do odczytu (EXPLAIN: koszt ok. 1370, jedno przejście po
  uczestnikach meczów; ok. 2 s z CLI) — 31 osób: aktywni 6 (Polak 1, rywale 5), nieaktywni 25 (Polak 1, rywale 24).
  Wygląd strony w Edge (tymczasowa strona podglądu z tymi danymi, usunięta; 1440 px, oba motywy): bez błędów w konsoli
  i przewijania w bok.
- Po nałożeniu 099 (2026-12-21, użytkownik): strona działa, zapis przełącznikiem w panelu potwierdzony.
- tsc, eslint, vitest (317) czyste.

## [2026-12-21] Jedenastka — forma prezentacji „Jedenastka” (pomysł testerów)

- Najczęściej grający Polacy na boisku, w najczęstszej formacji zestawu: Mecze → Mecze → Wszystkie, Wg lat, Wg dekad,
  Wg rozgrywek oraz Trenerzy → Zawodnicy → Wszyscy i Ulubieni (zasady — instrukcje, sekcja 26). Decyzje użytkownika:
  wszystko od razu (Kluby i Kraje później), 5 rezerwowych, kluby w szczegółach od pierwszej wersji, przełącznik ‹ ›
  z wyszukiwaniem i Play, na start najnowsza grupa, skrót z rozwinięcia wiersza. Wygląd po trzech podejściach: boisko
  i koszulka od użytkownika (WebP w `public/boisko/`, oryginały poza repozytorium), na koszulce sama liczba meczów,
  gole z ikonką piłki — na komputerze w ramce z nazwiskiem.
- Dane sprawdzone na bazie tylko do odczytu: wszystkie 573 mecze z pozycjami 11 wyjściowych Polaków (też ławka
  i powołani), klub Polaka w składzie — 100%. Wyniki: cała historia 4-4-2 (287 z 573), 2021–2030 3-5-2 (31 z 71).
- Bez migracji. Nowy zbiór na kartach: `player-clubs-poland` dociągany tylko przy Jedenastce (Mecze — razem
  z katalogiem i piłkarzami w jednym wywołaniu; Trenerzy — na żądanie, jak piłkarze rywali).
- Sprawdzone w Edge (1440 px oba motywy, telefon 390 px): przełącznik, ← →, wyszukiwanie (1986, 1974 → 1971–1980,
  „towarz”), Play i wstrzymanie najechaniem, skrót z wiersza 2016, kluby w szczegółach; bez błędów w konsoli, bez
  przewijania w bok, podpisy zawodników się nie nachodzą (telefon: większy krok przy 5 w linii).
- Po pierwszym przeglądzie (uwagi użytkownika, ten sam dzień): gole także u rezerwowych; skrót „Jedenastka →” na górze
  rozwinięcia; ikonka przy rozwiniętym wierszu otwiera tę grupę; Trenerzy — według kadencji (Piechniczek dwa razy),
  zastępstwa bez Jedenastki (potwierdzone przez użytkownika); ruch zawodników przez `translate` zamiast `left` / `top`.
  Pomiar w Edge z GPU: przejścia idą w kompozytorze (żadne nie zgłasza „compositing failed”); bez GPU `left` / `top`
  dawały ok. 30 klatek na sekundę (co klatkę układ i malowanie koszulek z cieniem nad obrazem boiska).
- Punkt odniesienia (prośba użytkownika): z prawej strony przełącznika mecze grupy i gole Polski w zakresie filtrów
  (zgodne z tabelą: 2016 — 14 meczów, 22 gole; 1981–1990 — 118, 170; Turnieje finałowe — 41, 36; Urban — 16, 26).
  Przy okazji przegląd wszystkich 86 grup przy 360–1920 px (skrypt: kolejne grupy przyciskiem, pomiar prostokątów
  koszulki, ramki i goli): na laptopie 1024 px podpisy 5 pomocników się nachodziły, a rezerwowi wychodzili poza
  ramkę — wielkość zawodników według szerokości boiska (trzy wielkości), rezerwowi na szerokość treści; na telefonie
  gole pod ramką wchodziły na koszulkę zawodnika z linii niżej — gole przy dole koszulki. Po zmianach 0 nachodzeń;
  ucięte tylko „J. Błaszczykowski” wśród rezerwowych przy 360 px (2 grupy; pełne nazwisko w szczegółach).
- [2026-12-22] Szczegóły zawodnika z boiska w karcie obok niego (uwaga użytkownika: pole pod boiskiem się nie
  sprawdzało), pole pod boiskiem tylko dla rezerwowych. Sprawdzone w Edge przy 360–1440 px dla każdego zawodnika:
  karta w granicach boiska, nie zasłania wskazanego. Przy okazji błąd dotyku sprzed zmiany: pierwsze stuknięcie
  pokazywało i od razu chowało szczegóły (fokus, a zaraz po nim kliknięcie jak drugie stuknięcie) — fokus zaznacza
  teraz tylko z klawiatury; stuknięcie w puste boisko chowa kartę. W danych: „Slawomir Peszko” bez „ł” (SQL
  przekazany użytkownikowi).
- tsc, eslint, vitest (322) czyste.

## [2026-12-22] Mecze → Skład (migracja 100, uwagi testerów)

- Nowa zakładka karty Mecze po Kartkach (zasady — instrukcje, sekcja 27): zmiany w meczu, rotacja składu
  (stabilność), debiutanci, formacje; widoki Wszystkie · Rekordy · Wg minut · Wg lat · Wg dekad · Wg rozgrywek ·
  Dom / wyjazd · Formacje, wykresy z ikonki (w tym „debiuty na mecz wg lat” — prośba testerów). Decyzje użytkownika:
  z migracją (nazwiska w składzie i zmianach), rotacja z uwzględnieniem filtrów („trzon składu krystalizuje się
  w meczach o stawkę”) — łańcuch porównań tylko z filtrów Rozgrywki i Etap, reszta filtrów tylko ukrywa wiersze; widoki
  spójnie z Golami i Kartkami. Wiek — osobna zakładka, później.
- Migracja 100: `get_public_match_summary` w formacie 5 — 1. skład Polski (osoba, pozycja, kapitan) na końcu krotki
  meczu, kto zszedł i kto wszedł na końcu zmiany Polski. Próba na bazie tylko do odczytu (ciało funkcji, EXPLAIN —
  koszt ok. 3083, 2,6 s): 573 mecze, każdy 11 Polaków z jednym bramkarzem, 569 kapitanów; 2163 zmiany Polski, 2162
  z nazwiskiem wchodzącego (jedna bez — tak w bazie); pola 0–8 identyczne z obecnym zbiorem; osoby 2236 → 2464;
  ok. 114 KB br (było 94).
- Trenerzy → Zawodnicy → Rotacja składu — ta sama zasada łańcucha (`rotationByMatch`): przy „O stawkę” porównanie
  z poprzednim meczem trenera o stawkę; rok, miejsce, rywal tylko ukrywają mecze; granica kadencji zostaje. Przy
  okazji: przykłady na żywych danych — bez filtrów 4,70, O stawkę 3,63 (Piechniczek 3,54 → 3,00, Nawałka 5,18 → 2,89).
- Liczby (cała historia): zmiany na mecz Polska 3,77, rywale 3,58; rotacja 4,80 (O stawkę 3,86); w przerwie 27%
  zmian Polski; najczęściej 61–75 minuta; 10 formacji, 4-4-2 w 287 z 573 meczów; 19 meczów z całym nowym składem
  (np. Włochy – Polska 2020 po towarzyskim z Ukrainą), 16 z tym samym.
- Sprawdzone w Edge z podstawionym zbiorem z próby migracji (ta sama wersja danych 49559): wszystkie widoki przy
  1440 px w obu motywach (bez przewijania w bok, tabele w szerokości karty), rozwinięcia, dymki, skrót „Jedenastka →”
  (rok 2026 → Mecze → Jedenastka 2026), filtry O stawkę i rok, wszystkie wykresy z belką „Na wykresie”, telefon 390 px;
  bez błędów w konsoli. Po przeglądzie zrzutów: nazwiska w składzie bez łamania w środku (telefon), kafelek
  „Najwięcej zmian Polski” (był „Najwięcej zmian” z liczbą Polski, a wiersz o tej nazwie — obu drużyn).
- Po przeglądzie (uwagi użytkownika, ten sam dzień): Rekordy — zamiast „Największa rotacja 11” i „Ten sam skład 0”
  liczba meczów: Cały nowy skład 19 (ostatni Włochy – Polska 2020), Ten sam skład 16 (Polska – Finlandia 2025); przy
  O stawkę cały nowy 0 — „Brak; najwięcej 10 nowych — 3 mecze” i te mecze w rozwinięciu. Nowy wiersz Najdłuższa seria
  tym samym składem: 4 mecze, styczeń 1984 (Indie, Chiny, Argentyna, Chiny); O stawkę — 2 mecze, 8 razy. Rywal na
  wykresach na czerwono (jak w Golach), widok Dom / wyjazd usunięty. Przy okazji: „nowy trener” tylko przy dwóch znanych
  trenerach — Polska – Argentyna 17.01.1984 jest jedynym rozegranym meczem bez wpisanego trenera (w serii z 1984
  pokazywało się „nowy trener” między meczami z tym samym składem).
- Trenerzy → Zawodnicy → Wszyscy (pytanie użytkownika o dwie kadencje): mecz bez porównania w rozwinięciu — „–”
  z dymkiem zamiast pustej komórki: pierwszy mecz kadencji (Piechniczek: 25.03.1981 i 02.06.1996; przy O stawkę —
  02.05.1981 i 09.10.1996), brak pełnego 1. składu albo poprzedni mecz bez niego. Sprawdzone w Edge.
- Po nałożeniu 100 (2026-12-22, użytkownik): funkcja ma skład; zbiór z serwera — wersja 49559, 573 mecze, 2464
  osoby, pola meczów identyczne z próbą (różnią się tylko kraje sędziów, których próba nie liczyła), każdy mecz
  z 11 Polakami i jednym bramkarzem. W Edge na prawdziwych danych: Skład (Wszystkie, Rekordy, Wg lat z O stawkę,
  Formacje, rozwinięcie), Wyniki, Gole, Kartki i Trenerzy → Kartki wczytują się bez błędów.
- Formacje — rozwinięcie formacji (uwaga użytkownika: „nie wiadomo zupełnie, co pokazują te podwiersze”): pod
  nagłówkami Bilans / Bramki stały zmiany, rotacja i debiutanci. Teraz jak w Mecze → Wg lat: pod Pkt/mecz punkty
  z meczu (3 / 1 / 0, dymek; karne = remis), pod + / − gole Polski i rywala, Z / R / P widać z ramki wyniku. Sprawdzone
  w Edge (1440 px — kolumny równo z nagłówkami, dymek; telefon 390 px — punkty), bez błędów w konsoli.
- Doświadczenie składu i zmiana bramkarza (propozycje zaakceptowane przez użytkownika, ten sam dzień; „formacje
  w czasie” odpuszczone): doświadczenie = suma występów w kadrze zawodników 1. składu przed meczem (ze wszystkich meczów,
  bez filtrów; liczby zgodne z Piłkarzami — 550 osób, 0 różnic). Rekordy: Najbardziej doświadczony skład — 662, Andora –
  Polska 12.11.2021 (śr. 60,2, R. Lewandowski 127); Najmniej — początki danych (bez filtrów; ciekawe z Okresem — od 2000:
  Polska – Serbia 2008, 9 występów); Zmiana bramkarza — 106 meczów (ostatni Polska – Nowa Zelandia 2025, Grabara za
  Drągowskiego), w tym bramkarz z ławki po czerwonej kartce za gracza z pola (Tytoń za Rybusa, ME 2012; Przyrowski za
  Frankowskiego, 2005). Wg lat / dekad / rozgrywek — kolumna Doświadczenie (średnio: turnieje 381, eliminacje 310,
  towarzyskie 201; dekada 2021–2030 — 456), na wykresie „Doświadczenie składu”; w rozwinięciu meczu linijka z sumą
  i dymkiem z występami każdego, przy zmianie bramkarza dopisek. Sprawdzone w Edge (1440 px w obu motywach i 390 px:
  szerokość karty bez zmian, bez przewijania w bok, dymki, wykresy z liczbami całkowitymi), bez błędów w konsoli.
- Pytanie użytkownika o rotację w turniejach (bez zmian w kodzie — opinia): przy filtrze Etap „Turniej” pierwszy mecz
  turnieju porównuje się z ostatnim meczem poprzedniego turnieju (2002 Korea — 11 względem Brazylii 1986); otwarcia
  średnio 6,80 wobec 2,27 w dalszych meczach turnieju. Bez filtrów otwarcie porównuje się z ostatnim sparingiem (3,55),
  przy „O stawkę” — z ostatnimi eliminacjami (4,45).
- Doświadczenie — etap 1 (prośba użytkownika, ten sam dzień; rotację w turniejach odłożył na etap 2): w Wszystkie
  kolumna Doświadczenie zamiast Formacji (sortowanie po formacji niewiele dawało, formacje mają własny widok; formacja
  meczu — w rozwinięciu), nowy widok **Wg doświadczenia** — przedziały po 100 występów razem (do 99: 77 meczów,
  1,83 pkt/mecz; 100–199: 109, 1,57; 200–299: 176, 1,64; 300–399: 115, 1,28; 400–499: 64, 1,67; 500 i więcej: 32, 1,75),
  wykresy Punkty na mecz (średnia 1,59) i Z / R / P. Wg lat / dekad — wykres Doświadczenie wg makiety użytkownika: dwie
  linie na zawodnika, 1. skład i zmiennicy (dekady 1981–1990: 18,1 / 10,0; 2021–2030: 41,4 / 24,5; pełne składy w danych
  od 1980). Sprawdzone przed wdrożeniem: doświadczenie prawie nie wiąże się z wynikiem (korelacja z punktami ≈ 0; trener
  wystawia ogranych na mecze o stawkę — w 33 z 34 lat od 1990 skład o stawkę był bardziej doświadczony niż w sparingach).
  Makieta „wiek × doświadczenie” (mapa Pkt/mecz) — niezrobiona: na prawdziwych danych średni wiek jedenastki prawie
  zawsze 24–30 lat, wiele pól z 1–5 meczami; czeka na decyzję (zakładka Wiek). Sprawdzone w Edge (1440 px w obu
  motywach i 390 px: szerokość karty bez zmian, bez przewijania w bok), bez błędów w konsoli.
- Doświadczenie — dopracowanie (uwagi i makieta użytkownika, ten sam dzień): Wg doświadczenia — bramki średnio na mecz
  (także w Formacjach; sumy w dymkach), „Na zawodnika” zamiast „Występów” (5,3 → 50,6), nowa kolumna „% o stawkę”
  (5 / 29 / 40 / 66 / 83 / 88% — doświadczenie idzie w parze z rodzajem meczu). Nowe wykresy: **Średnia krocząca**
  (punkty ze 100 meczów o najbliższym doświadczeniu z pasmem niepewności ok. ±0,26: od 1,74 przy najmniej
  doświadczonych do ok. 1,30 przy składach z ok. 300–380 występami i z powrotem powyżej średniej 1,59; dołek w tym samym
  miejscu co przedział 300–399, 1,28) i **Przedziały w dekadach** (1981–1990: 11 / 44 / 30
  / 14 / 1 / 0%; 2021–2030: 0 / 0 / 7 / 25 / 31 / 37%). Wg lat — pole **Wygładź** przy wykresie Doświadczenie (rok
  ± 2 lata z sum; lib/public/smoothing.ts, 4 testy). Wygładzanie na innych kartach — później, gdzie pasuje (decyzja
  użytkownika). Sprawdzone w Edge (1440 px w obu motywach i 390 px: szerokość karty bez zmian, dymki, pole Wygładź),
  bez błędów w konsoli.
- Doświadczenie — przedziały na zawodnika i porównanie rozgrywek (decyzje użytkownika, ten sam dzień): Wg
  doświadczenia co 10 występów średnio na zawodnika (wcześniej po 100 razem): poniżej 10 — 83 mecze, 1,86 pkt/mecz;
  10–19 — 140, 1,54; 20–29 — 178, 1,55; 30–39 — 102, 1,34; 40–49 — 53, 1,98; 50 i więcej — 17, 1,41 (średnio 24,0 na
  zawodnika); średnia krocząca i przedziały w dekadach — też na zawodnika. Wg rozgrywek — nowy wykres Doświadczenie
  (1. skład / zmiennicy na zawodnika): towarzyskie 18,3 / 11,3, eliminacje 28,2 / 19,5, turnieje 34,7 / 22,7, Liga
  Narodów 39,1 / 26,6, baraże 46,6 / 25,5 (Liga Narodów i baraże — tylko ostatnie lata, gdy wszystkie składy były
  bardziej ograne; w każdej dekadzie od 1981 kolejność ta sama: turnieje > eliminacje > towarzyskie) i Debiutanci na
  mecz. Mapa „wiek × doświadczenie” — do zakładki Wiek (decyzja użytkownika).
- **Wygładź na wszystkich wykresach Wg lat z liczbą na mecz albo średnią** (decyzja użytkownika, ten sam dzień;
  copilot-instructions §28): Mecze → Pkt/mecz, Gole (trzy formy), Kartki (dwie), Skład (cztery — także zmiany, rotacja
  i debiutanci), Frekwencja, Piłkarze → Debiuty → Średni wiek. Rok ± 2 lata z sum (`pooledSums`, nowe w
  lib/public/smoothing.ts, 2 testy); dymek — wygładzone i z samego roku (np. Pkt/mecz 2011: 1,46 z lat 2009–2013, 68
  meczów; w samym roku 1,79). Przy okazji: podpisy osi słupków przy kroku 2,5 zaokrąglały się do całych („3, 5, 8, 13”
  na Debiutantach na mecz — 1921: 11 debiutantów w jednym meczu) — teraz „2,5 / 5,0 / 7,5” (CardsCharts, GoalsChart).
  Sprawdzone w Edge (1440 px: 15 wykresów — pole, tytuł, dymek, adres; bez pola na Bilansie, Debiutantach i dekadach),
  bez błędów w konsoli.
- tsc, eslint, vitest (341) czyste.
- **Edycje rozgrywek — migracja 101** (decyzje użytkownika 2026-12-22, pod rotację „w edycji”): tabela
  `tbl_Competition_Editions` (rozgrywki + oficjalny rok; Euro 2020 = 2020, LN 2024/25 = 2024), `tbl_Matches.edition_id`,
  reguła `competition_edition_year` (eliminacje i baraże — najbliższy rok turnieju, finały — rok meczu, finały ME 2021
  = ME 2020, LN — rok parzysty), trigger `trg_tbl_Matches_edition` (puste pole i zmiana rozgrywek / etapu / daty —
  wylicza; edycja innych rozgrywek — błąd). Jedna edycja = eliminacje, baraże i turniej. Towarzyskie, Nieoficjalne i IO
  bez edycji (IO w rotacji jak towarzyskie). Katalog meczów: rok edycji na końcu krotki (format 6 — jeszcze nie
  w rejestrze, wejdzie z kodem rotacji). Nałożona przez użytkownika, sprawdzone: 33 edycje, 307 meczów (ME 1972 …
  LN 2026/27), żaden mecz MŚ / ME / LN bez edycji, żaden inny z edycją. Nazwy i skróty („ME 2024”, „Liga Narodów
  2024/25”), faza (eliminacje z barażami / turniej) i granica rotacji — lib/public/matches/editions.ts (5 testów).
  Kontrola w panelu zbędna (trigger nie dopuszcza meczu o stawkę bez edycji); pole „Edycja” w formularzu admina — gdyby
  trafił się wyjątek od reguły.
- vitest (346) czyste.
- **Rotacja — dwa tryby, edycja w wierszu meczu, doświadczenie na zawodnika** (decyzje użytkownika 2026-12-22: „1. Ok,
  2. Wszędzie średnio na zawodnika, 3. Dodać”; copilot-instructions §27, §12, nowy §29). Katalog meczów format 6
  (`editionYear`). Rotacja: mecz po meczu (domyślnie) i pole „Rotacja w edycji” w pasku Pokaż — Mecze → Skład
  (Wszystkie, Rekordy, Wg lat / dekad / rozgrywek, nowy wykres Rotacja Wg rozgrywek) i Trenerzy → Zawodnicy → Wszyscy;
  dawny łańcuch z filtrów Rozgrywki / Etap usunięty. Liczby (cała historia): rotacja 4,80 mecz po meczu, 4,82 w edycji;
  Wg rozgrywek w edycji / mecz po meczu — turnieje 2,27 / 2,61, eliminacje 3,77 / 3,87, baraże 3,40 / 3,80, LN 4,74 /
  4,96, towarzyskie 5,67 / 5,67. Euro 2024 w edycji: Holandia — „–” (pierwszy mecz turnieju), Austria — 5 względem
  Holandii; mecz po meczu Holandia — 5 względem Turcji. Najdłuższa seria tym samym składem w edycji przeskakuje
  towarzyskie (`sameLineupRuns` po meczu porównania). Trenerzy (Wszyscy): ramka 4,69 → 4,68 w edycji. Druga linijka
  wiersza meczu — edycja z etapem („ME 2024 / Faza grupowa”, dymek „Mistrzostwa Europy 2024 - Faza grupowa”) na
  wszystkich kartach. Doświadczenie składu wszędzie średnio na zawodnika (Wszystkie, Rekordy — np. Andora – Polska 2021:
  60,2, razem 662 — kolumny Wg lat / dekad / rozgrywek, rozwinięcie). Sprawdzone w Edge (1440 px i 390 px: pole, kafelek,
  nagłówek, dymki, wykres; szerokość bez zmian), bez błędów w konsoli.
- Skład → Wg doświadczenia: wykres „Średnia krocząca” nazywa się teraz **„Średnia punktów — wygładzona”** (nazwa
  użytkownika — termin statystyczny nic nie mówił kibicom). Tytuł wykresu: „Średnia punktów na mecz a doświadczenie
  1. składu — wygładzona”; dymek przycisku zwykłym zdaniem (płynna linia zamiast słupków w przedziałach).
- Trenerzy → Zawodnicy → Wszyscy: w rozwinięciu meczu **„7 nowych”** zamiast „7 zmian” (decyzja użytkownika — „zmiany”
  to wejścia z ławki, jak przy zmianie nazwy kolumny 2026-12-09); także tytuł widoku, opis kolumny, tytuł i stopka
  wykresu, dymek Polacy a zagraniczni — „nowi w 1. składzie”. Telefon: bez kropki przed wiekiem składu — dłuższy
  podpis ucinał skróty drużyn o 1–9 px (Piechniczek 20 z 71 wierszy, Nawałka 19 z 49), teraz 0.
- **Mecze → Skład → Zmiennicy** zamiast Wg minut (decyzje użytkownika 2026-12-22 — „zapomnieliśmy o zmiennikach”;
  propozycja „co zmiennicy zrobili na boisku”, bo proste porównania mylą: liczba zmian a wynik zależy od towarzyskich
  i epoki, wynik przy pierwszej zmianie to prawie wynik do przerwy — mediana 46. minuta, zmiany są reakcją na wynik).
  Belka „Zmiennicy”: Gole i asysty · Wg minut (dawna tabela). Cała historia: 131 goli zmienników (te same co Piłkarze →
  Z ławki — 0 meczów z różnicą), 79 asyst, 149 meczów z golem albo asystą zmiennika, 77 pkt z ich goli w 43 meczach:
  remis → wygrana 24, porażka → remis 14, porażka → wygrana 5 (np. Polska – Walia 2022: bez Kamińskiego i
  Świderskiego 0:1 → +3); wygrana i bez nich 51, porażka mimo nich 16. Rekordy: najwięcej goli zmienników — 3 (Buksa,
  San Marino – Polska 2021, i jeszcze 2 mecze), najszybszy — Frankowski z Macedonią Północną 2019, gol w minucie
  wejścia. Rozwinięcie meczu — ikony gola i asysty przy zmienniku i dopisek o punktach. Sprawdzone w Edge (1440 px
  i 390 px: belki po 40 px, bez przewijania w bok, dymki, wykres i przełączanie wykresów), bez błędów w konsoli.
- tsc, eslint, vitest (353) czyste.
- **Zmiennicy — etap 2** (decyzje użytkownika 2026-12-22: kolumn w Wg lat / dekad / rozgrywek nie robić; „nos do zmian”
  u Trenerów, oś meczu i mapa — tak; copilot-instructions §12, §27). Wspólna zasada punktów `benchResult`
  (lib/public/matches/squad.ts). **Trenerzy → Zawodnicy → Zmiennicy**: Mecze · Gole · Asysty · % goli · Pkt, z rekordów
  piłkarzy (`isStarting === false`) — sumy zgodne z Mecze → Skład (131 / 79 / 77, 0 meczów z różnicą). Na start po Pkt:
  Janas 12 pkt (26 goli zmienników, 26% goli drużyny), Beenhakker 10, Engel 9, Brzęczek 7, Łazarek i Michniewicz 6,
  Sousa 5 (32% goli z ławki — najwięcej wśród trenerów z 15+ meczami), Nawałka 3 (7%), Probierz 0. **Oś meczu**
  w rozwinięciu Mecze → Skład (`MatchTimeline`): gole i zmiany obu drużyn na osi minut, pasek — stan meczu (prowadzi /
  remis / przegrywa), gol zmiennika — piłka z ▲; dogrywka — oś do 120'. **Kiedy Polska zmienia** (Zmiennicy → Wg minut,
  wykres `cshow=when`, `SubTimingChart`): przedziały minut × wynik w chwili zmiany (`subStateOf`; wszystkie 2163
  zmiany Polski mają znany wynik). Przy prowadzeniu 67% zmian po 60. minucie (61–75: 34%, 76–90+: 33%), przy remisie
  51% (32% w przerwie), przy stracie 60%, ale częściej wcześnie w 2. połowie (47–60: 10% wobec 6% przy prowadzeniu).
  W tabeli Wg minut — podział w dymku liczby zmian Polski (trzy kolumny nie zmieściły się obok wierszy meczów).
  Sprawdzone w Edge (1440 px i 390 px: bez przewijania w bok, nic nie ucięte, dymki, przełączanie, kliknięcie mapy
  otwiera przedział w tabeli).
- tsc, eslint, vitest (356) czyste.
- **Rotacja na wykresach — stała skala** (uwaga użytkownika 2026-12-22: „skala pionowa nie może się zmieniać w zależności
  od kliknięcia Rotacja w edycji — to bardzo myli”). Oś obejmuje najwyższą wartość z obu trybów (mecz po meczu i w
  edycji): Mecze → Skład → Wg lat (także z Wygładź), Wg dekad, Wg rozgrywek (`rotationScaleMax`, nowy parametr
  `scaleMax` w `CardsBarsChart`) i Trenerzy → Zawodnicy → Wszyscy (`rotationScaleMax` w osi `CoachesBarsChart`).
  Sprawdzone w Edge: podziałka ta sama w obu trybach na 7 wykresach (także z filtrem Okres i progiem „>5”, po kliknięciu
  pola bez przeładowania), bez błędów w konsoli.
- **Wygładź — stała skala na Skład → Wg lat** (decyzja użytkownika 2026-12-22: ta sama zasada co przy Rotacji). Oś
  obejmuje liczby z polem i bez (przy Rotacji — z obu trybów, cztery kombinacje): `chartScaleMax` zamiast
  `rotationScaleMax`; wygładzanie przeniesione z `chartData` do funkcji `periodPooled` / `periodPoint`, z których
  liczą i słupki, i skala. Sprawdzone w Edge: podziałka ta sama z `smooth=1` i bez na wszystkich czterech wykresach
  (Zmiany 0–6, Rotacja 0–8 we wszystkich czterech kombinacjach, Doświadczenie 0–50, Debiutanci 0–12,5; z filtrem od
  2010 — też bez zmian). tsc, eslint, vitest (356) czyste.
- **Wygładź — stała skala na pozostałych kartach** (decyzja użytkownika 2026-12-22 „Stała skala Wygładź — tak”). Oś
  z liczb samych lat także przy polu (wygładzona liczba to średnia ważona lat z okna, nie wychodzi poza ich zakres):
  Gole (`GoalsChart`), Kartki (`yearScaleMax` → `scaleMax`), Frekwencja (`AttendanceChart`), Piłkarze → Debiuty →
  Średni wiek (`DebutsChart`, także dół osi). Przed zmianą oś kurczyła się po kliknięciu: Gole 0–3 → 0–2,5, Kartki
  0–3 → 0–2,5, Średni wiek 15–30 → 20–26. Sprawdzone w Edge: podziałka ta sama z `smooth=1` i bez na 7 wykresach
  (Gole — trzy, Kartki — dwa, Frekwencja, Średni wiek), bez błędów w konsoli; Pkt/mecz — oś zawsze 0–3.

## [2026-12-22] Mecze → Wiek (uwagi testerów)

- Uwagi testerów: zależność punktów od wieku składu, wiek 1. jedenastki i „po zmianach”, Wg lat i Wg dekad z wykresami
  i wiekiem strzelców (bez Wg rozgrywek), Rekordy z najmłodszym i najstarszym strzelcem, z żółtą i z czerwoną kartką;
  makieta mapy wiek × okres → Pkt/mecz. Decyzje użytkownika 2026-12-22: zamiast „wieku po zmianach” — średni wiek
  zmienników (różnica między 1. składem a składem na koniec meczu to średnio −0,25 roku, zmiennicy są młodsi o 1,1);
  przedziały wieku po roku ze scalonymi końcami; dekady jako kolumny mapy. Nowa zakładka **Wiek** (copilot-instructions
  §30): Wszystkie, Rekordy, Wg lat, Wg dekad; bez migracji (przebiegi + daty urodzenia ze zbioru piłkarzy).
- Liczby (573 mecze, wszystkie z pełnym składem i datami urodzenia): średni wiek 1. składu 26,8, zmienników 25,8.
  Najmłodszy skład — Japonia – Polska 1981 (20,7), najstarszy — Polska – Irlandia Północna 2005 (30,2), największa
  różnica wieku — Polska – Ukraina 2026 (19,7: Lewandowski 37, Pietuszewski 18). Najmłodszy zawodnik — Kozłowski (17 l.
  163 dni, Andora 2021), najstarszy — Dudek (40 l. 73 dni, Liechtenstein 2013), strzelcy — Potulski (18 l. 227 dni,
  Nigeria 2026) i Lewandowski (38 l. 42 dni, Rumunia 2026), żółta — Pietuszewski (17 l. 315 dni) i Lewandowski,
  czerwona — Araszkiewicz (20 l. 9 dni, 1985) i Głowacki (32 l. 177 dni, 2011), kapitan — Buda (20 l. 267 dni, 1981)
  i Dudek. Dekady (1. skład / zmiennicy / strzelcy): 1981–1990 25,8 / 24,5 / 24,9, 2021–2030 27,9 / 26,6 / 28,7.
- Wykres Wg lat / Wg dekad — kropki z kreską od najmłodszego do najstarszego (nowy tryb `dots` w `CardsBarsChart`,
  dół osi `scaleMin`), Wygładź na Wg lat ze stałą osią (20–32 lata dla składu, 15–40 dla strzelców z polem i bez).
- Sprawdzone w Edge (1440 px i 390 px, ciemny i jasny motyw): wszystkie widoki, rozwinięcia, dymki tabeli i wykresu,
  kliknięcie kropki otwiera okres w tabeli, przejście Skład → Wiek zostawia widok, bez przewijania w bok, bez błędów
  w konsoli. tsc, eslint, vitest (367) czyste.

## [2026-12-23] Mecze → Wiek → Wg wieku (wykresy punktów i mapy)

- Decyzja użytkownika 2026-12-23: „zrób te wykresy w Wg wieku” — widok z krótką tabelą przedziałów (cel kliknięć
  wykresów i map), zamiast wykresów w Wszystkie. Tabela jak Skład → Wg doświadczenia: Mecze · % meczów · % o stawkę ·
  Z R P · Pkt/mecz · Bramki · Średni wiek (copilot-instructions §30).
- Liczby (573 mecze): poniżej 25 lat — 63 mecze, 1,94 pkt; 25–26 — 103, 1,63; 26–27 — 132, 1,33; 27–28 — 154, 1,47;
  28–29 — 93, 1,89; 29 i więcej — 28, 1,50. Udział meczów o stawkę rośnie z wiekiem: 10% → 25% → 43% → 59% → 72% → 61%
  (najmłodsze składy grają głównie sparingi). Wygładzona średnia — dołek ok. 26,5–27 lat (ok. 1,2 pkt), oś 24–29 lat.
- Mapy: Wiek a dekada (dekady z meczami: 1921–1930 … 2021–2030), Wiek a doświadczenie (wyraźna przekątna — młode składy
  mają mało występów: 46 meczów poniżej 25 lat i 10 występów, 2,02 pkt; 28–29 lat i 40–49 występów — 34 mecze, 2,29).
  Kliknięcie pola — przedział w tabeli z meczami tego pola („Z mapy: dekada 1991–2000 — 26 meczów z 154 …”, „Pokaż
  wszystkie”). Kolor — stała skala 0–3; zieleń z `--kv-chart-mark` (ciemna zieleń wyników w jasnym motywie wychodziła
  szara obok jaskrawej czerwieni).
- `MovingAverageChart`: nowa opcja `xFromData` (oś x od danych); Skład → Wg doświadczenia bez zmian (oś od 0).
- Sprawdzone w Edge (1440 px i 390 px, ciemny i jasny motyw): tabela, sortowanie, rozwinięcie, pięć wykresów, dymki
  pól, kliknięcie pola obu map i „Pokaż wszystkie”, bez przewijania w bok, bez błędów w konsoli. tsc, eslint, vitest
  (367) czyste.

## [2026-12-23] Mecze → Wiek → Polska a rywale (migracja 102) i rekordy rywala

- Decyzja użytkownika 2026-12-23 („zrób to wszystko, co proponujesz, włącznie z Rekordami”): nowy widok Wieku — lista
  meczów ze średnim wiekiem obu 1. składów (bez zmienników) i różnicą, wykresy wieku obu jedenastek wg lat i dekad,
  punkty i wyniki według różnicy wieku, 4 rekordy (najmłodszy / najstarszy skład rywala, Polska młodsza / starsza
  o najwięcej) — copilot-instructions §30.
- Dane: składy rywali są w bazie (572 z 574 meczów z pełną jedenastką, daty urodzenia 6229 z 6292 zawodników), ale
  zbiory publiczne nie miały ich nazwisk ani dat. Migracja 102 (nałożona 2026-12-23) — `get_public_match_summary`
  w formacie 6: na końcu krotki meczu średni wiek 1. składu rywala w dniach (pełna jedenastka, co najmniej 9 dat
  urodzenia — jak Polski); jedna liczba na mecz, bez nowych tabel i indeksów. Ciało funkcji sprawdzone przed
  nałożeniem przez EXPLAIN na produkcji (rola tylko do odczytu nie ma prawa do `person_country_on` — w kopii NULL).
- Liczby (567 meczów z wiekiem obu jedenastek z 573): rywale średnio 26,8 jak Polska, Polska młodsza w 50% meczów.
  Przedziały różnicy (lata po zaokrągleniu do 0,1): młodsi o 2+ — 70 meczów, 1,57 pkt, 37% o stawkę; o 1–2 — 104,
  1,52, 39%; ±1 rok — 236, 1,49, 51%; starsi o 1–2 — 93, 1,77, 56%; o 2+ — 64, 1,75, 39%. Do 2000 r. Polska
  młodsza od rywali (1981–1990: 25,8 wobec 26,4), od 2001 — starsza (2001–2010: 27,4 wobec 26,9). Rekordy: Grecja – Polska
  1994 (Polska młodsza o 5,2 roku; rywal 31,0 — najstarszy skład rywala), Niemcy – Polska 2014 (starsza o 6,4;
  rywal 21,9 — najmłodszy).
- `CardsBarsChart`: przy osi nie od zera zapas na liczby nad najwyższą wartością liczony z zakresu osi (dawniej × 1,12
  od zera — linie wieku z kilku lat sięgały do 30 lat); oś od zera bez zmian.
- Sprawdzone w Edge (1440 px i 390 px, ciemny i jasny motyw): lista, kafelki i dymki, sortowanie po różnicy i wieku
  rywala, rozwinięcie z wiekiem rywala (także w Wszystkie), cztery wykresy (Wygładź, dymki), kliknięcie dekady, roku
  i przedziału — lista z paskiem „Z wykresu” i „Pokaż wszystkie”, 17 rekordów z rozwinięciem; na telefonie wykres
  wg lat ukryty, bez przewijania w bok; Wyniki, Gole, Kartki i Skład na zbiorze w formacie 6 bez błędów; konsola
  czysta. tsc, eslint, vitest (372) czyste.

## [2026-12-23] Telefon 320 px — krótka data; oś meczu — czerwone kartki i niewykorzystane karne

- Przegląd Wieku (Wg wieku, Polska a rywale): użytkownik 2026-12-23 — „na razie jest ok, może kiedyś będą uwagi”.
- **Krótka data poniżej 340 px** (decyzja użytkownika 2026-12-23, punkt z 2026-12-16). Pomiar w Edge przed zmianą: przy
  320 px kolumna nazwy meczu miała 0–8 px (jedna litera albo nic), przy 340 px — 13 px, od 360 px — 33 px i więcej.
  Skróty FIFA w Barlow Condensed 15 px mają 20–23 px, więc sama krótsza data (−16 px) dawała 22 px — „SW…”. Zrobione:
  „15.10.23” (pełna data w dymku), ramka daty z mniejszym wcięciem (49 px zamiast 65), kolumna daty 3.125rem przez
  zmienną `--kv-date-col-m` na korzeniu karty (`KadraV2Layout`; `MOBILE_DATE_COL` = `var(--kv-date-col-m, 4.125rem)`)
  i odstęp między kolumnami 4 px zamiast 6 (`HEAD_CLASS`, `ROW_BASE`, tylko poniżej 340 px). Przy 320 px na skrót
  rywala zostaje 30 px; od 340 px bez zmian. Dwucyfrowy rok jest niejednoznaczny tylko dla lat 1921–1926 / 2021–2026 —
  dlatego pełna data w dymku. Sprawdzone w Edge (szerokość telefonu 320, 339, 341 i 360 px; Kartki, Wiek, Skład, Gole):
  kolumny nagłówka i wierszy w tych samych miejscach, konsola czysta.
- **Oś meczu — czerwone kartki i niewykorzystane karne** (decyzja użytkownika 2026-12-23). W rzędzie goli drużyny także
  karny obroniony / chybiony (bez serii karnych) i czerwona / druga żółta kartka; dymek kartki mówi, czy drużyna gra
  w osłabieniu („Polska w dziesiątkę”, „Armenia w ósemkę”), kartka poza boiskiem — „bez osłabienia drużyny”; legenda
  tylko ze znaczkami z tego meczu. Sprawdzone w Edge (1440 i 390 px): Polska – Grecja 2012 (Szczęsny 69′, Sokratis
  44′ — druga żółta, karny Karagunisa obroniony 71′), Armenia – Polska 2001 (Bąk 87′, Armenia trzy czerwone — w ósemkę).

## [2026-12-23] Trenerzy → Zmiennicy — wykres; Wygładź zamiast osobnych wykresów; znaczniki turniejów; Piłkarze → Wiek — gole na mecz

- **Trenerzy → Zawodnicy → Zmiennicy — wykres** (decyzja użytkownika „tak”, forma z propozycji): „Na wykresie” —
  % goli zmienników (słupek = trener, przerywana — średnia listy z sum) · Punkty z ich goli (bez średniej). Trenerzy
  chronologicznie, zastępstwa przygaszone; kliknięcie — wiersz w tabeli. Średnio 15%; najwięcej Sousa 32%, Michniewicz
  31%, Engel 29%; punkty — Janas 12, Beenhakker 10. Ze stopki usunięte zdanie o pięciu zmianach od 2020 r. (w
  towarzyskich wolno było więcej wcześniej — nieścisłe).
- **Wygładź zamiast osobnego wykresu** (decyzja użytkownika: ta sama zależność w innej formie — przełącznik, nie osobny
  wykres): „Średnia punktów — wygładzona” w Skład → Wg doświadczenia i Wiek → Wg wieku zastąpiona polem „Wygładź” przy
  Punktach na mecz (słupki przedziałów → płynna linia ze 100 meczów); stary adres `cshow=rolling` otwiera Punkty na mecz
  z polem. To samo pole przy Wiek → Polska a rywale → Punkty a różnica wieku (oś x ze znakiem, z lewej Polska młodsza).
  Dymek pola — `smoothLineTitle`; `MovingAverageChart` — podpisy osi x w okrągłych miejscach (20, 25, 30) i `xFormat`.
- **Znaczniki turniejów** (decyzja użytkownika „tak”): ▲ pod osią lat przy latach turniejów finałowych MŚ, ME
  i turniejów olimpijskich z udziałem Polski (z wszystkich rozegranych meczów, bez filtrów; nazwa edycji z bazy — ME 2020
  przy 2021), legenda w nagłówku, linijka w dymku roku. Wykresy Wg lat w Meczach (Mecze, Gole, Frekwencja, Kartki, Skład,
  Wiek, Polska a rywale) i Piłkarze → Debiuty. Dziś 11 lat (1982 … 2024); 1972–1978 — gdy te mecze będą publiczne.
- **Piłkarze → Wiek → Wszyscy — „Gole na mecz według wieku zawodnika”** (z propozycji nowych wykresów użytkownik wybrał
  tylko ten): ta sama lista co tabela, występy w polu ze znaną datą urodzenia (bez meczów w bramce); słupki lat (poniżej
  20 · 20 … 34 · 35 i więcej), dymek z liczbą występów, goli i najlepszym strzelcem w tym wieku; Wygładź — okno 1/12
  listy (ok. 650 z 7,8 tys. występów; ze 100 albo 300 linia była poszarpana). Wynik: średnio 0,11 gola na mecz, lata
  20–34 między 0,08 a 0,16 — wiek prawie bez związku; 35 i więcej — 0,22. Tylko Polska (u Rywali niepełne składy).
- Sprawdzone w Edge (1440 i 390 px): wykres Zmienników w obu trybach; Wygładź w trzech miejscach i stary adres
  `cshow=rolling`; znaczniki na wszystkich wykresach Wg lat (brak na dekadach), dymki; Piłkarze → Wiek — słupki, linia,
  pole w adresie (`smooth=1`), Rywale bez wykresu, telefon bez przewijania w bok; konsola czysta. tsc, eslint,
  vitest (375) czyste.

## [2026-12-23] Słupki / Linia zamiast pola Wygładź na wykresach zależności od liczby

- Uwaga użytkownika: pole „Wygładź” robiło dwie różne operacje. Przegląd w Edge wszystkich 19 wykresów z polem:
  15 wykresów Wg lat — rok ± 2 lata (okno stałej szerokości, liczby z sum, forma i oś bez zmian); 4 wykresy zależności
  od liczby — płynna linia (okno stałej liczby meczów z pojedynczych meczów, zmienia formę wykresu, oś i kliknięcie; oś
  skakała: punkty 0–2,5 / 0–2,0 → 0–3, Piłkarze 0–0,3 → 0–0,20; na brzegach linia wyrównuje skrajne wartości — słupek
  „35 i więcej” 0,22, linia kończy się przy 33 latach na ok. 0,12).
- Decyzja użytkownika: przyciski **Słupki / Linia**. Zrobione: druga grupa przycisków po kresce w belce „Na wykresie”
  (`KvViewBar` `forms`; wysokość belki bez zmian — 39,5 px; na telefonie wybrane zawsze widoczne, reszta pod „+N”);
  „Wygładź” tylko na osi lat. Oś y wspólna: punkty 0–3 w obu formach (`CardsBarsChart axis`), Piłkarze — z najwyższego
  słupka i pasma linii (0–0,30). Stan osobny od Wygładź (`line=1`; wcześniej wspólny — w Wiek → Polska a rywale ☑ przy
  Średnim wieku wg lat przechodziło na Punkty a różnica wieku jako linia); stary `cshow=rolling` — forma Linia. Dymek
  „Linii” — z czego liczone jest miejsce linii i ostrzeżenie o brzegach; tytuł „; płynna linia — bez przedziałów”.
- Sprawdzone w Edge (1440 i 390 px): cztery wykresy w obu formach (oś y ta sama, adres `line=1` i powrót), stare adresy
  `cshow=rolling`, rozdzielenie stanu w Polska a rywale, Wygładź na wykresach Wg lat (Skład, Wiek, Debiuty) bez zmian;
  konsola czysta. tsc, eslint, vitest (375) czyste.

## [2026-12-23] Stadiony — porządek, dawne i krótkie nazwy (migracja 103)

- Szkic planu (TODO 1d) i decyzje użytkownika 2026-12-23: Poznań — Stadion im. 22 lipca i Stadion Miejski to różne
  obiekty; bez nazw sponsorskich (nazwa bez sponsora, jeśli obiekt kiedyś taką miał; nazwa firmy, gdy innej nigdy nie
  było); odbudowa — przebudowa etapami z grą = jeden wpis, wyburzenie i budowa od nowa = osobny wpis (Lubin zostaje
  dwoma), chyba że ta sama nazwa (Wembley); krótkie nazwy przy stadionie i przy dawnych nazwach, wymagane powyżej
  30 znaków; pojemności stadionów w bazie nie będzie w ogóle; kontrola w adminie — tak.
- Przegląd danych (odczyt z bazy): 245 stadionów, każdy z miastem; w meczach (bez PARTIAL) miasto meczu zawsze = miasto
  stadionu; prawdziwych dubli brak; 20 nazw ponad 30 znaków (najdłuższa 65 — Lubin), 38 ponad 25. Red Bull Arena
  i Allianz Arena bez meczów to stadiony domowe klubów RB Lipsk i Bayern w adminie.
- Etap A (SQL w rozmowie, wykonany przez użytkownika 2026-12-23): 7 nazw — Signal Iduna Park → Westfalenstadion,
  Deutsche Bank Park → Waldstadion, Veltins-Arena → Arena AufSchalke, Strawberry Arena → Nationalarenan, „Stadion Rajko
  Mitić/Crvena Zvezda” → Stadion Rajko Mitic, dwa ozdobne apostrofy (Kirjat Eli'ezer, Dall'Ara).
- Etap B i C — migracja 103 (`tbl_Stadiums.short_name`, `tbl_Stadium_Name_Periods` z krótką nazwą i uwagą o obiekcie,
  `stadium_name_on`, katalog meczów format 7, wyszukiwarka format 3) i kod (§32): nazwa z dnia meczu przy meczach,
  obecna (krótka na telefonie i w filtrze) przy grupowaniu, „w tym …” w karcie Stadiony, „· dziś …” i uwaga na stronie
  meczu, strona miasta; admin — krótka nazwa i sekcja „Dawne nazwy” na stronie stadionu, wyszukiwanie po dawnych
  nazwach na liście i w formularzu meczu (nazwa z dnia meczu), import po dawnej nazwie; Kontrole → Stadiony.
  tsc, eslint, vitest (389) czyste.
- Migracja 103 nałożona przez użytkownika 2026-12-23. Sprawdzenie: baza (tabela, funkcje, wyzwalacze, polityki,
  katalog format 7, wyszukiwarka format 3); Edge 1440 / 390 px na kopii danych z próbnymi okresami — wyszukiwarka
  „dawniej: …”, Miasta → mecze pod nazwą z dnia meczu, karta Stadiony „w tym …”, Frekwencja → dymek rekordu z nazwą
  z dnia meczu, bez błędów w konsoli. Karta Stadiony: krótka nazwa także na komputerze (pełna ucinała miasto
  i „w tym …”; decyzja użytkownika).
- Etap D (decyzje użytkownika 2026-12-23, SQL w rozmowie; źródła: polska i angielska Wikipedia, puskas.com,
  crvenazvezdafk.com, stadiumguide, stadiumdb). 19 krótkich nazw („Stadion im. + nazwisko”, nazwa klubu, UWC Stadium).
  Zmiany nazw: San Paolo → Stadio Diego Armando Maradona (4.12.2020), Comunale → Stadio Olimpico Grande Torino,
  Stadion Górnika → Stadion im. Ernesta Pohla (5.04.2004), Mielec → Stadion Miejski im. Grzegorza Lato (29.11.2023),
  Stadio Adriatico → … Giovanni Cornacchia (22.10.2009), Estadio de Tenerife → Estadio Heliodoro Rodriguez Lopez (od
  1950), Hidegkuti → Hungaria koruti stadion (mecz 1921 na boisku MTK zniszczonym w czasie wojny), Reymana — pełna
  nazwa, A. Le Coq Arena → Lillekula staadion (sponsor od 2002), Ramon de Carranza → Estadio Nuevo Mirandilla
  (24.06.2021; spór o powrót nazwy bez rozstrzygnięcia). Lipsk: Red Bull Arena (sponsor od 2010; 2004–2010
  Zentralstadion, zbudowany w wałach starego) połączona z Zentralstadion Leipzig, klub RB Lipsk na tym wpisie.
  20 okresów nazw: Łużniki — Centralny Stadion im. Lenina, Nepstadion (do 1.04.2002), Stadionul 23 August, Stadion
  Crvena zvezda (do 20.12.2014), Legia — Stadion Wojska Polskiego (do 2014; „Pepsi Arena” tylko marketingowo),
  Stadion Wisły Kraków (do 22.01.2008), Bydgoszcz — Stadion Wojska Polskiego (do 24.06.2003) i Bydgoski Stadion
  Miejski (2008–2010), Stadion Wisły Płock (do 29.03.2004), Stadion Miejski w Szczecinie (do 25.07.2004), Stadion GKS
  Bełchatów, Stadio Olimpico di Serravalle (do 1.09.2014), Estadio Mateo Flores (do 8.08.2016), Stadion Heysel (do
  22.08.1995) i dawne nazwy sześciu przemianowanych. 8 uwag „stary stadion”: Wembley, Estadio da Luz, Lokomotiw,
  Widzew, Tehelne pole, Jose Alvalade, Estadio Nacional de Costa Rica, Zentralstadion. Daty znane tylko z miesiąca
  lub roku — ostatni dzień pewnej starej nazwy. Bez zmian: Murcja (Enrique Roca — sponsor), Kowno i Białystok
  (przebudowa etapami), Ateny, Santa Cruz (źródła bez dat lub sprzeczne).
- Etap D wykonany przez użytkownika 2026-12-23. Sprawdzenie: baza (28 okresów, 23 z krótką nazwą, żadna nazwa ponad
  30 znaków bez krótkiej, 244 stadiony, klub RB Lipsk na Zentralstadion Leipzig) i Edge na prawdziwych danych — strona
  meczu („Wembley · stary stadion”, „Stadion Heysel · dziś Stadion Króla Baudouina I”, Legia 1984 / 2011 „Stadion
  Wojska Polskiego · dziś …”), wyszukiwarka (san paolo, heysel, wojska polskiego, lenina), karta Stadiony.
- Karta Stadiony i Kluby (uwagi użytkownika 2026-12-23): zamiast „w tym …” (dawne nazwy się nie mieściły) szary
  dopisek „· 1 dawna nazwa” / „· 2 dawne nazwy” / „· stary stadion”, pełna informacja z latami w dymku. Stadiony —
  rozwinięcie jak w Krajach: belki kolejnych nazw z dnia meczu z bilansem, mecze pod spodem (`splitVenueParts`,
  `VenueRow.parts` i `history`); jedna część — sama lista meczów. Kluby — `ClubRow.formerNameYears` (na prawdziwych
  danych np. Ząbkovia Ząbki — Dolcan Ząbki 2014). Kraje bez zmian. tsc, eslint, vitest (390) czyste; Edge 1440 / 390 px:
  Bruksela (Heysel 1980–1990 / Króla Baudouina I 2003–2022), Wembley, Widzew, Legia, Bydgoszcz, Ząbki — bez
  przewijania w bok i błędów w konsoli.
- Bydgoszcz (uwaga użytkownika): imię Zdzisława Krzyszkowiaka stadion ma od 25.06.2003 (uchwała rady miasta) do dziś;
  „Bydgoski Stadion Miejski” (2008–2010) podaje tylko polska Wikipedia, bez dni i bez pewności, czy z patronem —
  angielska Wikipedia i stadiumdb jej nie znają. Okres usunięty (SQL w rozmowie, wykonany przez użytkownika
  2026-12-23; w bazie został jeden okres — „Stadion Wojska Polskiego” do 24.06.2003); mecze 2009 mają obecną nazwę.

## [2026-12-23] Okrągłe liczby → Mecze — żółte i czerwone kartki Polski

- Prośba użytkownika 2026-12-23: „w zakładce mecze dodaj kartki żółte i czerwone — dla PL”. Dwie miary na pasku
  „Pokaż”: **Żółte kartki** (co 100 na start) i **Czerwone kartki** (co 10). Wiersz jak w Golach: Nr · ukarany z ikoną
  kartki (żółta / druga żółta / czerwona; dymek z minutą) · mecz; telefon — rodzaj i minuta kartki w rozwinięciu.
- Liczenie jak w Mecze → Kartki: żółte = żółta + druga żółta, czerwone = druga żółta + bezpośrednia czerwona (druga
  żółta jest i N-tą żółtą, i M-tą czerwoną); tylko zawodnicy, mecze od 31 maja 1970 r. (filtry przed 1970 —
  komunikat `NO_CARD_MATCHES_MESSAGE`). Kolejność w meczu ze zbioru „podsumowanie meczu” (095: minuta, doliczona,
  kolejność zdarzeń) — `polandCardsOf` w `lib/public/milestones/milestones.ts` (testy); zbiór wczytywany dopiero przy
  kartkach. Rodzaj słowa: „Pokaż ostatnią”, w kolumnie Nr „żółta” / „czerwona” i „ostatnia”.
- Dane (wersja 49595): 721 żółtych (pierwsza Janusz Sybis 27.02.1980, 100. Leśniak 1993, 500. Mila 2014, 700.
  Lewandowski 26.03.2026), 27 czerwonych (1. Wdowczyk 1984, 10. Kłos 1998, 20. Peszko 2010, ostatnia Krychowiak 2021;
  prognoza „–” — w ostatnich 5 latach żadnej). Zgodne z `players-poland` (703 żółte + 18 drugich żółtych, 27 czerwonych).
- tsc, eslint, vitest (18 w okrągłych liczbach) czyste; Edge 1440 / 390 px: oba paski 39,5 px na każdej mierze (nic nie
  skacze), na telefonie pasek „Pokaż” chowa dwie miary pod „+2” (mechanizm jak przy zakładkach), bez przewijania w bok
  i błędów w konsoli.

## [2026-12-23] Kluby → Ogólne — przebudowa na szkielet kart V2 (migracja 104)

- Prośba użytkownika 2026-12-23: „Na razie zrób Ogólne wg Twojej propozycji — i pamiętaj, że ta karta bazuje jeszcze
  na starych mechanizmach i designie”. Karta przepisana na wzór Sędziów / Trenerów: nagłówek `KvHeadGroup` z liczbą
  w nagłówku, Lp, „Według” na telefonie (Zawodnicy + kolumna zmienna, na start Występy), wiersze grup
  `kvGroupRowClass`, rozwinięcie `KvExpansion` (zawodnicy klubu z latami, występami, golami, asystami; „Strona
  klubu →”), pasek „Pokaż” z przełącznikami i ikonkami form (dokumentacja §16).
- Nowe: kolumna Asysty; okres przy nazwie; widoki Wg lat / Wg dekad (kluby z występami z okresu, „· 84% z zagranicy”
  w wierszu); przełączniki „>1” (więcej niż jeden zawodnik) i Polskie / Zagraniczne (tylko Polska); mapa świata
  w Wszystkich (Kluby · Zawodnicy · Występy); wykres udziału występów w klubach zagranicznych (Polska → Wg lat /
  Wg dekad); „Oznacz dekady kolorem” (klub — dekada z największą liczbą meczów jego zawodników).
- Migracja 104 (`get_public_player_clubs`): miasto i województwo klubu oraz okresy kraju miasta klubu — klub polski
  albo zagraniczny według dnia meczu (Pogoń Lwów w 1921 r. — polski; bez 104 liczony jako ukraiński). Zbiór
  `player-clubs-*` format 2. Zapytanie z 104 sprawdzone na bazie tylko do odczytu: ok. 3 s z połączeniem,
  785 KB JSON (obie części), 189 okresów w części Polski (296 klubów, 47 z województwem).
- Dane (wersja 49595, przed 104): 284 kluby z 35 krajów, 550 zawodników; Legia 87 zawodników, 852 występy, Wisła 73
  gole, Bayern 56 goli (1 zawodnik); udział zagranicy według dekad: 1981–1990 10%, 1991–2000 44%, 2001–2010 55%,
  2011–2020 74%, 2021–2030 90% (rok 2024 — 93%, 189 z 204 występów). Rywale: 1319 klubów z 94 krajów.
- tsc, eslint, vitest (8 testów klubów) czyste; Edge 1440 / 390 px: pasek „Pokaż” 39,5 px w każdym widoku, przy
  wykresie i mapie (nic nie skacze), liczba w nagłówku w linii napisów kolumn, kliknięcie słupka otwiera rok w tabeli,
  bez przewijania w bok i błędów w konsoli.
- Migracja 104 nałożona przez użytkownika 2026-12-23 (wersja 49596): części Polski 296 klubów (295 z miastem, 47
  z województwem, 189 okresów kraju), rywali 1326 (22 z województwem, 746 okresów). Sprawdzone w Edge: 1921 r. —
  „0% z zagranicy” (Pogoń Lwów polska; słupek 1921 zniknął z wykresu), „Polskie” + „pogo” — Pogoń Szczecin i Pogoń
  Lwów, dymek nazwy klubu z miastem; Jedenastka (Trenerzy, Mecze) i Mecze → Skład wczytują kluby bez błędów.
- Po uwagach użytkownika (2026-12-23, zrzut szczegółów Hiszpanii na mapie): w szczegółach kraju zakładki Kluby /
  Zawodnicy (Hiszpania: 14 klubów, 16 zawodników — Lewandowski 37 występów, 14 goli w FC Barcelonie), klub rozwijany
  strzałką do listy zawodników z występami i golami; dymek „W tym kluby, które w dniu meczu były w innym kraju” przy
  kraju (Wg krajów, mapa) i „W dniu meczu: …” przy nazwie klubu. Wspólne `KvMapRegionDetails` dostało to jako opcje
  (`lists`, `children`) — mapa Sędziów sprawdzona bez zmian. Edge 1440 / 390: bez przewijania w bok i błędów.

## [2026-12-27] Kluby — układ zakładek i dopiski w Ogólnych (migracja 105)

- Lista użytkownika (piłkarze wg liczby klubów, kartki, porównanie polskich i zagranicznych, piłkarze z polskich klubów
  przeciw Polsce, wiek, rekordy, kluby wg federacji, mapki z występami i golami, mecze z zawodnikiem klubu i ich
  procent, z ilu klubów składa się reprezentacja) ułożona w zakładki — przyjęte przez użytkownika 2026-12-27 razem
  z dodatkowymi pomysłami (wykres „Ligi”, Jedenastka klubu); plan w `TODO.md` (punkt 1, Kluby).
- Ogólne (zrobione): kolumna **% meczów** (mecze z zawodnikiem klubu z meczów zestawu; w roku / dekadzie — z meczów
  okresu; Legia 71%, Lech 49%, Wisła 39%; Wg krajów — Polska 95%, Niemcy 67%, Włochy 43%); widok **Wg konfederacji**
  (dzisiejsza konfederacja kraju klubu, inna z dnia meczu w dymku — decyzja użytkownika); mapa: „Na mapie” + **Gole**,
  ujęcie **Polska** (województwa — Mazowieckie 5 klubów, 115 zawodników, 78 goli); Rywale — przełącznik **Polskie**
  (22 kluby, 46 zawodników rywali z polskich klubów); wykres **Kluby polskie a zagraniczne** („pojedynek” jak
  u Trenerów: kluby 46 / 237, zawodnicy 471 / 243, występy 4139 / 4325, gole 384 / 481, gole na występ 0,09 / 0,11,
  minuty na występ 64 / 70, w 1. składzie 69% / 80%); **Jedenastka klubu** (ikonka i skrót w rozwinięciu; Legia 4-4-2
  w 217 z 407 meczów, tylko występy jako gracze klubu — `buildBestEleven` z filtrem występów).
- Migracja 105: konfederacje krajów klubów w zbiorze `player-clubs-*` (format 3) — zapytanie sprawdzone na bazie
  tylko do odczytu: ok. 3 s, część Polski 40 krajów, rywali 99 (Izrael w AFC do 1974, Kazachstan w AFC 1992–2001,
  Australia w OFC do 2005).
- tsc, eslint, vitest 398 czyste; Edge 1440 / 1024 / 390 px przed 105 (serwer na chwilę bez sprawdzania pola
  konfederacji): pasek „Pokaż” 39,5 px we wszystkich widokach i formach, kreski kolumn nagłówka i wierszy w tych samych
  miejscach, telefon bez przewijania w bok, wykres Trenerów i mapa Sędziów bez zmian, bez błędów w konsoli.
- Po nałożeniu 105 przez użytkownika (Edge): Polska — UEFA 264 kluby, CONCACAF 9, AFC 8, CONMEBOL 2, Bez klubu 1;
  Rywale — dymki klubów Izraela (1988 „poza konfederacjami”) i Australii (OFC 1999 / 2002).
- Uwaga użytkownika 2026-12-27: liczby z dopisków w wierszu mają mieć własne sortowalne kolumny. Zrobione: kolumna
  **Kluby** w Wg krajów / Wg konfederacji / Wg lat / Wg dekad i **% z zagranicy** w Polska → Wg lat / Wg dekad (dymek:
  „Występy w klubach zagranicznych: 134 z 140 …; 22 kluby zagraniczne”; przy Polskie / Zagraniczne „–”; ▼ 2019 96%,
  ▲ 1921 0%, ▼ Kluby — 2013 r., 42 kluby); dopiski w wierszach i region „Europa” usunięte; „Brak klubu” jako grupa
  „Bez klubu”, zawsze na końcu i bez liczenia w nagłówku. Osiem kolumn w latach / dekadach dawało 1008 px przy 907 px
  miejsca (1280) i 986 (1366 / 1440): węższe kolumny (Kluby 4,25, Zawodnicy 5,25, % meczów 4,75, Występy 5,
  % z zagranicy 6 rem) i nazwa od 11 rem w latach / dekadach (wiersz to rok) — wszystkie karty i widoki 907 / 907
  i 986 / 986, nazwy klubów w rozwiniętym roku bez obcinania.
- tsc, eslint, vitest 399 czyste.

## [2026-12-27] Kluby → Skład — z ilu klubów składa się drużyna w meczu

- Tabela 9 punktów zaakceptowana przez użytkownika 2026-12-27 (bez serii — „najdłuższa seria meczów z zawodnikiem klubu”
  przechodzi na kartę Serie; plan w `TODO.md`). Kod: `components/clubs/ClubSquadTab.tsx` (hook jak zakładki Meczów),
  `lib/public/clubs/squad.ts` (+ testy), wykres `components/clubs/ClubLeaguesChart.tsx`, numer meczu wydzielony do
  `lib/public/matches/numbers.ts` (wspólny z kartą Mecze, bez zmian w liczeniu); dokumentacja §16.
- Polska (573 mecze): średnio 11,33 klubu na mecz (1. skład 8,87), 7,55 zawodnika z klubów zagranicznych; rekordy —
  z jednego klubu 8 (Legia, Polska – Białoruś 1996), w 1. składzie 7 (Rosja – Polska 1996, Cracovia 1921), gole 4
  (R. Lewandowski / Bayern 2014 i trzy inne), najwięcej klubów 19 (Polska – Ukraina 2026), najmniej 4 (Węgry – Polska
  1921), krajów 13 (Polska – Słowacja 2007), z zagranicznych 16 (16 meczów), z polskich 21 (Korea Północna 1986),
  pierwszy 1. skład bez klubu polskiego — Irlandia Północna – Polska 2002 (68 takich meczów), pierwszy mecz bez klubu
  polskiego — Ukraina – Polska 2013 (29), ostatni bez zagranicznego — Mołdawia – Polska 2014 (94). Ligi (kraj klubu
  w dniu meczu, RFN z Niemcami): 2011–2020 Polska 26%, Niemcy 18%, Włochy 16%; 2021–2030 Włochy 28%, Anglia 15%,
  Polska 10%. Kolory lig sprawdzone walidatorem (sąsiednie pary w obu motywach).
- Rywale (571 meczów): 9,79 klubu i 6,55 zawodnika spoza kraju na mecz (Nigeria 2026 — 19 z 19); „spoza kraju” —
  kraj klubu i kraj rywala w dniu meczu (ZSRR, RFN, NRD, Czechosłowacja w latach 80. — 0; Jugosławia 1990 — 7 z 12).
  Mecz bez klubu żadnego zawodnika (Korea Północna 1986) pominięty — inaczej rekord „najmniej klubów” wynosił 0.
  Polska – Litwa 1997-02-14 — wszyscy 15 zawodnicy Litwy z FBK Kaunas (rekord „z jednego klubu” 15): dane poprawne,
  taki był skład (potwierdzenie użytkownika 2026-12-27; mecz uznany przez PZPN za oficjalny).
- Szerokość: sześć kolumn w jednej ścieżce siatki (kreski między grupami jak między kolumnami, w belce i w wierszach
  w tych samych miejscach), nazwa meczu od 11,5 rem — 986 / 986 px na 1366 / 1440; na 1280 tabela przewija się
  w poziomie jak zakładki Meczów (strona 1285 / 1280 tak samo jak Mecze → Skład). Telefon 390 px bez przewijania.
- Przy okazji: dymek wykresów Kluby → Wg dekad mówił „z tego dekady” (Ogólne — ClubsForeignChart) — poprawione
  na „z tej dekady”.
- tsc, eslint, vitest 411 czyste; Edge 1440 / 1366 / 1280 / 390 px, oba motywy, bez błędów w konsoli. Kolory lig
  sprawdzone ze zmiennymi wstrzykniętymi do strony — serwer deweloperski podawał jeszcze stary globals.css.
- Dopiski tego samego dnia (prośba użytkownika: „dodaj wygładź do proponowanych wykresów, ponadto dodaj flagi krajów
  do zawodników”):
  - ☑ Wygładź (rok ± 2 lata z sum, §28) na trzech wykresach Wg lat: Ogólne → Polska — udział występów w klubach
    zagranicznych (1983: 6% w samym roku, 7% z lat 1981–1985, 764 występy), Skład → Kluby w meczu (1994: 10,00 / 8,30 →
    10,17 / 8,52 z 52 meczów), Skład → Rywale → Spoza kraju (1999: 5,50 → 6,70 z 57 meczów). Ligi (100%) i Wg dekad —
    bez pola. Oś stała (z liczb samych lat). Ogólne → Wg lat nie miały belki „Na wykresie” — belka z samym polem
    (`KvViewBar` bez kreski przed polem, gdy nie ma przycisków).
  - ClubsForeignChart: tytuł i legenda turniejów przeniesione z SVG do nagłówka HTML (jak ClubLeaguesChart) — na
    telefonie tytuł nachodził na legendę już bez dopisku „wygładzone”.
  - Flagi reprezentacji przy zawodnikach rywali w rozwinięciu klubu (Ogólne, wszystkie widoki trybu Rywale):
    `ClubPlayerEntry.teams` — reprezentacje z meczów zawodnika jako gracza klubu, od najwcześniejszej (Dynamo Kijów:
    Błochin — ZSRR, Jarmołenko — Ukraina; Cracovia z ☑ Polskie: Kallman i Hoskonen — Finlandia, Suvorov — Mołdawia).
  - vitest 411 (+ asercja reprezentacji w teście klubów), tsc, eslint czyste; Edge 1440 i 390 px bez błędów, bez
    poziomego przewijania; adres `smooth=1` tylko na wykresach z polem, wejście ikonką — pole wyłączone, przełączenie
    na Ligi i z powrotem zostawia pole.

## [2026-12-27] Kluby → Debiuty — z których klubów debiutowali reprezentanci, pierwszy reprezentant z klubu

- Tabela 9 punktów zaakceptowana przez użytkownika 2026-12-27 („1. pierwszy występ 2. ok 3. Bez rekordów”; uwaga
  ogólna: zakładki nie muszą mieć takich samych widoków jak sąsiednie — bez Rekordów i bez Wg konfederacji). Kod:
  `components/clubs/ClubDebutsTab.tsx` (hook jak Skład), `lib/public/clubs/debuts.ts` (+ testy), wykres
  `components/clubs/ClubSplitChart.tsx`; wspólne części Ogólnych i Debiutów wydzielone do
  `components/clubs/clubParts.tsx` (nazwa klubu w wierszu, dymki, mapy — w Ogólnych bez zmian w wyglądzie);
  `shortDate` z `matchTableParts` wyeksportowana. Dokumentacja §16.
- Tylko Polska: w trybie Rywale zakładki nie ma (adres z `clubMode=rivals` otwiera Ogólne; przełączenie na Rywali
  z Debiutów — Ogólne z widokiem o tej samej nazwie). Debiut = pierwszy występ w kadrze z całej kariery; filtry
  wybierają mecz debiutu; klub i jego kraj — z dnia debiutu.
- Dane (katalog: 1921 i 1980–2026): 550 debiutantów z 122 klubów, 89 (16%) z klubów zagranicznych; Legia 53 (10%,
  średni wiek 23,4, 27 z 10+ meczami, 1026 meczów w kadrze), Lech 46, Wisła 36, Górnik 35, Widzew 29. Wg krajów:
  Polska 43 kluby / 460 debiutantów (84%), Włochy 13 / 16, Niemcy 13 / 15. Udział zagranicy: 2021–2030 — 60%,
  2011–2020 — 31%, 2001–2010 — 16%. Pierwszy reprezentant: 283 kluby (46 polskich, 237 zagranicznych; ramka liczy kraj
  klubu w dniu tego meczu); najnowsze — Elversberg (Ł. Poręba, debiut), Sabah Baku (T. Puchacz, 16. mecz), Slavia
  Praga (W. Nowak, debiut). Rok 1980 pokazuje zawyżoną liczbę „debiutantów” (ok. 40 — zawodnicy grający od lat 70.),
  bo mecze 1922–1979 nie są jeszcze wczytane; bez dopisku na stronie (zasada: projekt pod pełne dane).
- Wykres: słupek liczby z dwóch części (polskie `--kv-chart-home` od dołu, zagraniczne `--kv-chart-away`) — para z
  Frekwencji / Składu, walidator palety (tło `--kv-row-bg`): ciemny ΔE 20,6, jasny 21,5 przy daltonizmie, kontrast ≥ 3 : 1.
  Bez nowych zmiennych CSS.
- Szerokość: Wszystkie / Wg krajów / Wg lat / Wg dekad i Pierwszy reprezentant mieszczą się na 1280 px (907 / 907)
  i 1366 / 1440 px (986 / 986); kreski w belce i w wierszach w tych samych miejscach; w belce nic nie jest ucięte.
  Pierwszy reprezentant: siatka zwężona do 56 rem (pierwsza wersja — 912 / 907 na 1280); flagi przy wyniku nie kurczą
  się już przy długich nazwach rywali (Bośnia i Hercegowina). Telefon 390 px bez przewijania; w Pierwszym
  reprezentancie krótka data, żeby zmieściła się nazwa klubu.
- tsc, eslint, vitest 415 czyste; Edge 1440 / 1366 / 1280 / 1024 / 390 px, oba motywy, bez błędów w konsoli: dymki
  wykresów, kliknięcie słupka (okres otwarty w tabeli; nowe kluby z 2024 r. — 7 z 283 z paskiem „Pokaż wszystkie”),
  przełączniki, szukaj „cwks” (Legia, Śląsk), ▲ Średni wiek, mapa Polski, przełączanie zakładek z zachowaniem widoku.

## [2026-12-27] Kluby → Zawodnicy — ścieżka klubowa reprezentantów w kadrze

- Tabela 9 punktów zaakceptowana przez użytkownika 2026-12-27 („rób”). Kod: `components/clubs/ClubPlayersTab.tsx` (hook
  jak Skład i Debiuty), `lib/public/clubs/playerPaths.ts` (+ testy), wspólny wykres 100% `components/clubs/ClubShareChart.tsx`
  (`ClubLeaguesChart` Składu przerobiony na jego nakładkę — wygląd bez zmian, sprawdzone w Edge), `KvExpansion` z opcją
  `pageSize`, `ofCountText` w `clubParts.tsx` (dopełniacz po „z” — przy okazji poprawione dymki Debiutów: „z 2
  debiutantów”, nie „z 2 debiutanci”). Dokumentacja §16.
- Tylko Polska (jak Debiuty). Kluby z dni meczów kadry; etap = kolejne mecze jako gracz tego samego klubu, powrót do
  klubu — osobny etap; „Brak klubu” liczy się do meczów, nie do klubów. Szukaj na tej zakładce — klub albo nazwisko.
- Dane (katalog: 1921 i 1980–2026): 550 reprezentantów, średnio 1,96 klubu, 243 (44%) z klubem zagranicznym. Liczba
  klubów: 1 — 276 (50%), 2 — 133, 3 — 77, 4 — 35, 5 — 18, 6 — 6, 7 — 3, 8 — 1, 10 — 1 (Krychowiak: 10 klubów, 6 krajów,
  100% meczów w klubach zagranicznych). Najwięcej zmian: Saganowski 10 (11 etapów, dwa razy ŁKS, trzy razy Southampton,
  dwa razy Legia). Wg dekad debiutu — % z zagranicy: 2021–2030 — 86%, 2011–2020 — 81%, 2001–2010 — 60%, 1991–2000 — 53%.
  Z filtrem MŚ: 247 zawodników, średnio 1,78 klubu, 64% z klubem zagranicznym. Zawodnicy z debiutem przed 1980 r.
  wyglądają jak debiutanci z 1980 z mniejszą liczbą klubów, bo mecze 1922–1979 nie są jeszcze wczytane; bez dopisku na
  stronie (zasada: projekt pod pełne dane).
- Kolory wykresu Wg dekad (od dołu): tylko polskie `--kv-chart-home`, polskie i zagraniczne `--kv-chart-league-eng`,
  tylko zagraniczne `--kv-chart-away`. Walidator palety (tło `--kv-row-bg`, pary sąsiednie): ciemny — ΔE 11,6 przy
  daltonizmie, 29,3 normalnie; jasny — 13,3 / 26,1; kontrast ≥ 3 : 1. Złoto (`--kv-chart-league-ita`) odpadło — przy
  zieleni ΔE 4,5. Bez nowych zmiennych CSS.
- Szerokość: wszystkie trzy widoki mieszczą się na 1280 px (907 / 907) i 1366 / 1440 px (986 / 986); kreski w belce
  i w wierszach w tych samych miejscach; w belce nic nie jest ucięte; telefon 390 px bez przewijania.
- tsc, eslint, vitest 420 czyste; Edge 1440 / 1366 / 1280 / 390 px, oba motywy, bez błędów w konsoli: dymki wykresów,
  kliknięcie słupka (dekada 2021–2030 i grupa „3 kluby” otwarte w tabeli), sortowanie grupy (▲ na start → ▼ → ▲),
  przełączniki, szukaj „cwks” (107 zawodników Legii i Śląska), filtr MŚ, kolory dekad, przejścia zakładek z zachowaniem
  widoku (Ogólne Wg dekad → Zawodnicy → Debiuty), Zawodnicy → Rywale (Ogólne, `view=decades`).
- Poprawka 2026-12-28 (uwaga użytkownika: „>1 ma działać standardowo”): „>1” — zawodnicy z więcej niż jednym meczem
  w kadrze (wg filtrów; przy Polskie / Zagraniczne — mecze jako gracz takiego klubu), jak na innych kartach; wcześniej
  — więcej niż jeden klub.

## [2026-12-27] Kluby → Wiek — wiek zawodników w dniu meczu według klubu

- Tabela 9 punktów zaakceptowana przez użytkownika 2026-12-27 („rób” — z trzema dodatkami: Rywale z podziałem „własny
  kraj / spoza kraju”, widok Wg krajów, wykres kropek z zakresem w Wszystkich). Kod: `components/clubs/ClubAgeTab.tsx`
  (hook jak Debiuty i Zawodnicy), `lib/public/clubs/ages.ts` (+ testy), wykres `components/clubs/ClubAgeRangeChart.tsx`.
  Dokumentacja §16.
- Polska i Rywale (przełączenie trybu zostaje na zakładce). Wiek z występów — każdy występ się liczy, średnia z sum dni;
  występ bez daty urodzenia liczy się do Występów, nie do wieku. Podział: Polska — klub polski / zagraniczny (kraj klubu
  w dniu meczu); Rywale — klub z kraju reprezentacji zawodnika / spoza kraju (jak „Spoza kraju” w Składzie).
- Dane (Polska, bez filtrów): 26,5 lat średnio; kluby polskie 25,5, zagraniczne 27,5. Legia: 852 występy, 26,2,
  najmłodszy Borysiuk 19,3, najstarszy J. Zieliński 36,1. Najmłodszy występ — Kozłowski 17,4 (Pogoń, 2021), najstarszy
  w ostatnich latach — Lewandowski 38,2 (Chicago Fire, 2026); 2011–2020 — Dudek 40,2 (mecz pożegnalny 2013, „Brak
  klubu”). Różnica zagraniczne − polskie w dekadach: 1981–1990 +4,0, 1991–2000 +1,7, 2001–2010 +2,4, 2011–2020 +0,5,
  2021–2030 0,0; dekada 1971–1980 (+7,1) stoi na meczach z 1980 r., 1921–1930 — na jednym meczu z 1921 r. (mecze
  1922–1979 nie są jeszcze wczytane; bez dopisku na stronie — zasada: projekt pod pełne dane). Rywale: 26,6; własny kraj
  26,2, spoza kraju 27,0; 1319 klubów z 93 krajów.
- Wykresy: Wg lat — dwie linie (`--kv-chart-home` / `--kv-chart-away`, druga przerywana — para jak w Mecze → Wiek
  i Skład, sprawdzona dla daltonistów), ☑ Wygładź (sumy dni i występów z pięciu lat), znaczniki turniejów (Polska);
  Wg dekad — kropki z kreską różnicy; Wszystkie / Wg krajów — `ClubAgeRangeChart`: 20 klubów / krajów z największą
  liczbą występów, od najmłodszego średniego wieku, kropka (`--kv-chart-mark` z obwódką w kolorze tła) i kreska tej
  samej barwy (przygaszona) od najmłodszego do najstarszego, przerywana średnia listy. Bez nowych zmiennych CSS.
- Kliknięcie klubu na wykresie Wszystkich otwiera jego wiersz także wtedy, gdy przy innym sortowaniu jest dalej niż
  50. wiersz (licznik „Pokaż więcej” liczony bez formy: `listKeyOf`).
- Szerokość: wszystkie cztery widoki w obu trybach mieszczą się na 1280 px (907 / 907) i 1366 / 1440 px (986 / 986);
  kreski w belce i w wierszach w tych samych miejscach; w belce nic nie jest ucięte; telefon 390 px bez przewijania.
- tsc, eslint, vitest 425 czyste; Edge 1440 / 1366 / 1280 / 390 px, oba motywy, bez błędów w konsoli: dymki wierszy
  i wykresów, kliknięcia (klub, kraj, rok 2024 z Wygładź, dekada 2001–2010), sortowanie (▼ → ▲ → start), przełączniki
  (Rywale — tylko Polskie; `loc=foreign` u rywali działa jak bez przełącznika), szukaj „cwks”, kolory dekad (Wg krajów
  wyszarzone), przejścia zakładek z zachowaniem widoku, Polska ↔ Rywale na zakładce Wiek (sortowanie i przełącznik
  wracają do startu).

## [2026-12-28] Kluby → Kartki — kartki zawodników według klubu

- Tabela 9 punktów zaakceptowana przez użytkownika 2026-12-28 z decyzjami: tryb Rywale — tak, Wg krajów — tak, słupki
  20 klubów — tak, widok „Bez kartki” — nie, „>1” — zawodnicy (jak Ogólne i Wiek; zmienione niżej). Kod: `components/clubs/ClubCardsTab.tsx`
  (hook jak Wiek), `lib/public/clubs/cards.ts` (+ testy), wykres `components/clubs/ClubCardsRateChart.tsx`. Dokumentacja §16.
  Ostatnia zakładka z układu karty Kluby (Ogólne → Skład → Debiuty → Zawodnicy → Wiek → Kartki).
- Tylko mecze od 31 maja 1970 r. (zasada kart kartek). Żółte z drugą żółtą (jak Piłkarze → Kartki), Czerwone — Razem ·
  Bezpośr. · 2. żółta, Na występ — kartki (żółte + bezpośrednie czerwone) ÷ występy, Żółta/min — minuty ÷ żółte. Kartka
  na ławce liczy się do klubu, nie do występów (Rywale: Ciganiks, Săpunaru, Veseli).
- Dane (Polska, bez filtrów): 721 żółtych, 27 czerwonych (18 za drugą żółtą), 0,09 kartki na występ; kluby polskie 0,07,
  zagraniczne 0,10. Legia: 65 żółtych, 66 kartek w 852 występach (0,08), ukaranych 40 z 87 zawodników, najwięcej
  J. Zieliński (7). W dekadach (polskie | zagraniczne): 1981–1990 0,04 | 0,03, 1991–2000 0,09 | 0,12, 2001–2010 0,09 |
  0,09, 2011–2020 0,08 | 0,10, 2021–2030 0,07 | 0,13; dekada 1971–1980 stoi na 18 meczach z 1980 r. (bez dopisku na
  stronie). Rywale: 857 żółtych, 31 czerwonych, 0,10; własny kraj 0,09, spoza kraju 0,13; 1318 klubów.
- Szerokość: Wszystkie i Wg krajów mają osiem kolumn — Czerwone w osobnej grupie (Razem · Bezpośr. · 2. żółta),
  w Wg krajów Kluby zamiast Zawodników; wszystkie cztery widoki w obu trybach mieszczą się na 1280 px (907 / 907)
  i 1366 / 1440 px (986 / 986); kreski w belce i w wierszach w tych samych miejscach; telefon 390 px bez przewijania.
- `CardsBarsChart` `lines`: niższa liczba przy osi (Kartki Wg dekad: zagraniczne 0,00 w 1971–1980) wchodziła na podpis
  osi — teraz nad kółkiem, a wyższa nad nią (pozostałe wykresy bez zmian).
- tsc, eslint, vitest 429 czyste; Edge 1440 / 1366 / 1280 / 390 px, oba motywy, bez błędów w konsoli: dymki wierszy
  i ramki, rozwinięcie Legii (ukarani, „Bez kartki: 47 zawodników”), sortowanie (Żółta/min: ▲ najczęściej → ▼ „nigdy”
  po minutach), przełączniki (Zagraniczne, „>1” — 137 klubów, Rywale — Polskie, `loc=foreign` u rywali bez zmian),
  szukaj „cwks”, filtr do 1969 r. (komunikat o kartkach od 1970 r.), wykresy i kliknięcia (dekada 2001–2010, AJ Auxerre,
  Rumunia), Wiek Wg dekad → Kartki (widok zostaje), Polska → Rywale na zakładce.
- Poprawka 2026-12-28 (zmiana użytkownika: „>1 to ma być więcej niż 1 mecz”): „>1” — kluby z więcej niż jednym meczem
  (mecz z występem zawodnika klubu, od 1970 r., wg filtrów i przełączników; w latach / dekadach — w tym okresie), jak na
  innych kartach; wcześniej — więcej niż jeden zawodnik. Liczba meczów klubu — w dymku Występów (`ClubCardRow.matches`).
  Ogólne, Debiuty i Wiek bez zmian (decyzja użytkownika: „na razie zostaje”).

## [2026-12-28] Kluby → Skład — wykresy „Kluby i kraje” i „Trzon składu”

- Prośba użytkownika 2026-12-28 (obrazek „Z ilu klubów składała się reprezentacja?” — średnia liczba klubów i krajów
  klubów w 1. składzie): „Zrób oba wykresy”. Miejsce — Kluby → Skład → Wg lat / Wg dekad, belka „Na wykresie”, obok
  Kluby w meczu i Ligi / Spoza kraju; Polska i Rywale. Kod: `components/clubs/ClubSquadTab.tsx`
  (`PERIOD_CHART_SUMS` — sumy okresu na linię ciągłą i przerywaną), `lib/public/clubs/squad.ts` (+ testy). Dokumentacja §16, §28.
- **Kluby i kraje** — kluby zawodników 1. składu i kraje tych klubów (kraj klubu w dniu meczu; `SquadMatch.starterCountries`),
  średnio na mecz. **Trzon składu** — zawodnicy 1. składu z klubu, który dał ich najwięcej (`topStart`), i z trzech
  takich klubów razem (`startTop3`). Z 1. składu, nie z boiska: zmian przybyło z 2 do 5, więc „na boisku” zawyża nowsze lata.
  Średnie z wszystkich meczów z listy (jak linia „W 1. składzie” w Kluby w meczu), bez osobnego progu pełnej jedenastki.
- Dane (Polska, dekady; kluby w 1. składzie / kraje / z największego / z trzech największych): 1981–1990 7,0 / 2,1 /
  3,3 / 6,9 · 1991–2000 9,0 / 4,7 / 2,4 / 5,0 · 2001–2010 9,0 / 6,1 / 2,4 / 5,0 · 2011–2020 9,8 / 6,1 / 1,9 / 4,2 ·
  2021–2030 10,6 / 6,5 / 1,4 / 3,4. Rywale 2011–2020: 8,8 / 4,8 / 2,4 / 5,1.
- Wg lat — ☑ Wygładź (sumy pięciu lat ÷ mecze), znaczniki turniejów; kliknięcie — tabela z otwartym rokiem / dekadą.
  Dymki: obie liczby, w Kluby i kraje także kraje klubów wszystkich, którzy zagrali, w Trzonie — kluby w 1. składzie.
- Rekordy: „Pierwszy 1. skład bez klubu polskiego” → „1. skład bez klubu polskiego” (uwaga użytkownika: „pierwszy” było
  zdublowane; rozwinięcie dalej od pierwszego takiego meczu).
- tsc, eslint, vitest 429 czyste; Edge 1440 / 1366 / 1280 / 390 px, oba motywy, oba tryby, bez błędów w konsoli: belka
  (Kluby w meczu · Kluby i kraje · Trzon składu · Ligi / Spoza kraju · Wygładź) mieści się od 1280 px, na telefonie „+N”; dymki z Wygładź
  i bez; klik dekady; przełączenie przyciskiem (`cshow=core`).

## [2026-12-28] Piłkarze → Ogólne → Przeciwnicy

- Prośba użytkownika 2026-12-28: nowy widok w Piłkarze → Ogólne — z iloma rywalami zawodnik grał i ilu z nich strzelił,
  z procentem. Po propozycji użytkownik: „a może te grupy przenieść do kolejnej dodatkowej belki… Nazwij ją przeciwnicy”,
  potem „rób widok”. Kod: `lib/public/players/opponents.ts` (+ testy), `components/people/PlayerOpponentsChart.tsx`,
  `components/people/PublicPlayersV2.tsx`. Dokumentacja — Piłkarze (Ogólne).
- Przeciwnik = kraj-następca jak na karcie Rywale (ZSRR → Rosja, RFN → Niemcy). Tylko mecze zagrane; gole z karnymi,
  bez samobójczych; seria karnych = remis. Druga belka „Przeciwnicy” (`om`): Z golem · Z golem lub asystą · Pokonani;
  kolumny Mecze · Grał z · Gole / G+A / Zwycięstwa · Przeciwnicy · %; tylko Polska.
- Dane: 550 zawodników z występem, 91 przeciwników, średnio 11,1 na zawodnika. Lewandowski — 172 mecze, 69 przeciwników,
  39 z golem (57%), 48 z golem lub asystą (70%), 47 pokonanych (68%); najwięcej goli — Rumunia 8 (sprawdzone z meczami:
  2016 — 2, 2017 — 3, 2026-10-02 — 3). Przy min. 5 meczach najwyższy % z golem: Lewandowski 57%, dalej Trzeciak,
  Matusiak, Szarmach — po 50%.
- Wykres — 20 zawodników z największą liczbą przeciwników, pełny odcinek = część z miary, blady = reszta. Na telefonie
  podziałka 0–50–100 zostawiała 1/3 pustego miejsca — krok liczony od zaokrąglonej osi i krok 25 (teraz 0–75).
- tsc, eslint, vitest 432 czyste; Edge 1440 / 1366 / 1280 / 390 px, oba motywy, bez błędów w konsoli: tabela bez
  przewijania w bok (986 / 986 / 907 px), kreski nagłówka i wierszy równo, dymki, sortowanie po % z min. 5 meczów,
  przełączanie miary zostawia sortowanie, rozwinięcie, wykres z dymkiem i klik do tabeli, Rywale z `view=opponents` —
  Wszyscy, telefon — belka w jednej linii.
- Po uwadze użytkownika („kraje po rozwinięciu belki piłkarza powinny być klikalne”): flaga z nazwą przeciwnika
  w rozwinięciu to odnośnik do strony kraju (`/countries/{id}` — ten sam kraj-następca co na karcie Rywale), po
  najechaniu nazwa na zielono. Edge 1440 / 390 px: odnośniki prowadzą na stronę kraju, dymek dawnych nazw zostaje.
- Przy okazji: stara strona kraju `/countries/[id]` (także odnośniki z karty Rywale) dawała błąd 500 przy każdym
  kraju — `mapAdminMatches` (`lib/db/matches.ts`) pobierał poziom meczu jednym `.in('id', …)` ze wszystkimi
  meczami, adres był za długi („tbl_Matches (match_level_id): Bad Request”, odkąd meczów przybyło po imporcie
  1971–1980). Teraz paczki po `CHUNK_SIZE` (80) równolegle; strona Ukrainy 200, 2,7 s na zimno. tsc, eslint, vitest 432 czyste.

## [2026-12-28] Rywale → Ogólne — nowy układ karty

- Prośba użytkownika 2026-12-28: karta Rywale na nowy wygląd i mechanizmy (jak Kluby i Piłkarze); kartki z rywalami
  i bilanse bramek — w kolejnych zakładkach. Układ zakładek przyjęty (Ogólne → Bramki z widokiem Karne → Kartki →
  Zawodnicy; strona kraju później, z innym układem niż karty), potem tabela 9 punktów dla Ogólnych — odpowiedzi
  „1. kolumna / 2. ok / 3. ok” (% zwycięstw jako osobna kolumna, filtry w Pierwszym meczu jak Pożegnania, ramka
  Pierwszego meczu). Kod: `components/countries/PublicCountriesV2.tsx` (przepisana), `components/countries/RivalsBarsChart.tsx`
  (nowy), `lib/public/countries/countries.ts` (`venueRecords`, `buildFirstMatchRows`, + testy), krótka nazwa rozgrywek
  `matchCompetitionShort` przeniesiona z `PublicMatchesV2.tsx` do `lib/public/matches/editions.ts` (mapa Meczów i Rywali).
  Dokumentacja §14.
- Widoki: Wszyscy (Bilans Polski z % zw., Bramki Polski, Pkt/mecz; dymek Mecze — u siebie / na wyjeździe / na
  neutralnym), Wg konfederacji (grupy zwinięte, „6 konfederacji + bez konfederacji”), Pierwszy mecz (Nr z całej
  historii, data i wynik, rozgrywki, miasto, Mecze); przełączniki >1 / >5. Wykresy: bilans 20 rywali z największą
  liczbą meczów; nowi rywale według dekad pierwszego meczu. Mapa świata: Mecze · Pkt/mecz, w szczegółach bilans według
  miejsca meczu. „Oznacz dekady kolorem” — także na tej karcie (tylko Pierwszy mecz).
- Dane (573 mecze, 91 rywali): Finlandia 18 (9-7-2; u siebie 6-4-1, na wyjeździe 2-2-1, na neutralnym 1-1-0),
  Rumunia i Anglia 17; >1 — 78 rywali, >5 — 46; pierwsze mecze: Węgry 1921, potem od 1980 (Maroko, Irak, Belgia…),
  ostatni nowy — Senegal 2018; pierwszy mecz wygrany z 53% rywali; 2010–2019 — 11 nowych rywali (Nr 81–91).
- Przy 1280 px nazwa „Serbia” ucinała się przy dopisku „w tym Jugosławia, Serbia i Czarnogóra” — przy dopisku nazwa
  się nie kurczy (`md:shrink-0`), ucina się tylko dopisek.
- tsc, eslint, vitest 434 czyste; Edge 1440 / 1366 / 1280 / 390 px, oba motywy, bez błędów w konsoli: tabele bez
  przewijania w bok (986 / 907 px), dymki, rozwinięcia (Finlandia, Rosja z częściami ZSRR / Rosja), klik na wykresie →
  wiersz w tabeli (Rosja; dekada 2001–2010 → Wyspy Owcze, Nr 73), mapa, kolory dekad tylko w Pierwszym meczu.

## [2026-12-29] Okrągłe liczby → Kluby — nowa zakładka

- Prośba użytkownika 2026-12-28: dane o klubach na karcie Okrągłe liczby, tylko dla Polaków, i co zrobić z Polakami
  bez klubu. Propozycja z tabelą 9 punktów; odpowiedzi: kraje klubów według kraju z dnia meczu, cztery miary
  wystarczą; liczby jednego klubu — bez filtra „Klub” na tej karcie, tylko na stronie klubu, później (decyzja
  2026-12-29, w TODO przy podstronach). Kod:
  `components/milestones/PublicMilestonesV2.tsx` (piąta zakładka), `PublicMilestonesTable.tsx` (`player-clubs-poland`
  dopiero na tej zakładce), `lib/public/milestones/milestones.ts` (`milestoneClubsByMatch`, `milestoneClubCountries`,
  `foreignGoalsInMatch`, + testy). Lista zawodników klubu w meczu (▲, gole) przeniesiona z `ClubSquadTab.tsx`
  do `components/clubs/clubParts.tsx` (`SquadPlayerList`), kolejność zawodników — `compareSquadPlayers`
  (`lib/public/clubs/squad.ts`). Dokumentacja §21.
- Miary: Kluby (z polami Polskie / Zagraniczne) · Kraje klubów · Z zagranicy (z kolumną Wiek) · Gole z zagranicy.
  „Brak klubu” (dziś jeden występ — Dudek, 4.06.2013) i brak klubu w danych pominięte, bez dopisków.
- Dane (573 mecze): 283 kluby (46 polskich, 237 zagranicznych) — 1. ex aequo Cracovia, Pogoń Lwów, Polonia
  Warszawa, Warta Poznań (1921), 250. Raków (2021), ostatni 283. Elversberg; 36 krajów klubów — 2. Belgia (Lokeren
  1980), 30. Walia (Swansea 2014), ostatni 36. Azerbejdżan; 243 reprezentantów z zagranicy — 1. ex aequo Lato
  i Lubański (Lokeren 1980), 200. Bochniewicz (Heerenveen 2020); 481 goli z zagranicy — 1. Lubański, 200. Smolarek
  (Bolton, 5. gol z San Marino 2009), 400. Kędziora. Kolejność goli z 089 jest we wszystkich 266 meczach z golami
  z zagranicy (wcześniejsze przybliżenie w czacie dawało 200. gol Jelenia).
- tsc, eslint, vitest 438 czyste; Edge 1440 / 1366 / 1280 / 390 px, oba motywy, bez błędów w konsoli: tabele bez
  przewijania w bok (986 / 907 px), strona 390 / 390, rozwinięcia (grupa 1921 z czterema klubami, kraj, Lato
  i Lubański, gol z klubem i jego zawodnikami), dymek Pogoni Lwów, szukanie „CWKS”; Kluby → Skład po przeniesieniu
  listy zawodników bez zmian.

## [2026-12-29] Rywale → Bramki — nowa zakładka

- Druga zakładka karty Rywale według układu z 2026-12-28; tabela 9 punktów zaakceptowana przez użytkownika (czyste konta
  i mecze bez gola jako liczba + %, bez kolumny +/−; najwyższe wyniki od strony Polski; dodane Wg konfederacji, Najwyższe
  wyniki, wykres „Atak i obrona” i mapa). Kod: `components/countries/RivalGoalsTab.tsx` (moduł zakładki jak w Klubach,
  adres `tab=goals`), `lib/public/countries/goals.ts` (+ testy: bramki, czyste konta, rekordy z `recordValue`, kolejność
  od zwycięstwa do porażki, karne obu drużyn, dogrywki, serie), części wspólne Ogólnych i Bramek przeniesione do
  `components/countries/countryParts.tsx`, `RivalsBarsChart` z trybem `diverging` (słupki od wspólnej osi, średnie
  listy). `PublicCountriesTable` pobiera `match-summary` dopiero po otwarciu Bramek. Dokumentacja §14.
- Dane (573 mecze, 91 rywali): gole 879:668 (1,53 / 1,17 na mecz), czyste konta 198, bez gola 148; najwięcej strzelonych
  — San Marino 45:2, Finlandia 31:15, Rumunia 30:20; najwyższe zwycięstwo 10:0 (San Marino 2009), porażka 0:6 (Hiszpania
  2010), najwięcej goli 10; karne w meczu: Polska 57/68, rywale 45/59 (60 rywali w widoku Karne), Rumunia 6/6; dogrywki
  3 (Portugalia, Szwajcaria, Walia), serie 3–1 (także Nowa Zelandia 1999 bez dogrywki).
- Poprawione w trakcie: wykres dwustronny rysował słupki od złego miejsca (zmienna osi przesłonięta przez środek
  wiersza w pionie) — oś to teraz `axisX`; podziałka co 1 zamiast co 0,5; na telefonie bez napisów z prawej (więcej
  miejsca na słupki, liczby w polu pod wykresem); brak zwycięstwa / porażki — szara „–” zamiast kreski w kolorze kolumny.
- tsc, eslint, vitest 446 czyste; Edge 1440 / 1366 / 1280 / 390 px, oba motywy, bez błędów w konsoli: tabele bez
  przewijania w bok (986 / 907 px), strona 390 / 390, rozwinięcia (San Marino z rodzajami goli, UEFA, Rumunia i Portugalia
  w Karnych z seriami), dymki rekordów i karnych, filtry (od 2011 u siebie, CONMEBOL), szukanie „zsrr”, zmiana zakładki
  z zachowaniem widoku Wg konfederacji, „Wstecz”, wykres i mapa; Ogólne bez zmian po przeniesieniu części wspólnych.
- Po pierwszym przeglądzie (uwagi użytkownika, ten sam dzień): w grupach konfederacji sam skrót (bez „Europa”, jak
  w Klubach 2026-12-27; pełna nazwa w dymku), liczba rywali — kolumna Rywale (sortowalna; w wierszu rywala puste
  pole) — także w Ogólne → Wg konfederacji (wspólna nazwa grupy w `countryParts.tsx`); w Bramkach zamiast kolumn %
  przy czystych kontach i bez gola — Na mecz → Razem (gole obu drużyn na mecz; UEFA 2,69, AFC 3,00, Gibraltar 8,00),
  odsetek w dymku. Nazwa w Wg konfederacji od 12 rem — obie tabele 986 / 907 px bez przewijania w bok; telefon 390 / 390.

## [2026-12-29] Druga belka „Na wykresie” przy wykresach z jedną rzeczą

- Przypomnienie użytkownika (zasada drugiej belki z 2026-12-14): 7 wykresów nie miało belki „Na wykresie” — Rywale →
  Ogólne (Wszyscy: **Bilans**, Pierwszy mecz: **Wynik pierwszego meczu**, jak w Trenerach), Rywale → Bramki (**Atak
  i obrona**), Kluby → Debiuty (Wg lat / Wg dekad: **Debiutanci**, Pierwszy reprezentant: **Nowe kluby w kadrze**),
  Kluby → Zawodnicy (Wg liczby klubów: **Zawodnicy**, Wg dekad: **Kraje klubów (%)**). Jeden zapalony przycisk z nazwą
  wykresu i opisem w dymku, komputer i telefon.
- Wspólny element `KvChartNameBar` (`KadraV2Layout.tsx`) — wcześniej taka belka była napisana tylko w Trenerach
  (teraz też z niego korzysta); nowe wykresy — ten element zamiast pisania belki od nowa.
- Sprawdzenie (Edge, 1440 i 390): na każdym z 8 adresów (7 nowych + Trenerzy → Chronologia) pod „Pokaż” dokładnie
  jedna belka „Na wykresie” z właściwą nazwą; bez błędów w konsoli; tsc, eslint, vitest bez błędów.

## [2026-12-29] Kluby → Zawodnicy → Wg dekad: wykres „Polska czy zagranica” (uwagi testerów)

- Testerzy: wykres „Zawodnicy według krajów klubów” niejasny. Przyczyna: oś = dekada debiutu, a kolor — cała kariera
  w kadrze (Boniek w 1971–1980 jako „polskie i zagraniczne”, choć Juventus to lata 80.); nazwa „Polskie i zagraniczne”
  brzmiała jak opis klubów. Dane: prawie wszyscy „mieszani” to wyjazd z polskiego klubu za granicę.
- Wariant 1 zaakceptowany przez użytkownika + kategoria „Wrócili z zagranicy” (jego prośba): Tylko z polskich klubów ·
  Wyjechali za granicę · Wrócili z zagranicy · Tylko z zagranicznych klubów (`pathKind` w
  `lib/public/clubs/playerPaths.ts`; „Wrócili” — po meczach z klubu zagranicznego znowu z polskiego, także debiut z
  zagranicy: 35 dróg Polska → zagranica → Polska, 10 zagranica → Polska). Tytuł „Debiutanci z każdej dekady — z jakich
  klubów grali w kadrze”, pod osią „Dekada debiutu w kadrze”, dymek z przykładami nazwisk przy każdej części
  (`ClubShareChart`: `examples`, `axisTitle`, `headingOf` — opcjonalne, Skład → Ligi bez zmian), belka „Na wykresie”:
  „Polska czy zagranica”. Kolor „Wrócili” — `--kv-chart-league-ita` (walidator: wszystkie sprawdzenia przechodzą,
  ciemny i jasny).
- Liczby (bez filtrów): 1991–2000 — 67 · 39 · 14 · 9; 2001–2010 — 83 · 22 · 18 · 21; 2011–2020 — 29 · 17 · 8 · 20;
  2021–2030 — 13 · 7 · 3 · 27.
- Sprawdzenie (Edge): dymek 1440 (ciemny i jasny), 1280 bez przewijania w bok, telefon 390 — pole pod wykresem 207 px
  dla każdej dekady i bez wyboru (nic nie skacze); bez błędów w konsoli; tsc, eslint, vitest bez błędów.

## [2026-12-29] Rywale → Kartki

- Tabela 9 punktów zaakceptowana. Grupowanie widoków (uwaga użytkownika: „dwie belki do dyspozycji — pogrupować,
  jeśli się nie mieszczą”): pomiar — 4 widoki mieszczą się na komputerze i tablecie, na telefonie zawsze 2 + „+N”;
  wybrany wariant B: bez osobnego widoku Czerwone — Wszyscy · Wg konfederacji · Najwięcej kartek (nazwa użytkownika),
  czerwone kartki jako kolumny, nazwiska i minuty w rozwinięciu, bilans przy czerwonej w dymku ramki.
- Moduł `components/countries/RivalCardsTab.tsx` (wzór: RivalGoalsTab), logika `lib/public/countries/cards.ts`
  (`cardMatches`, `rivalCardStats`, `mostCards`, `bookedPlayers`, `redCards`, `redCardOutcomes`; 4 testy). Adres
  `tab=cards`; zbiór „podsumowanie meczu” wspólny z Bramkami (pobierany raz, także po wejściu przyciskiem Wstecz).
- Liczby (bez filtrów, 572 mecze od 31 maja 1970 r.): Polska 730 kartek (1,28 na mecz), rywale 874 (1,53); czerwone
  27:31; bez kartki Polski 193 mecze (34%). Najwięcej kartek Polski: Szwecja 34 w 16 meczach (2,13 na mecz), Anglia 33.
  Najwięcej w meczu: Albania 2023 — 13 (6:7), Armenia 2001 — 12 (4:8). Bilans Polski przy czerwonej Polaka 8-8-10,
  przy czerwonej rywala 16-9-4. Wg konfederacji: UEFA 1,32 : 1,63 na mecz.
- Przy okazji: `KvWorldMap` — siatka nad mapą `grid-cols-[minmax(0,1fr)]`, żeby długi tytuł mapy ucinał się zamiast
  poszerzać stronę na telefonie (tytuł kartek był za długi: strona 432 px przy 390); tytuł mapy kartek skrócony
  do „Rywale · Kartki Polski na mecz”. Pozostałe mapy (Rywale, Bramki, Kluby, Mecze) — bez zmian, 390 px.
- Sprawdzenie (Edge): tabele 1440 — 986/986, 1280 — 907/907 (wszystkie trzy widoki); telefon 390 — strona 390 px,
  pasek „Pokaż” 2 widoki + „+3”; rozwinięcia (rywal, grupa i rywal w grupie, Najwięcej kartek), dymki komórek, meczu
  i ramki; wykres i mapa z jedną belką „Na wykresie” / „Na mapie”; jasny motyw; przejścia Ogólne → Kartki, Bramki →
  Kartki (widok zostaje), Wstecz / Dalej; bez błędów w konsoli; tsc, eslint, vitest (451) bez błędów.
- Tego samego dnia, uwaga użytkownika: w Najwięcej kartek wiersze to mecze, nie rywale (rekord rywala w wierszu
  ukrywał datę meczu, a kolumny Razem / Polski / Rywala mogły dotyczyć różnych meczów). Dane: wśród 20 meczów
  z największą liczbą kartek 18 różnych rywali — góra listy prawie ta sama, teraz z datą i rozgrywkami. Wiersz,
  siatka i rozwinięcie jak Mecze → Kartki → Wszystkie (`MatchCardsDetails` wyeksportowane z MatchCardsTab); numery
  meczów z całego katalogu (`buildMatchNumbers`, tylko w tym widoku); telefon — jedna kolumna z „Według” (jak Mecze
  → Kartki: z wynikiem dwie kolumny się nie mieszczą przy 360 px); kolory dekad działają w tym widoku. Dymek kartek
  meczu — każda kartka w osobnej linijce (Albania 2023, 13 kartek w dwóch linijkach, wychodziła poza ekran).
  Bramki → Najwyższe wyniki bez zmian (rekord z każdym rywalem — klasyczna statystyka; decyzja użytkownika).
- Sprawdzenie (Edge): 1440 — 986/986, 1280 — 907/907; 390 i 360 — strona bez przewijania w bok; sortowania (Polska,
  Czerwone rywala, ▲ Razem, Data), szukaj „niemcy”, „>5”, dekady (50 wierszy z kolorem, legenda; w Wszyscy — bez),
  rozwinięcie na komputerze i telefonie, dymek 176 px; bez błędów w konsoli; tsc, eslint, vitest (451) bez błędów.

## [2026-12-29] Rywale → Zawodnicy

- Tabela 9 punktów zaakceptowana przez użytkownika („1. ok, 2. ok, 3. bez klubów, 4. pominąć”): w widokach zawodników
  wiersz = zawodnik z rywalem (rekord w wierszu rywala miał ex aequo u 36 z 91 rywali przy golach i u 68 przy meczach),
  na start ▼ Gole, Jedenastka rywala bez klubów (bez dodatkowych 187 KB), bez kolumny Debiutanci.
- Moduł `components/countries/RivalPlayersTab.tsx` (jak Kartki: `parsePlayersUi` / `writePlayersUi` pod `tab=players`),
  logika `lib/public/countries/players.ts`: `playerPairs` (zawodnik × wiersz rywala — ZSRR w Rosji; sama ławka się nie
  liczy; bilans Polski z `outcomeForSide`, karne = remis; reprezentacje z dni meczów), `pairsByRival`, `rivalScorers`
  (z przebiegu meczów, bez samobójczych), `bestPairs` (rekordy ramki z ex aequo), `comparePairs` (przy tych samych golach
  wyżej mniej meczów). Testy obok (5).
- Widoki: Wszyscy (rywale: Mecze · Polacy: Zawodnicy · Strzelcy · Rywal: Strzelcy; Finlandia 169 Polaków, Szwecja 25
  strzelców rywala), Polacy (Lewandowski–Rumunia 8 goli w 5 meczach, „6114 par · zawodnik i rywal”), Zawodnicy rywali
  (Lineker 6, Wasiluk 4, Ronaldo 4). Ramka: 550 · 211 · 551 / Zawodnicy · Najwięcej meczów 8 · Najwięcej goli 8 /
  5669 · 551 · 6 — w Polakach krótkie podpisy (dwulinijkowe „Najwięcej meczów z rywalem” podnosiły ramkę względem
  pozostałych widoków; opis w dymku).
- Zbiory na żądanie (`PublicCountriesTable`): `players-poland` po otwarciu zakładki, `players-rivals` tylko w widoku
  Zawodnicy rywali, `match-summary` tylko w Wszyscy (strzelcy rywala), `player-clubs-poland` — Jedenastka Polaków;
  występy dekodowane katalogiem karty (te same numery meczów).
- Jedenastka (§26): `buildBestEleven` dostał parametr `team` ('poland' | 'rival') — formacja i kandydaci z drużyny
  przeciwnej; `KvBestEleven team="rival"` — koszulka w szarości, dymek „jedenastce rywala”, bez klubów (`clubs`
  undefined — bez linijki klubów). Anglia: Polacy 4-4-2 w 8 z 17 meczów (Furtok, Kosecki po 6), rywal 4-4-2 w 12 z 17
  (Pearce 7, Lineker 5 meczów i 6 goli). Kluby / Mecze / Trenerzy — Jedenastka bez zmian (sprawdzone).
- Telefon: kolumny liczb w widokach zawodników 3,25 rem (przy 4,5 rem ucinało się „R. Lewandowski”); przy 360 px ucina
  się tylko „J. Błaszczykowski”, przy 390 px nic; Wszyscy — 4 rem (długie nazwy rywali ucinają się jak w Ogólnych).
- Odstępstwo od tabeli: nazwisko i rywal w jednej linijce (flaga, reprezentacja, lata), nie rywal pod nazwiskiem —
  wiersze mają wysokość jak w innych tabelach.
- Sprawdzenie (Edge): 1440 — 986/986, 1280 — 907/907, 1024 — tabela przewija się w ramce (jak inne zakładki); 390
  i 360 — strona bez przewijania w bok; rozwinięcia (Anglia: strzelcy rywala + 120 Polaków po 10; Lewandowski–Rumunia;
  Lineker), dymki kolumn i ramki, skróty „Jedenastka →” / „Jedenastka rywala →” (adres `as=eleven&eg=…`), karta
  zawodnika na boisku, szukaj „niemcy” (102 pary, Boniek przy RFN) i „lewandowski” z „>5”, „>5” w Zawodnikach rywali
  (16 par), kolory dekad (wiersze par), jasny motyw; bez błędów w konsoli; tsc, eslint, vitest (457) bez błędów.

## [2026-12-30] Miasta i stadiony → Ogólne (nowy układ karty)

- Układ karty przyjęty przez użytkownika: wspólne zakładki raz dla obu trybów — Ogólne · Frekwencja · Zawodnicy,
  Urodzeni tylko w Miastach; Frekwencja w obu trybach; mapa miast z kropkami (ujęcia jak w Klubach — „spójnie”).
  Tabela 9 punktów Ogólnych zaakceptowana („1. usunąć z ogólnych, 2. tak, 3. wszystkie”): średnia frekwencja
  przeniesiona do przyszłej zakładki Frekwencja, widok Pierwszy mecz (jak w Rywalach), Wg miast — wszystkie 201 miast
  (171 z jednym stadionem; sortowanie po kolumnie Stadiony wyciąga 30 z kilkoma). Uwaga użytkownika: „dostosowanie do
  nowego designu i mechanizmów” — karta przeniesiona na szkielet Rywali / Klubów (stare KvTable / KvSortHeaderGroup /
  `<details>` usunięte), Urodzeni — ten sam szkielet bez zmian treści (moduł `VenueBirthsTab`).
- Logika (`lib/public/venues/venues.ts`): `VenueStats.pointsPerMatch`, `VenueRow.stadiumCount`, `groupStadiumsByCity`
  (Wg miast), `buildFirstVenueRows` (numer miejsca — kolejność pierwszych meczów, §22), `compareMatches` z godziną.
  Testy obok (+3).
- Liczby (wszystkie mecze): 201 miast w 83 krajach, 243 stadiony; Warszawa 91 meczów 57-21-13 (2,11 pkt/mecz), Stadion
  Legii 2,22 — lepiej niż Narodowy 2,02; Londyn 0-0-7, Solna 0-1-7. Pierwszy mecz: 41% wygranych (83 z 201 miast),
  ostatnie nowe miasto — Porto 2024, ostatni nowy stadion — Nationalarenan 2026.
- Telefon: stadion bez szarego dopisku z miastem (krótka nazwa i tak się nie mieści — „Stadion Nar…”), pełna nazwa
  z miastem w linijce nad meczami; dopisek ucina się przed nazwą (`shrink-[100000]` — przy `shrink-[100]` nazwa
  traciła ułamek piksela i dostawała „…”).
- Migracja 106 (`tbl_Cities.latitude`, `longitude`, `wikidata_id` — struktura pod mapę miast) przygotowana; do
  nałożenia przez użytkownika. Wypełnienie z Wikidata i automatyczne współrzędne w adminie — TODO.
- Sprawdzenie (Edge): 1440 — 986/986, 1280 — 907/907 we wszystkich widokach obu trybów i w Urodzonych; 390 i 360 —
  strona bez przewijania w bok; rozwinięcia (Warszawa — 4 stadiony z bilansem, Budapeszt w Pierwszym meczu, Stadion
  Legii — dawna nazwa), Wg miast posortowane po Stadionach (Warszawa, Bukareszt, Dublin, Moskwa po 4), szukaj „warsz”
  i „zsrr” z „>1” (Moskwa), Pierwszy mecz z „>5” (14 miast), kolory dekad tylko w Pierwszym meczu, wykresy obu widoków,
  jasny motyw; bez błędów w konsoli; tsc, eslint, vitest (460) bez błędów.

## [2026-12-30] Ikona dawnych nazw (Miasta i stadiony, Kluby)

- Uwaga użytkownika: „Ten napis 1 dawna nazwa albo dawne nazwy trzeba zastąpić jakąś ikonką, po najechaniu na którą
  wyświetlała by się te nazwa lub nazwy we wszystkich widokach”. Nowy klocek `KvFormerNamesIcon` (KadraV2Parts) z ikoną
  `HistoryIcon` (zegar ze strzałką wstecz, KadraV2Icons) tuż za nazwą stadionu (`VenueName`) i klubu (`ClubNameCell` —
  Ogólne, Debiuty, Wiek, Kartki, oba tryby). Dymek: „Dawne nazwy w meczach na liście:” (przy jednej — „Dawna nazwa …”;
  w Debiutach „… w dniach debiutów”) i nazwy z latami, każda w osobnej linijce. Dopisek „· stary stadion” zostaje
  tekstem (8 obiektów, to uwaga o obiekcie, nie dawna nazwa).
- Telefon bez ikony (dymki działają tylko po najechaniu myszą, dotknięcie je chowa): stadion dostał linijkę „Dawne nazwy”
  nad meczami w rozwinięciu (`stadiumPhoneLines`, Ogólne i Pierwszy mecz) — jak Kluby, które ją już miały.
- Migracja 106 nałożona przez użytkownika — kolumny `latitude`, `longitude`, `wikidata_id` w `tbl_Cities` sprawdzone
  zapytaniem tylko do odczytu.
- Sprawdzenie (Edge 1440): ikona we wszystkich widokach stadionów (Wszystkie — 9 na pierwszej stronie, Wg miast
  w grupie, Pierwszy mecz — 11; Wg krajów — wiersze to kraje, bez ikon) i w zakładkach Klubów (w trybie Polska dawne
  nazwy mają tylko Górnik Konin i Ząbkovia Ząbki; Rywale — KF Tirana: Nentori Tirana, Sportklub Tirana); dymek po
  najechaniu, żadnego napisu „dawna nazwa” w tabelach, nazwy bez ucięcia, tabela 986/986; jasny motyw; telefon 390 —
  ikona ukryta, „Dawne nazwy” w rozwinięciu; bez błędów w konsoli; tsc, eslint, vitest (460) bez błędów.
- Druga uwaga: „To stary stadion myli trochę — usuń z wierszy, ale zostaw zestawienia z podziałem na stary/nowy
  w rozwinięciu”. Dopisek „· stary stadion” zniknął z wierszy (`stadiumNoteLabel` usunięte); w rozwinięciu zostaje
  podział (Wembley: „Wembley (2013–2021) 0-0-2 · Wembley · stary stadion (1989–1999) 0-0-5”), a stadiony z meczami
  tylko na starym obiekcie (5: Jose Alvalade, Zentralstadion Leipzig, Tehelne pole, Estadio Nacional de Costa Rica,
  Stadion Widzewa) dostały w rozwinięciu jedną pozycję („Stadion Widzewa · stary stadion (1990–2010) 2-3-2”), żeby
  informacja nie zginęła. Lata starego obiektu zostają też w dymku nazwy. Sprawdzone w Edge (1440 i 390).

## [2026-12-30] Miasta i stadiony → Ogólne: Polskie / Zagraniczne, Pierwszy mecz bez wykresu

- Uwaga użytkownika: „Wykres do pierwszego meczu można usunąć, ale do karty Ogólne dodałbym jeszcze przełączniki
  Polskie i Zagraniczne do belki Pokaż, ale żeby działały też dla wykresów”.
- Pierwszy mecz bez wykresu (ikonki formy w tym widoku nie ma, stary adres z `as=chart` otwiera tabelę); usunięte
  wiersze wykresu według dekad, legenda i przejście z dekady do tabeli.
- Polskie / Zagraniczne (pola wyboru w pasku „Pokaż” przed „>1” / „>5”, wykluczają się nawzajem; adres
  `loc=pl|foreign` jak w Klubach): kraj miejsca w dniu meczu — ten sam co flaga w wierszu (`venueLocationOf`
  w `lib/public/venues/venues.ts`, kod FIFA `POL`; test obok). Mecze odfiltrowane przed budową wierszy, więc tabela,
  wykres (tytuł „… w Polsce” / „… za granicą”) i ramka liczą z tych samych meczów; w Pierwszym meczu — kraj
  pierwszego meczu. Dziś żadne miasto nie zmieniało kraju (Polska ↔ zagranica) — reguła jest gotowa na mecze
  przedwojenne.
- Liczby: Polskie — 29 miast, 40 stadionów, 248 meczów (Warszawa 91, Chorzów 36, Wrocław 19); Zagraniczne — 172
  miasta w 82 krajach, 203 stadiony, 325 meczów (na czele Solna 8, Londyn 7, Dublin 6); Zagraniczne z „>1” — 72 miasta.
- Sprawdzenie (Edge): 1440 — tabela 986/986 we wszystkich widokach z przełącznikiem, klikanie (Polskie → Zagraniczne
  odznacza Polskie, łączy się z „>1”), wykres przełącza się bez wyjścia do tabeli; telefon 390 i 360 — bez przewijania
  w bok, zaznaczone pole widoczne w zwiniętym pasku; bez błędów w konsoli; tsc, eslint, vitest (461) bez błędów.

## [2026-12-30] Współrzędne miast z Wikidata (migracja 107)

- Commit 784be41 (Ogólne, Polskie / Zagraniczne, ikona dawnych nazw, 106) wypchnięty.
- Skrypt jednorazowy (tylko odczyt publicznych API Wikipedii i Wikidata, bez zapisu do bazy): 446 miast — 223 miasta
  meczów z bazy (także szkiców) i 251 miast urodzenia 620 reprezentantów Polski (28 wspólnych). Kroki: tytuł
  artykułu polskiej Wikipedii = nazwa z bazy → identyfikator; strona ujednoznaczniająca albo brak — wyszukanie
  w Wikidata (kandydaci ze współrzędnymi w kraju miasta, w Polsce — w województwie). Sprawdzenie punktu na tych samych
  kształtach, na których rysuje mapa serwisu (world-atlas 1:50 mln, Wielka Brytania z podziałem, województwa).
- Wynik: 401 od razu, 10 nadmorskich „w morzu” na mapie 1:50 mln (do 9 km od brzegu — przyjęte), 8 z wyszukania,
  24 z kilkoma kandydatami, 3 bez trafienia. Rozstrzygnięte: miasto, nie gmina / prowincja / stan (Mendoza, Puebla,
  Murcja, Liège, San José), stadion meczu (Frankfurt — Waldstadion nad Menem, Saint-Denis — Stade de France, New
  Britain — Connecticut, San Fernando — Kadyks), artykuł o piłkarzu z linkiem do konkretnej wsi (Trzebiechów —
  Pawlak, powiat zielonogórski; Wierzbica — Zieliński, powiat radomski; Zebrzydowice — Staniek, wieś koło Cieszyna;
  Golkowice — Jałocha; Góra — Kałużny; Chełm — Gilewicz). Poprawione: Jerozolima (wyszukanie wybrało przystanek
  kolejowy, bo punkt miasta leży na mapie w granicach Palestyny — wzięte miasto Q1218), Solna — gmina Solna
  (Q109010), Serravalle — castello San Marino (Q185412). Walentynowo (Józef Dankowski; dwie wsie, wielkopolskie
  i kujawsko-pomorskie, w bazie bez województwa) — użytkownik wskazał kujawsko-pomorskie (Q7961714); 107 wpisuje też
  województwo. Drugie sprawdzenie — typy pozycji (P31) wszystkich 445: Andora, Gwatemala, Kuwejt i Luksemburg dostały kraj (artykuł Wikipedii o tej nazwie to państwo — punkt i tak
  w kraju, więc pierwsze sprawdzenie tego nie złapało), Queretaro — stan; zamienione na stolice / miasto Q173121.
  Przegląd listy: Hershey wskazywało Nebraskę (ta sama nazwa w jednym kraju) — zamienione na Hershey w Pensylwanii
  (Q868666, Hersheypark Stadium).
- Migracja 107 (446 miast, nadpisuje tylko puste pola) sprawdzona zapytaniem tylko do odczytu: wszystkie
  identyfikatory miast istnieją i są puste, identyfikatory Wikidata bez powtórzeń. Nałożona przez użytkownika 2026-12-30 (446 z 3494 miast ze współrzędnymi).
  Zakres miast urodzenia = zbiór `player-birthplaces`: wszyscy reprezentanci Polski z miastem urodzenia, w każdym kraju
  (602 z 604; 13 urodzonych poza dzisiejszą Polską), plus 18 rywali urodzonych w Polsce. Bez miasta urodzenia:
  Andrzej Milczarski, Krzysztof Maciejewski — na mapie ich nie będzie. Punkt miasta nie zależy od kraju w dniu urodzenia
  (Wrocław przed 1945 — ta sama kropka, mapa w dzisiejszych granicach).
  Wikidata ogranicza zapytania (429) — skrypt pyta raz na sekundę i czeka według Retry-After.

### Współrzędne w zbiorach publicznych (migracja 108, 2026-12-30)

- `get_public_match_catalog` (z 103) i `get_public_player_birthplaces` (z 097): w słowniku miast na końcu `lat`, `lon`
  (zaokrąglone do 4 miejsc, ok. 10 m, liczba bez zer na końcu; null = brak). Katalog format 8, urodzenia format 3;
  `split` w `server.ts` rzuca „nałóż migrację 108”, gdy pola brak. Definicje wzięte z plików 103 i 097 — porównane
  z bazą (`pg_get_functiondef`, bez komentarzy identyczne).
- Próba zapytaniem tylko do odczytu: miasta urodzenia 251 / 251 ze współrzędnymi (słownik 24,7 tys. znaków), miasta
  publicznych meczów 201 / 201 (ok. 16 tys. znaków). Ciała katalogu nie da się uruchomić rolą tylko do odczytu
  (brak uprawnień do `football_successor_of`) — sprawdzony sam słownik miast.
- Dekodery: `PublicMatch.venueCityLat` / `venueCityLon`, `BirthCity.lat` / `lon`; testy dekodowania (starszy format —
  null). Nałożona przez użytkownika 2026-12-30; po nałożeniu: katalog 201 / 201 miast ze współrzędnymi (Warszawa
  `[…, "Mazowieckie", 23, 52.23, 21.0111]`), urodzenia 251 / 251 (Lwów — Ukraina); jedyny mecz bez miasta — walkower
  Rosja – Polska 2022. Strony z katalogiem i urodzeniami bez błędów (Edge).

### Mapa miast (Miasta i stadiony → Ogólne → Wszystkie, 2026-12-30)

- Tabela 9 punktów zaakceptowana; decyzje użytkownika: jeden kolor kropek, kliknięcie — szczegóły miasta pod mapą.
- `KvCityDotMap` (nowy, ładowany po wybraniu formy): podkład `buildShapes` z `KvWorldMap` (teraz eksportuje też
  odwzorowanie) albo województwa; kropka miasta — pole ∝ wartości (`cityDots.ts`, testy), duże pod małymi, pole
  wskazania co najmniej 8 px. Zestawienie, pole pod mapą i szczegóły — części `KvMapRegions` (szczegóły dostały
  link na dole: „Strona miasta →”).
- Dane z rozkładu: 201 miast, 110 z jednym meczem, 2 powyżej 20 (Warszawa 91, Chorzów 36); w kadrze Europy 162,
  w Polsce 29. Stąd skala pola (nie promienia) i legenda 1 · 10 · 91.
- Sprawdzenie w Edge: ujęcia, Mecze / Stadiony, Polskie / Zagraniczne, „>5”, wyszukiwarka bez wyników, najechanie
  i kliknięcie (Warszawa: 4 stadiony, 91 meczów, link do strony miasta), jasny i ciemny motyw, telefon 390 px bez
  przewijania w poziomie; bez błędów JS.
- Po uwadze użytkownika (mapy się dublowały): miara „Stadiony” zdjęta z mapy miast, w trybie Stadiony — mapa
  stadionów (243 stadiony w 201 miastach; więcej niż jeden ma 30 miast, w Polsce 7). Kropka w punkcie miasta —
  `tbl_Stadiums` nie ma współrzędnych, a dokładne i tak by się nie rozdzieliły (Narodowy – Legia ok. 2 km ≈ 2 px na
  mapie Polski). Warszawa jako tarcza: Narodowy 52 pod spodem, Legia 36, Dziesięciolecia 2, Polonia 1. W kadrze
  Europy 200 stadionów, w Polsce 40. `MapRegion.link` → `links` (kilka odnośników), `KvMapRegionList` —
  `wideNames`, `KvChartNameBar` — `on="map"` (belka „Na mapie” z jedną nazwą). Edge: oba tryby, wybór stadionu
  (linki do Meczów z filtrem stadionu i do strony miasta), Zagraniczne + „>5” (Wembley 7, Råsunda 6, Baudouin 6),
  telefon 390 px; bez błędów JS.

### Automatyczne współrzędne miast w adminie (2026-12-30)

- Prośba użytkownika (po przeglądzie map): nowe miasto dostaje współrzędne z Wikidata przy zapisie — formularz Miasta
  i okienka „Nowe miasto” w meczu, klubie, osobie i imporcie; plus kontrola. Bez migracji (kolumny z 106).
- `lib/wikidata/cities.ts` (testy z udawanym API): identyfikator zapisany przy mieście → link z sekcji [MIASTA] pliku
  importu (ukryte pole `wiki_link`, z `PendingClub.cityLink` / `PersonPrefill.birthCityLink`; tylko miejsce o tej
  nazwie) → artykuł polskiej Wikipedii → wyszukiwanie (pl, potem en). Sprawdzenie kandydata jak przy 107: nie kraj /
  stan / prowincja / kanton (P31 i początek opisu), współrzędne na Ziemi, kraj, w Polsce województwo. Kilka pasujących —
  województwo, potem artykuł w polskiej Wikipedii, inaczej nic się nie zapisuje.
- Próba na żywo: Kraków, Londyn, Wilno, Chorzów — artykuł; Querétaro — miasto (nie stan), Luksemburg i Andora — stolica
  (nie kraj); Walentynowo bez województwa i Saint-Denis we Francji — kilka miejsc, bez zapisu; „Kraków” w Niemczech —
  odrzucony z powodem; Ostrowiec Świętokrzyski — z linku. **Hershey** — artykuł w polskiej Wikipedii to wieś
  w Nebrasce (mecz był w Pensylwanii): stąd dodatkowe wyszukiwanie po trafieniu z artykułu i zapis z ostrzeżeniem,
  które wymienia inne miejsca o tej nazwie w kraju (tu Hershey w Pensylwanii i w Kalifornii); przy Krakowie, Londynie
  i Wilnie ostrzeżenia nie ma.
- Wikimedia ogranicza serie zapytań (429, Retry-After 7 s — po moich próbach): zapytania jedno po drugim co 250 ms,
  jedno czekanie po 429 (najwyżej 8 s) na całe wyszukiwanie, potem komunikat „Wikidata nie odpowiada”, a miasto
  zapisuje się bez współrzędnych. Identyfikator innego miasta — w okienku ostrzeżenie o duplikacie (zapis po
  potwierdzeniu, bez identyfikatora).
- Strona miasta: współrzędne (link do mapy OSM), identyfikator (link do Wikidata) albo „Brak współrzędnych”, przycisk
  „Pobierz z Wikidata”; w edycji pola Szerokość · Długość · Wikidata (obie albo żadna, zakresy, format Q…).
  Komunikat bez błędu — nowy parametr `notice` (`redirectWithNotice`), pod polem wyboru w okienku — `notice`
  w `inlineSuccess` (szary albo bursztynowy przy ostrzeżeniu).
- Kontrole → „Współrzędne miast” (dopisek użytkownika: też miasta urodzenia Polaków): miasta meczów i miasta urodzenia
  reprezentantów Polski bez współrzędnych, bez szkiców PARTIAL. Dziś obie listy puste (zapytanie tylko do odczytu:
  0 i 0; 3048 z 3494 miast w bazie bez współrzędnych — to miasta spoza meczów i reprezentantów).
- Sprawdzenie: vitest 63 pliki / 483 testy, tsc, eslint. Stron admina nie da się sprawdzić w Edge (logowanie) —
  przejrzane przez użytkownika 2026-12-31.

### Miasta i stadiony → Frekwencja (2026-12-31)

- Układ zakładki i tabela 9 punktów zaakceptowane przez użytkownika („Do decyzji — obie propozycje są ok”: mapa
  z „Na mapie” Średnio · Razem; ramka Miasta / Stadiony · Średnio · Rekord). Oba tryby, adres `tab=attendance`.
- Z danych (katalog, 573 mecze statystyczne): 560 z liczbą widzów > 0, 8 z 0 (wszystkie 2020-09 – 2021-03 —
  pandemia; poza nią meczów bez kibiców nie ma), 5 bez liczby (null: Kuwejt 1991, Izrael 1993 i 1998, Azerbejdżan
  2007, Słowenia 2016 we Wrocławiu). Liczba widzów: 199 z 201 miast i 239 z 243 stadionów; tylko mecze z 0 — miasto Reggio
  Emilia, stadiony Città del Tricolore, Johan Cruijff Arena i Puskás Aréna; tylko null — Kuwejt (miasto i stadion). „>1”:
  88 miast / 96 stadionów, „>5”: 14 / 12. Średnio 25 351 (w Polsce 27 740, za granicą 23 506); 44 mecze do 1000
  widzów to prawdziwe sparingi z obozów zimowych.
- Liczenie: `hasVenueAttendance` (null odpada zawsze, 0 — tylko z polem „Z meczami bez kibiców”, adres `empty=1`)
  i `venueAttendance` (średnia zaokrąglona, Rekord / Najmniej — przy równych wcześniejszy mecz, Razem) w
  `lib/public/venues/venues.ts`; lista miejsc, „>1” / „>5”, ramka, wykres i mapa liczą z tych samych meczów.
- Tabela: Mecze | Widzowie: Średnio ▼ · Rekord (tylko ▼) · Najmniej (tylko ▲) · Razem; Rekord / Najmniej w dymku —
  mecz. Bez Pierwszego meczu; Wg krajów i Wg miast (Stadiony) jak w Ogólnych. Rozwinięcie: stadiony miasta z tymi
  samymi kolumnami, mecze po kolei od pierwszego z liczbą widzów (Śląski: 80 tys. w 1981, 7 tys. w 1998, 5 tys.
  w 2009, 53 tys. w 2018; Warszawa: Narodowy 52 246, Dziesięciolecia 45 000, Legia 11 073, Polonia 6800).
- Wykres: `RivalsBarsChart` dostał tło słupka (`background`, legenda `backgroundLegend`, przezroczystość 0,38 —
  0,3 ginęło w ciemnym motywie), skrócone opisy osi (`tickFormat`, „10 tys.”) i kroki osi do 5 mln. Mapa: legenda
  kropek przy dużych liczbach — okrągłe progi 1 · 2 · 5 × 10ⁿ (`dotLegendValues`: 98 513 → 5000 · 20 000 · 98 513).
- Lint React Compiler (`preserve-manual-memoization`): domyślny klucz sortowania liczony z prostych wartości, nie
  z obiektu `spec` przekazywanego dalej — inaczej 9 błędów w `placeRows` / `groups`.
- Sprawdzenie w Edge (bez błędów JS): ramka 199 / 25 351 / 98 513, na górze Sao Paulo, Kalkuta, Lipsk, Londyn; „>1” —
  Kalkuta, 88 / 26 634 / 90 000; Rekord po drugim kliknięciu dalej ▼, Najmniej ▲ (Antalya); rozwinięcie Warszawy
  i Śląskiego; `empty=1` — Reggio Emilia z 0; Wg krajów (Indie, Anglia, Brazylia); wykres Średnio i rekord oraz
  Razem (jasny i ciemny motyw); mapa Europa i mapa stadionów Polska; telefon 390 px bez poziomego przewijania;
  Ogólne i Urodzeni bez zmian; zmiana zakładki zachowuje widok, zmiana trybu — zakładkę. vitest 63 pliki / 485 testów,
  tsc, eslint.
- Przegląd użytkownika 2026-12-31: zakładka w porządku. Użytkownik uzupełnił liczby widzów meczów bez liczby —
  Kuwejt 1991 (25 000), Izrael 1993 (2000) i 1998 (12 000), Azerbejdżan 2007 (26 000); Polska – Słowenia 2016 przy
  sprawdzeniu (zapytanie tylko do odczytu) nadal bez liczby.
- Po przeglądzie: Polska – Słowenia 2016 też uzupełniona (40 119) — wszystkie 5 meczów ma liczbę widzów; Frekwencja
  liczy teraz 200 miast (Kuwejt doszedł), średnio 25 312.

### Miasta i stadiony → Zawodnicy (2026-12-31)

- Układ i tabela 9 punktów zaakceptowane przez użytkownika („twoje propozycje akceptuję”, potem „zrób tak”), z jego
  pomysłem: jedenastka rywali na stadionach z flagami reprezentacji przy nazwiskach. Wzór — Rywale → Zawodnicy.
- Z danych (mecze statystyczne): 550 Polaków (211 strzelców), 5669 zawodników rywali (551 strzelców). Pary Polaków:
  5888 z miastem / 6043 ze stadionem, „>1” 1131, „>5” 109; rywale — 7971 par, najwięcej 4 mecze w jednym miejscu
  (Pearce, Wembley), więc „>5” pusty. Rekordy: Lewandowski w Warszawie 51 meczów i 39 goli (Narodowy 45 i 35), Loulé —
  5 goli w 2 meczach. Najwięcej Polaków: Warszawa 280, Chorzów 203, Poznań 153; strzelców rywali: Narodowy 44,
  Śląski 29, Wembley 13 (Scholes 3). Rekord w wierszu miejsca odpadł: ex aequo w 184 z 201 miast (mecze), 69 ze 161
  (gole). Jedenastka rywali: jeden rywal na 189 z 243 stadionów (Wembley — sama Anglia), reszta mieszana (Narodowy —
  38 rywali: 5 Albańczyków, 4 Szkotów, Gakpo, Vitaioli).
- Wspólny kod par: `lib/public/countries/players.ts` — `PlayerPair<R extends PairRow>` z polem `row` (było `rival`),
  `playerPairs` / `pairsByRow` (było `pairsByRival`) / `bestPairs` ogólne; Rywale bez zmian w działaniu (sprawdzone
  w Edge: Polacy — Lewandowski z Rumunią 8 goli, Wszyscy — Finlandia 169). Nowy test: pary zawodnik i miasto.
- Moduł `components/venues/VenuePlayersTab.tsx` (stan `VenuePlayersUi`, `tab=players`, `loc` w stanie zakładki),
  `PublicVenuesTable` dociąga `match-summary`, `players-poland`, `players-rivals`, `player-clubs-poland` dopiero
  po wejściu na zakładkę / widok. Ikona zakładki — koszulka (ludzie są już na Frekwencji).
- `KvBestEleven`: nowa właściwość `teamOf` — flaga przy nazwisku na boisku (telefon — margines na otoczce, nie na
  obrazku pod połyskiem) i u rezerwowych, nazwa drużyny w szczegółach, napisy „jedenastki rywali”. Przełącznik
  (17 rem): stadion — krótka nazwa, miasto w dopisku (z miastem w nawiasie „Stadion Narodowy (Warsza…”).
- Sprawdzenie w Edge (bez błędów JS): Miasta / Stadiony × Wszyscy / Polacy / Zawodnicy rywali (liczby jak w analizie),
  rozwinięcie Warszawy (strzelcy rywali, 280 Polaków po 10, „Strona miasta”), skróty „Jedenastka →” i „Jedenastka rywali →”
  (adres `as=eleven&eg=…`), jedenastka rywali na Narodowym i Wembley z flagami, dymek zawodnika („Szkocja”),
  Zagraniczne (505 Polaków), „>5” u rywali — pusto, zmiana trybu zostawia zakładkę i widok, zmiana zakładki — Ogólne
  od nowa; Ogólne, Frekwencja i Urodzeni bez zmian; telefon 390 px bez poziomego przewijania; jasny motyw. vitest
  63 pliki / 486 testów, tsc, eslint.
- Zmiana po pierwszej wersji (decyzja użytkownika 2026-12-31: „W miastach nie jest potrzebne boisko…”, „w Stadionach
  to teraz jest niespójne — przenieść boisko z rywali do widoku Wszyscy, tam druga belka Polacy, Rywale”, potem „zrób
  wszystko”): Jedenastka tylko w Stadiony → Wszyscy, pod „Pokaż” belka „Na boisku: Polacy · Rywale” (`eteam=rival`
  tylko przy otwartym boisku; ikonka, skrót „Jedenastka →” i zmiana widoku — zawsze Polacy); w Miastach boiska nie ma
  (ani ikonki, ani skrótu), pary bez Jedenastki i bez skrótu „Jedenastka rywali →”. Dane: `players-rivals` także na
  boisku „Rywale” (i od razu z adresu `as=eleven&eteam=rival`), kluby Polaków — tylko przy Polakach na boisku.
- To samo w Rywale → Zawodnicy: Jedenastka tylko w Wszyscy, belka „Na boisku: Polacy · Rywal” (wiersz to jeden
  rywal — liczba pojedyncza; jedenastka rywala bez flag, jak dotąd), z widoku Zawodnicy rywali boisko i skrót
  „Jedenastka rywala →” zniknęły. Stary adres `view=rivals&as=eleven` otwiera tabelę.
- Sprawdzenie w Edge (bez błędów JS): Miasta — bez ikonki i skrótu; Stadiony → Wszyscy — skrót w rozwinięciu, ikonka,
  belka Polacy / Rywale (Śląski: Neco, Sheringham, Ljungberg, Ibrahimović z flagami; z prawej „34 gole rywali”),
  powrót do Polaków; pary obu trybów — bez ikonki; adres z `eteam=rival` od razu z jedenastką rywali; Rywale →
  Wszyscy → Jedenastka → Rywal (Finlandia 4-3-3, szara koszulka), Zawodnicy rywali i Polacy bez ikonki, rozwinięcie
  pary bez skrótu; telefon 390 px — obie belki bez poziomego przewijania. vitest 63 pliki / 486 testów, tsc, eslint.
- Boisko (`KvBestEleven`, wszystkie karty), decyzje użytkownika 2026-12-31: (1) liczba meczów z piersi koszulki
  („na pierwszy rzut oka wygląda jak numer”) do ciemnego kółka na prawym ramieniu (wysuniętego trochę poza koszulkę,
  wielkość z szerokości koszulki, najmniej 14 px; rezerwowi też); (2) „a gdyby w ogóle nie podawać zawodników, tylko
  dać sam napis?” — gdy nikt w zestawie nie zagrał dwa razy, puste boisko z napisem na środku: kilka meczów — zdanie
  karty („Każdy zawodnik rywali zagrał na tym stadionie tylko raz”) i „Nie ma najczęściej grających.”; jeden mecz —
  „Jeden mecz na tym stadionie”, mecz z datą i „Mecz →”. Słowa z karty (`singles`). Skala: Stadiony — rywale 200 z 242
  (144 z jednym meczem, 56 z kilkoma — Krzyszkowiaka 9 meczów, 7 rywali), Polacy 161 z 243; Rywale — 16 i 15 z 91;
  Kluby — 37 z 284; Mecze Wg lat — 1921.
- Sprawdzenie w Edge (bez błędów JS): Śląski — kółka na boisku i u rezerwowych; Krzyszkowiaka (rywale) — napis
  „Każdy zawodnik rywali…”; Hungaria koruti stadion (1 mecz) — „Węgry – Polska 1:0 · 18.12.1921”, „Mecz →”; telefon
  360 px — Mecze 2021 (3-5-2, linia 5 pomocników) bez nachodzenia kółek na podpisy, napis na pionowym boisku.
  vitest 63 pliki / 486 testów, tsc, eslint.

### Miasta i stadiony → Urodzeni (2026-12-31)

- Tabela 9 punktów zaakceptowana przez użytkownika 2026-12-31 („1. dokładnie tak 2. tak 3. tak”, potem „tak”):
  (1) Polskie = reguła „Urodzeni w Polsce” (`isBornInPoland`: w Polsce w dniu urodzenia albo miasto dziś w Polsce);
  (2) w Wg województw ostatnia grupa „Poza dzisiejszą Polską”; (3) mapa województw, choć częściowo powtarza „Skąd
  pochodzą” z Piłkarzy. Mapa miast na start w ujęciu Polska; w dymku Występów średnia na piłkarza.
- Dane (zbiór `player-birthplaces`, format 3): 548 z 550 reprezentantów z miastem urodzenia (bez miasta — Maciejewski,
  Milczarski); 224 miasta, wszystkie ze współrzędnymi; 135 miast z jednym piłkarzem, 6 z ponad 10 (Warszawa 33 / 729
  występów / 146 goli, Kraków 32, Poznań 24, Łódź 22). Polskie 537, Zagraniczne 11 (m.in. Tivoli, Slough, Sao Paulo,
  Warri, Kurytyba, Wilno, Kowel, Erywań). 16 województw (Śląskie — 84 piłkarzy z 31 miast), poza dzisiejszą Polską 11.
- Logika (`lib/public/venues/birthplaces.ts`): `BirthEntry` z `firstYear` / `lastYear` i `bornInPoland`,
  `filterBirthEntries`, `BirthplaceRow.fromYear` / `toYear`, `groupBirthplacesByVoivodeship` (klucz — województwo
  małymi literami; `none` — „Bez województwa”, `abroad` — „Poza dzisiejszą Polską”); test w `venues.test.ts` (Lwów
  1930 — Polska → dziś Ukraina, liczy się do Polskich i do „Poza dzisiejszą Polską”).
- Sprawdzenie w Edge (bez błędów JS): Wszystkie — „1 Warszawa (1921–2026) 33 729 146”, dymki (5 z największą liczbą
  występów, „Średnio na piłkarza: 22,1”, 5 strzelców), rozwinięcie — „Robert Lewandowski 1988 2008–2026 172 występy
  92 gole”; Wg województw — Śląskie 31 / 84 / 1514 / 130, na końcu „Poza dzisiejszą Polską 11 11 208 32”;
  Zagraniczne — 11 miast; szukanie „cash” — Slough; Wg krajów — Polska 213 / 537 / 8251 / 833, bez ikony mapy; mapa
  miast — Polska, „213 miast”, „Poza Polską: 11 miast”; mapa województw (Występy) — Śląskie 1514, kafelek „Poza
  dzisiejszą Polską 208”. Telefon 390 px — rozwinięte województwo i miasto („ur. 1964”, „Lata w kadrze 1980–2004”) oraz
  mapa bez poziomego przewijania. vitest 63 pliki / 487 testów, tsc, eslint.

### Serie → Drużynowe → Wyniki (2027-01-01)

- Układ karty Serie przyjęty przez użytkownika 2027-01-01 (jego lista przykładów — serie piłkarzy, drużyny, klubów,
  miast; moja propozycja): tryby Drużynowe · Indywidualne, zakładki po kolei, wiersz „Teraz” w Drużynowych, pole
  „Trwające” w Indywidualnych, reguła „z rzędu” u zawodnika (obecność — mecze kadry, wyczyn — jego występy), filtry
  wyznaczają ciąg, Okres tylko zawęża listę; pominięte karne z rzędu (rekordy 2–3) i serie zawodników rywali (rekord 3).
  Zapis — TODO → „Karta Serie”, dokumentacja §33.
- Tabela 9 punktów zakładki Drużynowe → Wyniki zaakceptowana 2027-01-01 („tak”; na start Zwycięstwa, kolumna
  „Przerwał”, „Teraz” rozwija mecze, wykres „pasek formy” — osobny krok).
- Dane (573 mecze): Zwycięstwa 7 — pięć razy (1980–81 Kulesza / Obrębski, 1988–89 Łazarek, 1998–99 Wójcik, 2003–04
  i 2005 Janas); Bez porażki 13 — Engel 2000–01 (przerwała Białoruś 1:4), Nawałka 2016–17 (Dania 0:4); Remisy 4 (1993);
  Bez zwycięstwa 13 (1995–96, 0-6-7, trzech trenerów); Porażki 5 (1993). Serii od 2 meczów: 67 / 85 / 27 / 74 / 42.
  Teraz: 3 mecze bez zwycięstwa (od 05.10.2026, 24. miejsce), 1 bez porażki, 1 remis. Z rywalami: San Marino 10
  zwycięstw (trwa), Finlandia 10 bez porażki, Anglia 17 bez zwycięstwa (1986–2021, trwa), Szwecja 6 porażek. Na
  stadionach: Narodowy 21 bez porażki (2014–21, teraz 7), Wembley 7 porażek (trwa). U siebie (filtr): bez porażki 15
  (1984–87), teraz 4 (18. miejsce).
- Kod: `lib/public/streaks/streaks.ts` (`findStreaks`, `rankStreaks`, `currentStreak`, `groupStreaks`, `groupRecord`,
  `streakInPeriod`) + 5 testów; karta `components/streaks/PublicStreaksV2.tsx` + `PublicStreaksTable.tsx`, strona
  `app/streaks/page.tsx`, `PAGE_DATASETS['/streaks']` — sam katalog meczów.
- Sprawdzenie w Edge (bez błędów JS): Wszystkie — Bez porażki (1 · 16.08.2000 – 01.09.2001 · 13 · 8-5-0 · 27:9 · Engel ·
  1:4), Bez zwycięstwa z rozwiniętym „Teraz” (3 mecze, trener Urban przy pierwszym); Z rywalami — San Marino i Finlandia
  10, rozwinięcie Finlandii („Teraz: 1 mecz bez porażki (od 07.09.2025)”); Na stadionach — Narodowy 21, Stadion Legii
  8 ×2, sortowanie po Teraz; filtr Dom — rekord 15; Okres 1980–1989 — miejsca 1, 1, 13, „Okres nie obejmuje ostatniego
  meczu”. Telefon 390 px — „Teraz”, rozwinięta seria z podsumowaniem, Z rywalami (Anglia 17 · 17), bez poziomego
  przewijania. vitest 64 pliki / 492 testy, tsc, eslint.

### Serie → Drużynowe → Wyniki: pasek formy (2027-01-01)

- Prośba użytkownika: najpierw pasek formy, potem przegląd i commit całej zakładki. Forma „Wykres” w widoku Wszystkie
  (`components/streaks/StreakFormChart.tsx`, ładowany po wybraniu formy; `as=chart` w adresie, nowy widok — tabela).
- Układ: wiersz = rok (48 lat z meczami ciągu: 1921 i 1980–2026, najwięcej 18 meczów w 1980), kwadracik = mecz w kolorze
  wyniku; serie z tabeli (filtry, okres, szukaj) w pełnym kolorze, reszta blada; liczba w ostatnim meczu tylko dla
  miejsc 1–3 (Zwycięstwa — pięć razy 7; Bez porażki — 13, 10, 10, 10, 13); bilans roku Z-R-P z prawej (komputer).
  Belka „Seria” przy wykresie — „Na wykresie” (zasada drugiej belki), „Teraz” nad paskiem.
- Sprawdzenie w Edge (bez błędów JS): komputer ciemny i jasny — 48 wierszy, kwadracik 36 × 16 px, najechanie obrysowuje
  9 meczów serii 1921–1980 (dymek: „Seria: 9 meczów bez zwycięstwa · 3. miejsce w historii … mecz 4 z 9”); kliknięcie
  „13” w Bez porażki → tabela z rozwiniętą serią Engela (16.08.2000 – 01.09.2001, przewinięta na środek); telefon
  390 px — kwadracik 12 × 14 px, bez poziomego przewijania. vitest 64 pliki / 492 testy, tsc, eslint.

### Serie → Drużynowe → Wyniki: oś czasu (2027-01-01)

- Pomysł użytkownika („kilka serii na osi czasu”), moja propozycja zaakceptowana („tak”): druga forma wykresu
  w Wszystkie — belka „Na wykresie” za kreską: Pasek formy · Oś czasu (`cform=timeline`); na Ogólne później „dobre
  i złe okresy” (w górę bez porażki, w dół bez zwycięstwa).
- `StreakTimelineChart`: oś lat, słupek = seria (szerokość — czas trwania, wysokość — mecze), najdłuższe „do 10, bez
  dzielenia równych” (`topStreakKeys` + test) — 7 / 10 / 7 / 10 / 9 serii; reszta serii z tabeli blada; „trwa” nad
  serią, która trwa; podpisy bez nakładania (piętra z kreską).
- Sprawdzenie w Edge (bez błędów JS): Bez porażki — 85 słupków, 10 wyróżnionych (13, 13, 10, 10, 10, 9, 9, 8, 8, 8),
  dymek serii Engela i kliknięcie → tabela z rozwiniętą serią; Bez zwycięstwa — „trwa” przy obecnej serii 3, seria
  1921–1980 szerokim blokiem (zostaje — pełne dane); Okres 2000–2026 w jasnym motywie — oś 2000–2025, 7 ×3 na granicy
  dziesiątki wyróżnione razem; telefon 390 px (Porażki) — podpisy piętrami, bez poziomego przewijania. vitest 64 pliki /
  493 testy, tsc, eslint.

### Serie → Drużynowe → Gole (2027-01-01)

- Prośba użytkownika „rób kolejną zakładkę w kolejności”; tabela 9 punktów zaakceptowana („oki”, z moimi propozycjami
  do pytań 1–4). Zakładka Gole (`tab=goals`), belka „Seria”: Z golem · Bez gola · Minuty bez gola · Bez straconego ·
  Ze straconym · Minuty bez straconego; Pokaż — Wszystkie · Z rywalami · Na stadionach (minuty też w grupach).
- Liczenie (`lib/public/streaks/streaks.ts`): `goalHit` — gole z wyniku meczu (dogrywka, samobójcze rywala — Polsce,
  bez karnych); `findMinuteStreaks` — od gola do gola przez kolejne mecze, minuty bez doliczonego czasu, dogrywka 120,
  przerwany mecz do swojej minuty, mecz bez pewnych minut kończy serię; seria = `size` (mecze albo minuty), lista minut
  od 90 (`MIN_MINUTES`). `groupStreaks` dostaje funkcję szukania serii, `topStreakKeys` / `rankStreaks` /
  `groupRecord` — po `size`. Testy: rodzaje goli, minuty (przebieg 4 meczów — odcinki, minuty w meczach, przerywający
  gol, seria trwająca).
- Dane: `match-summary` ładowany dopiero po wybraniu rodzaju w minutach (`PublicStreaksTable`, `usePublicDatasets`).
  573 mecze — wszystkie z pełnym przebiegiem (długości: 90 × 569, 120 × 3, 77 × 1); suma minut wszystkich odcinków
  51 647 = łączna długość meczów.
- Rekordy: Z golem 21 (18.11.2020 – 11.06.2022, przerwała Belgia 0:1), Bez gola 6, Bez straconego 5 (Smuda 2011–12),
  Ze straconym 11 (2024); Minuty bez straconego — 209 serii od 90′, rekord 513′ (15.11.2011 od 78′ – 08.06.2012 do 51′,
  7 meczów, przerwał Salpingidis), Teraz 66′ od 24′ meczu ze Szwecją; Minuty bez gola — 180 serii, rekord 661′
  (przerwał Kryszałowicz 38′), Teraz 74′. Z rywalami (bez straconego): San Marino 652′, Łotwa 510′ (trwa); Na
  stadionach: Legia 599′, Narodowy 561′.
- Oś czasu: wysokość słupka = `size` (podpis „Wysokość — minuty / liczba meczów”), podziałka 1–2–5 × 10ⁿ do 6 odcinków
  (minuty bez gola — 0–800 co 200). W minutach tylko Oś czasu.
- Sprawdzenie w Edge (bez błędów JS): Z golem — tabela 21, 19, 18, 16, 14, Teraz „2 mecze z golem … 55. miejsce”,
  Pasek formy z podpisami 21, 19, 18; Minuty bez straconego — ramka 209 / 513′, wiersz rekordu z Przerwał „D. Salpingidis
  51′”, rozwinięcie „od 78′ … 90′ … do 51′” i „Przerwał — Gol: Dimitris Salpingidis 51′ (Grecja)”; Z rywalami i Na
  stadionach w minutach; Oś czasu minut bez gola (podpisy 661, 430, 396 …); telefon 390 px — rozwinięcie z minutami
  w meczach, bez poziomego przewijania. vitest 64 pliki / 495 testów, tsc, eslint.
- Pasek formy w Golach (pytanie użytkownika „ZRP czy same gole?”, moja propozycja przyjęta — „oki”): zamiast Z-R-P
  kwadracik w kolorze warunku pary rodzajów (z golem / bez gola, bez straconego / ze straconym), wynik w dymku, z prawej
  mecze rodzaju z belki w roku („7 z 10”). Wyniki bez zmian. Sprawdzenie w Edge (bez błędów JS): Z golem — legenda
  „Z golem · Bez gola · Poza serią”, 2026 „7 z 10” (dymek „mecze z golem — 7 z 10 · gole 15:15”), podpisy 19 / 18 / 21;
  Bez straconego — nagłówek kolumny wychodzi w lewo nad pusty odstęp, 2024 „1 z 13”; Wyniki — Z-R-P jak wcześniej.
- Panel serii na pasku formy (uwaga użytkownika: dymek zasłania serię; z trzech propozycji wybrana 1 — „tak, 1”):
  dymek serii przypięty do serii, nie do kursora — nad pierwszym wierszem serii, bez miejsca pod przyklejonymi belkami
  (górna belka i pasek karty) — pod ostatnim; w poziomie przy wskazanym meczu; przesuwanie po serii zmienia tylko
  linijkę „Mecz N z M”. Obie zakładki (Wyniki, Gole). Sprawdzenie w Edge (bez błędów JS): seria 18 meczów z golem
  (1987–1989) — panel nad serią, 0 zasłoniętych meczów serii; seria 150 / 190 px od góry — panel pod serią, 260 px — nad;
  mecz poza serią — zwykły dymek, rok — bez panelu; Wyniki w jasnym motywie — panel nad serią 7 zwycięstw (1980–1981).

### Serie → Drużynowe → Kartki (2027-01-01)

- Prośba użytkownika „commit i push i następna zakładka” (Gole wysłane — 39abd4f); tabela 9 punktów zaakceptowana
  („tak”, z moimi propozycjami do pytań 1–5). Zakładka Kartki (`tab=cards`), belka „Seria”: Z kartką · Bez kartki ·
  Bez czerwonej; Pokaż — Wszystkie · Z rywalami · Na stadionach.
- Dane (572 mecze od 1980 — wszystkie z przebiegiem): Polska 730 kartek (703 żółte, 18 drugich żółtych, 9 czerwonych),
  rywale 874; bez kartki Polski 193 mecze (lata 80. — 71 ze 120, lata 20. — 11 z 79); z czerwoną 26 meczów, nigdy dwa
  z rzędu (rodzaj pominięty). 30 kartek Polski bez minuty (Przerwał — samo nazwisko).
- Liczenie: `cardHit` (streaks.ts, test — żółta, druga żółta, kartka rywala, bez przebiegu); ciąg zawężony do
  `cardsCount`. Karta: kolumna Kartki (Polska : rywale), Przerwał z `CardBreaker`, ikonki kartek w rozwinięciu
  (`MatchCardIcons`), „Teraz” z kartkami, wyszukiwanie zawodnika z kartką. Pasek formy — `FormMarks` uogólniony do
  poziomów (`levels` / `levelOf`, Gole — dwa, Kartki — trzy) i `yearNote`; nowy kolor `--kv-chart-card-yellow`
  (ciemny #eab308, jasny #d29c05 — walidator palety: pary z zielenią i czerwienią przechodzą; zieleń–czerwień dla
  daltonistów jak dotąd).
- Rekordy: Z kartką 18 (08.09.2021 – 04.12.2022, Sousa / Michniewicz, kartki 41:38, przerwały Czechy 1:3), Teraz 7 od
  03.06.2026 (13. miejsce); Bez kartki 13 (1988–89, Łazarek), Teraz brak (ostatni 31.05.2026 z Ukrainą); Bez czerwonej
  107 (1985–1993, przerwał R. Szewczyk 58′ z Norwegią), Teraz 65 od 19.06.2021 — 2. miejsce. Z rywalami (Z kartką):
  Anglia 13 (trwa), Szwecja 11 (trwa).
- Sprawdzenie w Edge (bez błędów JS): tabela Z kartką (ramka 572 / 68 / 18, dymek Kartki „Polska: 41 kartek — żółte
  41, czerwone 0 …”), Bez czerwonej z rozwinięciem (44 ikonki kartek, „Przerwał R. Szewczyk 58′”), Z rywalami, pasek
  formy Bez kartki (legenda „Bez kartki · Żółta kartka · Czerwona kartka · Poza serią”, 1980 „13 z 18”, dymek roku
  „kartki 7:6”), oś czasu Z kartką w jasnym motywie (żółte słupki, 18 / 17 / 12 …, „trwa”), telefon 390 px —
  podsumowanie i ikonki, bez poziomego przewijania. vitest 64 pliki / 496 testów, tsc, eslint.
- Gole → **2+ gole** (prośba użytkownika: mecze z rzędu z co najmniej dwoma golami Polaków, zaraz za Z golem; inny
  pomysł na miejsce — brak): `goalHit('twoPlus')` + test. 236 meczów z 2+ golami (z 573), 57 serii; rekord 7 dwa razy
  (1980–81 Kulesza / Obrębski, 22:5; 2003–04 Janas, 24:6), potem 6 (1998, 2014); Teraz brak (ostatni 02.10.2026, Polska
  – Rumunia 6:0); Z rywalami: San Marino 9 (trwa), Bułgaria 6 (trwa). 3+ — rekord 4, pominięte. Pasek formy w trzech
  poziomach (2+ gole · 1 gol · Bez gola). Edge: belka w jednym rzędzie na 1440 px i na 1280 px z formami wykresu,
  telefon — „+4” jak dotąd; bez błędów JS.
- Dwie zmiany po pytaniu użytkownika (moja opinia zaakceptowana — „tak”): (1) Kartki → **Bez czerwonej tylko
  w Wszystkich** — w grupach rekord obejmował wszystkie mecze u 74% rywali (88% trwa) i 87% stadionów (97% trwa), więc
  Rekord powtarzał kolumnę Mecze; Z kartką i Bez kartki w grupach zostają (u rywali „wszystkie mecze” tylko w 11%).
  (2) Gole → serie minut w nowym widoku Pokaż **W minutach** (nie „Wg minut” — w Mecze → Gole / Kartki ta nazwa znaczy
  przedziały po 15 minut): Seria — Bez straconego · Bez gola (start Bez straconego), wiersz Teraz, wykres od razu oś
  czasu bez przycisków formy; belka Seria w pozostałych widokach — 5 przycisków (telefon „+2” zamiast „+4”); minut nie
  ma w Z rywalami / Na stadionach; stare adresy `kind=blankMin / cleanMin` otwierają W minutach. Kod: `kindsOf` /
  `defaultKindOf` / `viewIn`, `grouped` = tylko rywale i stadiony. Edge (bez błędów JS): Gole → W minutach (513′,
  Teraz 66′, oś czasu), stary adres (661′ Kryszałowicz), Kartki → Z rywalami (Seria: Z kartką · Bez kartki; powrót do
  Wszystkich — trzy rodzaje), Gole W minutach → Kartki (widok Wszystkie), telefon 390 px — bez poziomego przewijania.
- Gole → widok Pokaż **Gole z rzędu** (pytanie użytkownika „czy to ma sens” → nazwa „Gole z rzędu”, tabela 9 punktów
  zaakceptowana): `findGoalRuns(sequence, flows, side)` + `Streak.run` (gole serii z meczami, gol, który przerwał) + test
  (kolejność po minutach, seria przez mecz bezbramkowy, przerwanie golem i niepewnym meczem). Karta: rodzaje
  `runScored` / `runConceded` (Strzelone · Stracone), `renderMinutes` wspólny dla minut i goli z rzędu (`edgesOf` —
  minuta początku / końca i gol, który przerwał), komórka rozwinięcia z golami serii, „Teraz” z ostatnim golem, gdy
  serii brak; przebieg meczów doczytywany także dla `view=runs` (PublicStreaksTable). Dane (573 mecze): Strzelone 200
  serii od 2 goli, rekord 12 (2014, Nawałka, przerwał S. Maloney 18′), 11 ×2, 10; Teraz brak (ostatni gol Polski
  Benedyczak 16′ ze Szwecją); Stracone 155 serii, rekord 9 ×4, Teraz 1 (od 24′ ze Szwecją). Słupek 1921–1980 na osi
  czasu Straconych (2 gole) — luka w danych, jak w minutach. Edge (bez błędów JS): tabela i rozwinięcie rekordu
  („Przerwał — Gol: Shaun Maloney 18′ (Szkocja)”), rozwinięcie 2003–04 z meczem Polska – USA i „D. Beasley 26′”,
  szukaj „lewandowski” (50 serii), Stracone + oś czasu („Wysokość — gole”), Gole z rzędu → Wyniki (widok Wszystkie),
  telefon 390 px (Pokaż „Wszystkie Gole z rzędu +3”, podsumowanie Od / Do / Gole / Mecze / Trener / Przerwał) — bez
  poziomego przewijania. vitest 64 pliki / 497 testów, tsc, eslint.
- 2027-01-02: wysłane 09c9a16 (Kartki, 2+ gole, W minutach, Gole z rzędu — po przeglądzie użytkownika). Serie →
  Drużynowe → **Skład** (decyzje użytkownika przed tabelą: liczy się zawodnik, który zagrał, i klub z dnia meczu; tabela 9
  punktów zaakceptowana z odpowiedziami: Z polskim klubem mimo powtórki, Tylko zagraniczne kluby zostaje, nazwa klubu
  obecna, odnośnik do karty Kluby, Teraz w grupach jako kolumna). Nowe `lib/public/streaks/squad.ts` (`buildSquadIndex`
  — mecz → zawodnicy, którzy zagrali, z klubem / krajem klubu z dnia meczu, miastem urodzenia i debiutem; `squadHit`,
  `squadBreakers`, `squadBalance`, `squadGroupKey`) + test; `presenceGroups` w streaks.ts (seria obecności klucza
  w całym ciągu) + test. Karta: zakładka Skład (ikonka składu), Pokaż Wszystkie · Kluby · Kraje klubów · Miasta
  urodzenia (`viewOptionsOf`, `viewIn`), grupy Składu przez `squadGroupRowOf` / `groupTextsOf` (wspólne z Z rywalami),
  przełączniki Polskie · Zagraniczne (`loc`), zbiory doczytywane w PublicStreaksTable po wejściu w zakładkę. Dane zgodne
  z tabelą: Z debiutantem 57 serii, rekord 8; Bez debiutanta 12; Z polskim klubem 426 / Teraz 9 (5. miejsce);
  Z zagranicznym klubem 141 trwa; Tylko polskie kluby 14 (1921–1980 — luka) i 9; Tylko zagraniczne 3 ×2; Kluby 228
  z serią (Górnik 76, przerwał mecz ze Szkocją 19.05.1990), Zagraniczne — Napoli 47, Austria Wiedeń 24; Kraje — Polska
  426, Włochy 131 trwa (Zalewski w ostatnich meczach); Miasta — Warszawa 45. Edge (bez błędów JS): tabele wszystkich
  rodzajów i widoków, rozwinięcia (Górnik, Tylko polskie 1980–81 z „G. Lato +2” z flagą Belgii, Włochy), przełącznik
  Zagraniczne, pasek formy Z zagranicznym klubem (trzy kolory), telefon 390 px bez poziomego przewijania. Belka „Na
  wykresie” (6 rodzajów + 2 formy) mieści się na 1440 px; na 1280 px „Oś czasu” chowa się pod „+1”. vitest 65 plików /
  500 testów, tsc, eslint.
- Skład — po przeglądzie użytkownika: „trwa” przy nazwie w grupach zostaje (znaczy: rekord trwa; Polska — rekord 426
  skończony w 2013, Teraz 9 to inna seria). Przyciski skrócone do „Tylko polskie” / „Tylko zagraniczne” (decyzja
  użytkownika) — belka „Na wykresie” z Paskiem formy i Osią czasu mieści się w jednym rzędzie na 1280 px (905/905);
  telefon bez zmian. Legenda paska formy i dymki — pełne nazwy.
