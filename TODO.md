# Lista do zrobienia

Jedno miejsce na zadania na później. Po zrobieniu: usunąć punkt stąd i dopisać wpis do kroniki
w [PUBLIC_PERFORMANCE_PLAN.md](PUBLIC_PERFORMANCE_PLAN.md). Zasady techniczne: [.github/copilot-instructions.md](.github/copilot-instructions.md).

Stan na 2026-11-30.

## Najbliżej

### 0. NAJPIERW: porządek w panelu filtrów (wzór na Piłkarzach, potem razem z pozostałymi punktami na każdej karcie)

Stan 2026-11-30: wspólny panel działa na wszystkich kartach (wyszukiwanie bez nagłówka, stały „Skasuj filtry”,
zwijane sekcje z jednolinijkowym nagłówkiem — podsumowanie tylko gdy coś działa — i „×”, „Rywal” zamiast
„Reprezentacji”, sekcje karty na końcu, wyszarzanie — np. Rywal na Krajach, filtry meczów w Chronologii trenerów).
Nowy Status — tylko Piłkarze. Dalej: filtry specyficzne dla kart przy ich przebudowie.

Ustalone 2026-11-30:

- Filtry zwarte: sekcja = nagłówek z podsumowaniem wyboru (np. „Rozgrywki · MŚ, eliminacje”), pod nim zawsze widoczne
  najczęściej używane przyciski, rzadsze — po rozwinięciu sekcji. Włączony filtr nigdy nie jest schowany (sekcja
  otwiera się sama). Kliknięcie filtra niczego nie przesuwa: zamiast linijki „Włączone” (odrzucona — skakała) stały
  przycisk „Skasuj filtry (N)” i „×” w nagłówku działającej sekcji; nagłówki jednolinijkowe. Zwijanie także na
  telefonie. Na wierzchu / w rozwinięciu: Okres — wszystko
  w rozwinięciu (nagłówek pokazuje wybrany okres); Rozgrywki — O stawkę / Towarzyskie, reszta (MŚ / ME / LN, Etap)
  w rozwinięciu; Rywal — lista Reprezentacja, konfederacje w rozwinięciu; Miejsce — Dom / Wyjazd / Neutralny, listy
  Kraj / Miasto / Stadion w rozwinięciu.
- Panel zależny od karty, zakładki i przełącznika, opisany w danych (karta deklaruje sekcje; filtr — kiedy jest
  nieaktywny i dlaczego). Filtry nieaktywne (bo statystykę daje zakładka / widok) — **wyszarzone z dymkiem**, nie
  schowane; ustawiona wartość zostaje i wraca po powrocie do zakładki, w której działa; „Skasuj filtry (N)” liczy
  tylko działające.
- Stały układ **w obrębie karty** (zakładki, przełączniki — te same sekcje w tych samych miejscach). Między kartami
  zestaw filtrów może się różnić; wspólne sekcje wyglądają tak samo i są w tej samej kolejności.
- Sekcja **„Rywal”** (Reprezentacja + Konfederacja) w miejsce „Konfederacja rywala”, w obu trybach Piłkarzy
  (w trybie Rywale zastępuje osobną listę „Reprezentacja”) i na innych kartach; na karcie Kraje wyszarzona
  (lista to rywale). Wybór kraju obejmuje poprzedników jak na karcie Kraje („Rosja” = także ZSRR).

Zrobione 2026-11-30 (wszystkie karty): górna belka na stałe; pasek karty na stałe pod nią — komputer: karta · tryb ·
zakładka │ Widok │ aktywne filtry z „×”, liczby i „↑” po przewinięciu; telefon: trzy liczby │ Filtry (N) │ „↑”
(ramka statystyk w głowie karty i duży przycisk „Filtry” schowane na telefonie).

### 1. Sortowanie i wybór statystyki na telefonie — opracować mechanizm (przed punktami 2 i 3)

Uwaga użytkownika (2026-11-29): sortowanie na telefonie (np. Piłkarze → Ogólne) nadal nie jest intuicyjne.
Zanim układ telefonu trafi na kolejne karty, opracować jeden mechanizm na wzorze Piłkarzy, żeby nie powielać błędów.

- Stan obecny: na telefonie 2 kolumny priorytetowe; nagłówki kolumn sortują (dwa stany); nad tabelą „Pokaż: X”
  (wybór statystyki z listy — pojawia się w miejscu drugiej kolumny i według niej ułożona jest lista) + przycisk
  kolejności słowami („▼ najwięcej”); pozostałe liczby w pierwszej linijce rozwinięcia wiersza.
- Najpierw ustalić z użytkownikiem, co konkretnie jest nieintuicyjne; potem propozycja (najlepiej kilka wariantów
  do porównania na zrzutach z telefonu), dopiero potem wdrożenie na Piłkarzach i zapis zasady w sekcji 18 dokumentacji.
