-- 108_public_city_coordinates.sql
--
-- Współrzędne miast w publicznych zbiorach danych — pod mapę miast (Miasta i stadiony → Ogólne → Wszystkie) i mapę
-- miejsc urodzenia. Kolumny z 106, wypełnienie 107 (446 miast: miasta meczów i urodzenia reprezentantów Polski).
--
-- get_public_match_catalog() (103) — format 8 w rejestrze: słownik miast [id, name, voivodeship, todayCountryIdx,
--   latitude, longitude]. Krotki meczów bez zmian.
-- get_public_player_birthplaces() (097) — format 3: miasto [id, name, voivodeship, countryName, countryFifa,
--   latitude, longitude].
-- Współrzędne zaokrąglone do 4 miejsc (ok. 10 m — dość dla mapy), jako liczba bez zer na końcu; NULL = brak.
-- Koszt: te same zapytania co 103 / 097, dwie kolumny więcej z tego samego wiersza miasta. Rozmiar: ok. 220 + 250
-- miast po kilkanaście znaków.
--
-- Bez nowych tabel i kolumn. Na końcu podbicie wersji public cache.

BEGIN;

-- Katalog meczów (103) — zmieniony tylko city_dict i słownik 'cities' (format 8).
CREATE OR REPLACE FUNCTION public.get_public_match_catalog()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH
  poland_country AS (
    SELECT COALESCE(
      (SELECT id FROM public."tbl_Countries" WHERE fifa_code = 'POL' LIMIT 1),
      (SELECT id FROM public."tbl_Countries" WHERE name ILIKE 'Polska' LIMIT 1)
    ) AS id
  ),
  matches AS (
    SELECT * FROM public.v_public_matches
  ),
  team_info AS (
    SELECT
      team.id,
      team.country_id,
      CASE
        WHEN team.country_id IS NOT NULL THEN COALESCE(country.name, '—')
        WHEN team.club_id IS NOT NULL THEN COALESCE(club.name, '—')
        ELSE '—'
      END AS name,
      CASE WHEN team.country_id IS NOT NULL THEN country.fifa_code::text END AS fifa_code
    FROM public."tbl_Teams" AS team
    LEFT JOIN public."tbl_Countries" AS country ON country.id = team.country_id
    LEFT JOIN public."tbl_Clubs" AS club ON club.id = team.club_id
    WHERE team.id IN (SELECT home_team_id FROM matches UNION SELECT away_team_id FROM matches)
  ),
  team_dict AS (
    SELECT (row_number() OVER (ORDER BY id) - 1)::int AS idx, id, country_id, name, fifa_code
    FROM team_info
  ),
  match_base AS (
    SELECT
      m.*,
      home.country_id AS home_country_id,
      away.country_id AS away_country_id,
      CASE
        WHEN home.country_id = (SELECT id FROM poland_country) THEN 1
        WHEN away.country_id = (SELECT id FROM poland_country) THEN 2
        ELSE 0
      END AS poland_side,
      venue_city.id AS venue_city_id,
      venue_country.id AS venue_country_id
    FROM matches AS m
    LEFT JOIN team_info AS home ON home.id = m.home_team_id
    LEFT JOIN team_info AS away ON away.id = m.away_team_id
    LEFT JOIN public."tbl_Stadiums" AS stadium ON stadium.id = m.match_stadium_id
    LEFT JOIN public."tbl_Cities" AS venue_city ON venue_city.id = COALESCE(stadium.stadium_city_id, m.match_city_id)
    -- Jak w 062: okres z dnia meczu, potem current_country_id, potem najnowszy okres.
    LEFT JOIN LATERAL (
      SELECT period.country_id
      FROM public."tbl_City_Country_Periods" AS period
      WHERE period.city_id = venue_city.id
        AND (period.valid_from IS NULL OR period.valid_from <= m.match_date)
        AND (period.valid_to IS NULL OR m.match_date <= period.valid_to)
      LIMIT 1
    ) AS venue_in_range ON true
    LEFT JOIN LATERAL (
      SELECT period.country_id
      FROM public."tbl_City_Country_Periods" AS period
      WHERE period.city_id = venue_city.id
      ORDER BY (period.valid_to IS NULL) DESC, period.valid_to DESC NULLS LAST, period.valid_from DESC NULLS LAST
      LIMIT 1
    ) AS venue_latest ON true
    LEFT JOIN public."tbl_Countries" AS venue_country
      ON venue_country.id = COALESCE(venue_in_range.country_id, venue_city.current_country_id, venue_latest.country_id)
  ),
  -- 070: rywal Polski (reprezentacja kraju; klub = brak kraju), następca kraju i konfederacja z dnia meczu.
  match_opponent AS (
    SELECT
      base.id AS match_id,
      opponent.country_id AS opponent_country_id,
      public.football_successor_of(opponent.country_id, base.match_date) AS opponent_successor_id,
      public.federation_of_country_on(opponent.country_id, base.match_date) AS opponent_federation_id
    FROM match_base AS base
    CROSS JOIN LATERAL (
      SELECT CASE base.poland_side WHEN 1 THEN base.away_country_id WHEN 2 THEN base.home_country_id END AS country_id
    ) AS opponent
    WHERE opponent.country_id IS NOT NULL
  ),
  country_dict AS (
    SELECT (row_number() OVER (ORDER BY country.id) - 1)::int AS idx, country.id, country.name, country.fifa_code::text AS fifa_code
    FROM public."tbl_Countries" AS country
    WHERE country.id IN (
      SELECT venue_country_id FROM match_base
      UNION SELECT opponent_country_id FROM match_opponent
      UNION SELECT opponent_successor_id FROM match_opponent
      -- 086: dzisiejszy kraj miasta meczu (mapa frekwencji w dzisiejszych granicach).
      UNION SELECT city.current_country_id FROM public."tbl_Cities" AS city WHERE city.id IN (SELECT venue_city_id FROM match_base)
    )
  ),
  federation_dict AS (
    SELECT (row_number() OVER (ORDER BY federation.short_name) - 1)::int AS idx, federation.id, federation.short_name, federation.full_name
    FROM public."tbl_Federations" AS federation
    WHERE federation.id IN (SELECT opponent_federation_id FROM match_opponent)
  ),
  city_dict AS (
    SELECT
      (row_number() OVER (ORDER BY city.id) - 1)::int AS idx,
      city.id,
      city.city_name AS name,
      city.voivodeship::text AS voivodeship,
      city.current_country_id AS today_country_id,
      round(city.latitude, 4)::float8 AS latitude,
      round(city.longitude, 4)::float8 AS longitude
    FROM public."tbl_Cities" AS city
    WHERE city.id IN (SELECT venue_city_id FROM match_base)
  ),
  stadium_dict AS (
    SELECT (row_number() OVER (ORDER BY stadium.id) - 1)::int AS idx, stadium.id, stadium.name, stadium.short_name
    FROM public."tbl_Stadiums" AS stadium
    WHERE stadium.id IN (SELECT match_stadium_id FROM match_base)
  ),
  competition_dict AS (
    SELECT (row_number() OVER (ORDER BY competition.id) - 1)::int AS idx, competition.id, competition.name
    FROM public."tbl_Competitions" AS competition
    WHERE competition.id IN (SELECT competition_id FROM match_base)
  ),
  level_dict AS (
    SELECT (row_number() OVER (ORDER BY level.id) - 1)::int AS idx, level.id, level.name
    FROM public."tbl_Match_Levels" AS level
    WHERE level.id IN (SELECT match_level_id FROM match_base)
  ),
  -- Trener (trenerzy) Polski w meczu — jak dotychczasowe polandCoachByMatch (getPersonDisplayName: pseudonim przed imieniem i nazwiskiem).
  poland_coaches AS (
    SELECT
      mp.match_id,
      string_agg(
        COALESCE(
          NULLIF(trim(person.nickname), ''),
          NULLIF(concat_ws(' ', NULLIF(trim(person.first_name), ''), NULLIF(trim(person.last_name), '')), ''),
          '—'
        ),
        ', '
        ORDER BY mp.id
      ) AS names
    FROM public."tbl_Match_Participants" AS mp
    JOIN match_base AS m ON m.id = mp.match_id
    JOIN public."tbl_People" AS person ON person.id = mp.person_id
    WHERE mp.role::text = 'COACH'
      AND mp.team_id = CASE m.poland_side WHEN 1 THEN m.home_team_id WHEN 2 THEN m.away_team_id END
    GROUP BY mp.match_id
  )
  SELECT jsonb_build_object(
    'version', (SELECT version FROM public."tbl_Public_Cache_Version" WHERE cache_key = 'global'),
    -- 069: [id, name, fifa_code] — kraje rozegrania; od 070 także kraje rywali i ich następcy.
    'countries', (SELECT COALESCE(jsonb_agg(jsonb_build_array(id, name, fifa_code) ORDER BY idx), '[]'::jsonb) FROM country_dict),
    -- 070: [short_name, full_name] — konfederacje rywali z dnia meczu.
    'federations', (SELECT COALESCE(jsonb_agg(jsonb_build_array(short_name, full_name) ORDER BY idx), '[]'::jsonb) FROM federation_dict),
    -- 086: [id, name, voivodeship, todayCountryIdx] — dzisiejsze województwo (NULL = poza Polską albo nie wpisane)
    -- i dzisiejszy kraj miasta (numer w słowniku countries; kraj w krotce meczu jest z dnia meczu, np. ZSRR).
    -- 108: + latitude, longitude (4 miejsca po przecinku, ok. 10 m; NULL = brak współrzędnych) — mapa miast.
    'cities', (
      SELECT COALESCE(jsonb_agg(jsonb_build_array(city.id, city.name, city.voivodeship, today.idx, city.latitude, city.longitude) ORDER BY city.idx), '[]'::jsonb)
      FROM city_dict AS city
      LEFT JOIN country_dict AS today ON today.id = city.today_country_id
    ),
    -- 103: [id, name, short_name, periods] — krótka nazwa (NULL = pełna) i dawne nazwy z okresami
    -- [name, short_name, valid_from, valid_to, note] od najstarszej (NULL = brak okresów); nazwę z dnia meczu wybiera klient.
    'stadiums', (
      SELECT COALESCE(jsonb_agg(jsonb_build_array(stadium.id, stadium.name, stadium.short_name, periods.list) ORDER BY stadium.idx), '[]'::jsonb)
      FROM stadium_dict AS stadium
      LEFT JOIN LATERAL (
        SELECT jsonb_agg(jsonb_build_array(p.name, p.short_name, p.valid_from, p.valid_to, p.note) ORDER BY p.valid_to) AS list
        FROM public."tbl_Stadium_Name_Periods" AS p
        WHERE p.stadium_id = stadium.id
      ) AS periods ON true
    ),
    'teams', (SELECT COALESCE(jsonb_agg(jsonb_build_array(name, fifa_code) ORDER BY idx), '[]'::jsonb) FROM team_dict),
    'competitions', (SELECT COALESCE(jsonb_agg(name ORDER BY idx), '[]'::jsonb) FROM competition_dict),
    'levels', (SELECT COALESCE(jsonb_agg(name ORDER BY idx), '[]'::jsonb) FROM level_dict),
    'matches', (
      SELECT COALESCE(
        jsonb_agg(
          jsonb_build_array(
            m.id,
            m.match_date,
            m.match_time,
            m.match_status,
            m.result_type,
            m.editorial_status,
            competition.idx,
            level.idx,
            home.idx,
            away.idx,
            m.poland_side,
            m.home_goals,
            m.away_goals,
            m.home_shootout_goals,
            m.away_shootout_goals,
            CASE
              WHEN m.walkover_winner_team_id = m.home_team_id THEN 1
              WHEN m.walkover_winner_team_id = m.away_team_id THEN 2
              ELSE 0
            END,
            city.idx,
            stadium.idx,
            venue_country.idx,
            CASE
              WHEN m.poland_side = 0 OR m.venue_country_id IS NULL THEN 0
              WHEN m.venue_country_id = (SELECT id FROM poland_country) THEN 1
              WHEN m.venue_country_id = CASE m.poland_side WHEN 1 THEN m.away_country_id ELSE m.home_country_id END THEN 2
              ELSE 3
            END,
            m.attendance,
            coaches.names,
            m.is_stats_match,
            opponent_country.idx,
            opponent_successor.idx,
            opponent_federation.idx,
            -- 098: minuta przerwania meczu (wynik z boiska zaliczony); NULL = rozegrany do końca.
            m.abandoned_minute,
            -- 101: rok edycji MŚ / ME / LN (Euro 2020 = 2020, LN 2024/25 = 2024); NULL = mecz bez edycji.
            edition.year
          )
          ORDER BY m.idx
        ),
        '[]'::jsonb
      )
      FROM match_base AS m
      LEFT JOIN competition_dict AS competition ON competition.id = m.competition_id
      LEFT JOIN level_dict AS level ON level.id = m.match_level_id
      LEFT JOIN team_dict AS home ON home.id = m.home_team_id
      LEFT JOIN team_dict AS away ON away.id = m.away_team_id
      LEFT JOIN city_dict AS city ON city.id = m.venue_city_id
      LEFT JOIN stadium_dict AS stadium ON stadium.id = m.match_stadium_id
      LEFT JOIN country_dict AS venue_country ON venue_country.id = m.venue_country_id
      LEFT JOIN poland_coaches AS coaches ON coaches.match_id = m.id
      LEFT JOIN match_opponent AS opponent ON opponent.match_id = m.id
      LEFT JOIN country_dict AS opponent_country ON opponent_country.id = opponent.opponent_country_id
      LEFT JOIN country_dict AS opponent_successor ON opponent_successor.id = opponent.opponent_successor_id
      LEFT JOIN federation_dict AS opponent_federation ON opponent_federation.id = opponent.opponent_federation_id
      -- 101: v_public_matches nie ma edition_id — edycja z wiersza meczu.
      LEFT JOIN public."tbl_Matches" AS raw ON raw.id = m.id
      LEFT JOIN public."tbl_Competition_Editions" AS edition ON edition.id = raw.edition_id
    )
  )
