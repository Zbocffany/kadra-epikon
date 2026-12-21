-- 097: Piłkarze → Rywale → Ogólne → „Urodzeni w Polsce” (2026-12-21).
--
-- get_public_player_birthplaces() — zbiór „player-birthplaces” obejmuje teraz także rywali Polski urodzonych w Polsce,
-- żeby widok mógł pokazać miasto urodzenia („Opole”, „Wrocław, Niemcy (dziś Polska)”). Urodzony w Polsce (decyzja
-- użytkownika 2026-12-21) = w Polsce w dniu urodzenia ALBO w mieście, które dziś leży w Polsce. Kraj w dniu urodzenia —
-- okres z tbl_City_Country_Periods obejmujący datę urodzenia (granice włącznie, jak 092). Rywal = zawodnik drużyny
-- przeciwnika w meczu ze statystykami (także sama ławka — nadmiar nie szkodzi: widok wybiera z listy Rywali).
-- To kilka osób (2026-12-21: Klose, Podolski, Trocha, Radziński). Format bez zmian (format 2), więc stary kod działa.
-- Mapa „Skąd pochodzą” i karta Miasta → Urodzeni biorą tylko reprezentantów Polski (`buildBirthEntries`, mapa tylko
-- w trybie Polska) — rywale nic tam nie zmieniają.
-- Koszt: to samo zapytanie co 077 + druga część uczestników tych samych meczów (indeksy) i sprawdzenie okresów
-- miasta po indeksie city_id.
--
-- Bez nowych tabel i kolumn.

BEGIN;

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
      CASE WHEN city.voivodeship IS NULL THEN country.fifa_code::text END AS country_fifa
    FROM public."tbl_Cities" AS city
    LEFT JOIN public."tbl_Countries" AS country ON country.id = city.current_country_id
    WHERE city.id IN (SELECT city_id FROM births)
  )
  SELECT jsonb_build_object(
    'version', (SELECT version FROM public."tbl_Public_Cache_Version" WHERE cache_key = 'global'),
    'cities', (SELECT COALESCE(jsonb_agg(jsonb_build_array(id, name, voivodeship, country_name, country_fifa) ORDER BY idx), '[]'::jsonb) FROM city_dict),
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
