# Lista do zrobienia

Jedno miejsce na zadania na później. Po zrobieniu: usunąć punkt stąd i dopisać wpis do kroniki
w [PUBLIC_PERFORMANCE_PLAN.md](PUBLIC_PERFORMANCE_PLAN.md). Zasady techniczne: [.github/copilot-instructions.md](.github/copilot-instructions.md).

Stan na 2026-12-23. Karty wzorcowe V2: Piłkarze, Trenerzy, Sędziowie. Mecze: zakładki Mecze (z wykresami i mapą),
Wyniki i Frekwencja (z mapą) zrobione i przejrzane przez użytkownika 2026-12-16 (kronika — wpisy 2026-12-09 …
2026-12-16). Nowe karty: Okrągłe liczby, Serie (od 2027-01-01 zakładki Drużynowe → Wyniki, Gole i Kartki). **Mecze → Gole** zrobione 2026-12-16 (migracja
094 nałożona; tego samego dnia dodane Rekordy, Wg rozgrywek, Dom / wyjazd, Samobójcze, Połowy w Wg minut oraz wykresy
Gole w meczu i Rodzaje goli; po przeglądzie — przycisk Szczególne i pary słupków; przejrzane przez użytkownika 2026-12-28
i wysłanie). Tego samego dnia zasada całego serwisu: **nowy widok zaczyna się od tabeli** (wykres i mapa tylko po
kliknięciu ikonki — dokumentacja §18; nowe karty i zakładki od razu według niej) i widok **Mecze → Dom / wyjazd**
(uwaga testerów). **Mecze → Kartki** zrobione 2026-12-16 (migracje 095 i 096 nałożone; po przeglądzie widok
Zmiennicy i Liczba kartek z linią Pkt/mecz; wysłane 2026-12-17). 2026-12-17 po uwagach testerów widok **Czerwone**
od nowa (Ogólne · Punkty i gole · Wynik przy kartce, wykresy Gole na 90 minut i Wynik przy kartce — kronika; wysłane
2026-12-17). Tego samego dnia **Piłkarze → Gole → Duety** (Kto komu · Razem, progi >1 / >3 gole — kronika; wysłane
2026-12-17). Tego samego dnia **Oznacz dekady kolorem** na kartach osób (pole w sekcji Okres — kronika), 2026-12-18
rozszerzone zasadą „kiedy” na kartę Mecze i Debiuty (kronika; przejrzane przez użytkownika 2026-12-28). **Mecze → Skład** zrobione 2026-12-22 (migracja 100
nałożona; po przeglądzie użytkownika wysłane 2026-12-22; kronika). **Mecze → Wiek** — Wszystkie, Rekordy, Wg lat,
Wg dekad zrobione 2026-12-22, Wg wieku z wykresami punktów i dwiema mapami — 2026-12-23, Polska a rywale z rekordami rywala
(migracja 102) — 2026-12-23 (kronika; przejrzane przez użytkownika 2026-12-23 — na razie bez uwag); porządek w stadionach z nazwami historycznymi
(punkt 1d) — po zakończeniu karty Mecze; pary i grupy zawodników — po zakończeniu wszystkich kart (decyzja użytkownika
2026-12-23; punkt w „Później”, po karcie Serie).

## Najbliżej

### 1. Przebudowa kart na wzór Piłkarzy

Kolejność (ustalona 2026-12-02): ~~Trenerzy~~ → ~~Sędziowie~~ → ~~**Mecze**~~ (z punktem 1d — stadiony; wysłane
2026-12-23) → ~~**Kluby**~~ → ~~**Rywale**~~ (do 2026-12-23 „Kraje”; razem z mapą świata; wszystkie zakładki przejrzane
przez użytkownika 2026-12-30) → **Miasta i stadiony**, a po nich
karta **Serie** (decyzja użytkownika 2026-12-15; zakres — punkt „Karta Serie” w „Później”). Decyzje użytkownika
2026-12-23: karta Kraje przemianowana na **Rywale** (odpowiada na pytanie „z kim”; dokumentacja §14) i **Kluby przed
Rywalami** — część statystyk według krajów może przejść do Klubów (kraj klubu), ale „na razie nic na sztywno — wyjdzie
w praniu”. **Kluby → Ogólne** przebudowane 2026-12-23 (kronika, dokumentacja §16; wysłane 2026-12-23, 3abd940): migracja 104 nałożona przez
użytkownika 2026-12-23 i sprawdzona (Edge); po uwagach dodane w szczegółach kraju na mapie zakładki Kluby / Zawodnicy,
rozwijane kluby (zawodnicy z występami i golami) i dymek „kluby, które w dniu meczu były w innym kraju”; przejrzane przez użytkownika 2026-12-28. Rywale w menu zostają w grupie „Miejsca” (decyzja
użytkownika 2026-12-23: „na razie nie przenoś”). **Układ karty Kluby** (lista
użytkownika i propozycja przyjęte 2026-12-27; każda zakładka przed budową — tabela 9 punktów):
  - **Ogólne** — dopiski zrobione 2026-12-27 (wysłane 2026-12-27, 377e8ab; migracja 105 nałożona przez użytkownika): % meczów,
    Wg konfederacji (dzisiejsza konfederacja, historia w dymku), mapa: Gole i ujęcie Polska (województwa), Rywale →
    Polskie, wykres „Kluby polskie a zagraniczne”, Jedenastka klubu; sortowalne kolumny Kluby (widoki grupujące)
    i % z zagranicy (Polska → lata / dekady) zamiast dopisków w wierszu, grupa „Bez klubu”; przejrzane przez użytkownika 2026-12-28.
  - ~~**Skład**~~ — zrobione 2026-12-27 (tabela 9 punktów zaakceptowana; kronika, dokumentacja §16; wysłane 2026-12-27, 72abe37):
    Wszystkie (kluby na boisku i w 1. składzie, kraje, z polskich / z zagranicznych — Rywale: spoza kraju, z jednego
    klubu; rozwinięcie — skład po klubach), Rekordy, Wg lat / Wg dekad (średnie na mecz), wykresy Mecze wg liczby klubów,
    Kluby w meczu, **Ligi** (Polska) / Spoza kraju (Rywale); ☑ Wygładź na Kluby w meczu, Spoza kraju i Ogólne → Wg lat;
    dodane 2026-12-28 (prośba użytkownika): wykresy **Kluby i kraje** i **Trzon składu** (Wg lat / Wg dekad, obie wersje,
    z Wygładź), rekord „1. skład bez klubu polskiego” (bez zdublowanego „Pierwszy”);
    flagi reprezentacji przy zawodnikach rywali w rozwinięciu klubu (Ogólne). Najdłuższa seria meczów z zawodnikiem klubu — na karcie
    Serie (decyzja użytkownika 2026-12-27). Przejrzane przez użytkownika 2026-12-28. Polska – Litwa 1997-02-14 (towarzyski, Ajia Napa) — wszyscy 15
    zawodnicy Litwy z FBK Kaunas: dane poprawne, taki był skład (potwierdzenie użytkownika 2026-12-27).
  - ~~**Debiuty**~~ — zrobione 2026-12-27 (tabela 9 punktów zaakceptowana: pierwszy występ, kolumny Mecze i 10+ meczów,
    bez Rekordów; kronika, dokumentacja §16; wysłane 2026-12-28, 3e6f093): Wszystkie (Liczba, % debiutantów, średni wiek, gole
    w debiucie, dorobek w kadrze; rozwinięcie — debiutanci), Wg krajów / Wg lat / Wg dekad, **Pierwszy reprezentant**
    (pierwszy mecz reprezentanta jako gracza klubu), mapa (Europa · Świat · Polska), wykresy „Debiutanci z klubów
    polskich i zagranicznych” i „Nowe kluby w kadrze”. Tylko Polska. Przejrzane przez użytkownika 2026-12-28.
  - ~~**Zawodnicy**~~ — zrobione 2026-12-27 (tabela 9 punktów zaakceptowana; kronika, dokumentacja §16; wysłane 2026-12-28, 796fc2d):
    wiersz = reprezentant, kluby z dni meczów kadry — Kluby · Kraje · Zmiany · Mecze · % z zagranicy · Gole; Wg liczby
    klubów / Wg dekad (dekada debiutu); rozwinięcie — pasek ścieżki i etapy (powrót do klubu — osobny etap); wykresy
    „Zawodnicy według liczby klubów” i 100% „tylko polskie / polskie i zagraniczne / tylko zagraniczne”; szukaj — klub
    albo nazwisko. Tylko Polska. Przejrzane przez użytkownika 2026-12-28. Po uwagach testerów (wykres dekad niejasny)
    2026-12-29: „Polska czy zagranica” — Tylko z polskich klubów · Wyjechali za granicę · Wrócili z zagranicy · Tylko
    z zagranicznych klubów, przykłady nazwisk w dymku; wysłane 2026-12-29; przejrzane przez użytkownika 2026-12-29.
  - ~~**Wiek**~~ — zrobione 2026-12-27 (tabela 9 punktów zaakceptowana z trzema dodatkami; kronika, dokumentacja §16;
    wysłane 2026-12-28, 3fc363d): Polska i Rywale (własny kraj / spoza kraju); Wszystkie — Zawodnicy · Występy · Średni · Najmłodszy ·
    Najstarszy; Wg krajów; Wg lat / Wg dekad — średni wiek z klubów polskich i zagranicznych, różnica; rozwinięcie —
    zawodnicy od najmłodszego („19,3 → 24,1”); wykresy dwóch linii z Wygładź, kropek dekad i zakresów (20 klubów /
    krajów). Przejrzane przez użytkownika 2026-12-28.
  - ~~**Kartki**~~ — zrobione 2026-12-28 (tabela 9 punktów zaakceptowana: Rywale, Wg krajów i słupki 20 klubów — tak,
    widok „Bez kartki” — nie, „>1” — mecze (zmiana użytkownika 2026-12-28, najpierw zawodnicy); kronika, dokumentacja §16; wysłane 2026-12-28 razem z Debiutami, Zawodnikami
    i Wiekiem): mecze od 31 maja 1970 r.; Wszystkie —
    Zawodnicy · Występy · Żółte · Na występ · Żółta/min · Czerwone: Razem · Bezpośr. · 2. żółta; Wg krajów (Kluby zamiast
    Zawodników) / Wg lat / Wg dekad — kartki na występ z klubów polskich i zagranicznych (Rywale: własny kraj / spoza
    kraju); rozwinięcie — ukarani z ikonami kartek i „Bez kartki: N zawodników”; wykresy dwóch linii z Wygładź i poziomych
    słupków 20 klubów / krajów. Przejrzane przez użytkownika 2026-12-28.
  - Przełączniki Polskie / Zagraniczne i „>1” na każdej zakładce, gdzie wiersz to klub. Kolejność prac: Ogólne → Skład
    z Rekordami → Debiuty → Zawodnicy → Wiek → Kartki. Każdą kartę przebudować raz, w całości. Przed każdą
