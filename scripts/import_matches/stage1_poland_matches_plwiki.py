"""Stage 1 (PL Wikipedia): import official Poland matches 1921–2000 into tbl_Matches.

Source: pl.wikipedia "Lista meczów reprezentacji Polski w piłce nożnej mężczyzn (1921–2000)".
Rules:
- rows whose Lp. starts with "N" (unofficial per PZPN) are skipped; "NF" rows (not recognised by FIFA, official per
  PZPN) are imported as friendlies,
- no new cities/teams/competitions/levels are created; unresolved rows go to review,
- scores are NOT written: tbl_Matches goal columns are derived from tbl_Match_Events by trigger,
- World Cup / Euro finals get the stage (level) from FINALS_LEVELS by date; a finals match without it goes to review,
- an unknown competition code at the start of the notes goes to review instead of silently becoming a friendly (user
  decision 2026-12-19, before the 1971–1980 import),
- "IO" / "eIO" (Olympic tournament / qualifiers, official per PZPN only when "NF") -> competition "Igrzyska Olimpijskie":
  counted as competitive, but with no statistics of its own on the site (user decision 2026-12-19; docs: section
  „Igrzyska Olimpijskie” in .github/copilot-instructions.md); tournament stages by date in FINALS_LEVELS,
- a numbered match abandoned / re-scored by a ruling ("przerwany", "zweryfikowany") goes to review unless it is listed
  in REVIEWED_MATCHES (since 2026-12-19); real walkovers have no number ("–") and are imported as WALKOVER,
- a city is accepted only when it lay in the expected country on the match date (tbl_City_Country_Periods, or the
  current country of a city without periods); a lone city of that name in another country goes to review (since
  2026-12-19: before, a lone "Mendoza" in the USA would have been taken for Mendoza in Argentina).

The script never writes to the database (since 2026-11-30). It reads a read-only snapshot and writes an SQL file
that the user runs in Supabase:

  1. snapshot (read-only):
       supabase db query --remote --read-only -f scripts/import_matches/plwiki_snapshot.sql -o json > scripts/import_matches/output/plwiki_snapshot.json
  2. dry run (review of missing cities / teams / levels):
       python scripts/import_matches/stage1_poland_matches_plwiki.py --from-year 1981 --to-year 1990
  3. SQL for the user (only when review is empty):
       python scripts/import_matches/stage1_poland_matches_plwiki.py --from-year 1981 --to-year 1990 --sql
     -> scripts/import_matches/output/plwiki_<from>_<to>_import.sql

Optional: --html <file> uses a saved copy of the Wikipedia page instead of downloading it.
"""

import argparse
import csv
import datetime as dt
import json
import re
import sys
import unicodedata
import uuid
from pathlib import Path
from typing import Any

import requests
from bs4 import BeautifulSoup, Tag

BASE_DIR = Path(__file__).resolve().parent
OUTPUT_DIR = BASE_DIR / 'output'
DEFAULT_SNAPSHOT = OUTPUT_DIR / 'plwiki_snapshot.json'

SOURCE_URL = 'https://pl.wikipedia.org/wiki/Lista_mecz%C3%B3w_reprezentacji_Polski_w_pi%C5%82ce_no%C5%BCnej_m%C4%99%C5%BCczyzn_(1921%E2%80%932000)'
# Generic client name — no project name / address in requests to outside services.
HEADERS = {'User-Agent': 'Mozilla/5.0 (compatible; research-script/1.0)'}

# Wikipedia team label -> tbl_Countries.name (only where they differ).
TEAM_ALIASES: dict[str, str] = {
    'Stany Zjednoczone': 'USA',
}

# Wikipedia city label -> tbl_Cities.city_name (only where they differ); several names when the label means different
# cities (the country on the match date picks one). The Wikipedia label itself is looked up too.
CITY_ALIASES: dict[str, str | tuple[str, ...]] = {
    'Pietarsaari': 'Jakobstad',
    'Derynia': 'Derinia',
    'La Coruna': 'A Coruna',
    'Kolkata': 'Kalkuta',
    'Reykjavik': 'Rejkiawik',
    'Borovo Naselje': 'Vukovar',
    'Santa Cruz': ('Santa Cruz de la Sierra', 'Santa Cruz de Tenerife'),
}

