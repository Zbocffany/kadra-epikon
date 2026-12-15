# Lista do zrobienia

Jedno miejsce na zadania na później. Po zrobieniu: usunąć punkt stąd i dopisać wpis do kroniki
w [PUBLIC_PERFORMANCE_PLAN.md](PUBLIC_PERFORMANCE_PLAN.md). Zasady techniczne: [.github/copilot-instructions.md](.github/copilot-instructions.md).

Stan na 2026-12-15 (od 2026-12-13: miesiące i dni tygodnia, Bramkarze %, okres u Rywali, najmłodszy / najstarszy,
dwie role piłkarz / trener, Mecze → Wg rozgrywek z kołem, „% zagranych” w Rozpiętości; po uwagach testerów: mapa
rywali w Meczach, nowe wykresy Występów, druga belka przy każdym wykresie, Gole → „Najszybsi”, „2+ w meczu”, nowa
karta **Okrągłe liczby**; w menu zamiast Polski i Statystyk — Okrągłe liczby i Serie). Karty wzorcowe V2: Piłkarze, Trenerzy, Sędziowie (kronika — wpisy z 2026-12-02 … 2026-12-09).
Ostatnio (2026-12-08–09): pasek „Pokaż” — przełączniki jako pola wyboru, „Wszyscy” to widok; Piłkarze → Kartki „Ukarani”;
Piłkarze → Gole „Z ławki” (widok, wykres dekad, pole „Z ławki” w widokach „2+”). Teraz: **Mecze** — uspójnienie
z kartami wzorcowymi, zakładka **Frekwencja** (z mapą) i **Wg rozgrywek** zrobione 2026-12-09;
dalej według planu zakładek (punkt 1b).

## Najbliżej

### 0. Do sprawdzenia przez użytkownika (2026-12-10)

- Ramka pasuje do widoku (nowa zasada) — wdrożone: Mecze → Wg rozgrywek, Frekwencja → Dom / wyjazd, Wg krajów,
  Wg stadionów. Karty wzorcowe przejrzane przez użytkownika 2026-12-10: zmieniona tylko ramka Piłkarze → Powroty
  (Zawodnicy · Powroty · Najdłuższa), reszta dobra.
- „Najmniej” — pierwsze kliknięcie rosnąco: użytkownik pokaże testerom UX, czy usuwa problem.
- **Okrągłe liczby** (`/milestones`, uwaga testera nr 5; przebudowa 2026-12-15 — jubileusze reprezentacji, nie
  osób) — do przejrzenia przez użytkownika i testerów: zakładki Mecze · Ludzie · Rywale · Miejsca (na telefonie
  390 px — trzy i „+1”, 360 px — dwie i „+2”), kroki na start, grupy „+X” (kilku nowych naraz), „Pokaż ostatni”,
  ramka z prognozą (rok kolejnej okrągłej liczby w tempie z 5 lat), nazwa grupy w menu „Ciekawostki”.
- **Numeracja ex aequo i numer trenera w zastępstwie** (2026-12-15) — do przejrzenia przez użytkownika i testerów:
  Debiuty (wspólny numer 1. składu i tej samej minuty zmiany), Trenerzy (Blaut 4., Ćmikiewicz 7., Urban 25.),
  Okrągłe liczby („499. ex aequo · Wójcik +1”).

### 0a. Dane — kolejność po pomiarze wczytywania (2026-12-15, kronika; decyzja użytkownika)

Migracja 092 (hat-tricki w zbiorze piłkarzy) nałożona 2026-12-15 — piłkarze na zimno ok. 4 s zamiast 6–8 s (kronika).

1. **Rozgrzewanie zbiorów po zmianach w adminie** — dziś zbiory przelicza pierwszy odwiedzający po zmianie (piłkarze
   6–8 s, sędziowie 3 s, kluby 2 s). Pomysł: panel admina po ok. minucie bez zmian sam pobiera główne zbiory w nowej
   wersji — odwiedzający dostają gotowe (0,1–0,3 s), baza liczy raz na przerwę w pracy, nie przy każdym zapisie.
   Do ustalenia: które zbiory, ile czekać.
