-- 069: karta Miasta i stadiony (Kadra V2).
--
-- 1) get_public_match_catalog: słownik krajów rozegrania z kodem FIFA — [id, name, fifa_code]
--    (wcześniej [id, name]); flaga kraju przy mieście / stadionie. Zbiór „match-catalog” ma w rejestrze format 2.
--    Starszy kod czyta tylko id i nazwę, więc migracja może wejść przed wdrożeniem kodu.
--
-- 2) get_public_player_birthplaces() — zbiór „player-birthplaces” (zakładka Urodzeni):
--      { version, cities: [[id, name], ...], people: [[personId, cityIdx], ...] }
--    Reprezentanci Polski (jak część „poland” w get_public_players_data) z wpisanym miastem urodzenia.
--    Występy i gole bierze przeglądarka ze zbioru piłkarzy Polski; kraj urodzenia — z krotki osoby.
--    Zapytanie sprawdzone EXPLAIN-em przed uruchomieniem (koszt ~324, tylko odczyty po indeksach).
--
-- Bez nowych tabel i kolumn.

BEGIN;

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
  country_dict AS (
    SELECT (row_number() OVER (ORDER BY country.id) - 1)::int AS idx, country.id, country.name, country.fifa_code::text AS fifa_code
    FROM public."tbl_Countries" AS country
    WHERE country.id IN (SELECT venue_country_id FROM match_base)
  ),
  city_dict AS (
    SELECT (row_number() OVER (ORDER BY city.id) - 1)::int AS idx, city.id, city.city_name AS name
    FROM public."tbl_Cities" AS city
    WHERE city.id IN (SELECT venue_city_id FROM match_base)
  ),
  stadium_dict AS (
    SELECT (row_number() OVER (ORDER BY stadium.id) - 1)::int AS idx, stadium.id, stadium.name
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
    -- 069: [id, name, fifa_code] — flaga kraju rozegrania (karta Miasta i stadiony).
    'countries', (SELECT COALESCE(jsonb_agg(jsonb_build_array(id, name, fifa_code) ORDER BY idx), '[]'::jsonb) FROM country_dict),
    'cities', (SELECT COALESCE(jsonb_agg(jsonb_build_array(id, name) ORDER BY idx), '[]'::jsonb) FROM city_dict),
    'stadiums', (SELECT COALESCE(jsonb_agg(jsonb_build_array(id, name) ORDER BY idx), '[]'::jsonb) FROM stadium_dict),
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
            m.is_stats_match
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
    )
  )
$$;

REVOKE ALL ON FUNCTION public.get_public_match_catalog() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_match_catalog() TO service_role;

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
  -- Reprezentanci Polski (zawodnicy po stronie Polski, także tylko na ławce — jak część „poland” zbioru piłkarzy).
  poland_players AS MATERIALIZED (
    SELECT DISTINCT mp.person_id
    FROM public."tbl_Match_Participants" AS mp
    JOIN match_poland AS mpol ON mpol.match_id = mp.match_id
    WHERE mp.role::text = 'PLAYER'
      AND mp.team_id = mpol.poland_team_id
  ),
  births AS MATERIALIZED (
    SELECT person.id AS person_id, person.birth_city_id AS city_id
    FROM poland_players AS pp
    JOIN public."tbl_People" AS person ON person.id = pp.person_id
    WHERE person.birth_city_id IS NOT NULL
  ),
  city_dict AS MATERIALIZED (
    SELECT (row_number() OVER (ORDER BY city.id) - 1)::int AS idx, city.id, city.city_name AS name
    FROM public."tbl_Cities" AS city
    WHERE city.id IN (SELECT city_id FROM births)
  )
  SELECT jsonb_build_object(
    'version', (SELECT version FROM public."tbl_Public_Cache_Version" WHERE cache_key = 'global'),
    'cities', (SELECT COALESCE(jsonb_agg(jsonb_build_array(id, name) ORDER BY idx), '[]'::jsonb) FROM city_dict),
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