kartą i zakładką — tabela 9 punktów z użytkownikiem; zasady (szkielet zakładek, trzy liczby, tabela na telefonie,
rozwijane wiersze, panel filtrów) — dokumentacja, sekcje 7 i 18.

Poza kolejnością: ~~**Piłkarze → Ogólne → Przeciwnicy**~~ — zrobione 2026-12-28 (prośba użytkownika; propozycja z osobną
belką „Przeciwnicy” zaakceptowana; kronika, dokumentacja — Piłkarze; wysłane 2026-12-28): z iloma przeciwnikami
(kraj-następca jak na karcie Rywale) zawodnik grał i ilu z nich strzelił gola · strzelił gola lub asystował · pokonał,
% przeciwników; rozwinięcie — przeciwnicy z dorobkiem i bilansem; wykres 20 zawodników. Tylko Polska. Przejrzane przez użytkownika 2026-12-28.

Kolumny na telefonie pozostałych kart (propozycja z 2026-11-29 — do potwierdzenia w tabeli ustaleń):

| Karta / zakładka | Kolumny na telefonie |
|---|---|
| ~~Rywale~~ (zrobione 2026-12-28) | rywal · Mecze · kolumna zmienna (Pkt/mecz) |
| ~~Kluby~~ (zrobione 2026-12-23) | klub · Zawodnicy · Występy |
| ~~Miasta i stadiony~~ (Ogólne zrobione 2026-12-30) | miejsce · Mecze · kolumna zmienna (Pkt/mecz) / Urodzeni: Piłkarze · Występy |

Karta **Rywale** (do 2026-12-23 „Kraje”) — uwagi zebrane wcześniej:

