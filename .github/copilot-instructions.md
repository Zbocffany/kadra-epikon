# Konwencje projektu kadra-epikon

Te zasady obowiÄ…zujÄ… przy kaĹĽdej zmianie w warstwie danych i akcjach admina.
Naruszenie powoduje, ĹĽe publiczne widoki "starzejÄ… siÄ™" i wymagajÄ… rÄ™cznego F5.

## 1) KaĹĽda publiczna funkcja danych w `lib/db/*` musi:

- PobraÄ‡ klucz przez `getPublicCacheKey('public-<domena>', ...optionalParts)`
  z `lib/db/publicCache.ts`.
- ByÄ‡ opakowana w `unstable_cache(fn, key, { revalidate: 3600, tags: [...] })`.
- MieÄ‡ tag bazowy `public-<domena>` (np. `public-people`, `public-matches`,
  `public-clubs`) i opcjonalne tagi szczegĂłĹ‚owe `public-<domena>:<id>`.

Wzorzec referencyjny: funkcja `getPublicPeople()` w `lib/db/people.ts`.

## 2) KaĹĽda admin action po mutacji musi:

- WywoĹ‚aÄ‡ `revalidateTag('public-<domena>', 'max')` â€” w Next 16 drugi
  argument (`CacheLife` profile) jest WYMAGANY przez sygnaturÄ™ typu.
  Standardowy profil dla danych admina = `'max'`.
- WywoĹ‚aÄ‡ `revalidatePath(...)` dla swoich admin URL i powiÄ…zanych publicznych URL.
- WywoĹ‚aÄ‡ `invalidatePublicCacheVersion()` z `lib/db/publicCache.ts` â€”
  eliminuje 1s okno staleness w pamiÄ™ci procesu (lokalny cache wersji).

## 3) KaĹĽda nowa tabela domenowa = trigger `bump_public_cache_version`
   w tej samej migracji, co `CREATE TABLE`. Wzorzec:

```sql
DROP TRIGGER IF EXISTS "trg_public_cache_version_<table>" ON "tbl_<Table>";
CREATE TRIGGER "trg_public_cache_version_<table>"
AFTER INSERT OR UPDATE OR DELETE ON "tbl_<Table>"
FOR EACH STATEMENT
EXECUTE FUNCTION public.bump_public_cache_version();
```

## 4) Indeksy tworzone razem z funkcjami zapytaĹ„

KaĹĽda kolumna uĹĽywana w `where`/`join`/`order by` na zapytaniu publicznym
dostaje indeks w tej samej migracji co nowa funkcja danych.
Konwencja nazw: `idx_<table>_<col1>_<col2>`.

## 5) Filtry frontendowe = query string (URL)

Nowe filtry wystawiaÄ‡ jako parametry query (`?coachMode=rivals&competition=...`).
Zysk: cache dziaĹ‚a per kombinacja, Wstecz/NaprzĂłd dziaĹ‚a, mobilka dostaje to samo API.

## 6) `dynamic = 'force-dynamic'` tylko w adminie

Publiczne strony uĹĽywajÄ… zwykĹ‚ego SSR z cache po stronie `lib/db/*`.

## Checklista przy dodawaniu nowej publicznej funkcji danych

- [ ] Funkcja w `lib/db/<domena>.ts` opakowana w `unstable_cache` +
      `getPublicCacheKey` + tag.
- [ ] Indeksy na kolumnach uĹĽywanych w nowym zapytaniu (migracja w `db/migrations/`).
- [ ] JeĹ›li funkcja czyta z nowej tabeli â†’ trigger `bump_public_cache_version`.
- [ ] Filtry frontendowe = query string.
- [ ] PowiÄ…zane admin actions wywoĹ‚ujÄ… `revalidateTag` + `revalidatePath` +
      `invalidatePublicCacheVersion()`.

## Roadmapa optymalizacji (orientacyjnie, zaktualizowaÄ‡ po kaĹĽdym etapie)

- Etap 0 + 1: cache invalidation peĹ‚ny + bazowe indeksy â€” DONE w migracji 034 i 035.
- Etap 2: pomocnicze kolumny w `tbl_Matches` aktualizowane triggerem.
- Etap 3: RPC w bazie zamiast klejenia zapytaĹ„ w TS, filtry w URL.
- Etap 4: tabele agregacyjne â€” dopiero po zamroĹĽeniu modelu i filtrĂłw.
- Etap 5: granularny cache (wersje per domena) â€” gdy ruch realnie wzroĹ›nie.

## 7) Nowy wyglÄ…d publicznych kart (â€žKadra V2â€ť)

- Paleta i klasy: sekcja `KADRA V2` na koĹ„cu `app/globals.css` (tokeny `--kv-*`,
  wariant jasny pod `html.theme-light .kadra-v2`).
- Root karty: klasa `kadra-v2` (tĹ‚o stadionu `public/backgrounds/stadium-poland.jpg`),
  elementy: `kv-panel`, `kv-stats-box`, `kv-tab(--active)`, `kv-side-item(--special/--active)`,
  `kv-bar` (belka roku, czerwony akcent z lewej), `kv-row` (wiersz meczu, ciemniejszy), `kv-chip`, `kv-chevron`.
- Kolory: tĹ‚o #0a1119, belka #1f2934â†’#18212b, akcent #e5202e, wiersz #0f171f,
  zielony aktywny #23a85câ†’#168044 (jasny #4ade80), Z #3ddc5f / R #e8edf2 / P #f2414b.
- W kartach V2 nie uĹĽywaÄ‡ `bg/text/border-neutral-*` ani `text-white`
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
