-- 105_player_clubs_federations.sql
--
-- Karta Kluby → Ogólne, widok „Wg konfederacji” (decyzja użytkownika 2026-12-27): zbiór player-clubs (072, 104)
-- dostaje konfederacje krajów klubów — obecnych krajów miast klubów i krajów z okresów przynależności miast (104).
-- Grupa = dzisiejsza konfederacja dzisiejszego kraju klubu (jeden klub = jeden wiersz, jak „Wg krajów”); w dymku
-- kluby, które w dniu meczu były w innej konfederacji (kraj klubu z dnia meczu, jego konfederacja z dnia meczu — jak
-- federation_of_country_on z 070: okres z tbl_Country_Federation_Periods, inaczej obecna).
--
-- Nowe pole części: federations: [[kod FIFA, nazwa kraju, obecna konfederacja (skrót albo null),
--                                  [[konfederacja w okresie (skrót albo null = poza konfederacjami), od, do]]]]
-- Zbiór player-clubs-* ma od tej migracji format 3 (lib/public/data/registry.ts); serwer sprawdza pole federations.
-- Koszt: kilkadziesiąt krajów na część, okresy konfederacji po country_id — pomijalny.
--
-- Bez nowych tabel i kolumn.

BEGIN;

CREATE OR REPLACE FUNCTION public.get_public_player_clubs()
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
  match_poland AS MATERIALIZED (
    SELECT
      m.idx,
      m.id AS match_id,
      m.match_date,
      CASE
        WHEN home.country_id = (SELECT id FROM poland_country) THEN m.home_team_id
        WHEN away.country_id = (SELECT id FROM poland_country) THEN m.away_team_id
      END AS poland_team_id
    FROM public.v_public_matches AS m
    JOIN public."tbl_Teams" AS home ON home.id = m.home_team_id
    JOIN public."tbl_Teams" AS away ON away.id = m.away_team_id
    WHERE m.is_stats_match
      AND m.result_type IS DISTINCT FROM 'WALKOVER'
      AND (home.country_id = (SELECT id FROM poland_country) OR away.country_id = (SELECT id FROM poland_country))
  ),
  -- Część jak w get_public_players_data: zawodnik po stronie Polski = „poland”, po stronie rywala = „rivals”.
  appearances AS MATERIALIZED (
    SELECT
      mp.person_id,
      mpol.idx AS match_idx,
      mpol.match_date,
      mp.club_team_id,
      CASE WHEN mp.team_id = mpol.poland_team_id THEN 'poland' ELSE 'rivals' END AS part
    FROM public."tbl_Match_Participants" AS mp
    JOIN match_poland AS mpol ON mpol.match_id = mp.match_id
    WHERE mp.role::text = 'PLAYER'
      AND mp.squad_role::text IS DISTINCT FROM 'CALLED_UP'
      AND mp.team_id IS NOT NULL
  ),
  resolved AS MATERIALIZED (
    SELECT a.part, a.person_id, a.match_idx, team.club_id
    FROM appearances AS a
    LEFT JOIN LATERAL (
      SELECT period.club_team_id
      FROM public."tbl_Person_Team_Periods" AS period
      WHERE a.club_team_id IS NULL
        AND period.person_id = a.person_id
        AND period.valid_from <= a.match_date
        AND (period.valid_to IS NULL OR period.valid_to >= a.match_date)
      ORDER BY period.valid_from DESC
      LIMIT 1
    ) AS derived ON true
    JOIN public."tbl_Teams" AS team ON team.id = COALESCE(a.club_team_id, derived.club_team_id)
    WHERE team.club_id IS NOT NULL
  ),
  -- Numery osób i klubów od razu z dense_rank() — bez złączeń między wynikami pośrednimi (planer szacuje je na
  -- 1 wiersz i wybiera pętle zagnieżdżone: przy ~15 tys. wpisów to przekroczenie limitu czasu, jak kiedyś w 063).
  numbered AS MATERIALIZED (
    SELECT
      r.part,
      r.person_id,
      r.match_idx,
      r.club_id,
      (dense_rank() OVER (PARTITION BY r.part ORDER BY r.person_id) - 1)::int AS person_idx,
      (dense_rank() OVER (PARTITION BY r.part ORDER BY r.club_id) - 1)::int AS club_idx
    FROM resolved AS r
  ),
  part_people AS MATERIALIZED (
    SELECT DISTINCT n.part, n.person_idx, n.person_id
    FROM numbered AS n
  ),
  club_info AS MATERIALIZED (
    SELECT
      pc.part,
      pc.club_idx,
      club.id,
      club.name,
      country.id AS country_id,
      country.fifa_code::text AS fifa_code,
      country.name AS country_name,
      city.id AS city_id,
      city.city_name,
      city.voivodeship::text AS voivodeship
    FROM (SELECT DISTINCT n.part, n.club_idx, n.club_id FROM numbered AS n) AS pc
    JOIN public."tbl_Clubs" AS club ON club.id = pc.club_id
    LEFT JOIN public."tbl_Cities" AS city ON city.id = club.club_city_id
    LEFT JOIN public."tbl_Countries" AS country ON country.id = city.current_country_id
  ),
  -- Kraje, których konfederacje są potrzebne: obecne kraje miast klubów i kraje z okresów przynależności miast.
  fed_countries AS MATERIALIZED (
    SELECT DISTINCT ci.part, ci.country_id
    FROM club_info AS ci
    WHERE ci.country_id IS NOT NULL
    UNION
    SELECT DISTINCT ci.part, ccp.country_id
    FROM club_info AS ci
    JOIN public."tbl_City_Country_Periods" AS ccp ON ccp.city_id = ci.city_id
  ),
  part_json AS (
    SELECT
      parts.part,
      jsonb_build_object(
        'clubs', (
          SELECT COALESCE(jsonb_agg(jsonb_build_array(ci.id, ci.name, ci.fifa_code, ci.country_name, ci.city_name, ci.voivodeship) ORDER BY ci.club_idx), '[]'::jsonb)
          FROM club_info AS ci
          WHERE ci.part = parts.part
        ),
        'periods', (
          SELECT COALESCE(jsonb_agg(jsonb_build_array(ci.club_idx, p.name, p.valid_from, p.valid_to) ORDER BY ci.club_idx, p.valid_to), '[]'::jsonb)
          FROM club_info AS ci
          JOIN public."tbl_Club_Name_Periods" AS p ON p.club_id = ci.id
          WHERE ci.part = parts.part
        ),
        -- Kraj miasta klubu w okresach (tylko miasta z historią przynależności).
        'countries', (
          SELECT COALESCE(jsonb_agg(jsonb_build_array(ci.club_idx, country.fifa_code::text, country.name, ccp.valid_from, ccp.valid_to) ORDER BY ci.club_idx, ccp.valid_from NULLS FIRST), '[]'::jsonb)
          FROM club_info AS ci
          JOIN public."tbl_City_Country_Periods" AS ccp ON ccp.city_id = ci.city_id
          JOIN public."tbl_Countries" AS country ON country.id = ccp.country_id
          WHERE ci.part = parts.part
        ),
        -- Konfederacje krajów klubów: obecna i okresy (tbl_Country_Federation_Periods, 070).
        'federations', (
          SELECT COALESCE(jsonb_agg(jsonb_build_array(
            country.fifa_code::text,
            country.name,
            federation.short_name,
            (
              SELECT COALESCE(jsonb_agg(jsonb_build_array(period_federation.short_name, period.valid_from, period.valid_to) ORDER BY period.valid_from NULLS FIRST), '[]'::jsonb)
              FROM public."tbl_Country_Federation_Periods" AS period
              LEFT JOIN public."tbl_Federations" AS period_federation ON period_federation.id = period.federation_id
              WHERE period.country_id = country.id
            )
          ) ORDER BY country.name), '[]'::jsonb)
          FROM fed_countries AS fc
          JOIN public."tbl_Countries" AS country ON country.id = fc.country_id
          LEFT JOIN public."tbl_Federations" AS federation ON federation.id = country.federation_id
          WHERE fc.part = parts.part
        ),
        'people', (
          SELECT COALESCE(jsonb_agg(pp.person_id ORDER BY pp.person_idx), '[]'::jsonb)
          FROM part_people AS pp
          WHERE pp.part = parts.part
        ),
        'facts', (
          SELECT COALESCE(jsonb_agg(jsonb_build_array(n.person_idx, n.match_idx, n.club_idx) ORDER BY n.match_idx, n.person_idx), '[]'::jsonb)
          FROM numbered AS n
          WHERE n.part = parts.part
        )
      ) AS data
    FROM (VALUES ('poland'), ('rivals')) AS parts(part)
  )
  SELECT jsonb_build_object(
    'version', (SELECT version FROM public."tbl_Public_Cache_Version" WHERE cache_key = 'global'),
    'poland', (SELECT data FROM part_json WHERE part = 'poland'),
    'rivals', (SELECT data FROM part_json WHERE part = 'rivals')
  )
$$;

REVOKE ALL ON FUNCTION public.get_public_player_clubs() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_player_clubs() TO service_role;

-- Wymuszenie odświeżenia cache publicznych danych.
INSERT INTO public."tbl_Public_Cache_Version" ("cache_key", "version", "updated_at")
VALUES ('global', 1, now())
ON CONFLICT ("cache_key") DO UPDATE
  SET "version" = public."tbl_Public_Cache_Version"."version" + 1,
      "updated_at" = now();

COMMIT;