- (2026-12-28, lista użytkownika przed przebudową) **Kartki** — z którym rywalem Polska najczęściej dostawała kartki
  i którzy rywale byli najostrzejsi przeciw Polsce; **bramki** — komu strzelaliśmy najwięcej goli, najwięcej na mecz
  itp.; statystyki mogą się dublować z innymi kartami; cała karta na nowy wygląd i mechanizmy (wzór: Piłkarze, Kluby).
  Najpierw układ zakładek do akceptacji, potem przed każdą zakładką tabela 9 punktów.
  **Układ przyjęty 2026-12-28** (decyzje użytkownika): ~~**Ogólne**~~ — zrobione 2026-12-28 (tabela 9 punktów
  zaakceptowana: % zw. jako kolumna, filtry w Pierwszym meczu jak Pożegnania; widoki Wszyscy · Wg konfederacji ·
  Pierwszy mecz, >1 / >5, wykresy i mapa; wysłane 2026-12-29, b4e5838; przejrzane przez użytkownika 2026-12-29) → ~~**Bramki**~~ — zrobione
  2026-12-29 (tabela 9 punktów zaakceptowana: czyste konta i bez gola jako liczba + %, bez +/−; najwyższe wyniki od
  strony Polski; widoki Wszyscy · Wg konfederacji · Najwyższe wyniki · Karne, wykres „Atak i obrona”, mapa; po pierwszym
  przeglądzie: w grupach sam skrót konfederacji, kolumna Rywale — także w Ogólnych, zamiast % kolumna Na mecz → Razem;
  belka „Na wykresie” przy każdym wykresie; wysłane 2026-12-29; przejrzane przez użytkownika 2026-12-30) →
  ~~**Kartki**~~ — zrobione 2026-12-29 (tabela 9 punktów zaakceptowana, wariant B: widoki Wszyscy · Wg konfederacji
  · Najwięcej kartek — po uwadze użytkownika wiersze to mecze; czerwone w kolumnach i w rozwinięciu, „bez kartki”
  w dymku; wykres „Kartki na mecz”, mapa; wysłane 2026-12-29, 20e360d;
  przejrzane przez użytkownika 2026-12-30) → ~~**Zawodnicy**~~ — zrobione 2026-12-29 (tabela 9 punktów zaakceptowana:
  w widokach zawodników wiersz = zawodnik z rywalem, na start ▼ Gole, Jedenastka rywala bez klubów, bez kolumny
  Debiutanci; widoki Wszyscy · Polacy · Zawodnicy rywali, Jedenastka Polaków i rywala; przejrzane przez użytkownika
  2026-12-30). **Karta Rywale gotowa.** Strona pojedynczego kraju `/countries/[id]` — **później**: podstrony meczów, ludzi, miast i krajów
  dostaną inny układ niż karty ze statystykami.

  **Układ karty Miasta i stadiony** (przyjęty przez użytkownika 2026-12-30: wspólne zakładki raz dla obu trybów, osobno
  tylko Urodzeni; każda zakładka przed budową — tabela 9 punktów; „dostosowanie do nowego designu i mechanizmów”):
  ~~**Ogólne**~~ — zrobione 2026-12-30 (tabela 9 punktów zaakceptowana: średnia frekwencja z Ogólnych usunięta, widok
  Pierwszy mecz, Wg miast — wszystkie miasta; karta na szkielecie Rywali / Klubów, Urodzeni przeniesione na ten sam
  szkielet bez zmian treści; dokumentacja §13; po uwagach — ikona dawnych nazw zamiast dopisku „1 dawna nazwa”, też
  w Klubach; „stary stadion” tylko w rozwinięciu; przełączniki Polskie / Zagraniczne, Pierwszy mecz bez wykresu;
  przejrzane przez użytkownika 2026-12-30 razem z mapami) → ~~**Frekwencja**~~ — zrobiona 2026-12-31 (tabela
  9 punktów zaakceptowana; oba tryby: Średnio · Rekord · Najmniej · Razem, w Stadionach Wg miast, pole „Z meczami bez
  kibiców”, wykres średniej na tle rekordu, mapa Średnio · Razem; dokumentacja §13, kronika; przejrzana przez
  użytkownika 2026-12-31) → ~~**Zawodnicy**~~ — zrobieni 2026-12-31 (tabela 9 punktów zaakceptowana; oba tryby:
  Wszyscy · Polacy · Zawodnicy rywali, pary zawodnik i miejsce; Jedenastka tylko w Stadiony → Wszyscy z belką
  „Na boisku: Polacy · Rywale” — jedenastka rywali z flagami; to samo w Rywale → Zawodnicy — „Na boisku: Polacy ·
  Rywal”, decyzja użytkownika 2026-12-31; wszystkie boiska: liczba meczów w kółku na ramieniu koszulki, przy samych
  jedynkach napis zamiast zawodników; dokumentacja §13, §14 i §26, kronika; wysłani 5f8ca02) → ~~**Urodzeni**~~ —
  zrobieni 2026-12-31 (tylko Miasta; tabela 9 punktów zaakceptowana: Wszystkie · Wg krajów · Wg województw z grupą
  „Poza dzisiejszą Polską”, Polskie / Zagraniczne wg reguły „Urodzeni w Polsce”, okres gry w wierszu miasta, dymki,
  rok urodzenia i lata w kadrze w rozwinięciu, wyszukiwarka po zawodniku, mapa miast i mapa województw; dokumentacja
  §13, kronika) — **czeka na przegląd użytkownika**.
  - **Mapa miast** (decyzje 2026-12-30): kropki miast (pole ∝ wartości, duże pod małymi), ujęcia Europa · Świat ·
    Polska jak w Klubach, na start Europa; Ogólne → Wszystkie — „Na mapie” Mecze (Stadiony — od 2026-12-30 osobna
    mapa trybu Stadiony). Kroki: migracja 106 (`tbl_Cities.latitude` / `longitude` / `wikidata_id`) — ~~nałożona~~
    2026-12-30 → ~~skrypt z Wikidata~~ 2026-12-30 (446 miast meczów i urodzenia reprezentantów; wątpliwe
    rozstrzygnięte według artykułów o piłkarzach i stadionów) → migracja 107 z wypełnieniem (446 miast; Walentynowo
    — kujawsko-pomorskie) — ~~nałożona~~
    2026-12-30 → katalog meczów i miejsca urodzenia ze współrzędnymi (migracja 108, katalog format 8, urodzenia
    format 3) — ~~nałożona~~ 2026-12-30 → ~~mapa~~ — zrobiona 2026-12-30 (`KvCityDotMap`, Ogólne → Wszystkie;
    jeden kolor kropek, kliknięcie — szczegóły pod mapą; w Miastach — stadiony, mecze, „Strona miasta →”; po uwadze
    użytkownika miara „Stadiony” przeniesiona do trybu Stadiony jako mapa stadionów — kropka w punkcie miasta, pole wg
    meczów, szczegóły: mecze, „Mecze na stadionie →”, „Strona miasta →”; obie mapy przejrzane 2026-12-30, wysłane
    be94005). Ta sama mapa — ~~Frekwencja~~ (2026-12-31, Średnio · Razem), ~~Urodzeni~~ (2026-12-31, Piłkarze · Występy · Gole,
    na start Polska; do tego mapa województw).
  - ~~**Automatyczne współrzędne**~~ — zrobione 2026-12-30 (prośba użytkownika; kronika, dokumentacja §13; bez
    migracji; admin przejrzany przez użytkownika 2026-12-31): przy zapisie
    nowego miasta w adminie (formularz Miasta, okienka „Nowe miasto” w meczu, klubie, osobie i imporcie) — Wikidata po
    linku z sekcji [MIASTA] pliku importu, inaczej po nazwie i kraju (zapis tylko przy jednym trafieniu, inaczej
    komunikat; trafienie z artykułu, gdy w kraju są inne miejsca o tej nazwie — zapis z ostrzeżeniem); strona miasta —
    pola Szerokość · Długość · Wikidata i przycisk „Pobierz z Wikidata”; Kontrole → „Współrzędne miast”: miasta meczów
    i (dopisek użytkownika) miasta urodzenia reprezentantów Polski bez współrzędnych.

- (2026-11-30, ustalenia panelu filtrów) Sekcja „Rywal” na karcie Rywale — wyszarzona z dymkiem (kraj wybiera sama
  karta), nie schowana.
- ~~(2026-12-08) Z Trenerów rywali usunięta zakładka Karne i ET (po kilka serii i dogrywek na trenera) — przy przebudowie
  karty Rywale dodać tam serie rzutów karnych, dogrywki i karne w meczu (rywala i Polski) według reprezentacji.~~ —
  zrobione 2026-12-29 w Rywale → Bramki → Karne (karne w meczu Polski i rywala, dogrywki, serie wygrane / przegrane).