2. **Zbiór „podsumowanie meczu”**, potem zakładki Meczów (punkt 1b).
3. Później: podział osób rywali i wyszukiwarki, osobne wersje dla grup (punkt „Mniejsze zbiory danych” w „Później”).

### 1. Przebudowa pozostałych kart na wzór Piłkarzy

Każdą kartę przebudować raz, w całości, według zasad z sekcji 7 i 18 dokumentacji. Kolejność (ustalona 2026-12-02):
**Trenerzy** → **Sędziowie** → **Mecze** → **Kraje** (razem z mapą świata) → **Kluby** → **Miasta i stadiony**,
a po nich karta **Serie** (decyzja użytkownika 2026-12-15 — dopiero po przebudowie Meczów, Krajów, Klubów oraz
Miast i stadionów; zakres — punkt „Karta Serie” w „Później”).

Trenerzy: szkielet przebudowany 2026-12-02; od 2026-12-07 przegląd zawartości zakładek po kolei (zmiany + pomysł na
wykres / mapę). Gotowe: Ogólne (okres przy nazwisku; wykres — Mecze Z / R / P · Pkt/mecz · Polacy a zagraniczni),
Chronologia (Nr, słupki długości kadencji); Bramki (widoki Bilans · Atak · Obrona · Strzelcy, wykres w dwie strony, Bez gola, Strzelcy — ilu różnych);
Zawodnicy (Ulubieni, Wiek składu, wykres Rotacja składu (słupki) · Wiek składu (kropki), ranking kapitanów, debiuty wg meczu); Polacy / Zagraniczni już tylko w Ogólnych;
Kartki (widoki Polska · Polska a rywal, kartki rywala, Bez kartki, wykres par Polska / rywal, bez „Po 1970”);
Karne i ET (Karne Polski · Karne rywala · Dogrywki i serie; u Rywali zakładka usunięta); Wiek (wykres Polski: wiek od–do
w kadencji · długość kadencji) — przegląd zakładek Trenerów Polski zakończony 2026-12-08. Rywale: Nr (kolejność
pierwszego meczu z Polską) i trener po obu stronach (mała flaga Polski) — 2026-12-08.

Sędziowie: szkielet przebudowany 2026-12-08 (Nr sędziego, Pkt/mecz, widok „Wg krajów”, Wiek — wiersz na sędziego;
dokumentacja — sekcja 20). Gotowe 2026-12-08: zakładka Kartki i karne, widok „Nieneutralni” (Ogólne, Kartki i karne),
mapa świata krajów sędziów (Ogólne → Wszyscy: Sędziowie · Mecze · Pkt/mecz; ujęcia Europa / Świat; `KvWorldMap` —
gotowa też dla karty Kraje). Otwarty pomysł: powiązanie sędziów z trenerami / piłkarzami (nieuzgodnione).

Uwaga do karty **Kraje** (2026-12-08): z Trenerów rywali usunięta zakładka Karne i ET (po kilka serii i dogrywek
na trenera) — przy przebudowie Kraje → Rywale dodać tam serie rzutów karnych, dogrywki i karne w meczu (rywala i Polski)
według reprezentacji.
Druga uwaga (2026-12-10, przy mapie Meczów): podział Mecze — „gdzie” (kraj rozegrania), Kraje — „z kim”. Mapa karty
Kraje według rywala (bilans z krajem niezależnie od miejsca meczu), a w szczegółach kraju podział u siebie / na
wyjeździe / na neutralnym (np. „z Niemcami: u siebie 6-3-2, na wyjeździe 2-4-7”). 2026-12-14 (uwaga testerów): mapa
„z kim” jest już też w Meczach → Wszystkie → Mapa („Na mapie” Rywale · Miejsca meczów) — w Krajach może być pełniejsza
(bilans na mapie, podział u siebie / na wyjeździe).
Trzecia uwaga (2026-12-14, decyzja użytkownika po uwagach testerów): przy Krajach (Rywalach) zrobić **animację
„kolejni rywale Polski”** — w miejsce usuniętej z Meczów statycznej mapy „Pierwszy mecz” (rok pierwszego meczu w kolorach
epok — testerzy uznali ją za nieintuicyjną). Mapa rywali zapełnia się rok po roku (rok pierwszego meczu z danym krajem;
dawne państwa u następców jak w karcie Kraje), nowi rywale danego roku — z obwódką; przycisk odtwarzania i suwak roku,
podpis roku i licznik rywali; przy „ograniczonym ruchu” (prefers-reduced-motion) — sam suwak. Robić po uzupełnieniu
meczów 1922–1986 (dziś przed 1980 jest jeden mecz — animacja do 1980 byłaby pusta).