$$;

REVOKE ALL ON FUNCTION public.get_public_match_catalog() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_match_catalog() TO service_role;

-- Miasta urodzenia (097) — zmieniony tylko city_dict i słownik 'cities' (format 3).
CREATE OR REPLACE FUNCTION public.get_public_player_birthplaces()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH
  poland_country AS (
    SELECT id FROM public."tbl_Countries" WHERE name ILIKE 'Polska' LIMIT 1
  ),
  -- Mecze liczone do statystyk, z drużyną Polski (bez walkowerów — jak get_public_players_data).
  match_poland AS MATERIALIZED (
    SELECT
      m.id AS match_id,
      CASE
        WHEN home.country_id = (SELECT id FROM poland_country) THEN m.home_team_id
        WHEN away.country_id = (SELECT id FROM poland_country) THEN m.away_team_id
      END AS poland_team_id
    FROM public.v_public_matches AS m
    JOIN public."tbl_Teams" AS home ON home.id = m.home_team_id
    JOIN public."tbl_Teams" AS away ON away.id = m.away_team_id
    WHERE m.is_stats_match
      AND m.result_type IS DISTINCT FROM 'WALKOVER'
  ),
  -- Zawodnicy obu stron: reprezentanci Polski (także tylko na ławce) i rywale.
  match_players AS MATERIALIZED (
    SELECT DISTINCT mp.person_id, mp.team_id = mpol.poland_team_id AS is_poland
    FROM public."tbl_Match_Participants" AS mp
    JOIN match_poland AS mpol ON mpol.match_id = mp.match_id
    WHERE mp.role::text = 'PLAYER'
      AND mp.team_id IS NOT NULL
      AND mpol.poland_team_id IS NOT NULL
  ),
  births AS MATERIALIZED (
    SELECT DISTINCT person.id AS person_id, person.birth_city_id AS city_id
    FROM match_players AS pl
    JOIN public."tbl_People" AS person ON person.id = pl.person_id
    JOIN public."tbl_Cities" AS city ON city.id = person.birth_city_id
    WHERE pl.is_poland
      -- Rywal urodzony w Polsce: miasto dziś w Polsce albo w Polsce w dniu urodzenia.
      OR city.current_country_id = (SELECT id FROM poland_country)
      OR EXISTS (
        SELECT 1
        FROM public."tbl_City_Country_Periods" AS period
        WHERE period.city_id = city.id
          AND period.country_id = (SELECT id FROM poland_country)
          AND person.birth_date >= COALESCE(period.valid_from, '-infinity'::date)
          AND person.birth_date <= COALESCE(period.valid_to, 'infinity'::date)
      )
  ),
  city_dict AS MATERIALIZED (
    SELECT
      (row_number() OVER (ORDER BY city.id) - 1)::int AS idx,
      city.id,
      city.city_name AS name,
      city.voivodeship::text AS voivodeship,
      CASE WHEN city.voivodeship IS NULL THEN country.name END AS country_name,
      CASE WHEN city.voivodeship IS NULL THEN country.fifa_code::text END AS country_fifa,
      round(city.latitude, 4)::float8 AS latitude,
      round(city.longitude, 4)::float8 AS longitude
    FROM public."tbl_Cities" AS city
    LEFT JOIN public."tbl_Countries" AS country ON country.id = city.current_country_id
    WHERE city.id IN (SELECT city_id FROM births)
  )
  SELECT jsonb_build_object(
    'version', (SELECT version FROM public."tbl_Public_Cache_Version" WHERE cache_key = 'global'),
    -- 108: + latitude, longitude (jak w katalogu meczów).
    'cities', (SELECT COALESCE(jsonb_agg(jsonb_build_array(id, name, voivodeship, country_name, country_fifa, latitude, longitude) ORDER BY idx), '[]'::jsonb) FROM city_dict),
    'people', (
      SELECT COALESCE(jsonb_agg(jsonb_build_array(b.person_id, cd.idx) ORDER BY cd.idx, b.person_id), '[]'::jsonb)
      FROM births AS b
      JOIN city_dict AS cd ON cd.id = b.city_id
    )
  )
$$;

REVOKE ALL ON FUNCTION public.get_public_player_birthplaces() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_player_birthplaces() TO service_role;

-- Wymuszenie odświeżenia cache publicznych danych.
INSERT INTO public."tbl_Public_Cache_Version" ("cache_key", "version", "updated_at")
VALUES ('global', 1, now())
ON CONFLICT ("cache_key") DO UPDATE
  SET "version" = public."tbl_Public_Cache_Version"."version" + 1,
      "updated_at" = now();

COMMIT;

-- Kontrola: pierwsze miasto obu słowników — na końcu dwie liczby (szerokość, długość).
SELECT
  public.get_public_match_catalog()->'cities'->0 AS catalog_city,
  public.get_public_player_birthplaces()->'cities'->0 AS birth_city;