- ~~(2026-12-10, przy mapie Meczów)~~ — zrobione 2026-12-28 w Rywale → Ogólne → Mapa (kafelki U siebie / Na wyjeździe /
  Na neutralnym). Podział: Mecze — „gdzie” (kraj rozegrania), Rywale — „z kim”. Mapa karty Rywale według
  rywala (bilans z krajem niezależnie od miejsca meczu), a w szczegółach kraju podział u siebie / na wyjeździe / na
  neutralnym (np. „z Niemcami: u siebie 6-3-2, na wyjeździe 2-4-7”). 2026-12-14 (uwaga testerów): mapa „z kim” jest już
  też w Meczach → Wszystkie → Mapa („Na mapie” Rywale · Miejsca meczów) — w Rywalach może być pełniejsza (bilans na
  mapie, podział u siebie / na wyjeździe).
- (2026-12-14, decyzja użytkownika po uwagach testerów) **Animacja „kolejni rywale Polski”** — w miejsce usuniętej
  z Meczów statycznej mapy „Pierwszy mecz” (rok pierwszego meczu w kolorach epok — testerzy uznali ją za nieintuicyjną).
  Mapa rywali zapełnia się rok po roku (rok pierwszego meczu z danym krajem; dawne państwa u następców jak w karcie
  Rywale), nowi rywale danego roku — z obwódką; przycisk odtwarzania i suwak roku, podpis roku i licznik rywali; przy
  „ograniczonym ruchu” (prefers-reduced-motion) — sam suwak. Robić po uzupełnieniu meczów 1922–1986 (dziś przed 1980
  jest jeden mecz — animacja do 1980 byłaby pusta).

- ~~(2026-12-21, decyzja użytkownika) **Jedenastka** (forma „Jedenastka”, dokumentacja §26) — przy przebudowie Rywali
  (Polacy przeciw rywalowi) i Kluby (zawodnicy klubu w kadrze); dziś jest w Meczach i Trenerach.~~ — zrobione: Kluby
  2026-12-27, Rywale → Zawodnicy 2026-12-29 (Polacy przeciw rywalowi i jedenastka rywala).

Sędziowie — otwarty pomysł: powiązanie sędziów z trenerami / piłkarzami (nieuzgodnione).

### 1b. Mecze — zakładka Wiek (Gole, Kartki i Skład zrobione; ustalenia 2026-12-09; szczegóły każdej — tabela 9 punktów)

Zasada: wiersz = mecz (albo okres, który sumuje mecze); rekordy meczów i trendy w czasie — osoby, rywale i miejsca
mają własne karty. **Turnieje (edycje MŚ / ME, eliminacje) — nie tutaj, będą gdzie indziej**; **Serie — osobna karta**.
Decyzje użytkownika 2026-12-09.

- ~~**Gole**~~ (2026-12-16, kronika; strzelcy w wierszu — tak), ~~**Kartki**~~ (2026-12-16, kronika; od 1970; sędzia
  — w rozwinięciu, bo kolumna nie zmieściła się w szerokości karty), ~~**Skład**~~ (2026-12-22, kronika; zmiany,
  rotacja składu, debiutanci, formacje — uwagi testerów; migracja 100; potem doświadczenie składu i zmiana bramkarza,
  doświadczenie w Wszystkie zamiast formacji, widok Wg doświadczenia, wykres doświadczenia 1. składu i zmienników,
  średnia krocząca, przedziały w dekadach, Wygładź — wysłane 2026-12-23, 0b80fc6). Wiersz meczu wszędzie: druga
  linijka nr · rozgrywki · miasto (bez trenera i stadionu); rozwinięcie ustalane osobno dla każdej zakładki.
- **Skład — rotacja w turniejach** (pytanie użytkownika 2026-12-22; etap 2 — po zakończeniu doświadczenia, użytkownik
  prosi o przypomnienie): przy filtrze Etap „Turniej”
  pierwszy mecz turnieju porównuje się z ostatnim meczem poprzedniego turnieju (lata wcześniej). Propozycja — granica
  edycji jak granica kadencji u Trenerów: pierwszy mecz turnieju / cyklu eliminacji / edycji LN bez porównania („–”
  z dymkiem), nie 0; bez filtrów i przy „O stawkę” łańcuch bez zmian. To samo u Trenerów. Liczby — kronika 2026-12-22.
  **Ustalone 2026-12-22:** dwa tryby — mecz po meczu (domyślnie, poprzedni mecz w ogóle) i pole „Rotacja w edycji”
  na pasku Pokaż (granica: edycja + faza; towarzyskie i IO — z poprzednim meczem); filtry tylko ukrywają wiersze
  (stary łańcuch po filtrach znika); oznaczenie w kafelku, tytule wykresu i dymkach. Edycje w bazie — ~~migracja
  101~~ (nałożona, kronika), nazwy — lib/public/matches/editions.ts. ~~Format 6 katalogu, tryby w Składzie i u Trenerów,
  edycja w drugiej linijce wiersza meczu, doświadczenie wszędzie na zawodnika~~ (2026-12-22, kronika; §27, §12, §29).
  Na później: pole „Edycja” w formularzu admina (tylko gdy trafi się wyjątek od reguły); edycja na stronie meczu
  (stare funkcje lib/db — dziś znaczki „Mistrzostwa Europy” i „Faza grupowa”, bez roku edycji).
- ~~**Wygładź na pozostałych kartach**~~ (2026-12-22, decyzja użytkownika „do wszystkich wykresów, w których ma to
  zastosowanie”; zasady — copilot-instructions §28, kronika). Otwarte: średnia krocząca (`movingAverageByX`) na innych
  kartach — tam, gdzie wynik zależy od liczby bez sztywnych przedziałów. Decyzja użytkownika 2026-12-23: tak, pod
  nazwami mówiącymi, co wykres pokazuje; gdy wykres pokazuje tę samą zależność w innej formie — przełącznik na wykresie
  zamiast osobnego wykresu. ~~Zrobione 2026-12-23~~: przyciski **Słupki / Linia** (płynna linia zamiast słupków; najpierw
  jako pole „Wygładź”, po uwadze użytkownika, że pole robi wtedy dwie różne operacje — osobne przyciski, oś wspólna
  dla obu form) przy Punktach na mecz w Skład → Wg doświadczenia i Wiek → Wg wieku (zamiast osobnych „Średnia punktów
  — wygładzona”) oraz przy Punktach a różnicy wieku (Polska a rywale); z nowych wykresów — tylko ~~Piłkarze → Wiek →
  Gole na mecz według wieku~~ (decyzja użytkownika 2026-12-23 — Trenerzy → pkt a wiek trenera nie). Kronika, §28, §18.
  Wysłane 2026-12-23 (0b80fc6).