Przed każdą kartą — tabela ustaleń z użytkownikiem (lista 9 punktów z sekcji 18: kolumna rozpoznawcza, kolumna stała,
statystyki w „Według”, kolumna zmienna i kolejność na start, opis kolejności słowami, trzy liczby, Pokaż (widoki) / progi /
grupowania, rozwinięcie wiersza, inne formy — wykres / mapa / animacja). Na każdej karcie:

- **Szkielet zakładek**: belka nagłówkowa tabeli tej samej wysokości (`KV_HEAD_HEIGHT`), bez ramek wokół grup kolumn,
  podpis grupy małą linijką; pasek „Pokaż” zawsze (Wszyscy / Wszystkie, progi jako przełączniki, grupowania; z prawej
  formy prezentacji, jeśli są).
- **Trzy liczby według zakładki**: pierwsza = liczba pozycji na liście (po filtrach), dwie najważniejsze dla zakładki;
  dodatkowe informacje w dymku. Liczby drużyny (mecze, gole) z katalogu meczów, bez walkowerów (zgodne z kartą Mecze).
- **Tabela na telefonie**: poniżej 768 px bez przewijania w bok — „Według” + kolumna stała + jedna zmienna, nazwa
  w jednej linijce; bilans w jednej kolumnie („30-12-14” w kolorach Z / R / P); pozostałe liczby w rozwinięciu.
  Wiersz meczu w jednej linijce: data · skróty FIFA · wynik z flagami.
- **Rozwijane wiersze** (`KadraV2Expand`) zamiast dzisiejszych własnych list w rozwinięciach.


| Karta / zakładka | Kolumny na telefonie (propozycja z 2026-11-29 — do potwierdzenia w tabeli ustaleń) |
|---|---|
| Trenerzy — Ogólne | Nr · nazwisko · Mecze · bilans |
| Trenerzy — Chronologia / Wiek | nazwisko · okres / wiek · M albo wynik |
| Sędziowie — Ogólne / Kartki i karne / Wiek | nazwisko · Mecze · bilans / statystyka z „Według” / wiek · wynik |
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

### 1b. Mecze — zakładki (ustalenia 2026-12-09; szczegóły każdej zakładki — tabela 9 punktów przed wdrożeniem)

Zasada: wiersz = mecz (albo okres, który sumuje mecze); rekordy meczów i trendy w czasie — osoby, rywale i miejsca
mają własne karty. **Turnieje (edycje MŚ / ME, eliminacje) — nie tutaj, będą gdzie indziej**; **Serie — osobna karta**
(niżej, „Później”). Decyzje użytkownika 2026-12-09.

Najpierw (kolejność użytkownika 2026-12-09):

1. ~~**Frekwencja — mapka**~~ — zrobione 2026-12-09 (Dom / wyjazd → mapa, belka „Na mapie”: Dom — województwa,
   Wyjazd / Neutralny / Wszystkie — Europa / świat; migracja 086 nałożona). Belka „Na mapie” nie zmienia już filtra
   (uwaga użytkownika 2026-12-09 — przełączanie się nawzajem było mylące); w widoku Dom / wyjazd przyciski miejsca
   w panelu nieaktywne. Wykres Wg lat / dekad zostaje ze skrótem filtra (decyzja użytkownika 2026-12-09).
   Widoki „Wg krajów” i „Wg stadionów” zrobione 2026-12-09 (bez map i wykresów, pole „>1”). Przy stadionach wraca
   punkt o porządku w nazwach stadionów (najdłuższa: 65 znaków).