COMPETITION_CODES: dict[str, tuple[str, str | None]] = {
    'eMŚ': ('Mistrzostwa Świata', 'Eliminacje'),
    'eME': ('Mistrzostwa Europy', 'Eliminacje'),
    'MŚ': ('Mistrzostwa Świata', None),
    'ME': ('Mistrzostwa Europy', None),
    'eIO': ('Igrzyska Olimpijskie', 'Eliminacje'),
    'IO': ('Igrzyska Olimpijskie', None),
}
NON_COMPETITION_CODES = {'NF', 'OF'}
# A token in the notes that looks like a competition code (short, upper-case, optional lower-case prefix such as "e" =
# qualifiers): "IO", "eIO", "MŚ". Scorer names contain spaces / lower-case letters, so they never match.
CODE_LIKE = re.compile(r'^[a-z]?[A-ZĄĆĘŁŃÓŚŹŻ]{2,5}$')

# Matches checked by hand that would otherwise go to review: date -> why the row is imported as it is.
REVIEWED_MATCHES: dict[str, str] = {
    # Malta – Polska (eMŚ): przerwany w 78. min przy 0:2, zweryfikowany jako 0:2 wo.; na liście PZPN z numerem (Lp. 363),
    # więc mecz rozegrany (REGULAR_TIME, wynik 0:2 z goli Smolarka i Lipki), nie walkower.
    '1980-12-07': 'rozegrany, wynik z boiska = wynik weryfikacji 0:2',
}
RULING_NOTE = re.compile(r'przerwan|zweryfikow', re.IGNORECASE)

# Stage of World Cup / Euro / Olympic tournament matches (tbl_Match_Levels.name) by match date.
FINALS_LEVELS: dict[str, str] = {
    # IO 1972 (Monachium); 28.08 Kolumbia am. — „N”, pominięty
    '1972-08-30': 'Faza grupowa',
    '1972-09-01': 'Faza grupowa',
    '1972-09-03': '2. faza grupowa',
    '1972-09-05': '2. faza grupowa',
    '1972-09-08': '2. faza grupowa',
    '1972-09-10': 'Finał',
    # MŚ 1974 (RFN)
    '1974-06-15': 'Faza grupowa',
    '1974-06-19': 'Faza grupowa',
    '1974-06-23': 'Faza grupowa',
    '1974-06-26': '2. faza grupowa',
    '1974-06-30': '2. faza grupowa',
    '1974-07-03': '2. faza grupowa',
    '1974-07-06': 'Mecz o 3. miejsce',
    # IO 1976 (Montreal); 27.07 półfinał z Brazylią am. — „N”, pominięty
    '1976-07-18': 'Faza grupowa',
    '1976-07-22': 'Faza grupowa',
    '1976-07-25': 'Ćwierćfinał',
    '1976-07-31': 'Finał',
    # MŚ 1978 (Argentyna)
    '1978-06-01': 'Faza grupowa',
    '1978-06-06': 'Faza grupowa',
    '1978-06-10': 'Faza grupowa',
    '1978-06-14': '2. faza grupowa',
    '1978-06-18': '2. faza grupowa',
    '1978-06-21': '2. faza grupowa',
    # MŚ 1982 (Hiszpania)
    '1982-06-14': 'Faza grupowa',
    '1982-06-19': 'Faza grupowa',
    '1982-06-22': 'Faza grupowa',
    '1982-06-28': '2. faza grupowa',
    '1982-07-04': '2. faza grupowa',
    '1982-07-08': 'Półfinał',
    '1982-07-10': 'Mecz o 3. miejsce',
    # MŚ 1986 (Meksyk)
    '1986-06-02': 'Faza grupowa',
    '1986-06-07': 'Faza grupowa',
    '1986-06-11': 'Faza grupowa',
    '1986-06-16': '1/8 finału',
}