- ~~**Skład → Zmiennicy**~~ (2026-12-22, zamiast Wg minut; kronika, §27). Decyzje użytkownika 2026-12-22: kolumn
  „Gole zmienników” / „Pkt z ich goli” w Wg lat / dekad / rozgrywek — nie robić; zrobione: ~~„nos do zmian” u Trenerów~~
  (Zawodnicy → Zmiennicy, §12), ~~oś meczu w rozwinięciu~~ i ~~mapa „Kiedy Polska zmienia”~~ (§27), ~~czerwone kartki
  i niewykorzystane karne na osi meczu~~ (2026-12-23, kronika, §27), ~~wykres u Trenerów → Zmiennicy~~ (2026-12-23:
  % goli zmienników i Punkty z ich goli; kronika, §18 — wysłane 2026-12-23, 0b80fc6).
- **Wiek** — osobna zakładka (decyzja użytkownika 2026-12-22: jak Wiek u Piłkarzy, Trenerów, Sędziów — spójność z resztą).
  ~~Wszystkie, Rekordy, Wg lat, Wg dekad~~ (2026-12-22), ~~Wg wieku — Punkty na mecz, Wyniki Z/R/P, Średnia punktów —
  wygładzona, mapy Wiek a dekada i Wiek a doświadczenie~~ (2026-12-23; kronika, §30 — wysłane 2026-12-23, 3ac2b72).
  ~~Polska a rywale — lista meczów z wiekiem obu jedenastek i różnicą, wykresy wg lat / dekad i według różnicy wieku,
  4 rekordy rywala~~ (2026-12-23, migracja 102; kronika, §30 — wysłane 2026-12-23, 3ac2b72).
  ~~Mapa „wiek × doświadczenie”~~ (makieta użytkownika 2026-12-22) — zrobiona 2026-12-23 jako Wg wieku → Wiek
  a doświadczenie: Pkt/mecz i liczba meczów w polu, % zwycięstw w dymku; przedziały wieku po roku, doświadczenie jak
  w Składzie (co 10 występów na zawodnika). Przegląd użytkownika 2026-12-23: „na razie jest ok, może kiedyś będą uwagi”.
- Dane: zbiór „podsumowanie meczu” (`match-summary`, migracje 093–096 — gole po kolei ze strzelcami i asystami,
  niewykorzystane karne, wynik do przerwy; od 095 kartki zawodników, zmiany bez nazwisk, wyjściowe składy, sędzia;
  od 096 wejście ukaranego zmiennika i zejście wchodzącego; od 100 — format 5 — 1. skład Polski z pozycjami i kapitanem,
  kto wszedł i kto zszedł w zmianach Polski; od 102 — format 6 — średni wiek 1. składu rywala) rośnie razem
  z zakładkami. Format 5: ok. 114 KB br (było 94). Daty urodzenia Polaków (Wiek) — ze zbioru piłkarzy.
- ~~**Telefon 320 px — wiersz meczu bez nazwy**~~ (decyzja użytkownika 2026-12-23: krótsza data; zrobione 2026-12-23 —
  poniżej 340 px „15.10.23”, węższa kolumna daty i odstęp 4 px; przy 320 px na skrót rywala ok. 30 px; kronika, §18).
- ~~**Znaczniki turniejów pod osią lat**~~ (decyzja użytkownika 2026-12-23 „tak”; zrobione 2026-12-23 — ▲ przy latach
  turniejów finałowych MŚ, ME i turniejów olimpijskich, wszystkie wykresy Wg lat w Meczach i Debiuty u Piłkarzy; kronika,
  §31 — wysłane 2026-12-23, 0b80fc6).
- Przy okazji (drobniejsze): Frekwencja — % zapełnienia stadionu **nie będzie** (decyzja użytkownika 2026-12-23:
  pojemności stadionów w bazie w ogóle nie będzie); porządek w nazwach stadionów (najdłuższa: 65 znaków — dlatego nie
  ma ich w drugiej linijce wiersza meczu) — razem z punktem 1d.

### 1d. Stadiony — porządek, migracja i nazwy historyczne (decyzja użytkownika 2026-12-20; **po zakończeniu karty Mecze**)

Zasada dziś (2026-12-20): jeden obiekt = jeden wpis pod nazwą najnowszą; stadion rozebrany i zbudowany od nowa w tym
samym miejscu = osobny wpis (Népstadion i Puskás Ferenc Stadion to jeden obiekt, Puskás Aréna — drugi; Råsunda
i Strawberry Arena, Lansdowne Road i Aviva Stadium — osobne). Miasto meczu = miasto stadionu (Solna, nie Sztokholm).
Poprawione 2026-12-20 (SQL w rozmowie, bez migracji): Budapeszt (mecze 1977–2003 z Puskás Areny na Puskas Ferenc
Stadion), Solna (mecz 2003 na Råsundę, „Solna” → Strawberry Arena), Heysel scalony ze Stadionem Króla Baudouina I,
duplikaty miast (São Paulo, Valletta, Widyń i inne) i klubu Sao Paulo FC.

- **Migracja: nazwy historyczne stadionów** — okresy nazw jak u klubów (`tbl_Club_Name_Periods`, migracja 071); mecz
  pokazuje nazwę z dnia meczu. Pierwsze przypadki: Népstadion (1953–2002) / Puskás Ferenc Stadion (2002–2016);
  Heysel (do 1995) / Stadion Króla Baudouina I.
- **Stary i nowy obiekt pod tą samą nazwą — nie rozdzielamy** (decyzja użytkownika 2026-12-20; część organizacji
  liczy np. mecze na starym i nowym Wembley łącznie): Wembley, Estadio da Luz, Stadion Lokomotiw zostają jednym
  wpisem. Do rozważenia przy migracji: w okresach informacja, który to obiekt (strona meczu: „stary Wembley”), bez
  dzielenia statystyk. Przy okazji przejrzeć stadiony z jednym meczem.
- **Nazwy do zmiany** (ten sam obiekt, nazwa nieaktualna): Stadio San Paolo → Stadio Diego Armando Maradona (2020),
  Millennium Stadium → Principality Stadium (2016), Stadio Comunale (Turyn) → Stadio Olimpico Grande Torino; Morumbi —
  nazwa sponsorska „MorumBIS” od 2024 (umowa na 3 lata — sprawdzić, czy przedłużona). Razem z punktem z 1b: długie
  nazwy (najdłuższa 65 znaków).
- **Mecze bez stadionu** (stan 2026-12-20): wśród VERIFIED tylko Rosja – Polska 2022 (walkower — w porządku). Mecze
  PARTIAL to szkice z importu (zapisuje tylko miasto) — przy przeglądach pomijać, stadion dochodzi przy wprowadzaniu.
- **Stan 2026-12-23**: ~~etap A~~ (7 nazw — SQL wykonany przez użytkownika); ~~etap B i C~~ — migracja 103 nałożona
  i sprawdzona (baza; Edge na kopii danych z próbnymi okresami); ~~etap D~~ (10 zmian nazw, 19 krótkich, 28 okresów,
  Red Bull Arena połączona z Zentralstadion Leipzig; lista ze źródłami — kronika) — wykonany przez użytkownika
  i sprawdzony w Edge. Po uwagach: dopisek „· 1 dawna nazwa” / „· stary stadion” zamiast „w tym …” (Stadiony i Kluby)
  i części jak w Krajach w karcie Stadiony — zrobione. ~~Bydgoszcz~~ — okres „Bydgoski Stadion Miejski” usunięty
  (SQL wykonany przez użytkownika 2026-12-23). Wysłane 2026-12-23 (4bf41b7, razem z kartkami
  w Okrągłych liczbach). ~~Przegląd w adminie~~ — zrobiony przez użytkownika 2026-12-28 (strona stadionu — Krótka nazwa i Dawne
  nazwy; Kontrole → Stadiony) — panel wymaga logowania, Edge go nie sprawdzi. Decyzje 2026-12-23 przy D: Heysel = ten sam stadion ze zmianą nazwy; karta Stadiony — krótka nazwa także
  na komputerze. Lubin wyjaśniony: „Stadion GOS-u” to stary obiekt (1985–2008), zbudowany od podstaw na nowo — dwa
  wpisy zostają.