2. ~~**Wg rozgrywek**~~ — zrobione 2026-12-09 (8 wierszy, baraże osobno); druga belka („W tabeli” — podział wierszy)
   i koło — 2026-12-14 (punkt 3). Dodane 2026-12-09: Pkt/mecz w grupach i ramka zależna od widoku
   (Dogrywki / Po karnych / Walkowery).
3. **Wykresy i mapy zakładki Mecze** (kolejność użytkownika 2026-12-10): ~~mapa świata w Wszystkie~~ (zrobiona
   2026-12-10: kraj rozegrania; Pkt/mecz usunięte — bilans z krajem to karta Kraje; 2026-12-14 po uwagach testerów
   „Na mapie” Rywale (na start, z bilansem) · Miejsca meczów, bez „Pierwszego meczu”) →
   ~~**Wg lat / Wg dekad**~~ (zrobione 2026-12-10, przed Wg rozgrywek — decyzja użytkownika: wykres, „Na wykresie”
   Bilans · Pkt/mecz (linia) · Rozgrywki; tego samego dnia tabela — belka „W tabeli” Bilans · Strzelcy · Występy ·
   Bramkarze · Trenerzy) → ~~**Wg rozgrywek**~~ (zrobione 2026-12-14: belka „W tabeli” MŚ i ME razem · MŚ i ME osobno ·
   O stawkę / towarzyskie · Fazy turniejów; koło meczów z pierścieniem Z / R / P; kategorie wspólne z wykresem lat —
   baraże osobno; wykres — belka „Na wykresie” Mecze (koło) · Pkt/mecz · Bilans (słupki); do obejrzenia).
   Do rozważenia przy wykresie lat: znaczniki turniejów pod osią („MŚ” przy 2018).
   Dogrywki, Po karnych, Walkowery — bez wykresów i map (przejdą do Wyników).
4. ~~**Animacja mapy „Pierwszy mecz”**~~ — 2026-12-14 (decyzja użytkownika po uwagach testerów): mapa „Pierwszy mecz”
   usunięta z Meczów, animacja przeniesiona do Krajów (Rywali) jako „kolejni rywale Polski” — patrz uwaga o karcie
   Kraje na górze.

- **Mecze** (nazwa zostaje — to też lista wszystkich meczów): Wszystkie · Wg lat · Wg dekad · Wg miesięcy · Wg dni
  tygodnia (zrobione 2026-12-13, z wykresem; godziny i kwartały — świadomie bez) · **Wg rozgrywek** (MŚ, ME,
  LN, towarzyskie — bilans grupy; zostaje tutaj, mimo turniejów gdzie indziej); „Wg wyniku” (1:0, 2:1… — siatka
  wyników) — tu albo w Wynikach; wykres bilansu Z / R / P w czasie; mapa świata — kraje rozegrania meczów (zrobiona
  2026-12-10).
- **Wyniki** (nowa, obok Meczów): przebieg wyniku — do przerwy, wynik końcowy, kto strzelił pierwszy, najwyższe
  prowadzenie; widoki Odwrócone (przegrywali → wygrali / zremisowali), Roztrwonione (prowadzili → przegrali /
  zremisowali), Do przerwy (bilans końcowy wg wyniku do przerwy), Pierwszy gol; wykres „co po przerwie” (Z / R / P
  w % dla prowadzenia / remisu / straty do przerwy). Wymaga minut zdarzeń (`tbl_Match_Events`). **Dogrywki, Po karnych
  i Walkowery przechodzą tutaj z zakładki Mecze** (decyzja użytkownika 2026-12-09) — razem z powstaniem Wyników, nie
  wcześniej; stare adresy `?view=extra|penalties|walkovers` przekierować na Wyniki. Te trzy widoki i „Wg wyniku”
  potrzebują tylko katalogu meczów — Wyniki mogą powstać wcześniej, bez widoków z minutami.
