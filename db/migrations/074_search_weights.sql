-- 074_search_weights.sql
--
-- Wyszukiwarka: wagi także krajów, miast i stadionów (format 2 zbioru search-index), żeby podpowiedzi
-- szły od najważniejszych, a nie alfabetycznie (np. „stadio” → najpierw Narodowy i Śląski).
--   countries: [id, nazwa, kod FIFA, waga]          — waga = mecze publiczne, w których grała drużyna kraju,
--   cities:    [id, nazwa, kod FIFA, waga]          — waga = mecze publiczne w mieście + osoby z indeksu urodzone w nim,
--   stadiums:  [id, nazwa, miasto, kod FIFA, waga]  — waga = mecze publiczne na stadionie.
-- Osoby i kluby bez zmian (073). Te same zbiory nazw co w 073.
--
-- Budowa bez złączeń między dużymi wynikami pośrednimi (zasada z 072): miasta i ich wagi w jednym agregacie
-- (UNION ALL + GROUP BY), złączenia tylko z tabelami po kluczach.

BEGIN;

CREATE OR REPLACE FUNCTION public.get_public_search_index()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH
  public_matches AS MATERIALIZED (
    SELECT m.id, m.home_team_id, m.away_team_id, m.match_city_id, m.match_stadium_id
    FROM public."tbl_Matches" AS m
    WHERE public.is_public_match(m.editorial_status::text, m.match_status::text)
  ),
  people AS MATERIALIZED (
    SELECT
      person.id,
      person.first_name,
      person.last_name,
      person.nickname,
      extract(year FROM person.birth_date)::int AS birth_year,
      person.birth_city_id,
      pa.roles,
      pa.weight,
      COALESCE(declared.codes, played.codes, ARRAY[]::text[]) AS country_codes
    FROM (
      SELECT
        mp.person_id,
        bit_or(CASE mp.role::text WHEN 'PLAYER' THEN 1 WHEN 'COACH' THEN 2 WHEN 'REFEREE' THEN 4 ELSE 0 END)::int AS roles,
        count(*)::int AS weight
      FROM public."tbl_Match_Participants" AS mp
      JOIN public."tbl_Matches" AS m ON m.id = mp.match_id
      WHERE public.is_public_match(m.editorial_status::text, m.match_status::text)
      GROUP BY mp.person_id
    ) AS pa
    JOIN public."tbl_People" AS person ON person.id = pa.person_id
    LEFT JOIN LATERAL (
      SELECT array_agg(trim(country.fifa_code::text) ORDER BY country.name) FILTER (WHERE country.fifa_code IS NOT NULL) AS codes
      FROM public."tbl_Person_Countries" AS pc
      JOIN public."tbl_Countries" AS country ON country.id = pc.country_id
      WHERE pc.person_id = person.id
    ) AS declared ON true
    LEFT JOIN LATERAL (
      SELECT array_agg(DISTINCT trim(country.fifa_code::text)) FILTER (WHERE country.fifa_code IS NOT NULL) AS codes
      FROM public."tbl_Match_Participants" AS mp
      JOIN public."tbl_Matches" AS m ON m.id = mp.match_id
      JOIN public."tbl_Teams" AS team ON team.id = mp.team_id
      JOIN public."tbl_Countries" AS country ON country.id = team.country_id
      -- Tylko dla osób bez wpisanych krajów (warunek bez kolumn tabel — planer pomija zapytanie dla pozostałych).
      WHERE declared.codes IS NULL
        AND mp.person_id = person.id
        AND mp.role::text = 'PLAYER'
        AND public.is_public_match(m.editorial_status::text, m.match_status::text)
    ) AS played ON true
  ),
  clubs AS (
    SELECT
      club.id,
      club.name,
      former.names AS former_names,
      city.city_name,
      trim(country.fifa_code::text) AS fifa_code,
      COALESCE(usage.weight, 0) AS weight
    FROM public."tbl_Clubs" AS club
    LEFT JOIN public."tbl_Cities" AS city ON city.id = club.club_city_id
    LEFT JOIN public."tbl_Countries" AS country ON country.id = city.current_country_id
    LEFT JOIN (
      SELECT team.club_id, count(*)::int AS weight
      FROM public."tbl_Match_Participants" AS mp
      JOIN public."tbl_Teams" AS team ON team.id = mp.club_team_id
      WHERE team.club_id IS NOT NULL
      GROUP BY team.club_id
    ) AS usage ON usage.club_id = club.id
    LEFT JOIN (
      SELECT p.club_id, string_agg(DISTINCT p.name, '|') AS names
      FROM public."tbl_Club_Name_Periods" AS p
      GROUP BY p.club_id
    ) AS former ON former.club_id = club.id
  ),
  -- Kraj → liczba meczów publicznych z udziałem jego drużyny (obie strony meczu).
  country_weights AS (
    SELECT team.country_id, count(*)::int AS weight
    FROM public_matches AS m
    CROSS JOIN LATERAL (VALUES (m.home_team_id), (m.away_team_id)) AS side (team_id)
    JOIN public."tbl_Teams" AS team ON team.id = side.team_id
    WHERE team.country_id IS NOT NULL
    GROUP BY team.country_id
  ),
  -- Stadiony meczów publicznych z liczbą meczów.
  venue_stadiums AS (
    SELECT m.match_stadium_id AS stadium_id, count(*)::int AS weight
    FROM public_matches AS m
    WHERE m.match_stadium_id IS NOT NULL
    GROUP BY m.match_stadium_id
  ),
  -- Miasta (te same co w 073: meczów, stadionów, klubów, urodzenia osób) z wagą w jednym agregacie:
  -- mecz liczy się w mieście stadionu (a bez stadionu — w mieście meczu), urodzenie — w mieście urodzenia.
  city_weights AS (
    SELECT w.city_id, sum(w.weight)::int AS weight
    FROM (
      SELECT COALESCE(stadium.stadium_city_id, m.match_city_id) AS city_id, 1 AS weight
      FROM public_matches AS m
      LEFT JOIN public."tbl_Stadiums" AS stadium ON stadium.id = m.match_stadium_id
      UNION ALL
      SELECT m.match_city_id, 0 FROM public_matches AS m
      UNION ALL
      SELECT club.club_city_id, 0 FROM public."tbl_Clubs" AS club
      UNION ALL
      SELECT p.birth_city_id, 1 FROM people AS p
    ) AS w
    WHERE w.city_id IS NOT NULL
    GROUP BY w.city_id
  )
  SELECT jsonb_build_object(
    'version', (SELECT version FROM public."tbl_Public_Cache_Version" WHERE cache_key = 'global'),
    'countries', (
      SELECT COALESCE(jsonb_agg(jsonb_build_array(country.id, country.name, trim(country.fifa_code::text), COALESCE(cw.weight, 0)) ORDER BY country.name), '[]'::jsonb)
      FROM public."tbl_Countries" AS country
      LEFT JOIN country_weights AS cw ON cw.country_id = country.id
      WHERE country.name IS NOT NULL
    ),
    'people', (
      SELECT COALESCE(jsonb_agg(jsonb_build_array(p.id, p.first_name, p.last_name, p.nickname, p.birth_year, to_jsonb(p.country_codes), p.roles, p.weight)), '[]'::jsonb)
      FROM people AS p
    ),
    'clubs', (
      SELECT COALESCE(jsonb_agg(jsonb_build_array(c.id, c.name, c.former_names, c.city_name, c.fifa_code, c.weight)), '[]'::jsonb)
      FROM clubs AS c
    ),
    'cities', (
      SELECT COALESCE(jsonb_agg(jsonb_build_array(city.id, city.city_name, trim(country.fifa_code::text), cw.weight)), '[]'::jsonb)
      FROM city_weights AS cw
      JOIN public."tbl_Cities" AS city ON city.id = cw.city_id
      LEFT JOIN public."tbl_Countries" AS country ON country.id = city.current_country_id
    ),
    'stadiums', (
      SELECT COALESCE(jsonb_agg(jsonb_build_array(stadium.id, stadium.name, city.city_name, trim(country.fifa_code::text), vs.weight)), '[]'::jsonb)
      FROM venue_stadiums AS vs
      JOIN public."tbl_Stadiums" AS stadium ON stadium.id = vs.stadium_id
      LEFT JOIN public."tbl_Cities" AS city ON city.id = stadium.stadium_city_id
      LEFT JOIN public."tbl_Countries" AS country ON country.id = city.current_country_id
    )
  )
$$;

REVOKE ALL ON FUNCTION public.get_public_search_index() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_search_index() TO service_role;

COMMIT;