- **Szkic planu 2026-12-23** (w rozmowie: A porządek w danych → B migracja okresów nazw jak 071, katalog format 7 →
  C admin, import, strona meczu, karty → D wpisanie okresów ze źródłami → E dokumentacja). Stan: 245 stadionów, każdy
  z miastem, miasto meczu zawsze = miasto stadionu; w nazwach 38 ponad 25 znaków. Decyzje użytkownika 2026-12-23:
  - Poznań: Stadion im. 22 lipca i Stadion Miejski to **różne obiekty** — nie scalać.
  - **Bez nazw sponsorskich** — nazwa ogólna (Stadion Narodowy, nie PGE Narodowy); sponsorskie nie trafiają też do okresów.
    Millennium Stadium i Morumbi zostają (Principality i MorumBIS to sponsorzy).
  - **Pojemności nie będzie** w ogóle (także w migracji).
  - **Kontrola w adminie → Kontrole**: mecz w innym mieście niż jego stadion, stadion bez meczów — tak.
  - Red Bull Arena i Allianz Arena (bez meczów) to stadiony domowe klubów RB Lipsk i Bayern w adminie — nie są śmieciem.
  - **Odbudowa** (decyzja 2026-12-23): przebudowa etapami, na stadionie cały czas grano = jeden obiekt (+ okres nazwy,
    gdy zmieniła się nazwa: Legia — Stadion Wojska Polskiego, Stadion Reymana — Stadion Wisły; do potwierdzenia
    w źródłach); wyburzenie i budowa od nowa = osobny wpis (Lubin zostaje dwoma wpisami), chyba że ta sama nazwa (Wembley).
  - **Nazwy sponsorskie** (decyzja 2026-12-23): nazwa bez sponsora, jeśli obiekt kiedyś taką miał (Westfalenstadion,
    Waldstadion, Arena AufSchalke, Nationalarenan); nazwa firmy zostaje, gdy innej nigdy nie było (Allianz Arena,
    Volkswagen Arena, Philips Stadion). A. Le Coq Arena — sponsor od 2002, w etapie D → Lillekula staadion. SQL etapu A (te 4 + Belgrad „Stadion Rajko
    Mitic” + dwa apostrofy) — w rozmowie 2026-12-23.
  - **Krótkie nazwy** (decyzja 2026-12-23): pole przy stadionie i przy każdym okresie nazwy; obowiązkowe przy nazwach
    ponad 30 znaków (dziś 20); stara nazwa bez krótkiej — jej pełna nazwa, nigdy dzisiejsza krótka; krótka w tabeli
    na telefonie, wykresach, filtrach, pełna — strona meczu i stadionu, dymki, wyszukiwarka.
  - ~~Kandydaci na okresy~~ (opracowani w etapie D): Crvena zvezda (do 2014), Łużniki (Centralny Stadion im. Lenina),
    Hidegkuti (1921 — stadion MTK), GIEKSA Arena (Stadion GKS Bełchatów), Płock (przed imieniem Górskiego), Reymana,
    Krzyszkowiak, Legia, Népstadion, Heysel, San Paolo, Comunale.

### 1a. Trenerzy — wykresy (propozycja 2026-12-02, do tabeli ustaleń przed wdrożeniem)

Ogólne, Chronologia i Bramki — słupki zrobione 2026-12-07 (Mecze i Pkt/mecz w Ogólnych, długość w Chronologii;
„Atak i obrona” zastąpiony słupkami w dwie strony). Uwaga (2026-12-07): wykres punktowy w Ogólnych (kropka =
trener) testerzy odrzucili — wolą proste porównania; przed wykresem punktowym Zawodników zapytać, czy w ogóle.

- **Ten sam wykres punktowy**: Zawodnicy — Rotacja składu a Pkt/mecz (czy stabilny skład idzie w parze z wynikami).
- **Mapa** — nie mapa Polski (23 trenerów, część urodzona za granicą — województwa po 0–1). Później, razem z mapą
  świata z karty Rywale: Trenerzy → Rywale → skąd pochodzą trenerzy rywali / bilans Polski przeciw trenerom z danego kraju.
- **„Wyścig”** (animowany ranking Meczów / Zwycięstw rok po roku) — dodatek, na końcu.

### 2. Szerokości pośrednie (tablet, wąskie okno, laptop z panelem filtrów)

Dziś trzy układy: poniżej 768 px telefon; 768–1023 px tabela komputerowa bez panelu filtrów (przy ok. 768–850 px
przewija się w bok); od 1024 px z panelem filtrów (przy ok. 1024–1130 px znowu przewija się w bok). Propozycja
(2026-12-01): o wyglądzie tabeli decyduje miejsce samej tabeli, nie szerokość ekranu (CSS container queries — mapa
już ich używa) — gdy wersja komputerowa się nie mieści, tabela sama przechodzi w zwartą. Najlepiej na Piłkarzach,
potem przy przebudowie kolejnych kart.

## Później

- **Formy prezentacji** (mechanizm i wzór: Piłkarze, sekcja 18): mapa świata w Rywalach — razem z przebudową Rywali
  (strony Polska i Statystyki usunięte 2026-12-14; ich mapy są w Piłkarzach i Meczach); animacja „wyścig” rankingu
  występów / goli;
  mniejsze: średni wiek wyjściowej jedenastki w czasie, wykres punktowy debiutantów (Wszyscy: data × wiek; kartki na
  mecz w latach i gole wg minut — zrobione 2026-12-16 w Meczach → Kartki / Gole); inne karty — np. frekwencja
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
- **Kolejne zakładki** na kartach, które mają jedną (Rywale, Kluby).
- **Mniejsze zbiory danych i osobne wersje dla grup** (mecze / osoby / geografia / kluby; dokumentacja: Roadmapa).
  Użytkownik 2026-12-09: wczytywanie już trochę trwa — nowe statystyki mogą mieć własne zbiory („jeśli coś potrzebne,
  dorobić zbiór”), a przy okazji dzielić duże na mniejsze. Pomiar zrobiony 2026-12-15 (kronika); pierwszy nowy —
  „podsumowanie meczu” dla zakładek Meczów (punkt 1b). Kandydaci do podziału: osoby w `players-rivals` (526 KB
  surowe; cały zbiór 279 KB br) i `search-index` (405 KB br, wczytywany przy otwarciu wyszukiwarki — na słabym 4G
  ok. 2,5 s). Przy ok. 880 meczach Okrągłe liczby → Rywale na słabym 4G ok. 6 s (dziś 4,9 s).