- **Gole**, **Kartki** (od 1970), **Skład** (zawodnicy, zmiany, debiutanci — „Debiutanci” wcześniej odłożone) —
  zakres potwierdzony, zawartość do ustalenia w tabelach. Pytania: Gole — nazwiska strzelców w wierszu; Kartki — sędzia
  w wierszu. Wiersz meczu wszędzie: druga linijka nr · rozgrywki · miasto (bez trenera i stadionu); rozwinięcie
  ustalane osobno dla każdej zakładki. **Kartki — „Wg rozgrywek”** (uwaga użytkownika 2026-12-09): też zrobić, ale może
  tylko jako wykres porównawczy (np. kartki na mecz: turnieje / eliminacje / towarzyskie) — do rozważenia.
- Frekwencja — na później: % zapełnienia stadionu (brak pojemności w bazie); porządek w nazwach stadionów (za długie —
  dlatego nie ma ich w drugiej linijce).
- **Wiek** — do decyzji: osobna zakładka (jak Wiek u Piłkarzy, Trenerów, Sędziów) czy kolumny w Składzie.
- Dane: zamiast pełnych zbiorów piłkarzy — mały zbiór „podsumowanie meczu” (strzelcy, kartki Polski i rywala, zmiany,
  debiutanci, wiek składu, minuty zdarzeń). Pomiar 2026-12-15 (kronika): ok. 7 tys. zdarzeń w 524 meczach, szacunek
  ok. 45 KB br (bez zmian ok. 20 KB), na zimno poniżej 0,5 s — wobec 374 KB i 6–8 s obu zbiorów piłkarzy. W nim
  zdarzenia i liczby na mecz; pełne składy z nazwiskami tylko tam, gdzie widok ich potrzebuje (wtedy zbiór piłkarzy).
- Kolejność (Frekwencja, pomiar i 092 zrobione): rozgrzewanie zbiorów (punkt 0a) → zbiór „podsumowanie meczu” → Gole /
  Kartki / Skład (/ Wiek) → Wyniki (minuty zdarzeń; razem z przeniesieniem Dogrywek, Po karnych i Walkowerów).

### 1a. Trenerzy — wykresy (propozycja 2026-12-02, do tabeli ustaleń przed wdrożeniem)

Ogólne, Chronologia i Bramki — słupki zrobione 2026-12-07 (Mecze i Pkt/mecz w Ogólnych, długość w Chronologii;
„Atak i obrona” zastąpiony słupkami w dwie strony). Uwaga (2026-12-07): wykres punktowy w Ogólnych (kropka =
trener) testerzy odrzucili — wolą proste porównania; przed wykresem punktowym Zawodników zapytać, czy w ogóle.

- **Ten sam wykres punktowy**: Zawodnicy — Rotacja składu a Pkt/mecz (czy stabilny skład idzie w parze z wynikami).
- **Mapa** — nie mapa Polski (23 trenerów, część urodzona za granicą — województwa po 0–1). Później, razem z mapą
  świata z karty Kraje: Rywale → skąd pochodzą trenerzy rywali / bilans Polski przeciw trenerom z danego kraju.
- **„Wyścig”** (animowany ranking Meczów / Zwycięstw rok po roku) — dodatek, na końcu.

### 2. Szerokości pośrednie (tablet, wąskie okno, laptop z panelem filtrów)

Dziś trzy układy: poniżej 768 px telefon; 768–1023 px tabela komputerowa bez panelu filtrów (przy ok. 768–850 px
przewija się w bok); od 1024 px z panelem filtrów (przy ok. 1024–1130 px znowu przewija się w bok). Propozycja
(2026-12-01): o wyglądzie tabeli decyduje miejsce samej tabeli, nie szerokość ekranu (CSS container queries — mapa
już ich używa) — gdy wersja komputerowa się nie mieści, tabela sama przechodzi w zwartą. Najlepiej na Piłkarzach,
potem przy przebudowie kolejnych kart.

## Później

