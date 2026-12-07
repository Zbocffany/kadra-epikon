-- 082_referees_country_on_date.sql
--
-- Kraje osób według zasady „kogo reprezentowała w tym meczu” (2026-12-06, funkcja person_country_on z 081):
--
-- 1) get_public_referees_data (karta Sędziowie, wersja z 067): fakt [sędzia, mecz, KRAJ SĘDZIEGO W DNIU MECZU];
--    flagi sędziego (represented) = kraje z jego meczów, chronologicznie (Habermann: NRD, nie Niemcy z listy);
--    sędzia bez kraju w meczach — jak dotąd lista krajów osoby. Filtr „Kraj” na karcie działa na meczach.
-- 2) get_person_countries (strona osoby): kraje osoby z jej publicznych meczów, chronologicznie, z pierwszym
--    i ostatnim meczem — zawodnik: reprezentacja, w której grał; trener i sędzia: kraj w dniu meczu (trener
--    z dwoma obywatelstwami — kraj prowadzonej drużyny). Osoba bez publicznych meczów — lista krajów.

BEGIN;

CREATE OR REPLACE FUNCTION public.get_public_referees_data()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  -- Budowa jak get_public_coaches_data (066): pośrednie wyniki MATERIALIZED, złączenia po indeksach,
  -- numery osób z dense_rank() zamiast złączeń między CTE.
  WITH
  poland_country AS (
    SELECT id FROM public."tbl_Countries" WHERE name ILIKE 'Polska' LIMIT 1
  ),
  -- Mecze liczone do statystyk, z drużyną Polski (bez walkowerów — jak dotychczasowa paczka sędziów 059/064).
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
  ),
  referee_facts AS MATERIALIZED (
    SELECT
      mp.person_id,
      mpol.idx AS match_idx,
      mpol.match_date,
      -- Kraj sędziego w dniu meczu (081): Habermann w 1989 → NRD, nie Niemcy z listy.
      public.person_country_on(mp.person_id, mpol.match_date) AS country_id,
      (dense_rank() OVER (ORDER BY mp.person_id) - 1)::int AS person_idx
    FROM public."tbl_Match_Participants" AS mp
    JOIN match_poland AS mpol ON mpol.match_id = mp.match_id
    WHERE mp.role::text = 'REFEREE'
      AND mpol.poland_team_id IS NOT NULL
  ),
  referee_people AS MATERIALIZED (
    SELECT DISTINCT person_id, person_idx FROM referee_facts
  ),
  -- Kraje sędziego z jego meczów, chronologicznie (od pierwszego meczu w danym kraju) — flagi na karcie.
  referee_countries AS MATERIALIZED (
    SELECT person_id, array_agg(country_id ORDER BY first_date, country_id) AS country_ids
    FROM (
      SELECT person_id, country_id, min(match_date) AS first_date
      FROM referee_facts
      WHERE country_id IS NOT NULL
      GROUP BY person_id, country_id
    ) AS per_country
    GROUP BY person_id
  ),
  people_base AS MATERIALIZED (
    SELECT
      cp.person_idx,
      person.id,
      person.first_name,
      person.last_name,
      person.nickname,
      person.birth_date,
      person.death_date,
      -- Jak w get_public_players_data (063): kraj urodzenia historyczny i aktualny.
      CASE
        WHEN person.birth_city_id IS NULL THEN person.birth_country_id
        ELSE COALESCE(birth_period.country_id, current_period.country_id, person.birth_country_id, city.current_country_id)
      END AS birth_country_id,
      CASE
        WHEN person.birth_city_id IS NULL THEN person.birth_country_id
        ELSE COALESCE(current_period.country_id, person.birth_country_id, city.current_country_id)
      END AS birth_country_current_id,
      COALESCE(
        referee_countries.country_ids,
        represented.country_ids,
        CASE
          WHEN fallback_country.name IS NOT NULL THEN ARRAY[fallback_country.id]
          ELSE ARRAY[]::uuid[]
        END
      ) AS represented_ids,
      COALESCE(coached.country_ids, ARRAY[]::uuid[]) AS coached_ids,
      COALESCE(roles.bits, 0) AS roles_bits,
      0 AS context_bits
    FROM referee_people AS cp
    JOIN public."tbl_People" AS person ON person.id = cp.person_id
    LEFT JOIN referee_countries ON referee_countries.person_id = cp.person_id
    LEFT JOIN public."tbl_Cities" AS city ON city.id = person.birth_city_id
    LEFT JOIN LATERAL (
      SELECT period.country_id
      FROM public."tbl_City_Country_Periods" AS period
      WHERE period.city_id = person.birth_city_id
        AND person.birth_date IS NOT NULL
        AND person.birth_date >= COALESCE(period.valid_from, '-infinity'::date)
        AND person.birth_date <= COALESCE(period.valid_to, 'infinity'::date)
      LIMIT 1
    ) AS birth_period ON person.birth_city_id IS NOT NULL
    LEFT JOIN LATERAL (
      SELECT period.country_id
      FROM public."tbl_City_Country_Periods" AS period
      WHERE period.city_id = person.birth_city_id
      ORDER BY (period.valid_to IS NULL) DESC, period.valid_to DESC NULLS LAST, period.valid_from DESC NULLS LAST
      LIMIT 1
    ) AS current_period ON person.birth_city_id IS NOT NULL
    LEFT JOIN public."tbl_Countries" AS fallback_country ON fallback_country.id = person.birth_country_id
    -- Reprezentowane kraje: tbl_Person_Countries + reprezentacje z występów w meczach publicznych.
    LEFT JOIN LATERAL (
      SELECT array_agg(DISTINCT src.country_id) AS country_ids
      FROM (
        SELECT pc.country_id
        FROM public."tbl_Person_Countries" AS pc
        WHERE pc.person_id = person.id
        UNION
        SELECT team.country_id
        FROM public."tbl_Match_Participants" AS mp
        JOIN public."tbl_Matches" AS match ON match.id = mp.match_id
        JOIN public."tbl_Teams" AS team ON team.id = mp.team_id
        WHERE mp.person_id = person.id
          AND mp.role::text = 'PLAYER'
          AND public.is_public_match(match.editorial_status::text, match.match_status::text)
          AND team.club_id IS NULL
          AND team.country_id IS NOT NULL
      ) AS src
      JOIN public."tbl_Countries" AS country ON country.id = src.country_id
      WHERE country.name IS NOT NULL
    ) AS represented ON true
    LEFT JOIN LATERAL (
      SELECT array_agg(DISTINCT team.country_id) AS country_ids
      FROM public."tbl_Match_Participants" AS mp
      JOIN public."tbl_Matches" AS match ON match.id = mp.match_id
      JOIN public."tbl_Teams" AS team ON team.id = mp.team_id
      JOIN public."tbl_Countries" AS country ON country.id = team.country_id
      WHERE mp.person_id = person.id
        AND mp.role::text = 'COACH'
        AND public.is_public_match(match.editorial_status::text, match.match_status::text)
        AND country.name IS NOT NULL
    ) AS coached ON true
    LEFT JOIN LATERAL (
      SELECT bit_or(CASE mp.role::text WHEN 'PLAYER' THEN 1 WHEN 'COACH' THEN 2 WHEN 'REFEREE' THEN 4 ELSE 0 END) AS bits
      FROM public."tbl_Match_Participants" AS mp
      JOIN public."tbl_Matches" AS match ON match.id = mp.match_id
      WHERE mp.person_id = person.id
        AND public.is_public_match(match.editorial_status::text, match.match_status::text)
    ) AS roles ON true
  ),
  country_dict AS MATERIALIZED (
    SELECT
      (row_number() OVER (ORDER BY country.id) - 1)::int AS idx,
      country.id,
      country.name,
      country.fifa_code::text AS fifa_code
    FROM public."tbl_Countries" AS country
    WHERE country.id IN (
      SELECT birth_country_id FROM people_base
      UNION SELECT birth_country_current_id FROM people_base
      UNION SELECT unnest(represented_ids) FROM people_base
      UNION SELECT unnest(coached_ids) FROM people_base
      UNION SELECT country_id FROM referee_facts WHERE country_id IS NOT NULL
    )
  )
  SELECT jsonb_build_object(
    'version', (SELECT version FROM public."tbl_Public_Cache_Version" WHERE cache_key = 'global'),
    'countries', (
      SELECT COALESCE(jsonb_agg(jsonb_build_array(name, fifa_code) ORDER BY idx), '[]'::jsonb)
      FROM country_dict
    ),
    'people', (
      SELECT COALESCE(
        jsonb_agg(
          jsonb_build_array(
            pb.id,
            pb.first_name,
            pb.last_name,
            pb.nickname,
            pb.birth_date,
            pb.death_date,
            (SELECT idx FROM country_dict WHERE country_dict.id = pb.birth_country_id),
            (SELECT idx FROM country_dict WHERE country_dict.id = pb.birth_country_current_id),
            -- Kolejność krajów jak w represented_ids (chronologicznie z meczów), nie wg numeru w słowniku.
            (
              SELECT COALESCE(jsonb_agg(cd.idx ORDER BY represented.ord), '[]'::jsonb)
              FROM unnest(pb.represented_ids) WITH ORDINALITY AS represented(id, ord)
              JOIN country_dict AS cd ON cd.id = represented.id
            ),
            (SELECT COALESCE(jsonb_agg(cd.idx ORDER BY cd.idx), '[]'::jsonb) FROM country_dict AS cd WHERE cd.id = ANY (pb.coached_ids)),
            pb.roles_bits,
            pb.context_bits
          )
          ORDER BY pb.person_idx
        ),
        '[]'::jsonb
      )
      FROM people_base AS pb
    ),
    'facts', (
      SELECT COALESCE(
        jsonb_agg(
          jsonb_build_array(f.person_idx, f.match_idx, (SELECT cd.idx FROM country_dict AS cd WHERE cd.id = f.country_id))
          ORDER BY f.person_idx, f.match_idx
        ),
        '[]'::jsonb
      )
      FROM referee_facts AS f
    )
  )