- **Rozgrzewanie zbiorów po zmianach w adminie** — odłożone do publicznego startu / większego ruchu (decyzja
  użytkownika 2026-12-15). Dziś zbiór przelicza pierwszy odwiedzający po zmianie (po 092: piłkarze ok. 4 s, sędziowie
  3 s, kluby 2 s; potem CDN 0,1–0,3 s). Przeliczanie po każdym zapisie wyłączone 2026-11-28 — wyczerpywało budżet
  operacji dyskowych bazy (`publicDataChanged`). Pomysł: pasek stanu panelu admina (`AdminStatusBar`, każda strona
  admina) sprawdza `/api/public/cache-version`; gdy wersja nie zmienia się przez kilka minut — pobiera zbiory w nowej
  wersji po kolei (jedno ciężkie zapytanie naraz). Do ustalenia: które zbiory, ile czekać.
- **Karta „Serie”** (decyzja użytkownika 2026-12-09: osobna karta w menu — miejsce po zdjęciu „Polska” i „Statystyki”
  z górnej belki; na razie bez serii w Meczach, Piłkarzach i Trenerach). Od 2026-12-14 w menu (grupa Ciekawostki) —
  `/streaks`, na razie pusta strona z tytułem. **Kolejność: po kartach Mecze, Kluby, Rywale, Miasta i stadiony**
  (decyzja użytkownika 2026-12-15). Zakładki Polska · Piłkarze · Trenerzy, jeden
  mechanizm liczenia; wiersz = seria (od–do, długość, „trwa nadal”), rozwinięcie — mecze serii; filtry meczów działają
  (np. bez porażki u siebie w meczach o stawkę). Rodzaje: Polska — zwycięstwa, bez porażki, porażki, bez zwycięstwa,
  bez straconego gola, z golem, bez gola; Piłkarze — mecze z golem, występy, w 1. składzie, z opaską, bez porażki
  z nim na boisku; Trenerzy — zwycięstwa / bez porażki w kadencji. Do ustalenia: „z rzędu” u piłkarza — kolejne mecze
  kadry (opuszczony przerywa) czy kolejne jego występy. Odsyłacze z innych kart (pomysł użytkownika): np. Trenerzy —
  kolumna „najdłuższa seria bez porażki”, Piłkarze — „gole w kolejnych meczach”, z odnośnikiem do karty Serie.
  **Kluby — mecze z rzędu z zawodnikiem klubu** (decyzja użytkownika 2026-12-27 — nie w Kluby → Skład): Górnik Zabrze
  76 (1984–1990), Widzew 48, Napoli 47 (2016–2021), Legia 45; potem na karcie Kluby w rozwinięciu klubu odnośnik, np.
  „Najdłuższa seria: 76 meczów →”.
  Wykres: „pasek formy” (mecz = kwadracik Z / R / P na osi czasu, serie zaznaczone).
  **Układ przyjęty przez użytkownika 2027-01-01** (jego lista przykładów i moja propozycja; każda zakładka przed
  budową — tabela 9 punktów; kolejność: Drużynowe → Wyniki, Gole, Kartki, Skład, na końcu Ogólne, potem Indywidualne):
  - Przełącznik trybu **Drużynowe · Indywidualne**; bez trybu Rywale — serie z rywalem od strony Polski (widok
    „Z rywalami”). Serie jednej osoby / miejsca — na podstronach (później); na karcie osoba = jeden wiersz (jej
    najdłuższa seria).
  - Drużynowe: Ogólne (przegląd: rodzaj serii — rekord, teraz, miejsce) · Wyniki (Zwycięstwa · Bez porażki · Remisy ·
    Bez zwycięstwa · Porażki; Pokaż: Wszystkie · Z rywalami · Na stadionach) · Gole (Z golem · Bez gola · Bez
    straconego · Ze straconym; też w minutach — bez straconego / bez strzelonego gola) · Kartki (od 1970: z kartką Polski
    — „żółte kartki ogólnie” = drużyna, bez kartki) · Skład (Kluby, Kraje klubów, Miasta urodzenia, z debiutantem / bez).
    Wiersz **„Teraz”** nad tabelą — obecna seria i miejsce w historii, zawsze widoczny (brak — „ostatnie zwycięstwo …”).
  - Indywidualne: Ogólne · Występy (Mecze · 1. skład · Z ławki · Pełne mecze · Z opaską) · Gole (z golem, z asystą,
    gol lub asysta) · Bramkarze (w bramce, czyste konta, minuty bez puszczonego gola) · Wyniki z nim na boisku ·
    Kartki (z żółtą, bez kartki) · Trenerzy. Pole **„Trwające”** (seria nieprzerwana do ostatniego meczu, z miejscem
    w historii) zamiast / obok „Aktywni” — do potwierdzenia przy tabeli 9 punktów.
  - „Z rzędu” u zawodnika: obecność (występy, 1. skład, z ławki, w bramce, opaska) — kolejne mecze reprezentacji
    (opuszczony przerywa); wyczyn (gol, asysta, kartka, czyste konto, wynik z nim) — kolejne jego występy.
  - Filtry wyznaczają ciąg meczów (u siebie = kolejne mecze u siebie, Rywal, Rozgrywki); Okres tylko zawęża listę,
    nie tnie serii. Seria = co najmniej 2 mecze; ex aequo (sekcja 22). Pominięte: karne z rzędu (rekordy 2–3), serie
    zawodników rywali (rekord 3).
  - ~~**Drużynowe → Wyniki**~~ — zrobione 2027-01-01 (tabela 9 punktów zaakceptowana: Wszystkie · Z rywalami · Na
    stadionach, belka „Seria”, wiersz „Teraz”, kolumna „Przerwał”; dokumentacja §33, kronika);
    ~~wykres „pasek formy”~~ — zrobiony 2027-01-01 (rok pod rokiem, serie z tabeli wyróżnione,
    kliknięcie — tabela z serią); ~~„Oś czasu”~~ — druga forma wykresu, zrobiona 2027-01-01 (najdłuższe do 10 bez
    dzielenia równych) — przejrzane, wysłane 2027-01-01 (f95154f).
  - ~~**Drużynowe → Gole**~~ — zrobione 2027-01-01 (tabela 9 punktów zaakceptowana: Z golem · Bez gola · Minuty bez
    gola · Bez straconego · Ze straconym · Minuty bez straconego; minuty od gola do gola, od 90 minut, Przerwał —
    strzelec i minuta; Pasek formy i Oś czasu, w minutach tylko Oś czasu; pasek formy w Golach — kolor warunku pary
    zamiast Z-R-P; dymek serii przypięty do serii; dokumentacja §33, kronika) — przejrzane przez użytkownika
    i wysłane 2027-01-01 (39abd4f).
  - ~~**Drużynowe → Kartki**~~ — zrobione 2027-01-01 (tabela 9 punktów zaakceptowana: Z kartką · Bez kartki · Bez
    czerwonej, od 1970, kolumna Kartki Polska : rywale, Przerwał — ukarany zawodnik; pasek formy w kolorach kartek;
    dokumentacja §33, kronika). Tego samego dnia w Golach dodane **2+ gole** (prośba użytkownika, zaraz za Z golem),
    serie minut przeniesione do widoku Pokaż **W minutach**, Bez czerwonej tylko w Wszystkich Kartek i widok Pokaż
    **Gole z rzędu** w Golach (tabela 9 punktów zaakceptowana: Strzelone · Stracone, gole jednej drużyny bez gola
    drugiej przez kolejne mecze; rekord 12 i 9) — przejrzane przez użytkownika i wysłane 2027-01-02 (09c9a16).
  - ~~**Drużynowe → Skład**~~ — zrobione 2027-01-02 (tabela 9 punktów zaakceptowana: Wszystkie — Z debiutantem · Bez
    debiutanta · Z polskim klubem · Z zagranicznym klubem · Tylko polskie kluby · Tylko zagraniczne kluby; Kluby · Kraje
    klubów · Miasta urodzenia — seria obecności w całym ciągu, Polskie · Zagraniczne; dokumentacja §33, kronika).
    Decyzje użytkownika 2027-01-02: liczy się zawodnik, który **zagrał** w meczu (sama kadra meczowa nie wystarczy);
    klub — **z dnia meczu**, nie cała historia zawodnika; Z polskim klubem mimo powtórki z Krajami klubów; nazwa klubu
    obecna, rozwinięcie z odnośnikiem do karty Kluby; przyciski „Tylko polskie” / „Tylko zagraniczne” (krótko). **Czeka na przegląd użytkownika**, potem commit → Ogólne.
  - Ogólne (później): wykres „dobre i złe okresy” — jedna oś lat, w górę serie bez porażki (zielone), w dół bez
    zwycięstwa (czerwone); propozycja przyjęta 2027-01-01 jako pomysł na zakładkę Ogólne.
