-- 077: mapa „Skąd pochodzą” (karta Piłkarze → Ogólne, forma „Mapa”).
--
-- get_public_player_birthplaces() — słownik miast rozszerzony o województwo i dzisiejszy kraj miasta:
--   { version, cities: [[id, name, voivodeship, countryName, countryFifa], ...], people: [[personId, cityIdx], ...] }
--   voivodeship = tbl_Cities.voivodeship jako tekst (np. 'Śląskie'; NULL = poza dzisiejszą Polską albo nie wpisane);
--   countryName / countryFifa = dzisiejszy kraj miasta (tbl_Cities.current_country_id) — tylko gdy brak województwa
--   (np. Lwów → Ukraina), inaczej NULL (oszczędność miejsca: miasta z województwem leżą w Polsce).
-- Starszy kod czyta tylko id i nazwę, więc migracja może wejść przed wdrożeniem kodu. Zbiór „player-birthplaces”
-- ma w rejestrze format 2.
-- Kraj urodzenia (z dnia urodzenia i dzisiejszy) przeglądarka bierze z krotki osoby w zbiorze piłkarzy.
-- To samo zapytanie co w 069 (koszt ~324, tylko odczyty po indeksach) + kolumna województwa i kraj miasta
-- (złączenie po kluczu głównym tbl_Countries).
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