- Stan 2026-12-01: wariant „zestawy kolumn” sprawdzony na telefonie i odrzucony (testerzy wolą „Pokaż”). Ustalone:
  „Pokaż” + kolumna stała (Mecze; w Debiutach data / Liczba) + jedna kolumna zmienna (statystyka z „Pokaż”), inicjał
  imienia, nazwisko nigdy w dwóch linijkach. Wdrożone na Piłkarzach (wszystkie zakładki), zasada i lista rzeczy do
  ustalenia przy nowych zakładkach — sekcja 18. **Do oceny na telefonie**; po akceptacji punkt do kroniki.

### 2. Spójny szkielet zakładek (wzór na Piłkarzach, potem razem z punktem 3 na każdej karcie)

Wzór gotowy na karcie Piłkarze (2026-11-29, zasady w sekcji 7 dokumentacji). Zostały pozostałe karty — każdą
przebudować raz, razem z punktem 3 (po ustaleniu punktu 1); przed tym tabela propozycji trzech liczb dla każdej zakładki.

Ustalone 2026-11-29:

- **Belka nagłówkowa tabeli**: ta sama wysokość na każdej karcie i zakładce (dziś 48–72 px). Bez ramek wokół grup
  kolumn — kolumny oddzielone kreskami jak w wierszach; ikona obok napisu (nie nad nim); podpis grupy (np. „BRAMKI”)
  małą linijką nad kolumnami, z miejscem zarezerwowanym także w tabelach bez grup.
- **Sekcja „Widok” zawsze** (każda karta, każda zakładka): po lewej „Wszyscy” / „Wszystkie” + „>1” (jeśli dotyczy)
  + grupowania (Wg lat, Wg dekad…); po prawej później Tabela / Wykres / Mapa.
  - „>1” = tylko pozycje z więcej niż jednym wystąpieniem głównej liczby zakładki: mecze (trenerzy, sędziowie,
    kraje, miasta, stadiony), występy (piłkarze), zawodnicy (kluby); liczone po filtrach. Bez przycisku tam,
    gdzie zawsze jest 1 (np. Debiuty).
  - Na telefonie do rozważenia (razem z punktem 1): „Widok” i „Pokaż” w jednym rzędzie.
- **Trzy statystyki według zakładki** (nie karty): pierwsza = liczba pozycji na liście poniżej (po filtrach),
  dwie pozostałe — najważniejsze dla zakładki. Podsumowania w belce nagłówkowej („441 zawodników + 45 bez występu”,
  „432 mecze”) znikają; dodatkowe informacje w dymku liczby. Zasada wyglądu bez zmian: 3 liczby o stałej szerokości.
  Piłkarze (zrobione): Ogólne — Zawodnicy · Mecze · Gole; Debiuty — Debiutanci · Średni wiek · Gole w debiucie;
  Kartki — Zawodnicy · Żółte · Czerwone; Występy / Bez występu — Zawodnicy · Bramkarze · Z pola; Gole — Strzelcy (bez samobójczych) · Gole · Średnia na mecz (gole drużyny z wyniku:
  z samobójami, bez serii karnych, bez walkowerów — jak bilans karty Mecze). Pozostałe karty — tabela propozycji przed wdrożeniem.

### 3. Tabele na telefonie — pozostałe karty

Wzorzec i technika: karta Piłkarze (zrobione 2026-11-29), zasady w sekcji 18 dokumentacji. Ustalenia:

- Poniżej 768 px tabela mieści się w szerokości ekranu, bez przewijania w bok: pozycja, nazwa, 2–3 najważniejsze liczby.
- Kolumna, według której sortujemy, zawsze widoczna. Sposób wyboru statystyki i kolejności — według mechanizmu
  z punktu 1 (sekcja 18: kolumna stała + zmienna z „Pokaż”; dla każdej zakładki lista rzeczy do ustalenia).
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

### 4. Szerokości pośrednie (tablet, wąskie okno, laptop z panelem filtrów)

Dziś trzy układy: poniżej 768 px telefon; 768–1023 px tabela komputerowa bez panelu filtrów (przy ok. 768–850 px
przewija się w bok); od 1024 px z panelem filtrów (przy ok. 1024–1130 px znowu przewija się w bok). Propozycja
(2026-12-01): o wyglądzie tabeli decyduje miejsce samej tabeli, nie szerokość ekranu (CSS container queries) — gdy
wersja komputerowa się nie mieści, tabela sama przechodzi w zwartą. Bez kosztu dla strony.

### 5. Zakładki i Widok na telefonie — przycisk „+” (pomysł użytkownika, 2026-12-01)

Zrobione 2026-12-01: zakładki (`KvTabs`) i pasek „Widok” (`KvViewBar`) — sekcja 18. Punkt do kroniki.

Gdy zakładek / widoków przybędzie: na telefonie tyle, ile się mieści, z prawej „+” rozwijające wszystkie (w kolejne
rzędy, potem „−”); „+” tylko gdy coś się nie mieści (pomiar przy zmianie szerokości); aktywna zawsze widoczna.
Ten sam mechanizm dla zakładek i paska „Widok” (od 2026-12-01 pasek „Widok” zawija się do drugiego rzędu zamiast
przewijać w bok — „+” zastąpi zawijanie, gdy przycisków będzie dużo).

