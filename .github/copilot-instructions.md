# Konwencje projektu kadra-epikon

Te zasady obowiązują przy każdej zmianie w warstwie danych i akcjach admina.
Naruszenie powoduje, że publiczne widoki "starzeją się" i wymagają ręcznego F5.

## 1) Każda publiczna funkcja danych w `lib/db/*` musi:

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
- Wywołać `invalidatePublicCacheVersion()` z `lib/db/publicCache.ts` —
  eliminuje 1s okno staleness w pamięci procesu (lokalny cache wersji).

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
      `invalidatePublicCacheVersion()`.

## Roadmapa optymalizacji (orientacyjnie, zaktualizować po każdym etapie)

- Etap 0 + 1: cache invalidation pełny + bazowe indeksy — DONE w migracji 034 i 035.
- Etap 2: pomocnicze kolumny w `tbl_Matches` aktualizowane triggerem.
- Etap 3: RPC w bazie zamiast klejenia zapytań w TS, filtry w URL.
- Etap 4: tabele agregacyjne — dopiero po zamrożeniu modelu i filtrów.
- Etap 5: granularny cache (wersje per domena) — gdy ruch realnie wzrośnie.
- Na bieżąco (przy dopisywaniu meczów): pilnować rozmiaru paczki `get_public_players_payload`.
  Każda z 4 części cache (`lib/db/playersPayload.ts`) musi mieścić się w limicie 2 MB na wpis
  `unstable_cache` — po przekroczeniu cache przestaje działać i każde wejście odpytuje bazę.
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
- Wzorzec referencyjny: `components/matches/PublicMatchesListView.tsx`.

## 8) Wydajność produkcji (Vercel)

- Funkcje Vercela w regionie `dub1` (`vercel.json`) — baza Supabase jest w `eu-west-1` (Irlandia).
  Nie zmieniać regionu bez przeniesienia bazy.
- `SmartPrefetchLink` domyślnie NIE robi prefetchu z widoku (`prefetch={false}`), tylko na hover/focus/touch.
  Prefetch z widoku na listach generował dziesiątki renderów stron w tle.
  Wyjątek: główne menu publiczne (`PublicTopMenu`) ma `prefetch` z widoku.
- Dane `/players` są trzymane w pamięci karty (`lib/players/playersDataClient.ts`) i pobierane z wyprzedzeniem
  (hover na „Piłkarze” + wolna chwila po wejściu na stronę), żeby przejście na listę było natychmiastowe.
- Duże dane publiczne (np. `/players`) nie są wbudowywane w HTML: strona przekazuje adres API z wersją
  public cache (`/api/public/players-payload?v=<getPublicCacheVersion()>`), a API zwraca je z
  długim `s-maxage` tylko dla aktualnej wersji (nowa wersja = nowy adres = świeże dane).
