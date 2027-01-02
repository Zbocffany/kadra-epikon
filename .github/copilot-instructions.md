# Konwencje projektu kadra-epikon

Te zasady obowiązują przy każdej zmianie w warstwie danych i akcjach admina.
Naruszenie powoduje, że publiczne widoki "starzeją się" i wymagają ręcznego F5.

## 1) Każda publiczna funkcja danych w `lib/db/*` musi:

(Karty Kadra V2 nie dodają nowych funkcji w `lib/db/*` — korzystają z rejestru zbiorów danych, patrz sekcja 9.)

- Pobrać klucz przez `getPublicCacheKey('public-<domena>', ...optionalParts)`
  z `lib/db/publicCache.ts`.
- Być opakowana w `unstable_cache(fn, key, { revalidate: 3600, tags: [...] })`.
- Mieć tag bazowy `public-<domena>` (np. `public-people`, `public-matches`,
  `public-clubs`) i opcjonalne tagi szczegółowe `public-<domena>:<id>`.

Wzorzec referencyjny: funkcja `getPublicPeople()` w `lib/db/people.ts`.

## 2) Każda admin action po mutacji musi:

- Wywołać `revalidateTag('public-<domena>', 'max')` — w Next 16 drugi
  argument (`CacheLife` profile) jest WYMAGANY przez sygnaturę typu.
  Standardowy profil dla danych admina = `'max'`.
- Wywołać `revalidatePath(...)` dla swoich admin URL i powiązanych publicznych URL.
- Wywołać `publicDataChanged()` z `lib/actions/publicData.ts` — unieważnia lokalną wersję
  public cache (eliminuje 1s okno staleness). Zbiorów NIE przelicza z wyprzedzeniem: zbiór liczy się
  przy pierwszym wejściu na kartę po zmianie danych, raz na wersję (od 2026-11-28 — przeliczanie po
  każdym zapisie wyczerpywało budżet operacji dyskowych bazy). Nie dodawać przeliczeń w tle do akcji admina.

## 3) Każda nowa tabela domenowa = trigger `bump_public_cache_version`
   w tej samej migracji, co `CREATE TABLE`. Wzorzec:

```sql
DROP TRIGGER IF EXISTS "trg_public_cache_version_<table>" ON "tbl_<Table>";
CREATE TRIGGER "trg_public_cache_version_<table>"
AFTER INSERT OR UPDATE OR DELETE ON "tbl_<Table>"
FOR EACH STATEMENT
EXECUTE FUNCTION public.bump_public_cache_version();
```

## 4) Indeksy tworzone razem z funkcjami zapytań

Każda kolumna używana w `where`/`join`/`order by` na zapytaniu publicznym
dostaje indeks w tej samej migracji co nowa funkcja danych.
Konwencja nazw: `idx_<table>_<col1>_<col2>`.

## 5) Filtry frontendowe = query string (URL)

Nowe filtry wystawiać jako parametry query (`?coachMode=rivals&competition=...`).
Zysk: cache działa per kombinacja, Wstecz/Naprzód działa, mobilka dostaje to samo API.

## 6) `dynamic = 'force-dynamic'` tylko w adminie

Publiczne strony używają zwykłego SSR z cache po stronie `lib/db/*`.

## Checklista przy dodawaniu nowej publicznej funkcji danych

- [ ] Funkcja w `lib/db/<domena>.ts` opakowana w `unstable_cache` +
      `getPublicCacheKey` + tag.
- [ ] Indeksy na kolumnach używanych w nowym zapytaniu (migracja w `db/migrations/`).
- [ ] Jeśli funkcja czyta z nowej tabeli → trigger `bump_public_cache_version`.
- [ ] Filtry frontendowe = query string.
- [ ] Powiązane admin actions wywołują `revalidateTag` + `revalidatePath` +
      `publicDataChanged()`.

## Roadmapa optymalizacji (orientacyjnie, zaktualizować po każdym etapie)

Bieżąca lista zadań (co dalej, decyzje czekające na użytkownika, stałe czynności): [TODO.md](../TODO.md).

- Etap 0 + 1: cache invalidation pełny + bazowe indeksy — DONE w migracji 034 i 035.
- Etap 2: pomocnicze kolumny w `tbl_Matches` aktualizowane triggerem.
- Etap 3: RPC w bazie zamiast klejenia zapytań w TS, filtry w URL.
- Etap 4: tabele agregacyjne — dopiero po zamrożeniu modelu i filtrów.
- Etap 5: granularny cache (wersje per domena) — gdy ruch realnie wzrośnie.
- DONE (2026-11-26, migracje 063–064): wspólna warstwa danych publicznych — rejestr zbiorów,
  katalog meczów, prefetch na zamiar, przeliczanie po zapisie, reguła widoczności, granica Admin/Public (sekcje 9–11).
- Na bieżąco (przy dopisywaniu meczów): pilnować rozmiaru zbiorów. Limit 2 MB na wpis `unstable_cache`
  już nie grozi (zbiory są w cache w kawałkach), ale serwer ostrzega w logu (`[public-data]`), gdy zbiór
  przekroczy 1,5 MB (ciężki dla przeglądarki) lub 3,5 MB (blisko limitu odpowiedzi Vercela 4,5 MB).
  Pilnować też czasu funkcji zbioru (limit 8 s, checklista niżej) — pomiar 2026-12-15: piłkarze 5,3 s, po 092 3,75 s
  przy 524 meczach (na żywo na zimno ok. 4 s); pozostałe zbiory na zimno ≤3,2 s (kronika: „Pomiar wczytywania zbiorów”).
- Gdy kart przybędzie: wersje cache osobno dla grup danych (mecze / osoby / geografia / kluby);
  rejestr zna zależności zbiorów, więc wystarczy dodać wersję per grupa i używać jej w adresie zbioru.
- Etap „wydajność przed publicznym startem / aplikacją mobilną”: ciężkie filtry liczone po stronie
  serwera (hybryda: lekkie listy w przeglądarce, filtry mecz po meczu w bazie), wspólne API JSON dla
  strony i aplikacji mobilnej, prefetch tylko „na zamiar”, testy obciążenia (np. k6).

## 7) Nowy wygląd publicznych kart („Kadra V2”)

- Paleta i klasy: sekcja `KADRA V2` na końcu `app/globals.css` (tokeny `--kv-*`,
  wariant jasny pod `html.theme-light .kadra-v2`).
- Root karty: klasa `kadra-v2` (tło stadionu `public/backgrounds/stadium-poland.jpg`),
  elementy: `kv-panel`, `kv-stats-box`, `kv-tab(--active)`, `kv-side-item(--special/--active)`,
  `kv-bar` (belka roku, czerwony akcent z lewej), `kv-row` (wiersz meczu, ciemniejszy), `kv-chip`, `kv-chevron`.
- Kolory: tło #0a1119, belka #1f2934→#18212b, akcent #e5202e, wiersz #0f171f,
  zielony aktywny #23a85c→#168044 (jasny #4ade80), Z #3ddc5f / R #e8edf2 / P #f2414b.
- W kartach V2 nie używać `bg/text/border-neutral-*` ani `text-white`
  (nadpisuje je `.public-theme`). Ikony: `components/kadra-v2/KadraV2Icons.tsx`; piłka/gole = `GoalIcon` z `components/icons`. Czcionka karty: `font-barlow` na root.
- W `app/globals.css` żadnych reguł dla samych znaczników (`button`, `input`, `select`, `a`…) poza warstwami: w Tailwind 4
  klasy są w `@layer utilities`, a reguła poza warstwą wygrywa z każdą z nich. Do 2026-12-08 `button, input, select,
  textarea { font: inherit }` odbierała przyciskom i polom rozmiar i grubość z klas („Rozwiń” 16 px zamiast 12 px,
  zakładki i Polska / Rywale bez pogrubienia). Ustawienia bazowe — w `@layer base` (preflight Tailwinda już dziedziczy
  czcionkę w polach i przyciskach).
- Wzorzec referencyjny: `components/people/PublicPlayersV2.tsx`, `components/matches/PublicMatchesV2.tsx`,
  `components/people/PublicCoachesV2.tsx` i `components/people/PublicRefereesV2.tsx`.
- Tabele list osób: wspólne elementy w `components/kadra-v2/KadraV2Table.tsx` (kolumny o stałej szerokości `KvStatCells`,
  nagłówki z sortowaniem `KvSortHeaderGroup` / `KvSortButton`, `KV_BALANCE_COLUMNS`, `KV_GOAL_COLUMNS`, wynik z flagami
  `KvScoreWithFlags`, ramka `KvTable`, rozwinięte wiersze `KvExpandedRows`) — nowa karta korzysta z nich, nie kopiuje.
- Każda karta V2 używa wspólnego szkieletu `KvCardLayout` (`components/kadra-v2/KadraV2Layout.tsx`): te same miejsca
  na tytuł, przełącznik trybu pod tytułem (`KvModeSwitch`, np. Polska / Rywale, Rozegrane / Najbliższe), ramkę statystyk
  (zawsze 3 liczby o stałej szerokości), lewy panel filtrów (15rem), zakładki i panel treści — przełączenie karty zmienia
  tylko treść, nie układ. Wczytywanie danych = ten sam szkielet z komunikatem w panelu (`KvPanelMessage`).
- Zakładki = inna lista / tabela (co oglądam). Grupowanie listy = pasek „Pokaż” nad listą (`KvViewBar`: Wszystkie /
  Wg lat / Wg dekad …). Sortowanie = nagłówki kolumn (dwustanowe). Filtry = lewy panel (`MatchFiltersPanel`).
  Przełączniki zmieniające tylko podsumowanie nie są zakładkami.
- Panel filtrów (wzór od 2026-11-30, `components/kadra-v2/KadraV2Filters.tsx`):
  * kliknięcie filtra niczego w panelu nie przesuwa (2026-11-30: odrzucona linijka „Włączone” nad sekcjami —
    rosła i przesuwała kontrolki): stały przycisk „Skasuj filtry (N)”, jednolinijkowe nagłówki o stałej wysokości;
  * kolejność: wyszukiwanie (`KvFilterSearch` — samo pole, bez nagłówka) → `KvClearFiltersButton` „Skasuj filtry (N)”
    (stałe miejsce, wyszarzony przy 0) — oba identyczne na każdej karcie (inaczej panel „przeskakuje” między kartami) →
    wspólne sekcje `MatchFiltersPanel` (Okres, Rozgrywki, Rywal, Miejsce rozegrania meczu — zawsze w tej kolejności)
    → sekcje karty (`extraSections`, np. Status, Kraj sędziego) na końcu;
  * sekcja = `FilterPanelSection`: jednolinijkowy nagłówek; podsumowanie wyboru tylko gdy coś działa (bez „wszystkie” /
    „wszyscy”; zielone; pełne w dymku;
    klik zwija / rozwija, stan pamiętany w przeglądarce wspólnie dla kart; „×” przy działającym filtrze czyści sekcję
    — `onClear`), pod nim `primary` zawsze widoczne, reszta po rozwinięciu (także na telefonie) — z prawej w nagłówku zielony napis
    „Rozwiń” / „Zwiń” (2026-12-03, zamiast małej strzałki: przy widocznych przyciskach sekcja wyglądała na kompletną). Na wierzchu:
    Rozgrywki — O stawkę / Towarzyskie, Rywal — lista Reprezentacja, Miejsce — Dom / Wyjazd / Neutralny; Okres
    w całości w rozwinięciu (na kartach osób i na karcie Mecze nad nim zawsze widoczne pole „Oznacz dekady kolorem”
    — `periodPinned`, niżej). Włączony filtr z części rozwijanej → sekcja otwarta bez możliwości zwinięcia (`forceOpen`);
  * „Rywal” (`opp`, kraj-następca jak karta Rywale — „Rosja (w tym ZSRR)”) w obu perspektywach i na każdej karcie
    (zastąpił dawny filtr `team` z trybu Rywale); konfederacje w tej samej sekcji. W trybie Rywale ta sama sekcja
    nazywa się „Reprezentacja” (`opponentTitle`) — kraj pokazanych osób;
  * stały układ w obrębie karty; między kartami zestaw sekcji może się różnić. Filtr nieaktywny na karcie / zakładce:
    `disabled` (klucz → powód) — sekcja wyszarzona z dymkiem, wartość nie zawęża (`withoutDisabled`), nie liczy się
    do „Skasuj filtry” (np. Rywal na karcie Rywale). Same przyciski Dom / Wyjazd / Neutralny (kraj, miasto i stadion
    działają): `venueTypeDisabled` (powód) — karta podaje filtry bez `venue` (Mecze → Dom / wyjazd na zakładkach Mecze,
    Gole, Kartki i Frekwencja).
    Opis włączonych filtrów: `activeMatchFilters` (lib/public/filters).
- Szkielet zakładki (wzór od 2026-11-29 na Piłkarzach, wdrażany karta po karcie — `TODO.md`), komputer i telefon:
  * pasek „Pokaż” na **każdej** zakładce: „Wszyscy” / „Wszystkie”, „>1” (jeśli dotyczy) i grupowania; później po prawej
    Tabela / Wykres / Mapa. „Wszystkie” tylko tam, gdzie pełna lista pokazuje coś, czego nie ma w innej zakładce karty
    (decyzja użytkownika 2026-12-16): Mecze → Wyniki zaczynają się od Wg wyniku — lista meczów z kolumnami przebiegu była
    trzecią prawie taką samą listą co Mecze i Gole. Widok na start = pierwszy z listy widoków zakładki (bez `view`
    w adresie). „>1” = tylko pozycje z więcej niż jednym wystąpieniem głównej liczby zakładki (mecze —
    trenerzy, sędziowie, kraje, miasta, stadiony; występy — piłkarze; zawodnicy — kluby), po filtrach; stan w URL
    (`view=multi`); bez przycisku tam, gdzie zawsze jest 1 (Debiuty). Widok nie liczy się do „Skasuj filtry”.
    Piłkarze: progi to przełączniki (sekcja 18) — Ogólne Polski: „>0” (`min=0`, co najmniej jeden występ — bez tylko
    ławki; dawne `view=played`), „>1”, „>5”; „Bez występu” (`view=zero`) jest widokiem Występów.
    Niezaznaczone przyciski paska „Pokaż” mają szare tło (`.kv-view-bar`, bez ramki), żeby było widać, że są klikalne.
  * trzy liczby ramki statystyk **według zakładki**: pierwsza = liczba pozycji na liście poniżej (po filtrach i „>1”),
    dwie pozostałe — najważniejsze dla zakładki; dodatkowe informacje w dymku liczby. **Ramka pasuje do widoku**
    (zasada użytkownika 2026-12-10, zastępuje „widoki grupujące — ramka jak Wszystkie” z 2026-12-09): widok w „Pokaż”
    może mieć własne trzy liczby, jeśli mówią coś o tym, co pokazuje — nie każdy musi; bez lepszego pomysłu zostają
    liczby widoku Wszystkie. Zawsze trzy liczby, to samo miejsce i szerokości; krótkie podpisy (mieszczą się w pasku
    telefonu). Przykłady: Mecze → Wg rozgrywek, Frekwencja → Dom / wyjazd, Wg krajów, Wg stadionów (§18).
  * belka nagłówkowa o stałej wysokości `KV_HEAD_HEIGHT` (telefon 44 px, komputer 56 px), treść `items-end pb-2`;
    grupy kolumn przez `KvHeadGroup` — bez ramek, kreski jak w wierszach, ikona obok napisu, podpis grupy małą
    linijką (miejsce zarezerwowane także bez podpisu). Stary `KvSortHeaderGroup` (ramka) — do wymiany przy przebudowie karty.
  * nad kolumną nazw liczba pozycji listy — `KvHeadCount` (decyzja użytkownika 2026-12-08: na każdej karcie i zakładce;
    rzeczownik = czym jest wiersz: „358 sędziów”, „71 krajów”, „N występów” w Piłkarze → „2+ w meczu”, tabela Mecze). Wymiary jak
    napisy kolumn (12 px, dół belki) — stoi z nimi w jednej linii (do 2026-12-08 13 px, ok. 2 px wyżej). Inna belka
    (Debiuty: przyciski 13 px wyśrodkowane w siatce) — liczba w tych samych wymiarach co napisy obok. Gdzie nad kolumną
    nazw stoi przycisk sortowania (Debiuty „Wg lat” / „Wg dekad”: „Liczba debiutantów”) — bez liczby. Bez innych
    podsumowań w belce (do 2026-11-29 Piłkarze: „441 zawodników + 45 bez występu”); wyjątek — Kadencje Trenerów
    „N kadencji + N zastępstw” (dwa rodzaje wierszy). Po zmianie w belce zmierz środek każdego napisu względem dołu
    belki (komputer i telefon) — mają być równe.
- Zasada nadrzędna — intuicyjność przed minimalizmem: serwis jest dla kibica szukającego konkretnej statystyki.
  Gdy dojście do niej wymaga zbyt wielu kliknięć w filtrach, dajemy bezpośredni skrót (widok, zakładkę, przycisk,
  kolumnę), nawet jeśli dubluje funkcję dostępną inaczej (np. widoki Dogrywki / Walkowery, przycisk „O stawkę”).
  Warunki: obie drogi dają ten sam wynik (jedna definicja w kodzie) i skrót nie łamie stałego układu karty.
- „Oznacz dekady kolorem” (pomysł i decyzje użytkownika 2026-12-17 i 2026-12-18; `components/kadra-v2/KadraV2Decades.tsx`,
  `lib/public/decades.ts`): wiersze tabel zabarwione sepią według dekady. **Kolor dostaje każdy wiersz, który ma
  „kiedy”**: osoba — dekada, w której rozegrała najwięcej meczów (piłkarz — zagrane mecze trybu, tylko ławka — mecze
  w kadrze meczowej; trener — prowadzone; sędzia — sędziowane), ze wszystkich meczów, **bez filtrów** (kolor = stała
  cecha osoby; remis — dekada bliższa środkowemu meczowi kariery, równo — późniejsza); wiersz z dwiema osobami
  (Piłkarze → Duety, Razem) — dekada większości wspólnych goli pary, bez filtrów; rok i dekada (Wg lat / Wg dekad —
  Mecze, Frekwencja, Gole, Kartki, Debiuty) — ich dekada; mecz (listy meczów, mecze w rozwinięciu, Debiuty → Wg meczu)
  — dekada meczu; Rekordy (Gole, Kartki) — dekada meczu z rekordem. Dekady jak w widokach Wg dekad: 1921–1930 …
  2021–2030 (`decadeStartForYear`, klucz = pierwszy rok). Wiersze bez „kiedy” (kraje, reprezentacje, rozgrywki,
  miesiące, dni tygodnia, Dom / wyjazd, stadiony, wyniki, przedziały minut, grupy sędziów, statystyki) — bez koloru:
  widok, w którym takie są wiersze tabeli, wyszarza pole z powodem w dymku (`kvDecadesRowsReason` — „W tym widoku
  wiersze to …”), mecze i osoby rozwinięte pod takim wierszem też bez koloru; tak samo Mecze → Najbliższe (cała lista
  w dekadzie bez koloru) oraz wykres i mapa (`kvDecadesReason`). Otwarty wiersz grupy (tło belki) — bez atrybutu. Im
  starsza dekada, tym mocniejsza sepia, 2021–2030 bez koloru; skala w `app/globals.css` (`--kv-decade-1921` …
  `-2021`, osobno dla jasnego motywu — „stara kartka”; wariant B z podglądu wariantów — sąsiednie dekady ΔE ok.
  2,1–3,2), w zabarwionych wierszach i paskach legendy własne odcienie liczb, zielonego, czerwonego i szarego tekstu
  (kontrast przy najstarszej dekadzie) i własne przyciemnienie przy najechaniu. Wiersz dostaje atrybut `data-decade`
  (`kvDecadeAttr`). Włącznik: pole wyboru w sekcji Okres panelu filtrów (`MatchFiltersPanel periodPinned` →
  `FilterPanelSection pinned` — zawsze widoczne i czynne, także gdy okres jest wyszarzony, np. Kadencje Trenerów)
  na kartach Piłkarze, Trenerzy, Sędziowie, Mecze, Kluby i Rywale (Rywale — tylko widok Pierwszy mecz, dekada pierwszego
  meczu; Wszyscy i Wg konfederacji wyszarzają pole); domyślnie wyłączone, stan w localStorage (`kv-decades`) dla całej
  strony, nie w adresie; nie filtr (nie liczy się do „Skasuj filtry”, nie zmienia podsumowania Okresu). Opis w dymku
  pola i legendy mówi, co znaczy kolor w tym widoku (`meaning`, osoby — `kvPersonDecades`). Gdy działa — legenda nad
  tabelą (`KvDecadeLegend`: pasek 1921 … 2021, na telefonie podpisy 1921 / 1971 / 2021, cała dekada w dymku paska).
  Nowa tabela: wiersz z „kiedy” — `data-decade` i legenda w szkielecie tabeli; widok bez „kiedy” — powód wyszarzenia.
- Sekcja filtrów nazywa wprost to, czego dotyczy: „Miejsce rozegrania meczu” = tylko miejsce meczu (dom / wyjazd /
  neutralny, kraj, miasto, stadion); inne cechy mają własne sekcje (np. „Konfederacja rywala”, „Kraj sędziego”,
  „Kraj klubu”, „Miejsce urodzenia”).
- Dymki po najechaniu — dwa rodzaje, oba przez wspólną warstwę `components/FloatingTooltipLayer.tsx` (w `app/layout.tsx`);
  nie używać `title` przeglądarki ani dymków `absolute` w listach (pojemniki z `overflow: hidden` je obcinają):
  * z danymi: `data-tooltip="…"` (zwięzły, ciemny; „\n” = nowa linia), np. flaga kraju, mecz, „Kraj urodzenia: X”;
  * z opisem: `data-tooltip-info` (+ `data-tooltip-note`) przez `infoTooltip()` z `KadraV2Tooltip.tsx` (szary). Linia 1 =
    sam opis (bez „sortuj”, bez „wg filtrów”), linia 2 = stan filtrów: kolumna / liczba z `filters: 'applied'` →
    „Brak włączonych filtrów” / „Z uwzględnieniem filtrów (N)”; `filters: 'ignored'` → „Niezależne od filtrów” (tylko gdy
    filtry są włączone). Karta podaje N przez `KvCardLayout activeFilterCount` (ta sama liczba co „Skasuj filtry”).

## 8) Wydajność produkcji (Vercel)

- Funkcje Vercela w regionie `dub1` (`vercel.json`) — baza Supabase jest w `eu-west-1` (Irlandia).
  Nie zmieniać regionu bez przeniesienia bazy.
- `SmartPrefetchLink` domyślnie NIE robi prefetchu z widoku (`prefetch={false}`), tylko na hover/focus/touch.
  Prefetch z widoku na listach generował dziesiątki renderów stron w tle.
  Wyjątek: główne menu publiczne (`PublicTopMenu`) ma `prefetch` z widoku.
- Dane kart V2 to zbiory z rejestru (sekcja 9): nie są wbudowywane w HTML, leżą w CDN pod adresem
  z wersją danych i są trzymane w pamięci karty przeglądarki. Menu pobiera je tylko „na zamiar”
  (najechanie / fokus / dotyk) — bez pobierania „w wolnej chwili” na każdej stronie.
- Flagi (`public/flags/4x3`) generuje `npm run sync:flags` (`scripts/sync-flag-icons.mjs`) z pakietu `flag-icons`
  i własnych plików w `scripts/flags-custom` (ZSRR, WNP). Flagi z herbami (SVG > 10 KB) są małymi WebP 128×96
  (lista w `lib/flags/rasterFlagCodes.ts`, wybór rozszerzenia w `getFlagAssetPath`), reszta to SVG. `/flags/*` ma
  cache na rok (`next.config.ts`) — zmiana treści flag = nowy katalog (np. `4x3-v2`), nie podmiana plików.
  Zwykły `<img>` zamiast `next/image` (setki maleńkich plików; optymalizacja Vercela nic nie da, a zużywa limit).

## 9) Publiczne zbiory danych (karty Kadra V2)

- Rejestr: `lib/public/data/registry.ts` (`PUBLIC_DATASETS` + `PAGE_DATASETS`). Serwer: `lib/public/data/server.ts`
  (źródło = funkcja SQL, cache w kawałkach z wersją w kluczu, przeliczenie przy pierwszym odczycie nowej wersji). Przeglądarka: `lib/public/data/client.ts`
  (`usePublicDatasets`, pamięć karty, spójność wersji, `warmPublicDatasets` — pobranie „na zamiar” z menu). API: `/api/public/data/<nazwa>?v=&f=`.
- Wspólny katalog meczów (`match-catalog`, `lib/public/matches/catalog.ts`): słowniki + krotki meczów.
  Miasto: `[id, nazwa, województwo, dzisiejszy kraj (idx)]` (format 4, migracja 086 — mapa Frekwencji; dzisiejszy kraj
  z `tbl_Cities.current_country_id`, np. Moskwa → Rosja, Lipsk 1980 → Niemcy). Format 5 (migracja 098): ostatnie pole
  krotki meczu — minuta przerwania (`abandonedMinute`, sekcja 24).
  Inne zbiory wskazują mecz numerem `idx` z `v_public_matches` (ORDER BY match_date, id) — nigdy nie kopiują opisu meczu.
- Kraje (`countries`, `get_public_countries`, migracja 087): `[kod FIFA, nazwa]` wszystkich krajów z bazy — nazwy krajów
  bez danych na mapach Europy i świata (`lib/public/countries/countryNames.ts`); poza `PAGE_DATASETS`, pobierany przez
  `KvWorldMap` dopiero przy mapie.
- Podsumowanie meczu (`match-summary`, `get_public_match_summary`, migracja 093 — 2026-12-15, nałożona; format 2 —
  migracja 094, 2026-12-16): `people` (strzelcy obu drużyn, także samobójczych, asystenci, wykonawcy niewykorzystanych
  karnych i bramkarze) i `matches`: `[idx meczu, do przerwy gosp., do przerwy gość, [[minuta, doliczona, strona
  drużyny, której gol się liczy, rodzaj 0 gol / 1 karny / 2 samobójczy, strzelec, asystent lub -1]], [[minuta,
  doliczona, strona wykonawcy, 0 obroniony / 1 chybiony, wykonawca, bramkarz lub -1]]]` — niewykorzystane karne
  w meczu (bez serii karnych); mecze statystyk bez walkowerów (`lib/public/matches/summary.ts`). Przebieg z perspektywy Polski (do przerwy,
  pierwszy gol, najwyższe prowadzenie / strata, odwrócone, roztrwonione, gol w końcówce od 85. minuty) liczy
  `lib/public/matches/results.ts` (testy obok), przedziały minut, strzelców i karne — `lib/public/matches/goals.ts`.
  Poza `PAGE_DATASETS`; Mecze → Wyniki, Gole i Kartki wczytują go z katalogiem tej samej wersji, Piłkarze → Gole →
  „Duety” i „2+ w meczu” → Gole → Mecze (Minuty do N. gola, też Rywale) — sam zbiór (katalog już jest). Format 3 (migracja 095,
  2026-12-16 — Mecze → Kartki; najpierw migracja, potem kod: `server.ts` odrzuca odpowiedź bez nowych pól, komunikat
  „nałóż migrację 095”): na końcu krotek goli i niewykorzystanych karnych kolejność zdarzenia (`event_order`, 0 = brak —
  gol i czerwona w tej samej minucie), słownik `countries` `[nazwa, kod FIFA]` i w krotce meczu dalej: kartki
  `[[minuta, doliczona, strona ukaranego, 0 żółta / 1 druga żółta / 2 czerwona, zawodnik, na boisku 0 z wyjściowego
  składu / 1 zmiennik, który wszedł / 2 poza boiskiem — czerwona nie osłabia / 3 brak w składzie, kolejność]]` (tylko
  zawodnicy — kartki trenerów pominięte, jak na kartach osób), zmiany `[[minuta, doliczona, strona, kto zszedł 0 z
  wyjściowego / 1 zmiennik / 2 nieznany, kolejność]]` (bez nazwisk — wystarczą do minut na boisku), `[wyjściowy skład
  gospodarza, gościa]` i `[sędzia, kraj sędziego w dniu meczu (-1 = nieznany)] | null` (`person_country_on`, jak karta
  Sędziowie). 196 ms (EXPLAIN ANALYZE), ok. 85 KB br (094: 27 KB). Kartki, gra w osłabieniu / przewadze i minuty
  wyjściowych / zmienników — `lib/public/matches/cards.ts` (testy obok); `MatchFlow` (`results.ts`) niesie kartki, zmiany,
  wyjściowe składy, sędziego i długość meczu (90 / 120). Format 4 (migracja 096, 2026-12-16 — Kartki → Zmiennicy;
  komunikat „nałóż migracje 095 i 096”): na końcu krotki kartki minuta i doliczona minuta wejścia ukaranego zmiennika
  (na boisku = 1, inaczej null), na końcu krotki zmiany minuta zejścia wchodzącego (zmieniony albo czerwona / druga
  żółta; null — grał do końca). Ok. 0,25 s (EXPLAIN ANALYZE), 87 KB br. Później dojdą debiutanci (nowy format).
  Format 5 (migracja 100) — §27. Format 6 (migracja 102, 2026-12-23 — Wiek → Polska a rywale; komunikat „nałóż migracje
  095, 096, 100 i 102”): na końcu krotki meczu średni wiek 1. składu rywala w dniu meczu (dni, całe; null — niepełna
  jedenastka albo mniej niż 9 dat urodzenia), liczony w SQL — zbiory publiczne nie mają nazwisk ani dat urodzenia
  rywali (`MatchSummary.rivalXi` → `MatchFlow.rivalXi` → `MatchAge.rival` / `gap`).
- Każda funkcja SQL zbioru zwraca `version` (wersja public cache z tej samej migawki). Zbiory łączone w przeglądarce
  muszą mieć tę samą wersję — `loadPublicDatasets` sam dociąga brakujące w nowszej wersji.
- Zmiana kształtu zbioru = podbicie jego `format` w rejestrze (nowy adres, stare odpowiedzi nie trafią do nowego kodu).
  Jeśli nowy format wymaga migracji, `split` źródła w `server.ts` sprawdza nowe pole i rzuca błąd, gdy go brak —
  inaczej kod uruchomiony przed migracją zapisze w cache zbiór bez nowych pól aż do zmiany wersji danych
  (migracja wersji nie zmienia). Tak było z katalogiem formatu 3 przed nałożeniem 070.
- Piłkarze (`players-poland` / `players-rivals`, funkcja `get_public_players_data`): fakty
  `[personIdx, matchIdx, side, flags, goals, assists, yellow, red, minutes, secondYellow, pitchFor, pitchAgainst]`
  (`pitchFor` / `pitchAgainst` — gole drużyny zawodnika / przeciwnika, gdy był na boisku: od wejścia do zmiany albo
  czerwonej kartki, jak gole puszczone przez bramkarza; bez serii karnych; od migracji 079, brak = 0); flags: 1 w pierwszym
  składzie, 2 skład nieznany, 4 zagrał, 8 po stronie Polski, 16 kapitan, `(flags >> 5) & 7` pozycja w meczu
  (1 bramkarz, 2 obrońca, 3 pomocnik, 4 napastnik, 0 brak — od migracji 075; dekoder: `PlayerRow.position`).
  Gole = GOAL + PENALTY_GOAL (bez samobójczych).
  Od migracji 085 w każdej części `hatTricks: [[personIdx, matchIdx]]` (klasyczne hat-tricki, liczy baza), od migracji
  088 w części `poland` `goalMinutes: [[personIdx, matchIdx, minuta1, minuta2, …]]` — w której minucie swojej gry
  zawodnik strzelił każdego gola (od wejścia na boisko: pierwszy skład od 0, wejście w minucie m od m − 1, jak
  `minute_count`; bez doliczonego czasu; w kolejności goli) → `PlayerRow.goalMinutes` (null — brak danych: przed
  migracją, Rywale — tam pusta lista, oszczędność danych). Służy widokowi Gole → „Najszybsi”.
  Od migracji 089 w części `poland` `teamGoals: [[matchIdx, strzelec1, strzelec2, …]]` — gole Polski w meczu po kolei
  (minuta, doliczona, `event_order`, id; GOAL / PENALTY_GOAL / OWN_GOAL zaliczone Polsce): numer osoby z części
  `poland`, -1 = samobójczy rywala, -2 = bez strzelca w danych; numer osoby ze słownika jsonb (złączenie z `part_people`
  planer robił pętlą — ok. +1 s). Dekoder `decodeTeamGoals` (`lib/public/milestones`) — strzelec N-tego gola
  reprezentacji; mecz, w którym liczba goli w danych różni się od wyniku = strzelec nieznany.
  Od migracji 090 w części `poland` `subOn: [[personIdx, matchIdx, minuta, doliczona]]` — chwila wejścia z ławki
  (ostatnie zdarzenie SUBSTITUTION zawodnika w meczu; doliczona 0 = brak) → `PlayerRow.subOn` (null — 1. skład albo
  brak danych; Rywale — pusta lista). Służy numeracji debiutantów (sekcja 22).
  Od migracji 091 (nałożona 2026-12-15) `teamGoals` także w części `rivals` — gole rywala Polski w meczu po kolei (ta sama kolejność; numer
  osoby z części `rivals`, -1 = samobójczy Polaka, -2 = bez strzelca); `decodeTeamGoals` dekoduje obie części.
  Numer strzelca liczony przed sortowaniem goli (CTE `*_goal_events`): w jednym kroku sortowanie niosło w każdym
  wierszu cały słownik osób (rywale ok. 5 tys. — 165 MB na dysku, +6 s; pomiar 2026-12-15).
  Od migracji 092 (nałożona 2026-12-15) `facts` niesie `match_id`: hat-tricki, minuty goli i wejścia z ławki łączą występ ze zdarzeniami po
  `match_id`, nie przez `match_poland` po `idx` (pętla występy × mecze — 17 898 × 524, 2 s z 5,3 s, rośnie z kwadratem
  liczby meczów). Po 092: 3,75 s przy 524 meczach (EXPLAIN ANALYZE), na żywo na zimno ok. 4 s (było 6–8 s),
  zbiór bez zmian.
  Od migracji 076 w każdej części rzadka tablica `extras` (tylko występy z czymś niezerowym):
  `[personIdx, matchIdx, ownGoals, penGoals, penSaved, penMissed, soScored, soSaved, soMissed, gkConceded,
  gkPenConceded, gkPenSaved, gkPenMissed, gkSoConceded, gkSoSaved, gkSoMissed, etGoals, etMinutes]` → pola `PlayerRow`
  (brak = zera; `etGoals`, `etMinutes` od migracji 078). Dogrywka (mecz `EXTRA_TIME` / `EXTRA_TIME_AND_PENALTIES` /
  `GOLDEN_GOAL`): gol w dogrywce = minuta > 90 (90 + doliczony czas to 2. połowa), minuty w dogrywce = czas na boisku
  po 90. minucie (te same zasady co `minute_count`). „Grał w dogrywce” = `etMinutes > 0`; wynik po dogrywce = `outcome`.
  Karny: gol / obroniony / spudłowany — w meczu (`PENALTY_GOAL`, `MATCH_PENALTY_SAVED`, `MATCH_PENALTY_MISSED`)
  i w serii (`PENALTY_SHOOTOUT_*`). Przy wpisywaniu meczów: dobitka po obronionym karnym = obroniony karny + zwykły
  gol; powtórzony karny — liczy się ostatnie wykonanie. `team_id` zdarzenia = drużyna, której zaliczono gola (samobój — przeciwnik
  strzelca), przy karnych — drużyna wykonawcy. Bramkarz (`gk*`): zdarzenia przeciwnika w czasie gry — od wejścia do
  zmiany / czerwonej kartki, klucz minuta · 10000 + doliczona · 100 + `event_order`; seria — bramkarz, który skończył
  mecz. Czyste konto = występ w bramce z `gkConceded = 0` (bez względu na minuty, liczone w przeglądarce).
- Filtry meczów: `lib/public/filters/matchFilters.ts` (stan w URL, perspektywa `poland` / `opponent`, filtr liczony
  raz na mecz) + panel `MatchFiltersPanel` w `components/kadra-v2/KadraV2Filters.tsx`.
- Rozgrywki mają dwa poziomy: „O stawkę” (`comp=COMPETITIVE` — wszystko poza towarzyskimi, także rozgrywki bez
  własnego przycisku) z zawężeniem MŚ / ME / LN oraz „Towarzyskie”. Nowe rozgrywki nie potrzebują przycisku, żeby
  trafić do „O stawkę”; przycisk w drugim rzędzie to tylko zawężenie (`COMPETITIVE_OPTIONS`). Turnieje olimpijskie
  celowo bez przycisku, a filtr „Etap” dotyczy tylko MŚ i ME (sekcja 23).
- „Konfederacja rywala” (`conf=UEFA,CAF`, sekcja w grupie z „Reprezentacja”): konfederacja rywala Polski z dnia meczu
  (katalog od formatu 3). Mecze z okresów „poza konfederacjami” nie pasują do żadnego przycisku. Ta sama definicja
  co widok „Wg konfederacji” na karcie Rywale.

### Checklista nowej karty listy (V2)

- [ ] Funkcja SQL `get_public_<karta>_data()` w nowej migracji: fakty z `v_public_matches.idx`, tylko mecze
      `is_stats_match`, `version` w wyniku, `REVOKE ALL … FROM PUBLIC, anon, authenticated` + `GRANT EXECUTE … TO service_role`.
- [ ] Funkcja SQL zbioru: bez złączeń między dużymi wynikami pośrednimi (CTE) — planer szacuje je na 1 wiersz i wybiera
      pętle zagnieżdżone (072: ~15 tys. × 5 tys. wierszy = przekroczony limit czasu). Numery osób / klubów / meczów
      liczyć `dense_rank()` w jednym CTE; złączenia tylko z tabelami po indeksach. Przed migracją: EXPLAIN oraz jeden
      pomiar `EXPLAIN (ANALYZE, TIMING OFF, SUMMARY ON)` treści funkcji jako zwykłego zapytania (limit roli serwera 8 s —
      `statement_timeout` roli `authenticator`, dziedziczy go `service_role`; sprawdzone 2026-12-15). Pętla także przy
      małym CTE: `part_facts` × `match_poland` po `idx` (085) — 17 898 × 524, 2 s, kwadratowo z liczbą meczów
      (naprawione w 092: złączenie po `match_id`). Patrzeć na pętle w planie, nie tylko na czas całości.
- [ ] Wpis w `PUBLIC_DATASETS` (+ `PAGE_DATASETS` dla strony) i źródło w `lib/public/data/server.ts` (`SOURCES` + tagi w `DATASET_SOURCES`).
- [ ] Dekoder w `lib/public/<karta>/` (WeakMap — dekodowanie raz na obiekt zbioru) + test w `lib/public/*.test.ts`.
- [ ] Strona: wersja z `getPublicCacheVersion()` → komponent kliencki z `usePublicDatasets`; filtry z `MatchFiltersPanel`.
- [ ] Pliki karty dopisane do `PUBLIC_V2_FILES` w `eslint.config.mjs` (granica Admin/Public).
- [ ] `npx eslint .` bez błędów i ostrzeżeń (stan od 2026-11-29) — nowy problem od razu widać; wyjątki tylko z komentarzem
      `eslint-disable-next-line` i powodem obok (np. zwykły `<img>` dla flag).
- [ ] Dymki wg zasady z sekcji 7 (obowiązuje każdą nową kartę): żadnego `title` przeglądarki; opisy kolumn, ramki
      statystyk i przycisków przez `data-tooltip-info` (wspólne `KvSortHeaderGroup` / `KvSortButton` / `KvStaticHeader` /
      `KvStatsBox` robią to same), każda kolumna i liczba ramki z `filters: 'applied' | 'ignored'` (wartość z jednego
      meczu — bez tej linii), `activeFilterCount` przekazane do `KvCardLayout`; dane w komórkach przez `data-tooltip`.
- [ ] Przewijanie wg sekcji 18: `modeLabel` przy przełączniku trybu; tabela przez `KvTable` albo z klasami
      `kv-table-scroll` / `kv-table-clip` / `kv-sticky-head` (nie `overflow-x-auto` / `overflow-hidden`).

## 10) Granica Admin / Public

- Kod publiczny V2 (`lib/public`, `lib/matches`, `components/kadra-v2`, przebudowane karty) nie importuje kodu admina:
  `components/admin`, `app/admin`, `lib/actions`, `lib/auth`, `lib/types/admin` ani `lib/db/*` (poza `publicCache`).
  Pilnuje tego `no-restricted-imports` w `eslint.config.mjs` (`PUBLIC_V2_FILES`).
- Wspólne, neutralne moduły (bez typów admina): `lib/matches/display.ts` (formatowanie), `lib/matches/visibility.ts`
  (reguła widoczności), `components/navigation/*`.
- Admin zawsze czyta świeże dane z bazy (`force-dynamic`, bez CDN i bez publicznych zbiorów). Strona publiczna czyta tylko
  funkcje `get_public_*`; funkcje `get_admin_*` są wyłącznie dla admina.
- Admin może wołać kod publiczny tylko po to, by go odświeżyć (`publicDataChanged()`), nigdy odwrotnie.
- Funkcje SQL `SECURITY DEFINER` wywołuje wyłącznie serwer (klucz service_role). Każda nowa funkcja:
  `REVOKE ALL ON FUNCTION … FROM PUBLIC, anon, authenticated;` + `GRANT EXECUTE ON FUNCTION … TO service_role;`
  (samo `FROM PUBLIC` nie wystarcza — Supabase nadaje anon / authenticated jawne uprawnienia; naprawione zbiorczo w 065).

## 11) Widoczność meczów w części publicznej

- Publicznie widoczne są tylko mecze ze statusem redakcyjnym COMPLETE lub VERIFIED oraz mecze zaplanowane
  (SCHEDULED, zakładka „Najbliższe”). Do statystyk wchodzą tylko mecze COMPLETE / VERIFIED już rozegrane.
- Reguła w jednym miejscu: SQL `public.is_public_match` / `public.is_public_stats_match` (063), TypeScript
  `lib/matches/visibility.ts`. Karta ukrytego meczu = 404.
- Stare strony Kraje (strona kraju) i Stadiony liczą tylko mecze VERIFIED (surowiej niż reguła — COMPLETE też
  pomijają); tak liczyły też usunięte 2026-12-14 strony Statystyki i Polska.
- Stare karty liczone na kodzie admina (strona osoby, karta meczu, Kluby, Miasta) filtrują ukryte mecze tylko
  w wersjach publicznych funkcji: wspólne funkcje dostają `scope: MatchScope = {}` (domyślnie wszystkie mecze — admin),
  a publiczne opakowania przekazują `{ publicOnly: true }` (`isInMatchScope`). Zapytania tylko publiczne filtrują
  przez `.or(PUBLIC_MATCH_POSTGREST_FILTER)` albo widok `v_public_matches`.
- Publiczne funkcje filtrujące ukryte mecze mają w kluczu cache `PUBLIC_VISIBILITY_CACHE_PART` — zmiana reguły
  widoczności = podbicie tej stałej (stare wpisy cache nie zostaną użyte).
- Nowa publiczna funkcja czytająca mecze: od razu z regułą widoczności (sprawdzić także liczniki i statystyki,
  nie tylko listy meczów).
- Walkowery nie wchodzą do żadnych statystyk ani do liczby meczów (karty, belki lat, nagłówki list, SQL). Na karcie
  Mecze walkower zostaje na liście (bez numeru, widok „Walkowery”); nagłówek listy podaje liczbę meczów bez walkowerów.
  Wiersz walkowera wśród rozegranych — `opacity-50 grayscale` (uwaga użytkownika 2026-12-16: `opacity-70` za słabe —
  zielona ramka wyniku i kolorowe flagi wyglądały jak zwykły mecz); w widoku Walkowery bez przygaszenia.
- Liczby drużyny (mecze, gole) liczyć z katalogu meczów, nie z wierszy zawodników — skład bywa nieznany
  (Kuwejt – Polska 1991: brak składu Kuwejtu). Gole drużyny = wynik meczu (z samobójczymi, z dogrywką, bez serii
  rzutów karnych). Piłkarze: przy niezawężonej liście (bez wyszukiwania, statusu, progu, przełączników, widoku)
  Mecze i Gole w ramce Ogólne / Występy / Gole = bilans karty Mecze; przy zawężonej — liczby zawodników z listy.

## 12) Trenerzy — zasady liczenia (karta V2, migracja 066)

- Zbiór `coaches` (`get_public_coaches_data`), logika w `lib/public/coaches/` (`coaches.ts` — bilans, `tenures.ts` —
  kadencje i numer trenera), karta `components/people/PublicCoachesV2.tsx`.
- Dwóch trenerów jednej drużyny w meczu: każdy dostaje cały mecz w bilansie (nigdy dzielenie), wiersz ma znaczek „wspólnie”.
  Ramka statystyk liczy osoby, a mecze liczone razem nie dublują się w sumach.
- Trener „w zastępstwie” (`tbl_Match_Participants.is_substitute_coach`, pole wyboru w edycji sztabu): mecz liczy się temu,
  kto go poprowadził (jak PZPN), ale nie przerywa kadencji zastępowanego. Zastępstwo to osobny wiersz chronologii.
  Za kogo — wyliczane: trener, w którego kadencji (pierwszy–ostatni mecz) zastępstwo się mieści (bez osobnego pola w bazie).
- Kadencja = kolejne mecze Polski z daną osobą; przerywa ją mecz, w którym Polskę prowadził ktoś inny (nie w zastępstwie).
  Mecz bez wpisanego trenera nie przerywa kadencji. Dni = od pierwszego do ostatniego meczu, z oboma dniami.
- Numer trenera Polski (od 2026-12-15 opisuje osobę, nie kadencję): kolejność pierwszego meczu na ławce Polski — także
  w zastępstwie. Uwaga testerów („Czemu Blaut nie ma numeru? Był oficjalnym trenerem”) i decyzja użytkownika: Blaut —
  4. (jeden mecz za Piechniczka, 1985), Ćmikiewicz — 7. (od zastępstwa za Strejlaua w 1991, choć własna kadencja
  dopiero w 1993), od Łazarka wszyscy +1 (Urban 25.). Zastępstwo nadal nie jest kadencją i nie przerywa kadencji
  zastępowanego. Wspólny debiut = wspólny numer, następny pomija zajęte miejsca (1, 1, 3 — sekcja 22; najwyższy
  numer = liczba trenerów). Trener tylko w zastępstwie (`substituteOnlyCoaches`): numer jak każdy, „Z” przy nazwisku,
  w dymku numeru „numer ma, kadencji nie”, dymek okresu „Zastępstwo” (Ćmikiewicz — „Kadencja i zastępstwo”); na
  wykresach „(Z)” i „Nr 4 · w zastępstwie”. Do 2026-12-15 numer liczył się od pierwszej własnej kadencji, a same
  zastępstwa nie miały numeru. Numer i kadencje liczone bez filtrów karty; bilans (Ogólne) i wiek (zakładka Wiek) —
  według filtrów.
- Numer trenera rywala (2026-12-08, `numberRivalCoaches`): kolejność pierwszego meczu przeciw Polsce — osoba raz, niezależnie
  od reprezentacji (Stange: NRD, potem Białoruś); wspólny debiut = wspólny numer (jak wyżej); zastępstw u rywali nie
  oznaczamy, więc numer ma każdy. Bez filtrów. Bez dopisku o brakujących latach — projektujemy wersję z pełnymi danymi
  (decyzja użytkownika). Kolumna Nr we wszystkich zakładkach Rywali (jak u Polski; sortowanie ▲ od pierwszego, ▼ od
  najnowszego); w „Wg reprezentacji” sortowanie po Nr ustawia reprezentacje według pierwszego meczu z Polską.
- Trener po obu stronach (zasada, nie wyjątek dla jednej osoby — dziś tylko Santos; liczone z danych: prowadził Polskę
  i rywala Polski): u Rywali mała flaga Polski na końcu komórki nazwiska (komputer: za okresem, telefon: za flagami
  reprezentacji; dymek „Trener reprezentacji Polski: lata”, na telefonie lata także w rozwinięciu — „Trener Polski”);
  u Polski dopisek w dymku nazwiska „Przeciw Polsce: reprezentacje (lata)” (też Kadencje). Odwrotnej flagi u Polski
  nie ma: tam flaga przy nazwisku oznacza narodowość — myliłaby się. Znak oznacza „prowadził Polskę”, nie „Polak”.
- Polak / zagraniczny: według krajów reprezentowanych (`tbl_Person_Countries` + reprezentacje z występów), nie kraju urodzenia.
- Zakładka Wiek: jedna wartość „Wiek” + kolumna „Mecz” (rok, wynik z flagami) — ▲ wiek w pierwszym meczu (najmłodsi),
  ▼ i inne sortowania: wiek w ostatnim meczu (najstarsi); wg filtrów. Daje tę samą kolejność co „wiek w każdym meczu,
  bez powtórzeń trenera”. Rywale: z lewej Nr (do 2026-12-08 kolumna „Ostatni” — rok ostatniego meczu; usunięta,
  bo powtarzała rok z kolumny Mecz, a rolę punktu w czasie przejął Nr; stary `sort=last` → domyślne), data
  urodzenia przy nazwisku, grupa „Przeciw Polsce”: Mecze i Rozpiętość (jeden mecz = „–”, na końcu).
  Polska — też wykres (2026-12-08, opis przy wykresach Trenerów); przy wykresie ramka: Kadencje · Śr. wiek (w 1. meczu
  kadencji) · Śr. długość — bez zastępstw.
- Dymek na nazwisku trenera (wszystkie zakładki): data i kraj urodzenia (historyczny, z dopiskiem obecnego), data śmierci.
- Okres przy nazwisku (Polska, zakładki z liczbami — Ogólne, Bramki, Zawodnicy, Kartki, Karne i ET; 2026-12-07): lata
  kadencji w nawiasie za flagą, mniejszą szarą czcionką (`periodsOfTenures` — własne kadencje, a gdy ich brak —
  zastępstwa; stykające się lata łączone, kilka po przecinku), dymek z datami; bez filtrów, jak numer. Telefon — na
  początku linijki w rozwinięciu (nie kolumna). Kadencje — tak samo, okres danej kadencji (dawniej kolumna „Okres”);
  Wiek ma własne kolumny. Rywale (Ogólne, Bramki) — tak samo, lata pierwszego i ostatniego meczu przeciw Polsce (wg filtrów; dawniej kolumna „Okres”).
  „Wg reprezentacji” — lata meczów reprezentacji z Polską tak samo przy jej nazwie (do 2026-12-08 osobna komórka
  przesuwała liczby o kolumnę); kolumna Nr wiersza reprezentacji pusta, na telefonie — jej miejsce na liście; wygląd
  wiersza grupy — sekcja 18 („Wiersze grup”, `kvGroupRowClass`).
- Przebudowa na wzór Piłkarzy (2026-12-02, ustalenia zaakceptowane). Zakładki: Polska — Ogólne · Kadencje (do 2026-12-20 „Kadencje” — zmiana użytkownika: nazwa mówi, co jest w wierszach, a tabelę można sortować po Długości i Meczach; w adresie dalej `tab=chronology`) · Bramki ·
  Zawodnicy · Kartki · Karne i ET · Wiek; Rywale — Ogólne · Bramki · Wiek (bez kartek, karnych
  i zawodników rywali; Karne i ET usunięte 2026-12-08, decyzja użytkownika — po kilka serii i dogrywek; serie, dogrywki
  i karne rywali Polski mają trafić do karty Rywale (do 2026-12-23 „Kraje”), TODO.md; stary `coachMode=rivals&tab=decide` → Ogólne). Pasek „Pokaż”: widok zmienia zestaw kolumn (Ogólne: Wszyscy · „Też piłkarz” — Rywale: Wszyscy · „Wg reprezentacji” · „Też piłkarz”, sekcja 18 „Dwie role”;
  Bramki: Bilans · Atak · Obrona · Strzelcy (tylko Polska); Zawodnicy: Wszyscy · Ulubieni · Kapitanowie · Debiuty; Kartki: Polska · Polska a rywal; Karne i ET (tylko Polska): Karne Polski · Karne rywala · Dogrywki i serie (2026-12-08: Seria karnych i Dogrywki
  połączone — 4 serie i 3 dogrywki od 1987 r.; stary `view=shootout` → Dogrywki i serie); Kadencje: Wszystkie ·
  Pierwszy mecz (`view=firstMatch`, 2026-12-21)), przełączniki łączą się z każdym widokiem: Polacy / Zagraniczni (tylko Ogólne), progi „>1” / „>5” (Rywale bez „>5”;
  Rywale → Wiek bez progów od 2026-12-08 — wiek to fakt, nie wskaźnik z małej próby; u Polski >5 w Wieku zostaje, odsiewa zastępstwa i epizody);
  Kartki bez „Po 1970” (2026-12-08, decyzja użytkownika): zakładka zawsze liczy tylko mecze od 31 maja 1970 r. (wcześniej
  kartek nie było, takie mecze tylko zaniżały średnie; trenerzy bez meczu od tego dnia znikają z zakładki) — informacja
  w dymkach obu widoków, kolumny Mecze, liczby Trenerzy w ramce i pod wykresem; stary `since1970=1` w adresie pomijany. Kadencje bez przełączników; Rywale — bez Polaków / Zagranicznych (2026-12-02). Polacy /
  Zagraniczni tylko w Polska → Ogólne (2026-12-08, decyzja użytkownika; najpierw 2026-12-07 zniknęli z Zawodników):
  zagranicznych trenerów kilku, obie grupy porównuje wykres „Polacy a zagraniczni”; w innych zakładkach `nat` z adresu
  pomijany (wraca po powrocie do Ogólnych). Progi „>1” / „>5” zostają wszędzie (procenty u trenera z 1 meczem — 100%). Zmiana widoku = kolejność domyślna; przełączniki zostają (także przy „Wszyscy”, sekcja 18).
  Stare adresy: `tab=debuts` → Zawodnicy / Debiuty, `view=polish|foreign` → przełącznik (`nat=pl|zag`), `view=tenure` → Kadencje.
- Kolumny: Ogólne — bilans + „% zw.” (zwycięstwa / mecze) obok Pkt/mecz; Bramki (2026-12-08: jeden szeroki
  widok „Wszyscy” — 9 kolumn — podzielony na trzy, wariant wybrany przez użytkownika): Bilans — Mecze · + · − · +/− ·
  Gole/mecz (obie drużyny, z wyniku); Atak — Mecze · + · Zdob./mecz · Bez gola; Obrona — Mecze · − · Strac./mecz ·
  Czyste konta (Bez gola / Czyste konta — % meczów, liczba w dymku). Domyślne sortowanie po liczbie (Bilans +/−, Atak +,
  Obrona −; jak Strzelcy po Golach, Ulubieni po Występach — po średniej / procencie na górze byliby trenerzy jednego
  meczu); Strzelcy — Mecze · + · Strzelcy (ilu różnych, 2026-12-08) · Najlepszy strzelec (remis w golach:
  więcej goli w meczach o stawkę, potem alfabetycznie po nazwisku; „+X” = ilu jeszcze ma tyle samo goli) · Gole · % goli
  (jego gole / gole drużyny z wyników — także samobóje rywali i mecze bez wpisanych strzelców), rozwinięcie — ranking
  strzelców trenera (miejsce ex aequo wg goli, gole, % goli; wiersz → strona zawodnika), ramka Trenerzy · Strzelcy · Gole; Zawodnicy — Mecze · Zawodnicy (różni, którzy zagrali) ·
  1. skład: Rotacja składu · Wiek składu (2026-12-08: średni wiek zawodników 1. składu w dniu meczu, z dat urodzenia;
  pierwsze kliknięcie — od najmłodszego); Ulubieni (2026-12-07, pomysł użytkownika) — Mecze · Ulubiony zawodnik (najwięcej meczów trenera, w których
  zagrał choćby minutę; remis — więcej meczów w 1. składzie, potem alfabetycznie; „+X” = ilu jeszcze tyle samo) · Występy ·
  % meczów (z meczów z wpisanym składem), rozwinięcie — wszyscy zawodnicy trenera (miejsce ex aequo wg występów,
  występy z 1. składem / z ławki w dymku, % meczów; wiersz → strona zawodnika); Kapitanowie — Mecze · Kapitanowie (różni) · Główny kapitan (najczęściej z opaską; remis — ten, który nosił
  ją później, „+X” = ilu jeszcze tyle samo, 2026-12-08) · Z opaską (% meczów z wpisanym kapitanem), rozwinięcie — ranking
  kapitanów (miejsce ex aequo wg meczów z opaską, „C” + liczba, % meczów; wiersz → strona zawodnika; 2026-12-08 zamiast
  listy meczów); Debiuty — Mecze · Debiutanci · Gole (w meczu debiutu) · Na mecz, rozwinięcie — jeden wiersz na mecz
  (liczba debiutantów i ich gole), pod spodem nazwiska z golami (odnośniki do zawodników; 2026-12-08 zamiast wiersza
  na debiutanta z powtarzanym meczem); Zmiennicy (2026-12-22, „nos do zmian” — decyzja użytkownika; `view=subs`) — Mecze ·
  Zmiennicy: Gole · Asysty · % goli (część goli drużyny za trenera, gole drużyny z wyników jak % goli w Strzelcach) · Pkt
  (punkty dzięki golom zmienników — wynik meczu a wynik bez ich goli, `benchResult` w lib/public/matches/squad.ts, ta
  sama zasada co Mecze → Skład → Zmiennicy; dymek — w ilu meczach porażka → wygrana, remis → wygrana itd.), na start
  ▼ po Pkt (remis — więcej goli zmienników); dane z rekordów piłkarzy Polski (`isStarting === false`, jak Piłkarze →
  Gole → Z ławki; sumy zgodne z Mecze → Skład: 131 goli, 79 asyst, 77 pkt); kafelki Trenerzy · Gole zmienników · Punkty
  z ich goli (każdy mecz raz); rozwinięcie — mecze z golem albo asystą zmiennika (gole, asysty — na telefonie tylko
  w linijce zawodników, „+2 pkt” z dymkiem „bez goli zmienników 1:1 — remis; z nimi 2:1 — wygrana”), pod spodem
  zmiennicy z ikonami goli i asyst; wykres (2026-12-23) — §18 (Trenerzy → Zawodnicy → Zmiennicy); bez Jedenastki; Kartki (2026-12-08; kartki = żółte z drugą żółtą + bezpośrednie czerwone) →
  Polska — Mecze · Żółte (z drugą żółtą) · Czerwone · Kartki/mecz · Bez kartki (% meczów bez kartki Polski, liczba
  w dymku; jak Czyste konta), domyślnie po Żółtych; → Polska a rywal — Mecze · Kartki: Polska · Rywal · +/− (Polska minus
  rywal, ze znakiem, bez koloru) · Czerwone: Polska · Rywal, domyślnie po +/− (od największej — Polska z największą
  nadwyżką kartek na górze). Porównanie z rywalem w tych samych meczach (ci sami sędziowie, ta sama epoka) — sama liczba
  kartek na mecz rośnie z dekady na dekadę (Polska: lata 90. ok. 1,3, lata 20. ok. 1,9), więc Kartki/mecz porównuje
  bardziej epoki niż trenerów. Kolumny o tym samym napisie w dwóch grupach (Polska / Rywal) mają `short` — napis na
  telefonie (nagłówek kolumny zmiennej, linijka nad rozwinięciem): Kartki PL, Kartki ryw., Czerw. PL, Czerw. ryw.;
  Karne Polski — Karne · Gole · Obronione · Spudłowane · Skuteczność (karne w czasie gry); Karne rywala (2026-12-08) —
  te same kolumny dla karnych podyktowanych przeciw Polsce, Obronione = przez bramkarza Polski; Dogrywki i serie —
  Dogrywki: Dogrywki · Z · R (dalej karne) · P | Seria karnych: Serie · Wygrane · Przegrane, domyślnie po Dogrywkach.
  Wszystko wg filtrów.
- Źródła: bilans, bramki, serie i dogrywki — zbiór `coaches` + katalog meczów (seria = `PENALTIES` / `EXTRA_TIME_AND_PENALTIES`,
  wynik serii z `homeShootoutGoals`/`awayShootoutGoals` po stronie trenera; dogrywka = `EXTRA_TIME` /
  `EXTRA_TIME_AND_PENALTIES` / `GOLDEN_GOAL`, Z/R/P z wyniku meczu). Zawodnicy, kapitanowie, kartki i karne w meczu —
  `players-poland` (pobierany dopiero na Zawodnikach, Kartkach i „W meczu”); kartki rywala (żółte i czerwone) —
  `players-rivals` (Kartki i Karne rywala — także karne rywala w czasie gry). Debiut = pierwszy występ zawodnika (jak karta Piłkarze, bez filtrów), przypisany trenerowi(-om) meczu debiutu.
  W widokach Karne i ET lista tylko trenerów z co najmniej jednym zdarzeniem.
- Trzy liczby: Ogólne Polski — Trenerzy · Polacy · Zagraniczni; Rywale → Ogólne — Trenerzy · Reprezentacje · Mecze (zamiast „Polacy”, 2026-12-03:
  bez zawężenia listy — mecze w zakresie filtrów jak karta Mecze, przy wyszukiwarce / progu — mecze trenerów z listy);
  Kadencje — Kadencje · Zastępstwa · średnia długość (Pierwszy mecz — Trenerzy · W 1. meczu Z-R-P, w dymku % zwycięstw
  i dla porównania % we wszystkich meczach Polski, `polandGlobalStats` · O stawkę — ilu z ilu, w dymku bilanse obu grup); Bramki → Bilans — Trenerzy · Zdob./mecz · Strac./mecz (Atak — Trenerzy · Zdob./mecz · Bez gola %, Obrona — Trenerzy · Strac./mecz · Czyste konta %); Zawodnicy —
  Trenerzy · Zawodnicy · Rotacja składu (Ulubieni: Trenerzy · Zawodnicy · Ulubiony: % meczów — ważone meczami; Kapitanowie: Trenerzy · Kapitanowie · Z opaską gł. kap.; Debiuty: Trenerzy · Debiutanci · Gole w debiucie); Kartki → Polska — Trenerzy ·
  Kartki/mecz · Czerwone, → Polska a rywal — Trenerzy · Polska/mecz · Rywal/mecz; Karne Polski — Trenerzy · Karne · Skuteczność;
  Karne rywala — Trenerzy · Karne · Obronione; Dogrywki i serie — Trenerzy · Dogrywki · Serie (Z / R / P i wygrane /
  przegrane w dymkach); Wiek — Trenerzy · Najmłodszy (w 1. meczu) · Najstarszy (w ostatnim; 2026-12-03, jak zakładka Wiek
  w Piłkarzach — nazwisko, data i rywal w dymku). Sumy z różnych meczów: każdy mecz raz (wspólne prowadzenie).
- Telefon: Nr · nazwisko · Mecze (stała) · zmienna z „Według” (na start: Ogólne — Pkt/mecz, Bramki — +/− · + · − (Bilans · Atak · Obrona, jak sortowanie domyślne),
  Zawodnicy — Zawodnicy, Ulubieni — % meczów, Kapitanowie — Kapitanowie, Debiuty — Debiutanci, Zmiennicy — Pkt zm., Kartki — Żółte / +/− (Polska / Polska a rywal), Karne Polski / Karne rywala / Dogrywki i serie — Karne / Karne / Dogrywki);
  Wiek — Wiek (stała) · zmienna; Kadencje — Nr · nazwisko · Mecze · Długość (lata i dni, oba dni włącznie); Pierwszy mecz — Nr ·
  nazwisko · wynik · zmienna (na start Pkt/mecz w kadrze). Pozostałe liczby — linijka
  nad meczami w rozwinięciu.
- Kadencje (2026-12-07): Lp · Nr · trener (okres) · Długość · Bilans (M Z R P) · Debiut. Nr = numer trenera,
  zastępstwo — numer osoby i niebieskie „Z” w kolumnie Nr (bez drugiego znaczka przy nazwisku); sortowanie po Nr = chronologicznie od początku
  kadencji (w jednym roku bywało kilku trenerów), zastępstwo pod kadencją, w której było; sortowanie także po Długości
  i Meczach.
- Kadencje → Pierwszy mecz (2026-12-21, uwaga testerów „Pierwsze mecze trenerów”, zestaw przyjęty przez użytkownika):
  wiersz = trener (osoba), jego pierwszy mecz na ławce Polski — także w zastępstwie (ta sama zasada co numer trenera;
  powrót na drugą kadencję to nie debiut; 1921 Pozsonyi i Szkolnikowski — dwa wiersze). Lp · Nr („Z” — pierwszy mecz
  w zastępstwie) · trener (bez lat kadencji przy nazwisku — tabela szeroka; lata w rozwinięciu) · Mecz (data + wynik
  w ramce) · Rozgrywki (jak w Meczach: skrót / poziom, dymek — pełna nazwa; sortowanie ▼ najpierw o stawkę) · Bramki
  pierwszego meczu + − +/− (przy równej różnicy — więcej strzelonych) · W kadrze: Mecze, Pkt/mecz (wszystkie mecze
  trenera w kadrze). O stawkę = rozgrywki inne niż towarzyskie (`competitionKey !== 'FRIENDLY'`). Bez filtrów (jak
  całe Kadencje), wyszukiwarka działa. Rozwinięcie — wszystkie mecze trenera chronologicznie od pierwszego (bez
  porządku sortowania: kolumny Bramki dotyczą tylko pierwszego meczu).
- Rozwinięcie: mecze trenera (`KvExpansion` / `KvMatchLine`), odnośnik „Strona trenera”. Komórka meczu według zakładki:
  wspólnie / „Z”, wiek (Wiek), zmiany w 1. składzie z nazwiskami w dymku i średni wiek 1. składu
  (Zawodnicy → Wszyscy), kartki Polski (Kartki → Polska; tylko mecze z kartką Polski), kartki Polski i w nawiasie
  rywala (Polska a rywal; mecze z kartką którejkolwiek strony), ikony karnych (Karne Polski; Karne rywala — karne Polski i w nawiasie
  rywala, tylko mecze z karnym rywala), „dogrywka” (telefon „dogr.”) / „złoty gol” z wynikiem po dogrywce w dymku i „karne 5:4”
  (zielone — wygrana, czerwone — przegrana) (Dogrywki i serie).
  W widokach z kartkami i karnymi — tylko mecze ze zdarzeniem. Własne rozwinięcia (ranking, nie mecze): Strzelcy, Ulubieni,
  Kapitanowie; Debiuty — mecze z debiutami, nazwiska pod meczem; Zmiennicy — mecze z golem albo asystą zmiennika,
  zmiennicy pod meczem.
- Rotacja składu (2026-12-02; do 2026-12-09 „Zmiany/mecz” — nazwa zmieniona na prośbę użytkownika, bo kojarzyła się ze
  zmianami w trakcie meczu): ilu zawodników z 1. składu nie zaczynało poprzedniego meczu trenera;
  średnia z par kolejnych meczów w tej samej kadencji (`buildPolandTenures`), oba z pełną jedenastką. Pary
  (`rotationByMatch`, decyzje użytkownika 2026-12-22, jak Mecze → Skład): mecz po meczu albo z polem „Rotacja
  w edycji” w pasku Pokaż Zawodnicy → Wszyscy (`UiState.rotEd`, `rot=ed`): mecz MŚ / ME / LN z poprzednim meczem
  trenera z tej samej edycji i fazy (§29), towarzyski i IO — z poprzednim meczem trenera; zawsze w tej samej kadencji.
  Filtry tylko ukrywają mecze (dawny łańcuch z filtrów Rozgrywki / Etap usunięty). Tryb — w kafelku, nagłówku karty,
  tytule wykresu i opisie kolumny; dymek wartości nazywa mecz porównania (`CoachExtra.comparedWith`).
  Wykres Rotacja składu — oś wspólna dla obu trybów (`rotationScaleMax`: najwyższa wartość także z drugiego trybu;
  uwaga użytkownika 2026-12-22 — skala skakała przy kliknięciu „Rotacja w edycji” i myliła); pole zmienia słupki, nie oś.
  Nie zależy od liczby meczów (w odróżnieniu od „zawodnicy / mecze”), liczy tylko 1. skład (liczba zmienników zależy
  od przepisów epoki). Jeden mecz — „–” (na końcu). Pierwsze kliknięcie — od najmniejszej (najstabilniejszy skład).
  Mecz w rozwinięciu — „7 nowych” (1 nowy, 2 nowi; decyzja użytkownika 2026-12-22, wcześniej „7 zmian” — myliło się
  ze zmianami z ławki); tytuły i dymki też „nowi w 1. składzie”, nie „zmiany”.
  Mecz w rozwinięciu bez porównania — „–” z dymkiem (prośba użytkownika 2026-12-22, wcześniej pusta komórka): pierwszy
  mecz kadencji (w edycji — pierwszy mecz trenera w fazie edycji), brak pełnego 1. składu w danych albo mecz porównania
  bez niego (`RotationGap`). Dwie kadencje (Piechniczek 1981–1986, 1996–1997) — przerwa między nimi nie
  jest porównywana, średnia łączy pary z obu.
  Ramka: średnia ważona parami meczów. Uwaga: przy 1–2 meczach Rotacja składu i Z opaską są przypadkowe — przełącznik „>5”.
- Później: oś czasu kadencji (wykres).

## 13) Miasta i stadiony (karta V2, migracje 069 i 106)

- Jedna karta pod dwoma adresami: `/cities` (tryb Miasta) i `/stadiums` (tryb Stadiony); przełącznik pod tytułem zmienia
  adres. W menu jeden przycisk „Miasta i stadiony” (aktywny na obu adresach — pole `also` w `PublicTopMenu`).
  Logika w `lib/public/venues/`, karta `components/venues/PublicVenuesV2.tsx`, części wspólne `venueParts.tsx`, zakładka
  Urodzeni `VenueBirthsTab.tsx` (z Rywali — `countryParts.tsx`: ramka tabeli, wynik z flagami, progi „>1” / „>5”).
- Od 2026-12-30 na szkielecie kart Rywale / Kluby (`KvHeadGroup`, `KvHeadCount`, `KvMobileSort`, `KvExpansion`,
  `kvGroupRowClass`; stare `KvTable` / `KvSortHeaderGroup` / `<details>` usunięte z karty). Układ (decyzje
  użytkownika 2026-12-30): wspólne zakładki raz dla obu trybów — **Ogólne** · **Frekwencja** · **Zawodnicy** (ikona
  koszulki) i **Urodzeni** tylko w Miastach.
- **Ogólne** (tabela 9 punktów zaakceptowana 2026-12-30) — liczy się z samego katalogu meczów (rozegrane, statystyczne,
  bez walkowerów); kraj miejsca = kraj z dnia meczu (Moskwa raz pod ZSRR, raz pod Rosją — dwie flagi, kraje z latami
  w dymku nazwy). Katalog od formatu 2 ma kod FIFA kraju rozegrania.
  Pokaż: Wszystkie · Wg krajów · **Wg miast** (tylko Stadiony; wszystkie miasta, także z jednym stadionem) · **Pierwszy
  mecz** · ☐ Polskie · ☐ Zagraniczne · ☐ >1 · ☐ >5. Polskie / Zagraniczne (2026-12-30, jak w Klubach; adres
  `loc=pl|foreign`, `venueLocationOf`): kraj miejsca w dniu meczu — ten sam co flaga w wierszu (kod FIFA `POL`;
  miasto polskie przed wojną, dziś w innym kraju — Polskie), jedno wyklucza drugie; liczą z tych samych meczów tabela,
  wykres i ramka (Polskie: 29 miast, 248 meczów; Zagraniczne: 172 miasta w 82 krajach, 325 meczów), w Pierwszym meczu —
  kraj pierwszego meczu. >1 / >5 — więcej niż 1 / 5 meczów w miejscu, jedno wyklucza drugie; adres `min=1|5`.
  Kolumny: Lp · nazwa (flagi, okres w nawiasie — daty w dymku) · Bilans Polski: Mecze · Z · R · P · % zw. · Bramki
  Polski: + · − · +/− · Pkt/mecz. Średniej frekwencji tu nie ma (decyzja 2026-12-30 — przeniesiona do zakładki
  Frekwencja). Jedna kolumna liczby na początku: Miasta → Wszystkie — **Stadiony** (stadiony miasta, w dymku mecze na
  każdym); Wg krajów — **Miasta** / **Stadiony** w grupie; Wg miast — **Stadiony** w grupie (w wierszach w środku grup
  puste pole; z tą kolumną nazwa od 12 rem — tabela mieści się przy 1280 px). Na start ▼ Mecze, przy równych — Pkt/mecz;
  inna kolumna — przy równych więcej meczów, potem nazwa. Grupy na start zwinięte, w nagłówku „83 kraje” / „201 miast”.
  Stadion w wierszu (od 103, §32): krótka nazwa, ikona dawnych nazw (zegar ze strzałką wstecz, `KvFormerNamesIcon`;
  decyzja 2026-12-30 zamiast dopisku „1 dawna nazwa” — we wszystkich widokach, tylko komputer; dymek „Dawna nazwa / Dawne
  nazwy w meczach na liście:” i nazwy z latami, każda w linijce; telefon — linijka „Dawne nazwy” nad meczami
  w rozwinięciu) i szary dopisek z miastem (w grupie miasta — bez niego); pełna nazwa — w dymku. Bez dopisku „· stary
  stadion” (decyzja 2026-12-30: mylił, jakby cały wiersz był starym obiektem) — podział na stary i nowy obiekt jest
  w rozwinięciu, lata starego — w dymku nazwy. Przy
  braku miejsca najpierw ucina się dopisek (`shrink-[100000]` — przy małym współczynniku nazwa traciła ułamek piksela
  i dostawała „…”), potem nazwa. Pole „Szukaj” — nazwa, krótka i dawna nazwa stadionu, miasto stadionu, kraj z dnia meczu.
  Rozwinięcie: miasto z kilkoma stadionami — na górze stadiony z latami i bilansem (od najnowszego); stadion z kilkoma
  nazwami albo starym i nowym obiektem — kolejne nazwy z dnia meczu (`VenueRow.parts`, `splitVenueParts`; stadion
  z meczami tylko na starym obiekcie — jedna pozycja „· stary stadion”, np. Stadion Widzewa 1990–2010); mecze od
  najnowszego (przy sortowaniu po statystyce z odpowiednikiem w meczu — z największą wartością na górze), w Miastach przy
  meczu stadion z dnia meczu, w Stadionach — nazwa z dnia meczu, gdy stadion miał kilka; w Miastach na dole „Strona
  miasta →”. Telefon: Lp · nazwa · Mecze + kolumna zmienna z „Według” (na start Pkt/mecz); stadion bez dopisku z miastem
  (nazwa i tak się nie mieści), pełna nazwa z miastem w linijce nad meczami.
  **Pierwszy mecz** (jak w Rywalach, §14): Nr (kolejność pierwszych meczów w całej historii — `buildFirstVenueRows` +
  `numberInOrder`, §22) · miejsce · Pierwszy mecz (data, wynik z flagami) · Rozgrywki · Rywal · Mecze (cała historia);
  filtry wybierają, czyje pierwsze mecze widać, liczby i rozwinięcie są z całej historii. Na start ▲ Nr. Ramka: Miasta /
  Stadiony · 1. mecz wygrany (%) · Ostatnie nowe / Ostatni nowy (rok, w dymku miejsce i mecz). Telefon: Nr · miejsce ·
  data · wynik. Kolory dekad tylko w tym widoku (dekada pierwszego meczu); w pozostałych wiersze to miejsca.
  Ramka pozostałych widoków: Miasta · Kraje · Mecze / Stadiony · Miasta · Mecze.
  Wykres (ikonka, `RivalsBarsChart`): Wszystkie — 20 miejsc z największą liczbą meczów (odcinki Z / R / P; powtórzona
  krótka nazwa stadionu z miastem w nawiasie; przy Polskie / Zagraniczne tytuł „… w Polsce” / „… za granicą”).
  Kliknięcie — wiersz w tabeli. Pierwszy mecz bez wykresu (decyzja 2026-12-30: wykres nowych miejsc według dekad
  usunięty; adres z `as=chart` otwiera tabelę).
  **Mapa miast i stadionów** (`KvCityDotMap`, decyzje 2026-12-30; zrobiona 2026-12-30 w Ogólne → Wszystkie, oba tryby;
  Frekwencja — średnia, później): kropka = miasto albo stadion (decyzja użytkownika 2026-12-30: stadiony jako mapa
  trybu Stadiony, nie jako miara mapy miast — 171 z 201 miast ma jeden stadion, mapa liczby stadionów była prawie
  jednolita) we współrzędnych miasta z bazy; stadiony nie mają własnych (`tbl_Stadiums`: nazwa, miasto, krótka
  nazwa) — i nie trzeba: Narodowy i stadion Legii dzieli ok. 2 km, na mapie Polski ok. 2 px. Pole ∝ liczbie meczów
  (`lib/public/maps/cityDots.ts`:
  największa 22 px, na telefonie 14 px, najmniejsza 3 px; legenda 1 · 10 · najwięcej), duże pod małymi (Katowice
  widać na Chorzowie), jeden kolor (`--kv-map-4`, półprzezroczysty), kraje bez kolorów (podkład, dzisiejsze granice).
  Ujęcia Europa (na start) · Świat · Polska (województwa, to samo rzutowanie co ścieżki — `POLAND_MAP_PROJECTION`
  ze `scripts/build-poland-voivodeships-map.mjs`; w ujęciu Polska tylko miasta dzisiejszej Polski, mapa obok
  zestawienia); belka „Na mapie” z jedną nazwą — Mecze (`KvChartNameBar on="map"`). Ta sama lista co tabela (filtry,
  Polskie / Zagraniczne, „>1” / „>5”, wyszukiwarka). Najechanie — pole w rogu mapy i pod mapą; kliknięcie — wybór
  (reszta przygaszona), pod mapą szczegóły: Mecze · Bilans · Pkt/mecz, a dalej w Miastach listy Stadiony (link do
  Meczów z filtrem stadionu) i Mecze (od najnowszego), „Strona miasta →”; w Stadionach — miasto, liczba stadionów
  w mieście, dopisek „Pozostałe: …” (ten sam punkt mapy), dawne nazwy, mecze (nazwa z dnia meczu, gdy inna), „Mecze
  na stadionie →” i „Strona miasta →”. Stadiony jednego miasta jeden na drugim (duży pod spodem — tarcza), każdy do
  wybrania z zestawienia; ta sama krótka nazwa w kilku miastach — z miastem w nawiasie (jak na wykresie), kolumna
  nazwy szersza (`wideNames`). Spoza kadru — „Poza mapą Europy: N …” / „Poza Polską: N …” z przyciskiem szerszego
  ujęcia; bez współrzędnych — kafelki pod listą. Adres: `as=map`, `mregion=world` / `poland`; forma
  niezapamiętywana (ikona mapy zawsze od Europy).
  Migracja 106: `tbl_Cities.latitude` / `longitude` (WGS84, obie albo żadna)
  i `wikidata_id` (jedna pozycja = jedno miasto). Nowe miasta — współrzędne z Wikidata przy zapisie w adminie
  (`lib/wikidata/cities.ts`, `coordinatesForNewCity` w `app/admin/cities/actions.ts`; formularz Miasta i okienka
  „Nowe miasto” w meczu, klubie, osobie i imporcie). Kolejność: identyfikator zapisany przy mieście → link z sekcji
  [MIASTA] pliku importu (ukryte pole `wiki_link`; tylko miejsce o tej nazwie) → artykuł polskiej Wikipedii o nazwie
  z bazy → wyszukiwanie w Wikidata (pl, potem en). Kandydat odpada, gdy to kraj / stan / prowincja / jednostka
  administracyjna (P31 i początek opisu), nie ma współrzędnych na Ziemi, leży w innym kraju albo — w Polsce — w innym
  województwie. Kilka pasujących: województwo, potem artykuł w polskiej Wikipedii; dalej nic się nie zapisuje
  (komunikat). Trafienie z artykułu przy innych miejscach o tej nazwie w kraju (np. „Hershey” — wieś w Nebrasce, mecz
  w Pensylwanii) — zapis z ostrzeżeniem, które wymienia pozostałe. Identyfikator innego miasta — w okienku najpierw
  ostrzeżenie o duplikacie, zapis bez identyfikatora. Błąd Wikidata nie blokuje zapisu (komunikat). Zapytania jedno
  po drugim, przy 429 jedno czekanie (Retry-After, najwyżej 8 s) na całe wyszukiwanie. Strona miasta: współrzędne
  i identyfikator (podgląd z linkami do mapy OSM i Wikidata, pola w trybie edycji) oraz „Pobierz z Wikidata”
  (inne miejsce — wpisać jego identyfikator i pobrać). Kontrole → „Współrzędne miast” (`lib/admin/cityCoordinatesCheck.ts`):
  miasta meczów i miasta urodzenia reprezentantów Polski (zawodnik kadry meczowej Polski) bez współrzędnych, bez
  szkiców PARTIAL; wiersz prowadzi do strony miasta.
  Wypełnienie (107, 2026-12-30): 446 miast — miasta meczów (także szkiców) i miasta urodzenia reprezentantów Polski.
  Identyfikator: artykuł polskiej Wikipedii o nazwie z bazy; strona ujednoznaczniająca albo brak artykułu — wyszukanie
  w Wikidata, a przy kilku kandydatach — artykuł o piłkarzu urodzonym w tym miejscu (link do konkretnej wsi) albo stadion
  meczu. Każdy punkt sprawdzony na kształtach mapy serwisu (world-atlas 1:50 mln z podziałem Wielkiej Brytanii; kraj
  miasta, w Polsce — województwo; miasta nadmorskie do 15 km „w morzu” — przyjęte). Wyjątki przyjęte świadomie:
  Jerozolima (Stare Miasto — na mapie w granicach Palestyny), Serravalle (San Marino na mapie 1:50 mln uproszczone).
  Drugie sprawdzenie — typ pozycji (P31): miasto o nazwie kraju dostawało kraj (Andora, Gwatemala, Kuwejt, Luksemburg
  — zamienione na stolice), Queretaro — stan zamiast miasta; przy nowych miastach odrzucać kraj / stan / prowincję.
  Sprawdzenie po kraju nie łapie tej samej nazwy w jednym kraju (Hershey: Nebraska zamiast Pensylwanii — poprawione
  po przejrzeniu listy); przy nowym mieście meczu porównać z miejscem stadionu.
  Walentynowo (Józef Dankowski; dwie wsie, źródła nie rozstrzygają) — wieś w kujawsko-pomorskim według użytkownika;
  107 wpisuje też województwo.
  Zbiory publiczne (108): katalog meczów format 8 — miasto `[id, name, voivodeship, todayCountryIdx, lat, lon]`,
  `PublicMatch.venueCityLat` / `venueCityLon`; `player-birthplaces` format 3 — miasto `[…, countryFifa, lat, lon]`,
  `BirthCity.lat` / `lon`. 4 miejsca po przecinku (ok. 10 m), null = brak; bez pola serwer rzuca „nałóż migrację 108”.
- **Frekwencja** (oba tryby, `tab=attendance`; układ i tabela 9 punktów zaakceptowane przez użytkownika 2026-12-31) —
  ten sam szkielet co Ogólne, liczona z meczów z liczbą widzów (`hasVenueAttendance`, `venueAttendance` w
  `lib/public/venues/venues.ts`): mecz bez liczby (null) się nie liczy, mecz z 0 widzów (8 meczów, wszystkie
  2020–2021) — tylko z polem ☐ „Z meczami bez kibiców” (adres `empty=1`; bez niego np. Reggio Emilia znika z listy).
  Pokaż: Wszystkie · Wg krajów · Wg miast (tylko Stadiony) — bez Pierwszego meczu · ☐ Polskie · ☐ Zagraniczne · ☐ >1 ·
  ☐ >5 · ☐ Z meczami bez kibiców; „>1” / „>5” liczy mecze z liczbą widzów. Kolumny: Lp · nazwa · Mecze (z liczbą
  widzów) | Widzowie: **Średnio** · Rekord · Najmniej · Razem; w Miastach → Wszystkie bez kolumny Stadiony (Wg krajów /
  Wg miast — liczba w grupie jak w Ogólnych). Na start ▼ Średnio; Rekord tylko ▼, Najmniej tylko ▲ (`FIXED_DIR`, jak w Mecze → Frekwencja), przy równych
  Mecze — średnia. Rekord i Najmniej to jeden mecz — w dymku liczba widzów, mecz, data i stadion; Średnio / Razem —
  „z N meczów”. Rozwinięcie: miasto z kilkoma stadionami — stadiony z tymi samymi kolumnami (kolejność jak tabela),
  stadion z kilkoma nazwami — nazwy po kolei; mecze **po kolei od pierwszego** (widać zmiany trybun, np. Śląski: 80 tys.
  w 1981, 7 tys. w 1998, 53 tys. w 2018), przy meczu liczba widzów pogrubiona. Ramka: Miasta / Stadiony · Średnio ·
  Rekord (mecz w dymku). Telefon: Mecze + kolumna zmienna z „Według” (na start Średnio).
  Wykres (Wszystkie, `RivalsBarsChart`): 20 miejsc; „Na wykresie” Średnio i rekord (pełny słupek średniej na bladym tle
  rekordu — `RivalsBarRow.background`, legenda `backgroundLegend`, przezroczystość 0,38 dla ciemnego motywu) · Razem
  (adres `ashow=sum`); oś skrócona („10 tys.”, „1 mln” — `tickFormat`). Mapa: kropki jak w Ogólnych, pole wg „Na
  mapie” Średnio · Razem; szczegóły pod mapą — kafelki Średnio · Rekord · Razem, w Miastach listy Stadiony (Mecze ·
  Średnio) i Mecze (po kolei, z liczbą widzów). Legenda kropek przy wartościach od 1000 — okrągłe progi z szeregu
  1 · 2 · 5 × 10ⁿ (`dotLegendValues`, np. 5000 · 20 000 · 98 513).
- **Zawodnicy** (oba tryby, `tab=players`; układ i tabela 9 punktów zaakceptowane przez użytkownika 2026-12-31; moduł
  `components/venues/VenuePlayersTab.tsx` na wzór Rywale → Zawodnicy, §14) — te same mecze co w Ogólnych; liczą się mecze,
  w których zawodnik zagrał (sama ławka nie), gole bez samobójczych i serii karnych. Pary liczy wspólny kod Rywali
  (`lib/public/countries/players.ts`: od 2026-12-31 `PlayerPair<R>` z polem `row` — rywal albo miejsce, `PairRow` =
  klucz, nazwa, mecze; `pairsByRow`). Zbiory po otwarciu zakładki (`PublicVenuesTable`): `players-poland`,
  `players-rivals` w ich widoku i na boisku „Rywale”, `match-summary` (strzelcy rywali) tylko w Wszyscy,
  `player-clubs-poland` — Jedenastka Polaków. Stan zakładki osobno (`VenuePlayersUi`, w adresie tylko przy otwartej
  zakładce; Polskie / Zagraniczne — `loc` w stanie zakładki). Pokaż: Wszyscy · Polacy · Zawodnicy rywali · ☐ Polskie · ☐ Zagraniczne ·
  ☐ >1 · ☐ >5 (Wszyscy — mecze w miejscu, pary — mecze zawodnika w tym miejscu; u rywali najwięcej 4 — „>5” pusty).
  **Wszyscy** — wiersz = miejsce: Mecze · Polacy: Zawodnicy ▼ · Strzelcy · Rywale: Strzelcy (w dymkach 5 osób);
  rozwinięcie: linijka „Strzelcy rywali: …” (w Stadionach ze skrótem „Jedenastka →”), Polacy w miejscu (od meczów, przy sortowaniu po
  Strzelcach — od goli), w Miastach „Strona miasta →”. **Polacy** / **Zawodnicy rywali** — wiersz = para („5888 par ·
  zawodnik i miasto”; rekord w wierszu miejsca odpadł — ex aequo w 184 z 201 miast): zawodnik (przy rywalu flaga
  reprezentacji z dnia meczu) · miejsce (flaga, nazwa, przy stadionie szary dopisek z miastem; telefon — w drugiej
  linijce) · lata · Mecze · Gole ▼ · Asysty · Bilans Polski Z · R · P; rozwinięcie — mecze zawodnika w miejscu,
  „Strona zawodnika →”. Szukaj w parach — miejsce albo nazwisko („Szukaj:
  miasto, zawodnik…”). Ramka: Wszyscy — Polacy · Strzelcy Polski · Strzelcy rywali; Polacy — Zawodnicy · Najwięcej
  meczów · Najwięcej goli; Zawodnicy rywali — Zawodnicy · Strzelcy · Najwięcej goli Polsce. Telefon jak w Rywalach.
  Kolory dekad tylko w parach. Ikonka Jedenastka zamiast wykresu i mapy — **tylko Stadiony → Wszyscy** (decyzja
  użytkownika 2026-12-31, po pierwszej wersji z boiskiem w Wszyscy i w Zawodnikach rywali obu trybów: w Miastach boisko
  niepotrzebne — miasto to kilka stadionów; boisko w widoku par było niespójne), pod „Pokaż” druga belka **„Na boisku:
  Polacy · Rywale”** (`eteam=rival` tylko przy otwartym boisku; ikonka, skrót i zmiana widoku — zawsze Polacy):
  Polacy — najczęściej grający na stadionie (z klubami); Rywale — **jedenastka rywali z flagą reprezentacji przy każdym
  nazwisku** (pomysł użytkownika: na stadionie grały różne drużyny — na Narodowym 38 — flagi zawsze, także na Wembley
  z samą Anglią, żeby układ nie skakał; w Rywale → Zawodnicy bez flag), z prawej gole rywali. Przełącznik — stadion:
  krótka nazwa, miasto w dopisku (nazwa z miastem w nawiasie się ucinała). Pary (Polacy, Zawodnicy rywali) bez Jedenastki
  i bez skrótu do niej.
- Zakładka Urodzeni (tylko Miasta): zbiór `player-birthplaces` + piłkarze Polski, pobierane dopiero po wejściu na zakładkę;
  kraj urodzenia z dnia urodzenia; liczą się zawodnicy z co najmniej jednym występem wg filtrów.
  Format 2 (077): miasto `[id, name, voivodeship, countryName, countryFifa]` (format 3 (108): + `lat`, `lon`) —
  województwo (dzisiejsze, np. 'Śląskie') i dzisiejszy kraj miasta (tylko gdy brak województwa, np. Lwów → Ukraina);
  używa go mapa „Skąd pochodzą” w Piłkarzach.
  Od 097 zbiór ma też rywali Polski urodzonych w Polsce (Piłkarze → Rywale → „Urodzeni w Polsce”); zakładka Urodzeni
  i mapa biorą tylko reprezentantów Polski (`buildBirthEntries`, mapa tylko w trybie Polska), więc nic się tu nie zmienia.
  Od 2026-12-30 na szkielecie karty (moduł `VenueBirthsTab`, stan pod `tab=births`); tabela 9 punktów zaakceptowana
  2026-12-31 (decyzje użytkownika: Polskie = reguła „Urodzeni w Polsce”, w Wg województw grupa „Poza dzisiejszą
  Polską”, mapa województw mimo podobieństwa do „Skąd pochodzą”):
  - Widoki **Wszystkie** · **Wg krajów** (kraj z dnia urodzenia) · **Wg województw** (`groupBirthplacesByVoivodeship`:
    dzisiejsze województwo; miasta bez województwa w dzisiejszej Polsce — „Bez województwa”; reszta — „Poza dzisiejszą
    Polską”; obie grupy zawsze na końcu, bez numeru, przygaszone, nie liczą się do „16 województw” w nagłówku). W grupach
    kolumna Miasta (w kraju / w województwie). Na start ▼ Piłkarze; telefon — Piłkarze + kolumna zmienna (Występy).
  - Przełączniki **Polskie** / **Zagraniczne** (`loc=pl|foreign`, wykluczają się) — `isBornInPoland` na piłkarzach
    (`filterBirthEntries`, przed grupowaniem): w Polsce w dniu urodzenia albo w mieście, które dziś leży w Polsce
    (Lwów 1930, Bytom 1930); działają też na mapach.
  - Wiersz miasta: flagi, nazwa, okres gry urodzonych tam piłkarzy „(1921–2026)” (`fromYear` / `toYear` z lat występów
    w filtrach; na telefonie w podsumowaniu „Lata w kadrze”). Dymki: Piłkarze — 5 z największą liczbą występów; Występy —
    „Średnio na piłkarza: X,X”; Gole — 5 najlepszych strzelców. Rozwinięcie miasta — piłkarze od największej liczby
    występów: nazwisko (†), rok urodzenia (dymek — pełna data; telefon „ur. RRRR”), lata w kadrze, występy, gole;
    „Pokaż więcej”, na dole „Strona miasta →”. Wyszukiwarka: miasto albo zawodnik („Szukaj: miasto, zawodnik…”).
  - Mapy (tylko ikoną, nie zapamiętywane; w Wg krajów bez ikony mapy), belka **„Na mapie: Piłkarze · Występy · Gole”**
    (`mshow`): Wszystkie — `KvCityDotMap` z kropkami miast, na start ujęcie Polska (`mregion`), flaga dzisiejszego
    kraju, w dymku „W dniu urodzenia: …” gdy inny; Wg województw — `KvPolandMap` (dzisiejsze województwa, rozwinięcie —
    miasta z piłkarzami), „Poza dzisiejszą Polską” jako kafelek pod mapą.

## 14) Rywale (karta V2, do 2026-12-23 „Kraje”; migracja 070)

- Nazwa (decyzja użytkownika 2026-12-23): karta odpowiada na pytanie „z kim” — wiersz to reprezentacja rywala
  (Anglia, Szkocja, Walia to osobne drużyny, ZSRR liczony z Rosją), filtry nazywają się „Rywal” i „Konfederacja
  rywala”. Kraj w innych znaczeniach ma swoje karty: miejsce meczu — Miasta i stadiony (i Okrągłe liczby → Miejsca),
  kraj urodzenia — Piłkarze, kraj klubu — Kluby, kraj sędziego — Sędziowie, kraj trenera — Trenerzy. Dziś bez przełącznika
  Polska / Rywale (ten tryb na innych kartach to ludzie z drużyny rywala — piłkarze rywali zostają w Piłkarze → Rywale). Adres `/countries`, kod
  (`components/countries`, `lib/public/countries`) i strona kraju `/countries/[id]` bez zmian; w wyszukiwarce grupa
  „Kraje” (strona kraju). Ramka: Rywale | Konfederacje | Mecze, w nagłówku tabeli „N rywali”.
- Karta `/countries` (`components/countries/PublicCountriesV2.tsx`, logika `lib/public/countries/`), liczona z samego
  katalogu meczów (rozegrane, statystyczne, bez walkowerów — `isCountryStatsMatch`). Nowy układ 2026-12-28 (szkielet
  kart Kluby / Sędziowie, tabela 9 punktów zaakceptowana): zakładki **Ogólne** · **Bramki** · **Kartki** ·
  **Zawodnicy** (trzy ostatnie 2026-12-29). Części wspólne zakładek —
  `components/countries/countryParts.tsx` (nazwa rywala, wynik z flagami, ramka tabeli, grupa konfederacji, progi).
- **Ogólne** — Pokaż: Wszyscy · Wg konfederacji · Pierwszy mecz · ☐ >1 · ☐ >5 (więcej niż 1 / 5 meczów z rywalem,
  jedno wyklucza drugie; adres `min=1|5`). Kolumny: Lp · rywal (flaga, „w tym ZSRR” z latami dawnych państw w dymku —
  przy braku miejsca ucina się dopisek, nie nazwa; okres w nawiasie, dokładne daty w dymku) · Bilans Polski: Mecze · Z ·
  R · P · % zw. (osobna kolumna — decyzja użytkownika 2026-12-28) · Bramki Polski: + · − · +/− · Pkt/mecz. Dymek liczby
  Mecze — bilans u siebie / na wyjeździe / na neutralnym (`venueRecords`). Na start ▼ Mecze, przy równych — Pkt/mecz;
  przy innej kolumnie — więcej meczów, potem nazwa. Telefon: Lp · rywal · Mecze + kolumna zmienna z „Według” (na start
  Pkt/mecz). Rozwinięcie: na górze (wszystkie szerokości) bilans według miejsca i części wiersza (ZSRR, Rosja) z latami
  i bilansem, mecze od najnowszego (przy sortowaniu po statystyce z odpowiednikiem w meczu — na górze mecze z największą
  wartością), na dole „Strona rywala →”.
  Wg konfederacji — grupy (konfederacja z dnia meczu, kolejność jak sortowanie), na start zwinięte; w nagłówku „6
  konfederacji + bez konfederacji” (grupa „Bez konfederacji” nie jest konfederacją — liczba jak w ramce). W wierszu grupy
  sam skrót i lata (pełna nazwa i region w dymku — bez dopisku „Europa”, jak w Klubach), liczba rywali — sortowalna
  kolumna **Rywale** na początku (w wierszu rywala puste pole; uwaga użytkownika 2026-12-29); nazwa od 12 rem.
  **Pierwszy mecz** — Nr (kolejność pierwszych meczów w całej historii, `buildFirstMatchRows` + `numberInOrder`, §22)
  · rywal · Pierwszy mecz (data, wynik z flagami z dnia meczu) · Rozgrywki · Miasto · Mecze (cała historia). Filtry
  wybierają, czyje pierwsze mecze widać, liczby i rozwinięcie są z całej historii (jak Pożegnania); rywal z poprzednikiem
  — pierwszy mecz z kimkolwiek z wiersza, w dymku nazwy „Pierwszy mecz — jako Jugosławia”. Na start ▲ Nr. Ramka: Rywale
  · 1. mecz wygrany (%) · Ostatni nowy (rok, w dymku rywal i mecz). Telefon: Nr · rywal · data · wynik.
  Wykres (`RivalsBarsChart`, poziome słupki Z / R / P): Wszyscy — 20 rywali z największą liczbą meczów; Pierwszy mecz —
  nowi rywale według dekad pierwszego meczu (tylko dekady z rywalami), odcinki: pierwszy mecz wygrany / remis /
  przegrany. Klik — tabela z rozwiniętym wierszem (dekada — pierwszy jej rywal w bieżącej kolejności). Mapa świata
  (Wszyscy): „Na mapie” Mecze · Pkt/mecz, Europa / Świat, w szczegółach rywala kafelki Mecze · Bilans · Pkt/mecz · U siebie
  · Na wyjeździe · Na neutralnym i lista meczów. Wg konfederacji — bez wykresu i mapy; Pierwszy mecz — bez mapy
  (testerzy odrzucili statyczną mapę pierwszych meczów; animacja w TODO).
  Ramka (Wszyscy, Wg konfederacji): Rywale | Konfederacje | Mecze.
- **Bramki** (2026-12-29, tabela 9 punktów zaakceptowana; moduł `components/countries/RivalGoalsTab.tsx`, logika
  `lib/public/countries/goals.ts`; adres `tab=goals`, stan zakładki zapisuje się tylko przy niej). Mecze jak w Ogólne;
  gole bez serii karnych, samobójczy — dla drużyny, której go zaliczono; progi „>1” / „>5” jak w Ogólne. Zbiór
  `match-summary` (rodzaje goli, karne) pobierany dopiero po otwarciu zakładki — tabele Wszyscy / Najwyższe wyniki stoją
  od razu (katalog), Karne czekają na przebieg. Pokaż: Wszyscy · Wg konfederacji · Najwyższe wyniki · Karne.
  Wszyscy / Wg konfederacji — Mecze · Gole (+ · −) · Na mecz (+ · − · Razem — gole obu drużyn) · Czyste konta · Bez
  gola (bez kolumn % i +/− — decyzje użytkownika 2026-12-29; odsetek w dymku „6 z 13 meczów (46%)”); Wg konfederacji —
  na początku kolumna Rywale, grupy jak w Ogólne; na start ▼ gole zdobyte.
  Najwyższe wyniki — Mecze · Najwyższe: Zwycięstwo · Porażka · Najwięcej goli (z wynikiem obok); wynik od strony Polski
  (gole Polski pierwsze — decyzja użytkownika), reguły jak Mecze → Gole → Rekordy (`recordValue`: różnica, przy tej samej
  — więcej goli zwycięzcy); „+1” — ten sam wynik / ta sama suma w innym meczu, wszystkie mecze w dymku (od najnowszego);
  brak — szara „–”; na start ▼ zwycięstwo. Karne — tylko rywale z rzutem karnym w meczu, dogrywką albo serią: Karne
  Polski (Gole · Wszystkie · %) · Karne rywala (to samo) · Dogrywki (też złoty gol) · Serie (W–P od strony Polski);
  w dymku niewykorzystane — obronione / chybione; na start ▼ wszystkie karne Polski.
  Rozwinięcie: Wszyscy / konfederacje — na górze rodzaje goli obu drużyn („Polska 31 — 29 z gry, 2 z karnego · Finlandia
  15 — 12 z gry, 2 z karnego, 1 samobójczy”), mecze od najnowszego (sortowanie z odpowiednikiem w meczu — na górze
  największe); Najwyższe wyniki — od najwyższego zwycięstwa do najwyższej porażki (`compareByResult`); Karne — mecze
  z karnym / dogrywką / serią, pod meczem karne po kolei (ikony karnego, wykonawca, minuta, bramkarz przy obronionym,
  jeśli wpisany), „Dogrywka”, „Seria karnych 5:4 — wygrana Polski”. Na dole „Strona rywala →”.
  Ramka: Strzelone · Stracone · Czyste konta (dymki: na mecz, %) | Najw. zwycięstwo · Najw. porażka · Najwięcej goli
  (dymek — mecze) | Karne Polski „57/68” · Karne rywali · Serie karnych „3–1” (dymek — dogrywki). Telefon: rywal,
  kolumna stała (Gole „31:15” / Zwyc. / Karne Polski „6/6”) i zmienna z „Według” (na start + na mecz / Porażka / Karne
  rywala „1/2”). Wykres (Wszyscy): „Atak i obrona” — `RivalsBarsChart` w trybie `diverging`, 20 rywali z największą
  liczbą meczów, stracone na mecz w lewo (czerwone), zdobyte w prawo (zielone) od wspólnej osi, przerywane średnie całej
  listy (w legendzie z wartościami); na telefonie bez napisów z prawej (liczby w polu pod wykresem). Mapa (Wszyscy):
  „Na mapie” Zdobyte na mecz · Stracone na mecz (wybór ustawia też sortowanie tabeli), kafelki Mecze · Gole · Na mecz ·
  Czyste konta · Bez gola · Najw. zwycięstwo. Pozostałe widoki bez wykresu i mapy. Kolory dekad — nie (wiersze to
  rywale i konfederacje). Zmiana zakładki: widok zostaje, jeśli jest na nowej (Wszyscy, Wg konfederacji), reszta od zera.
- **Kartki** (2026-12-29, tabela 9 punktów zaakceptowana — wariant B: bez osobnego widoku czerwonych, uwaga użytkownika
  „dwie belki do dyspozycji — pogrupować, jeśli się nie mieszczą”; moduł `components/countries/RivalCardsTab.tsx`,
  logika `lib/public/countries/cards.ts`; adres `tab=cards`). Mecze jak w Ogólne, ale tylko od 31 maja 1970 r.
  (`cardsCount`) i z przebiegiem w `match-summary` (wspólny z Bramkami, pobierany raz — cała zakładka czeka na zbiór,
  także po wejściu przyciskiem Wstecz); liczenie jak Mecze → Kartki (`matchCards`): kartki = żółte z drugą żółtą +
  bezpośrednie czerwone, czerwone = druga żółta + bezpośrednia czerwona. Progi „>1” / „>5” — mecze od 1970 r.
  Pokaż: Wszyscy · Wg konfederacji · Najwięcej kartek. Wszyscy / Wg konfederacji — Mecze · Kartki (Polska · Rywal) ·
  Na mecz (Polska · Rywal · Razem) · Czerwone (Polska · Rywal); w dymku kartek żółte, czerwone i „Bez kartki Polski:
  2 z 16 meczów (13%)” (bez osobnej kolumny); Wg konfederacji — kolumna Rywale na początku; na start ▼ kartki Polski.
  **Najwięcej kartek** — wiersze to mecze (uwaga użytkownika 2026-12-29: pierwsza wersja z rywalami w wierszach —
  rekord rywala w trzech kolumnach — ukrywała, o który mecz chodzi, a kolumny mogły dotyczyć różnych meczów; pytanie
  „z kim najostrzej” odpowiada Wszyscy → Na mecz → Razem). Mecze rywali z listy (szukaj, „>1” / „>5”), od 1970 r.,
  także bez kartek (▲ — najspokojniejsze): Data · mecz (numer, rozgrywki, miasto) · wynik · Kartki (Razem · Polska ·
  Rywal) · Czerwone (Polska · Rywal); na start ▼ Razem, przy tej samej liczbie — więcej razem, potem nowszy mecz;
  w dymku liczby ukarani po kolei (każda kartka w osobnej linijce — dymek danych nie łamie wierszy). Wiersz,
  rozwinięcie (`MatchCardsDetails`: kartki po kolei, sędzia, „Strona meczu →”) i siatka jak Mecze → Kartki →
  Wszystkie (ta sama lista tam po sortowaniu Razem — powtórka dozwolona); telefon — jedna kolumna z „Według” (na start
  Razem; z wynikiem dwie się nie mieszczą); kolory dekad działają (dekada meczu). Rozwinięcie rywala (Wszyscy, Wg
  konfederacji): na górze kartki obu drużyn
  („Polska 34 kartki — 34 żółte, 1 czerwona · najczęściej: T. Hajto 4, …” — zawodnicy z więcej niż jedną kartką),
  mecze od najnowszego (sortowanie po kolumnie — na górze mecze z największą wartością), przy wyniku żółta „5:1”
  i czerwona „1:0” (czerwona tylko na komputerze), w dymku
  ukarani po kolei; pod meczem z czerwoną — kto, minuta, „druga żółta” / „czerwona”. Ramka: Kartki Polski · Kartki
  rywali · Czerwone „27:31” (dymek — bilans Polski przy czerwonej Polaka i rywala, np. 8-8-10 / 16-9-4) | Najwięcej
  w meczu · Najwięcej Polski · Najwięcej rywala. Telefon (Wszyscy, Wg konfederacji): kolumna stała Kartki „34:12”
  i zmienna z „Według” (na start Polska na mecz). Wykres (Wszyscy): „Kartki na mecz” — `RivalsBarsChart` `diverging`, 20 rywali
  z największą liczbą meczów, Polska w lewo (`--kv-chart-mark`), rywal w prawo (`--kv-chart-draw`) — kolory jak Mecze
  → Kartki; przerywane średnie listy. Mapa (Wszyscy): „Na mapie” Polska na mecz · Rywal na mecz, kafelki Mecze ·
  Kartki · Na mecz · Czerwone · Bez kartki Polski · Najwięcej w meczu, w liście meczów kolumna Kartki. Pozostałe
  widoki bez wykresu i mapy.
- **Zawodnicy** (2026-12-29, tabela 9 punktów zaakceptowana — decyzje: w widokach zawodników wiersz = zawodnik, bo
  rekord w wierszu rywala miał ex aequo u 36 z 91 rywali (gole) i u 68 (mecze); na start ▼ Gole; Jedenastka rywala bez
  klubów; bez kolumny Debiutanci; moduł `components/countries/RivalPlayersTab.tsx`, logika
  `lib/public/countries/players.ts`; adres `tab=players`, `as=eleven`, `eg` = wiersz rywala, `eteam=rival`). Mecze jak w Ogólne; liczą
  się mecze, w których zawodnik zagrał (sama ławka nie), gole bez samobójczych i serii karnych (fakty występu). Zbiory:
  `players-poland` po otwarciu zakładki, `players-rivals` dopiero w widoku Zawodnicy rywali i na boisku „Rywal”, `match-summary` (strzelcy
  rywala) tylko w Wszyscy, `player-clubs-poland` — Jedenastka Polaków; występy dekodowane katalogiem karty.
  Pokaż: Wszyscy · Polacy · Zawodnicy rywali · ☐ >1 · ☐ >5 (w widokach zawodników — więcej niż 1 / 5 meczów z tym
  rywalem). **Wszyscy** — wiersz = rywal: Mecze · Polacy (Zawodnicy · Strzelcy) · Rywal (Strzelcy); w dymkach najwięcej
  meczów / goli (5 osób); na start ▼ Zawodnicy. Rozwinięcie: linijka „Strzelcy rywala: G. Lineker 6, … i 12 innych”
  (reszta w dymku) ze skrótem „Jedenastka →”, niżej Polacy przeciw rywalowi (lata, mecze, gole, asysty; przy sortowaniu
  po Strzelcach — od goli, inaczej od meczów; po 10), na dole „Strona rywala →”. **Polacy** / **Zawodnicy rywali** —
  wiersz = para zawodnik i rywal („6114 par · zawodnik i rywal”, jak pary w Duetach; ten sam Polak bywa w kilku
  wierszach): zawodnik (telefon — inicjał), flaga i reprezentacja z dni meczów (ZSRR przy zawodniku z lat ZSRR, RFN),
  lata · Mecze · Gole · Asysty · Bilans Polski (Z · R · P; przy zawodniku rywala — bilans Polski w meczach z nim, karne =
  remis). Na start ▼ Gole, przy tej samej liczbie wyżej mniej meczów (`comparePairs`). Szukaj — rywal albo nazwisko
  („Szukaj: rywal, zawodnik…”). Rozwinięcie: mecze zawodnika z rywalem (od najnowszego; sortowanie z odpowiednikiem —
  na górze największe) z jego golami, karnymi, asystami i samobójami przy wyniku, na dole „Strona zawodnika →”. Ramka: Wszyscy — Polacy · Strzelcy Polski · Strzelcy rywali;
  Polacy — Zawodnicy (każdy raz) · Najwięcej meczów · Najwięcej goli (z jednym rywalem — pary w dymku; krótkie podpisy,
  bo dwulinijkowe podnosiły ramkę); Zawodnicy rywali — Zawodnicy · Strzelcy · Najwięcej goli Polsce. Telefon:
  Wszyscy — Polacy (stała) + zmienna z „Według” (na start Strzelcy Polski), kolumny 4 rem; zawodnicy — Gole (stała) +
  zmienna (na start Mecze), kolumny 3,25 rem (przy 360 px ucina się tylko „J. Błaszczykowski”). Forma: zamiast wykresu
  i mapy ikonka Jedenastka (§26) — **tylko Wszyscy** (decyzja użytkownika 2026-12-31, jak w Miastach i stadionach:
  wcześniej jedenastka rywala była w widoku Zawodnicy rywali, ze skrótem „Jedenastka rywala →” w rozwinięciu pary),
  pod „Pokaż” druga belka **„Na boisku: Polacy · Rywal”** (wiersz to jeden rywal — liczba pojedyncza; `eteam=rival`
  tylko przy otwartym boisku, ikonka, skrót i zmiana widoku — zawsze Polacy): Polacy — najczęściej grający przeciw
  rywalowi (z klubami); Rywal — **jedenastka rywala** (`team="rival"`: szara koszulka, bez klubów, formacja
  z wyjściowych jedenastek rywala); przełącznik rywali w kolejności tabeli; z prawej mecze i gole Polski / rywala; na
  start rozwinięty rywal. Pary (Polacy, Zawodnicy rywali) — bez formy. Kolory dekad: tylko
  widoki zawodników (dekada, w której zawodnik najczęściej grał z rywalem — `careerDecade`); Wszyscy — wiersze to
  rywale.
- Poprzednicy doliczani do następcy wg `tbl_Successions` (ZSRR → Rosja, RFN → Niemcy, Czechosłowacja → Czechy,
  Jugosławia → Serbia i Czarnogóra → Serbia). Jedna definicja w SQL: `football_successor_of(kraj, dzień)` — używają jej
  katalog meczów, `get_poland_country_statistics` (dawna strona Statystyki — usunięta 2026-12-14, funkcja SQL została)
  i `get_poland_match_ids_for_football_country` (strona kraju).
  Wiersz następcy pokazuje „w tym …”; po rozwinięciu części (kolejne okresy kraju z dnia meczu) z bilansami i meczami.
- Konfederacje: obecna = `tbl_Countries.federation_id` (pole „Federacja” w adminie); wcześniejsze przynależności
  (także „poza konfederacjami”) w `tbl_Country_Federation_Periods` (sekcja „Wcześniejsze konfederacje” na stronie kraju
  w adminie; obie daty włącznie, puste „od” = od początku, okresy nie mogą nachodzić). Konfederacja meczu =
  `federation_of_country_on(kraj rywala, dzień meczu)`. FIFA nie jest konfederacją (nie ma jej w wyborze okresów).
- Strony pojedynczych krajów (`/countries/[id]`) zostają do przebudowy; liczą jeszcze tylko mecze VERIFIED.

## 15) Kluby — dawne nazwy (migracja 071)

- Klub to jeden wpis przez całą historię; `tbl_Clubs.name` = obecna nazwa (unikalna). Dawne nazwy z okresami
  w `tbl_Club_Name_Periods` (sekcja „Dawne nazwy” na stronie klubu w adminie). Fuzja = zmiana nazwy klubu, który trwa
  dalej — bez osobnego modelu fuzji / przeprowadzek. Statystyki zawsze dla klubu jako całości.
- Nazwa w danym dniu: `club_name_on(klub, dzień)` w SQL i `clubNameOn` w `lib/clubs/clubName.ts` (ta sama reguła:
  okres obejmujący dzień, inaczej obecna nazwa). Obie daty włącznie, puste „od” = od początku; gdy znany tylko rok —
  nowa nazwa od 1 stycznia, poprzednia do 31 grudnia roku wcześniejszego.
- Publiczne składy meczu pokazują nazwę z dnia meczu (`getTeamDisplayMap(…, match_date)`).
- Formularz składu w adminie (`getAdminClubTeamOptions(match_date)`): jeden wpis na klub, etykieta z nazwą z dnia meczu
  („CWKS Warszawa (…) · dziś Legia Warszawa”), wyszukiwanie po wszystkich nazwach (`searchText` w `AdminSelectField`),
  pozostałe nazwy w podpowiedzi (`hint`). Dodanie klubu o nazwie, która jest dawną nazwą klubu z tego samego miasta,
  jest blokowane z komunikatem, który klub wybrać (ochrona przed duplikatami).
- Identyfikator Wikidata (`tbl_Clubs.wikidata_id`, migracja 080; unikalny, `Q` + cyfry, pusty = brak): import meczu
  zamienia link do Wikipedii z pliku na identyfikator i dopasowuje klub na pewno, niezależnie od nazwy
  (`lib/wikidata/clubs.ts`, `matchClub`). Zapisuje się przy „Wybierz” w ramce klubu (`linkClubToWikidata`) i „Dodaj klub”,
  tylko gdy pole jest puste, nikt inny go nie ma, a Wikidata opisuje go jako ten klub (klub, kraj, nazwa). Ręcznie —
  pole „Wikidata” na stronie klubu w adminie. Kolumna nie jest publiczna.

## 16) Kluby (karta V2, migracje 072, 104 i 105; zakładki Ogólne, Skład, Debiuty, Zawodnicy, Wiek i Kartki)

- Karta `/clubs` (`components/clubs/PublicClubsV2.tsx`, logika `lib/public/clubs/`). Przełącznik Polska / Rywale
  (`clubMode=rivals`). Od 2026-12-23 na szkielecie kart Piłkarze / Trenerzy / Sędziowie (`KvHeadGroup`,
  `KvHeadCount`, `KvMobileSort`, `kvGroupRowClass`, `KvExpansion`; stare `KvTable` / `KvSortHeaderGroup` /
  `<details>` usunięte z karty). Zakładka **Ogólne** (tabela 9 punktów zaakceptowana przez użytkownika 2026-12-23):
  - kolumny Zawodnicy · Mecze · **% meczów** (2026-12-27: mecze z zawodnikiem klubu z meczów z zakresu filtrów; w roku /
    dekadzie — z meczów tego okresu; liczba całkowita, „<1%”) · Występy · Gole · Asysty pod podpisem „Reprezentanci Polski” / „Zawodnicy rywali”,
    na start ▼ Występy; Lp; przy nazwie flaga obecnego kraju miasta klubu, ikona dawnych nazw (§16 „Dawne nazwy”) i okres
    w nawiasie (lata meczów z zawodnikiem klubu, wg filtrów; dymek — daty; tylko komputer; w roku widoku Wg lat bez
    okresu). Dymek nazwy — miasto i kraj klubu (od 104);
  - telefon: „Według” + kolumna stała Zawodnicy + zmienna (na start Występy, `show` jak w Sędziach);
  - ramka: Kluby · Kraje · Zawodnicy (z listy);
  - „Pokaż”: Wszystkie / Wg krajów (obecny kraj klubu) / **Wg konfederacji** (2026-12-27, migracja 105: dzisiejsza
    konfederacja dzisiejszego kraju klubu, jeden klub = jeden wiersz; dymek grupy — „W tym kluby, których kraj w dniu
    meczu był w innej konfederacji: …” pod pełną nazwą z regionem; w wierszu sam skrót, bez regionu) / Wg lat / Wg dekad (w okresie kluby z występami z tego okresu,
    liczby klubu z tego okresu — `groupClubsByPeriod`; nad nazwą przycisk Rok / Dekada, na start ▼ od najnowszego,
    bez liczby w nagłówku — jak w Debiutach). W widokach grupujących pierwsza kolumna **Kluby** (kluby grupy z listy —
    z „>1” i wyszukiwarką), w Polska → Wg lat / Wg dekad za Występami **% z zagranicy** (udział występów w klubach
    zagranicznych, dymek z liczbami i liczbą klubów zagranicznych; przy Polskie / Zagraniczne — „–”); obie sortowalne,
    w rozwiniętych klubach puste (uwaga użytkownika 2026-12-27: liczby nie w dopisku w wierszu, tylko we własnej
    kolumnie). Klub „Brak klubu” — w Wg krajów i Wg konfederacji grupa **„Bez klubu”**: zawsze na końcu, bez flagi,
    bez liczenia w nagłówku i w „Kraje” w ramce. Nazwa: najmniej 16rem, w latach / dekadach 11rem (wiersz to rok;
    osiem kolumn mieści się na 1280 px jak w innych kartach). Przełączniki (pola wyboru, łączą się z każdym widokiem):
    „>1” — kluby z więcej niż jednym zawodnikiem (w roku / dekadzie — w tym okresie), Polska —
    **Polskie / Zagraniczne** (wykluczają się nawzajem; parametr `loc=pl|foreign`), Rywale — samo **Polskie**
    (2026-12-27: zawodnicy rywali z polskich klubów, „piłkarze z polskich klubów przeciw Polsce”);
  - rozwinięcie — zawodnicy klubu (`ClubPlayerLine`): lata gry w kadrze jako gracz klubu, występy, gole, asysty
    (kolejność i liczba na telefonie wg „Według”: występy, gole albo asysty), stopka „Strona klubu →”; Rywale — za
    nazwiskiem flaga reprezentacji, w której zawodnik grał jako gracz klubu (`ClubPlayerEntry.teams`, od najwcześniejszego
    meczu; dwie flagi, gdy zmienił reprezentację, np. ZSRR → Ukraina; prośba użytkownika 2026-12-27, jak w Piłkarzach);
    Polska → Wszystkie — na górze skrót „Jedenastka →” (Jedenastka tego klubu);
  - formy (na start zawsze tabela): Wszystkie → mapa świata (`KvWorldMap`, kraje klubów, „Na mapie”: Kluby ·
    Zawodnicy · Występy · Gole — Zawodnicy, Występy i Gole ustawiają też sortowanie tabeli); ujęcia Europa · Świat ·
    **Polska** (2026-12-27: `KvPolandMap` w miejscu mapy świata — kluby z dzisiejszej Polski według województwa miasta
    klubu, dopisek o dawnych polskich miastach na mapie świata; przełącznik ujęć `KvMapFrameSwitch` w nagłówku obu
    map, `mregion=poland`; mapa świata — opcjonalne `extraFrames`). Polska → Wszystkie → **Wykres** „Kluby polskie
    a zagraniczne” (`CoachesVersusChart` z własnym nagłówkiem i dopiskiem; `clubLocationTotals`: Razem — kluby,
    zawodnicy, występy, gole; Na występ — gole, asysty, minuty, odsetek w 1. składzie; bez przełączników Polskie /
    Zagraniczne) i **Jedenastka** (§26: przełącznik klubów w kolejności tabeli, `eg` = id klubu; tylko występy jako
    gracze klubu — `buildBestEleven(…, keepRow)`, formacja z meczów z zawodnikiem klubu; liczby grupy „goli
    zawodników klubu” — `KvElevenGroups.goalsOf`). Szczegóły kraju (uwaga użytkownika
    2026-12-23): zakładki **Kluby / Zawodnicy** nad listą (`MapRegion.lists`); klub rozwija się strzałką
    (`MapRow.children`) — zawodnicy klubu z występami i golami („Pokaż więcej” po 10); Zawodnicy — zawodnicy klubów
    z tego kraju wg występów (w tych klubach), z golami, latami i klubami. Obie możliwości są opcjonalne we wspólnym
    `KvMapRegionDetails` — inne mapy bez zmian; Polska → Wg lat / Wg dekad → wykres
    `components/clubs/ClubsForeignChart.tsx` — słupki 0–100% udziału występów w klubach zagranicznych (jedna seria,
    bez legendy; tytuł i legenda turniejów nad wykresem — HTML, zawija się na telefonie; dymek z liczbami i klubami;
    kliknięcie słupka — tabela z otwartym rokiem; Wg lat — znaczniki turniejów i ☑ Wygładź w belce „Na wykresie”
    z samym polem — §28, `UiState.smooth`). Na wykresie bez przełączników Polskie / Zagraniczne (wykres porównuje obie grupy, jak „Polacy
    a zagraniczni” u Trenerów); Rywale — bez wykresu;
  - „Oznacz dekady kolorem”: klub — dekada, w której jego zawodnicy rozegrali najwięcej meczów (ze wszystkich, bez
    filtrów — `clubAppearanceYears` + `careerDecade`, jak u osób), rok / dekada — ich dekada, Wg krajów — wyszarzone.
- Zakładka **Skład** (2026-12-27, tabela 9 punktów zaakceptowana przez użytkownika; `components/clubs/ClubSquadTab.tsx`,
  dane `lib/public/clubs/squad.ts`): z ilu klubów składa się drużyna w meczu. Zbudowana jak zakładki karty Mecze (hook
  `useClubSquadTab` → `{stats, label, isDefault, content, decadesReason, decadesMeaning}`, stan `parseSquadUi` /
  `writeSquadUi` pod `tab=squad` — w adresie tylko aktywna zakładka; przy zmianie zakładki zostaje widok o tej samej
  nazwie: Wszystkie / Wg lat / Wg dekad). Liczą się zawodnicy, którzy zagrali (1. skład osobno), klub i jego kraj —
  z dnia meczu jak w Ogólnych; „Brak klubu” — do „na boisku”, nie do klubów i krajów; mecz bez klubu żadnego zawodnika
  (np. Korea Północna 1986) — pominięty. Bez przełączników Polskie / Zagraniczne i „>1” (wiersz to mecz). Szukaj —
  mecze z zawodnikiem klubu o tej nazwie (także dawnej).
  - Wszystkie: mecz (jak w Meczach, numer meczu — `lib/public/matches/numbers.ts`, wspólny z kartą Mecze) · Kluby: Na
    boisku · 1. skład · Kraje · Zawodnicy: Z polskich · Z zagranicznych (Rywale: **Spoza kraju** — kraj klubu w dniu
    meczu inny niż kraj rywala w dniu meczu; Dynamo Kijów w 1985 r. to dla ZSRR klub własny) · Z jednego klubu (dymek —
    klub i zawodnicy, przy remisie wszystkie). Sześć kolumn w jednej ścieżce siatki, kreski między grupami jak między
    kolumnami, nazwa meczu min. 11,5rem — tabela mieści się na 1366 px (na 1280 przewija się jak zakładki Meczów).
    Rozwinięcie: skład klub po klubie — flaga kraju klubu **w dniu meczu**, nazwa z dnia meczu, liczba, zawodnicy
    (1. skład od bramkarza, potem ▲ z ławki) z golami; kluby od największej liczby zawodników; na końcu „Bez klubu”.
  - Rekordy (z bieżącej listy; Rekord · Wartość · Mecz, „+N”; rozwinięcie — 10 najbliżej, przy „pierwszy / ostatni”
    wszystkie takie mecze): z jednego klubu (na boisku, w 1. składzie, gole), najwięcej / najmniej klubów, najwięcej
    krajów, z klubów zagranicznych, z polskich, 1. skład bez klubu polskiego (od pierwszego takiego meczu; nazwa bez
    „Pierwszy” — uwaga użytkownika 2026-12-28: „pierwszy” było zdublowane) i pierwszy mecz bez klubu polskiego, ostatni bez
    zagranicznego; Rywale — z jednego klubu, kluby, spoza kraju, z polskich. **Bez serii meczów z zawodnikiem klubu** —
    ta na karcie Serie (decyzja użytkownika 2026-12-27).
  - Wg lat / Wg dekad: Mecze i te same kolumny średnio na mecz (Z jednego klubu — najwięcej w meczu okresu).
  - Ramka: Mecze · Kluby na mecz · Z zagranicy (Rywale: Spoza kraju) na mecz; Rekordy — Z jednego klubu · Najwięcej
    klubów · Najwięcej krajów (Rywale: Najwięcej spoza kraju). Telefon: Kluby (stała) + zmienna (na start Z zagr. /
    Spoza); lata i dekady — Mecze + zmienna (na start Kluby).
  - Wykresy (ikonka): Wszystkie — Mecze wg liczby klubów (słupek → lista tylko z tymi meczami, „Pokaż wszystkie”);
    Wg lat / Wg dekad — „Na wykresie”: Kluby w meczu (dwie linie: na boisku, w 1. składzie), **Kluby i kraje** (kluby
    1. składu i kraje tych klubów — `SquadMatch.starterCountries`), **Trzon składu** (zawodnicy 1. składu z największego
    klubu i z trzech największych — `topStart`, `startTop3`; dwa wykresy na prośbę użytkownika 2026-12-28, z obrazka
    „Z ilu klubów składała się reprezentacja?”; liczone z 1. składu, bo zmian przybyło z 2 do 5), oba w obu trybach,
    i **Ligi** (Polska —
    `components/clubs/ClubLeaguesChart.tsx`, słupki 100% występów według kraju klubu w dniu meczu: Polska, Niemcy
    z RFN, Włochy, Anglia, Francja, inne — pięć lig na stałe, stałe kolory `--kv-chart-league-*`, sprawdzone
    walidatorem) albo Spoza kraju (Rywale — słupki średniej). Kliknięcie okresu — tabela z otwartym rokiem / dekadą.
    Wg lat — ☑ Wygładź przy Kluby w meczu, Kluby i kraje, Trzon składu i Spoza kraju (§28, `SquadUi.smooth`); Ligi
    (100%) i Wg dekad — bez pola.
- Zakładka **Debiuty** (2026-12-27, tabela 9 punktów zaakceptowana przez użytkownika; bez Rekordów i bez Wg
  konfederacji; `components/clubs/ClubDebutsTab.tsx`, dane `lib/public/clubs/debuts.ts`, wykres
  `components/clubs/ClubSplitChart.tsx`): **tylko Polska** — w trybie Rywale zakładki nie ma, adres `tab=debuts`
  z `clubMode=rivals` otwiera Ogólne, przełączenie na Rywali z Debiutów — Ogólne z widokiem o tej samej nazwie (jak
  w Piłkarzach). Hook `useClubDebutsTab` jak Skład (`parseDebutsUi` / `writeDebutsUi` pod `tab=debuts`, te same
  nazwy parametrów co Ogólne: `view`, `sort`, `dir`, `show`, `min`, `loc`, `as`, `mshow`, `mregion`). Widoki
  wybrane z tematu zakładki, nie z sąsiednich zakładek (uwaga użytkownika 2026-12-27: „to nie jest zasada”).
  - **Debiut = pierwszy występ w kadrze** (jak Piłkarze → Debiuty) z całej kariery, bez filtrów; filtry karty wybierają,
    czyje debiuty widać (mecz debiutu w zakresie). Klub, jego nazwa i kraj (polski / zagraniczny) — z dnia debiutu;
    dorobek (mecze, gole) — cała kariera w kadrze, także w innych klubach. Przełączniki Polskie / Zagraniczne (kraj klubu
    w dniu debiutu; na wykresach ich nie ma) i „>1” (więcej niż jeden debiutant; w roku / dekadzie — w tym okresie).
    Szukaj — nazwa klubu, także dawna.
  - Wszystkie: klub (flaga, nazwa, ikona dawnych nazw z dni debiutów, okres pierwszy – ostatni debiut) · grupa
    **Debiutanci**: Liczba · % debiutantów (z debiutów w zakresie filtrów — bez przełączników i szukaj) · Średni wiek
    (lata z przecinkiem, dymek — najmłodszy i najstarszy) · Gole w debiucie · grupa **Dorobek w kadrze**: Mecze (suma
    meczów debiutantów) · 10+ meczów (`DEBUT_CAPS_THRESHOLD`); na start ▼ Liczba; nazwa od 14rem (mieści się na
    1280 px). Wiek nieznany — na końcu w obu kierunkach. Rozwinięcie — debiutanci od najnowszego: data, zawodnik, wiek
    w dniu debiutu, wynik z flagami i rywal, gol, dorobek; „Strona klubu →”.
  - Wg krajów (obecny kraj klubu, dymek — kluby, które w dniu debiutu były w innym kraju; „Bez klubu” na końcu) / Wg lat /
    Wg dekad — wiersz grupy z klubami w rozwinięciu i kolumną Kluby; w latach i dekadach **% z zagranicy** zamiast
    % debiutantów (w kraju udział zagranicy nic nie mówi), w rozwiniętych klubach puste.
  - **Pierwszy reprezentant** (decyzja użytkownika 2026-12-27: pierwszy występ, nie pierwszy debiutant) — pierwszy mecz
    reprezentanta Polski jako gracza klubu, z całej historii (`buildClubFirsts`; „Brak klubu” to nie klub): klub · Data ·
    Zawodnik (+N — inni z klubu w tym meczu) · Mecz (wynik z flagami, rywal) · W debiucie (✓ albo „12. mecz”) ·
    Reprezentanci (różni zawodnicy klubu, bez filtrów); na start ▼ data; „>1” — więcej niż jeden reprezentant;
    rozwinięcie — pierwsi reprezentanci po kolei (do 10, `CLUB_FIRSTS_SHOWN`). Siatka od 56rem (1280 px bez przewijania).
  - Ramka: Debiutanci · Kluby · Z zagranicy („89 · 16%” — mieści się na telefonie); Pierwszy reprezentant — Kluby ·
    Polskie · Zagraniczne. Telefon: kolumna stała Debiutanci + zmienna z „Według” (na start Średni wiek); Pierwszy
    reprezentant — krótka data („17.11.26”) + zmienna (na start Zawodnik z inicjałem imienia; W debiucie, Reprezentanci).
  - Formy (ikonka; na start tabela): Wszystkie → mapa jak w Ogólnych (Europa · Świat · Polska; „Na mapie”: Kluby ·
    Debiutanci; szczegóły obszaru — listy Kluby i Debiutanci); Wg lat / Wg dekad → „Debiutanci z klubów polskich
    i zagranicznych” (`ClubSplitChart`: słupek liczby z dwóch części od dołu — polskie `--kv-chart-home`, zagraniczne
    `--kv-chart-away`, para sprawdzona walidatorem w obu motywach; przerwa 2 px; Wg lat — znaczniki turniejów;
    kliknięcie — tabela z otwartym okresem); Pierwszy reprezentant → „Nowe kluby w kadrze” wg lat (kliknięcie — tabela
    tylko z klubami z tego roku, pasek „Z wykresu… · Pokaż wszystkie”, stan tylko na stronie). Bez Wygładź — liczby.
  - „Oznacz dekady kolorem”: klub — dekada, w której z klubu zadebiutowało najwięcej reprezentantów (wszystkie debiuty,
    bez filtrów), rok / dekada — ich dekada, Pierwszy reprezentant — dekada pierwszego meczu, Wg krajów — wyszarzone.
  - Wspólne części Ogólnych i Debiutów — `components/clubs/clubParts.tsx` (`ClubNameCell`, `clubPlaceTooltip`,
    `otherCountriesText`, `PhoneSummary`, mapy ładowane dopiero po wybraniu formy; `ofCountText` — dopełniacz po „z”:
    „z 2 meczów”, nie „z 2 mecze”).
- Zakładka **Zawodnicy** (2026-12-27, tabela 9 punktów zaakceptowana przez użytkownika; `components/clubs/ClubPlayersTab.tsx`,
  dane `lib/public/clubs/playerPaths.ts`): ścieżka klubowa reprezentanta w kadrze. **Tylko Polska** (jak Debiuty: adres
  `tab=players` z `clubMode=rivals` otwiera Ogólne, przełączenie na Rywali — Ogólne z widokiem o tej samej nazwie).
  Hook `useClubPlayersTab` (`parsePlayersUi` / `writePlayersUi`: `view=clubs|decades`, `sort`, `dir`, `show`, `min`,
  `loc`, `as=chart`). Szukaj na tej zakładce — klub (także dawna nazwa) **albo nazwisko** (podpowiedź „Szukaj: klub
  albo zawodnik…”).
  - Wiersz = reprezentant; **kluby z dni meczów kadry** (nie cała kariera klubowa) — klub, nazwa i kraj z dnia meczu.
    Filtry wybierają mecze (z MŚ — kluby z meczów na mistrzostwach świata). Etap = kolejne mecze (po filtrach) jako
    gracz tego samego klubu; **powrót do klubu to osobny etap** (Saganowski: ŁKS → Feyenoord → ŁKS → … → Legia), Zmiany
    = etapy − 1. „Brak klubu” liczy się do meczów i goli, nie do klubów i nie przerywa etapu. Polskie / Zagraniczne —
    liczą się tylko mecze jako gracz klubu polskiego / zagranicznego (na wykresach ich nie ma); „>1” — więcej niż
    jeden mecz w kadrze (jak na innych kartach; uwaga użytkownika 2026-12-28 — wcześniej więcej niż jeden klub).
  - Wszystkie: Zawodnik (lata w kadrze wg filtrów) · grupa **Kluby**: Kluby · Kraje · Zmiany · grupa **W kadrze**:
    Mecze · % z zagranicy (mecze jako gracz klubu zagranicznego; przy Polskie / Zagraniczne „–”) · Gole; na start
    ▼ Kluby, równe — więcej meczów wyżej.
  - Wg liczby klubów (na start ▲ od 1 klubu) / Wg dekad (dekada debiutu w kadrze — z całej kariery; na start ▼) —
    wiersz grupy z zawodnikami w rozwinięciu i kolumną Zawodnicy; Kluby / Kraje / Zmiany grupy — średnio na zawodnika
    (dwa miejsca po przecinku), Mecze i Gole — suma. Wg liczby klubów — % zawodników zamiast kolumny Kluby (w grupie stała).
  - Rozwinięcie: pasek „Ścieżka w kadrze” (odcinki proporcjonalne do meczów, przerwa 2 px, klub polski
    `--kv-chart-home` / zagraniczny `--kv-chart-away`, dymek odcinka) i etapy po kolei — flaga kraju klubu w dniu meczu,
    nazwa z tamtych lat, lata, mecze, gole (cała ścieżka naraz: `KvExpansion` z `pageSize`); „Strona zawodnika →”.
  - Ramka: Zawodnicy · Średnio klubów („1,96”) · Z klubem zagranicznym („243 · 44%”). Telefon: Zawodnik (inicjał
    imienia) + kolumna stała Kluby (Wg liczby klubów — Zawodnicy) + zmienna z „Według” (na start Mecze).
  - Wykresy (ikonka; na start tabela): Wg liczby klubów — słupki zawodników 1…10 klubów (`CardsBarsChart` `total`);
    Wg dekad — „Debiutanci z każdej dekady — z jakich klubów grali w kadrze” (2026-12-29 po uwagach testerów:
    „Polskie i zagraniczne” było niejasne — kolor z całej kariery przy osi dekady debiutu): słupki 100% od dołu według
    drogi zawodnika (`pathKind`, kolejność krajów klubów z meczów kadry w zakresie filtrów): **Tylko z polskich klubów**
    (`--kv-chart-home`) · **Wyjechali za granicę** (najpierw klub polski, potem zagraniczny, bez powrotu;
    `--kv-chart-league-eng`) · **Wrócili z zagranicy** (po meczach z klubu zagranicznego znowu z polskiego — także debiut
    już z zagranicy i ponowny wyjazd; prośba użytkownika; `--kv-chart-league-ita`) · **Tylko z zagranicznych klubów**
    (`--kv-chart-away`); walidator, tło `--kv-row-bg`, pary sąsiednie: ciemny ΔE 11,6, jasny 13,3 przy daltonizmie
    (bursztyn nie obok zieleni — 4,5). Pod osią „Dekada debiutu w kadrze”, dymek „Debiutanci 2001–2010” z przykładami
    przy każdej części (trzech z największą liczbą meczów, „np. R. Lewandowski, K. Glik, M. Rybus”); telefon — pole
    pod wykresem o stałej wysokości także z przykładami. Belka „Na wykresie”: „Polska czy zagranica”. Kliknięcie —
    tabela z otwartą grupą. Bez Wygładź i mapy.
    Słupki 100% rysuje wspólny `components/clubs/ClubShareChart.tsx` (części i kolory z propsów; `ClubLeaguesChart`
    Składu to jego nakładka).
  - „Oznacz dekady kolorem”: zawodnik — dekada, w której rozegrał najwięcej meczów w kadrze (bez filtrów), Wg dekad —
    dekada wiersza, Wg liczby klubów — wyszarzone.
- Zakładka **Wiek** (2026-12-27, tabela 9 punktów zaakceptowana przez użytkownika; `components/clubs/ClubAgeTab.tsx`,
  dane `lib/public/clubs/ages.ts`, wykres `components/clubs/ClubAgeRangeChart.tsx`): wiek zawodników w dniu meczu
  według klubu z dnia meczu. **Polska i Rywale** — przełączenie trybu zostaje na zakładce (sortowanie, `show` i `loc`
  wracają do startu). Hook `useClubAgeTab` (`parseAgeUi` / `writeAgeUi` pod `tab=age`: `view=countries|years|decades`,
  `sort`, `dir`, `show`, `min`, `loc`, `as=chart`, `smooth`). Szukaj — nazwa klubu, także dawna.
  - **Wiek z występów**: każdy występ się liczy, średnia z sum dni (nie średnia średnich); występ bez daty urodzenia
    liczy się do Występów, nie do wieku. Podział: Polska — klub polski / zagraniczny (kraj klubu w dniu meczu); Rywale —
    klub z kraju reprezentacji zawodnika / spoza kraju (`opponentCountryFifa`, jak „Spoza kraju” w Składzie); „Brak
    klubu” — w żadnej części. Przełączniki: Polska — Polskie / Zagraniczne, Rywale — tylko Polskie (`loc=foreign`
    u rywali działa jak bez przełącznika); na wykresach ich nie ma; „>1” — kluby z więcej niż jednym zawodnikiem.
  - Wszystkie: klub (flaga, nazwa, okres) · grupa **W kadrze**: Zawodnicy · Występy · grupa **Wiek**: Średni ·
    Najmłodszy · Najstarszy (lata z przecinkiem „19,3”; kto, ile lat i dni, mecz — w dymku); na start ▼ Występy, bez
    wartości — na końcu, równe — więcej występów wyżej. Wg krajów (obecny kraj klubu, „Bez klubu” na końcu) — te same
    kolumny i Kluby.
  - Wg lat / Wg dekad: W kadrze: Występy · grupa **Średni wiek**: Wszyscy · Kluby polskie · Zagraniczne (Rywale: Własny
    kraj · Spoza kraju) · **Różnica** (b − a ze znakiem: „+2,4”, „−0,7”) · Najmłodszy · Najstarszy; kluby w rozwinięciu
    z liczbami z tego okresu — klub bez jednej części ma puste komórki, wiersz okresu — „–”. Siatka 56rem (1280 px).
  - Rozwinięcie klubu — zawodnicy od najmłodszego w pierwszym występie jako gracz klubu (bez daty urodzenia — na
    końcu): lata, występy, wiek w pierwszym → ostatnim występie („19,3 → 24,1”; jeden występ — jedna liczba); u rywali
    flaga reprezentacji; „Strona klubu →”.
  - Ramka: Średni wiek · Kluby polskie · Kluby zagraniczne (Rywale: Średni wiek · Własny kraj · Spoza kraju). Telefon:
    kolumna stała Średni wiek + zmienna z „Według” (na start Występy; lata i dekady — Różnica); kolejność słowami —
    wiek „najstarsi / najmłodsi”, Różnica „największa / najmniejsza”.
  - Wykresy (ikonka; na start tabela): Wg lat — dwie linie części podziału (`CardsBarsChart` `lines`,
    `--kv-chart-home` / `--kv-chart-away` przerywana), ☑ Wygładź (§28: sumy dni i występów z pięciu lat, oś z liczb
    samych lat), znaczniki turniejów (Polska); Wg dekad — kropki z kreską różnicy (`dots`); Wszystkie / Wg krajów —
    `ClubAgeRangeChart` (poziome wiersze: 20 klubów / krajów z największą liczbą występów z listy, od najmłodszego
    średniego wieku; kropka — średni wiek, kreska — od najmłodszego do najstarszego występu, przerywana pionowa —
    średnia listy, liczba średniej za wierszem; telefon — pole pod wykresem). Kliknięcie — tabela z otwartym okresem /
    krajem / klubem (klub dalej niż pokazane wiersze — lista się wydłuża; licznik „Pokaż więcej” bez formy, `listKeyOf`).
    Bez mapy.
  - „Oznacz dekady kolorem”: klub — dekada, w której jego zawodnicy rozegrali najwięcej meczów (jak Ogólne), rok /
    dekada — ich dekada, Wg krajów — wyszarzone.
- Zakładka **Kartki** (2026-12-28, tabela 9 punktów zaakceptowana przez użytkownika — z Rywalami, Wg krajów i słupkami
  20 klubów, bez widoku „Bez kartki”; `components/clubs/ClubCardsTab.tsx`, dane `lib/public/clubs/cards.ts`, wykres
  `components/clubs/ClubCardsRateChart.tsx`): kartki zawodników według klubu z dnia meczu. **Polska i Rywale** (jak Wiek:
  tryb zostaje na zakładce). Hook `useClubCardsTab` (`parseCardsUi` / `writeCardsUi` pod `tab=cards`: te same parametry
  co Wiek). Szukaj — nazwa klubu, także dawna.
  - **Tylko mecze od 31 maja 1970 r.** (`cardsCount` — zasada kart kartek, nie przełącznik; `CARDS_SINCE_NOTE` w dymkach
    ramki, filtry bez takiego meczu — `NO_CARD_MATCHES_MESSAGE`). Żółte — wszystkie, także druga żółta (jak Piłkarze →
    Kartki); Czerwone — Razem · Bezpośr. · 2. żółta; **kartki** (Na występ) = żółte + bezpośrednie czerwone ÷ występy.
    Kartka na ławce (Rywale: 3) liczy się do klubu, nie do występów (jak w Piłkarzach; w rozwinięciu „ławka”). Podział
    i przełączniki jak w Wieku (Polska — kluby polskie / zagraniczne, Rywale — własny kraj / spoza kraju; Rywale — tylko
    Polskie); **„>1” — kluby z więcej niż jednym meczem** (mecz z występem zawodnika klubu; zmiana użytkownika
    2026-12-28 — najpierw było „więcej niż jeden zawodnik”, jak Ogólne i Wiek; liczba meczów — w dymku Występów).
  - Wszystkie: klub · **W kadrze**: Zawodnicy (w dymku: ukarani „40 z 87” i najwięcej kartek) · Występy · **Kartki**:
    Żółte · Na występ (dwa miejsca; dymek „66 kartek w 852 występach — średnio co 13 występów”) · Żółta/min (minuty ÷
    żółte, „nigdy” bez żółtej; pierwsze kliknięcie rosnąco — „najczęściej”, „nigdy” między sobą po minutach) ·
    **Czerwone**: Razem · Bezpośr. · 2. żółta (w dymku kto, mecz i data); na start ▼ Żółte. Wg krajów — **Kluby zamiast
    Zawodników** (osiem kolumn na 1280 px; zawodnicy kraju — w dymku Występów).
  - Wg lat / Wg dekad: W kadrze: Występy · **Kartki**: Żółte · Czerwone · **Kartki na występ**: Wszyscy · Kluby polskie ·
    Zagraniczne (Rywale: Własny kraj · Spoza kraju); kluby w rozwinięciu z liczbami z okresu.
  - Rozwinięcie klubu — ukarani od najwięcej kartek (równe — więcej czerwonych, więcej występów): lata, występy, ikony
    kartek jak w Piłkarzach (żółta, druga żółta, bezpośrednia czerwona); pod nimi „Bez kartki: 47 zawodników”; u rywali
    flaga reprezentacji; „Strona klubu →”.
  - Ramka: Żółte · Czerwone · Na występ (w dymku podział). Telefon: kolumna stała Występy + zmienna z „Według” (na start
    Żółte; lata i dekady — Na występ).
  - Wykresy (ikonka; na start tabela): Wg lat / Wg dekad — dwie linie kartek na występ (`CardsBarsChart` `lines`, oś od
    zera; Wg lat ☑ Wygładź — sumy kartek i występów z pięciu lat, znaczniki turniejów); niższa liczba przy osi (0,00) —
    nad kółkiem, wyższa nad nią (2026-12-28, poprawka w `lines`). Wszystkie / Wg krajów — `ClubCardsRateChart`: poziome
    słupki od zera (`--kv-chart-mark`, koniec zaokrąglony 4 px) dla 20 klubów / krajów z największą liczbą występów, od
    najczęściej karanych, przerywana średnia listy, liczba za wierszem; obsługa jak `ClubAgeRangeChart`. Bez mapy.
- **Klub polski / zagraniczny = kraj miasta klubu w dniu meczu** (migracja 104, zasady historii miast z §19): Pogoń
  Lwów w 1921 r. to klub polski, Dynamo Kijów w 1985 — ZSRR. `clubCountryOn` / `clubLocationOn`: okres z
  `countries` obejmujący dzień meczu (obie daty włącznie), poza okresami — obecny kraj; klub bez kraju („Brak klubu”)
  — ani polski, ani zagraniczny (poza przełącznikami i udziałem). Flaga, „Wg krajów” i mapa — obecny kraj (jeden klub
  = jeden wiersz), z dymkiem (decyzja użytkownika 2026-12-23): przy kraju w Wg krajów i pod nazwą kraju na mapie —
  „W tym kluby, które w dniu meczu były w innym kraju: Pogoń Lwów (Polska, 1921)” (`ClubRow.otherCountries`,
  `ClubCountryGroup.otherCountryClubs`; także RFN pod Niemcami), przy nazwie klubu — miasto, kraj i „W dniu meczu: …”. W trybie Rywale tylko „Polskie” (klub „zagraniczny” zależy tam od reprezentacji zawodnika).
- Zbiór `player-clubs-*` format 3 (105, 2026-12-27): `federations: [[FIFA, kraj, obecna konfederacja, [[konfederacja,
  od, do]]]]` — kraje miast klubów i krajów z okresów miast (`federationOn` jak `federation_of_country_on` z 070); serwer
  bez pola rzuca błąd „nałóż migrację 105”. Format 2 (104, nałożona 2026-12-23): klub `[id, nazwa, FIFA, kraj, miasto, województwo]` (województwo tylko dla
  klubów z dzisiejszej Polski — pod przyszłą mapę Polski klubów) i `countries: [[clubIdx, FIFA, kraj, od, do]]`
  (okresy miasta klubu z `tbl_City_Country_Periods`, tylko miasta z historią). Serwer bez pola `countries` rzuca błąd
  „nałóż migrację 104”.
- Klub zawodnika w meczu: zbiory `player-clubs-poland` / `player-clubs-rivals` (`get_public_player_clubs`): wpisany
  w składzie (`club_team_id`), a bez wpisu — okres gry z `tbl_Person_Team_Periods` z dnia meczu (jak strona meczu).
  Występy i gole NIE są liczone w tym zbiorze — karta łączy go z faktami piłkarzy (`players-poland` / `players-rivals`)
  po (osoba, numer meczu), więc liczby zgadzają się z kartą Piłkarze.
- Dawne nazwy: przy nazwie klubu ikona (zegar ze strzałką wstecz, `KvFormerNamesIcon` w KadraV2Parts — wspólna
  z kartą Miasta i stadiony; decyzja 2026-12-30 zamiast szarego dopisku „1 dawna nazwa” z 2026-12-23) dla nazw z meczów
  na liście; po najechaniu dymek z nagłówkiem („Dawne nazwy w meczach na liście” — przy jednej „Dawna nazwa …”) i nazwami
  z latami, każda w osobnej linijce (`ClubRow.formerNameYears`). Tylko komputer (dymki działają po najechaniu myszą);
  telefon — linijka „Dawne nazwy” nad zawodnikami w rozwinięciu. Wyszukiwanie po obecnej i dawnych nazwach. Karta Rywale zostaje przy „w tym …” (nazwy krajów są krótkie).
- „Konfederacja rywala” działa jak wszędzie (rywal Polski w meczu): w trybie Rywale wybiera zawodników reprezentacji
  z tej konfederacji, niezależnie od ligi ich klubu. Filtr po kraju klubu („Kraj klubu”) — osobna sekcja, na razie brak.

## 17) Górna belka i wyszukiwarka (migracja 073)

- `components/navigation/PublicTopMenu.tsx`: własne tokeny kolorów `.kv-nav` (globals.css) w palecie kart V2.
  Komputer (od `lg`): wszystkie karty jako przyciski w grupach (Mecze i ludzie | Miejsca | Ciekawostki), ikony od `xl`.
  Ciekawostki (2026-12-14, decyzja użytkownika): Okrągłe liczby (`/milestones`, sekcja 21) i Serie (`/streaks`, sekcja 33;
  od 2027-01-01 zakładka Drużynowe → Wyniki) — w miejscu kart Polska (`/poland`, mapa województw urodzenia)
  i Statystyki (`/statistics`, mapa rywali), które usunięto razem z ich kodem; ich treść jest w mapach Piłkarzy
  i Meczów, a stare adresy przekierowuje `next.config.ts` (`/players?as=map`, `/matches?as=map`).
  Telefon: zwarty pasek (domek, nazwa karty, lupa, ustawienia, „Menu”) + lista kart w grupach. Nowa karta = wpis w `GROUPS`.
- Ustawienia (`SettingsMenu.tsx`): jeden przycisk z zębatką (dymek „Ustawienia”) — motyw Ciemny / Jasny oraz dla
  zalogowanego admina / edytora przełącznik Publiczny / Admin. Kliknięcie chowa dymki (FloatingTooltipLayer).
- Belka zawsze widoczna, przyklejona do góry (od 2026-11-30; wcześniej chowała się przy przewijaniu — pasek karty
  i nagłówki tabel skakały). Wysokość samego paska belki (telefon ok. 49 px, komputer 53 px; bez otwartego menu)
  podaje `--kv-nav-offset` na `<html>` — przyklejone elementy kart stoją pod nią (patrz sekcja 18).
- Wyszukiwarka (`SiteSearch.tsx`, `lib/public/search/`): zbiór `search-index` (`get_public_search_index`) wczytywany
  przy pierwszym otwarciu (`loadCurrentPublicDatasets` — belka nie zna wersji strony), szukanie w przeglądarce
  po początkach słów, bez polskich znaków, w dowolnej kolejności; kluby i stadiony (format 3, 103) także po dawnych
  nazwach („dawniej: …” w podpowiedzi), stadiony po mieście.
  Podpowiedzi: osoba = nazwisko (rok urodzenia) + flagi reprezentowanych krajów + funkcje mniejszym drukiem.
  Skrót klawiszowy „/”; Esc zamyka; strzałki + Enter.
- Liczba podpowiedzi (074): `searchEntries` zwraca wszystkie dopasowania grupy, okienko pokazuje od razu
  `searchGroupLimit` (1 grupa: 12, 2 grupy: po 7, więcej: po 5) z liczbą wszystkich przy nagłówku grupy i wierszem
  „Pokaż wszystkie (N)” (rozwija do 100; dalej „wpisz więcej liter”). Kolejność: dopasowanie, potem waga
  (osoby: udziały w meczach, kluby: występy zawodników, kraje: mecze publiczne, miasta: mecze + urodzeni,
  stadiony: mecze — zbiór w formacie 2), potem alfabet. Wybór myszą tylko przy ruchu myszy (`onMouseMove`),
  podświetlony tylko wybrany wiersz, „Pokaż wszystkie” nie zabiera kursora z pola.

## 18) Przewijanie karty i telefon (`KvCardLayout`)

- Pasek karty (`.kv-compact`, od 2026-11-30 **na stałe** pod górną belką, w układzie strony — `sticky`; `h-10 lg:h-11`,
  wysokość mierzona na stronie i podawana w `--kv-compact-offset`; nic się nie przesuwa przy przewijaniu):
  * komputer (od `lg`): flaga, `shortTitle` (np. „Piłkarze”) · tryb (`modeLabel`) · zakładka │ „Pokaż: X” (`view` —
    zielony, gdy nie domyślny) │ działające filtry jako zielone pigułki z „×” (`activeFilters`, `activeFilterChips`
    z KadraV2Filters; najwyżej 4, dalej „+N” z listą w dymku); po prawej trzy liczby i „↑” dopiero po przewinięciu
    (gdy zniknie ramka statystyk; miejsce zarezerwowane — `invisible`);
  * telefon: trzy liczby (liczba nad podpisem) │ „Filtry (N)” (zielone przy N > 0, otwiera panel od dołu) │ „↑” po
    przewinięciu (miejsce zarezerwowane). Ramka statystyk w głowie karty schowana poniżej `lg`; bez dużego przycisku
    „Filtry” nad zakładkami.
  * karta bez trybów ma pod tytułem niewidoczną kopię przełącznika (ta sama wysokość głowy na każdej karcie).
- Przyklejone elementy liczą odstęp od góry jako `--kv-nav-offset + --kv-compact-offset`: lewy panel filtrów (od `lg`)
  i nagłówki kolumn tabel (`.kv-sticky-head`, od 1024 px). Tabela z przyklejonym nagłówkiem: pojemnik `kv-table-scroll`
  (zamiast `overflow-x-auto`) → `min-w-[…]` → `kv-table-clip rounded-xl` (zamiast `overflow-hidden`) → nagłówek
  `kv-sticky-head`. Od 1024 px oba pojemniki mają `overflow: visible` (inaczej `sticky` nie działa), poniżej tabela
  przewija się w poziomie, a nagłówek się nie przykleja. `KvTable` robi to sam.
- Telefon (poniżej `lg`): panel filtrów schowany, przycisk „Filtry (N)” nad zakładkami i w pasku karty wysuwa ten sam
  panel od dołu (Gotowe / Esc / kliknięcie w tło zamyka, strona pod spodem się nie przewija) — bez drugiej kopii filtrów.
  Ramka statystyk i flaga w głowie karty są mniejsze poniżej `sm`.
- Tabele na telefonie (poniżej `md` = 768 px; wzorzec: Piłkarze, ustalone 2026-12-01) — bez przewijania w bok:
  * kolumny: pozycja (stała szerokość — nie zależy od liczby cyfr) · nazwa · **kolumna stała** · **kolumna zmienna**.
    Stała = najważniejsza liczba zakładki (Piłkarze → Ogólne, Kartki: Mecze); zmienna = statystyka z „Według”
    (na start: Ogólne — Gole, Kartki — Żółte). Debiuty: data (z lewej, zamiast pozycji) · nazwisko · zmienna (na start
    Wiek; Pożegnania — tak samo, data ostatniego meczu); grupy Wg lat / dekad: rok · Liczba (stała) · zmienna; Wg
    meczu: data · rywal · Liczba · Gole.
    Widoki, w których kolumna zmienna byłaby same zera (Ogólne „0” — liczy się ławka; Kartki „Bez żółtej” — liczą
    się występy): jedna kolumna (Ławka / Mecze), druga dopiero po wybraniu w „Według” innej statystyki.
- Nazwy pasków (decyzja użytkownika 2026-12-08; wcześniej pasek nazywał się „Widok”, a wybór na telefonie „Pokaż”):
  „Widok” mylił się z formą prezentacji (tabela / wykres / mapa — ikonki z prawej), a przyciski wybierają, **którą
  listę** pokazać. Dziś: pasek widoków — **„Pokaż”** (w kodzie dalej widoki: `KvViewBar`, `view`; także w pasku karty
  „Pokaż: X”); drugi pasek pod nim — podpis według tego, co wybrano wyżej: **„Na mapie”** (miara mapy), **„Na wykresie”**
  (co pokazuje wykres), nazwa widoku („2+ w meczu”, pod nim „W tabeli”); wybór statystyki nad tabelą na telefonie (`KvMobileSort`) —
  **„Według”** (dwa „Pokaż” jeden pod drugim znaczyłyby co innego). Podpis paska na komputerze ma stałą szerokość
  (`KV_VIEW_LABEL_CLASS`, = najdłuższy podpis „Na wykresie”) — przyciski obu pasków zaczynają się w tej samej linii;
  na telefonie szerokość naturalna (stała zabierała po jednym przycisku: Piłkarze → Ogólne „>1 >5”, Występy „Ławka”,
  Trenerzy „Zagraniczni”). Nowy podpis dłuższy od „Na wykresie” — poszerzyć stałą. Dymki przełączników: „Łączy się
  z każdym wyborem w »Pokaż«” (nie „z każdym widokiem”).
- Druga belka przy każdym wykresie i mapie (decyzja użytkownika 2026-12-14, uwaga testerów): forma „Wykres” / „Mapa”
  ma zawsze pasek „Na wykresie” / „Na mapie” — także gdy pokazuje jedną rzecz (wtedy jeden zapalony przycisk z nazwą
  tego, co jest na wykresie, np. „Długość kadencji”, „Okres gry”). Mówi, co widać, i każdy wykres ma ten sam układ.
  Przy wykresie pod „Pokaż” jest **tylko** ta belka (przypomnienie użytkownika 2026-12-16 — Mecze → Kartki: belka widoku
  „Kartki w meczu: Polski · Rywala · Obu drużyn” (dziś „Liczba kartek”) przy wykresie sugerowała, że to kilka
  wykresów): belka widoku (wybór
  wewnątrz widoku, „W tabeli”) przy wykresie znika; jeśli jej wybór zmienia wykres, przechodzi do „Na wykresie” jako
  przyciski nazwane tym, co pokazuje wykres („Kartki rywala”) — ten sam stan w adresie,
  więc po powrocie do tabeli belka widoku pokazuje ten sam wybór. Wykresy mogą też być niezależne od widoków tabeli
  (zasada użytkownika 2026-12-17: część danych lepiej wygląda w tabeli, część na wykresie, a te same dane mogą mieć
  jedno i drugie; Kartki → Czerwone: tabele Ogólne · Punkty i gole · Wynik przy kartce, wykresy Gole na 90 minut ·
  Wynik przy kartce) — wtedy „Na wykresie” ma własne przyciski, te same przy każdej tabeli. Nazwa wykresu nie powtarza nazwy innego widoku
  z „Pokaż” (Kartki → Wszystkie: „Mecze wg liczby kartek”, nie „Kartki w meczu”). Nowa zakładka — sprawdzić każdy
  wykres: jedna belka „Na wykresie”. Wykres z jedną rzeczą — `KvChartNameBar` (`KadraV2Layout.tsx`, od 2026-12-29;
  wcześniej przepisywany w każdej karcie i 2026-12-28/29 pominięty w 7 wykresach: Rywale → Ogólne Bilans / Wynik
  pierwszego meczu, Bramki → Atak i obrona, Kluby → Debiuty Debiutanci / Nowe kluby w kadrze, Zawodnicy → Zawodnicy /
  Polska czy zagranica — przypomnienie użytkownika).
- Pasek „Pokaż” (`KvViewBar`): zawsze jeden rząd (ta sama wysokość na każdej zakładce — nic nie skacze); gdy przyciski
  się nie mieszczą — tyle, ile się zmieści, i „+N” (ile ukrytych, zielony tekst; po dotknięciu wszystkie w kolejnych rzędach i „−”), jak zakładki;
  wybrany widok i włączone przełączniki zawsze widoczne; wybór widoku zwija pasek.
  `toggles` — przełączniki łączące się z każdym widokiem, za kreską (na telefonie bez kreski), np. „W polu”.
  `forms` (2026-12-23) — druga grupa przycisków za kreską, przed przełącznikami: forma tego samego wykresu („Słupki /
  Linia”, §28); jeden zawsze świeci, przyciski, nie pola — zmieniają rodzaj wykresu, nie tylko liczby.
  Wygląd (decyzja użytkownika 2026-12-08, po porównaniu zrzutów 4 wariantów): widoki — przyciski (wybór jednego,
  świeci się zawsze dokładnie jeden), przełączniki — pola wyboru (`KvViewCheck`: kwadracik przed nazwą, bez tła;
  zaznaczony — zielony kwadracik z ptaszkiem i zielona nazwa; style `.kv-check*` w globals.css). Wcześniej wyglądały
  jak widoki i nie było wiadomo, czy „Wszyscy” to filtr jak „>1”. Odrzucone: wypukłe „wciskane” guziki (różnica
  niewidoczna przy 13 px), widoki zrośnięte w jeden blok (na telefonie łamie się brzydko na dwie linie), przerywana
  ramka (już znaczy „częściowo” w panelu filtrów). Koszt: ok. 12 px na przełącznik; wysokość paska bez zmian (39,5 px).
  Pary wykluczające się („>1” / „>5”, Polacy / Zagraniczni, W polu / W bramce) — zaznaczenie jednego odznacza
  drugie (przyjęte jako drobna niekonsekwencja pól wyboru).
  Kartki od 1970 r. to nie przełącznik, tylko zasada (2026-12-08): zakładki kartek na wszystkich kartach liczą zawsze
  tylko mecze od 31 maja 1970 r. — `lib/public/cards.ts` (`CARDS_SINCE`, `cardsCount`, opis `CARDS_SINCE_NOTE` do
  dymków, `anyCardMatch` + `NO_CARD_MATCHES_MESSAGE` — komunikat pustej listy, gdy filtry kończą się przed 1970 r.).
  Wcześniej kartek nie było: stare mecze zaniżałyby średnie na mecz, a „Bez żółtej” objęłoby wszystkich zawodników
  sprzed 1970 r. Informacja w dymkach (kolumna Mecze, widoki, ramka); Mecze na zakładce kartek = mecze od 1970 r. (u
  zawodników grających przed i po 1970 mniej niż w Ogólnych). Same liczby kartek bez średnich (Debiuty → Kartki
  w debiucie, mapa województw w Statystykach, strona zawodnika) — bez zmian. Sędziowie → Kartki i karne: kartki od
  1970 r., karne i Mecze ze wszystkich meczów.
  „Wszyscy” / „Wszystkie” to widok (cała lista bez zawężenia widokiem), nie filtr: świeci się także przy zaznaczonym
  przełączniku („Wszyscy” + ☑ „>1”), a jego wybór nie wyłącza przełączników — wyłącza się je odznaczeniem (2026-12-08;
  wcześniej gasło i działało jak „wyczyść przełączniki”). W pasku karty bez nazwy widoku domyślnego, sam przełącznik
  (np. „Pokaż: W polu”). Nazwa widoku mówi, co jest na liście: Piłkarze → Kartki — „Ukarani” (lista ma tylko
  zawodników z kartką; decyzja użytkownika 2026-12-08), nie „Wszyscy”.
  Progi występów „>1” / „>5” to przełączniki (od 2026-12-01, wcześniej widoki) — łączą się z każdym widokiem
  (np. „Kapitan + >5”, „Bez gola + >5”); Ogólne, Występy, Gole, Kartki, Bramkarze; „>5” tylko reprezentanci Polski;
  bez progu w widoku „Bez występu”. „>0” (2026-12-02) tylko w Ogólnych Polski (tam lista ma też zawodników tylko
  z ławką; gdzie indziej i u Rywali nic by nie zmieniał); kolejność rosnąco „>0 >1 >5”. „>0” nie zawęża liczb drużyny
  w ramce (Mecze, Gole zostają jak na karcie Mecze — nie usuwa żadnego meczu ani strzelca); działa też na mapę. Zasada: widok decyduje, co pokazuje lista (podzbiór, kolumny), przełącznik ogranicza zestaw.
  Piłkarze: „Bez występu” tylko Występy Polski; „Bez żółtej” tylko Kartki Polski (przełącznik „Po 1970” usunięty
  2026-12-08 — Kartki zawsze od 1970 r., Polska i Rywale; stary `since1970=1` w adresie pomijany);
  „Bez gola” oraz przełączniki „W polu” / „W bramce” (pozycja w meczu — liczone tylko mecze w polu / w bramce; do
  2026-12-14 „Bez bramkarzy” / „Bramkarze” — skrócone, żeby pasek Goli zmieścił się bez „+1”, decyzja użytkownika)
  tylko Gole.
- Zakładki (`KvTabs`): gdy wszystkie się nie mieszczą (telefon) — tyle, ile się zmieści, i z prawej „+N” — ile ukrytych,
  zielonym tekstem bez ramki i tła, żeby nie mylił się z wybraną zakładką (2026-12-03; po dotknięciu wszystkie
  w kolejnych rzędach i „−”); „+N” tylko gdy coś się nie mieści, aktywna zawsze widoczna (zajmuje ostatnie
  miejsce), wybór zakładki zwija listę. Szerokości z niewidocznej kopii, pomiar przy zmianie szerokości.
  Niewidoczne kopie do pomiaru (`KvTabs`, `KvViewBar`) — zawsze w pudełku 0×0 z `overflow-hidden` (kopia `w-max` w środku):
  kopia szersza od ekranu poszerzała stronę na telefonie (obszar układu 760 px przy ekranie 390 px), a panel filtrów
  „od dołu” i elementy `fixed` lądowały poza ekranem (2026-12-02). Test: `document.documentElement.scrollWidth` ==
  `clientWidth` (nie `innerWidth` — ten rośnie razem ze stroną).
  Długa nazwa zakładki — wyjątkowo w dwóch linijkach, 13 px, interlinia 13 px (`KvTab.lines`; `label` — pełna nazwa
  w pasku karty): wysokość paska zakładek bez zmian (52 px). Dziś tylko Piłkarze → „Debiuty i pożegnania” (decyzja
  użytkownika 2026-12-21: w jednej linijce 17 px ostatnia zakładka chowała się pod „+1” przy 1440 px; w dwóch
  zakładka jest węższa niż dawne „Debiuty” — 127 zamiast 133 px).
- Piłkarze — zakładki (kolejność 2026-12-03): Ogólne (domyślna) · Występy · Gole · Wiek · Kartki · Debiuty i pożegnania (do 2026-12-21 „Debiuty”; w adresie dalej `tab=debuts`) · Bramkarze ·
  Karne i ET (Rywale: Ogólne · Gole · Wiek · Kartki · Bramkarze · Karne i ET). Ogólne = przegląd (Mecze, Minuty, Gole, Asysty,
  Żółte, Czerwone); widok „Bilans” (Polska i Rywale, 2026-12-02): Mecze · Z · R · P · Pkt/mecz · % zw. (wynik drużyny
  zawodnika w meczach, w których zagrał; seria karnych = remis; średnie z meczów z wynikiem) · bramki na boisku + · − ·
  +/− (migracja 079); lista — zawodnicy z występem, na start kolejność wg Z, telefon: Mecze + Z; ramka Zawodnicy · Mecze ·
  Pkt/mecz drużyny (Rywale — rywali przeciw Polsce); rozwinięcie — mecze zagrane: minuty i „+2 −1”.
  Rywale — okres przy nazwisku (2026-12-13, decyzja użytkownika; jak Trenerzy i Sędziowie): zakładki z liczbami (Ogólne,
  Gole, Kartki, Bramkarze, Karne i ET; bez Wieku — własne kolumny, Okres w Rozpiętości) — lata pierwszego i ostatniego
  zagranego meczu przeciw Polsce (wg filtrów, `playerPeriod`), w nawiasie za flagami, mniejszą szarą czcionką, dymek
  z datami; telefon — „Okres” na początku linijki w rozwinięciu. Sama ławka — bez okresu. Polska — bez zmian.
- Piłkarze → Ogólne → „Przeciwnicy” (`view=opponents`, 2026-12-28, prośba użytkownika: z iloma rywalami zawodnik grał
  i ilu strzelił; decyzja — druga belka „Przeciwnicy”, nie grupy w „Pokaż”). Tylko Polska (w Rywalach widoku nie ma,
  adres wraca do Wszyscy). Przeciwnik = kraj-następca jak na karcie Rywale (`opponentSuccessorId`; ZSRR → Rosja,
  RFN → Niemcy; dawne nazwy w dymku nazwy w rozwinięciu); liczą się tylko mecze zagrane (sama ławka nie), gole
  z karnymi, bez samobójczych, seria karnych = remis. Belka „Przeciwnicy” (`om`, w adresie tylko poza „Z golem”;
  zmiana widoku, zakładki i trybu wraca do „Z golem”): Z golem · Z golem lub asystą · Pokonani (zwycięstwo z tym
  krajem). Kolumny: Występy — Mecze · Przeciwnicy — Grał z · grupa miary — Gole / G+A / Zwycięstwa · Przeciwnicy · %
  (`lib/public/players/opponents.ts` + testy, `rankGroupsFor(…, measure)`); na start kolejność wg Grał z (przy
  równych — więcej przeciwników z miarą); telefon: Grał z + % („% z golem” / „% G lub A” / „% pokon.”). Lista —
  zawodnicy z występem; dymki: z kim najczęściej, komu najwięcej, w % — wszystkie trzy procenty. Ramka Zawodnicy ·
  Przeciwnicy · Przeciwnicy na zawodnika. Rozwinięcie — przeciwnicy od najczęstszego (flaga, nazwa, mecze, gole
  i asysty, Z·R·P, lata; flaga z nazwą — odnośnik do strony kraju `/countries/{id}`, jak na karcie Rywale — uwaga
  użytkownika 2026-12-28), na dole „Bez gola: N przeciwników” i „Strona zawodnika”. Wykres (ikonka,
  `PlayerOpponentsChart`) — 20 zawodników z największą liczbą przeciwników: słupek = przeciwnicy, pełny odcinek =
  część z miary, blady = reszta, napis „39 z 69 · 57%”; podziałka dobierana do szerokości (telefon 0–75, nie 0–100);
  belka „Na wykresie” = ta sama miara; klik — tabela z otwartym wierszem.
- Piłkarze → Debiuty i pożegnania → „Pożegnania” (`dgroup=last`, 2026-12-21, uwaga testerów „gole w ostatnim meczu”;
  decyzje użytkownika: miejsce — dawne Debiuty, obok „Gole w debiucie”; tylko zawodnicy, którzy zakończyli karierę
  piłkarską = odznaczony w bazie znacznik „Aktywna osoba” (nie reguła „bez meczu od 2 lat”). **Zasada znacznika
  (użytkownik):** aktywny = jeszcze gra w piłkę (na dowolnym poziomie), więc teoretycznie może dostać powołanie —
  rezygnacja z gry w kadrze (Grosicki, Szczęsny) nie odbiera aktywności; podział na aktywnych piłkarzy i aktywnych
  reprezentantów będzie w innym module serwisu — w module reprezentacji tego nie mieszać. Pole „Z golem”; tego samego dnia zakładka „Debiuty” → „Debiuty i pożegnania”, w pasku „Wszyscy” →
  „Debiuty”, „Ostatni mecz” → „Pożegnania” — pasek: Debiuty · Wg lat · Wg dekad · Wg meczu · Pożegnania; grupy dotyczą
  debiutów). Ta sama lista co Debiuty (`DebutEntry`, pole `debut` = ostatni mecz, napisy
  `CAREER_END_TEXT`): data ostatniego zagranego meczu (cała kariera, bez filtrów — filtry i Okres „rok ostatniego meczu”
  wybierają, czyje ostatnie mecze widać) · nazwisko (trener w tym meczu) · wiek · gole · kartki · wynik · dorobek;
  z lewej pozycja na liście zamiast numeru debiutanta; sortowanie po dacie: przy tym samym meczu alfabetycznie.
  Nagłówki kolumn: „Ostatni mecz” (data) · Wiek · „Gole w meczu” · „Kartki w meczu” (krócej niż „w ostatnim meczu” —
  kolumna 4 rem, trzy linijki wychodziły ponad belkę; pełne nazwy w dymkach i w „Według”).
  Ramka: Zawodnicy · Średni wiek (w ostatnim meczu) · Z golem. Pole „Z golem” (`dgoal=1`, tylko w tym widoku, zmiana
  widoku je zdejmuje) — gol z gry albo z karnego, bez samobójczych. Filtr Status „nie dotyczy” (wyszarzony; `status`
  z adresu pomijany i nieliczony w „Skasuj filtry”). Bez wykresu i grup. Dziś: 428 zawodników, 12 z golem (Boguski —
  2 gole z San Marino 2009; najnowszy — Paweł Brożek, Mołdawia 2014). Podejrzane znaczniki (Kuchar, Karwan) —
  TODO.md.
- Dwie role — piłkarz i trener (2026-12-14, decyzje użytkownika; `lib/public/dualRoles`): zawsze po tej samej stronie
  (Polska — grał dla Polski i prowadził Polskę: Urban, Brzęczek, Janas, Boniek, Majewski, Pawlak; Rywale — grał przeciw
  Polsce i prowadził rywala Polski, ok. 46 osób; przypadków „grał dla Polski, prowadził rywala” w danych nie ma).
  Statystyka na obu kartach, lustrzanie — najpierw rola karty: Piłkarze → Ogólne → „Też trener” (`view=alsoCoach`):
  Jako piłkarz — Mecze · Gole · Pkt/mecz | Jako trener — Mecze · Pkt/mecz | Łącznie — Mecze · Pkt/mecz (bez goli; mecz,
  w którym i grał, i prowadził drużynę — raz); Trenerzy → Ogólne → „Też piłkarz” (`view=alsoPlayer`, u Rywali obok „Wg
  reprezentacji”): Jako trener | Jako piłkarz | Łącznie. Mecze jako piłkarz = zagrane (sama ławka się nie liczy);
  Pkt/mecz — 3/1/0, seria karnych = remis, w dymku bilans roli. Lista: osoby z drugą rolą (bez filtrów), które w zakresie
  filtrów mają mecz w roli karty — druga rola wg filtrów (może być 0). Na start kolejność wg Łącznie → Mecze; telefon:
  stała — mecze roli karty („Piłkarz” / „Trener”), zmienna — na start „Łącznie”. Bez progów (>0 / >1 / >5) i bez Polaków /
  Zagranicznych. Ramka: Zawodnicy · Mecze jako piłkarz · Mecze jako trener (Trenerzy — Trenerzy · Mecze jako trener ·
  Mecze jako piłkarz). Rozwinięcie — mecze obu ról od najnowszego, znaczek P (minuty, gole) / T (wspólnie, w zastępstwie);
  sortowanie po kolumnie roli — najpierw mecze tej roli. Dane drugiej roli dopiero w tym widoku: Piłkarze — zbiór
  `coaches`, Trenerzy — `players-poland` / `players-rivals` (adres z widokiem — pobieranie od razu).
  Znaczek w wierszu (wszystkie zakładki, także Debiuty i Kadencje): T przy piłkarzu, P przy trenerze — zawsze ostatni
  (za flagami, okresem, flagą Polski i innymi znaczkami), przed strzałką; dymek — rola i kraj. Z ról osoby (rola
  z publicznych meczów + kraje reprezentowane / prowadzone), bez pobierania drugiego zbioru — sprawdzone: zgodne
  z wyliczeniem z meczów co do osoby. W samym widoku „Też trener” / „Też piłkarz” — bez znaczka (miałby go każdy).
- Urodzeni w Polsce (2026-12-21, pomysł i decyzje użytkownika): Rywale → Ogólne → „Urodzeni w Polsce”
  (`view=bornPoland`, tylko Rywale) — rywale Polski urodzeni w Polsce: w Polsce w dniu urodzenia ALBO w mieście, które
  dziś leży w Polsce (`lib/public/players/bornInPoland`; oba kraje z krotki osoby, zasady historii miast — sekcja 19).
  Kolumny: Urodzony → Miejsce (bez sortowania, do dwóch linijek; „Opole”, przy innym kraju „Wrocław, Niemcy (dziś
  Polska)”) · Mecze · Gole · Żółte · Czerwone — bez Minut i Asyst, żeby tabela miała szerokość „Wszyscy” (przy 1440 px
  nazwiska z okresem w całości). Bez progów; ramka Zawodnicy · Mecze · Gole (zawodników z listy); rozwinięcie — mecze
  przeciw Polsce; telefon — „Urodzony” w linijce rozwinięcia. Miasto ze zbioru `player-birthplaces` (od 097 także ci
  rywale), pobieranego dopiero w tym widoku. 2026-12-21: Klose, Podolski, Trocha (NRD), Radziński (Kanada).
  Wiek (2026-12-03; rekordy — statystyka punktowa, nie trend): widoki = rodzaj rekordu — Wszyscy (występ) · Strzelcy
  (gol) · Bramkarze (występ w bramce) · 90 minut (co najmniej 90 minut na boisku; w dogrywce wystarczy 90) · Kapitanowie ·
  Czerwone kartki · Najmłodszy / najstarszy (te cztery tylko Polska) · Rozpiętość (tylko Rywale — u Polski w Występach). Jeden wiersz na zawodnika: kolumny Wiek (lata i dni; jedyna
  sortowalna — ▲ najmłodsi, na start: wiek przy pierwszym takim meczu; ▼ najstarsi: przy ostatnim) · Mecz (data, wynik
  z flagami; telefon — rok); bez daty urodzenia — „–”, na końcu; rekord z `ageInfo` (`AGE_EVENTS` — które mecze się
  liczą). Bez progów „>1” / „>5” i bez mapy (Wszyscy — wykres „Gole na mecz według wieku”, §18); filtry meczów działają (np. najmłodszy strzelec w meczach o stawkę).
  Ramka (wersja A): Zawodnicy · Najmłodszy · Najstarszy (wiek; nazwisko, data i rywal w dymku). Rozwinięcie — mecze
  tego rodzaju z wiekiem w każdym i znakiem widoku (gole, puszczone, kartka, „C”, minuty); przy ▲ od najstarszego meczu
  (rekord na górze), przy ▼ od najnowszego. Rozpiętość (`span`; Polska — Występy, Rywale — Wiek, bo Rywale nie mają
  Występów; decyzja 2026-12-07 — to długość kariery, nie wiek): Mecze · Okres (lata pierwszego i ostatniego meczu, bez
  sortowania) · Rozpiętość (lata i dni, pełny czas — także przez wojnę; telefon — lata z jednym miejscem po przecinku,
  poniżej roku dni; jeden mecz — „–”, na końcu); ramka Zawodnicy · Najdłuższa · Średnia. Polska (2026-12-14) —
  w „Okresie gry” także Mecze kadry (mecze reprezentacji od debiutu do ostatniego meczu, oba włącznie: rozegrane, bez
  walkowerów, w zakresie filtrów — te same daty co „Opuszczone” w Powrotach) i „% zagranych” (występy / mecze kadry,
  w dymku „Zagrał w 172 z 216 meczów kadry…”; `lib/public/players/teamShare.ts`); tylko od 3 występów (decyzja
  użytkownika; mniej — „–”, na końcu). Kolejność na start bez zmian (wg rozpiętości): wg procentu na górze są krótkie
  kariery (3 mecze z rzędu = 100%), obok widać długość kariery. Rywale — bez tych kolumn. Przełącznik Polska / Rywale
  zostaje w Rozpiętości (zmienia zakładkę: Występy ↔ Wiek). Dawne adresy: Rywale → Ogólne → Wiek / Rozpiętość — zakładka
  Wiek; Polska `tab=age&view=span` — Występy.
  Najmłodszy / najstarszy (`ageExtremes`, tylko Polska, 2026-12-14; nie rekord wieku, tylko ranking — bez `ageInfo`):
  w każdym meczu spośród zawodników Polski, którzy zagrali (także z ławki), najmłodszy = najpóźniejsza data urodzenia,
  najstarszy = najwcześniejsza; ten sam dzień — liczy się każdemu; mecz, w którym ktoś z grających nie ma daty
  urodzenia (albo jeden zawodnik w danych) — pominięty, bez dopisku (`lib/public/players/ageExtremes.ts` + testy).
  Rekord meczu liczony ze wszystkich zawodników trybu (wyszukiwarka i status go nie zmieniają), filtry wybierają mecze.
  Kolumny: Mecze · Najmłodszy (Mecze · %) · Najstarszy (Mecze · %) — % = część meczów zawodnika (dymek „w 20 z 32
  meczów”); lista — zawodnicy z co najmniej jednym takim meczem; na start Najmłodszy ▼, przy równych wyżej wyższy
  procent (po % — więcej meczów; `EXTREME_TIE`). Progi „>1” / „>5” działają (tylko w tym widoku Wieku — procenty
  przy małych próbkach). Telefon: Najmł. (stała) + Najst. (zmienna), napisy z `short`. Rozwinięcie — mecze, w których
  był najmłodszy albo najstarszy (przy sortowaniu po kolumnie grupy — najpierw te), znaczek „najmł.” / „najst.”
  (dymek: ex aequo, drugi w kolejności i różnica wieku) i wiek w dniu meczu. Ramka: Zawodnicy · Najczęściej
  najmłodszy · Najczęściej najstarszy (liczba; nazwiska w dymku). Na później: znaczek w składzie na stronie meczu
  i linijka na stronie zawodnika.
  Występy — widoki z własnymi kolumnami: „Wszyscy” (z występem; Mecze · Minuty · Min/mecz), „1. skład” (Mecze ·
  1. skład · % 1. skład · Zmieniony · Pełne), „Ławka” (Mecze · Z ławki · % z ławki · Ławka), „Kapitan” (Mecze ·
  Kapitan · Gole kap. · % kapitan), „Bez występu” (tylko ławka, w kodzie `zero`). Udziały liczone od wszystkich występów; na start kolejność wg
  liczby (nie procentu). „Wszyscy” (Polska) — też Wykres (zawodnicy wg liczby meczów — przedziały; sekcja 18) i Mapa.
  „Rozpiętość” (Polska) — jak opisano przy Wieku; też Wykres „Okres gry” (pasek od debiutu do ostatniego meczu,
  kolejność tabeli — od najdłuższej kariery; sekcja 18).
  „Powroty” (Polska, 2026-12-07, w kodzie `comebacks`): zawodnicy z przerwą co najmniej roku (rocznica daty) między
  dwoma kolejnymi występami na boisku (ławka przerwy nie przerywa); jeden wiersz na zawodnika — jego najdłuższa
  przerwa. Kolumny: Powrót — Przerwa (lata i dni; jedyna z sortowaniem, na start malejąco), Lata („2003 → 2014”, daty
  i rywale w dymku), Opuszczone (mecze kadry w czasie przerwy — rozegrane, bez walkowerów, w zakresie filtrów; pokazują
  wagę przerwy i dziury w danych sprzed 1989); Mecze / gole — Przed · Po, każda jako „mecze/gole” („12/3”; bez
  sortowania, więc scalone — oszczędza miejsce; słowami w dymku; bez „Mecze” razem = przed + po). Rozwinięcie: każda
  przerwa od roku (od najdłuższej) — ostatni mecz przed nią i mecz powrotu.
  Ramka: Zawodnicy · Powroty (wszystkie przerwy od roku — zawodnik może wracać kilka razy; w dymku ilu wracało więcej
  niż raz i kto najczęściej; 2026-12-10 zamiast mało czytelnej „Średniej” najdłuższych przerw) · Najdłuższa. Telefon: sama Przerwa, reszta w pierwszej linijce
  rozwinięcia (`summary` kolumny: „Mecze/gole przed”…). Filtry, wyszukiwarka i progi działają; bez wykresu i mapy (bez
  ikonek form). Liczone tylko w tym widoku (`applyComeback`; lista przerw w `PlayerEntry.comebacks`, liczby
  najdłuższej w statystykach). Wojna (decyzja użytkownika 2026-12-07): przerwa liczy się bez czasu, w którym kadra
  nie grała (`WAR_BREAK` 27.08.1939 – 11.06.1946, `lib/public/players/comebacks.ts` — `adjustedGap`, `findComebacks`):
  mecz tuż przed wojną i tuż po niej to nie powrót, 1937 → 1947 to ok. 2 lata, nie 9; próg, sortowanie i Przerwa —
  bez wojny, Lata — prawdziwe daty, dymki Przerwy i Lat — „Pełny czas: … — bez N dni wojny”. Rozpiętość liczy
  pełny czas (mówi o czym innym) — wojny nie odejmować.
  Widoki tylko z kolumnami, które coś w nich mówią (2026-12-07): Gole → „Bez gola” — same Mecze; „Samobójcze” — Mecze ·
  Gole · Samob.; Kartki → „Bez żółtej” — Mecze i Czerwone bez sortowania (czerwoną ma tam 2 z 265 zawodników —
  informacja, nie ranking; kolumna bez sortowania = sam napis w nagłówku, poza „Według”).
  Gole: tylko zawodnicy z występem (Rywale: z golem / asystą); widok „Samobójcze”. Polska → „Wszyscy”
  (2026-12-07): kolumna „% z golem” po „Śr. na mecz” — mecze z co najmniej jednym golem / występy (regularność; średnią
  zawyża jeden mecz z kilkoma golami); w dymku „Gol w 61 z 172 meczów”; nie u Rywali (1–3 mecze z Polską) ani w „Bez
  gola”; bez mapy; małe próbki — przyciski „>1” / „>5”.
  Gole — widok „2+ w meczu” (2026-12-07, Polska i Rywale; od 2026-12-14 jeden przycisk zamiast trzech — trzy
  przyciski „Gole 2+” / „Asysty 2+” / „Punkty 2+” robiły „+1” na pasku „Pokaż”; decyzja użytkownika): mecze, w których
  zawodnik miał co najmniej 2 gole / asysty / punkty (gol + asysta); gole z karnych się liczą, samobójcze nie. Pod
  „Pokaż” dwa paski: **„2+ w meczu”** — miara: Gole · Asysty · Punkty, i pola wyboru progu (jedno naraz, żadne = 2+;
  progi narastające — „3+” obejmuje też mecze z 4): 3+, 4+, „Klasyczne” (tylko Gole), oraz „Z ławki”; **„W tabeli”** —
  Mecze (wiersz = jeden mecz zawodnika: liczba · Mecz (data, wynik; bez sortowania) · Wiek w dniu meczu; Punkty — Pkt ·
  G · A; kolejność od największej liczby, potem od najnowszego meczu; telefon: liczba albo wiek + rok meczu) / Piłkarze
  (ranking: 2+ · 3+ · 4+ · Klasyczne). Pasek karty: „Pokaż: 2+ w meczu · Gole · Piłkarze · 3+”.
  Nagłówki zostają wszystkie także po zawężeniu (nic nie skacze); kolumna progu jest podświetlona jako sortowanie.
  W tabeli Piłkarze próg zawęża listę do zawodników z takim meczem i układa ją według jego kolumny; sortowanie po innej
  kolumnie zdejmuje próg (lista wraca do wszystkich z 2+; w tabeli Mecze próg zostaje — np. 3+ wg wieku). Zmiana miary
  zachowuje tabelę, próg (poza „Klasyczne” przy Asystach / Punktach) i „Z ławki”; ponowne kliknięcie „2+ w meczu” na
  „Pokaż” nie zmienia miary. W tym widoku nie ma progów „>1” / „>5”, przełączników bramkarzy ani mapy (bez ikonek
  form). Ramka: Występy (mecze zawodników — dwóch zawodników w jednym meczu = dwa) · Zawodnicy · Gole / Asysty /
  Punkty (w tabeli Piłkarze Zawodnicy pierwsi). Klasyczny hat-trick (migracja 085, liczy baza — karta nie zna
  kolejności goli): trzy gole z rzędu tego samego zawodnika w jednej połowie, bez żadnego innego gola pomiędzy (także
  samobójczego i gola bez strzelca); dogrywka to dwie osobne połowy; znaczek „klas.” (nie „K” — to litera na ikonie
  gola z karnego). Adres bez zmian (stare linki działają): miara w `view=goals2|assists2|points2`, `mg=player`,
  `mc=3|4|classic`, `sub=1`. „Z ławki” (2026-12-09, tylko Polska, decyzja użytkownika — przy każdej mierze): łączy się
  z progiem — liczą się tylko mecze po wejściu z ławki (dziś 6 meczów z 2+ golami); poza widokiem i przy zmianie
  zakładki — wyłączone.
  W rozwinięciu i liście meczów minuty ze strzałką wejścia (`MinutesMark`).
  Gole → Mecze — grupa **„Minuty do N. gola”** (2026-12-21, uwaga testerów „najszybszy hat-trick, najszybsze 2 gole”;
  decyzja użytkownika — oba odczytania naraz, bez nowego przycisku, bo pasek Goli jest pełny): N = próg (2+ → 2,
  3+ i Klasyczne → 3, 4+ → 4). **Od 1. gola** — minuty od pierwszego do N-tego gola najszybszej serii N kolejnych goli
  (przy 4 golach i 3+ — najszybsza trójka); **Od wejścia** — minuta gry przy N-tym golu (1. skład od początku meczu,
  z ławki od wejścia: wejście w 60. i gol w 60. = 1. minuta; tylko Polska — u Rywali nie ma minut wejść). Zegar
  (`lib/public/players/goalSpeed`, testy obok): doliczony czas się liczy (90+3 = 93 — inaczej hat-trick Lewandowskiego
  z Gruzją w 4 minuty wychodził w 1), przez przerwę doliczony czas poprzedniej części ginie (44' i 46' = 2 minuty) —
  inaczej niż minuty gry z 088 (Najszybsi), które doliczony czas pomijają. Minuty z `match-summary` (pobierany dopiero
  w tym układzie, w komórkach „…”), wejścia z `subOn` (090). Na start ▲ (najszybsi), przy równych — więcej goli, potem
  nowszy mecz; dymek — minuty goli, seria / wejście. Asysty i Punkty — bez tej grupy. Telefon — w „Według”.
  Gole → „Z ławki” (`view=subgoals`, 2026-12-09, tylko Polska — u Rywali składy bywają niepełne; decyzja użytkownika):
  zawodnicy z co najmniej jednym wejściem z ławki. Kolumny: Z ławki — Wejścia · Gole | Wszystkie gole — Gole · % z ławki
  (część goli zawodnika). Bez „Gol/min z ławki” — był, użytkownik usunął go jako niepotrzebny, a nawet mylący; nie wracać.
  Gole z 1. składu = różnica, bez kolumny; w „Wszyscy” kolumny „Z ławki” nie ma (decyzja użytkownika). Kolejność:
  gole z ławki, przy remisie mniej wejść wyżej; telefon: Wejścia + wybrana. Rozwinięcie: mecze po wejściu
  z ławki. Ramka: Zawodnicy · Gole z ławki · „16% wszystkich goli” — procent z goli wszystkich zawodników w zakresie
  filtrów, wyszukiwania i progu (nie tylko listy widoku; nieznany skład — pominięty). Forma „Wykres” (`SubGoalsChart`,
  także telefon): gole według dekad (jak w Debiutach, 1981–1990), słupek = 1. skład (dół) + z ławki (góra), nad
  słupkiem procent z ławki; dwa stopnie jednej zieleni `--kv-chart-stack-base/top` (walidator palety), legenda nad
  wykresem; najechanie / dotknięcie — liczby dekady, bez przejścia do tabeli (widok nie ma grup dekad, a filtr nałożony
  z wykresu okazał się nieczytelny — zasada wykresów niżej). Samo porównanie „1. skład
  a ławka” to jedna proporcja (ramka) — wykres pokazuje zmianę w czasie; wykres zawodników odrzucony (92 gole
  Lewandowskiego spłaszczają resztę). Druga belka „Na wykresie”: Gole · % z ławki (`cshow=share` — słupki procentu
  goli z ławki według dekad, bez legendy; 2026-12-14).
  Gole → „Najszybsi” (`view=fastest`, 2026-12-14, tylko Polska — uwaga testera, decyzja użytkownika; nazwa krótsza od
  „Najszybciej”, żeby pasek się mieścił): kto najszybciej strzelił 10 / 20 / 30 / 50 goli. Drugi pasek „Najszybsi”: 10 goli · 20 goli · 30 goli · 50 goli (`ng`, brak = 10;
  zmiana widoku albo zakładki — od nowa). Lista: zawodnicy z co najmniej N golami w zakresie filtrów (np. „O stawkę” —
  N-ty gol w meczach o stawkę). Grupa „Do N. gola”: Mecze (występy od debiutu do meczu z N-tym golem włącznie) ·
  Minuty (minuty gry we wcześniejszych meczach + minuta gry, w której padł gol — migracja 088) · Mecz (data, wynik; bez
  sortowania) · Wiek w dniu tego meczu. Na start Mecze rosnąco („najszybciej”); przy równych — mniej minut, potem
  wcześniejszy mecz. Telefon: Mecze + Minuty (albo Wiek z „Według”). Bez progów „>1” / „>5” i przełączników
  bramkarzy; bez wykresu i mapy. Ramka: Zawodnicy · Najmniej meczów · Najmniej minut (w dymku kto, data i rywal; przy
  równych — wszyscy). Rozwinięcie: mecze z golem do meczu z N-tym golem (od niego w dół), przy każdym — które to gole
  w kadrze („16.–19. gol”), mecz z N-tym golem wyróżniony. Liczenie: `lib/public/players/fastestGoals.ts` (testy).
  Bez danych z migracji 088 minuty „–” (kolejność wg meczów działa).
  Gole → „Duety” (`view=duets`, 2026-12-17, tylko Polska — decyzja użytkownika). Druga belka „Duety” (jak
  „Najszybsi”): **Kto komu** · **Razem** (`dv=pair`) i przełączniki **>1 gol** / **>3 gole** (`dmin=1` / `dmin=3`,
  łączą się z oboma widokami; użytkownik wybrał >1 i >3 — przy „>5” Kto komu miałby 1 wiersz). Zmiana widoku albo
  zakładki — od Kto komu, bez progu; Kto komu ↔ Razem — kolejność od nowa, próg zostaje. Nazwa „Kto komu” zamiast
  zatwierdzonej „Strzelec i asystent” — tamta nie mieściła się z przełącznikami na telefonie 390 px (zamiana uzgodniona
  z góry). Wspólne: tylko zwykłe gole Polski (asysta jest wpisana tylko przy nich); wyszukiwarka — którakolwiek z dwóch
  osób; „Tylko aktywni” — obie aktywne; bez progów występów, przełączników bramkarzy, wykresu i mapy; wiersz z dwiema
  osobami (`renderTwoPersonRow`) — na komputerze w jednej linii, na telefonie jedna pod drugą (wiersz 48 px; poniżej
  ok. 340 px dłuższe pierwsze nazwisko się obcina), kolumny telefonu: Gole + wybrana (na start % goli); rozwinięcie —
  mecze z golami (`renderGoalMatches`) i odnośniki do stron obu osób. Dane: `match-summary` pobierany dopiero w tym
  widoku (`PublicPlayersTable` → `onSummariesNeeded`, jak trenerzy w „Też trener”); liczenie
  `lib/public/players/duets.ts` (testy).
  - **Kto komu**: wiersz = strzelec i asystent w kolejności („A po podaniu B” to inny duet niż „B po podaniu A”).
    Kolumny: Duet — Mecze (z golem duetu) · Gole | Część dorobku — % goli strzelca (gole duetu / gole strzelca **bez
    karnych** — przy karnym nie ma asysty, z karnymi procent byłby zaniżony; użytkownik: napisać to w dymku — dymek
    kolumny i komórki „7 z 75 goli strzelca (bez karnych)”) · % asyst asystenta (gole duetu / wszystkie asysty
    asystenta); mianowniki w tym samym zakresie filtrów. Na start Gole, przy równych — więcej meczów, potem wyższy
    % goli strzelca. Strzelec z ikoną gola, asystent z ikoną asysty (szary), nad nazwiskami legenda ikon. Ramka: Duety ·
    Gole z asystą · Najwięcej goli. Rozwinięcie: minuty goli.
  - **Razem**: wiersz = para bez kolejności, gole jednego po podaniu drugiego **w obie strony** (decyzja użytkownika —
    nie wszystkie gole obu: wtedy listę zdominowałby Lewandowski, np. z bramkarzem Szczęsnym 44 gole). Kolumny: Razem —
    Mecze (obaj jednocześnie na boisku) | Gole pary — Gole (dymek: kto ile strzelił po podaniu partnera) · % goli Polski
    (gole pary / wszystkie gole Polski, gdy obaj byli na boisku — także karne i samobóje rywala) · Gole/mecz (gole pary /
    mecze razem). Pierwszy w wierszu — ten, który strzelił więcej goli pary; między nazwiskami „i”, bez ikon. Na start
    Gole, przy równych — wyższy % goli Polski. Ramka: Pary · Gole par · Najwięcej goli. Rozwinięcie: przy meczu nazwisko
    strzelca i minuty (dymki na telefonie nie działają; dymek — kto podał); na telefonie bez ikony, komórka węższa (poniżej
    380 px nazwisko nad minutami), żeby zostało miejsce na skróty drużyn. Czas na boisku odtwarzany z występów
    (`pitchSpell`: 1. skład od początku, zmiennik od minuty wejścia — migracja 090, zejście = początek + minuty gry);
    sprawdzian 2026-12-17: gole drużyny w czasie gry zgodne z `pitchGoalsFor` z bazy w 99,8% występów (13 różnic na
    7802 — zmiana i gol w tej samej minucie, doliczony czas). Zmiennik, który wszedł w minucie zejścia partnera, nie
    grał z nim. Dokładnie (z kolejnością zdarzeń) — wymagałoby migracji z chwilą zejścia; na razie niepotrzebne.
  Pary „grali razem” z bilansem (Z-R-P, punkty — widok w Ogólnych) i grupy 3+ — później (TODO 1c).
  Karne i ET
  (do 2026-12-02 „Karne”): widoki „W meczu” / „Seria karnych” (różne kolumny: Karne · Gole/Strzelone · Obronione ·
  Spudłowane · Skuteczność; kolumna stała na telefonie — Karne) / „Dogrywki” (Dogrywki · Z · R · P · Minuty · Gole —
  tylko zawodnicy, którzy grali w dogrywce; kolumna stała Dogrywki, zmienna na start Minuty; ramka Zawodnicy ·
  Dogrywki (mecze, każdy raz) · Gole w dogr.; rozwinięcie: minuty w dogrywce ze strzałką wejścia / zejścia, gole). Bramkarze: tylko występy w bramce; widoki „Ogólne” (Mecze, Minuty, Czyste konta,
  Puszczone, Pusz./mecz, Pusz./min), „Karne w meczu”, „Seria karnych” (Karne · Obronione · Puszczone · Spudłowane ·
  % obron.). „Co ile minut” (Żółta/min, Gol/min, Pusz./min; 2026-12-08, decyzja użytkownika): bez zdarzenia przy
  rozegranych minutach — „nigdy” (nie „–”: to najlepszy wynik, nie brak danych), dymek z minutami („Nie puścił gola —
  90 min w bramce”); przy „najrzadziej” na górze, przy „najczęściej” na dole, między sobą — więcej minut wyżej
  (`everyMinutes`, wartość nieskończona). Wcześniej „–” zawsze na końcu, więc bramkarz bez puszczonego gola był na dole
  także w rankingu od najlepszych. Bez minut — „–”. Na górze bywają bramkarze z jednym meczem — od tego progi „>1” / „>5”.
  Konfiguracja zakładki według widoku: `rankGroupsFor`, `VIEW_*` / `TAB_*` (kolumna stała, zmienna na
  start, kolejność domyślna) — tabele zamiast funkcji, bo React Compiler inaczej nie zapamiętuje listy.
  Szerokość kolumn na komputerze — `width` kolumny (domyślnie 5,5 rem), szerokość tabeli liczona z kolumn.
  * nad tabelą `KvMobileSort` („Według: X” + przycisk kolejności słowami — `KV_ORDER_COUNT` najwięcej / najmniej,
    `KV_ORDER_DATE` najnowsze / najstarsze, `KV_ORDER_AGE` najstarsi / najmłodsi). „Według” zawsze mówi, według czego
    ułożona jest lista — dlatego na liście jest też kolumna stała i rozpoznawcza (Mecze, Data debiutu, Rok). Wybrana
    statystyka spoza kolumny stałej wchodzi w kolumnę zmienną (wyróżniona); kolumny stałe nigdy nie znikają. Wybór
    kolumny stałej (także nagłówkiem) zostawia w zmiennej ostatnio wybraną statystykę (parametr `show`), żeby kolumna
    nie skakała. Nazwy w „Według” zaczynają się od napisu z nagłówka kolumny (np. „Bezpośrednie czerwone” — „Bezpośr.”).
  * nagłówki kolumn sortują tak samo (skrót); przy nieaktywnych znak ⬍ (`KvHeadGroup sortHint`, `KvSortHintIcon`).
  * nazwa w jednej linijce: na telefonie inicjał imienia (`shortDisplayName`; gdy ten sam skrót ma kilka osób
    w trybie — pełne imię); gdy mimo to się nie mieści — ucięta „…”, **nigdy w dwóch linijkach**.
  * pozostałe liczby — w pierwszej linijce rozwinięcia wiersza; wiersz meczu w jednej linijce: data · skróty FIFA
    („POL – SWE”) · wynik z mniejszymi flagami. Kolumny liczb 3,25 rem; panel karty `p-2` (od `sm` — `p-4`).
  * Technika: siatka `KV_RESPONSIVE_GRID` + `kvGridStyle(komputer, telefon)`, komórki `max-md:hidden` / `md:hidden`,
    pojemnik `kv-table-scroll kv-table-compact` + `md:min-w-[…]` (na telefonie nagłówek kolumn też się przykleja);
    szerokości kolumn w klasach `max-md:grid-cols-[…]` pisane w całości (Tailwind nie składa nazw klas).
  * Mecze (uspójnienie z kartami wzorcowymi 2026-12-09, decyzje użytkownika): lista — data (zamiast pozycji) · mecz
    skrótami FIFA („POL – SWE”, pełne nazwy w dymku) · wynik z małymi flagami · kolumna zmienna; kolumna daty 4.125rem
    (ramka daty ma 65 px); poniżej 340 px (stary iPhone SE, decyzja użytkownika 2026-12-23) krótka data „15.10.23”
    (pełna w dymku), kolumna daty 3.125rem (zmienna `--kv-date-col-m` na korzeniu karty, `KadraV2Layout`) i odstęp
    między kolumnami 4 px — przy 320 px na skrót rywala zostaje ok. 30 px (najszersze skróty 23 px; wcześniej 8 px —
    jedna litera); gdy kolumna nazwy ma mniej niż 3.75rem (telefony ok. 360–375 px; najszerszy „POL – KUW”
    58 px) — sam skrót rywala i sama liczba w nagłówku (`@container`, 2026-12-15; wcześniej przy 360 px „P…”); „Według”: Data,
    +, −, +/−, na start +/−; Po karnych — zamiast zmiennej wynik karnych, Walkowery i Najbliższe — bez kolumny zmiennej
    (Najbliższe — szersza kolumna wyniku na „Dni do: N”). Wg lat / dekad — rok · Mecze · kolumna zmienna, na start
    bilans „7-2-1” w kolorach Z / R / P (wybór Z / R / P / bramek w „Według” — ta liczba). Druga linijka:
    numer meczu · rozgrywki · miasto — tylko na komputerze (na telefonie na stronie meczu); bez trenera i stadionu
    (nazwy stadionów za długie; decyzja użytkownika 2026-12-09, na wszystkich zakładkach). Zakładka Mecze bez kolumny
    Widzowie (lista i Wg lat / dekad) — widzowie są na zakładce Frekwencja (decyzja użytkownika 2026-12-09: jedna
    zakładka, jeden temat; tabela węższa o ok. 100 px). Wiersz meczu = odnośnik do strony meczu,
    bez rozwinięcia (mecz niczego nie sumuje) — poza zakładkami Wyniki i Gole (tam rozwinięcie gol po golu, odnośnik na dole)
    i Kartki (kartki po kolei i sędzia).
    Dogrywki / Po karnych / Walkowery — od 2026-12-15 na zakładce Wyniki. Najbliższe: pasek „Pokaż” z samym „Wszystkie” (wcześniej bez paska —
    tabela podskakiwała przy przełączeniu trybu), sortowanie tylko po dacie (na start ▲ „najbliższe”). Kolumna zmienna
    przy sortowaniu po kolumnie stałej (data / rok, Mecze) — parametr `show`, jak u Sędziów.
  * Mecze → Wg rozgrywek (2026-12-09, `view=competition`, decyzje użytkownika — tabela 9 punktów; druga belka
    i koło 2026-12-14). Belka „W tabeli” (`csplit`, w adresie tylko poza „MŚ i ME razem”) dzieli wiersze — nazwy
    przycisków mówią, co pokażą (użytkownik odrzucił „Rodzaje”): **MŚ i ME razem** (na start; turnieje finałowe ·
    eliminacje · baraże · Liga Narodów · inne rozgrywki · towarzyskie — np. porównanie turniejów z eliminacjami
    niezależnie od MŚ / ME; baraże osobno, także baraże Ligi Narodów; kategorie `components/matches/competitionKinds.ts`,
    wspólne z kołem i słupkami „Rozgrywki” wykresu lat) · **MŚ i ME osobno** (dawny jedyny układ: MŚ i ME w fazach
    turniej / eliminacje / baraże jak filtr „Etap”, Liga Narodów, jej baraże osobnym wierszem, jeden wiersz „Inne
    rozgrywki” bez nazwy rozgrywek — od 2026-12-19, sekcja 23 — przed towarzyskimi) · **O stawkę / towarzyskie** (dwa wiersze; o stawkę =
    wszystko poza towarzyskimi, jak ramka) · **Fazy turniejów** (tylko turnieje finałowe MŚ i ME według fazy z bazy:
    faza grupowa, 2. faza grupowa, 1/16, 1/8, ćwierćfinał, półfinał, mecz o 3. miejsce, finał; pozostałe mecze poza
    podziałem). Kolumny jak Wg lat (Bilans · Bramki · Pkt/mecz), w dymku nazwy pełna nazwa i lata meczów grupy.
    Pierwsza kolumna („Rozgrywki”, w Fazach — „Faza turnieju”) sortuje jak „Rok”: ▼ stała kolejność podziału (od
    turniejów / od MŚ / od meczów o stawkę / od fazy grupowej), ▲ odwrotnie; mecze w otwartej grupie wtedy zawsze od
    najnowszego. Bez edycji turniejów (turnieje — osobno). Wykres (ikonka, komputer i telefon;
    `components/matches/CompetitionChart.tsx`) — zawsze podział „MŚ i ME razem” („osobno” dałoby wycinki po pół
    procenta; inne podziały — w tabeli, bez trzeciej belki). Własna belka „Na wykresie” (`pshow`, w adresie tylko poza
    Mecze) w miejscu belki tabeli, jak Wg lat / dekad (uwaga użytkownika — nie trzy belki naraz): **Mecze** (na start;
    koło — wycinek = mecze, cienki zewnętrzny pierścień dzieli wycinek na Z / R / P; obok, w telefonie pod spodem,
    zestawienie kolor · nazwa · mecze · % · Pkt/mecz, nazwa może zawinąć się do dwóch linijek; w środku suma, przy
    wskazaniu udział) · **Pkt/mecz** (pomysł użytkownika; poziome słupki na wspólnej skali 0–3 w kolorach rozgrywek,
    podziałki co 1, przerywana linia — średnia wszystkich meczów listy, punkty ÷ mecze) · **Bilans** (słupki tej samej
    długości: zwycięstwa / remisy / porażki w % meczów, przerwa 2 px, liczby z prawej). Słupki jako lista z miarą
    (nazwa i liczba meczów pod nią · słupek · liczba; telefon — słupek pod nazwą), małe próby bez ukrywania (baraże —
    5 meczów). Przełączniki koła Zwycięstwa / Gole — usunięte tego samego dnia (uwaga użytkownika). Wskazanie — reszta
    przygaszona, pod wykresem bilans, bramki i Pkt/mecz; kliknięcie (telefon: drugie dotknięcie) — tabela „MŚ i ME
    razem” z rozwiniętym wierszem.
    Kolor baraży `--kv-chart-comp-playoffs` (malina, walidator palety w obu motywach). Grupy zakładki Mecze (lata,
    dekady, rozgrywki): Bilans · Bramki · Pkt/mecz (5 rem, jak u Sędziów; decyzja użytkownika 2026-12-09), pod Pkt/mecz
    w meczach otwartej grupy puste miejsce (Bramki meczów pod Bramkami grupy); „Według” w kolejności kolumn: nazwa,
    Mecze, Z, R, P, +, −, +/−, Pkt/mecz. Ramka zależy od widoku (uwaga użytkownika 2026-12-09, wzór: Piłkarze → Karne):
    Dogrywki — Dogrywki · Z-R-P · Bramki, Po karnych — Po karnych · Wygrane · Przegrane (serie), Walkowery —
    Walkowery · Dla Polski · Dla rywala; Wg rozgrywek (2026-12-10) — O stawkę · Towarzyskie · Wielkie turnieje (finały
    MŚ i ME; liczby meczów jak w wierszach, w dymku bilans i bramki); Wg lat / dekad — ramka jak Wszystkie.
  * Mecze → Wszystkie → mapa świata (2026-12-10, decyzje użytkownika; kolejność wykresów i map zakładki Mecze: mapa →
    Wg rozgrywek → Wg lat / dekad; Dogrywki, Po karnych, Walkowery — bez wykresów i map, przejdą do Wyników): ikonka
    mapy tylko w widoku Wszystkie. Druga belka „Na mapie” (`mshow`, w adresie tylko poza Rywalami; 2026-12-14 po uwagach
    testerów — „jest mapa, gdzie grała Polska, a nie ma, z kim grała”): **Rywale** (na start, `rivalMapRegions`) ·
    **Miejsca meczów** (`venues`). Obie z miarą Mecze (naturalne przerwy; na mapie miejsc Polska jako wartość odstająca
    poza wyznaczaniem klas — legenda 1–2 · 3–4 · 5–6 · 7–9 · od 10); liczby jak w grupach tabeli (bez walkowerów —
    walkowery są na liście meczów, karne = remis).
    Rywale: kraj rywala jak w karcie Rywale (`opponentSuccessor*` — dawne państwa u następcy, „W tym mecze z: ZSRR”);
    kraj bez następcy i kształtu (NRD) — kafelek pod listą; Polska wskazana — „Polska — na mapie jej rywale” (`emptyNote`
    jako funkcja kodu FIFA). Pole pod mapą: bilans i Pkt/mecz, liczba meczów i lata; szczegóły kraju: Mecze (w dymku
    pierwszy mecz) · Bilans (w dymku bramki) · Pkt/mecz — tu to naprawdę bilans z tym krajem.
    Miejsca meczów (2026-12-10): dzisiejszy kraj miasta meczu, jak Frekwencja i Wg krajów („W tym mecze w: NRD”); Polska
    = mecze u siebie; `buildGroups(…, 'country')`. Bez Pkt/mecz (decyzja użytkownika 2026-12-10 — „Niemcy · Pkt/mecz” na
    mapie miejsc czyta się jak bilans z Niemcami, a to mecze rozegrane w Niemczech). Pole pod mapą: liczba meczów i lata,
    miasta od największej liczby meczów; szczegóły kraju: Mecze · Miasta (w dymku do 10 miast z liczbą meczów) ·
    Pierwszy mecz.
    Do 2026-12-14 była miara „Pierwszy mecz” (rok pierwszego meczu w kraju, stałe epoki) — testerzy uznali ją za
    nieintuicyjną; usunięta, animacja „kolejni rywale Polski” zapisana w TODO przy Rywalach. Dawne `mshow=matches` /
    `first` — Rywale. Inne miary zostają dla innych zakładek (gole na mecz — Gole, kartki — Kartki, debiutanci — Skład).
    Lista meczów kraju od najnowszego (Mecz · Wynik · Rozgrywki — krótko: MŚ / ME, eliminacje …, baraże …, Liga Narodów,
    towarzyski; kolumna 7 rem, `lastWidth`). Filtry działają jak w tabeli (Wyjazd w panelu zdejmuje Polskę z mapy
    miejsc). Komputer i telefon.
  * Mecze → Wg lat / Wg dekad → Wykres (2026-12-10, `components/matches/MatchesChart.tsx`, decyzje użytkownika): Wg lat
    tylko na komputerze (jak Frekwencja), Wg dekad także na telefonie. Druga belka „Na wykresie” (`cshow`, w adresie tylko
    poza Bilansem): Bilans (na start; słupek = mecze, odcinki Z / R / P od dołu jak u Trenerów) · Zwycięstwa / porażki
    (2026-12-15, prośba użytkownika, `cshow=updown`; od 2026-12-18 sama różnica — decyzja użytkownika: słupek =
    zwycięstwa minus porażki od osi zera na środku, więcej zwycięstw — zielony w górę, więcej porażek — czerwony w dół,
    remisy pominięte, po równo — krótka kreska na osi; podpis „+3” nad / „-2” pod słupkiem; skala ta sama w górę i w dół;
    legenda „więcej zwycięstw / więcej porażek”, w dymku Z / R / P i bramki) · Pkt/mecz (linia
    z kropkami na skali 0–3 — zmiana w czasie; przerywana średnia całej listy = punkty ÷ mecze; lata bez meczów — przerwa
    w linii; małe próby bez ukrywania) · Rozgrywki (słupek = mecze, odcinki: turnieje finałowe MŚ / ME, eliminacje,
    baraże — od 2026-12-14 osobno, jak tabela Wg rozgrywek → „MŚ i ME razem” — Liga Narodów, inne, towarzyskie; kolory
    `--kv-chart-comp-*` sprawdzone walidatorem palety w obu motywach). Bilans
    i Rozgrywki w tej samej skali (przełączanie nie zmienia wysokości). Bez bramek — temat zakładki Gole. Wykres nie
    zmienia filtrów (inaczej niż Frekwencja); te same filtry i szukaj co tabela, bez walkowerów. Dymek: liczby okresu
    (bilans, bramki, Pkt/mecz, podział na rozgrywki); kliknięcie — tabela z rozwiniętym rokiem / dekadą.
  * Mecze → Wg lat / Wg dekad → Tabela, belka „W tabeli” (2026-12-10, `gshow`, w adresie tylko poza Bilansem; decyzje
    użytkownika): Bilans (na start, dotychczasowe kolumny) · Strzelcy · Występy · Bramkarze · Trenerzy — ludzie okresu
    (`lib/public/matches/periodPeople.ts`; te same mecze co wiersz — filtry i szukaj, bez walkowerów). Wiersz okresu:
    rok / dekada · osoba · liczby widoku · **Mecze z prawej** (liczba meczów okresu, we wszystkich widokach). Strzelcy:
    najlepszy strzelec (remis — „+N”, nazwiska w dymku), Gole, % (z goli Polski w okresie, z samobójczymi rywali),
    Strzelcy (liczba, bez samobójczych). Występy: najwięcej występów (remis — więcej minut, potem alfabetycznie po
    nazwisku), Występy, % (z meczów okresu), Zawodnicy (ilu zagrało). Bramkarze: najwięcej meczów w bramce (pozycja
    w meczu; remis — minuty w bramce). Trenerzy: wszyscy chronologicznie „Nazwisko N” (wspólnie prowadzący — każdy
    z pełnym meczem), Liczba. Sortowanie — rok / dekada i liczby widoku (bez Meczów); telefon: rok (pod nim skrót
    osoby) · Mecze · zmienna z „Według”. Rozwinięcie — osoby widoku z miejscami ex aequo (1, 2, 2, 4): strzelcy (gole,
    %, Mecze = jego mecze), zawodnicy (występy, %, minuty w drugiej linijce), bramkarze (mecze i minuty w bramce),
    trenerzy (bilans Z-R-P, Mecze); do 20 osób, dalej „Pokaż wszystkich (N)”; zawodnik — link do strony osoby.
    Zbiory `match-catalog` + `players-poland` wczytywane dopiero w widokach zawodników (Trenerzy — z katalogu meczów).
    Na wykresie belka znika (wybór zostaje w adresie).
  * Mecze → Wg miesięcy / Wg dni tygodnia (2026-12-13, `view=month` / `view=weekday`, decyzje użytkownika): osobne
    widoki w „Pokaż” (zamiast jednego widoku z belką „Podział” — przy wykresie byłyby trzy belki), mecze ze wszystkich
    lat razem; 12 miesięcy / 7 dni (od poniedziałku), nazwy i dzień tygodnia — `lib/public/matches/periods.ts` (dzień
    z daty meczu w UTC, bez przeliczania stref). Kolumny, Pkt/mecz, ramka i rozwinięcie jak Wg lat; bez belki
    „W tabeli”. Nagłówek „Miesiąc” / „Dzień tygodnia” (klucz `date`): na start ▲ od stycznia / od poniedziałku
    (`defaultDir` = asc, pierwsze kliknięcie też ▲), remisy w innych kolumnach — w kolejności kalendarza; mecze
    w otwartej grupie przy sortowaniu po nazwie — od najnowszego. Wykres (`MatchesChart`, `grouping` month / weekday)
    także na telefonie, ta sama belka „Na wykresie” (Bilans · Pkt/mecz · Rozgrywki), oś zawsze pełny cykl (pełne nazwy,
    gdy kolumna ≥ 84 px, inaczej skróty Sty / Pon); Pkt/mecz jako słupki z przerywaną średnią (linia sugerowałaby
    trend). Godziny i kwartały — świadomie pominięte.
  * Mecze → Dom / wyjazd (2026-12-16, `view=venue` na zakładce Mecze; uwaga testerów: „brakuje porównania, jak nam szło
    w domu kontra wyjazdy i neutralne”, propozycja zaakceptowana przez użytkownika): ta sama nazwa i te same trzy
    wiersze co na Golach i Frekwencji — Dom · Wyjazd · Neutralny w stałej kolejności (klucz `date` = „Miejsce”, ▼ od
    domu), kolumny, rozwinięcie i sortowanie jak Wg rozgrywek; mecz bez miejsca (walkower) poza widokiem. Dymek nazwy
    wiersza (wszystkie trzy zakładki): Dom — „Mecze w Polsce lub u siebie”, Wyjazd — „Mecze u rywala”, Neutralny —
    „żadna z drużyn nie gra u siebie” (`VENUE_DETAILS`). Ramka: Pkt/mecz Dom · Wyjazd · Neutralny (mecze, bilans
    i bramki w dymku); telefon — kolumna zmienna na start Pkt/mecz (jedną liczbę łatwiej porównać niż bilans). Filtr
    miejsca nieaktywny, pozostałe filtry działają (O stawkę: 1,86 · 1,33 · 1,07 — wszystkie mecze: 1,82 · 1,23 · 1,78;
    na neutralnym ok. ⅔ to mecze towarzyskie). Wykres — `CompetitionChart` z `topic="venue"` (ten sam co Wg rozgrywek:
    koło meczów z pierścieniem Z / R / P · Pkt/mecz · Bilans, `pshow`; wycinki w kolorach `--kv-chart-venue-*` — granat,
    złoto, fiolet, bez zieleni i szarości pierścienia; kliknięcie — tabela z rozwiniętym wierszem miejsca).
  * Mecze → Wyniki (2026-12-15, tylko Rozegrane; `tab=results`; propozycja w tabeli 9 punktów zaakceptowana przez
    użytkownika): przebieg wyniku z perspektywy Polski ze zbioru `match-summary` (wczytywany dopiero tu; do tego czasu
    „Wczytywanie przebiegów meczów…”). Pokaż: Wg wyniku (na start, opis niżej) · **Do przerwy**
    i **Pierwszy gol** (trzy stałe wiersze Prowadzenie / Remis / Strata i Polska / Rywal / Bez goli — klucz `date`,
    ▼ stała kolejność; Bilans · Pkt/mecz bez Bramek; rozwinięcie — mecze z wynikiem do przerwy / pierwszym golem,
    ułożone według kolumny sortowania (uwaga użytkownika 2026-12-16, `compareSplitEntries`): Z / R / P / Pkt/mecz —
    najpierw mecze z tym wynikiem (Z ▼: zwycięstwa, remisy, porażki; R ▼: remisy, zwycięstwa, porażki; P ▼: porażki,
    remisy, zwycięstwa; ▲ odwrotnie), nazwa i Mecze — wartość widoku: pierwszy gol od najszybszego, do przerwy od
    najwyższego prowadzenia do najwyższej straty (także przy tym samym wyniku); na końcu data;
    ramki: Mecze · Utrzymane prowadzenie (wygrane po prowadzeniu do przerwy) · Odrobiona strata (nieprzegrane po
    stracie); Polska pierwsza · Wygrane po 1:0 · Wygrane po 0:1; wykres `ResultSplitChart` — słupek 100% Z / R / P na
    wiersz, kliknięcie — tabela z rozwiniętym wierszem) · **Zmiany wyniku** (decyzja użytkownika 2026-12-15: jeden
    przycisk w „Pokaż”, pod nim belka podpisana jego nazwą — jak „2+ w meczu” w Piłkarzach; adresy bez zmian,
    `view=comebacks|blown|swings|late`; przycisk ma klucz `comebacks` i świeci się przy każdym z czterech; widok
    z belki — kolejność od nowa): **Odwrócone** (przegrywali, a nie przegrali; Do przerwy · Strata · Koniec; na start
    od największej straty; przy tej samej stracie wyżej zwycięstwa — im wyższe, tym wyżej — potem remisy, dopiero
    potem data) · **Roztrwonione** (prowadzili, a nie wygrali; na start od najwyższego prowadzenia; przy tym samym
    prowadzeniu wyżej porażki — im wyższe, tym wyżej — potem remisy) · **Huśtawki** (co najmniej 2 zwroty; zwrot =
    gol, który zmienił stan Z / R / P: 1:0, 2:0, 2:1 — 1, 2:2 — 2, kolejny gol — 3; `MatchFlow.turns`, `isSwing`;
    obejmuje wszystkie odwrócone i roztrwonione; Do przerwy · Zwroty · Koniec; na start od największej liczby
    zwrotów, przy tej samej wyżej mecze z większą liczbą goli, potem data; ramka Huśtawki · Rekord (dymek: mecz,
    przy kilku — najnowszy i ile jeszcze) · Z-R-P; nieparzyste zwroty = mecz rozstrzygnięty, parzyste = remis) ·
    **Końcówki** (gol od 85. minuty, który ustalił wynik — ostatnia zmiana Z / R / P, nie ostatni gol; Minuta · Co
    dał: zwycięstwo / remis / remis zamiast zwycięstwa / porażkę; ramka Końcówki · Zyskane · Stracone). Drugi klucz
    sortowania (`Tiebreak`) — odwrócony kierunek odwraca i jego kolejność (uwagi użytkownika 2026-12-15) · **Wg wyniku**
    (pierwszy w pasku i na start od 2026-12-16 — wcześniej **Wszystkie**: lista meczów z kolumnami Do przerwy · 1. gol ·
    Prowadzenie · Strata, usunięta po uwadze użytkownika, że to prawie ta sama lista co Mecze → Wszystkie; to samo jest
    w Do przerwy, Pierwszym golu, Zmianach wyniku, Gole → Rekordy i Gole → Wszystkie; stare adresy bez `view` albo
    z `sort=ht|first|lead|deficit` otwierają Wg wyniku; wyniki końcowe, gole Polski pierwsze — wynik w ramce w kolorze wyniku; Mecze · Ostatni
    raz (data i rywal); na start najczęstsze, „Wynik” ▼ od najwyższych zwycięstw; ramka Różne wyniki · Najczęstszy ·
    Najwyższe zwycięstwo; wykres `ScoreGridChart` — siatka gole Polski × gole rywala, kolor = wynik, nasycenie =
    liczba meczów, napis `--kv-chart-*-ink`; belka „Na wykresie”: Siatka wyników — w Do przerwy i Pierwszym golu: Wynik
    końcowy, po jednym przycisku, od 2026-12-16) · Dogrywki · Po karnych · Walkowery (przeniesione z zakładki Mecze bez
    zmian; stary adres `?view=extra|penalties|walkovers` bez `tab` otwiera Wyniki). Wiersz meczu z przebiegiem
    rozwija się (jeden naraz): gol po golu — minuta, wynik po golu w ramce stanu, flaga drużyny, której zaliczono gol,
    strzelec (k. / sam.; telefon — `shortDisplayName`), asysta (od 094: „· asysta: imię i nazwisko”, telefon „· as.
    I. Nazwisko”), niewykorzystany karny (ikona obronionego / chybionego, „— karny obroniony (bramkarz)” / „— karny
    niewykorzystany”; przy tej samej minucie przed golem), „Przerwa”, „Po 90 minutach — dogrywka”, karne; na dole
    „Strona meczu →”; „Mecz bez goli.” tylko bez żadnego zdarzenia. Na telefonie bez strzałki przy meczu (skróty FIFA
    by się nie zmieściły). Karne = remis wszędzie.
  * Mecze → Gole (2026-12-16, tylko Rozegrane; `tab=goals`; zakres i wykresy — decyzje użytkownika 2026-12-16: wszystkie
    sześć widoków, migracja 094 z asystami i niewykorzystanymi karnymi, wykresy lat / dekad i minut): zbiór
    `match-summary`, jak Wyniki („Wczytywanie goli meczów…”). Pokaż: **Wszystkie** (Strzelcy Polski — nazwiska
    w kolejności pierwszego gola, „Lewandowski 2, sam.”, pseudonim przed nazwiskiem, pełna lista z minutami w dymku ·
    Bramki + − Razem; na start data, „Według” na telefonie: Razem) · **Rekordy** (2026-12-16, pomysły 1–5 przyjęte przez
    użytkownika: 16 rekordów meczu liczonych z bieżącej listy — Najwyższe zwycięstwo / porażka / remis (bez 0:0),
    Najlepsza / Najgorsza połowa (2026-12-21, uwaga testerów — w Wg minut → Połowy dało się tylko sortować mecze w jednej
    połowie: wygrana / przegrana połowa z największą różnicą, przy tej samej — więcej goli Polski / rywala; 1. połowa =
    wynik do przerwy, 2. = wynik meczu minus do przerwy, po dogrywce — gole z minut 46–90; dogrywka się nie liczy; mecz
    raz, z lepszą / gorszą połową, dopisek „2. połowa, mecz 7:0”, obie równe — „1. i 2. połowa”; wynik połowy w ramce
    jak wynik meczu — `RecordValue.score`), Najwięcej goli w meczu / Polski / straconych / do przerwy, Najwięcej strzelców, Najwięcej goli jednego Polaka,
    Najwięcej karnych (wszystkie; „wykorzystane X z Y” w dopisku), Najszybszy / Najszybciej stracony / Najpóźniejszy /
    Najpóźniej stracony gol; kolumny Rekord · Wartość · Mecz (data, mecz, dopisek — strzelcy skróconym imieniem
    „R. Lewandowski”, bo nazwiska się powtarzają; „+N” = tyle meczów ma tę samą wartość, lista w dymku); przy tej samej
    wartości pokazany najnowszy mecz; rozwinięcie — 10 najlepszych meczów (więcej przy ex aequo) z kolumną Wartość;
    `recordValue` w `goals.ts`; ramka Najwyższe zwycięstwo · Najwięcej goli · Najszybszy gol; telefon: Rekord · Wartość,
    mecz pod nazwą rekordu) · **Wg minut** (siedem stałych wierszy 1–15 · 16–30 ·
    31–45+ · 46–60 · 61–75 · 76–90+ · Dogrywka — Dogrywka tylko, gdy na liście jest mecz z dogrywką; + − +/− i udział
    w golach z minutą; doliczony czas liczy się do swojej połowy, liczba w dymku; klucz `date` = „Minuty”, ▲ od 1.
    minuty; rozwinięcie — mecze z golami w przedziale, w wierszu meczu liczby z tego przedziału; ramka Gole ·
    Najwięcej (przedział) · W doliczonym; gole bez minuty w danych poza widokiem; druga belka „W tabeli”: Co 15 minut ·
    **Połowy** — `mins=halves`, wiersze 1. połowa · 2. połowa · Dogrywka, tylko tabela — wykres zawsze co 15 minut, jak
    podział rozgrywek na zakładce Mecze) · **Wg lat** / **Wg dekad** (Mecze ·
    Bramki + − · Na mecz + − Razem (Razem — gole obu drużyn na mecz, prośba użytkownika 2026-12-16 „średnia ogółem”) ·
    Czyste konta · Bez gola; telefon — „+/mecz”, „Razem/mecz” itd.; w rozwiniętej grupie mecze ze strzelcami
    Polski, nie z kolumnami grupy — tabela wyrównana pod golami byłaby za szeroka) · **Wg rozgrywek** (Turnieje finałowe ·
    Eliminacje · Baraże · Liga Narodów · Towarzyskie; kolumny jak Wg lat; podział rozgrywek zawsze łączny; ramka
    O stawkę · Towarzyskie · Turnieje — gole na mecz „1,62–1,22”) · **Dom / wyjazd** (Dom · Wyjazd · Neutralny w stałej
    kolejności, ▼ = od domu; filtr miejsca wyłączony jak na Frekwencji; ramka Dom · Wyjazd · Neutralny na mecz) ·
    **Szczególne** (decyzja użytkownika 2026-12-16 po przeglądzie — 11 przycisków w „Pokaż” to za dużo: cztery listy
    meczów pod jednym przyciskiem, klucz `cleansheets`; pod nim belka „Szczególne” z czterema widokami, jak Zmiany
    wyniku w Wynikach, tylko przy tabeli — przy wykresie belka „Na wykresie”; adresy `view=cleansheets|blanks|pens|owngoals`
    bez zmian; pasek: Wszystkie · Rekordy · Wg minut · Wg lat · Wg dekad · Wg rozgrywek · Dom / wyjazd · Szczególne):
    **Czyste konta** (mecze bez
    straconego gola; Bramkarze Polski — nie strzelcy, uwaga użytkownika 2026-12-16: czyste konto to zasługa bramkarza;
    przy zmianie obaj, najpierw z wyjściowego składu, minuty i „z ławki” w dymku; ze zbioru zawodników — wczytywany tylko
    w tym widoku, lista od razu, w komórce „…” do wczytania; `matchKeepers` w `periodPeople.ts` · Bramki; ramka
    liczba · % meczów · Z-R-P) · **Bez gola** (Strzelcy rywala; ramka
    liczba · % · 0:0) · **Karne** (mecze z rzutem karnym w meczu, bez serii; Karne w meczu: Polska / Rywal „1/2”,
    czerwone przy niewykorzystanym, sortowanie po liczbie karnych, przy równej — po wykorzystanych; ramka Karne Polski
    · Wykorzystane % · Rywale %) · **Samobójcze** (mecze z golem samobójczym; kolumna Samobójcze — flaga drużyny
    strzelca, nazwisko i minuta, Polak pogrubiony, pełne nazwiska i „gol dla:” w dymku; Samobójcze w meczu: Dla Polski ·
    Dla rywala; ramka Samobójcze · Dla Polski · Dla rywali; telefon: Dla Polski). Ramka Wszystkie / Wg lat / dekad:
    Mecze · Gole na mecz „1,51–1,17” · Czyste konta.
    Wykres (`GoalsChart`, belka „Na wykresie”, parametr `gcshow` tylko poza domyślnym): Wg minut — **Strzelone** ·
    **Stracone** (słupki, wspólna skala) · **Różnica** (w górę zielone, w dół czerwone; oś od najniższej do najwyższej
    wartości — bez pustej połowy, gdy wszystkie po jednej stronie zera); Wg lat / dekad (nazwy — decyzja użytkownika
    2026-12-16) — **PL/rywal na mecz** (`perMatch`; słupki nałożone — propozycja testerów, decyzja użytkownika
    2026-12-20, wcześniej dwie linie: zielony słupek Polski, na nim słupek rywali tej samej szerokości — bladoczerwony,
    półprzezroczysty, krycie `--kv-chart-overlay-opacity` (ciemny 0,3, jasny 0,25 — przy 0,45 część wspólna robiła się
    oliwkowa i przeważała nad zielenią), poziom rywali pokazuje kreska 2 px w pełnym czerwonym, idąca po zaokrągleniu
    rogów; ta sama szerokość, bo przy całej historii słupki mają ok. 6 px i będą węższe; legenda w nagłówku zamiast
    podpisów na końcu; bez osobnego znaku dla daltonistów — decyzja użytkownika; mecze bez goli obu stron — kreska
    na osi) · **Średnia goli** (`total`; słupki goli obu drużyn na mecz w ciepłej szarości `--kv-chart-all` — ani zdobyte, ani
    stracone; przerywana średnia całej listy, bramki ÷ mecze, podpis „średnio” z prawej; podpisy słupków z obwódką tła
    nad linią) · **Śr. +/− na mecz** (`diffPerMatch`; przycisk ze skrótem „Śr.”, tytuł wykresu „Średnia różnica bramek na mecz — …” — decyzja użytkownika 2026-12-18; różnica bramek na mecz — dodatnia w górę zielona, ujemna w dół czerwona,
    oś jak w Różnicy, podziałka ułamkowa — zwykle co 0,5; zastąpiła słupki liczb goli zdobytych w górę i straconych
    w dół). Lata bez meczów — puste miejsce. Dymek: Wg minut — liczby, udział, w ilu meczach, doliczony czas; lata /
    dekady — na początku duża liczba wybranego wykresu (uwaga użytkownika 2026-12-16: na +/− na mecz najważniejsza jest
    różnica), pod nią bramki „191–106 (+85)” i pozostałe liczby na mecz; kliknięcie (telefon — drugie
    dotknięcie) — tabela z rozwiniętym wierszem. Wg rozgrywek / Dom / wyjazd — te same trzy wykresy, ale kategorie
    zamiast osi czasu: **PL/rywal na mecz** jako dwa słupki obok siebie (Polska zielona z lewej, rywale czerwoni, 2 px
    odstępu, liczby nad słupkami — na najwęższych kolumnach tylko w dymku; decyzja użytkownika po przeglądzie
    2026-12-16 — wcześniej hantle: kółko, kwadrat i łącznik), Średnia goli i +/− na mecz jako słupki; podpisy osi
    skrócone, gdy się nie mieszczą (Elimin., Towarz.). Wykresy list (Rekordy — bez wykresu; decyzja użytkownika
    2026-12-16) — oba ze **wszystkich meczów z filtrów i szukaj**, nie z meczów widoku (w Czystych kontach rywale
    mieliby same zera), belka „Na wykresie” z jednym przyciskiem: Wszystkie → **Gole w meczu** (`distribution`; lustrzane słupki na wspólnej skali: w ilu meczach Polska — w górę, rywale —
    w dół — strzelili 0, 1, … 5, 6+ goli; kliknięcie słupka „0” — telefon: drugie dotknięcie — zielony: Bez gola,
    czerwony: Czyste konta, podpowiedź w dymku; `GoalCountChart`; po przeglądzie 2026-12-16 był w Szczególnych —
    wrócił do Wszystkich) · Szczególne (każdy z czterech widoków) → **Rodzaje goli** (`kinds`; tytuł „Rodzaje goli —
    wszystkie mecze z filtrów”, bo koła nie zależą od widoku; uwaga użytkownika: „wykres do rodzajów goli w jednym
    widoku, a dane w innych”; dwa pierścienie Gole Polski /
    Gole rywali: z gry · z rzutu karnego · samobójcze rywali / Polaków, kolory `--kv-chart-kind-*` sprawdzone
    walidatorem palety w obu motywach; zaznaczenie w obu kołach naraz; kliknięcie — telefon: drugie dotknięcie — karnych
    → widok Karne, samobójczych → Samobójcze; `GoalKindsChart`; na telefonie wiersz listy w dwóch liniach i panel opisu
    o stałej wysokości). Oba w `GoalListCharts.tsx`. Wg lat na telefonie bez wykresu (jak na zakładce Mecze).
  * Mecze → Kartki (2026-12-16, tylko Rozegrane; `tab=cards`; propozycja zaakceptowana przez użytkownika, migracje 095–096):
    mecze od 31 maja 1970 (`lib/public/cards.ts`, bez walkowerów), zbiór `match-summary` w formacie 4. Moduł zakładki —
    `components/matches/MatchCardsTab.tsx` (`useMatchCardsTab` zwraca ramkę, nazwę widoku i treść; stan w adresie —
    `parseCardsUi` / `writeCardsUi`, parametry czytane tylko na tej zakładce: `view`, `sort`, `dir`, `show`, `as=chart`,
    `side`, `red=points` / `red=state`, `cshow`); części wiersza meczu wspólne z PublicMatchesV2 —
    `components/matches/matchTableParts.tsx`; wykresy — `CardsCharts.tsx` (`CardsBarsChart`, `CardCountChart`) i
    `ResultSplitChart`, wczytywane dopiero przy wykresie. Liczenie: kartki = żółte + drugie żółte + bezpośrednie czerwone
    (druga żółta to jedna kartka — jak na kartach osób), żółte = Y + 2Y, czerwone = 2Y + R; tylko zawodnicy. Kolory:
    Polska `--kv-chart-mark`, rywal `--kv-chart-draw`. Pokaż (9): **Wszystkie**
    (Ukarani Polacy — ikony kartek przy nazwisku, pełne nazwiska i minuty w dymku · Kartki: Polska · Rywal · Razem;
    czerwone w nawiasie z ikoną — „4 (1▮)” (uwaga użytkownika 2026-12-16: sama ikona przy liczbie, „4▮”, czytała się
    jak cztery czerwone), żółte i czerwone w dymku; kolumny Czerwone i Sędzia z propozycji nie zmieściły
    się w szerokości karty — sędzia w rozwinięciu na każdym ekranie, odnośnik `/people/{id}`, bo nie ma strony
    `/referees/[id]`; rozwinięcie — kartki obu drużyn po kolei: minuta · ikona · flaga · nazwisko (Polak pogrubiony,
    „poza boiskiem”, „zmiennik”), sędzia, „Strona meczu →”; ramka Mecze · Kartki „699-840” · Czerwone; wykres
    **Mecze wg liczby kartek** — słupki Polski w górę, rywala w dół; kliknięcie → Liczba kartek z rozwiniętym wierszem) ·
    **Rekordy** (jak Gole → Rekordy, 11 rekordów: najwięcej kartek w meczu / Polski / rywala, najwięcej czerwonych,
    najwięcej czerwonych Polaków (2026-12-16; w dopisku ukarani), najszybsza kartka Polaka, najszybsza kartka zmiennika
    (Polaka, najmniej minut od wejścia; w dopisku „wszedł 62', kartka 64'”), najszybsza czerwona Polaka / rywala,
    najdłużej w osłabieniu / w przewadze; `cardRecordValue`) ·
    **Wg minut** (bez belki; przedziały jak Gole → Wg minut, Kartki i Udział Polski i rywali, ramka Kartki · Najwięcej ·
    W doliczonym) · **Zmiennicy** (2026-12-16, układ użytkownika po testach — osobny widok zamiast dawnego „Wyjściowi /
    zmiennicy” pod Wg minut; pierwsza wersja z przedziałami czasu od wejścia w tabeli odrzucona: wiersze **Pierwszy
    skład** i **Zmiennicy** (poniżej 360 px „1. skład”), kolumny Na 90 min · Kartka co („538 min”) · % występów
    z kartką · Minut na występ — każda Polska · Rywal (`matchLineupCards`: występ z kartką liczy się raz, druga żółta
    to ten sam występ; minuty pierwszego składu z `matchExposure`, zmienników — od wejścia do zejścia / czerwonej /
    końca meczu, `matchAfterEntry`; „Minut na występ” wyjaśnia, czemu zmiennicy mają więcej kartek na 90 minut, a mniej
    występów z kartką — grają ok. 26 minut); tylko mecze z pełnym wyjściowym składem drużyny w danych; rozwinięcie —
    mecze z kartką zawodnika z tej grupy: ikona · nazwisko (Polak pierwszy, pogrubiony) · minuta albo „62' → 64'”;
    ramka **Zmiennicy wobec 1. składu** (+44%) · **Te same minuty meczu** (`sameMinuteComparison`: Polska +6%, rywale
    +28% — zmiennicy grają w końcówkach, gdy kartek najwięcej; bez tego tabela sugeruje mocniejszy wniosek) · **Do 5 min
    po wejściu** (udział kartek zmienników); dwa wykresy: **Pierwszy skład / zmiennicy** (`LineupCompareChart` — poziome
    słupki jak na szkicu użytkownika, Polska i rywale jeden pod drugim, pierwszy skład szary, zmiennicy zieloni, liczby
    pod wykresem po najechaniu) i **Po wejściu — Polska / rywale** (`cshow=entry` / `entryRival`; kartki zmienników na
    90 minut w przedziałach po 5 minut od wejścia, ostatni „Ponad 45 min” — dalej grają tylko zmiennicy z wczesnych
    zmian; `AFTER_ENTRY_BUCKETS`, minuty gry dzielone co pół minuty: 0–5,5, 5,5–10,5…, bo minuty meczu są pełne;
    przerywana linia „1. skład” — pierwszy skład tej drużyny; czas od wejścia bez doliczonego, chyba że wejście i kartka
    w tej samej minucie meczu: 90. i 90+4 → 4 min, `minutesAfterEntry`)) · **Wg lat** · **Wg rozgrywek** · **Dom / wyjazd** (Mecze · Bez kartki (Polski)
    | Kartki na mecz: Polska · Rywal · Razem | Czerwone: Polska · Rywal; wykres lat — **PL/rywal na mecz** (`cshow` domyślne, klucz `perMatch`;
    słupki nałożone jak w Gole → Wg lat — prośba użytkownika 2026-12-20, wcześniej linie: zielony słupek Polski, na nim
    szary słupek rywala, krycie `--kv-chart-overlay-gray-opacity` — ciemny 0,45, jasny 0,4, większe niż czerwieni, bo
    szarość tylko przygasza zieleń i przy 0,3 część wspólna wyglądała jak sam słupek Polski; kreska w pełnej szarości
    na poziomie rywala) albo
    **Razem na mecz** (słupki i średnia), na telefonie bez wykresu; rozgrywek i miejsca — pary słupków; filtr miejsca
    wyłączony w Dom / wyjazd) · **Liczba kartek** (do 2026-12-16 „Kartki w meczu” — zmiana użytkownika; `view=count`
    bez zmian; belka „Liczba kartek”: Polski / Rywala / Obu drużyn, `side`; wiersze 0, 1, 2… kartek z Mecze · % meczów
    · Bilans Z R P · Pkt/mecz; ramka Bez kartki · Najczęściej · Średnio; wykresy — linia **Pkt/mecz — kartki
    Polski** (na start i pierwsza w belce — prośba użytkownika 2026-12-17) i wyniki Z / R / P według liczby kartek
    (`ResultSplitChart`, `cshow=split`); linia (prośba użytkownika 2026-12-16;
    zawsze kartki Polaków: punkty Polski na mecz przy 0, 1, 2… kartkach, przerywana średnia wszystkich meczów,
    pod osią liczba meczów każdego punktu — przy 6 kartkach jeden mecz, więc spadek do zera to jedna porażka;
    `CardsBarsChart` w formie `line`, kliknięcie punktu → tabela z rozwiniętym wierszem)) · **Czerwone** (przebudowa
    2026-12-17 po uwagach testerów: pierwsza wersja — belka W osłabieniu / W przewadze i wiersze prowadzenie / remis /
    „strata” — była niejasna, „Strata” myliła, a nie odpowiadała na pytanie „ile punktów i goli straciliśmy w osłabieniu,
    a ile zyskaliśmy w przewadze”. Belka „Czerwone”: **Ogólne** (na start, prośba użytkownika; wiersze-statystyki
    w stałej kolejności, kolumny Polska · Rywale: czerwone kartki „27 w 26 meczach”, za drugą żółtą, bezpośrednie,
    czerwona średnio co N meczów, najwięcej w jednym meczu, najszybsza, ukarani zmiennicy, zawodnik i sędzia
    z najwięcej czerwonymi, mecze z czerwoną — jedna komórka na obie drużyny, na telefonie „49 z 523”; rozwinięcie —
    mecze, których dotyczy liczba, z czerwonymi po kolei; `redOverview`) · **Punkty i gole** (`red=points`; wiersze
    W osłabieniu / W przewadze: Mecze · Wynik meczu Z R P · Minuty · Gole + − · Punkty + −; rozwinięcie — mecze:
    kartka, od której Polska grała w osłabieniu / w przewadze, wynik w tej chwili, gole w tym czasie, punkty;
    sortowanie układa też mecze w rozwinięciu) · **Wynik przy kartce** (`red=state`; dwie części tabeli W osłabieniu /
    W przewadze, w każdej Polska prowadziła · Remis · Polska przegrywała (poniżej 360 px „Prowadziła” / „Przegrywała”):
    Mecze · Wynik meczu · Punkty + −). W osłabieniu / w przewadze = Polska miała mniej / więcej zawodników niż rywal
    (decyzja użytkownika: liczy się liczba zawodników, nie czyja kartka — czerwona Polaka, gdy rywal grał już
    w dziesiątkę, tylko wyrównuje; `matchStrength` → `shortStart` / `advantageStart`). Punkty (`pointsChange`) = wynik
    końcowy wobec wyniku w chwili kartki, 3 / 1 / 0, karne = remis („prowadziła 1:0, skończyło się 1:1” — 2 stracone).
    Minuty do końca 90 / 120 bez doliczonego; czerwona zawodnika poza boiskiem nie osłabia; gol i czerwona w tej samej
    minucie — według `event_order`. Ramka (wspólna dla trzech tabel): Czerwone 27-31 · W osłabieniu −8 pkt ·
    W przewadze +7 pkt. Wykresy niezależne od tabel: **Gole na 90 minut** (na start; pary słupków Polska / rywale
    w osłabieniu, **11 na 11** — od początku meczu do pierwszej czerwonej, `fullStrength`, kolumna bez kliknięcia —
    i w przewadze, pod osią minuty gry; kolory goli jak Gole: strzelone `--kv-chart-win`, stracone `--kv-chart-loss`)
    i **Wynik przy kartce** (`cshow=state`; `ResultSplitChart` z częściami W osłabieniu / W przewadze i wierszem
    Razem, przy bilansie punkty; zamiast diagramu przejść z propozycji testerów); kliknięcie → Punkty i gole albo
    Wynik przy kartce z rozwiniętym wierszem). Telefon: „Według” jak na innych
    zakładkach (stałe i zmienna kolumna — `FIXED_KEYS` / `DEFAULT_VARIABLE`; Zmiennicy — PL/90 min i zmienna, na start
    „PL co”). Zmiana widoku — tabela
    i belki od nowa. Przy wykresie zawsze jedna belka „Na wykresie” (`CHART_BAR_OPTIONS`), belki widoku tylko przy
    tabeli: Wszystkie — Mecze wg liczby kartek; Wg minut — Polska / rywal; Zmiennicy — Pierwszy skład / zmiennicy ·
    Po wejściu — Polska · Po wejściu — rywale (`cshow`); Wg lat —
    PL/rywal na mecz · Razem na mecz; Wg rozgrywek, Dom / wyjazd —
    PL/rywal na mecz; Liczba kartek — Pkt/mecz — kartki Polski · Kartki Polski · Kartki rywala · Kartki obu drużyn
    (`cshow=split` + `side`); Czerwone —
    Gole na 90 minut · Wynik przy kartce (`cshow`, ten sam wybór z każdej tabeli). Bez meczów od 1970 w filtrach — komunikat `NO_CARD_MATCHES_MESSAGE`.
  * Mecze → Frekwencja (2026-12-09, tylko Rozegrane; `tab=attendance`): mecze z liczbą widzów (bez walkowerów). Pokaż:
    Wszystkie (na start Widzowie ▼ — rekordy na górze; kolumny: data · mecz · wynik · Widzowie, telefon bez kolumny
    zmiennej) · Wg lat · Wg dekad · Dom / wyjazd (grupy Dom / Wyjazd / Neutralny — nazwy jak w filtrze miejsca, bez
    sortowania po nazwie, na start Średnio ▼); grupy: Mecze | Widzowie: Średnio · Rekord · Najmniej · Razem (który
    mecz — w dymku liczby), po rozwinięciu mecze (ułożone po widzach, gdy grupy są ułożone według widzów; na górze mecz,
    z którego jest wartość kolumny — „Najmniej” zawsze od najmniejszej widowni, „Rekord” zawsze od największej,
    Średnio i Razem w kierunku sortowania; uwaga użytkownika 2026-12-09). Pierwsze kliknięcie kolumny — tak, jak czyta
    się jej nazwa (2026-12-10, `firstDirOf`; „Najmniej ▼” dawało na górze duże liczby): „Najmniej” od najmniejszej
    widowni, reszta od największej; drugie kliknięcie odwraca — poza Rekordem i Najmniej (2026-12-15, `FIXED_DIR`):
    te dwie kolumny opisują jeden mecz grupy i sortują tylko w swoją stronę (ponowne kliknięcie nic nie zmienia, na
    telefonie bez przycisku kolejności — `KvMobileSortOption.fixed`). Uwaga użytkownika i testerów: „Najwięcej” czytano
    jak opis całej grupy („rok z największą widownią”), a drugie kliknięcie dawało „lata, w których największy mecz był
    najmniejszy” — stąd nazwa „Rekord” (rekord frekwencji = jeden mecz; też w dymku mapy i wykresu); telefon —
    grupa · Mecze · zmienna (na start Średnio). Pole „Z meczami bez kibiców” (`empty=1`, domyślnie odznaczone; nazwa
    „dołączająca”, bo pozostałe pola zawężają): odznaczone — mecze z 0 widzów (2020–2021) poza listą, średnimi,
    „Najmniej” i ramką (liczba pominiętych — w dymku liczby meczów w belce); nad kolumną Widzowie bez napisu
    „Frekwencja” (to nazwa zakładki). Ramka: Mecze · Średnio · Rekord (mecz w dymku); Dom / wyjazd (2026-12-10) —
    Dom · Wyjazd · Neutralny (trzy średnie, liczba meczów w dymku). Zmiana
    zakładki: widok zostaje, jeśli jest na nowej (Wszystkie / Wg lat / Wg dekad), sortowanie i forma — od nowa.
  * Mecze → Frekwencja → Wg krajów / Wg stadionów (2026-12-09, decyzja użytkownika — mimo częściowego dublowania mapy
    i przyszłej karty Miasta i stadiony; bez map i wykresów): grupy jak Dom / wyjazd (Mecze | Średnio · Rekord ·
    Najmniej · Razem, na start Średnio ▼, po rozwinięciu mecze; ramka (2026-12-10): Wg krajów — Kraje · Średnio · Rekord,
    Wg stadionów — Stadiony · W Polsce · Za granicą (dzisiejsze granice); na początku wiersza pozycja na liście — także na
    telefonie, to ranking, uwaga użytkownika 2026-12-09). Kraj = dzisiejszy kraj miasta meczu, jak na mapie
    (dawne państwa w dymku nazwy: „Niemcy, 1988–2024 — w tym mecze w: NRD”; Polska = mecze u siebie). Stadion — flaga
    dzisiejszego kraju, pod nazwą miasto (nazwy się powtarzają: „Stadion Miejski”), pełna nazwa z miastem i krajem
    w dymku. Nagłówek „Kraj” / „Stadion” = sortowanie po nazwie (▼ A–Z, ▲ Z–A; jak „Rozgrywki” — ujemne miejsce).
    Pole „>1” (`gt1`, tylko w tych dwóch widokach, przed „Z meczami bez kibiców”): bez krajów / stadionów z jednym
    meczem — wycina ich mecze z listy, więc ramka zgadza się z tabelą (stadiony: 192 → 77, kraje: 70 → 53). Szukaj
    obejmuje też nazwę stadionu.
  * Mecze → Frekwencja → Dom / wyjazd → mapa (2026-12-09, decyzje użytkownika): ikonka mapy tylko w tym widoku. Druga
    belka „Na mapie”: Dom (na start) · Wyjazd · Neutralny · Wszystkie (`mvenue`) — wybiera, które mecze są na mapie,
    **nie zmienia filtra** (pierwsza wersja była skrótem filtra miejsca jak „Na wykresie” — przełączanie się nawzajem
    paska i panelu użytkownik uznał za mylące). W widoku Dom / wyjazd (tabela i mapa) przyciski Dom / Wyjazd / Neutralny
    w panelu są nieaktywne (`venueTypeDisabled`, dymek: widok sam dzieli mecze według miejsca) — wybór zostaje w adresie
    i działa znów w innym widoku; kraj, miasto i stadion działają. Mapa „Dom” = wiersz „Dom” tabeli rozpisany na
    województwa. „Wszystkie” = kraje ze wszystkimi meczami, Polska jako jeden z nich (średnia z meczów u siebie na tle
    wyjazdów — to, co użytkownikowi podobało się przy łączeniu Domu z filtra z mapą wyjazdów). Dom = mapa
    województw (`KvPolandMap`) ze średnią widzów, lista województw obok, po wyborze miasta (Miasto · Mecze · Średnio,
    druga linijka — najwięcej widzów: mecz, rok); Wyjazd / Neutralny = mapa Europy / świata (`KvWorldMap`, `mregion`)
    ze średnią w dzisiejszym kraju miasta (Wszystkie — tak samo), po wyborze mecze kraju (Mecz · Wynik · Widzowie, od największej frekwencji;
    dopisek „W tym mecze w: NRD”, gdy kraj meczu był inny). Średnia = miara średnia → kwantyle. Miasto bez województwa (do uzupełnienia w panelu) — kafelek
    pod listą.
- Rozwijane wiersze (zasada ustalona 2026-12-01, wzór: Piłkarze; wspólne elementy w `components/kadra-v2/KadraV2Expand.tsx`):
  * rozwinięcie pokazuje to, z czego powstały liczby wiersza — te same filtry, widok i przełączniki; w zakładkach
    „zdarzeń” (Kartki, Karne, Samobójcze, karne bramkarzy) tylko mecze ze zdarzeniem; w zakładkach liczących — mecze
    zagrane (Ogólne / Występy także ławka);
  * jeden mecz w jednej linijce (`KvMatchLine`): data · mecz (telefon: skróty FIFA) · wynik · rozgrywki (od `lg`) ·
    **komórka zakładki** — to, co w tej zakładce ważne, widoczna także na telefonie (np. minuty z zieloną strzałką
    w górę — wszedł, czerwoną w dół — zszedł; gole, gol z karnego — piłka z „K”, kartki, karne, puszczone / ✓);
    ikona zdarzenia zawsze z liczbą obok, także „1” (2026-12-02; dotyczy też komórek tabel, np. Debiuty — zamiast
    powtarzanych ikon); zdarzenia rywala w nawiasie, za zdarzeniami drużyny (Trenerzy → Kartki → Polska a rywal: „(rywal 🟨 2 🟥 1)”, na
    telefonie bez słowa „rywal”);
    na telefonie wynik na końcu linijki, o stałej szerokości (ramki jedna pod drugą);
  * od najnowszego; `KvExpansion`: pierwsze 10, dalej „Pokaż więcej”; na dole `KvExpansionLink` do strony osoby;
  * kolejność według sortowania tabeli (2026-12-02, `kvOrderExpansion`): gdy sortowana kolumna ma odpowiednik w meczu,
    na górze mecze z największą wartością (Żółte → najwięcej żółtych, Czerwone → mecze z czerwoną, P → porażki,
    Czyste konta → mecze bez straconego gola, „na mecz” / „co ile minut” → zdarzenie, które liczą, skuteczność →
    skuteczność w meczu), przy równych — od najnowszego. Lista ta sama, zmienia się tylko kolejność; zawsze „najwięcej
    na górze”, bez względu na strzałkę ▲ / ▼; zmiana sortowania — znów pierwsze 10 (`key` = klucz sortowania). Bez
    odpowiednika w meczu (Mecze, numer, wiek, okres, liczba różnych zawodników / kapitanów, Serie, Dogrywki) — po dacie.
    Funkcja „wartość w meczu” obok kolumn karty (`matchValueOf` — Trenerzy, `rowValueOf` — Piłkarze);
  * przy nazwie wiersza `KvExpandChevron` (▾ / ▴); jeden wiersz rozwinięty naraz; nazwisko — odnośnik do strony osoby,
    dotknięcie wiersza — rozwinięcie (także Debiuty: mecz debiutu + dorobek);
  * telefon: nad listą linijka z liczbami z kolumn, które się nie mieszczą.
- Wiersze grup w widokach grupujących (decyzja użytkownika 2026-12-08; Sędziowie → „Wg krajów”, Trenerzy rywali →
  „Wg reprezentacji”, Piłkarze → Debiuty „Wg lat” / „Wg dekad” / „Wg meczu”, Mecze → „Wg lat” / „Wg dekad” / „Wg
  rozgrywek” od 2026-12-09;
  kolejne karty przy przebudowie): zwinięta grupa wygląda jak zwykły wiersz listy — ten sam rozmiar
  nazwy (16 px) i flagi, mała strzałka `KvExpandChevron` (nie okrągłe kółko `KvChevronCircle`), bez czerwonego paska;
  otwarta — tło belki z czerwonym paskiem z lewej (`kvGroupRowClass(open)` w `KadraV2Expand.tsx`), pod nią członkowie
  grupy wcięci (`md:pl-8`). Pasek 4 px jest zawsze (zwinięty — przezroczysty) — przy otwieraniu nic się nie przesuwa.
  Grup można otworzyć kilka naraz (wiersze osób — jeden). Powód: zwinięta lista samych belek (`kv-bar`, duże kółko,
  17 px) wyglądała jak inny element niż pozostałe tabele; wariant „zawsze wiersz, członkowie w przyciemnionym polu”
  odrzucony — przy kilku otwartych grupach nie widać, gdzie kończy się jedna i zaczyna następna (zrzuty 2026-12-08).
  Grupowania po czasie (rok, dekada, mecz) — tak samo (rok 17 px, strzałka przy roku); w Debiutach bez osobnej kolumny
  na strzałkę (do 2026-12-08 ostatnia kolumna siatki). Belka `kv-bar` zostaje tylko jako nagłówek tabeli.
- Formy prezentacji — Tabela / Wykres / Mapa / Animacja (zasada ustalona 2026-12-02, wzór: Piłkarze → Debiuty;
  `components/kadra-v2/KadraV2Presentation.tsx`, ikonki w `KadraV2Icons`):
  * ta sama lista w innej formie: zakładka, widok i filtry te same; wybrana forma zastępuje tabelę (ramka liczb,
    pasek „Pokaż” i filtry zostają). Forma w adresie (`as=chart`); kod wykresu ładowany dopiero po wybraniu
    (`next/dynamic`, `ssr: false`).
  * ikonki z prawej strony paska „Pokaż” (`KvViewBar presentation`, przyciski widoków mieszczą się obok) — tylko wtedy,
    gdy jest wybór: formy działające w bieżącym widoku; brak innej formy niż tabela — brak przełącznika (także bez
    ikonki tabeli). Formy z innych widoków nie są pokazywane (decyzja użytkownika 2026-12-07): wcześniej kliknięcie
    przechodziło do widoku z tą formą (mylące), potem ikonka była przygaszona i nieaktywna — za mało różniła się od
    zwykłej. Przyciski widoków stoją z lewej, ikonki z prawej — znikające ikonki niczego nie przesuwają (wysokość paska
    ta sama).
  * ikonki mają dokładnie wysokość przycisków widoków (`FilterChip`) — pasek „Pokaż” ma tę samą wysokość na każdej
    zakładce, z ikonkami i bez (wcześniej 28 px ikonki podnosiły pasek o 2,5 px i treść przeskakiwała). Każdy nowy element
    wspólnego paska: zmierzyć wysokość paska i położenie elementów pod nim na wszystkich zakładkach (komputer i telefon).
  * komputer: ikonka tabeli + ikonki form (wybrana podświetlona); telefon: bez ikonki bieżącej formy — tylko te, na
    które można przejść (przy jednej formie: przy tabeli ikonka formy, przy formie ikonka tabeli; przy dwóch formach —
    dwie ikonki, np. przy tabeli Wykres + Mapa, przy wykresie Tabela + Mapa). Zamiast zapowiadanego małego menu
    (2026-12-07) — mieści się w pasku i nie wymaga dodatkowego dotknięcia; bieżąca forma jest w pasku karty.
  * forma tylko na komputer (`desktopOnly` w opcji przełącznika + `useKvDesktop()` przy wyborze formy; granica 768 px):
    na telefonie bez ikonki, adres z tą formą pokazuje tabelę. Dla form, które na wąskim ekranie nic nie mówią
    (słupki trenerów, Frekwencja Wg lat; wykresy Występów Piłkarzy były tylko na komputer do 2026-12-14).
  * **nowy widok zaczyna się od tabeli** (zasada całego serwisu, decyzja użytkownika 2026-12-16 po uwadze testerów:
    „czasami wykres, czasami tabela”; zastępuje „widok bez tej formy — wraca tabela, z formą — forma zostaje”). Nowy
    widok = inna tabela (inne kolumny, nie przefiltrowane dane): zmiana zakładki, trybu (Polska / Rywale, Rozegrane /
    Najbliższe), przycisku w „Pokaż” i w belkach pod nim (Zmiany wyniku, Szczególne, 2+ w meczu, Debiuty → Wg lat…)
    oraz kliknięcie wykresu albo mapy prowadzące do innego widoku (zero → Bez gola, karne → Karne). Wykres i mapę
    otwiera tylko ikonka, zawsze w trybie na start (`cshow` / `gcshow` / `pshow` / `mshow` od nowa) — ani forma, ani
    tryb wykresu nie są zapamiętywane. Formy nie zmieniają: filtry, szukaj, pola wyboru (progi, przełączniki),
    sortowanie i „Według”, belki „Na wykresie” / „Na mapie”. Kliknięcie aktywnego przycisku (widok, zakładka) nic nie
    robi (`KvViewBar`, `KvTabs`). Adres z `as=chart` / `as=map` (odnośnik, Wstecz po kliknięciu wykresu) otwiera formę.
    Niedostępnych ikonek nie przygaszamy (odrzucone przez testerów). Wyjątek na przyszłość: widok bez tabeli zaczyna
    się od swojej jedynej formy. Pasek karty: „Wg lat · Wykres”.
  * ikonka w widokach, w których forma pokazuje te same dane co tabela — zwykle w widokach grupujących (Wg lat,
    Wg dekad); dodatkowych przełączników na samym wykresie nie ma (grupowanie wybiera „Pokaż”).
  * wykres (zasady dataviz): dwie miary o różnych skalach = dwa panele ze wspólną osią, nigdy dwie osie Y; jedna
    seria w panelu — bez legendy, tytuł panelu; słupki ≤ 24 px z zaokrąglonym końcem, linia 2 px, siatka włoskowata;
    kolory `--kv-chart-*` (sprawdzone walidatorem palety w obu motywach). Najechanie — dymek obok kreski celownika;
    telefon — liczby w stałym polu pod wykresem (pierwsze dotknięcie), drugie dotknięcie = akcja; klawiatura:
    strzałki i Enter. Kliknięcie słupka — tabela w tym samym widoku z rozwiniętą belką tego okresu, przewiniętą na
    środek (filtry bez zmian — przejście do innego widoku z nałożonym filtrem okazało się nieczytelne); Wstecz — wykres.
  * Piłkarze → Debiuty: wykres w Wg lat / Wg dekad — jeden panel, druga belka „Na wykresie”: Debiutanci (słupki) ·
    Średni wiek (linia; `cshow=age`). Do 2026-12-14 oba panele jeden pod drugim.
  * Piłkarze → Gole → Z ławki (Polska, także telefon): „Gole według dekad” (`SubGoalsChart`, 2026-12-09) — słupek
    z dwóch części (1. skład / z ławki) z legendą i procentem nad słupkiem; bez przejścia do tabeli (opis w Piłkarzach).
  * Mecze → Frekwencja → Wg lat (tylko komputer) / Wg dekad: „Średnio widzów na meczu” (`AttendanceChart`, decyzje
    użytkownika 2026-12-09) — słupek = średnia z roku / dekady (średnich nie składa się w jeden słupek — jedna seria
    naraz). Druga belka „Na wykresie”: Dom · Wyjazd i neutralny · Wszystkie — skrót filtra „Miejsce rozegrania meczu”
    (ten sam stan: wykres, tabela i ramka zgodne; inny wybór w filtrze — nic nie świeci, wykres pokazuje ten wybór);
    wejście na wykres bez filtra miejsca ustawia Dom; po wyjściu z wykresu (ikonka tabeli, inny widok, zakładka, tryb)
    filtr miejsca wraca do stanu sprzed wykresu — zwykle zdjęty (decyzja użytkownika 2026-12-09); kliknięcie słupka
    filtr zostawia (tabela pokazuje to, z czego policzono słupek). Kolor słupków = wybrane miejsce (`--kv-chart-home` /
    `--kv-chart-away` / `--kv-chart-all` — ciepła szarość dla meczów z różnych miejsc), nazwa serii w tytule, bez
    legendy. Dymek: średnia, liczba meczów, mecz z największą frekwencją; kliknięcie słupka — tabela z rozwiniętym
    rokiem / dekadą na środku ekranu (Wstecz — wykres). Wykres kropkowy (mecz = kropka) usunięty tego samego dnia
    (decyzja użytkownika — za gęsty; przekaz niosła tylko średnia).
  * Piłkarze → Występy (Polska), komputer i telefon (2026-12-14 — testerzy uznali poprzednie wykresy za nieczytelne;
    decyzja użytkownika): ta sama lista co tabela (filtry, progi, wyszukiwarka), druga belka „Na wykresie” z jedną
    pozycją — nazwą wykresu:
    - „Wszyscy”: „Zawodnicy wg liczby meczów” (`AppsBracketsChart`) — słupki przedziałów 1 · 2–5 · 6–10 · 11–25 ·
      26–50 · 51–99 · 100+, liczba nad słupkiem; dymek (telefon — pole pod wykresem): zawodnicy, część listy, część
      wszystkich występów, trzech z największą liczbą meczów.
    - „Rozpiętość”: „Okres gry” (`CareersChart`) — wiersz = zawodnik w kolejności tabeli (po 20, „Pokaż więcej”),
      pasek od debiutu do ostatniego meczu (jeden mecz — kropka), za nim długość („18,2 l.”); szary pas wojny
      (`WAR_BREAK`); wąsko — skrócone nazwiska i pole pod wykresem. Kliknięcie — tabela z rozwiniętym wierszem
      zawodnika na środku ekranu (Wstecz — wykres); dotyk: pierwsze — szczegóły, drugie — tabela.
    Odrzucone: „Kariery w kadrze” (2026-12-07 — kreska = mecz na osi lat; za gęste) i „ilu zawodników zagrało co
    najmniej N meczów” (nic nowego nie mówił).
  * Piłkarze → Wiek → Wszyscy (Polska, komputer i telefon; 2026-12-23 — z propozycji nowych wykresów zależności od wieku
    użytkownik wybrał tylko ten; Trenerzy → pkt a wiek trenera — nie): „Gole na mecz według wieku zawodnika” — ta sama
    lista co tabela (filtry, wyszukiwarka, status), występy w polu zawodników ze znaną datą urodzenia (mecze w bramce
    pominięte — bramkarz goli nie strzela, a gra do starszego wieku; występy bez pozycji w danych liczone). Słupki — pełne
    lata w dniu meczu (`ageAt`), końce razem: poniżej 20 · 20 … 34 · 35 i więcej (`CardsBarsChart mode="total"` z `time`
    — na telefonie podpisy co 5 lat; nagłówek dymku `slot.heading` — „27 lat”); przerywana — średnia listy; dymek: gole na
    mecz, występy i gole, kto strzelił najwięcej w tym wieku (do trzech nazwisk ex aequo). Słupki / Linia (§28; `line=1`):
    linia — okno 1/12 listy przy co najmniej 1200 występach (ok. 650 z 7,8 tys.; okno ze 100 albo 300 występów dawało
    poszarpaną linię — gole na mecz wahają się od występu do występu bardziej niż punkty), przy krótszej — jak w Meczach
    (`movingWindowSize`); oś y wspólna dla obu form (z najwyższego słupka z miejscem na liczbę i z górnej krawędzi pasma
    linii). Belka „Na wykresie”: Gole na mecz (jedna pozycja) | Słupki · Linia. Kliknięcie — tabela (bez rozwinięcia:
    wiersze tabeli to zawodnicy, nie lata). Rywale — bez wykresu (składy bywają niepełne). Na dane z 2026-12-23: 7,8 tys.
    występów, średnio 0,11 gola na mecz; lata 20–34 między 0,08 a 0,16 — wiek prawie bez związku; 35 i więcej — 0,22.
  * Trenerzy → Ogólne (Polska), widok „Wszyscy”: jedna ikonka wykresu, na komputerze druga belka „Na wykresie” (`cshow`):
    Mecze · Pkt/mecz (słupki, niżej) · Polacy a zagraniczni; na telefonie tylko „Polacy a zagraniczni” (belka z tą jedną
    pozycją — zasada drugiej belki, 2026-12-14; bez
    przełącznika Polacy / Zagraniczni — wtedy bez ikonki). „Polacy a zagraniczni” (`CoachesVersusChart`, 2026-12-07;
    przełączniki Polacy / Zagraniczni schowane, a gdy któryś włączony — opcji nie ma) — „pojedynek”: Polacy z lewej, zagraniczni
    z prawej, wiersz = średnia (Trener: mecze na trenera, wiek w 1. meczu; Wyniki na mecz: punkty, gole obu drużyn,
    strzelone, stracone; Skład na mecz: debiutanci, zmiany w 1. składzie). Na mecz — z meczów grupy (każdy mecz raz);
    mecze i wiek — średnia trenerów. Słupki od środka, od zera, skala własna w każdym wierszu; większa liczba
    wyróżniona (pełny kolor, pogrubienie), mniejsza przygaszona — „większa” nie znaczy „lepsza”. Dymki: z czego
    policzone. Odrzucony tego samego dnia wykres punktowy „Mecze a skuteczność” (kropka = trener) — testerzy go nie
    przyjęli; zamiast niego to porównanie (ich propozycja).
  * Trenerzy, tylko komputer — słupki `CoachesBarsChart` (2026-12-07; oś pozioma = kolejni trenerzy chronologicznie,
    od najstarszych z lewej, niezależnie od sortowania tabeli; podpisy nazwisk ukośnie; liczby nad słupkami tylko gdy
    się mieszczą; średnia — przerywana linia z podpisem na prawym marginesie; dymek i kliknięcie → wiersz w tabeli):
    - Ogólne → Wszyscy (słupek = trener z listy; filtry, przełączniki i wyszukiwarka działają; trener tylko
      w zastępstwie — węższy, przygaszony, „(Z)”), „Na wykresie”: Mecze — bilans Z / R / P od dołu
      (`--kv-chart-win/draw/loss`: szary remis rozdziela zielony i czerwony — walidator: sąsiednie pary ΔE ≥ 9,7
      w obu motywach; gdy remisów brak — przerwa 2 px, stała kolejność, legenda), nad słupkiem liczba meczów;
      Pkt/mecz — skala 0–3, nad słupkiem liczba meczów (jeden mecz = 0 albo 3 pkt), średnia Polski (każdy mecz raz).
      Do 2026-12-07 te dwa wykresy były w Kadencjach (per kadencja) — przeniesione, bo w Ogólnych działają filtry.
    - Kadencje (słupek = kadencja; zastępstwo węższe, przygaszone, „(Z)”; belka „Na wykresie”: Długość kadencji): długość w latach i dniach
      („4 l.” / „226 d.”), średnia bez zastępstw.
    - Kadencje → Pierwszy mecz (2026-12-21; komputer i telefon; `CoachDebutsChart`, nie `CoachesBarsChart`; belka „Na
      wykresie”: Wynik pierwszego meczu): dwa poziome słupki — O stawkę i Towarzyskie, długość = liczba trenerów (wspólna
      skala; odpowiedź na pytanie testerów „ilu debiutowało o stawkę”), odcinki Z / R / P (`--kv-chart-win/draw/loss`,
      przerwa 2 px, liczby w odcinkach, legenda). Pod słupkami stałe pole z liczbami (`KvMapReadout`, jak pod mapami):
      mysz — najechanie, dotyk — pierwsze dotknięcie (fokus ustawia pole tylko z klawiatury, `:focus-visible` — inaczej
      dotknięcie od razu wybierało); kliknięcie / drugie dotknięcie — wybór. Niżej lista trenerów (pomysł użytkownika,
      wzór — sekcje pod mapami): na start obie grupy (O stawkę, potem Towarzyskie, od najnowszego), wybór słupka albo
      odcinka zawęża listę, „← Wszyscy” wraca; w wierszu pierwszy mecz i cały bilans w kadrze (Mecze · Z-R-P · Pkt/mecz),
      wiersz → strona trenera. Początkowo proponowane słupki 100% — zmienione na liczby trenerów (użytkownik: wykres ma
      pokazać, ilu trenerów debiutowało o stawkę).
    - Kolejność warstw: słupki → średnie → liczby (obwódka liczb przerywa linię średniej).
    - Bramki → Bilans (Polska; trener z listy, filtry i przełączniki działają): słupki w dwie strony — strzelone na
      mecz w górę (zielone, `--kv-chart-win`), stracone w dół (czerwone, `--kv-chart-loss`), legenda; dwie średnie; liczby tylko w dymku (dwie przy każdym słupku to za dużo).
      Belka „Na wykresie”: Bramki na mecz (jedna pozycja).
    - Zawodnicy → Wszyscy (2026-12-08; filtry i progi działają), „Na wykresie”: Rotacja składu (zmiany w 1. składzie, średnia
      ważona parami meczów) · Wiek składu — wykres punktowy (kropka = średni wiek 1. składu, kreska z daszkami = od najmłodszego do najstarszego
      składu w meczach trenera, tylko mecze z ≥ 9 zawodnikami 1. składu z datą urodzenia; dymek — oba mecze). Oś przybliżona
      (pełne lata, `axis.min` w `CoachesBarsChart`) — przy kropce liczy się położenie, nie długość; słupki zawsze od zera.
      Decyzja użytkownika 2026-12-08: odrzucone słupki od 15 lat (przekłamują proporcje) i od średniej (wyglądają na
      „ujemny wiek”); zastępstwo — mniejsza, przygaszona kropka.
      Wykresu debiutów nie ma: brak meczów 1922–1986 w bazie zawyża debiutantów (Łazarek, 1921).
    - Zawodnicy → Zmiennicy (2026-12-23, propozycja zaakceptowana przez użytkownika; komputer i telefon; filtry, progi
      i wyszukiwarka działają), „Na wykresie”: % goli zmienników (słupek = trener: część goli drużyny za trenera
      strzelona przez zawodników z ławki; przerywana — średnia listy z sum: wszystkie gole zmienników przez wszystkie gole
      drużyny, nie średnia procentów) · Punkty z ich goli (`benchPoints`, jak kolumna Pkt; bez średniej — suma zależy od
      liczby meczów). Trenerzy chronologicznie (jak pozostałe wykresy Trenerów), zastępstwa — węższe, przygaszone;
      dymek — okres, mecze i gole drużyny, gole (%) i asysty zmienników, przy punktach — z czego się wzięły; kliknięcie —
      wiersz w tabeli. Na dane z 2026-12-23: średnio 15%, najwięcej Sousa 32%, Michniewicz 31%, Engel 29%; punkty —
      Janas 12, Beenhakker 10.
    - Kartki → Polska a rywal (2026-12-08, wariant A wybrany przez użytkownika; filtry i progi działają; belka „Na
      wykresie”: Kartki na mecz): para słupków
      na trenera — kartki na mecz Polski (`--kv-chart-mark`, z lewej) i rywala (`--kv-chart-draw`, szary — porównanie;
      walidator: ΔE 9,7 deutan / 17 normalnie w ciemnym, 10,8 / 18,1 w jasnym, „chroma floor” celowo niespełniony
      przez szary), przerwa 2 px, od zera, legenda; bez liczb nad słupkami (wartości w dymku) i bez linii średnich
      (średnie Polski i rywala w ramce). `pair` w `CoachesBarsChart`. Odrzucone: wykres hantlowy (mniej znany), słupki
      100% mniej / tyle samo / więcej kartek niż rywal (mniej bezpośrednie), lustro jak w Bramkach (kartki rywala to nie
      „ujemne” kartki), same Kartki/mecz (pokazują epokę), kołowy (nie porównuje trenerów), czerwone (0–5 na trenera).
    - Wiek (2026-12-08, tylko Polska; słupek = kadencja, chronologicznie — trener z dwiema kadencjami dwa razy),
      „Na wykresie”: Wiek — słupek od–do: wiek w pierwszym i ostatnim meczu kadencji (`range` w `CoachesBarsChart`; oś
      przybliżona do pełnych 5 lat — liczy się położenie, długość = lata kadencji, najkrótszy 6 px), średnia = wiek
      w 1. meczu kadencji bez zastępstw; Długość kadencji — ten sam wykres co w Kadencjach (powtórzenie celowe:
      oba pytania o trenerów w jednym miejscu). Kadencje w całości: filtry meczów i progi nie działają (wyszarzone
      „nie dotyczy”, przełączniki schowane), wyszukiwarka działa. Wspólne prowadzenie (dziś tylko 1921: Pozsonyi +
      Szkolnikowski) — każdy trener osobno, jak w tabeli (każdemu cały mecz), w dymku „Wspólnie z: …” (też w Kadencjach).
      Bez daty urodzenia — brak słupka. Kliknięcie → wiersz trenera w tabeli.
    - Odrzucona tego samego dnia „Oś czasu kadencji” (kreska = mecz na osi lat) — użytkownik wolał słupki.
  * mapa (zasady dataviz): skala w klasach (`--kv-map-0..5`: 0 = neutralny, 1–5 = klasy, do 5 różnych wartości —
    każda osobno). Podział na klasy (`lib/public/maps/mapClasses.ts`, decyzja użytkownika 2026-12-08, wszystkie mapy):
    liczby (sumy: zawodnicy, mecze, gole, sędziowie; `integer` miary) — naturalne przerwy (Jenks na różnych
    wartościach z wagami — równe wartości zawsze w jednej klasie); średnie i procenty — kwantyle. Powód: liczby mają długi
    ogon małych wartości — kwantyle (tyle samo obszarów w kolorze) dawały na mapie sędziów 1 · 2 · 3–4 · 5–9 · 10–21
    (Hiszpania 21 = Turcja 10), a po dopisaniu starszych meczów czołówka jeszcze urośnie; naturalne przerwy: 1–2 · 3–5 ·
    6–9 · 10–15 · 16–21. Na mapie Polski (przeanalizowane przed zmianą) liderzy dostają osobne kolory (Gole: Mazowieckie
    155 i Śląskie 124 już nie w jednym kolorze z Łódzkim 84), a prawie równe wartości nie są rozdzielane (Małopolskie 47
    i Łódzkie 48); cena — najjaśniejszy kolor obejmuje więcej województw (Gole: 8 z 16), dokładna liczba i tak stoi
    w każdym obszarze. Średnie zostają w kwantylach — naturalne przerwy wydzielałyby tam skrajne 0,00 i 3,00 obszarów
    z jednym meczem. Wyjątek — lata (2026-12-10, Mecze → mapa „Pierwszy mecz”, usunięta 2026-12-14 — mechanizm zostaje
    dla animacji rywali): stałe klasy z miary (`MapMetric.fixed`:
    granice i podpisy legendy, np. epoki), a „mniej = więcej” (`lowerFirst`: wcześniejszy rok = ciemniej, dłuższy pasek,
    wyżej w zestawieniu; `regionMapStep`, `regionOrderOf`, `regionBarOf`). Wartość odstająca (2026-12-10, decyzja
    użytkownika po mapie Meczów — Polska 219 meczów u siebie zajmowała sama najciemniejszy kolor, „przepaść” w legendzie
    15–219): w liczbach (przerwy) największa wartość ponad 3 razy większa od następnej (`MAP_OUTLIER_RATIO`) nie wyznacza
    klas, trafia do najwyższej, która w legendzie jest otwarta („od 10”, `openTop`); paski zestawienia w skali bez niej,
    jej pasek pełny z przerwą przy końcu (jak przerwana oś). Tylko gdy wartości i tak trzeba grupować (ponad 5 różnych);
    średnie (kwantyle) — bez tej zasady. Dotyczy map z obszarami (`regionMapClasses`), nie „Skąd pochodzą”. Wcześniej
    rozważone: kwantyle (Niemcy 14 w jednym kolorze z krajami po 6 meczów i z Polską), osobny kolor „u siebie” dla Polski
    (przy Pkt/mecz Polska jest zwykłym krajem — zmieniałaby wygląd przy przełączaniu miary). Kolory map — „jak mapa
    wysokości” (2026-12-07, po uwagach testerów — viridis z 2026-12-02 była dla nich
    nieintuicyjna): blady zielony → żółty → pomarańczowy → czerwony, w obu motywach to samo znaczenie (zielony = mało,
    czerwony = dużo); jasny motyw kończy się ciemnoczerwonym, ciemny — jaśniejszą czerwienią (ciemnoczerwony zlewałby się
    z tłem). Warunki (sprawdzone walidatorem palety): jasność maleje klasa po klasie, sąsiednie klasy ΔE ≥ 9 przy każdym
    rodzaju daltonizmu — dlatego zielony bardzo blady (zielony i żółty o tej samej jasności, jak na klasycznej mapie
    wysokości, byłyby dla daltonistów jednym kolorem; dawna dwukolorowa zieleń → czerwień odrzucona z tego powodu).
    Jasny motyw — cienki kontur Polski (`--kv-map-outline`, cień na SVG), bo najniższa klasa ledwo odcina się od tła.
    Legenda pod mapą, liczba w każdym obszarze (kolor napisu
    `--kv-map-ink-N` wg kontrastu), granice w kolorze tła (bez obwódek). Obok (wąsko — pod) panel z zestawieniem tych
    samych liczb (paski) — to także dostęp dla klawiatury i czytników; najechanie na wiersz podświetla obszar.
    Liczby wskazanego obszaru — w stałym polu pod mapą, nad legendą (`KvMapReadout`, decyzja użytkownika 2026-12-08;
    wszystkie mapy), nie w dymku przy kursorze: dymek zasłaniał pół mapy, skakał za kursorem, a przy prawej i dolnej
    krawędzi wchodził pod kursor i zasłaniał obszar, który chciało się wskazać. Pole ma stałą wysokość (wąsko dwie
    linijki szczegółów, szeroko jedna — nic nie skacze): nazwa, miara i wartość; podstawa średniej, liczby obszaru,
    pierwsze nazwiska. Bez wskazania — wskazówka (osobna dla myszy i dotyku, `pointer-coarse`) albo obszar wybrany.
    Mysz: najechanie → pole, kliknięcie → wybór. Dotyk: pierwsze dotknięcie → pole (i obrys), drugie → wybór (jak
    liczby w stałym polu pod wykresem). Wiersz zestawienia (najechanie, fokus) też wypełnia pole.
    Wybór (obszar, wiersz, kraj) — panel pokazuje listę zawodników stamtąd, reszta mapy przygaszona; „← Wszystkie” wraca.
    Telefon: wybór na mapie przewija do panelu; mapa do krawędzi panelu (bez wewnętrznego marginesu). Komputer: mapa
    Polski przypięta przy przewijaniu długiej listy. Kształty —
    gotowe ścieżki SVG (`scripts/build-poland-voivodeships-map.mjs` → `lib/public/maps/polandVoivodeships.ts`), bez d3
    w przeglądarce; lekka lista nazw do grupowania — `voivodeshipKeys.ts` (zgodność pilnuje test).
  * mapa świata (2026-12-08, `components/kadra-v2/KvWorldMap.tsx` + `lib/public/maps/worldMap.ts`): ten sam styl co mapa
    Polski (klasy `--kv-map-*`, pole pod mapą, legenda, ranking i szczegóły kraju, przygaszanie
    przy wyborze). Układ inny niż mapa Polski (decyzja użytkownika 2026-12-08, po pierwszej wersji z mapą obok listy —
    świat 505×230 px przy 1440 px był za mały): mapa na całą szerokość karty (świat ok. 960×440, Europa 960×600), pod
    nią ranking krajów w dwóch kolumnach (kolejność w dół kolumn) albo szczegóły kraju (szeroko: z lewej kraj i trzy
    liczby, z prawej lista osób); wybór na mapie przewija do szczegółów, gdy ich początku nie widać. Mapa Polski zostaje
    obok listy — prawie kwadratowa, na całą szerokość byłaby wyższa niż ekran. Granice world-atlas 1:50 mln + d3-geo w przeglądarce — ładowane dopiero po wyborze mapy
    (`next/dynamic`, ok. 240 KB po kompresji); kraj ↔ kod FIFA jak w mapie Statystyk (ISO → kod flagi → bieżący FIFA),
    Wielka Brytania podzielona na Anglię, Szkocję, Walię i Irlandię Płn. (`/maps/uk-home-nations.geojson`), Gujana
    Francuska osobno, Kosowo jako KOS; kształty bez kodu ISO zostają lądem (bez dziury na Bałkanach). Dwa ujęcia
    (decyzja użytkownika): „Europa” na start (rzut azymutalny równopolowy, ramka Islandia–Kaukaz–Izrael; w pojemniku od 600 px kadr 1,6 : 1 — po bokach więcej Atlantyku i Rosji, mapa z polem
    i legendą mieści się na ekranie laptopa; węziej kadr dopasowany do Europy, bo szeroki zmniejszyłby kraje na
    telefonie) i „Świat” (Equal Earth) — przyciski w nagłówku mapy, w adresie `mregion=world`. Bez
    przybliżania (na telefonie walczyłoby z przewijaniem). Same kolory — bez liczb w krajach i bez kółek przy małych
    krajach (decyzja użytkownika 2026-12-09, po mapie Frekwencji: pięciocyfrowe średnie mieściły się tylko w dużych
    krajach — część z liczbą, część bez, małe z kółkiem; wszystkie mapy świata, także Sędziowie); liczby — w polu pod
    mapą i w zestawieniu. Kraj za mały na widoczny obrys (Luksemburg, Malta, San Marino; poniżej 150 px² na ekranie) —
    wskazany albo wybrany (także z zestawienia) dostaje pierścień w swoim miejscu. Główna liczba wskazanego (albo
    wybranego) kraju także w małym polu na mapie (2026-12-10, decyzja użytkownika — pole pod wysoką mapą Europy bywa pod
    krawędzią ekranu): dwa wiersze — flaga i kod FIFA, pod nimi „Mecze: 5” (pełna nazwa — w polu pod mapą, tam jest
    miejsce); w obu ujęciach lewy górny róg pod tytułem — Europa ma tam Atlantyk, Świat szeroko dostaje nad lądem pusty
    pas (`WORLD_TOP_BAND`), żeby pole nie zasłaniało Alaski. Półprzezroczyste, nie łapie myszy, `aria-hidden`
    (czytniki — pole pod mapą). Tylko szeroko (`@2xl`) — na telefonie w rogu Europy jest Islandia, a pole pod mapą jest
    tuż pod nią. Pole pod mapą zostaje (szczegóły i wskazówka).
    Kraje bez danych (kolor „brak”) też reagują na wskazanie (2026-12-10, decyzja użytkownika — wszystkie mapy Europy i
    świata): pole pod mapą „Gwinea · Mecze: 0 · Polska nie grała w tym kraju” (opis z karty, `emptyNote`; przy filtrach
    „… w zakresie filtrów”), pole na mapie — flaga i kod. Liczby (Mecze, Sędziowie) — 0; średnie i miary o stałych
    klasach (Pkt/mecz, widzowie) — „–”. Bez wyboru i listy (nie ma czego pokazać): myszą wystarczy
    najechanie, dotyk — dotknięcie pokazuje pole. Nazwy — mały zbiór `countries` (`get_public_countries`, migracja 087:
    wszystkie kraje z bazy z kodem FIFA — każdy z federacją piłkarską, także bez meczów z Polską; poza
    `PAGE_DATASETS`, pobierany dopiero przy mapie). Bez zbioru (błąd, baza przed migracją) mapa działa jak dawniej —
    kraje bez danych bez nazw. Mapy Polski — z liczbami (16
    województw zawsze je mieści). Kraje bez kształtu na dzisiejszej mapie (NRD) — w panelu pod
    rankingiem „Kraje, których nie ma na dzisiejszej mapie”. Ranking po 20 krajów („Pokaż więcej”), szczegóły kraju:
    trzy liczby i lista osób (po 12).
  * mapy z obszarami — części wspólne (2026-12-09): `components/kadra-v2/KvMapRegions.tsx` (typy `MapRegion` /
    `MapMetric` / `MapRow`, zestawienie obszarów, kafelek obszaru bez kształtu, nagłówek listy, legenda, szczegóły
    obszaru) — lekki moduł bez granic krajów; używają go `KvWorldMap` i `KvPolandMap` (mapa województw dla dowolnej
    miary karty: obszar = województwo, klucz małymi literami jak w `voivodeshipKeys.ts`; inne klucze — kafelki pod
    listą; układ jak „Skąd pochodzą”: mapa obok listy). Klasy kolorów obu map: `regionMapClasses` / `regionMapClassOf`
    w `mapClasses.ts` (`worldMap.ts` eksportuje je pod dawnymi nazwami). „Skąd pochodzą” (`BirthMap`) ma własne części.
  * Piłkarze Polski — mapa okrojona 2026-12-07 (wcześniej na każdej zakładce i w każdym widoku — za dużo, większość
    pokazywała szum): mapa ma sens przy dużych liczbach i geograficznym „dlaczego”, nie przy udziałach i rzadkich
    zdarzeniach. Zasada: mapa tylko w widoku „Wszyscy” (z przełącznikami: progi, bramkarze) i tylko o temacie
    zakładki (`TAB_MAP_SHOW`; powtórzenia celowe — intuicyjność): Ogólne — Zawodnicy · Mecze · Gole; Występy —
    Zawodnicy · Mecze · Mecze na zawodnika; Gole — Gole · Gole na zawodnika · % strzelców; Kartki — Żółte na mecz;
    Bramkarze — Bramkarze · Mecze. Inne widoki tych zakładek — bez ikonki mapy, przejście do innego
    widoku wraca do tabeli. Wiek, Debiuty, Karne i ET oraz Rywale (miejsca urodzenia tylko reprezentantów Polski) — bez
    ikonki mapy. Przy mapie pod paskiem „Pokaż” drugi pasek „Na mapie” (ten sam `KvViewBar`, `label="Na mapie"`,
    ta sama wysokość, na telefonie z „+”; zawsze, nawet z jednym przyciskiem — zastępuje „Według” tabeli na telefonie):
    osobna lista mapy — nie wszystkie kolumny tabeli mają sens na mapie, mogą też być pozycje tylko na mapie (Mecze na
    zawodnika, Gole na zawodnika, % strzelców; „Żółte na zawodnika” usunięte 2026-12-03 — „na zawodnika” = suma ÷ liczba zawodników z
    województwa; % strzelców mniej zależy od jednego rekordzisty). Kartki (Ukarani): mapa liczy wszystkich zawodników,
    którzy zagrali (te same filtry, mecze od 1970 r., progi), nie tylko ukaranych z listy tabeli — inaczej „na mecz” byłoby
    zawyżone; lista po wyborze województwa pokazuje wtedy też zawodników bez kartek. Na mapie pełniejsze nazwy (`MAP_LABELS`: „Żółte na mecz”, „Gole na
    zawodnika”…) — legenda i nagłówek mówią, co znaczy kolor. Tabela → mapa: sortowanie tabeli, jeśli jest na liście
    mapy, inaczej mapa na start (`TAB_MAP_DEFAULT`). Mapa → tabela: wybór kolumny tabeli ustawia
    sortowanie (`mshow` + `sort`); „Zawodnicy” i pozycje tylko na mapie sortowania nie ruszają. Sumy dodają wartości
    zawodników; średnie i procenty województwa liczone z sum (`MAP_RATIOS`), w dymku i panelu podstawa („z 180 meczów”).
    Statystyka „Ławka” (mecze w kadrze bez wejścia) nazywa się „W kadrze” (widok „Ławka” bez zmian).
    Legenda średnich: przedziały o tym samym podpisie scalone.
  * Piłkarze → Ogólne (Polska): mapa „Skąd pochodzą” — zawodnicy z listy (filtry, wyszukiwarka, status, próg) według
    dzisiejszych województw urodzenia; obok „Poza dzisiejszą Polską” w dwóch podsekcjach: urodzeni w ówczesnej Polsce
    (miasto w dniu urodzenia w Polsce, dziś za granicą — Lwów, Wilno; po meczach przedwojennych będzie ich więcej) i urodzeni
    za granicą — obie wg dzisiejszego kraju miasta (ten sam kraj może być w obu, np. Ukraina: Lwów 1930 i Kowel 1991);
    na końcu „brak danych” (`lib/public/players/birthMap.ts`). Rywale — bez mapy (bez ikonki).
    Kolejne pomysły: Rywale — mapa świata (mapa rywali jest już w Meczach); animacja „wyścig” rankingu występów / goli.
- Nowa zakładka / widok na telefon — co ustalić z użytkownikiem przed wdrożeniem: (1) kolumna rozpoznawcza (nazwisko,
  data, rok, mecz…); (2) kolumna stała; (3) statystyki w „Według” — pełna nazwa na liście, krótka w nagłówku;
  (4) kolumna zmienna na start i domyślna kolejność; (5) opis kolejności słowami; (6) trzy liczby paska karty;
  (7) Pokaż (widoki) — „>1”, grupowania; (8) co pokazuje rozwinięcie wiersza; (9) inne formy — wykres / mapa / animacja:
  w których widokach i co pokazują.
- Test w przeglądarce: prawdziwe zdarzenia (kółko myszy, `Input.dispatchMouseEvent`), nie `.click()` — pasek karty
  schowany leży pod belką z `pointer-events: none`, a przyciski belki muszą dalej działać.

## 19) Kraje osób — trzy pytania (migracje 081–082)

Osoba ma kilka „krajów”; każde miejsce odpowiada na jedno z trzech pytań i zawsze tą samą zasadą (dymek mówi, na które):

- **Gdzie się urodził?** Miasto i kraj z dnia urodzenia (`tbl_City_Country_Periods`), a gdy dziś inny — „dziś …”
  („Weissensee, NRD (dziś Niemcy)”). Mapy i zestawienia geograficzne — w dzisiejszych granicach, z podpisem.
- **Kogo reprezentował w tym meczu?** Zawodnik i trener — drużyna z meczu. Kod kraju sędziego i trenera (strona meczu,
  wybór osoby w formularzu meczu, karta Sędziowie) — `person_country_on(osoba, dzień, kraj drużyny)` (081): kraj z listy
  osoby, który jest dzisiejszym krajem miasta urodzenia → kraj miasta w tym dniu; inaczej wstecz po następcach
  (`football_predecessor_on`); przy dwóch obywatelstwach wygrywa kraj prowadzonej drużyny. Habermann w 1989: NRD.
- **Jakiej narodowości jest osoba?** (strona osoby) — `get_person_countries` (082): kraje z jej publicznych meczów
  według poprzedniej zasady, chronologicznie, z latami w dymku; bez meczów — lista krajów osoby.
- Lista `tbl_Person_Countries` trzyma kraje dzisiejsze (bez dat) — krajów historycznych nie trzeba dopisywać, wynikają
  z historii miasta urodzenia. Warunek: miasto urodzenia ma historię przynależności. `tbl_People.birth_country_id`
  (dzisiejszy kraj miasta albo ręczny bez miasta) przy znanym mieście nie jest źródłem wyświetlania — tylko
  porównanie duplikatów. Bez miasta to on jest krajem urodzenia (092).
- Nowa osoba w panelu (pole „Reprezentowany kraj” = lista krajów osoby): zawodnik — domyślnie kraj drużyny z meczu
  (skład i import z pliku); trener i sędzia — kraj urodzenia (trener nie reprezentuje prowadzonej drużyny:
  Urugwajczyk prowadzący Kostarykę to Urugwaj; dwa obywatelstwa — oba kraje). Import: `lib/matchImport/apply.ts`.

### Historia przynależności miast — zasady (użytkownik, 2026-12-20)

Cel: prosto, ale spójnie. Nie robimy bazy geopolitycznej, zapisujemy tylko zmiany, które zmieniają odpowiedź
„gdzie się urodził”.

1. **Punkt wyjścia: granice po I wojnie** (traktaty i plebiscyty, ok. 1922–1923), **cofnięte wstecz bez daty
   początku**. Pierwszy okres miasta ma `valid_from` NULL. Imperiów sprzed 1918 nie zapisujemy: Kraków 1888 to Polska,
   Wrocław 1888 i 1930 to Niemcy, Strasburg to zawsze Francja, Użhorod do 1944 to Czechosłowacja, Wilno do 1939 to Polska.
2. **Kolonii, protektoratów i mandatów nie zapisujemy.** Ziemia zawsze należy do państwa, które tam powstało
   (Bahrajn, Angola, Maroko, Cypr). Marokańczyk urodzony w 1950 to Maroko, nie Francja.
3. **Późniejsze zmiany liczymy od faktycznego przejęcia, jeśli przetrwały wojnę.** Aneksje i okupacje cofnięte po
   wojnie pomijamy: Rzesza, Węgry i Włochy w latach 1938–1945, Słowacja 1939–1945, Litwa w Wilnie 1939–1940.
   Zmiany utrwalone zapisujemy:
   - Polska → ZSRR od 1939-09-17;
   - Zakarpacie: Czechosłowacja → ZSRR od 1944-10-27;
   - Dobrudża Południowa: Rumunia → Bułgaria od 1940-09-07;
   - dawne miasta niemieckie: Niemcy do 1944-12-31, Polska / ZSRR od 1945-01-01 (data uproszczona, jedna dla wszystkich).

   Wojna, która trwa (Krym, Donbas), nie zmienia przynależności.
4. **Rozpady i zjednoczenia zapisujemy normalnie**, z „dziś …”. Miasto w kraju powstałym z rozpadu (Czechy,
   Słowacja, Ukraina, Rosja, Serbia, Chorwacja…) musi mieć historię. Bez niej osoba urodzona przed rozpadem dostaje
   dzisiejszy kraj (Skuhravý „Czechy” zamiast „Czechosłowacja”). To samo dotyczy miast w dawnej RFN i NRD.

- **Byty bez własnej państwowości w bazie pomijamy:** Wolne Miasto Gdańsk, Fiume, Saara 1947–1956 i Triest.
  Gdańsk traktujemy jak Wrocław: Niemcy do 1944.
- **Berlin.** „Berlin” w latach 1949–1990 to Berlin Wschodni (NRD). Osoby urodzone w Berlinie Zachodnim w tych
  latach przypisujemy do osobnego miasta „Berlin Zachodni” (RFN 1949-05-23–1990-10-02). Kluby i stadiony zostają
  przy „Berlinie”.
- **Daty.** `valid_to` to ostatni dzień w starym kraju, bo portal liczy go włącznie (`birth_date <= valid_to`).
  Następny okres zaczyna się dzień później, więc okresy nie dzielą dnia. Constraint `[)` przepuściłby wspólny
  dzień, dlatego trzeba tego pilnować samemu.
- **Pierwszy dzień nowego kraju** (tak jak w bazie):
  - RFN 1949-05-23, NRD 1949-10-07, Niemcy (zjednoczone) 1990-10-03, Saara → RFN 1957-01-01;
  - Czechy i Słowacja 1993-01-01;
  - z ZSRR: Litwa 1990-03-11, Gruzja 1991-04-09, Estonia 1991-08-20, Łotwa 1991-08-21, Ukraina 1991-08-24,
    Białoruś 1991-08-25, Mołdawia 1991-08-27, Uzbekistan 1991-08-31, Armenia 1991-09-21, Azerbejdżan 1991-10-18,
    Kazachstan 1991-12-16, Rosja 1991-12-26;
  - z Jugosławii: Chorwacja i Słowenia 1991-06-25, Macedonia Płn. 1991-09-08, BiH 1992-03-01;
  - Serbia i Czarnogóra 2003-02-04, Serbia i Czarnogóra osobno 2006-06-03;
  - z Włoch do Jugosławii: Primorska, Istria, Rijeka i Zadar 1947-09-15 (Ajdovščina, Tolmin, Nova Gorica, Pula);
    dawna strefa B Triestu (Koper, Izola, Piran) 1954-10-26.
- **Osoba bez miasta urodzenia** dostaje kraj z `birth_country_id` i nie jest liczona wstecz. Gdy miasto jest
  znane — wpisać miasto. Gdy jest nieznane — wpisać ręcznie kraj z dnia urodzenia: Bielau (1958) to NRD, a nie
  Niemcy. Tak samo są już zapisani Litwini i Łotysze bez miasta („ZSRR”).
- Porządki według tych zasad (punkty 1–20) wykonano 2026-12-20 i sprawdzono zapytaniem kontrolnym: 90 miast
  dostało historię, powstał Berlin Zachodni, usunięto dubel „Karsluhe”, a kraj urodzenia zmienił się u 27 osób.

## 20) Sędziowie (karta V2, migracje 067, 082, 084)

- Zbiór `referees` (`get_public_referees_data`) — sędzia główny meczów Polski; logika `lib/public/referees/referees.ts`
  (bilans z perspektywy Polski, karne = remis; `numberReferees`), karta `components/people/PublicRefereesV2.tsx`.
  Szkielet V2 uzgodniony z użytkownikiem 2026-12-08 (tabela 9 punktów z sekcji 18).
- Kraj sędziego w meczu (082) doliczany do następcy jak na karcie Rywale (084): RFN → Niemcy, ZSRR → Rosja,
  Czechosłowacja → Czechy; NRD i Słowacja osobno. Tak liczą: filtr „Kraj sędziego” (opcje „Niemcy (w tym RFN)”),
  liczba Kraje w ramce i widok „Wg krajów”.
- Nr sędziego: kolejność pierwszego meczu Polski, który sędziował — bez filtrów, jak numer trenera rywala (ten sam
  pierwszy mecz = ten sam numer; w danych nie występuje). Kolumna Nr na obu zakładkach; ▲ od pierwszego, ▼ od najnowszego.
- Ogólne: Lp · Nr · sędzia (flaga, okres w nawiasie — lata meczów wg filtrów, dymek z datami) · Bilans Polski
  (Mecze Z R P) · Bramki Polski (+ − +/−) · Pkt/mecz (bez % zwycięstw — decyzja użytkownika). Na start Mecze ▼.
  Widoki: Wszyscy · „Wg krajów” (wiersz kraju — sekcja 18 „Wiersze grup”: bilans meczów jego sędziów, lata, liczba sędziów; dymek nazwy — kraje
  doliczone, np. „W tym sędziowie z: Czechosłowacja”; po rozwinięciu sędziowie z tego kraju, sortowani jak lista;
  po Nr — kraje według pierwszego meczu). Przełącznik „>1” (bez „>5” — spełnia go jeden sędzia).
- Kartki i karne (2026-12-08): Lp · Nr · sędzia · Mecze · Kartki Polski (żółta | czerwona) · Kartki rywala (żółta |
  czerwona) · Kartki/mecz · Karne dla (Polski | Rywala). Zbiory `players-poland` i `players-rivals` pobierane dopiero po
  wejściu na zakładkę (`PublicRefereesTable`, jak u Trenerów). Żółte = żółte + druga żółta, czerwone = wszystkie (także
  za drugą żółtą), Kartki/mecz = kartki obu drużyn (żółte + bezpośrednie czerwone) / mecze — konwencja Trenerów.
  Kartki tylko z meczów od 31 maja 1970 r. (`CARDS_SINCE`; sędzia bez takiego meczu — „–” z dymkiem, na końcu listy),
  karne podyktowane (gol + obroniony + spudłowany, w czasie gry, bez serii) — ze wszystkich meczów; Mecze — wszystkie.
  Kolumny kartek z samą ikoną pod podpisem grupy (napisy „Żółte” / „Czerwone” nie mieszczą się przy 1280 px); napis
  kolumny to niewidoczna spacja (`ICON_ONLY`), żeby przycisk miał wysokość linijki tekstu — bez niej podpis grupy
  i strzałka stały 2 px niżej niż w sąsiednich grupach. Na start Żółte Polski ▼. Widoki jak w Ogólnych (Wszyscy, Wg
  krajów — liczby kraju z jego meczów, Nieneutralni) i „>1”. Rozwinięcie — tylko mecze z kartką albo karnym (przed 1970
  — tylko karne): ikony Polski, rywal w nawiasie (jak Kartki u Trenerów), nazwiska w dymkach; na telefonie komórka
  ma najwyżej 7,5 rem i zawija rywala do drugiej linijki. Trzy liczby: Sędziowie · Kartki (obu drużyn) · Karne.
- Widok „Nieneutralni” (Ogólne, Kartki i karne; 2026-12-08): tylko mecze z sędzią z Polski albo z kraju rywala — kraj
  sędziego w dniu meczu (`row.country`, bez następców) równy „Polska” albo `match.opponentCountryName`; miejsce meczu bez
  znaczenia. Dwie grupy w stałej kolejności, na start zwinięte (jak kraje — decyzja użytkownika): „Z kraju rywala”
  („flaga świata” `WorldFlag` z `CountryFlag.tsx` — niebieska z globusem, ten sam rozmiar co flaga, żeby nazwy grup
  stały w jednej linii) i „Z Polski”. Ramka i liczba w belce — tylko te mecze i ich sędziowie.
- Wiek (2026-12-08, wcześniej wiersz = mecz): jeden wiersz na sędziego, jak u Trenerów — Lp · Nr · sędzia · Wiek · Mecz
  (rok, wynik z flagami); ▲ wiek w pierwszym meczu (najmłodsi, na start), ▼ w ostatnim (najstarsi); w rozwinięciu
  wszystkie mecze z wiekiem. Bez progów.
- Dymek nazwiska: data i kraj urodzenia — bez dzisiejszego wieku (decyzja użytkownika; dawny dopisek „(N l.)” przy
  nazwisku usunięty). Flaga kraju sędziego także na telefonie (jak u trenerów rywali).
- Trzy liczby: Ogólne — Sędziowie · Kraje · Mecze (mecze sędziów z listy); Kartki i karne — wyżej; Wiek — Sędziowie · Najmłodszy (w 1. meczu) ·
  Najstarszy (w ostatnim), nazwisko, data i mecz w dymku.
- Telefon: Nr · nazwisko (inicjał imienia) · Mecze (stała) · zmienna z „Według” (na start Pkt/mecz; Kartki i karne —
  sortowana statystyka, ikona + „PL” / „Ryw.”, przy sortowaniu po Meczach — Kartki/mecz); Wiek — Wiek
  (stała) · rok meczu. Okres i pozostałe liczby — linijka nad meczami w rozwinięciu.
- Rozwinięcie (`KadraV2Expand`): mecze sędziego od najnowszego, przy sortowaniu po Z / R / P / + / − / +/− / Pkt/mecz
  (i po kolumnach kartek i karnych) — na górze mecze z największą wartością; na dole „Strona sędziego”.
- Mapa świata (2026-12-08, sekcja 18 „mapa świata”): tylko Ogólne → Wszyscy (decyzja użytkownika — pozostałe
  statystyki słabo nadają się na mapę; w „Wg krajów”, „Nieneutralni”, Kartkach i Wieku bez ikonki). Kraje liczone jak
  „Wg krajów” (następcy: RFN w Niemczech, ZSRR w Rosji; NRD poza mapą). „Na mapie”: Sędziowie (na start) · Mecze ·
  Pkt/mecz (zero to wynik — klasa najniższa, nie „brak”; podstawa „bilans Z-R-P w N meczach” w dymku). Mecze
  i Pkt/mecz ustawiają też sortowanie tabeli; tabela posortowana kliknięciem po Meczach / Pkt/mecz otwiera mapę z tą
  miarą, domyślna kolejność (Mecze ▼) — mapę na start (Sędziowie), jak w Piłkarzach.
  Szczegóły kraju: Sędziowie · Mecze · Pkt/mecz i lista sędziów (lata, bilans, mecze, Pkt/mecz; link do strony
  sędziego). Przełącznik „>1” działa także na mapie. Zmiana zakładki albo widoku wraca do tabeli.

## 21) Okrągłe liczby (karta V2, migracje 089–091)

- Karta `/milestones` (`components/milestones/PublicMilestonesV2.tsx`, dane `PublicMilestonesTable.tsx`, liczenie
  `lib/public/milestones/milestones.ts` + testy). Uwaga testerów nr 5 (2026-12-14: „jubileusze” — strzelec 100. gola,
  sędzia i trener 100. meczu) i decyzje użytkownika: jedna karta zamiast zakładek / filtrów w kartach, których liczby
  dotyczą (rozproszenie po sześciu kartach, gole bez własnej karty, filtr działałby tylko na liście meczów); nazwa
  „Okrągłe liczby” („Jubileusze” — zbyt szumna).
- **Jubileusze reprezentacji, nie osób** (2026-12-15): „50. sędzia”, „10. trener Polski”, „50. trener rywali”,
  „1000. reprezentant” — N-ta nowa osoba w historii reprezentacji; bez „100. występu zawodnika” itp.
- Dwa rodzaje liczb: kolejne jednostki (`countMilestones` — mecz = 1, zwycięstwo = 1 / 0, gole = liczba goli; jeden
  mecz może dać kilka liczb) i kolejni nowi (`countNewGroups` — pierwsze pojawienie się rywala, stadionu, osoby).
  Mecze chronologicznie; liczy się mecz rozegrany, statystyczny, bez walkowerów (`isMilestoneMatch`, jak „Mecze”
  w Rywalach i Miastach). Wiersz = jedna liczba i mecz, w którym padła.
- Zakładki = co liczymy; „Pokaż” = miara. Cztery zakładki od 2026-12-15 (decyzja użytkownika: „Rywale i miejsca”
  mieszały „z kim” i „gdzie”; brakowało „kto strzelił Polsce 100. gola”), piąta — Kluby — od 2026-12-28. Każda
  odpowiada na jedno pytanie:
  * Mecze (`games`; do 2026-12-15 „Mecze i gole” — krótsza nazwa mieści na telefonie 390 px trzy zakładki i „+1”) —
    Mecze · Zwycięstwa · Gole · Żółte kartki · Czerwone kartki. Mecze / Zwycięstwa: Nr · Mecz · Trener · Sędzia (pytanie
    testerów); Gole: strzelec N-tego gola (089; „samobójczy”, bez danych „–”); kartki Polski (2026-12-23): ukarany
    N-tą kartką z ikoną (żółta / druga żółta / czerwona, minuta w dymku, na telefonie w rozwinięciu) — liczone jak
    Mecze → Kartki (żółte = Y + 2Y, czerwone = 2Y + R, tylko zawodnicy, od 31 maja 1970 r.), kolejność w meczu ze
    zbioru `match-summary` (`polandCardsOf`);
  * Ludzie (`people`) — Reprezentanci (debiut = pierwszy mecz na boisku) · Strzelcy (pierwszy gol dla Polski;
    w meczu w kolejności goli z 089) · Trenerzy Polski (także zastępstwa — jak Nr w Trenerach) · Sędziowie;
    kolumna Wiek w dniu pierwszego meczu. Numery zgodne z Nr w Trenerach, Sędziach i Debiutach (sprawdzone 2026-12-15);
  * Rywale (`rivals`, ikona flagi) — Reprezentacje (miara `rivals`: pierwszy mecz z krajem; poprzednicy u następców
    jak w Rywalach — ZSRR = Rosja, w wierszu kraj z dnia meczu i „dziś …”; nazwa „Reprezentacje”, nie „Rywale →
    Rywale”) · Gole (miara `conceded`: strzelec N-tego gola rywali przeciw Polsce z flagą drużyny; samobójczy Polaka —
    „samobójczy”; 091; nazwa „Gole”, nie „Gole stracone” — myliła, decyzja użytkownika 2026-12-15) · Strzelcy rywali (pierwszy gol zawodnika przeciw Polsce; w meczu w kolejności goli z 091) · Trenerzy rywali;
  * Miejsca (`places`, ikona stadionu) — Stadiony · Miasta · Kraje (pierwszy mecz Polski w danym miejscu; kraj
    z dnia meczu; kraje, w których graliśmy, zostają tu — decyzja użytkownika);
  * Kluby (`clubs`, ikona tarczy; prośba użytkownika 2026-12-28 — tylko Polacy) — Kluby (pierwszy mecz, w którym
    zagrał zawodnik klubu; pola wyboru Polskie / Zagraniczne `loc=pl|foreign`, wykluczają się nawzajem, numer wśród
    klubów polskich / zagranicznych — „40. klub polski”) · Kraje klubów (kraj klubu w dniu meczu — decyzja
    użytkownika: RFN osobno od Niemiec, Pogoń Lwów w 1921 r. — Polska) · Z zagranicy (pierwszy występ jako zawodnik
    klubu zagranicznego; numer jak Reprezentanci — 1. skład razem, z ławki według minuty; kolumna Wiek) · Gole
    z zagranicy (gole zawodników klubów zagranicznych w kolejności goli z 089, `foreignGoalsInMatch`). Liczy się
    zawodnik na boisku, klub, jego nazwa i kraj z dnia meczu (`milestoneClubsByMatch`); kluby / kraje z jednego meczu —
    jeden numer. „Brak klubu” i brak klubu w danych — pominięte (nie klub ani kraj, nie liczy się do polskich ani
    zagranicznych), bez osobnej miary i bez dopisków na stronie. W wierszu szary dopisek: przy klubie zawodnicy, przy
    kraju kluby, przy osobie klub z flagą kraju klubu (dymek: miasto, kraj z dnia meczu i dzisiejszy — „Lwów —
    w 1921 r. Polska, dziś Ukraina”); nazwa nie skraca się, dopóki mieści się w kolumnie — skraca się dopisek.
    Rozwinięcie: klub z zawodnikami w meczu jak w Kluby → Skład (`SquadPlayerList` w `components/clubs/clubParts.tsx`:
    ▲ przy wchodzących, ikona gola), kraj — z klubami tego kraju; szukanie zna dawne nazwy klubów („CWKS”).
    Bez filtra „Klub”: liczby jednego klubu — tylko na stronie klubu, przy jej nowym układzie (decyzja użytkownika
    2026-12-29, TODO).
  Kolumna Wiek i sortowanie po wieku — w miarach z osobami (`PERSON_MEASURES`), nie według zakładki.
- **Kilku nowych naraz** (debiutanci w jednej chwili meczu, wspólne prowadzenie, sędziowie): numer ex aequo (sekcja 22) —
  grupa ma numer pierwszego miejsca, w kolumnie Nr dopisek „ex aequo”; okrągła liczba wypadająca w grupie wskazuje
  cały wiersz („499. ex aequo · Wójcik +1” przy co 100, dymek: „W tej grupie wypada 500. miejsce”). W wierszu pierwszy
  alfabetycznie (po nazwisku) i zielony przycisk „+X” (jak „+N” paska / zakładek; otwarty — „−”), który rozwija
  wiersz: numer i miejsca grupy, wszyscy alfabetycznie z wiekiem. Pierwszy mecz (1921): „1. ex aequo +10” — jeden
  wiersz (do 2026-12-15 dwa wiersze: 1. i 10., numery w grupie kolejne).
- Drugi pasek „Co ile”: Co 10 · Co 50 · Co 100 (`co`) — to, co się sprawdza, nie równe odstępy (bez co 5 i co 25,
  2026-12-15); krok na start miary: co 100 — Mecze, Gole (obie zakładki), Reprezentanci; co 50 — Zwycięstwa, Strzelcy,
  Sędziowie, Strzelcy rywali, Trenerzy rywali, Stadiony, Miasta, Kluby, Z zagranicy; co 10 — Trenerzy Polski,
  Reprezentacje, Kraje, Kraje klubów, Czerwone kartki (Żółte kartki i Gole z zagranicy — co 100). Zawsze pozycja 1.
  Pole wyboru „Pokaż ostatni” / „Pokaż ostatnie” / „Pokaż ostatnią” (`last=1`; rodzaj słowa — `gender` miary):
  ostatnia pozycja w danych (stan na dziś), w kolumnie Nr dopisek „ostatni” / „ostatnie” / „ostatnia”.
- Filtry (decyzja z 2026-12-14): Rozgrywki, Rywal, Miejsce mówią „czego” — numeracja w ich zakresie („5. mecz
  z Niemcami”, „1. sędzia meczu z Niemcami”); Okres mówi „kiedy” — tylko zawęża listę, numer zawsze od pierwszego meczu
  w danych (`allowedMatches` bez `from` / `to` do numeracji, z nimi do listy).
- Ramka (każda miara; 2026-12-15): suma (Mecze / Reprezentanci / Stadiony… w zakresie filtrów) · „Do 600.” (ile
  brakuje do kolejnej okrągłej liczby przy wybranym kroku) · „Prognoza” — rok, w którym padnie (decyzja użytkownika;
  wcześniej „Na liście” — liczba wierszy, nie statystyka; jest w nagłówku tabeli). Prognoza (`forecastMilestone`):
  tempo z 5 lat przed ostatnim meczem w danych (nie od dzisiejszej daty — po ostatnim meczu roku „na zaraz” = rok
  następny), w zakresie filtrów numeracji; bez nowych w oknie — „–”. Dymek: liczba, rok, okno i tempo, „Szacunek, nie
  fakt”. Rozważone i odrzucone: „W 2026” (ile przybyło w roku), „Najwięcej w roku”.
- Komórka meczu (data · drużyny · wynik z flagami) wypełnia kolumnę, drużyny zajmują resztę — flagi i okienko wyniku
  w każdym wierszu w jednej linii (uwaga użytkownika 2026-12-15: w Meczach / Zwycięstwach stały tuż za nazwami).
- Sortowanie: Nr ▼; w miarach z osobami także Wiek ▲ (grupy kilku osób na końcu). Mecz / Trener / Sędzia / Rok — nagłówki bez
  sortowania (`sortable: false`, w jednej linii z Nr). Telefon: Nr · nazwisko (Mecze: drużyny FIFA i wynik) · Rok;
  trener, sędzia, wiek w rozwinięciu (mecz + odnośnik do strony osoby lub miejsca).
- Dane: katalog + sędziowie od razu (`PAGE_DATASETS`); `players-poland` przy Golach, Reprezentantach i Strzelcach,
  `players-rivals` przy Golach rywali i Strzelcach rywali, `coaches` przy trenerach, `match-summary` przy kartkach,
  `players-poland` + `player-clubs-poland` na zakładce Kluby (`needsFromSearch` — od razu,
  gdy adres tego wymaga). Gole rywali i Strzelcy rywali: `teamGoals` części rivals z 091 (bez niej strzelec
  straconego gola „–” z dymkiem o migracji, strzelcy rywali jednego meczu — jeden numer). Strzelcy: `teamGoals` z 089
  (sekcja 9; nałożona przed 2026-12-15); Reprezentanci: `subOn` z 090 (minuty wejścia z ławki; bez nich wszyscy nowi
  zmiennicy meczu — jeden numer).
- Na później (TODO): numer przy rzeczy w kartach, których dotyczy („500. mecz reprezentacji” w rozwinięciu meczu,
  „932. reprezentant Polski” przy piłkarzu, „10. trener Polski”) z odnośnikiem do karty — ten sam mechanizm
  i ta sama numeracja (sekcja 22).

## 22) Numeracja — ex aequo (zasada całego serwisu, 2026-12-15)

- Decyzja użytkownika: kto (co) pojawia się w tym samym momencie, ma ten sam numer; następny pomija zajęte miejsca
  (1, 1, 3 — jak miejsca ex aequo; najwyższy numer = liczba osób / rzeczy). Cała jedenastka pierwszego meczu — nr 1,
  w 1921 bez zmian, więc następny debiutant — nr 12.
- Jeden kod: `lib/public/numbering.ts` (`numberInOrder` — pierwszy moment każdego i porównanie; `numberGroups` — grupy
  w kolejności) + testy. Korzystają: trenerzy Polski i rywali (`lib/public/coaches/tenures.ts`), sędziowie
  (`lib/public/referees/referees.ts`), debiutanci (`lib/public/players/debuts.ts` — `numberDebuts`, `groupByEntry`),
  Okrągłe liczby (`countNewGroups`). Nowa numeracja — tylko przez te funkcje.
- „Ten sam moment”:
  * trenerzy, sędziowie, rywale, stadiony, miasta, kraje — ten sam mecz;
  * reprezentant (debiut = pierwszy mecz na boisku) — ten sam mecz i ta sama chwila wejścia: cały 1. skład razem,
    z ławki według minuty zmiany (minuta, potem doliczona; ta sama — ten sam numer); dane `subOn` (090, sekcja 9).
- Wyjątki (zatwierdzone 2026-12-15):
  * strzelcy — w kolejności goli (089: minuta, doliczona, kolejność zdarzeń), więc bez ex aequo; mecz bez `teamGoals`
    — nowi strzelcy jedną grupą;
  * brak minuty wejścia u któregokolwiek nowego zmiennika meczu → wszyscy nowi zmiennicy tego meczu dzielą jeden numer
    po 1. składzie (kolejności nie zgadujemy); przed nałożeniem 090 tak jest w każdym meczu;
  * trener w zastępstwie — numer ma (opisuje osobę), kadencji nie (sekcja 12).
- Wyświetlanie: listy osób (Piłkarze → Debiuty, Trenerzy, Sędziowie) — każdy w swoim wierszu ze wspólnym numerem,
  w grupie alfabetycznie (`comparePeopleByName`, `lib/public/people.ts`); Okrągłe liczby — jeden wiersz na grupę
  z „+X” (sekcja 21). Dymek Nr w Debiutach mówi, jak liczymy (1. skład, minuta zmiany).
- Dane (wersja 46660 + minuty wejścia z zapytania 090, 2026-12-15): 510 debiutantów → 375 numerów, 67 grup wspólnych
  (15 — wejścia z ławki w tej samej minucie); 100. Czachowski, 400. Wszołek, 499. Wójcik i Żukowski (46'), ostatni
  510. Poręba; w Debiutach zmieniło się 215 z 510 numerów. Bez minut (przed 090): 298 numerów. Trenerzy Polski: 25
  (Blaut 4., Ćmikiewicz 7., Pawlak 10. — 10. trener Polski, Urban 25.).

## 23) Igrzyska Olimpijskie — rozgrywki bez własnych statystyk (decyzja użytkownika 2026-12-19)

- Dane IO nigdy nie będą pełne: PZPN część meczów turniejów olimpijskich i ich eliminacji uznaje za oficjalne, część
  nie. Lista meczów z pl.wikipedia: „NF” (uznane przez PZPN, nie przez FIFA) wchodzi, „N” — nie (np. IO 1972
  Kolumbia am., półfinał IO 1976 z Brazylią am.). Klasyfikacji PZPN nie poprawiamy, bo nic by się nie zgadzało.
- Baza: rozgrywki „Igrzyska Olimpijskie” (`tbl_Competitions`), etapy jak w turniejach finałowych (Eliminacje, Faza
  grupowa, 2. faza grupowa, Ćwierćfinał, Finał…). Import: skróty „IO” / „eIO” w `stage1_poland_matches_plwiki.py`,
  etapy turnieju wg daty w `FINALS_LEVELS`.
- Na stronie IO to klucz `OTHER` (`lib/public/matches/competition.ts`): mecz o stawkę we wszystkich liczbach
  (bilanse, występy, gole, „O stawkę”, mecze o stawkę u trenerów), ale bez statystyk samego IO — żeby nikt nie
  odczytał np. „najlepszego strzelca IO” z niepełnych danych:
  * filtr Rozgrywki — bez przycisku IO (wchodzi tylko w „O stawkę”); filtr „Etap” — tylko MŚ i ME (towarzyskie,
    Liga Narodów i IO przy aktywnym etapie odpadają, `makeMatchPredicate`; dymki przycisków to mówią);
  * Wg rozgrywek — jeden wiersz „Inne rozgrywki” bez nazwy rozgrywek, w „MŚ i ME razem” i w „MŚ i ME osobno” (wiersze
    sumują się do wszystkich meczów); „Fazy turniejów” — tylko MŚ i ME; słupki „Rozgrywki” wykresów — „inne”;
  * lista meczów, karta meczu, rozwinięcia — prawda o meczu: skrót „IO” z etapem („IO / Finał”, w dymku pełna nazwa;
    `getCompetitionDisplay` w `lib/matches/display.ts`), lista kraju na mapie — „IO”.
- Inne rozgrywki spoza MŚ / ME / LN (gdyby doszły) — domyślnie tak samo; własny przycisk albo statystyki — tylko po
  decyzji użytkownika.

## 24) Mecz przerwany, wynik z boiska zaliczony (migracja 098, uwaga użytkownika 2026-12-21)

- Malta – Polska 0:2 (7.12.1980, el. MŚ) przerwano w 77. minucie i zaliczono wynik z boiska. Taki mecz zostaje
  `FINISHED` z wynikiem (status `ABANDONED` = mecz bez wyniku, poza statystykami), a `tbl_Matches.abandoned_minute`
  (smallint, NULL = rozegrany do końca) mówi, kiedy się skończył. CHECK `chk_tbl_Matches_abandoned_minute`: tylko
  `FINISHED`; bez dogrywki 1–89, z dogrywką 1–119 (przerwanie w doliczonym czasie = mecz pełny, pole puste). Panel admina:
  pole „Przerwany w minucie” w karcie „Sposób zakończenia meczu” (inny status niż zakończony czyści pole).
- Długość meczu (bez doliczonego czasu) w jednym miejscu: SQL `regular_end` w `v_player_match_facts` =
  `LEAST(abandoned_minute, 90 / 120)`, TypeScript `matchRegularEnd` (`lib/matches/length.ts`) — minuty gry w zbiorze
  piłkarzy i w starych funkcjach `lib/db` (strona osoby, karta meczu, Kluby), `regularEnd` Piłkarzy (Pełne mecze,
  Zmieniony), `pitchSpell` Duetów, `MatchFlow.length` (Kartki: osłabienie, 11 na 11, minuty wyjściowych i zmienników).
  Grający do przerwania ma tyle minut, ile trwał mecz (Malta: 77), więc to pełny mecz, nie zejście; wejście w minucie
  przerwania = 1 minuta. Minuty w dogrywce — ze znacznika `has_extra_time` (dogrywka przerwana kończy się przed 120.).
  „90 minut” (Wiek) wymaga 90 minut na boisku — mecz przerwany do niego nie wchodzi.
- Nowe miejsce liczące minuty albo długość meczu: tylko przez `matchRegularEnd` / `regular_end`, nigdy „120 : 90”.
- Katalog meczów format 5: `PublicMatch.abandonedMinute` (ostatnie pole krotki). Notka `abandonedNote`: „Mecz przerwany
  w 77. minucie, zaliczono wynik z boiska” — w dymku wyniku na listach (`scoreTooltip`, `lib/public/matches/catalog.ts`;
  wspólny z karnymi i walkowerem), pod wynikiem na stronie meczu i pod rozwiniętym przebiegiem (Wyniki, Gole).

## 25) Panel admina → Kontrole (migracja 099, pomysł użytkownika 2026-12-21)

- Zakładka „Kontrole” w górnej belce admina (`/admin/checks`) — miejsce na kontrole danych; każda kontrola to karta
  z liczbą rzeczy do przejrzenia przy domyślnych ustawieniach i osobna strona. Bez listy wyjątków (decyzja użytkownika:
  listy zmieniają się z czasem, użytkownik wraca do nich i sprawdza dane).
- Pierwsza: „Aktywność piłkarzy” (`/admin/checks/activity`). Znacznik `is_active` = jeszcze gra w piłkę (sekcja
  o Pożegnaniach). Funkcja `get_admin_activity_check(p_active_over = 45, p_inactive_upto = 35)` (tylko service_role)
  daje dwie listy osób z udziałem w meczu (piłkarz w kadrze meczowej bez samych powołań, trener, sędzia): „Aktywni,
  a raczej już nie grają” — aktywni zmarli, bez daty urodzenia, starsi niż próg, trenerzy, sędziowie; „Nieaktywni,
  a mogą jeszcze grać” — żyjący piłkarze najwyżej w wieku progu. Progi w adresie (`over`, `upto`, 15–99), lista
  i strona (Wszyscy / Polacy / Rywale / Bez występów jako piłkarz) przełączane na miejscu (`list`, `side` w adresie).
- Przełącznik w wierszu zapisuje od razu sam znacznik (`setPersonActive`, `app/admin/checks/actions.ts`; odświeżenie
  cache osób — wspólne `revalidatePeopleCaches`, `lib/actions/people.ts`). Zmieniona osoba zostaje na liście
  z napisem „zmieniono” do „Ukryj zmienione” albo odświeżenia strony (`mergeKeptRows`, `lib/admin/activityCheck.ts`),
  liczby przy listach liczą tylko osoby wciąż do sprawdzenia. Nazwa osoby otwiera ją w nowej karcie, obok wyszukiwanie
  w Transfermarkt.
- Druga: „Stadiony” (`/admin/checks/stadiums`, 103, §32): mecz w innym mieście niż jego stadion (bez szkiców PARTIAL),
  długa nazwa bez krótkiej (obecna albo dawna, ponad 30 znaków), stadion bez meczów (z klubem, dla którego jest
  domowy). Wiersz prowadzi do meczu albo stadionu. Liczona w kodzie (`getAdminStadiumCheck`, `lib/db/checks.ts` +
  `buildStadiumCheck`, `lib/admin/stadiumCheck.ts`) — małe tabele, bez funkcji SQL.
- Trzecia: „Współrzędne miast” (`/admin/checks/cities`, 2026-12-30, §13): miasta meczów i miasta urodzenia
  reprezentantów Polski (zawodnik kadry meczowej Polski) bez współrzędnych — takich miast nie ma na mapach; bez
  szkiców PARTIAL. Filtry na zagnieżdżonych tabelach (`!inner`, `getAdminCityCoordinatesCheck`) — baza zwraca tylko
  wiersze do pokazania (zwykle zero); wiersz prowadzi do strony miasta z przyciskiem „Pobierz z Wikidata”.
- Nowa kontrola: funkcja `get_admin_*` (STABLE, SECURITY DEFINER, tylko service_role, bez podbicia wersji cache) —
  przy małych tabelach wystarczy odczyt w `lib/db/checks.ts` — czyste funkcje i testy w `lib/admin/`, karta na
  `/admin/checks` z liczbą do przejrzenia.

## 26) Jedenastka — forma prezentacji `eleven` (pomysł testerów, decyzje użytkownika 2026-12-21)

- Ikonka „Jedenastka” obok Tabela / Wykres / Mapa (`KvPresentationSwitch`, ikonka `LineupIcon`): najczęściej grający
  Polacy zestawu meczów na boisku, w formacji, w której Polska najczęściej zaczynała. Liczenie —
  `lib/public/players/bestEleven.ts` (czyste funkcje, testy obok), widok — `components/kadra-v2/KvBestEleven.tsx`
  (ładowany przez `dynamic`, zaślepka `KvElevenLoading`). Komputer i telefon (boisko poziome / pionowe).
- Gdzie: Mecze → Mecze → Wszystkie (mecze z listy po filtrach), Wg lat, Wg dekad, Wg rozgrywek (wiersz tabeli —
  ten sam podział „W tabeli”); Trenerzy → Polska → Zawodnicy → Wszyscy i Ulubieni — kadencja (uwaga użytkownika
  2026-12-21: dwie kadencje to dwie drużyny — Piechniczek 1981–1986 i 1996–1997 osobno; zastępstwa bez Jedenastki — to
  nie kadencja, a 1–3 mecze to skład tych meczów, nie „najczęściej grający”); Kluby → Polska → Ogólne → Wszystkie
  (2026-12-27, klub po klubie — tylko występy jako gracze klubu, §16); Rywale → Zawodnicy (2026-12-29, rywal po
  rywalu, §14; tylko Wszyscy, belka „Na boisku: Polacy · Rywal”): Polacy przeciw rywalowi albo **jedenastka rywala**: `buildBestEleven(…, team:
  'rival')` liczy zawodników i formację drużyny przeciwnej (`ElevenTeam`), `KvBestEleven team="rival"` — ta sama
  koszulka w szarości (`grayscale(1)`), dymek formacji „jedenastce rywala”; bez `clubs` (undefined) — bez linijki
  klubów i bez „i kluby” w podpowiedzi (decyzja użytkownika: bez doczytywania klubów rywali, 187 KB); Miasta
  i stadiony → Zawodnicy (2026-12-31, §13; tylko Stadiony → Wszyscy, belka „Na boisku: Polacy · Rywale”): stadion po
  stadionie, na boisku „Rywale” jedenastka rywali z różnych drużyn —
  `teamOf` (`KvElevenTeamOf`: flaga reprezentacji z ostatniego meczu zawodnika w zestawie) rysuje flagę przy nazwisku na
  boisku i u rezerwowych (bez dymku), nazwę drużyny — w szczegółach; napisy „jedenastki rywali”.
- **Same jedynki** (decyzja użytkownika 2026-12-31): gdy nikt w zestawie — na boisku ani wśród rezerwowych — nie zagrał
  dwa razy, nie ma najczęściej grających (wybór byłby według minut), więc zamiast zawodników puste boisko tej samej
  wielkości z napisem w ramce jak podpisy, na środku; bez formacji w nagłówku, rezerwowych i podpowiedzi. Kilka meczów:
  zdanie karty i „Nie ma najczęściej grających.”; jeden mecz (grupa ma jeden mecz): „Jeden mecz na tym stadionie”, mecz
  (gospodarz – gość, wynik, karne, data) i „Mecz →” do jego strony. Słowa — właściwość `singles` (`KvElevenSingles`:
  `many`, `one`), na każdej karcie: Mecze (z listy, w tym roku, w tej dekadzie, w tych rozgrywkach), Trenerzy (w tej
  kadencji), Kluby (jako gracz tego klubu), Rywale (Polak z tym rywalem, zawodnik rywala z Polską), Stadiony (Polak,
  zawodnik rywali na tym stadionie). To nie próg liczby meczów (por. „bez programowego minimum”) — definicja: nie ma kogo
  nazwać najczęściej grającym; wystarczy jeden zawodnik z dwoma meczami i boisko jest pełne. Skala (2026-12-31): Stadiony —
  rywale 200 z 242 (144 z jednym meczem), Polacy 161 z 243; Rywale — 16 i 15 z 91; Kluby — 37 z 284 (33 z jednym
  meczem); Mecze Wg lat — tylko 1921.
- Zasady liczenia: kolejność — występy, minuty, gole, asysty, alfabetycznie. Formacja = obrońcy-pomocnicy-napastnicy
  wyjściowej jedenastki (baza zna 4 linie, więc 4-2-3-1 to 4-5-1); najczęstsza w zestawie, remis — z nowszym meczem;
  liczą się mecze z 11 wyjściowymi, jednym bramkarzem i znanymi pozycjami. Pozycja zawodnika — najczęstsza w jego
  występach z zestawu (remis — z nowszego występu). Linie wypełniają się od góry kolejności; brak chętnych — najwyżej
  stojący, który na tej pozycji zagrał choć raz. Rezerwowi — kolejnych 5.
- Wygląd: grafiki użytkownika w `public/boisko/` (boisko poziome i obrócone, koszulka; oryginały PNG trzymamy poza
  repozytorium). Liczba meczów — w ciemnym kółku na prawym ramieniu koszulki, trochę wysuniętym poza nią (uwaga
  użytkownika 2026-12-31: cyfra na piersi wyglądała jak numer na koszulce; kółko z szerokości koszulki, najmniej 14 px,
  także u rezerwowych), koszulka bez liczby; pod nią inicjał i nazwisko w ciemnej ramce; gole — liczba z ikonką
  piłki (komputer w ramce z nazwiskiem, telefon z prawej przy dole koszulki — pod ramką wchodziły na koszulkę
  zawodnika z linii niżej; rezerwowi — przy nazwisku, telefon pod nim). Gęsta linia — co drugi zawodnik
  przesunięty (telefon: 4 w linii — mały krok, 5+ — większy). Wielkość zawodników według szerokości boiska
  (`figureSizeOf`, pomiar `ResizeObserver`): poniżej 700 px mała (laptop z panelem filtrów — boisko ok. 620 px),
  do 880 px średnia, wyżej pełna. Rezerwowi od 640 px obok siebie na szerokość treści (równe kolumny ucinały
  długie nazwiska), napis „Rezerwowi” z lewej od 1280 px; telefon — dwie kolumny. Sprawdzenie: wszystkie grupy
  (lata, dekady, rozgrywki, kadencje) przy 360–1920 px bez nachodzenia; jedyne ucięcie — J. Błaszczykowski
  wśród rezerwowych przy 360 px. Najechanie /
  dotyk / fokus — szczegóły (mecze, w 1. składzie, minuty, gole i na mecz — tylko przy golach, asysty, kapitan, daty,
  kluby z dni meczów — zbiór `player-clubs-poland`, nazwa z dnia meczu `clubNameOn`). Zawodnik z boiska — ciemna
  karta obok niego (uwaga użytkownika 2026-12-22: pole pod boiskiem było za daleko; reszta i tak przygaszona):
  komputer — z prawej w lewej części boiska, z lewej w prawej, druga strona, gdy się nie mieści; telefon — na całą
  szerokość, pod zawodnikiem w górnej połowie, nad nim w dolnej; zawsze w granicach boiska (`cardPosition`), bez
  wskaźnika myszy (najechanie trafia w zawodnika pod kartą). Rezerwowy — pole pod boiskiem (dla zawodnika z boiska
  zostaje tam podpowiedź, a szczegóły tylko dla czytników ekranu). Dotyk: stuknięcie pokazuje, drugie i stuknięcie
  w puste boisko chowają; fokus zaznacza tylko z klawiatury (po naciśnięciu przychodził tuż przed kliknięciem
  i szczegóły od razu znikały).
- Przełącznik grup nad boiskiem (Wg lat / dekad / rozgrywek, trenerzy): ‹ › i klawisze ← →; nazwa grupy — kliknięcie
  zamienia ją w pole z podpowiedziami (bez polskich znaków; dekada i trener znajdują się też po roku). Lata, dekady
  i kadencje od najstarszych (kadencja — jej mecze w zakresie filtrów), rozgrywki w stałej kolejności tabeli; tylko
  grupy z meczami po filtrach. Na start: najnowszy rok / dekada / kadencja, pierwsze rozgrywki; ikonka przy
  rozwiniętym wierszu — ta grupa (ostatnio rozwinięta; trener — jego najnowsza kadencja). Wybrana grupa w adresie
  (`eg` — identyfikator wiersza tabeli albo klucz kadencji). Z prawej strony przełącznika punkt odniesienia (prośba
  użytkownika 2026-12-21): mecze grupy i gole strzelone przez Polskę w zakresie filtrów (`KvElevenGroup.matches`
  / `goals` — Mecze: liczby wiersza tabeli, trenerzy: `coachStats` meczów kadencji); od 1024 px w tym samym wierszu,
  węziej — pod przełącznikiem. W „Wszystkie” bez przełącznika i bez liczb — mecze i bramki są w pudełku karty.
- Play (tylko lata, dekady, kadencje): co 2,5 s następna grupa, od bieżącej (z najnowszej — od najstarszej); stop
  na końcu i po kliknięciu przełącznika; najechanie na zawodnika i otwarta lista wstrzymują. Zawodnicy zostający
  płynnie zmieniają miejsce, nowi się pojawiają, odchodzący znikają; przy „ogranicz ruch” bez animacji. Ruch tylko
  właściwością `translate` (jednostki cqw / cqh boiska) — działa w kompozytorze, praca Reacta go nie zacina;
  `left` / `top` dawały ok. 30 klatek na sekundę (uwaga użytkownika „nie jest płynny”).
- Skrót „Jedenastka →” na górze rozwinięcia (na dole długiej listy był niewidoczny): rok / dekada (Bilans i Występy),
  rozgrywki, trener w Zawodnicy → Wszyscy / Ulubieni — przy dwóch kadencjach dwa skróty z latami (`KvElevenShortcut`
  w `KvExpansionActions`, `KvExpansion.top`) — otwiera Jedenastkę tej grupy i przewija do boiska (Wstecz — tabela
  z tym samym rozwiniętym wierszem).
- W kartach `.kadra-v2` nie używać `text-white` ani `bg/text/border-neutral-*` (jasny motyw je nadpisuje) — kolory
  na boisku jako wartości (`text-[#ffffff]`, zmienne `--kv-pitch-*`).

## 27) Mecze → Skład (migracja 100, uwagi testerów, decyzje użytkownika 2026-12-22)

- Zakładka karty Mecze po Kartkach (ikonka `LineupIcon`), cała w `components/matches/MatchSquadTab.tsx` (jak Kartki:
  stan w adresie `parseSquadUi` / `writeSquadUi`, `UiState.squad`); liczenie — `lib/public/matches/squad.ts` (czyste
  funkcje, testy obok). Wiek składu będzie osobną zakładką (spójność z resztą).
- Dane: zbiór „podsumowanie meczu” w formacie 5 (migracja 100): krotka meczu — na końcu 1. skład Polski
  `[osoba, pozycja 1 BR / 2 OBR / 3 POM / 4 NAP / 0, kapitan]`; zmiana Polski — na końcu kto zszedł i kto wszedł (zmiana
  rywala bez osób). Pola dopisane na końcu krotek — stary kod czyta zbiór bez zmian. Kolejność w linii — alfabetycznie
  (baza nie ma numerów ani kolejności w składzie).
- Pojęcia jak u Trenerów: „Zmiany” — zmiany w trakcie meczu, „Rotacja składu” — ilu z 1. składu nie zaczynało
  meczu porównania (0 — ten sam skład, 11 — cały nowy; oba mecze z pełną jedenastką). Dwa tryby (decyzje użytkownika
  2026-12-22, etap 2 — zamiast dawnego łańcucha z filtrów Rozgrywki / Etap): mecz po meczu (domyślnie, poprzedni mecz
  reprezentacji) i pole „Rotacja w edycji” w pasku Pokaż (`SquadUi.rotEd`, adres `rot=ed`; widoki z rotacją —
  Wszystkie, Rekordy, Wg lat / dekad / rozgrywek): mecz MŚ / ME / LN — z poprzednim meczem tej samej edycji i fazy
  (§29; eliminacje z barażami i turniej osobno, pierwszy mecz fazy — „–”), towarzyski i IO — z poprzednim meczem
  (`rotationMap(matches, flows, mode)` → `{ rotations, gaps }`). Filtry i szukaj tylko ukrywają wiersze. Tryb widać
  w kafelku („Rotacja w edycji”), nagłówku karty, tytule wykresu („— w edycji”), na końcu opisu kolumny („Teraz: …”)
  i w dymkach wartości (faza edycji). Dymek zawsze nazywa mecz porównania, „–” — powód (`RotationGap`: pierwszy mecz /
  pierwszy mecz fazy edycji, brak pełnego składu, mecz porównania bez niego); pierwszy mecz nowego trenera — „nowy trener” (bez granicy
  kadencji — to statystyka reprezentacji, granica zostaje u Trenerów; tylko gdy obaj trenerzy są znani — mecz bez
  wpisanego trenera to brak danych, nie zmiana). Debiutant — pierwszy mecz na boisku (1. skład albo
  z ławki) ze wszystkich rozegranych meczów, bez filtrów. Formacja — jak w Jedenastce (11 w 1. składzie, jeden bramkarz,
  znane pozycje). Zmiana w przerwie — zapisana w 46. minucie.
- Doświadczenie 1. składu (prośba użytkownika 2026-12-22) — suma występów w reprezentacji zawodników 1. składu przed
  meczem (występ = mecz na boisku: 1. skład albo z ławki; debiutant — 0), ze wszystkich rozegranych meczów, bez filtrów
  (`experienceMap`; liczby zgodne z Piłkarzami — sprawdzone: 550 osób, 0 różnic). Wszędzie średnio na zawodnika
  1. składu (decyzja użytkownika 2026-12-22 „wszędzie średnio na zawodnika”; wcześniej Wszystkie, Rekordy i kolumny
  Wg lat / dekad / rozgrywek pokazywały sumę) — suma w dymku i dopisku; grupy trzymają średnią sumę (sortowanie, wykresy),
  `formatValue` dzieli przez 11. Doświadczenie zmienników (`Experience.bench`) — występy przed meczem Polaków, którzy weszli
  z ławki (spoza 1. składu, każdy raz). Przedziały Wg doświadczenia — co 10 występów średnio na zawodnika („poniżej 10”,
  „10–19” … „50 i więcej”; liczone z sumy liczbami całkowitymi: 10–19 = razem 110–219; `EXPERIENCE_BUCKETS`,
  `experienceBucketOf`; wcześniej po 100 razem). Zmiana bramkarza — zmiana Polski, w której
  zszedł bramkarz 1. składu albo wszedł bramkarz (`keeperIds` — zaczynał w bramce w innym meczu): bramkarz z ławki po
  czerwonej kartce wchodzi za gracza z pola (P. Tytoń za M. Rybusa, ME 2012).
- Widoki (pasek „Pokaż”, spójnie z Golami i Kartkami): Wszystkie (Doświadczenie · Zmiany w meczu: Polska · Rywal ·
  Rotacja · Debiutanci — doświadczenie zamiast formacji, decyzja użytkownika 2026-12-22: sortowanie po formacji niewiele
  dawało, formacje mają własny widok; dymek — na zawodnika i występy każdego; rozwinięcie — 1. skład linia po linii
  z formacją, kapitanem i debiutantami, zmiany Polski ▲ wszedł / ▼ zszedł
  z dopiskiem „zmiana bramkarza”, minuty zmian rywala, kto doszedł i kto wypadł, doświadczenie 1. składu — występy
  każdego w dymku), Rekordy (15 wierszy, rozwinięcie — mecze najbliżej rekordu; zmiana bramkarza — liczba meczów,
  rozwinięcie — wszystkie z minutą; najbardziej i najmniej doświadczony skład — bez filtrów „najmniej” to początki
  historii, ciekawe z filtrem Okres; sam debiut całej jedenastki — dopisek „cały 1. skład w debiucie”; rotacja
  — po uwagach użytkownika 2026-12-22 nie wartość „11” / „0”, tylko liczba meczów z całym nowym i z tym samym składem
  (w kolumnie Mecz ostatni taki, rozwinięcie — wszystkie; bez takiego meczu „Brak; najwięcej N nowych — K meczów”
  i te mecze w rozwinięciu) oraz najdłuższa seria tym samym składem — mecze listy, z których każdy następny ma rotację
  0 względem meczu porównania z serii, `sameLineupRuns`; mecz porównania ukryty filtrem przerywa serię, w edycji
  towarzyskie pomiędzy — nie; od 2026-12-22 także Najwięcej goli zmienników i Najszybszy gol zmiennika — minuty od
  wejścia do gola, 0 min = gol w minucie wejścia), Zmiennicy (zamiast Wg minut — decyzja użytkownika 2026-12-22; belka
  „Zmiennicy”: Gole i asysty na start, Wg minut — dawna tabela: przedziały po 15 minut, przerwa i dogrywka osobno; stary
  adres `view=minutes` otwiera Zmiennicy → Wg minut). Gole i asysty — mecze z golem albo asystą zmiennika Polski:
  Gole · Asysty · Bez nich (wynik bez goli zmienników, gospodarz : gość) · Pkt (ile punktów dały ich gole: remis →
  wygrana +2, porażka → remis +1, porażka → wygrana +3; karne = remis); kolejność ▼ od najwięcej punktów; kafelki —
  Gole zmienników · Asysty zmienników · Punkty z ich goli. Gol zmiennika — jak Piłkarze → Gole → Z ławki (gol Polaka,
  który wszedł z ławki, także z karnego, bez samobójczych; sumy obu kart sprawdzone — te same mecze), `benchOf`
  w lib/public/matches/squad.ts (punkty — `benchResult`, wspólne z Trenerzy → Zawodnicy → Zmiennicy); tylko Polska
  (rywale bez nazwisk przy zmianach). Wg minut — dymek liczby zmian Polski: ile przy prowadzeniu, remisie i stracie
  (`subStateOf`; trzy kolumny się nie mieściły — wiersze meczów w rozwinięciu potrzebowały 73 rem przy 61 rem karty,
  2026-12-22). Rozwinięcie meczu (każdy widok): na górze **Oś meczu** (`MatchTimeline`, propozycja zaakceptowana
  2026-12-22) — gole i zmiany obu drużyn na osi minut, Polska nad osią, rywal pod nią; pasek osi — stan meczu
  z perspektywy Polski (prowadzi zieleń / remis szarość / przegrywa czerwień, kolory wykresów `--kv-chart-*`, legenda
  słowami); gol zmiennika — piłka ze strzałką ▲, zmiany w tej samej minucie — jeden znaczek z liczbą, znaczki na siebie
  nachodzące — piętro wyżej; doliczony czas tuż za końcem połowy; przerwa i początek dogrywki — kreski na osi; dymki:
  gol (strzelec, asysta, wynik po golu, minuty od wejścia zmiennika), zmiany (kto za kogo), odcinki paska (od–do,
  wynik); bez zdarzeń z minutą — bez osi. Od 2026-12-23 (decyzja użytkownika) w rzędzie goli także niewykorzystane karne
  (obroniony / chybiony, ikony jak w przebiegu meczu; dymek — wykonawca i bramkarz, gdy wpisany) i czerwone kartki
  (czerwona / druga żółta, po stronie ukaranego; dymek — „Polska w dziesiątkę”, „Armenia w ósemkę”, kartka poza
  boiskiem — „bez osłabienia drużyny”); legenda — tylko znaczki z tego meczu (gol z karnego, karny obroniony / chybiony,
  czerwona, druga żółta). Pod osią: przy zmienniku ikona gola i asysty z minutą, pod zmianami „Gole
  zmienników dały 3 pkt — bez nich 0:1 (porażka)”. Wg lat / Wg dekad / Wg rozgrywek (Mecze ·
  Zawodnicy · Formacja najczęstsza · Doświadczenie (średnio na mecz; przed kolumnami zmian, bo mecze w otwartej grupie
  mają kolumny od „Zmian na mecz” — doświadczenie meczu jest w jego rozwinięciu; szerokość karty bez zmian) · Zmiany na
  mecz · Rotacja średnio · Debiutanci razem i na mecz; lata, dekady
  i rozgrywki — skrót „Jedenastka →” do Mecze → Jedenastka tej grupy), Wg doświadczenia (prośba użytkownika
  2026-12-22: przedziały od „poniżej 10” do „50 i więcej” występów na zawodnika, wszystkie — także puste; Mecze · % meczów · % o stawkę (udział
  meczów nie towarzyskich — jak filtr „O stawkę”; doświadczone składy grają częściej o stawkę, 5% → 88%) · Z R P ·
  Pkt/mecz · Bramki średnio na mecz (sumy w dymkach) · Na zawodnika — średnio w przedziale, mecz w rozwinięciu — jego
  liczba (zamiast „Występów” — uwaga użytkownika 2026-12-22: kolumna niejasna, nic nie wnosiła); zamiast „Ostatnio”
  z Formacji, bo pierwszy mecz rozwinięcia to i tak ostatni; kolejność na start ▲ od najmniej doświadczonych; kafelki —
  mecze z pełnym składem, doświadczenie średnio, najczęstszy przedział), Formacje (mecze, % meczów, Z R P, Pkt/mecz,
  bramki średnio na mecz — sumy w dymkach (od 2026-12-22, jak Wg doświadczenia), ostatnio; rozwinięcie — mecze formacji: wynik w ramce, pod Pkt/mecz punkty z meczu 3 / 1 / 0 z dymkiem,
  pod Bramkami gole Polski i rywala, pod Ostatnio pusto; telefon — punkty albo gole wg kolumny zmiennej; uwaga
  użytkownika 2026-12-22: wcześniej pod nagłówkami bilansu stały zmiany i rotacja — „nie wiadomo, co pokazują”). Bez Dom / wyjazd (decyzja użytkownika 2026-12-22: zmiany i rotacja prawie nie zależą od miejsca
  meczu; różnice robi udział meczów towarzyskich) — `view=venue` otwiera Wszystkie.
- Wykresy (tylko z ikonki, zawsze z belką „Na wykresie”): Wszystkie — mecze wg liczby zmian (Polska w górę, rywal w dół;
  `CardCountChart` z Kartek, bez kliknięcia); Wg lat (tylko komputer) / Wg dekad — Zmiany na mecz (słupki nałożone) ·
  Rotacja składu · Doświadczenie (makieta użytkownika 2026-12-22: dwie linie na zawodnika — 1. skład ciągła zieleń,
  zmiennicy przerywany błękit, para `--kv-chart-home` / `--kv-chart-away`; `CardsBarsChart` forma `lines`) ·
  Debiutanci na mecz (słupki i średnia; prośba testerów „debiuty na mecz wg lat”); Zmiennicy — belka „Zmiennicy”
  na wykresie znika (jak Kartki → Czerwone), „Na wykresie”: Co zmieniły ich gole (pięć słupków: porażka → wygrana,
  remis → wygrana, porażka → remis, wygrana i bez nich, porażka mimo nich — mecze z golem zmiennika; kliknięcie wraca
  do tabeli) · Zmiany wg minut (Polska i rywal obok siebie) · **Kiedy Polska zmienia** (`cshow=when`, mapa
  zaakceptowana przez użytkownika 2026-12-22, `SubTimingChart`): siatka przedziały minut × wynik w chwili zmiany
  (Polska prowadziła / remis / przegrywała — z goli przed zmianą; gol w doliczonym czasie 1. połowy przed zmianą
  w przerwie, ta sama minuta — wg kolejności zdarzeń, bez niej gol po zmianie, `subStateOf`); kolumna = 100% zmian
  Polski przy tym wyniku, kolor jak siatka wyników w Wynikach (barwa wyniku, mocniej = większa część), liczby
  w dymkach; kliknięcie — przedział w tabeli Wg minut (cała historia: przy prowadzeniu 67% zmian po 60. minucie, przy
  remisie 51%); Wg rozgrywek — belka „Na wykresie”: Zmiany na mecz (Polska i rywal obok siebie) · Doświadczenie (1. skład
  i zmiennicy obok siebie, na zawodnika, kolory jak linie Wg lat; prośba użytkownika 2026-12-22 „czy na turniejach są
  większe doświadczenia niż w towarzyskich”) · Rotacja składu (słupki i średnia; od etapu 2 — z polem „Rotacja w edycji”
  stabilność składu w turniejach i eliminacjach; oś Rotacji — Wg lat, Wg dekad i Wg rozgrywek — wspólna dla obu trybów,
  `chartScaleMax` → `CardsBarsChart scaleMax`; uwaga użytkownika 2026-12-22: pole „Rotacja w edycji” nie może
  zmieniać skali) · Debiutanci na mecz (słupki i średnia); Wg
  doświadczenia — Punkty na mecz (słupki i średnia, pod osią liczba meczów;
  „średnia punktów w zależności od doświadczenia” — prośba użytkownika; przyciski Słupki / Linia — płynna linia zamiast
  słupków, §28, oś 0–3 w obu formach; do 2026-12-23 osobny wykres „Średnia punktów — wygładzona”, stary adres
  `cshow=rolling` otwiera Punkty na mecz w formie Linia; nazwa użytkownika zamiast „Średnia krocząca”, która nic nie mówiła kibicom; makieta użytkownika 2026-12-22 „bez sztywnych przedziałów”: punkty ze 100 meczów o najbliższym doświadczeniu —
  `movingAverageByX`, okno `movingWindowSize` — 100, przy krótszej liście co piąty mecz, co najmniej 10; jasne pasmo —
  zakres niepewności 1,96 × błąd standardowy; przerywana — średnia listy; bez kropek meczów — 573 kropki przy 0, 1 i 3 pkt
  zlewały się w paski; oś x — średnio na zawodnika, do środka ostatniego okna; `MovingAverageChart`, kliknięcie — przedział tego miejsca
  w tabeli) · Wyniki Z / R / P (100%) · Przedziały w dekadach (100% w dekadzie — ile meczów zagrał skład z każdego przedziału, odcienie zieleni od
  bladej do pełnej; dopisek — mecze i średnie doświadczenie dekady; `ShareSplitChart` w ResultsCharts, bez kliknięcia);
  Formacje — Z / R / P (100%). Wg lat — pole „Wygładź” przy wszystkich czterech wykresach (§28; sumy: zmiany ÷ mecze,
  nowi w 1. składzie ÷ mecze z porównaniem — `rotationRaw`, występy ÷ zawodnicy — `experienceRaw`, debiutanci ÷ mecze;
  `periodPooled` / `periodPoint`); oś obejmuje liczby z polem i bez — kliknięcie zmienia słupki, nie skalę
  (`chartScaleMax`, uwaga użytkownika 2026-12-22).
  Kolory Polska / rywal jak w Golach — zieleń
  i czerwień (`--kv-chart-win` / `--kv-chart-loss`; nałożony rywal — krycie czerwieni z Goli i kreska), jedna liczba —
  `--kv-chart-mark`; uwaga użytkownika 2026-12-22: szary rywal na zieleni dawał wyblakły słupek. Kartki zostają przy
  szarym rywalu (czerwień myliłaby się z czerwoną kartką) — `CardsChartSeries.overlayOpacity`, `CardCountChart.colors`.

## 28) Wygładź — wykresy Wg lat (makieta i decyzje użytkownika 2026-12-22)

Pole „Wygładź” (checkbox w belce „Na wykresie”, `KvViewBar` `toggles`) — rok ± 2 lata: liczba roku z pięciu lat razem,
liczona z sum (licznik ÷ mianownik z pięciu lat), nie średnia średnich — rok z dwoma meczami nie waży tyle co rok
z dziesięcioma. Decyzja użytkownika: „Dodaj Wygładź do wszystkich wykresów, w których ma to zastosowanie”.

- Gdzie: tylko wykresy Wg lat z liczbą na mecz albo średnią — Mecze → Mecze → Pkt/mecz (punkty ÷ mecze z wynikiem);
  Gole → PL/rywal na mecz, Średnia goli, Śr. +/− na mecz (`GoalsChartSlot.smooth` — sumy goli i meczów, wykres sam
  liczy z nich liczby); Kartki → PL/rywal na mecz, Razem na mecz; Skład → Zmiany na mecz, Rotacja składu, Doświadczenie,
  Debiutanci na mecz; Frekwencja (widzowie ÷ mecze z liczbą widzów — `MatchGroup.attCount`); Piłkarze → Debiuty → Wg lat
  → Średni wiek (suma wieku ÷ debiutanci ze znaną datą urodzenia); Mecze → Wiek → Wiek składu i Wiek strzelców (suma
  wieku ÷ składy, wejścia z ławki, gole — §30; kreska od najmłodszego do najstarszego — zawsze z samego roku); Kluby
  (§16; decyzja użytkownika 2026-12-27) → Ogólne → Polska → Wg lat — udział występów w klubach zagranicznych (występy
  zagraniczne ÷ wszystkie występy z pięciu lat; jedna liczba, oś 0–100% i tak stała), Skład → Kluby w meczu (kluby na
  boisku i w 1. składzie ÷ mecze), Kluby i kraje (kluby i kraje klubów 1. składu ÷ mecze), Trzon składu (zawodnicy
  1. składu z największego klubu i z trzech największych ÷ mecze) i Rywale → Spoza kraju (zawodnicy spoza kraju ÷ mecze). Nie: liczby (Bilans, Zwycięstwa / porażki,
  Rozgrywki, Debiutanci), udziały 100%, Wg dekad (dekada już wygładza), osie bez czasu (rozgrywki, minuty, przedziały).
- Rok bez danych wykresu (bez meczów, bez rotacji, bez pełnego składu) — bez liczby; lata bez danych nie wchodzą do sum
  ani do zakresu lat w dymku. Średnia całej listy (przerywana linia) — bez zmian, z liczb lat.
- Skala stała na wszystkich wykresach z polem (uwaga użytkownika 2026-12-22 — skala skakała przy kliknięciu i myliła;
  decyzja „tak” dla wszystkich kart): oś liczona z liczb samych lat także przy ☑ Wygładź — liczba wygładzona to średnia
  ważona lat z okna, więc nie wychodzi poza ich zakres; pole zmienia słupki, nie oś. Gole — `GoalsChart` (skala
  z `slot.data`), Frekwencja — `AttendanceChart` (`group.average`), Kartki — `yearScaleMax` → `CardsBarsChart scaleMax`,
  Piłkarze → Średni wiek — `DebutsChart` (`slot.ownAge`), Skład — `chartScaleMax` (z polem i bez; Rotacja — też drugi
  tryb), Wiek — `scaleMin` / `scaleMax` z liczb i kresek samych lat; Pkt/mecz — oś zawsze 0–3.
- Dymek: najpierw liczba wygładzona z latami i liczbą meczów („wygładzone: lata 2003–2007 razem, 72 mecze”), potem liczba
  samego roku; tytuł wykresu z dopiskiem „; wygładzone (rok ± 2 lata)” (`SMOOTH_TITLE_SUFFIX`).
- Adres: `smooth=1` tylko na takim wykresie (Mecze, Gole, Frekwencja — `UiState.smooth`; Kartki — `CardsUi.smooth`;
  Skład — `SquadUi.smooth`; Piłkarze — `UiState.smooth`; Kluby — `UiState.smooth` w Ogólnych, `SquadUi.smooth`
  w Składzie); wejście na wykres ikonką — pole wyłączone (zasada „nowy widok — tabela”); przełączanie „Na wykresie”
  w tym samym widoku zostawia pole. Wykres bez wyboru miary (Kluby → Ogólne → Wg lat) — belka „Na wykresie” z samym
  polem (`KvViewBar` z pustymi `options`; kreska przed polami tylko po przyciskach).
- „Wygładź” to tylko rok ± 2 lata — jedna operacja pod jedną nazwą (uwaga użytkownika 2026-12-23: pole robiło dwie
  różne rzeczy). Wykresy zależności od liczby mają zamiast niego przyciski **Słupki / Linia** (decyzje użytkownika
  2026-12-23: „jeśli wykres pokazuje tę samą zależność, ale w innej formie, to może nie warto robić odrębnego wykresu,
  tylko dodać jakiś przełącznik”, potem wybór „Słupki / Linia” zamiast osobnej nazwy pola): po kresce w belce „Na
  wykresie” (`KvViewBar` `forms`, `chartFormOptions`), na start słupki przedziałów, Linia — płynna linia bez przedziałów
  (`movingAverageByX`, `MovingAverageChart`; okno najbliższych meczów, pasmo niepewności; tytuł z dopiskiem „; płynna
  linia — bez przedziałów” — `LINE_TITLE_SUFFIX`). Różnica wobec Wygładź: okno o stałej liczbie meczów (100; Piłkarze —
  1/12 listy) zamiast stałej szerokości 5 lat, liczone z pojedynczych meczów, zmienia formę wykresu i kliknięcie
  (przedział tego miejsca linii). Dymek „Linii” mówi, z czego liczone jest miejsce linii, i że na brzegach linia
  wyrównuje skrajne wartości (Piłkarze: słupek „35 i więcej” 0,22, linia kończy się przy 33 latach na ok. 0,12) —
  dokładniej pokazują je słupki. Oś y wspólna dla obu form (`CardsBarsChart axis` = `MovingAverageChart yMax / yStep`):
  punkty na mecz — 0–3 co 0,5 (`PPM_AXIS`, jak Mecze → Pkt/mecz); Piłkarze — z najwyższego słupka i pasma linii. Gdzie:
  Mecze → Skład → Wg doświadczenia → Punkty na mecz; Mecze → Wiek → Wg wieku → Punkty na mecz; Wiek → Polska a rywale →
  Punkty a różnica wieku; Piłkarze → Wiek → Wszyscy → Gole na mecz (§18). Stan — osobny od Wygładź (`line` w `SquadUi`,
  `AgeUi`, `UiState` Piłkarzy; adres `line=1`; stary `cshow=rolling` — Linia); wejście na wykres ikonką — słupki;
  zmiana wykresu w belce zostawia formę. Wcześniej (do 2026-12-23) — osobne wykresy „Średnia punktów — wygładzona”,
  potem pole „Wygładź”.
- Kod: lib/public/smoothing.ts — `pooledSums` (kilka sum naraz), `pooledMovingAverage` (jeden stosunek), `SMOOTH_RADIUS`,
  `SMOOTH_LABEL`, `smoothToggleTitle(what)` (dymek pola: z czego liczona jest liczba), `smoothYears`; tam też
  `movingAverageByX` (średnia krocząca bez sztywnych przedziałów — forma Linia), `chartFormOptions` (przyciski Słupki /
  Linia z dymkami), `matchWindowText`, `LINE_TITLE_SUFFIX`, `PPM_AXIS`.

## 29) Edycje MŚ, ME i Ligi Narodów (migracja 101, decyzje użytkownika 2026-12-22)

- Baza: `tbl_Competition_Editions` (rozgrywki + oficjalny rok; unikalne) i `tbl_Matches.edition_id`. Euro 2020 = rok 2020
  (finały w 2021), Liga Narodów 2024/25 = 2024. Jedna edycja = eliminacje, baraże i turniej finałowy. Towarzyskie,
  Nieoficjalne i Igrzyska Olimpijskie — bez edycji (IO: §23; baza to wykaz meczów uznanych za oficjalne, więc mecz po
  nieuznanym meczu porównuje się z poprzednim uznanym — to nie luka w danych).
- Reguła `competition_edition_year` (SQL): eliminacje i baraże MŚ / ME — najbliższy rok turnieju nie wcześniejszy niż rok
  meczu (MŚ 1930, 1934, 1938, 1950 + 4n; ME 1960 + 4n), turniej — rok meczu (wyjątek: finały ME 2021 = ME 2020), Liga
  Narodów — rok parzysty. Trigger `trg_tbl_Matches_edition`: puste pole albo zmiana rozgrywek / etapu / daty bez zmiany
  edycji — wylicza (dopisuje edycję do słownika); edycja innych rozgrywek niż mecz — błąd. Kontrola w panelu zbędna;
  pole „Edycja” w formularzu admina — dopiero gdy trafi się wyjątek od reguły.
- W bazie tylko rozgrywki i rok — nazwy buduje kod (lib/public/matches/editions.ts): skróty jak `getCompetitionDisplay`
  („ME 2024”, „MŚ 2022”, „LN 2024/25”), pełne nazwy („Mistrzostwa Europy 2024”, „Liga Narodów 2024/25”), dopełniacz.
  Faza edycji (`editionPhase`): eliminacje z barażami albo turniej; Liga Narodów — jedna faza. `rotationEditionKey` —
  granica rotacji „w edycji” (§27, Trenerzy §12).
- Katalog meczów format 6: `PublicMatch.editionYear` (ostatnie pole krotki).
- Wiersz meczu (druga linijka na listach meczów, rozwinięcia kart, listy krajów i miejsc, Pierwszy mecz trenerów;
  decyzja użytkownika 2026-12-22): edycja z etapem — `matchCompetitionLabel` („ME 2024 / Eliminacje”, „LN 2024/25 / Faza
  grupowa”; bez edycji jak dotąd — „IO / Finał”, „Towarzyski”), dymek — `matchCompetitionTooltip` („Mistrzostwa Europy
  2024 - Eliminacje”). Wąska kolumna rozgrywek w liście kraju na mapie Meczów (`competitionShortOf`) — bez roku.

## 30) Mecze → Wiek (uwagi testerów, decyzje użytkownika 2026-12-22)

Zakładka po Składzie (ikona zegara), moduł components/matches/MatchAgeTab.tsx (jak Skład — §27: stan w adresie
`parseAgeUi` / `writeAgeUi`, `UiState.age`, `useMatchAgeTab` → `ownTab`). Dane: przebiegi (zbiór „podsumowanie
meczu” — 1. skład i zmiany; od formatu 6, migracja 102 — także średni wiek 1. składu rywala) i daty urodzenia Polaków ze
zbioru piłkarzy (`players-poland`, wczytywany na tej zakładce — `birthDateIndex`). Liczenie —
lib/public/matches/age.ts (`matchAge`, `ageRecordHits`, `GAP_BUCKETS`).

- Wiek zawsze w dniu meczu (`ageOn`). Średni wiek 1. składu (`MatchAge.xi`) — tylko pełna jedenastka i co najmniej 9
  zawodników z datą urodzenia (`MIN_AGED_STARTERS`); różnica wieku w składzie — gdy znani wszyscy. Najmłodszy /
  najstarszy na boisku (1. skład i z ławki) — gdy znani wszyscy grający, inaczej „–” z dymkiem. Zmiennicy (decyzja
  użytkownika zamiast „wieku po zmianach” — ten różni się od 1. składu o ćwierć roku) — średni wiek tych, którzy weszli
  z ławki; w okresie każde wejście osobno. Strzelcy — każdy gol Polaka osobno (także z karnego; bez samobójczych rywali
  i goli bez strzelca). Kapitan — z opaską od początku meczu. Czerwona kartka — także za dwie żółte.
- Format: średnie „26,9” (lata z jednym miejscem; w kafelku i dymkach „26,9 l.”), osoba co do dnia „18 l. 227 dni”
  (`formatAge`; telefon „18 l. 227 d.”). Dymek średniej meczu — kto i ile miał lat (od najstarszego).
- Widoki (pasek „Pokaż”; bez Wg rozgrywek — decyzja użytkownika): **Wszystkie** — Średni wiek: 1. skład · Zmiennicy,
  Na boisku: Najmłodszy · Najstarszy; rozwinięcie — 1. skład linia po linii z wiekiem każdego (co do dnia w dymku),
  najmłodszy i najstarszy na boisku, różnica wieku, zmiennicy z minutą wejścia, strzelcy i kartki z wiekiem co do dnia.
  **Rekordy** (17 wierszy, stała kolejność; kafelki: Najmłodszy skład · Najstarszy skład · Najmłodszy strzelec) —
  najmłodszy i najstarszy 1. skład, największa różnica wieku w składzie, najmłodszy i najstarszy 1. skład rywala,
  Polska młodsza / starsza o najwięcej (2026-12-23; wartość — różnica średniego wieku w latach, w dopisku wiek obu
  składów), najmłodszy i najstarszy zawodnik, strzelec, z żółtą, z czerwoną, kapitan; rozwinięcie — 10 meczów najbliżej rekordu, osoba raz (w swoim rekordowym meczu; remis
  — nowszy mecz wyżej, „+2” przy wartości — tyle samo w innych meczach). **Wg lat / Wg dekad** — Mecze · Średni wiek: 1. skład (średnia z meczów) · Zmiennicy ·
  Strzelcy · 1. skład: Najmłodszy · Najstarszy (skład okresu); rozwinięcie — mecze z wiekiem. **Wg wieku** (2026-12-23,
  decyzja użytkownika „zrób te wykresy w Wg wieku” — krótka tabela jako cel kliknięć wykresów, jak Skład → Wg
  doświadczenia) — przedziały średniego wieku 1. składu po roku, końce razem (`AGE_BUCKETS`: poniżej 25, 25–26 … 28–29,
  29 i więcej; wszystkie, pusty — bez rozwinięcia): Mecze · % meczów · % o stawkę · Z R P · Pkt/mecz · Bramki + − (na
  mecz) · Średni wiek; kolejność na start ▲ od najmłodszych; mecz w rozwinięciu — jego punkty, gole i średni wiek;
  „Oznacz dekady kolorem” wyszarzone (wiersze bez „kiedy”).
- Sortowanie: pierwsze kliknięcie wieku — od najmłodszych (▲), Najstarszy i Mecze — od największych.
- Wykres Wg lat / Wg dekad (`CardsBarsChart mode="dots"`, belka „Na wykresie”): **Wiek składu** — kropka 1. składu
  z kreską od najmłodszego do najstarszego składu okresu i kropka zmienników; **Wiek strzelców** — kropka z kreską od
  najmłodszego do najstarszego strzelca. Kropki zamiast słupków — przy wieku 25–28 lat słupki od zera wyglądałyby tak
  samo (jak Trenerzy → Wiek składu). Oś nie od zera (`scaleMin`), stała przy ☑ Wygładź (§28). Kliknięcie — okres
  otwarty w tabeli.
- Wykresy Wg wieku (belka „Na wykresie”): **Punkty na mecz** (Słupki / Linia, §28 — słupki i średnia listy albo
  płynna linia: `MovingAverageChart` z `xFromData` — oś x od pierwszego miejsca linii, nie od zera; okno 100 meczów
  o najbliższym wieku; oś y 0–3 w obu formach; do 2026-12-23 osobny wykres „Średnia punktów — wygładzona”, stary adres
  `cshow=rolling` otwiera Punkty na mecz w formie Linia) · **Wyniki (Z / R / P)** (100%) · **Wiek a dekada** i **Wiek a doświadczenie** (mapy — `AgeMapChart`; makieta
  testerów i decyzja użytkownika: wiersze — przedziały wieku, najstarsze u góry; kolumny — dekady z meczami albo
  wszystkie przedziały doświadczenia `EXPERIENCE_BUCKETS`, doświadczenie ze wszystkich meczów bez filtrów, jak w
  Składzie). Pole mapy: Pkt/mecz i liczba meczów; kolor na stałej skali 0–3 — czerwień (`--kv-chart-loss`), szarość
  remisu w połowie (1,5), zieleń wykresów (`--kv-chart-mark`; ciemna zieleń wyników w jasnym motywie wychodziła szara);
  odcień rośnie z pierwiastkiem odległości od środka, siła koloru najwyżej 70% — napis zawsze kolorem tekstu strony.
  Dymek pola — mecze, Z-R-P, % zwycięstw, bramki, średni wiek. Kliknięcie słupka, odcinka albo linii — przedział
  w tabeli; kliknięcie pola mapy — przedział tylko z meczami tego pola i pasek „Z mapy: dekada 1991–2000 — 26 meczów
  z 154 w tym przedziale wieku · Pokaż wszystkie” (stan tylko na stronie, bez adresu; znika przy zwinięciu przedziału
  i zmianie widoku).
- **Polska a rywale** (2026-12-23, propozycja zaakceptowana przez użytkownika: „lista meczów ze średnim wiekiem 11, bez
  zmienników, i wykres różnic w wieku”; migracja 102) — mecze z wiekiem obu jedenastek (zasada jak dla Polski: pełna
  jedenastka, co najmniej 9 dat urodzenia; bez zmienników — jedenastka na jedenastkę; mecze bez wieku którejś —
  poza porównaniem): Średni wiek 1. składu: Polska · Rywal · Różnica („−2,3” — Polska młodsza o 2,3 roku; jedno miejsce,
  zero bez znaku, zdanie w dymku); kolejność na start — od najnowszych, pierwsze kliknięcie wieku i różnicy — ▲ (różnica:
  od meczów, w których Polska była młodsza o najwięcej); rozwinięcie — jak w Wszystkie, z wiekiem rywala i różnicą.
  Kafelki: Mecze · Średnia różnica · Polska młodsza (% meczów; różnica po zaokrągleniu do 0,1 roku, jak na ekranie).
  Wykres (belka „Na wykresie”): **Średni wiek wg lat** (`CardsBarsChart mode="lines"`: Polska — zieleń wykresów,
  rywale — szarość, linia przerywana; ☑ Wygładź z sum lat — §28; tylko na komputerze, na telefonie belka zaczyna się od
  dekad) · **Średni wiek wg dekad** (`mode="dots"`: dwie kropki połączone kreską — `low` / `high` = niższa i wyższa
  z dwóch średnich) · **Punkty a różnica wieku** (Słupki / Linia — słupki i średnia listy albo płynna linia ze 100
  meczów o najbliższej różnicy wieku; oś y 0–3 w obu formach; oś x ze znakiem „−2 / +2”: z lewej Polska młodsza; kliknięcie — przedział w liście) · **Wyniki a różnica wieku** (100%; w wierszu
  pkt/mecz i % o stawkę — wiek rywala zależy od rangi meczu: w sparingach rywale częściej grają młodzieżą). Przedziały
  różnicy (`GAP_BUCKETS`, lata po zaokrągleniu do 0,1): młodsi o 2 lata i więcej · o 1–2 · podobny wiek (±1 rok) ·
  starsi o 1–2 · o 2 i więcej. Osie wieku — z liczb samych okresów (`scaleMin` / `scaleMax`; `CardsBarsChart` przy
  osi nie od zera bierze zapas na liczby z zakresu osi, nie od zera). Kliknięcie roku, dekady albo przedziału — lista
  tylko z tymi meczami i pasek „Z wykresu: {rok, dekada albo przedział} — N meczów z M · Pokaż wszystkie” (stan tylko na stronie;
  znika przy zmianie widoku i przejściu na wykres).
- Na dane z 2026-12-22 (573 mecze): wszystkie z pełnym składem i datami urodzenia; średni wiek 1. składu 26,8, zmienników
  25,8 (młodsi w 406 z 568 meczów ze zmianami); związek wieku składu z punktami prawie żaden (r = −0,04), z
  doświadczeniem silny (r = 0,76). Polska a rywale (2026-12-23): 567 meczów z wiekiem obu jedenastek, rywale średnio
  26,8 jak Polska (różnica 0,0), Polska młodsza w 50% meczów; przedziały różnicy 70 · 104 · 236 · 93 · 64 mecze,
  1,57 · 1,52 · 1,49 · 1,77 · 1,75 pkt (średnio 1,58). Rekordy: Polska młodsza o 5,2 roku (Grecja 1994, rywal 31,0 —
  najstarszy skład rywala), starsza o 6,4 (Niemcy 2014, rywal 21,9 — najmłodszy).

## 31) Znaczniki turniejów na osi lat (decyzja użytkownika 2026-12-23)

Pod osią wykresów Wg lat — mały trójkąt ▲ (`--kv-text-muted`) przy roku, w którym Polska grała w turnieju finałowym MŚ,
ME albo w turnieju olimpijskim; legenda w nagłówku wykresu „▲ turniej (MŚ, ME, IO)”, w dymku roku linijka
„▲ MŚ 2018 — turniej finałowy: 3 mecze (1-0-2)”.

- Liczone ze wszystkich rozegranych meczów Polski, bez filtrów karty (znacznik mówi o roku, nie o liście): MŚ / ME —
  etap turniej finałowy, IO — rozgrywki „Igrzyska Olimpijskie” (§23). Rok kalendarzowy meczów, nazwa edycji z bazy
  (ME 2020 grane w 2021 — znacznik przy 2021, w dymku „ME 2020”); dwa turnieje w roku — dwie linijki (kolejność MŚ, ME,
  IO). Mecze niepubliczne (§11) — bez znaczników: na dane z 2026-12-23 brak lat 1972–1978, pojawią się same.
- Gdzie: Mecze → Mecze, Gole, Frekwencja, Kartki, Skład, Wiek (także Polska a rywale) — wykresy Wg lat; Piłkarze →
  Debiuty → Wg lat (tylko Polska). Nie: Wg dekad, osie bez lat (Piłkarze → Wiek ma oś wieku — bez znaczników).
- Kod: lib/public/matches/tournaments.ts (`tournamentYears`, testy obok); components/matches/TournamentMarks.tsx
  (`TournamentTick`, `TournamentLegend`, `TournamentDetails`, `markBandOf` — pas 9 px pod osią, podpisy lat niżej);
  prop `marks` w GoalsChart, MatchesChart, AttendanceChart, DebutsChart (legenda w SVG) i CardsBarsChart (gdy `time`);
  liczone raz w PublicMatchesV2 / PublicPlayersV2 (`useMemo` z katalogu meczów).

## 32) Stadiony — jeden obiekt, dawne i krótkie nazwy (migracja 103, decyzje użytkownika 2026-12-20 i 2026-12-23)

- Jeden obiekt = jeden wpis pod **obecną nazwą bez sponsora** (Westfalenstadion, nie Signal Iduna Park; Stadion Narodowy,
  nie PGE Narodowy). Nazwa firmy zostaje tylko wtedy, gdy obiekt nigdy nie miał innej (Allianz Arena, Volkswagen Arena,
  Philips Stadion; nie Red Bull Arena — w latach 2004–2010 Zentralstadion, wpis połączony z Zentralstadion Leipzig;
  nie A. Le Coq Arena — Lillekula staadion). Nazwy sponsorskie nie trafiają też do okresów: w latach umowy mecz ma
  oficjalną nazwę z tego czasu (Legia 2011–2014, „Pepsi Arena” — Stadion Wojska Polskiego).
- Odbudowa: przebudowa etapami, na stadionie cały czas grano = ten sam wpis (+ okres nazwy, gdy się zmieniła — Legia,
  Stadion Reymana, Zabrze); wyburzenie i budowa od nowa = osobny wpis (Lubin — stary Stadion GOS-u 1985–2008,
  Dziesięciolecia → Narodowy, Lansdowne Road → Aviva, Råsunda → Nationalarenan), chyba że nowy obiekt zachował nazwę
  (Wembley, Estadio da Luz, Lokomotiw, Widzew, Tehelne pole, Zentralstadion) — wtedy jeden wpis, a okres z obecną
  nazwą i uwagą „stary stadion” (do ostatniego meczu lub rozbiórki starego) mówi, który to obiekt. Heysel → Stadion
  Króla Baudouina I (przebudowa 1994–95) — decyzja użytkownika 2026-12-23: ten sam stadion ze zmianą nazwy. Przypadki
  wątpliwe — pytać użytkownika. Miasto meczu = miasto stadionu (Solna, nie
  Sztokholm). Nazwy obce w ASCII bez obcych znaków (Rajko Mitic), polskie egzonimy tam, gdzie są.
- `tbl_Stadium_Name_Periods` (stadium_id, name, short_name, note, valid_from, valid_to) — jak okresy klubów (§15):
  obie daty włącznie, puste „od” = od początku, okresy nie nachodzą (trigger), RLS admin / editor, trigger wersji cache.
  Okres może mieć obecną nazwę — tylko po to, żeby nieść uwagę o obiekcie. `stadium_name_on(stadion, dzień)` w SQL,
  `stadiumNamesOn` w `lib/stadiums/stadiumName.ts` (ta sama reguła). Znany tylko miesiąc lub rok zmiany —
  `valid_to` = ostatni dzień, w którym stara nazwa na pewno obowiązywała (Łużniki 1992-02-29, Bełchatów 2014-05-31).
  Okresy ze źródłami (etap D) — kronika 2026-12-23.
- **Krótka nazwa** (`tbl_Stadiums.short_name` i `short_name` okresu, do 30 znaków, CHECK): wymagana przy nazwie ponad
  30 znaków (formularze admina, Kontrole — bez CHECK w bazie). Bez miasta, które stoi obok, i bez patrona, gdy jest
  nazwa klubu (Stadion Legii, Stadion Dyskobolii, UWC Stadium); gdy patron to cała nazwa — „Stadion im. + nazwisko”
  (Stadion im. Krygiera). Dawna nazwa bez krótkiej = jej pełna nazwa, **nigdy dzisiejsza krótka**.
  Krótka — tabele (karta Stadiony także na komputerze, decyzja 2026-12-23 — pełna ucinała miasto i dopisek),
  wykresy, filtry; pełna — strona meczu i stadionu, dymki, wyszukiwarka.
- Gdzie która nazwa: mecz (wiersz, rozwinięcie, Okrągłe liczby, strona meczu, strona miasta) — **nazwa z dnia meczu**;
  strona meczu dopisuje „· dziś …” i uwagę o obiekcie. Grupowanie według stadionu (filtr „Stadion”, Frekwencja → Wg
  stadionów, karta Stadiony) — obecna nazwa (krótka w wierszu i w filtrze, pełna w dymku), w karcie Stadiony ikona
  dawnych nazw (nazwy z meczów na liście z latami w dymku, od 2026-12-30; „stary stadion” — tylko w rozwinięciu) i części po
  rozwinięciu (§13).
- Katalog meczów format 7: słownik `stadiums` = `[id, name, short_name, periods]`, okres
  `[name, short_name, valid_from, valid_to, note]`; `PublicMatch`: `venueStadiumName` / `venueStadiumShortName` /
  `venueStadiumNote` (z dnia meczu) i `venueStadiumCurrentName` / `venueStadiumCurrentShortName` (obecne).
  Wyszukiwarka format 3 (dawne nazwy na końcu krotki stadionu, §17).
- Admin: strona stadionu — pole „Krótka nazwa” i sekcja „Dawne nazwy” (`addStadiumNamePeriod` / `deleteStadiumNamePeriod`);
  lista stadionów szuka też po dawnych nazwach; formularz meczu (`getAdminMatchCreateOptions(match_date)`) — stadion
  pod nazwą z dnia meczu („Nepstadion (Budapeszt) · dziś Puskas Ferenc Stadion”), wyszukiwanie po wszystkich nazwach;
  import meczu rozpoznaje stadion po dawnej nazwie (`DbStadium.otherNames`); kontrola „Stadiony” (§25).

## 33) Serie (karta V2, `/streaks`; układ przyjęty przez użytkownika 2027-01-01)

- Karta `components/streaks/PublicStreaksV2.tsx` (dane `PublicStreaksTable.tsx` — sam katalog meczów, `PAGE_DATASETS`),
  liczenie `lib/public/streaks/streaks.ts` + testy. Układ całej karty (tryby Drużynowe · Indywidualne, zakładki
  i rodzaje serii, reguła „z rzędu” u zawodnika) — TODO → „Karta Serie”; każda zakładka przed budową — tabela 9 punktów.
  Przełącznik trybu dojdzie z pierwszą zakładką Indywidualnych (bez martwego przycisku); zakładka Ogólne (przegląd
  wszystkich rodzajów) — na końcu Drużynowych.
- Zasady liczenia: ciąg = mecze Polski rozegrane, statystyczne, bez walkowerów (`isStreakMatch` = jak Okrągłe liczby),
  po kolei; seria karnych = remis. Filtry Rozgrywki, Miejsce, Rywal, Konfederacja wyznaczają ciąg („u siebie” = kolejne
  mecze u siebie); **Okres tylko zawęża listę** — seria, która choć jednym meczem jest w okresie, bez cięcia długości
  (`streakInPeriod`). Seria = co najmniej 2 mecze (`MIN_STREAK` — definicja, nie próg próby); obecna seria — także 1
  mecz (bez miejsca). Miejsce w historii — `rankStreaks` (`numberInOrder`, ex aequo 1, 1, 3; sekcja 22) z całego ciągu
  bez Okresu, więc w okresie numery zostają historyczne (lata 80.: 1, 1, 13).
- **Drużynowe → Wyniki** (tabela 9 punktów zaakceptowana 2027-01-01): Pokaż — Wszystkie · Z rywalami · Na stadionach;
  druga belka „Seria” — Zwycięstwa · Bez porażki · Remisy · Bez zwycięstwa · Porażki (`kind`; na start Wszystkie +
  Zwycięstwa; belki niezależne).
  * Wszystkie: wiersz = seria — miejsce, okres (data i flaga rywala pierwszego i ostatniego meczu, znaczek „trwa”),
    Mecze, Z-R-P, Gole, Trener (kilku po kolei), Przerwał (flaga rywala i wynik Polski następnego meczu, dymek — mecz).
    Sortowanie: Mecze ▼ (równe — od najstarszej) albo Data (początek serii). Nad tabelą wiersz **„Teraz”**: obecna seria
    („3 mecze bez zwycięstwa · od … · trwa · Z-R-P · gole · 24. miejsce”), kliknięcie rozwija mecze; jeden mecz — „bez
    miejsca”; brak — „Ostatnie zwycięstwo: …” (słowa rodzaju: `KIND_META.lastHit`); okres kończy się przed ostatnim
    meczem — dopisek „Okres nie obejmuje ostatniego meczu”.
  * Z rywalami (kraj-następca, `opponentKeyOf` — ZSRR z Rosją) / Na stadionach (`venueStadiumId`, obecna krótka nazwa
    i miasto, dymek — pełna i dawne nazwy): ciąg każdej grupy osobno (`groupStreaks`); Rekord — najdłuższa seria z listy
    (`groupRecord`; równe — najnowsza, „×2” i dymek z latami), Okres rekordu, Teraz (seria, której ostatni mecz z rywalem /
    na stadionie nie przerwał; „–”), Mecze; lista — grupy z serią od 2 meczów; miejsce według sortowanej kolumny (ex
    aequo). Znaczek „trwa” przy nazwie — rekord jeszcze trwa (też wtedy, gdy Polska więcej tam nie grała — Eden Gardens
    1984). Telefon: Rekord + kolumna zmienna (Teraz / Mecze, `show`).
  * Rozwinięcie: mecze serii po kolei (komputer — trener przy pierwszym meczu i przy zmianie), na dole mecz, który
    przerwał serię („Przerwał”), albo „Seria trwa.”; grupy — nad meczami linijka „Rekord … · Teraz …” i odnośnik „Strona
    rywala →” / „Mecze na stadionie →”. Telefon — podsumowanie (Od, Do, Z-R-P, Gole, Trener, Przerwał).
  * Ramka: Mecze (filtry i okres) · Serie (od 2 meczów, w okresie) · Rekord. Dekady kolorem — tylko Wszystkie (dekada
    pierwszego meczu serii). Wyszukiwarka: Wszystkie — rywal albo trener w serii; Z rywalami — rywal (też dawne
    państwa); Na stadionach — stadion, miasto, dawne nazwy.
  * Wszystkie — forma „Wykres”: **pasek formy** (`StreakFormChart`, 2027-01-01; kod ładowany po wybraniu formy):
    wiersz = rok (tylko lata z meczami ciągu, przeskok lat — odstęp), kwadracik = mecz po kolei w kolorze wyniku Polski
    (`--kv-chart-win / draw / loss`, karne = remis). Wyróżnione = serie z tabeli (filtry, okres, szukaj; od 2 meczów)
    w pełnym kolorze, reszta meczów blada (28% koloru); najechanie — obwódka całej serii i **panel serii przypięty do
    serii** (decyzja użytkownika 2027-01-01 — dymek nad kursorem zasłaniał wcześniejsze mecze serii): seria, miejsce,
    daty, „Mecz N z M: …”; nad pierwszym wierszem serii, a bez miejsca pod przyklejonymi belkami (`.kv-nav`,
    `.kv-compact`) — pod ostatnim; w poziomie przy wskazanym meczu; panel w `main.kadra-v2` (kolory motywu), `fixed`,
    idzie za serią przy przewijaniu. Mecze poza serią — zwykły dymek. Kliknięcie — tabela z rozwiniętą serią (Wstecz —
    wykres). Liczba w ostatnim meczu serii —
    tylko serie z miejsc 1–3 w historii. Z prawej (komputer) bilans roku Z-R-P. Przy wykresie belka „Seria” nazywa się
    „Na wykresie” (ten sam wybór `kind`); „Teraz” zostaje nad paskiem; nowy widok — tabela. Z rywalami / Na
    stadionach — bez wykresu.
  * Drugi wykres Wszystkich — **Oś czasu** (`StreakTimelineChart`, 2027-01-01, propozycja zaakceptowana przez
    użytkownika): w belce „Na wykresie” za kreską dwie formy **Pasek formy · Oś czasu** (`cform=timeline`, wykres
    zaczyna się od paska formy). Oś pozioma — lata kalendarza; słupek = seria: szerokość od pierwszego do ostatniego
    meczu (najmniej 4 px, telefon 3), wysokość — liczba meczów od zera. Pełny kolor — najdłuższe serie **do 10, bez
    dzielenia równych** (`topStreakKeys`: długości od najdłuższej, dopóki wszystkie serie tej długości mieszczą się
    w limicie; najdłuższa zawsze — Zwycięstwa 7, Bez porażki 10, Remisy 7, Bez zwycięstwa 10, Porażki 9; wariant „z
    remisami na granicy” dawał 27 remisów i 42 porażki), z liczbą nad słupkiem; bledsze (28%) — pozostałe serie z tabeli.
    Kolor rodzaju: zwycięstwa / bez porażki — `--kv-chart-win`, remisy — `--kv-chart-draw`, porażki / bez zwycięstwa —
    `--kv-chart-loss`. Seria, która trwa — „trwa” nad słupkiem; nakładające się podpisy piętro wyżej z kreską. Obsługa
    jak wykres Rywali (najechanie / dotknięcie — liczby, kliknięcie / drugie dotknięcie — tabela z serią; ← → Enter Esc).
    Okres zawęża oś do lat meczów w okresie. Seria 1921–1980 (bez zwycięstwa, porażki) jest dziś szerokim blokiem —
    zniknie po dopisaniu meczów (bez dopisków w UI).
- **Drużynowe → Gole** (`tab=goals`; tabela 9 punktów zaakceptowana 2027-01-01): Pokaż — Wszystkie · Z rywalami · Na
  stadionach · **W minutach** (`view=minutes`) · **Gole z rzędu** (`view=runs`) — dwa ostatnie tylko w Golach
  (decyzje użytkownika 2027-01-01). Belka „Seria”
  (`kindsOf(tab, view)`): w trzech pierwszych widokach Z golem · 2+ gole · Bez gola · Bez straconego · Ze straconym
  (`kind` = `scored` / `twoPlus` / `blank` / `clean` / `conceded`; na start Z golem), w W minutach — Bez straconego · Bez
  gola (`cleanMin` / `blankMin`; na start Bez straconego), w Gole z rzędu — Strzelone · Stracone (`runScored` /
  `runConceded`; na start Strzelone). Minut i goli z rzędu nie ma w Z rywalami / Na stadionach. Zmiana widoku —
  rodzaj, którego w nowym widoku nie ma, zmienia się na pierwszy rodzaj widoku; stare adresy `kind=blankMin / cleanMin`
  otwierają W minutach. Zmiana zakładki zostawia widok Pokaż (W minutach / Gole z rzędu → Wszystkie) i filtry,
  a rodzaj, sortowanie i formę ustawia od nowa.
  * Rodzaje meczowe (`goalHit`): gole z wyniku meczu — z dogrywką, gol samobójczy rywala liczy się Polsce, bez serii
    karnych. Nazwa „Bez straconego” zostaje (dymek — „czyste konta”). Kolumny, „Teraz”, rozwinięcie i wykresy (Pasek
    formy, Oś czasu) — jak w Wynikach; kolor: z golem / bez straconego — `--kv-chart-win`, bez gola / ze straconym —
    `--kv-chart-loss`. **Pasek formy w Golach bez Z-R-P** (decyzja użytkownika 2027-01-01 — czerwony w zakładce znaczy
    „bez gola” / „ze straconym”, nie porażkę): kwadracik w kolorze warunku pary rodzajów (`FORM_PAIRS` → `marks`
    w `StreakFormChart`) — Z golem / Bez gola: zielony = Polska strzeliła gola; Bez straconego / Ze straconym: zielony =
    czyste konto; oba rodzaje pary mają ten sam pasek, różnią się wyróżnionymi seriami. Wynik meczu — w dymku. Kolumna
    z prawej — mecze rodzaju z belki w roku („7 z 10”, nagłówek = nazwa rodzaju; dymek — też gole roku).
  * **2+ gole** (`twoPlus`, prośba użytkownika 2027-01-01 — zaraz za Z golem): mecze z rzędu z co najmniej dwoma golami
    Polski (wynik meczu, jak Z golem). Pasek formy — trzy poziomy: 2+ gole (zielony), 1 gol (`--kv-chart-draw`), bez
    gola (czerwony). Rekord 7 — dwa razy (12.11.1980 – 01.02.1981, 11.10.2003 – 21.02.2004); 57 serii; 3+ pominięte
    (rekord 4).
  * **Minuty — widok W minutach** (`findMinuteStreaks`, przebieg meczów z `match-summary` — zbiór ładowany dopiero po
    wejściu w widok; do tego czasu panel „Wczytywanie przebiegu meczów…”, ramka Serie „–”): seria biegnie od gola do gola
    przez kolejne mecze ciągu. Minuty bez doliczonego czasu (gol w 90+3 = 90′, w 45+2 = 45′); mecz z dogrywką — 120;
    przerwany / złoty gol — do tej minuty (`MatchFlow.length`). Mecz bez pewnych minut goli kończy serię. Rozmiar serii
    (`size`) = minuty; na liście od 90 minut (`MIN_MINUTES`); miejsca ex aequo. Kontrola: suma minut wszystkich odcinków
    = łączna długość meczów (51 647).
  * W minutach: # · Okres (data, flaga i minuta początku i końca, np. „15.11.2011 78′ – 08.06.2012 51′”) ·
    Minuty · Mecze · Trener · Przerwał (strzelec i minuta; przy „bez gola” — strzelec Polski z flagą POL, dymek — mecz).
    „Teraz”: „66 minut bez straconego gola · od 24′ meczu ze Szwecją · trwa · bez miejsca”. Rozwinięcie — minuty serii
    w każdym meczu („od 78′”, „90′”, „do 51′”), na dole „Przerwał — Gol: …” albo „Seria trwa — nie przerwał jej jeszcze
    żaden gol.”. Ramka Rekord z „′” (513′). Wykres tylko **Oś czasu** (ikonka wykresu — od razu oś czasu, bez przycisków
    formy; wysokość — minuty, podziałka 1–2–5 × 10ⁿ, do 6 odcinków); wyszukiwarka znajduje też strzelca.
  * Rekordy (573 mecze, 2027-01-01): Z golem 21 (2020–2022), Bez gola 6 (1999–2000), Bez straconego 5 (2011–2012), Ze
    straconym 11 (2024); Minuty bez straconego 513′ (15.11.2011 – 08.06.2012, przerwał Salpingidis 51′), Minuty bez
    gola 661′.
  * **Gole z rzędu** (`findGoalRuns`, tabela 9 punktów zaakceptowana 2027-01-01; przebieg meczów jak w W minutach):
    kolejne gole jednej drużyny bez gola drugiej, także przez kolejne mecze (mecz bez gola nie przerywa). Wynik meczu
    z dogrywką, gol samobójczy — drużynie, która zyskała gola, bez serii karnych; gole w meczu po kolei (minuta,
    doliczona, kolejność zdarzeń); mecz bez pewnego przebiegu kończy serię (Przerwał — ten mecz, bez gola). Filtry
    wyznaczają ciąg, Okres tylko zawęża listę. `Streak.run` = gole serii (z meczem) + gol, który przerwał; `size` =
    gole, na liście od 2 (`MIN_STREAK`), miejsca ex aequo; mecze serii — od meczu z pierwszym do meczu z ostatnim
    golem. Kolumny: # · Okres (data, flaga i minuta pierwszego i ostatniego gola) · Gole · Mecze · Trener · Przerwał
    (strzelec i minuta gola drugiej drużyny, dymek — mecz); sortowanie Gole ▼ albo Data; telefon # · Okres (lata) ·
    Gole. „Teraz”: „1 stracony gol · od 24′ meczu … · trwa · bez miejsca”; brak serii — „Ostatni gol Polski: …” /
    „Ostatni stracony gol: …”. Rozwinięcie — mecze serii, w komórce gole serii w meczu (pierwszy strzelec z minutą,
    „+N”, dymek — wszystkie; bez trenera), na dole „Przerwał — Gol: …” (gol w ostatnim meczu serii) albo mecz, który
    przerwał, ze strzelcem. Ramka Mecze · Serie (od 2 goli) · Rekord. Wykres — tylko Oś czasu (wysokość — gole;
    Strzelone zielone, Stracone czerwone). Wyszukiwarka — rywal, trener, strzelec (w serii albo ten, który przerwał).
    Rekordy (573 mecze): Strzelone 12 (06.06.2014 60′ Litwa – 14.10.2014 11′ Szkocja, Nawałka, przerwał S. Maloney 18′),
    potem 11 dwa razy (2003–04, 2009), 200 serii; Stracone 9 — cztery razy (1995–96, 1997–98, 1999–2000, 2010), 155
    serii.
- **Drużynowe → Kartki** (`tab=cards`; tabela 9 punktów zaakceptowana 2027-01-01): belka „Seria” — Z kartką · Bez
  kartki · Bez czerwonej (`kind` = `carded` / `noCard` / `noRed`, `cardHit`; na start Z kartką). „Z czerwoną” pominięte
  (nigdy dwa mecze z rzędu), bez kartek rywala i bez minut (decyzje użytkownika). **Bez czerwonej tylko w Wszystkich**
  (decyzja użytkownika 2027-01-01): w Z rywalami / Na stadionach rekord obejmował wszystkie mecze u 74% rywali i 87%
  stadionów i prawie zawsze trwał — tam belka Z kartką · Bez kartki (przełączenie z Bez czerwonej → Z kartką).
  * Zasady: ciąg — tylko mecze od 31 maja 1970 r. (`cardsCount`, ta sama granica co Mecze → Kartki); kartka = żółta,
    druga żółta albo bezpośrednia czerwona zawodnika Polski (bez trenera; `matchCards`), czerwona = druga żółta albo
    bezpośrednia. Cała zakładka z przebiegu meczów (`match-summary` — po wejściu w zakładkę; panel „Wczytywanie
    przebiegu meczów (kartki)…”); filtry bez meczów od 1970 — `NO_CARD_MATCHES_MESSAGE`.
  * Wszystkie: # · Okres · Mecze · Z-R-P · **Kartki** (zamiast Gole; Polska : rywale, dymek — żółte i czerwone obu
    drużyn) · Trener · Przerwał (11rem we wszystkich rodzajach — nic nie skacze): Z kartką — flaga i wynik meczu bez
    kartki; Bez kartki / Bez czerwonej — pierwsza kartka Polski (czerwona — pierwsza czerwona) w meczu, który przerwał:
    ikonka, nazwisko, minuta (`CardBreaker`). „Teraz” z „kartki 127:154”. Rozwinięcie — ikonki kartek Polski w każdym
    meczu (liczba przy kilku, dymek — ukarani z minutą; „–” bez kartki), na dole mecz, który przerwał, z kartką.
    Wyszukiwarka — też zawodnik z kartką Polski w serii albo w meczu, który ją przerwał.
  * Pasek formy: kwadracik w kolorze kartek Polski w meczu — bez kartki `--kv-chart-win`, żółta
    `--kv-chart-card-yellow` (ciemny #eab308, jasny #d29c05; walidator palety), czerwona `--kv-chart-loss`; jeden pasek
    dla trzech rodzajów (`CARD_LEVELS` → `marks.levels`); dymek roku — kartki Polska : rywale. Oś czasu: Z kartką —
    żółta, Bez kartki / Bez czerwonej — zielona.
  * Rekordy (572 mecze od 1980, 2027-01-01): Z kartką 18 (08.09.2021 – 04.12.2022, 41:38), Teraz 7 (13. miejsce); Bez
    kartki 13 (1988–1989); Bez czerwonej 107 (1985–1993, przerwał R. Szewczyk 58′), Teraz 65 od 19.06.2021 — 2. miejsce.
- **Drużynowe → Skład** (`tab=squad`; tabela 9 punktów zaakceptowana 2027-01-02; skład meczu —
  `lib/public/streaks/squad.ts`, zbiory `players-poland` + `player-clubs-poland` + `player-birthplaces` doczytywane po
  wejściu w zakładkę, panel „Wczytywanie składów meczów…”). Decyzje użytkownika: liczy się zawodnik, który **zagrał**
  (także z ławki; sama kadra meczowa nie), i **klub z dnia meczu** (kraj klubu też z dnia meczu — `clubCountryOn`,
  Pogoń Lwów 1921 = klub polski); debiut = pierwszy mecz zawodnika na boisku; występ bez klubu nie liczy się do żadnego
  klubu i nie przerywa serii „tylko …”. Pokaż (tylko w Składzie; Z rywalami / Na stadionach tu nie ma — przy zmianie
  zakładki widok spoza zakładki → Wszystkie): **Wszystkie · Kluby · Kraje klubów · Miasta urodzenia**
  (`view=clubs / countries / births`).
  * Wszystkie — belka „Seria”: Z debiutantem · Bez debiutanta · Z polskim klubem · Z zagranicznym klubem · Tylko polskie
    · Tylko zagraniczne (krótkie nazwy — decyzja użytkownika 2027-01-02, żeby belka „Na wykresie” z formami mieściła się
    w jednym rzędzie na 1280 px; dymki i legenda paska formy — pełne „Tylko polskie kluby”; `kind` = `debut` / `noDebut` / `polishClub` / `foreignClub` / `onlyPolish` /
    `onlyForeign`, `squadHit`; na start Z debiutantem). Z polskim klubem powtarza wiersz Polska w Krajach klubów — za
    zgodą użytkownika („możesz zdublować”). Kolumny: # · Okres · Mecze · Z-R-P · trzecia kolumna — **Debiutanci** (Z
    debiutantem; dymek — kto), **Zawodnicy** (Bez debiutanta — różni zawodnicy w serii; debiutantów tam zawsze 0),
    **Kluby** (przy rodzajach klubowych: występy z klubów polskich : zagranicznych, dymek — bez klubu) · Trener ·
    Przerwał — mecz (rywal i wynik) albo przy Bez debiutanta / Tylko … — zawodnik, który przerwał (debiutant, zawodnik
    z klubu drugiego rodzaju; flaga kraju klubu, „+N”, dymek — klub z dnia meczu i mecz; `squadBreakers`). Rozwinięcie —
    w komórce debiutanci meczu albo bilans polskie : zagraniczne (dymek — zawodnicy z klubami). Teraz — jak w Wynikach
    („141 meczów z zawodnikiem z zagranicznego klubu · od 05.03.2014 · trwa · 1. miejsce”). Pasek formy: debiutanci —
    z debiutantem (zielony) / bez (szary); kluby — tylko polskie (`--kv-chart-league-pol`) · polskie i zagraniczne
    (szary) · tylko zagraniczne (`--kv-chart-league-ger`); oś czasu w tych kolorach. Wyszukiwarka — też zawodnik, który
    zagrał w meczu serii albo ją przerwał.
  * Kluby / Kraje klubów / Miasta urodzenia — wiersz = klub / kraj klubu / miasto urodzenia, seria = kolejne mecze
    **całego ciągu**, w których zagrał jego zawodnik (`presenceGroups`; mecz bez niego przerywa — inaczej niż Z rywalami,
    gdzie ciąg to mecze z rywalem). Kolumny jak w Z rywalami: Rekord · Okres · Teraz · Mecze (z jego zawodnikiem); belka
    „Seria” z jednym rodzajem (`club` / `clubCountry` / `birthCity` — Z zawodnikiem klubu · Z klubem z kraju · Z urodzonym
    w mieście), przy Klubach i Miastach przełączniki **Polskie · Zagraniczne** (`loc=pl / foreign`: klub polski /
    zagraniczny z dnia meczu; urodzony w Polsce / za granicą — `isBornInPoland`, jak karta Miasta). Nazwa klubu obecna
    (dawne w dymku), w rozwinięciu zawodnicy grupy w meczu (pierwszy, „+N”, dymek — z klubem z dnia meczu); rozwinięcie
    kończy odnośnik: klub → karta Kluby z wyszukanym klubem (`/clubs?q=`; strona klubu — później), miasto → Miasta →
    Urodzeni (`/cities?tab=births&q=`); kraj — bez odnośnika. Ramka: Mecze · Kluby / Kraje / Miasta (z serią) · Rekord.
  * Rekordy (573 mecze, 2027-01-02): Z debiutantem 8 (1987–88), Teraz 2; Bez debiutanta 12 (2022–23); Z polskim klubem
    426 (1921–2013; luka w danych), Teraz 9; Z zagranicznym klubem 141 od 05.03.2014 (trwa); Tylko polskie kluby 9
    (1980–81, bez luki); Tylko zagraniczne kluby 3 ×2 (2024, 2024–25). Kluby: Górnik Zabrze 76 (1984–90), Widzew 48,
    Napoli 47, Legia 45; Kraje: Włochy 131 (trwa), Anglia 97; Miasta: Warszawa 45, Słupsk 41, Poznań 38.