### 6. Piłkarze — Występy, Karne, Bramkarze, Samobójcze (ustalone 2026-12-01)

Stan 2026-12-01: punkty 1–5 zrobione w kodzie (sekcje 9 i 18 dokumentacji); migracja 076 przygotowana — po jej
nałożeniu sprawdzić na prawdziwych danych i na telefonie, potem przenieść punkt do kroniki.

Zakładki — Polska: Ogólne · Występy · Gole · Karne · Kartki · Bramkarze · Debiuty; Rywale: Ogólne · Gole · Karne ·
Kartki · Bramkarze (bez Występów i Debiutów). Kolejność prac:

1. **Występy** (bez migracji): Mecze, 1. skład, Z ławki, Zmieniony, Pełne mecze, Minuty, Min/mecz, Kapitan, Ławka;
   widoki „>0” i „0” przenieść z Ogólnych. **Ogólne** = przegląd: Mecze, Minuty, Gole, Asysty, Żółte, Czerwone.
2. **Migracja 076**: w zbiorze piłkarzy liczby rzadkie tylko dla występów, przy których nie są zerami (karne,
   samobóje, bramkarze) — zbiór prawie nie rośnie.
3. **Gole**: kolumna „Samob.” + widok „Samobójcze” (tylko zawodnicy z co najmniej jednym). W meczach publicznych 23 samobóje.
4. **Karne**: osobne widoki „W meczu” i „Seria karnych”; kolumny: Karne · Gole · Obronione · Spudłowane · Skuteczność.
   Trzy wyniki karnego: gol / obroniony / spudłowany (słupek, poprzeczka = pudło), w meczu i w serii — w bazie
   6 typów zdarzeń. Dane (2026-12-01): w meczu Polska 44 / 10 / 1, Rywale 31 / 8 / 4; seria: Polska 18 / 1 / 0,
   Rywale 17 / 1 / 2 — proporcje typowe (76% / 18% / 5%), braków nie widać (do sprawdzenia: 1 pudło Polaków na 55).
   Do zaproponowania przy wpisywaniu: dobitka po obronionym karnym = obroniony karny + zwykły gol; powtórzony karny —
   liczy się ostatnie wykonanie.
5. **Bramkarze** (bramkarz = występ na pozycji bramkarza): widoki „Ogólne” · „Karne w meczu” · „Seria karnych”.
   Ogólne: Mecze, Minuty, Puszczone, Puszczone/mecz (gole / mecze, bez względu na minuty), Puszczone/min (co ile
   minut puszczony gol), Czyste konta. Czyste konto = nie puścił gola przez czas, który grał — bez progu minut
   (decyzja użytkownika: „nie komplikujmy”). Puszczone = gole drużyny przeciwnej (także samobóje kolegów) w czasie
   gry bramkarza, bez serii karnych — minuta każdego gola jest w bazie. Karne: Karne przeciw · Obronione · Puszczone ·
   Spudłowane przez strzelca · % obronionych. Bramkarz przy obronionym karnym wpisany tylko w 3 z 18 (w seriach
   w żadnym) — wyliczać: bramkarz drużyny broniącej na boisku w tej minucie.
   Po dodaniu zakładki rozważyć usunięcie przełącznika „Bramkarze” w Golach („Bez bramkarzy” zostaje).

### 7. Rozwijane wiersze w tabelach (po wykonaniu planu z punktu 6)

Zasada ustalona i wdrożona na Piłkarzach 2026-12-01 (sekcja 18, `KadraV2Expand`). Zostało: pozostałe karty
(Trenerzy, Sędziowie, Kraje, Kluby, Miasta, Mecze — dziś każda ma własną listę w rozwinięciu) — przy ich przebudowie
(punkty 2 i 3). Zrobione przy okazji (2026-12-01): Występy — widoki 1. skład / Ławka / Kapitan z własnymi kolumnami,
progi „>1” / „>5” jako przełączniki na wszystkich zakładkach, „>0” usunięte.

## Później

- **Przełącznik Tabela / Wykres / Mapa** — mechanizm zrobiony 2026-12-02 (sekcja 18, wzór: Piłkarze → Debiuty,
  wykres Wg lat / Wg dekad). Dalej, po kolei: (1) zrobione 2026-12-02: Piłkarze → Ogólne (Polska) — mapa „Skąd pochodzą”
  (migracja 077; treść strony Polska); od 2026-12-02 mapa na każdej zakładce Polski poza Debiutami + pasek „Pokaż”
  (miara mapy wspólna z sortowaniem tabeli); (2) Kraje — mapa świata (strona Statystyki);
  po (1) i (2) zdjąć Polska i Statystyki z górnej belki; (3) animacja „wyścig” rankingu występów / goli (Ogólne
  albo Gole) — przy dwóch formach w jednym widoku małe menu na telefonie; (4) mniejsze: Kartki — żółte na mecz
  w dekadach (od 1970), średni wiek wyjściowej jedenastki w czasie, wykres punktowy debiutantów (Wszyscy: data × wiek),
  rozkład goli wg minut (wymaga danych o minutach w zbiorze). Inne karty: np. frekwencja według lat (Mecze).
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
