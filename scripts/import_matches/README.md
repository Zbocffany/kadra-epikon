# Stage 1: Import listy meczow Polski

## Lata 1921–2000 z polskiej Wikipedii (od 2026-11-30)

Skrypt `stage1_poland_matches_plwiki.py` nie zapisuje do bazy. Czyta obraz bazy pobrany tylko do odczytu
i tworzy plik SQL, ktory wkleja sie w Supabase (SQL Editor). Opis zasad (mecze „N” pomijane, „NF” jako
towarzyskie, etapy finalow wg daty) jest na poczatku skryptu.

```powershell
# 1. obraz bazy (tylko odczyt)
supabase db query --remote --read-only -f scripts/import_matches/plwiki_snapshot.sql -o json > scripts/import_matches/output/plwiki_snapshot.json
# 2. proba: lista brakujacych miast / druzyn / etapow -> output/plwiki_<od>_<do>_review.csv
python scripts/import_matches/stage1_poland_matches_plwiki.py --from-year 1981 --to-year 1990
# 3. po uzupelnieniu brakow (i odswiezeniu obrazu): plik SQL -> output/plwiki_<od>_<do>_import.sql
python scripts/import_matches/stage1_poland_matches_plwiki.py --from-year 1981 --to-year 1990 --sql
```

Inne nazwy miast niz na Wikipedii: `CITY_ALIASES` w skrypcie (np. „La Coruna” -> „A Coruna”, „Kolkata” -> „Kalkuta”).
Miasto jest przyjmowane tylko wtedy, gdy w dniu meczu lezalo w oczekiwanym kraju (okresy z `tbl_City_Country_Periods`,
bez okresow — obecny kraj miasta); jedyne miasto o tej nazwie w innym kraju idzie do review (od 2026-12-19).
Nieznany skrot rozgrywek w uwagach tez idzie do review, zamiast stac sie meczem towarzyskim.
„IO” / „eIO” (turniej olimpijski / eliminacje, tylko mecze „NF”) -> rozgrywki „Igrzyska Olimpijskie”, etapy turnieju wg daty
w `FINALS_LEVELS` (od 2026-12-19; na stronie bez wlasnych statystyk — `.github/copilot-instructions.md`, sekcja 23).
Etapy finalow MS / ME: `FINALS_LEVELS` (data -> nazwa etapu); finaly bez wpisu trafiaja do review.
Zrobione: 1991–2000 (2026-10-24), 1981–1990 (2026-11-30), 1971–1980 (2026-12-19, 126 meczow, w tym 12 IO).
Uwaga: pl.wikipedia ma pojedyncze bledne daty (np. Polska – Izrael 1998: 05.08 zamiast 18.08, Kostaryka – Polska 1989:
08.02 zamiast 07.02); przy watpliwosciach porownac z RSSSF (rsssf.org/tablesp/pol-intres-new.html).

## Starszy pipeline (angielska Wikipedia, zapis przez REST — nie uzywac do zapisu w produkcji)

Szybki playbook procesu (wersja operacyjna):

- `scripts/import_matches/PROCEDURA_IMPORTU_MECZOW_POLSKI_BEZ_STADIONOW.md`
- `scripts/import_matches/PROCEDURA_IMPORTU_OSOB_Z_LINKU_MECZU_FLASHSCORE.md`

Ten katalog zawiera pierwszy etap importu danych meczowych:

- pobranie surowej listy meczow Polski z Wikipedii,
- normalizacje do formatu zgodnego z `tbl_Matches`,
- wydzielenie rekordow do review,
- opcjonalny import do Supabase bez eventow i bez skladow.

## Zakres etapu 1

Importer zapisuje tylko szkielet meczu:

- data meczu,
- godzina, jesli jest dostepna,
- gospodarz i gosc,
- rozgrywki,
- poziom rozgrywek, jesli da sie ustalic,
- status meczu,
- result type,
- surowe dane lokalizacyjne,
- opcjonalnie `match_city_id` / `match_stadium_id`, jesli uda sie je zmapowac w przyszlosci.

Nie tworzy:

- `tbl_Match_Events`,
- `tbl_Match_Participants`,
- ludzi,
- nowych encji przy niepewnym mapowaniu.

## Wymagane env

Skrypt korzysta z tych samych zmiennych co aplikacja serwerowa:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

Najprosciej uruchamiac go w srodowisku, w ktorym masz juz skonfigurowane `.env.local`.

## Instalacja zaleznosci

Rekomendowane w osobnym virtualenv:

```powershell
cd C:\Vasco\Life\Kadra\kadra-epikon
python -m venv .venv
.venv\Scripts\activate
pip install -r scripts\import_matches\requirements.txt
```

## Typowy przebieg

Dry run dla XXI wieku:

```powershell
python scripts\import_matches\stage1_poland_matches.py run --from-year 2000 --dry-run
```

Sam fetch:

```powershell
python scripts\import_matches\stage1_poland_matches.py fetch --from-year 2000
```

Sama normalizacja:

```powershell
python scripts\import_matches\stage1_poland_matches.py normalize
```

Import do bazy na podstawie wygenerowanego `ready_to_import.csv`:

```powershell
python scripts\import_matches\stage1_poland_matches.py import --apply
```

## Pliki wyjsciowe

Wszystkie artefakty trafiaja do `scripts/import_matches/output/`:

- `raw_matches.json`
- `normalized_matches.csv`
- `review_needed.csv`
- `ready_to_import.csv`
- `import_report.json`

## Statusy po imporcie

- mecze zakonczone: `editorial_status = PARTIAL`
- mecze zaplanowane: `editorial_status = DRAFT`

To celowe: eventy i sklady beda uzupelniane w kolejnych etapach.

## Etap 2: sklady Flashscore (non-Poland)

Do ekstrakcji skladow (XI, rezerwowi, zmiany) z FSDS:

```powershell
python scripts\import_matches\stage2_flashscore_lineups.py --event-id 6uCu1S0k
```

Parametry opcjonalne:

- `--project-id` (domyslnie `3`)
- `--query-hash` (domyslnie `dlie2`)
- `--endpoint` (domyslnie `https://3.ds.lsapp.eu/pq_graphql`)

Artefakty trafiaja do `scripts/import_matches/output/`:

- `flashscore_lineups_<event_id>_raw.json`
- `flashscore_lineups_<event_id>_all_players.csv`
- `flashscore_lineups_<event_id>_non_poland_players.csv`
- `flashscore_lineups_<event_id>_summary.json`

## Ograniczenia wersji 1

- parser jest przygotowany pod strony wynikow Polski na Wikipedii z `Football_box_collapsible`,
- lokalizacja jest pobierana jako dane surowe, ale nie jest jeszcze automatycznie mapowana do encji,
- niepewne druzyny, rozgrywki i duplikaty trafiaja do review zamiast do automatycznego importu.