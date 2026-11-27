-- 066: karta Trenerzy (Kadra V2) — trener „w zastępstwie” i zbiór danych trenerów.
--
-- 1) tbl_Match_Participants.is_substitute_coach — trener poprowadził drużynę w zastępstwie
--    (np. Ćmikiewicz w grudniu 1991 za Strejlaua: PZPN liczy te mecze Ćmikiewiczowi,
--    ale kadencja Strejlaua trwa nieprzerwanie). Mecz liczy się do statystyk trenera, który go
--    poprowadził; nie przerywa kadencji trenera, którego zastępował. Tylko dla roli COACH (CHECK).
--    Trigger public cache na tej tabeli już jest (034) — zmiana flagi odświeża dane publiczne.
--
-- 2) get_public_coaches_data() — zbiór „coaches” w rejestrze lib/public/data:
--      { version, countries: [[name, fifa_code], ...],
--        people: [... krotka osoby jak w get_public_players_data (063);
--                 contextBits: 1 = prowadził Polskę, 2 = prowadził rywala Polski ...],
--        facts:  [[personIdx, matchIdx (katalog), side, flags], ...] }
--        side:  1 = gospodarz, 2 = gość;  flags: 1 = trener Polski (inaczej rywala), 2 = w zastępstwie
--      Mecze: is_public_stats_match, bez walkowerów (jak dotychczasowa paczka trenerów 059/064).
--      Numer trenera, kadencje i wiek liczy przeglądarka (lib/public/coaches).
--
-- 3) Usunięta nieużywana get_public_match_year_stats (063; karta Mecze liczy bilans z katalogu).
--
-- get_public_staff_payload zostaje — używa jej jeszcze lista Sędziów.
-- Nowa kolumna nie wchodzi do warunków złączeń ani filtrów (bez nowego indeksu).

BEGIN;

ALTER TABLE public."tbl_Match_Participants"
  ADD COLUMN IF NOT EXISTS is_substitute_coach boolean NOT NULL DEFAULT false;

ALTER TABLE public."tbl_Match_Participants"
  DROP CONSTRAINT IF EXISTS chk_match_participants_substitute_coach_role;

ALTER TABLE public."tbl_Match_Participants"
  ADD CONSTRAINT chk_match_participants_substitute_coach_role
  CHECK (NOT is_substitute_coach OR role::text = 'COACH');

COMMENT ON COLUMN public."tbl_Match_Participants".is_substitute_coach IS
  'Trener w zastępstwie: mecz liczy się temu trenerowi, ale nie przerywa kadencji zastępowanego (karta Trenerzy).';

CREATE OR REPLACE FUNCTION public.get_public_coaches_data()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  -- Budowa jak get_public_players_data (063): pośrednie wyniki MATERIALIZED, złączenia po indeksach,
  -- numery osób z dense_rank() zamiast złączeń między CTE.
  WITH
  poland_country AS (
    SELECT id FROM public."tbl_Countries" WHERE name ILIKE 'Polska' LIMIT 1
  ),
  -- Mecze liczone do statystyk, z drużyną Polski (bez walkowerów — jak paczka trenerów 059/064).
  match_poland AS MATERIALIZED (
    SELECT
      m.idx,
      m.id AS match_id,
      m.home_team_id,
      m.away_team_id,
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
  coach_facts AS MATERIALIZED (
    SELECT
      mp.person_id,
      mpol.idx AS match_idx,
      CASE WHEN mp.team_id = mpol.home_team_id THEN 1 WHEN mp.team_id = mpol.away_team_id THEN 2 ELSE 0 END AS side,
      (mp.team_id = mpol.poland_team_id) AS is_poland,
      mp.is_substitute_coach AS is_substitute,
      (dense_rank() OVER (ORDER BY mp.person_id) - 1)::int AS person_idx
    FROM public."tbl_Match_Participants" AS mp
    JOIN match_poland AS mpol ON mpol.match_id = mp.match_id
    WHERE mp.role::text = 'COACH'
      AND mpol.poland_team_id IS NOT NULL
      AND mp.team_id IS NOT NULL
  ),
  coach_people AS MATERIALIZED (
    SELECT
      person_id,
      person_idx,
      bool_or(is_poland) AS coached_poland,
      bool_or(NOT is_poland) AS coached_against_poland
    FROM coach_facts
    GROUP BY person_id, person_idx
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
        represented.country_ids,
        CASE
          WHEN fallback_country.name IS NOT NULL THEN ARRAY[fallback_country.id]
          ELSE ARRAY[]::uuid[]
        END
      ) AS represented_ids,
      COALESCE(coached.country_ids, ARRAY[]::uuid[]) AS coached_ids,
      COALESCE(roles.bits, 0) AS roles_bits,
      (CASE WHEN cp.coached_poland THEN 1 ELSE 0 END)
        | (CASE WHEN cp.coached_against_poland THEN 2 ELSE 0 END) AS coach_bits
    FROM coach_people AS cp
    JOIN public."tbl_People" AS person ON person.id = cp.person_id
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
            (SELECT COALESCE(jsonb_agg(cd.idx ORDER BY cd.idx), '[]'::jsonb) FROM country_dict AS cd WHERE cd.id = ANY (pb.represented_ids)),
            (SELECT COALESCE(jsonb_agg(cd.idx ORDER BY cd.idx), '[]'::jsonb) FROM country_dict AS cd WHERE cd.id = ANY (pb.coached_ids)),
            pb.roles_bits,
            pb.coach_bits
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
          jsonb_build_array(
            f.person_idx,
            f.match_idx,
            f.side,
            (CASE WHEN f.is_poland THEN 1 ELSE 0 END) | (CASE WHEN f.is_substitute THEN 2 ELSE 0 END)
          )
          ORDER BY f.person_idx, f.match_idx
        ),
        '[]'::jsonb
      )
      FROM coach_facts AS f
    )
  )
$$;

REVOKE ALL ON FUNCTION public.get_public_coaches_data() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_coaches_data() TO service_role;

DROP FUNCTION IF EXISTS public.get_public_match_year_stats();

-- Wymuszenie odświeżenia cache publicznych danych.
INSERT INTO public."tbl_Public_Cache_Version" ("cache_key", "version", "updated_at")
VALUES ('global', 1, now())
ON CONFLICT ("cache_key") DO UPDATE
  SET "version" = public."tbl_Public_Cache_Version"."version" + 1,
      "updated_at" = now();

COMMIT;