def canonicalize(value: str) -> str:
    text = unicodedata.normalize('NFKD', value or '')
    text = ''.join(ch for ch in text if not unicodedata.combining(ch))
    text = text.replace('ł', 'l').replace('Ł', 'L').lower()
    return re.sub(r'\s+', ' ', re.sub(r'[^a-z0-9 ]+', ' ', text)).strip()


def cell_text(cell: Tag) -> str:
    for sup in cell.find_all('sup'):
        sup.decompose()
    return re.sub(r'\s+', ' ', cell.get_text(' ', strip=True)).strip()


def load_snapshot(path: Path) -> dict[str, Any]:
    raw = json.loads(path.read_text(encoding='utf-8'))
    # `supabase db query -o json` wraps rows: {"boundary": ..., "rows": [{"snapshot": "<json>"}]}
    if isinstance(raw, dict) and 'rows' in raw:
        raw = raw['rows'][0]['snapshot']
    return json.loads(raw) if isinstance(raw, str) else raw


def fetch_rows(from_year: int, to_year: int, html_path: Path | None) -> list[dict[str, Any]]:
    html = html_path.read_text(encoding='utf-8') if html_path else requests.get(SOURCE_URL, headers=HEADERS, timeout=60).text
    soup = BeautifulSoup(html, 'lxml')
    out: list[dict[str, Any]] = []

    for table in soup.select('table.wikitable'):
        year: int | None = None
        for tr in table.find_all('tr'):
            cells = tr.find_all(['td', 'th'])
            if len(cells) == 1:
                match = re.search(r'\b(19\d{2}|20\d{2})\b', cell_text(cells[0]))
                if match:
                    year = int(match.group(1))
                continue
            if len(cells) < 7 or year is None or not (from_year <= year <= to_year):
                continue

            texts = [cell_text(c) for c in cells]
            lp = texts[0]
            if lp == 'Lp.':
                continue
            out.append({
                'lp': lp,
                'year': year,
                'date_raw': texts[1],
                'place_raw': texts[2],
                'home_raw': texts[3],
                'away_raw': texts[5],
                'score_raw': texts[6],
                'notes_raw': texts[7] if len(texts) > 7 else '',
            })
    return out


def parse_place(place_raw: str) -> tuple[str, str | None, bool]:
    neutral = place_raw.startswith('*')
    text = place_raw.lstrip('*').strip()
    country = None
    match = re.match(r'^(.*?)\s*\(([^)]+)\)\s*$', text)
    if match:
        text, country = match.group(1).strip(), match.group(2).strip()
    return text, country, neutral


def parse_competition(notes_raw: str) -> tuple[str, str | None, list[str], list[str]]:
    """Competition, level, known codes and unknown code-like tokens (the last ones send the row to review)."""
    tokens = [token.strip() for token in notes_raw.split(',')]
    codes: list[str] = []
    unknown: list[str] = []
    for token in tokens:
        if token in COMPETITION_CODES or token in NON_COMPETITION_CODES:
            codes.append(token)
        elif CODE_LIKE.match(token):
            unknown.append(token)
        else:
            break
    for code in codes:
        if code in COMPETITION_CODES:
            name, level = COMPETITION_CODES[code]
            return name, level, codes, unknown
    return 'Towarzyski', None, codes, unknown


def parse_result_type(score_raw: str, notes_raw: str) -> str:
    # Penalty info sometimes sits in the notes column instead of the score (e.g. "k. 5:4").
    lowered = f'{score_raw} {notes_raw}'.lower()
    has_pens = bool(re.search(r'\bk\.', lowered))
    has_et = 'pd' in lowered or 'dogr' in lowered
    if 'walk' in lowered or 'v.o' in lowered or 'vo' == lowered.strip():
        return 'WALKOVER'
    if has_et and has_pens:
        return 'EXTRA_TIME_AND_PENALTIES'
    if has_pens:
        return 'PENALTIES'
    if has_et:
        return 'EXTRA_TIME'
    return 'REGULAR_TIME'