$$;

REVOKE ALL ON FUNCTION public.get_public_referees_data() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_referees_data() TO service_role;

-- Kraje osoby z jej meczów (strona osoby): chronologicznie, z pierwszym i ostatnim meczem i liczbą meczów.
CREATE OR REPLACE FUNCTION public.get_person_countries(p_person_id uuid)
RETURNS TABLE (country_id uuid, country_name text, fifa_code text, first_date date, last_date date, matches integer)
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  WITH appearances AS (
    SELECT
      match.match_date,
      CASE
        WHEN mp.role::text = 'PLAYER' AND team.club_id IS NULL AND team.country_id IS NOT NULL THEN team.country_id
        ELSE public.person_country_on(
          mp.person_id,
          match.match_date,
          CASE WHEN team.club_id IS NULL THEN team.country_id END
        )
      END AS country_id
    FROM public."tbl_Match_Participants" AS mp
    JOIN public."tbl_Matches" AS match ON match.id = mp.match_id
    LEFT JOIN public."tbl_Teams" AS team ON team.id = mp.team_id
    WHERE mp.person_id = p_person_id
      AND public.is_public_match(match.editorial_status::text, match.match_status::text)
  ),
  from_matches AS (
    SELECT appearances.country_id, min(match_date) AS first_date, max(match_date) AS last_date, count(*)::int AS matches
    FROM appearances
    WHERE appearances.country_id IS NOT NULL
    GROUP BY appearances.country_id
  ),
  from_list AS (
    SELECT listed.country_id, NULL::date AS first_date, NULL::date AS last_date, 0 AS matches
    FROM public."tbl_Person_Countries" AS listed
    WHERE listed.person_id = p_person_id
      AND NOT EXISTS (SELECT 1 FROM from_matches)
  )
  SELECT country.id, country.name, btrim(country.fifa_code), source.first_date, source.last_date, source.matches
  FROM (SELECT * FROM from_matches UNION ALL SELECT * FROM from_list) AS source
  JOIN public."tbl_Countries" AS country ON country.id = source.country_id
  ORDER BY source.first_date NULLS LAST, country.name
$$;

REVOKE ALL ON FUNCTION public.get_person_countries(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_person_countries(uuid) TO service_role;

-- Wymuszenie odświeżenia cache publicznych danych (nowy kształt zbioru sędziów).
INSERT INTO public."tbl_Public_Cache_Version" ("cache_key", "version", "updated_at")
VALUES ('global', 1, now())
ON CONFLICT ("cache_key") DO UPDATE
  SET "version" = public."tbl_Public_Cache_Version"."version" + 1,
      "updated_at" = now();

COMMIT;