- **Piłkarze — pary i grupy zawodników: kto grał razem** (pomysł użytkownika 2026-12-17; decyzja użytkownika
  2026-12-23: **po zakończeniu wszystkich kart**, także Serie — wcześniej „po karcie Mecze”). Przed robotą — ustalenia
  z użytkownikiem (pytania niżej). Gole par (z podania partnera, mecze razem na boisku, % goli Polski) są już w Gole →
  Duety → Razem (2026-12-17); tu zostaje bilans par i grup. Czas na boisku — `pitchSpell`
  (`lib/public/players/duets.ts`). Analiza (2026-12-17, 525 meczów): par zawodników, którzy zagrali razem, jest ok.
  12,5 tys. (liczenie w przeglądarce 30–75 ms); grup 3+ — eksplozja kombinacji (listy trójek i czwórek tylko od progu
  wspólnych meczów, nazwiska nie mieszczą się na telefonie). Przykłady: Lewandowski + Zieliński — 91 meczów, 44-19-28,
  1,66 pkt/mecz, gole 164:119, 27 czystych kont; Glik + Lewandowski + Krychowiak — 71 meczów, 37-17-17, 1,80 pkt/mecz.
  - **Pary** — widok w Piłkarze → Ogólne (robocza nazwa „Razem”): para w wierszu, Mecze, Z / R / P, Pkt/mecz, gole
    zdobyte / stracone, średnie, czyste konta. Do ustalenia: nazwa; gole z całego meczu czy tylko „obaj na boisku”.
  - **Grupy 3+** — propozycja: filtr „Skład” na karcie Mecze (wybrani zawodnicy grali w meczu → zwykłe liczby karty);
    dane piłkarzy wczytywane na Meczach dopiero po użyciu filtra. Do decyzji: filtr, podbelka z listą trójek / czwórek
    od progu wspólnych meczów, czy oba.
- ~~**Okrągłe liczby → Kluby**~~ — zrobione 2026-12-29 (Kluby z Polskie / Zagraniczne · Kraje klubów · Z zagranicy ·
  Gole z zagranicy; wysłane 2026-12-29, 1d75ee6; przejrzane przez użytkownika 2026-12-29).
- **Podstrony — własny układ** (później; decyzja użytkownika 2026-12-28): strony meczu, osoby, miasta, kraju i klubu
  dostaną inny układ niż karty ze statystykami.
  - **Strona klubu (`/clubs/[id]`) — liczby jednego klubu** (decyzja użytkownika 2026-12-29; **przypomnieć przy
    budowie strony klubu**): np. Legia — 1., 100., 500. występ, 1., 50. gol, N-ty debiutant jako gracz klubu, 100. mecz
    z zawodnikiem klubu. Tylko na stronie klubu — bez filtra „Klub” na karcie Okrągłe liczby (klub to cecha zawodnika,
    nie meczu: przy każdej mierze osobna definicja, przy 11 z 17 miar bez sensu) i bez liczb w rozwinięciu wiersza
    na karcie Kluby. Przed budową tabela 9 punktów.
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

- **Zrzut bazy co tydzień** (hasło „zrób zrzut”). Ostatni: 2026-12-21, następny ok. 2027-01-04 (decyzja użytkownika 2026-12-28: w tym tygodniu bez zrzutu).
  Kopie poza repozytorium: `C:\Vasco\Life\Kadra\backups`.
- **Rozmiar zbiorów** przy dopisywaniu meczów: ostrzeżenia `[public-data]` w logu serwera (1,5 MB / 3,5 MB).
- **Panel admina → Kontrole → Aktywność piłkarzy** (od 2026-12-21, migracja 099) — od czasu do czasu przejrzeć obie
  listy (znacznik „Aktywna osoba” = jeszcze gra w piłkę; od niego zależą Pożegnania i filtr Status „Tylko aktywni”).
  Stan 2026-12-21 (progi 45 / 35): aktywni do sprawdzenia — Cabaj (46 lat), Luis Enrique i Petrosyan (trenerzy),
  Fortounis, Grigalawa, Shane Ferguson (bez daty urodzenia; Ferguson — całe imię i nazwisko w polu imienia);
  nieaktywni do sprawdzenia — 25 osób, wszystkie z 1991 r. (z Polaków Teodorczyk). Granica w danych: wśród urodzonych
  do 1991 r. są aktywni i nieaktywni (1991: 105 / 27), od 1992 r. wszyscy żyjący aktywni (1098 osób, 0 nieaktywnych).
  Decyzja użytkownika 2026-12-21: tak jest w porządku — kontrola ma wyłapywać błędy przy wprowadzaniu danych, bez listy
  „aktywni, a dawno bez meczu”.
- **Historia miast przy imporcie starszych meczów** (zasady — copilot-instructions sekcja 19): nowe miasto w kraju
  powstałym z rozpadu albo na dawnych ziemiach niemieckich — od razu z historią. Do sprawdzenia, gdy pojawi się ktoś
  urodzony tam przed 1945 / 1939 (dziś nic nie zmieniają — urodzeni później): Stanica i Żernica (gm. Pilchowice —
  po 1922 r. Niemcy czy Polska?), Myrolubiwka (historia „Polska do 1939”, a wieś pewnie leżała w ZSRR — który obwód?).

## Odłożone (bez nowej decyzji nie robić)

- Mecze: grupowanie „Wg trenera”, kolumna „Debiutanci”.
- Trenerzy: „Rozpiętość” dla trenerów Polski, widok „Wszystkie mecze”, filtr „Status”.