def build_snapshot(data: dict[str, Any]) -> dict[str, Any]:
    countries = data.get('countries') or []
    teams = data.get('teams') or []
    cities = data.get('cities') or []
    competitions = data.get('competitions') or []
    levels = data.get('levels') or []
    matches = data.get('matches') or []
    city_periods: dict[str, list[dict[str, Any]]] = {}
    for period in data.get('city_periods') or []:
        city_periods.setdefault(period['city_id'], []).append(period)

    country_by_canon = {canonicalize(c['name']): c for c in countries if c.get('name')}
    team_by_country = {t['country_id']: t for t in teams if t.get('club_id') is None and t.get('country_id')}
    cities_by_canon: dict[str, list[dict[str, Any]]] = {}
    for city in cities:
        if city.get('city_name'):
            cities_by_canon.setdefault(canonicalize(city['city_name']), []).append(city)

    return {
        'country_by_canon': country_by_canon,
        'team_by_country': team_by_country,
        'cities_by_canon': cities_by_canon,
        'city_periods': city_periods,
        'has_city_periods': 'city_periods' in data,
        'competition_by_name': {c['name']: c['id'] for c in competitions},
        'level_by_name': {l['name']: l['id'] for l in levels},
        'existing': {(m['match_date'], m['home_team_id'], m['away_team_id']): m['id'] for m in matches},
        'counts': {'countries': len(countries), 'cities': len(cities), 'matches': len(matches)},
    }


def resolve_team(raw: str, snap: dict[str, Any]) -> tuple[str | None, str | None]:
    name = TEAM_ALIASES.get(raw, raw)
    country = snap['country_by_canon'].get(canonicalize(name))
    if not country:
        return None, None
    team = snap['team_by_country'].get(country['id'])
    return (team['id'] if team else None), country['id']


def city_country_on(city: dict[str, Any], match_date: str | None, snap: dict[str, Any]) -> str | None:
    """Country the city lay in on the match date: its dated period, otherwise its current country."""
    if match_date:
        for period in snap['city_periods'].get(city['id'], []):
            if (period.get('valid_from') or '0000') <= match_date <= (period.get('valid_to') or '9999'):
                return period['country_id']
    return city.get('current_country_id')


def resolve_city(city_raw: str, expected_country_id: str | None, match_date: str | None,
                 snap: dict[str, Any]) -> tuple[str | None, str]:
    alias = CITY_ALIASES.get(city_raw, ())
    names = [city_raw, *((alias,) if isinstance(alias, str) else alias)]
    candidates = list({c['id']: c for name in names for c in snap['cities_by_canon'].get(canonicalize(name), [])}.values())
    if not candidates:
        return None, 'BRAK_W_BAZIE'
    if not expected_country_id:
        if len(candidates) == 1:
            return candidates[0]['id'], 'OK'
        return None, f'NIEJEDNOZNACZNE({len(candidates)})'
    same_country = [c for c in candidates if city_country_on(c, match_date, snap) == expected_country_id]
    if len(same_country) == 1:
        return same_country[0]['id'], 'OK'
    if not same_country:
        return None, f'W_INNYM_KRAJU({len(candidates)})'
    return None, f'NIEJEDNOZNACZNE({len(same_country)})'