- **Formy prezentacji** (mechanizm i wzór: Piłkarze, sekcja 18): mapa świata w Krajach — razem z przebudową Krajów
  (strony Polska i Statystyki usunięte 2026-12-14; ich mapy są w Piłkarzach i Meczach); animacja „wyścig” rankingu
  występów / goli;
  mniejsze: Kartki — żółte na mecz w dekadach (od 1970), średni wiek wyjściowej jedenastki w czasie, wykres punktowy
  debiutantów (Wszyscy: data × wiek), rozkład goli wg minut (wymaga minut w zbiorze); inne karty — np. frekwencja
  według lat (Mecze). Przy dwóch formach w widoku telefon pokazuje dwie ikonki (bez bieżącej) — przy trzech sprawdzić,
  czy pasek się mieści.
- **Animacja: mapa reprezentantów według dekad** (pomysł 2026-12-07; Piłkarze → Ogólne → Wszyscy → Mapa). Forma
  „Animacja” (miejsce w przełączniku form już przewidziane): mapa sama przechodzi przez kolejne dekady; do tego
  przyciski dekad pod mapą (Wszystkie · 1990–99 · …). Zawodnicy według dekady debiutu (każdy raz — „skąd przychodzili
  nowi reprezentanci”), Mecze i Gole według daty meczu. Na razie odłożone: baza zaczyna się praktycznie od 1989 r.
  (cztery dekady); historia „przedwojenne Kresy → Śląsk → cała Polska i zagranica” pojawi się po uzupełnieniu
  starszych meczów. Już dziś ciekawe: rosnący udział urodzonych za granicą w ostatnich 15 latach. Częściowo dostępne
  przez filtr „Okres” (działa też na mapę) — przyciski dekad byłyby skrótem, animacja — nowością.
- **Strony pojedyncze** (osoba, klub, miasto, kraj, mecz…) — duża przebudowa koncepcyjna na wzór kart V2.
  Strona osoby: pierwsze wejście bez cache ok. 7 s (kilkanaście zapytań zamiast zbioru danych).
  Najmłodszy / najstarszy w meczu (Piłkarze → Wiek, 2026-12-14) — na później znaczek w składzie na stronie meczu
  i linijka na stronie zawodnika (`lib/public/players/ageExtremes.ts`).
  Dwie role (Piłkarze → „Też trener”, Trenerzy → „Też piłkarz”, 2026-12-14) — na później znaczek T / P i blok
  „jako piłkarz / jako trener / łącznie” na stronie osoby (`lib/public/dualRoles.ts`).
- **Kolejne zakładki** na kartach, które mają jedną (Kraje, Kluby).
- **Mniejsze zbiory danych i osobne wersje dla grup** (mecze / osoby / geografia / kluby; dokumentacja: Roadmapa).
  Użytkownik 2026-12-09: wczytywanie już trochę trwa — nowe statystyki mogą mieć własne zbiory („jeśli coś potrzebne,
  dorobić zbiór”), a przy okazji dzielić duże na mniejsze. Pomiar zrobiony 2026-12-15 (kronika); pierwszy nowy —
  „podsumowanie meczu” dla zakładek Meczów (punkt 0a). Kandydaci do podziału: osoby w `players-rivals` (526 KB
  surowe; cały zbiór 279 KB br) i `search-index` (405 KB br, wczytywany przy otwarciu wyszukiwarki — na słabym 4G
  ok. 2,5 s). Przy ok. 880 meczach Okrągłe liczby → Rywale na słabym 4G ok. 6 s (dziś 4,9 s).
