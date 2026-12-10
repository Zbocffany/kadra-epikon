-- 086_match_catalog_city_regions.sql
--
-- Karta Mecze → Frekwencja → „Dom / wyjazd” → forma „Mapa”: średnia liczba widzów wg województw (mecze w domu)
-- i wg krajów (wyjazd, teren neutralny) w dzisiejszych granicach.
--
-- get_public_match_catalog() (070) — format 4 w rejestrze (lib/public/data/registry.ts). Jedyna zmiana: słownik miast
-- ma dwa nowe pola NA KOŃCU krotki:
--   cities: [[id, name, voivodeship, todayCountryIdx], ...]
--   voivodeship — tbl_Cities.voivodeship jako tekst (np. 'Śląskie'; NULL = poza Polską albo nie wpisane),
--   todayCountryIdx — tbl_Cities.current_country_id jako numer w słowniku countries (słownik dostaje te kraje).
-- Kraj w krotce meczu zostaje krajem z dnia meczu (ZSRR, NRD, Czechosłowacja — filtr „Kraj” bez zmian). Klient sprzed
-- zmiany czyta tylko [id, name]; nowy przy starych danych nie ma województw (mapa Polski pusta).
--
-- Bez nowych tabel i indeksów (miasta i kraje — małe słowniki). Na końcu podbijamy wersję public cache.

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
      city.current_country_id AS today_country_id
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
    -- 069: [id, name, fifa_code] — kraje rozegrania; od 070 także kraje rywali i ich następcy.
    'countries', (SELECT COALESCE(jsonb_agg(jsonb_build_array(id, name, fifa_code) ORDER BY idx), '[]'::jsonb) FROM country_dict),
    -- 070: [short_name, full_name] — konfederacje rywali z dnia meczu.
    'federations', (SELECT COALESCE(jsonb_agg(jsonb_build_array(short_name, full_name) ORDER BY idx), '[]'::jsonb) FROM federation_dict),
    -- 086: [id, name, voivodeship, todayCountryIdx] — dzisiejsze województwo (NULL = poza Polską albo nie wpisane)
    -- i dzisiejszy kraj miasta (numer w słowniku countries; kraj w krotce meczu jest z dnia meczu, np. ZSRR).
    'cities', (
      SELECT COALESCE(jsonb_agg(jsonb_build_array(city.id, city.name, city.voivodeship, today.idx) ORDER BY city.idx), '[]'::jsonb)
      FROM city_dict AS city
      LEFT JOIN country_dict AS today ON today.id = city.today_country_id
    ),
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
            m.is_stats_match,
            opponent_country.idx,
            opponent_successor.idx,
            opponent_federation.idx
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
    )
  )
$$;

REVOKE ALL ON FUNCTION public.get_public_match_catalog() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_match_catalog() TO service_role;

-- Wymuszenie odświeżenia cache publicznych danych (klucze getPublicCacheKey zawierają wersję).
INSERT INTO public."tbl_Public_Cache_Version" ("cache_key", "version", "updated_at")
VALUES ('global', 1, now())
ON CONFLICT ("cache_key") DO UPDATE
  SET "version" = public."tbl_Public_Cache_Version"."version" + 1,
      "updated_at" = now();

COMMIT;