def normalize(rows: list[dict[str, Any]], snap: dict[str, Any]) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]]]:
    ready, review, skipped = [], [], []
    for row in rows:
        if row['lp'].upper().startswith('N'):
            skipped.append(row)
            continue

        notes: list[str] = []
        date_match = re.match(r'^(\d{1,2})\.(\d{1,2})$', row['date_raw'])
        match_date = f"{row['year']}-{int(date_match.group(2)):02d}-{int(date_match.group(1)):02d}" if date_match else None
        if not match_date:
            notes.append(f"Data: {row['date_raw']}")

        home_id, home_country = resolve_team(row['home_raw'], snap)
        away_id, away_country = resolve_team(row['away_raw'], snap)
        if not home_id:
            notes.append(f"Drużyna: {row['home_raw']}")
        if not away_id:
            notes.append(f"Drużyna: {row['away_raw']}")

        comp_name, level_name, codes, unknown_codes = parse_competition(row['notes_raw'])
        if unknown_codes:
            notes.append(f"Rozgrywki: nieznany skrót {', '.join(unknown_codes)}")
        competition_id = snap['competition_by_name'].get(comp_name)
        if comp_name != 'Towarzyski' and level_name is None:
            # Finals: stage by date (FINALS_LEVELS).
            level_name = FINALS_LEVELS.get(match_date or '')
            if not level_name:
                notes.append('Poziom: brak etapu finałów w FINALS_LEVELS')
        level_id = snap['level_by_name'].get(level_name) if level_name else None
        if not competition_id:
            notes.append(f'Rozgrywki: {comp_name}')
        if level_name and not level_id:
            notes.append(f'Poziom: {level_name}')

        city_raw, venue_country_raw, neutral = parse_place(row['place_raw'])
        expected_country = None
        venue_country = snap['country_by_canon'].get(canonicalize(venue_country_raw)) if venue_country_raw else None
        if venue_country:
            expected_country = venue_country['id']
        elif not neutral:
            # No country in brackets, or a place detail such as "Borovo Naselje (Vukovar)": the host's country.
            expected_country = home_country
        elif venue_country_raw:
            notes.append(f'Kraj miejsca: {venue_country_raw}')
        city_id, city_status = resolve_city(city_raw, expected_country, match_date, snap)

        result_type = parse_result_type(row['score_raw'], row['notes_raw'])
        if RULING_NOTE.search(row['notes_raw']) and result_type != 'WALKOVER' and match_date not in REVIEWED_MATCHES:
            notes.append('Mecz przerwany / zweryfikowany — sprawdzić ręcznie (REVIEWED_MATCHES)')
        if city_status != 'OK' and result_type != 'WALKOVER':
            notes.append(f'Miasto {city_status}: {city_raw}')

        duplicate_id = snap['existing'].get((match_date, home_id, away_id)) if match_date else None
        if duplicate_id:
            notes.append(f'Duplikat istniejącego meczu {duplicate_id}')

        record = {
            **row,
            'match_date': match_date,
            'home_team_id': home_id,
            'away_team_id': away_id,
            'competition': comp_name,
            'match_level': level_name,
            'codes': ' '.join(codes),
            'competition_id': competition_id,
            'match_level_id': level_id,
            'city_raw': city_raw,
            'venue_country_raw': venue_country_raw or '',
            'neutral': neutral,
            'match_city_id': city_id,
            'result_type': result_type,
            'review_notes': '; '.join(notes),
        }
        (review if notes else ready).append(record)
    return ready, review, skipped


def sql_literal(value: Any) -> str:
    if value is None or value == '':
        return 'NULL'
    return "'" + str(value).replace("'", "''") + "'"