- **Karta „Serie”** (decyzja użytkownika 2026-12-09: osobna karta w menu — miejsce po zdjęciu „Polska” i „Statystyki”
  z górnej belki; na razie bez serii w Meczach, Piłkarzach i Trenerach). Od 2026-12-14 w menu (grupa Ciekawostki) —
  `/streaks`, na razie pusta strona z tytułem. **Kolejność: po kartach Mecze, Kraje, Kluby, Miasta i stadiony**
  (decyzja użytkownika 2026-12-15). Zakładki Polska · Piłkarze · Trenerzy, jeden
  mechanizm liczenia; wiersz = seria (od–do, długość, „trwa nadal”), rozwinięcie — mecze serii; filtry meczów działają
  (np. bez porażki u siebie w meczach o stawkę). Rodzaje: Polska — zwycięstwa, bez porażki, porażki, bez zwycięstwa,
  bez straconego gola, z golem, bez gola; Piłkarze — mecze z golem, występy, w 1. składzie, z opaską, bez porażki
  z nim na boisku; Trenerzy — zwycięstwa / bez porażki w kadencji. Do ustalenia: „z rzędu” u piłkarza — kolejne mecze
  kadry (opuszczony przerywa) czy kolejne jego występy. Odsyłacze z innych kart (pomysł użytkownika): np. Trenerzy —
  kolumna „najdłuższa seria bez porażki”, Piłkarze — „gole w kolejnych meczach”, z odnośnikiem do karty Serie.
  Wykres: „pasek formy” (mecz = kwadracik Z / R / P na osi czasu, serie zaznaczone).
- **Okrągłe liczby — numer przy rzeczy w innych kartach** (2026-12-15): „500. mecz reprezentacji” w rozwinięciu
  meczu / na stronie meczu, „932. reprezentant Polski” przy piłkarzu, „10. trener Polski”, „50. sędzia” — z odnośnikiem
  do karty Okrągłe liczby; ten sam mechanizm (`lib/public/milestones`) i numeracja ex aequo (sekcja 22 — numery
  w Debiutach i Okrągłych liczbach już zgodne od 2026-12-15).
- **Odporność na niedostępną bazę**: strona ma pokazywać ostatnie dane z cache / CDN zamiast wisieć
  (awaria bazy 2026-11-28 na planie Free).
- **Logi produkcji** — sprawdzić źródła wpisów w logach (punkt z wcześniejszej rozmowy, do doprecyzowania).
- **Przed publicznym startem**: przejście Supabase na plan Pro; wydajność pod większy ruch i aplikację mobilną
  (dokumentacja: Roadmapa).
- **Kontrola niewykorzystanych karnych** (dopisane 2026-12-04): sprawdzić wpisane mecze, czy mają nietrafione
  i obronione karne w meczu (z bramkarzem, który obronił). Zakres i źródło porównania do ustalenia.
- **Mapy Europy i świata — osobne klasy kolorów dla ujęć** (pomysł użytkownika 2026-12-10, do rozważenia **po
  wprowadzeniu meczów 1922–1986**): obawa — na mapie Meczów cała Europa może wpaść w najciemniejszy kolor. Najpierw
  przeliczyć na prawdziwych danych, ile krajów Europy jest w każdym kolorze (naturalne przerwy + wartość odstająca
  mogą wystarczyć — ogon 1–2 meczów to głównie świat poza Europą). Wady osobnych klas: ten sam kraj w innym kolorze
  po przełączeniu Europa / Świat, inna legenda, zestawienie pod mapą (wspólne dla ujęć) w innych kolorach niż mapa.
  Jeśli tak — przy tej zmianie **wyłączyć z ujęcia Europa kraje spoza Europy** (definicja do ustalenia: geografia czy
  UEFA — Izrael, Turcja, Cypr, Kazachstan, Kaukaz); bez osobnych klas — zostają jako tło (Polska tam grała).

## Stałe czynności

- **Zrzut bazy co tydzień** (hasło „zrób zrzut”). Ostatni: 2026-12-14, następny ok. 2026-12-21.
  Kopie poza repozytorium: `C:\Vasco\Life\Kadra\backups`.
- **Rozmiar zbiorów** przy dopisywaniu meczów: ostrzeżenia `[public-data]` w logu serwera (1,5 MB / 3,5 MB).

## Odłożone (bez nowej decyzji nie robić)

- Mecze: grupowanie „Wg trenera”, kolumna „Debiutanci”.
- Trenerzy: „Rozpiętość” dla trenerów Polski, widok „Wszystkie mecze”, filtr „Status”.