def build_sql(ready: list[dict[str, Any]], from_year: int, to_year: int) -> str:
    columns = ['id', 'home_team_id', 'away_team_id', 'competition_id', 'match_level_id', 'match_date', 'match_city_id',
               'match_status', 'result_type', 'editorial_status']
    values = []
    keys = []
    for record in ready:
        row = [str(uuid.uuid4()), record['home_team_id'], record['away_team_id'], record['competition_id'],
               record['match_level_id'], record['match_date'], record['match_city_id'], 'FINISHED', record['result_type'], 'PARTIAL']
        comment = f"-- {record['lp']} {record['match_date']} {record['home_raw']} – {record['away_raw']} ({record['competition']}"
        comment += f", {record['match_level']})" if record['match_level'] else ')'
        values.append(f"  {comment}\n  ({', '.join(sql_literal(v) for v in row)})")
        keys.append(f"({sql_literal(record['match_date'])}::date, {sql_literal(record['home_team_id'])}::uuid, {sql_literal(record['away_team_id'])}::uuid)")

    lines = [
        f'-- Import meczów reprezentacji Polski {from_year}–{to_year} z pl.wikipedia (szkielety meczów, editorial_status = PARTIAL).',
        f'-- Wygenerowane {dt.date.today().isoformat()} przez scripts/import_matches/stage1_poland_matches_plwiki.py; meczów: {len(ready)}.',
        '-- Bez wyników, składów i zdarzeń (wynik liczy się z goli w zdarzeniach). Całość w jednej transakcji.',
        'BEGIN;',
        '',
        '-- Zabezpieczenie przed ponownym wykonaniem: przerwij, jeśli któryś z tych meczów już jest w bazie.',
        'DO $$',
        'BEGIN',
        '  IF EXISTS (',
        '    SELECT 1 FROM public."tbl_Matches" AS m',
        '    JOIN (VALUES',
        '      ' + ',\n      '.join(keys),
        '    ) AS v (match_date, home_team_id, away_team_id)',
        '      ON m.match_date = v.match_date AND m.home_team_id = v.home_team_id AND m.away_team_id = v.away_team_id',
        '  ) THEN',
        "    RAISE EXCEPTION 'Część meczów jest już w bazie — import przerwany (czy skrypt nie był już wykonany?)';",
        '  END IF;',
        'END $$;',
        '',
        f'INSERT INTO public."tbl_Matches" ({", ".join(columns)})',
        'VALUES',
        ',\n'.join(values) + ';',
        '',
        'COMMIT;',
        '',
        f"-- Kontrola: liczba meczów {from_year}–{to_year} (powinno być {len(ready)}).",
        f"SELECT count(*) AS mecze FROM public.\"tbl_Matches\" WHERE match_date BETWEEN '{from_year}-01-01' AND '{to_year}-12-31';",
        '',
    ]
    return '\n'.join(lines)


def save_csv(path: Path, rows: list[dict[str, Any]]) -> None:
    if not rows:
        path.write_text('', encoding='utf-8')
        return
    with path.open('w', encoding='utf-8-sig', newline='') as file:
        writer = csv.DictWriter(file, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)


def main() -> int:
    sys.stdout.reconfigure(encoding='utf-8')
    parser = argparse.ArgumentParser()
    parser.add_argument('--from-year', type=int, required=True)
    parser.add_argument('--to-year', type=int, required=True)
    parser.add_argument('--snapshot', type=Path, default=DEFAULT_SNAPSHOT, help='read-only snapshot (plwiki_snapshot.sql)')
    parser.add_argument('--html', type=Path, default=None, help='saved copy of the Wikipedia page')
    parser.add_argument('--sql', action='store_true', help='write the import SQL for the user (only when review is empty)')
    args = parser.parse_args()

    snap = build_snapshot(load_snapshot(args.snapshot))
    rows = fetch_rows(args.from_year, args.to_year, args.html)
    ready, review, skipped = normalize(rows, snap)

    OUTPUT_DIR.mkdir(exist_ok=True)
    tag = f'plwiki_{args.from_year}_{args.to_year}'
    save_csv(OUTPUT_DIR / f'{tag}_ready.csv', ready)
    save_csv(OUTPUT_DIR / f'{tag}_review.csv', review)
    save_csv(OUTPUT_DIR / f'{tag}_skipped_unofficial.csv', skipped)

    print(f"Baza (obraz): {snap['counts']}")
    if not snap['has_city_periods']:
        print('UWAGA: obraz bez okresów miast (stary plwiki_snapshot.sql) — kraj miasta wg obecnego kraju.')
    print(f'Wierszy w zakresie: {len(rows)} | oficjalnych: {len(ready) + len(review)} | pominięte N: {len(skipped)}')
    print(f'Gotowe: {len(ready)} | Do przejrzenia: {len(review)}')

    sql_path = None
    if args.sql:
        if review:
            print('SQL nie powstał: są wiersze do przejrzenia — najpierw je rozstrzygnij.')
            return 1
        sql_path = OUTPUT_DIR / f'{tag}_import.sql'
        sql_path.write_text(build_sql(ready, args.from_year, args.to_year), encoding='utf-8')
        print(f'SQL do wykonania w Supabase: {sql_path}')

    report = {'ready': len(ready), 'review': len(review), 'skipped_unofficial': len(skipped), 'sql': str(sql_path) if sql_path else None}
    (OUTPUT_DIR / f'{tag}_report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
