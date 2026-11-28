-- 070_countries_card.sql
--
-- Karta Kraje (Kadra V2) i filtr „Konfederacja rywala”.
--
-- 1) tbl_Country_Federation_Periods — wcześniejsze przynależności kraju do konfederacji.
--    Obecna konfederacja to nadal tbl_Countries.federation_id; tu wpisuje się tylko okresy, w których kraj
--    należał do innej konfederacji albo do żadnej (federation_id NULL), np. Australia w OFC do 2005.
--    valid_from NULL = od początku; valid_to wymagane; obie daty włącznie. Okresy jednego kraju nie mogą
--    na siebie nachodzić (trigger). RLS + polityki admin/editor + trigger wersji public cache.
-- 2) football_successor_of(kraj, dzień): kraj-następca, do którego doliczane są mecze z krajem z danego dnia
--    (ZSRR → Rosja, RFN → Niemcy, Jugosławia → Serbia i Czarnogóra → Serbia). Jedna definicja dla
--    get_poland_country_statistics, get_poland_match_ids_for_football_country i katalogu meczów.
-- 3) federation_of_country_on(kraj, dzień): konfederacja kraju w danym dniu (okres z dnia, inaczej obecna).
-- 4) get_public_match_catalog (format 3 w rejestrze): w każdym meczu kraj rywala Polski, jego następca
--    i konfederacja rywala z dnia meczu; słownik konfederacji [short_name, full_name].

BEGIN;

-- ---------------------------------------------------------------------------
-- 1) Okresy przynależności do konfederacji
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public."tbl_Country_Federation_Periods" (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  country_id uuid NOT NULL,
  federation_id uuid NULL,
  valid_from date NULL,
  valid_to date NOT NULL,
  CONSTRAINT "tbl_Country_Federation_Periods_pkey" PRIMARY KEY (id),
  CONSTRAINT "tbl_Country_Federation_Periods_country_id_fkey"
    FOREIGN KEY (country_id) REFERENCES public."tbl_Countries" (id) ON DELETE CASCADE,
  CONSTRAINT "tbl_Country_Federation_Periods_federation_id_fkey"
    FOREIGN KEY (federation_id) REFERENCES public."tbl_Federations" (id),
  CONSTRAINT "chk_tbl_Country_Federation_Periods_range"
    CHECK (valid_from IS NULL OR valid_from <= valid_to)
);

CREATE INDEX IF NOT EXISTS "idx_tbl_Country_Federation_Periods_country_to"
  ON public."tbl_Country_Federation_Periods" (country_id, valid_to);

CREATE OR REPLACE FUNCTION public.check_country_federation_period_overlap()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public."tbl_Country_Federation_Periods" AS other
    WHERE other.country_id = NEW.country_id
      AND other.id <> NEW.id
      AND daterange(other.valid_from, other.valid_to, '[]') && daterange(NEW.valid_from, NEW.valid_to, '[]')
  ) THEN
    RAISE EXCEPTION 'Okresy konfederacji kraju nie mogą na siebie nachodzić.'
      USING ERRCODE = '23P01';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.check_country_federation_period_overlap() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS "trg_tbl_Country_Federation_Periods_no_overlap" ON public."tbl_Country_Federation_Periods";
CREATE TRIGGER "trg_tbl_Country_Federation_Periods_no_overlap"
BEFORE INSERT OR UPDATE ON public."tbl_Country_Federation_Periods"
FOR EACH ROW
EXECUTE FUNCTION public.check_country_federation_period_overlap();

DROP TRIGGER IF EXISTS "trg_public_cache_version_country_federation_periods" ON public."tbl_Country_Federation_Periods";
CREATE TRIGGER "trg_public_cache_version_country_federation_periods"
AFTER INSERT OR UPDATE OR DELETE ON public."tbl_Country_Federation_Periods"
FOR EACH STATEMENT
EXECUTE FUNCTION public.bump_public_cache_version();

ALTER TABLE public."tbl_Country_Federation_Periods" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."tbl_Country_Federation_Periods" FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tbl_Country_Federation_Periods_select_admin_editor" ON public."tbl_Country_Federation_Periods";
DROP POLICY IF EXISTS "tbl_Country_Federation_Periods_insert_admin_editor" ON public."tbl_Country_Federation_Periods";
DROP POLICY IF EXISTS "tbl_Country_Federation_Periods_update_admin_editor" ON public."tbl_Country_Federation_Periods";
DROP POLICY IF EXISTS "tbl_Country_Federation_Periods_delete_admin_editor" ON public."tbl_Country_Federation_Periods";

CREATE POLICY "tbl_Country_Federation_Periods_select_admin_editor" ON public."tbl_Country_Federation_Periods" FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public."tbl_User_Roles" ur WHERE ur."auth_user_id" = auth.uid() AND ur."is_active" = true AND ur."role" IN ('ADMIN', 'EDITOR')));
CREATE POLICY "tbl_Country_Federation_Periods_insert_admin_editor" ON public."tbl_Country_Federation_Periods" FOR INSERT TO authenticated
WITH CHECK (EXISTS (SELECT 1 FROM public."tbl_User_Roles" ur WHERE ur."auth_user_id" = auth.uid() AND ur."is_active" = true AND ur."role" IN ('ADMIN', 'EDITOR')));
CREATE POLICY "tbl_Country_Federation_Periods_update_admin_editor" ON public."tbl_Country_Federation_Periods" FOR UPDATE TO authenticated
USING (EXISTS (SELECT 1 FROM public."tbl_User_Roles" ur WHERE ur."auth_user_id" = auth.uid() AND ur."is_active" = true AND ur."role" IN ('ADMIN', 'EDITOR')))
WITH CHECK (EXISTS (SELECT 1 FROM public."tbl_User_Roles" ur WHERE ur."auth_user_id" = auth.uid() AND ur."is_active" = true AND ur."role" IN ('ADMIN', 'EDITOR')));
CREATE POLICY "tbl_Country_Federation_Periods_delete_admin_editor" ON public."tbl_Country_Federation_Periods" FOR DELETE TO authenticated
USING (EXISTS (SELECT 1 FROM public."tbl_User_Roles" ur WHERE ur."auth_user_id" = auth.uid() AND ur."is_active" = true AND ur."role" IN ('ADMIN', 'EDITOR')));

-- ---------------------------------------------------------------------------
-- 2) Następca kraju w zestawieniach (ta sama wędrówka po tbl_Successions co w 042)
-- ---------------------------------------------------------------------------

-- Od kraju z dnia meczu idziemy po następstwach, które weszły w życie później niż poprzedni krok
-- (Niemcy 1938 → RFN 1945 → Niemcy 1990; Niemcy 2000 zostają Niemcami). Następstwo bez następcy pomijamy.
CREATE OR REPLACE FUNCTION public.football_successor_of(p_country_id uuid, p_date date)
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  WITH RECURSIVE walk AS (
    SELECT p_country_id AS country_id, p_date AS cursor_date, ARRAY[]::uuid[] AS traversed, 0 AS depth

    UNION ALL

    SELECT successor.postcountry_id, successor.effective_date, walk.traversed || successor.id, walk.depth + 1
    FROM walk
    JOIN LATERAL (
      SELECT succession.id, succession.postcountry_id, succession.effective_date
      FROM public."tbl_Successions" AS succession
      WHERE succession.precountry_id = walk.country_id
        AND succession.postcountry_id IS NOT NULL
        AND succession.effective_date IS NOT NULL
        AND succession.effective_date > walk.cursor_date
        AND NOT succession.id = ANY(walk.traversed)
      ORDER BY succession.effective_date ASC, succession.id ASC
      LIMIT 1
    ) AS successor ON true
    WHERE walk.depth < 32
  )
  SELECT country_id FROM walk ORDER BY depth DESC LIMIT 1
$$;

REVOKE ALL ON FUNCTION public.football_successor_of(uuid, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.football_successor_of(uuid, date) TO service_role;

-- ---------------------------------------------------------------------------
-- 3) Konfederacja kraju w danym dniu
-- ---------------------------------------------------------------------------

-- Okres obejmujący dzień (także okres „poza konfederacjami” = NULL), a bez okresu — obecna konfederacja kraju.
CREATE OR REPLACE FUNCTION public.federation_of_country_on(p_country_id uuid, p_date date)
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT CASE WHEN period.id IS NOT NULL THEN period.federation_id ELSE country.federation_id END
  FROM public."tbl_Countries" AS country
  LEFT JOIN LATERAL (
    SELECT p.id, p.federation_id
    FROM public."tbl_Country_Federation_Periods" AS p
    WHERE p.country_id = country.id
      AND (p.valid_from IS NULL OR p.valid_from <= p_date)
      AND p_date <= p.valid_to
    ORDER BY p.valid_to
    LIMIT 1
  ) AS period ON true
  WHERE country.id = p_country_id
$$;

REVOKE ALL ON FUNCTION public.federation_of_country_on(uuid, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.federation_of_country_on(uuid, date) TO service_role;

-- ---------------------------------------------------------------------------
-- 2a) Dotychczasowe funkcje statystyk krajów — ta sama definicja następcy (wyniki bez zmian)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_poland_country_statistics()
RETURNS TABLE (
  country_id uuid,
  country_name text,
  fifa_code text,
  matches bigint,
  wins bigint,
  draws bigint,
  losses bigint,
  goals_for bigint,
  goals_against bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH
  poland_teams AS (
    SELECT team.id
    FROM public."tbl_Teams" AS team
    JOIN public."tbl_Countries" AS country ON country.id = team.country_id
    WHERE team.club_id IS NULL
      AND (
        upper(trim(country.fifa_code::text)) = 'POL'
        OR lower(trim(country.name)) = 'polska'
      )
  ),
  base_matches AS (
    SELECT
      match.id AS match_id,
      match.match_date,
      opponent.country_id AS original_country_id,
      CASE
        WHEN match.home_team_id IN (SELECT id FROM poland_teams) THEN match.home_goals
        ELSE match.away_goals
      END AS poland_goals,
      CASE
        WHEN match.home_team_id IN (SELECT id FROM poland_teams) THEN match.away_goals
        ELSE match.home_goals
      END AS opponent_goals
    FROM public."tbl_Matches" AS match
    JOIN public."tbl_Teams" AS opponent
      ON opponent.id = CASE
        WHEN match.home_team_id IN (SELECT id FROM poland_teams) THEN match.away_team_id
        ELSE match.home_team_id
      END
    WHERE match.editorial_status = 'VERIFIED'
      AND match.match_status = 'FINISHED'
      AND match.result_type IS DISTINCT FROM 'WALKOVER'
      AND opponent.club_id IS NULL
      AND opponent.country_id IS NOT NULL
      AND (
        match.home_team_id IN (SELECT id FROM poland_teams)
        OR match.away_team_id IN (SELECT id FROM poland_teams)
      )
  ),
  resolved_matches AS (
    SELECT
      base.match_id,
      public.football_successor_of(base.original_country_id, base.match_date) AS resolved_country_id,
      base.poland_goals,
      base.opponent_goals
    FROM base_matches AS base
  )
  SELECT
    country.id AS country_id,
    country.name AS country_name,
    trim(country.fifa_code::text) AS fifa_code,
    count(*) AS matches,
    count(*) FILTER (
      WHERE resolved.poland_goals > resolved.opponent_goals
    ) AS wins,
    count(*) FILTER (
      WHERE resolved.poland_goals = resolved.opponent_goals
    ) AS draws,
    count(*) FILTER (
      WHERE resolved.poland_goals < resolved.opponent_goals
    ) AS losses,
    sum(resolved.poland_goals)::bigint AS goals_for,
    sum(resolved.opponent_goals)::bigint AS goals_against
  FROM resolved_matches AS resolved
  JOIN public."tbl_Countries" AS country ON country.id = resolved.resolved_country_id
  GROUP BY country.id, country.name, country.fifa_code
  ORDER BY country.name;
$$;

REVOKE ALL ON FUNCTION public.get_poland_country_statistics() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_poland_country_statistics() TO service_role;

CREATE OR REPLACE FUNCTION public.get_poland_match_ids_for_football_country(
  p_country_id uuid
)
RETURNS TABLE (match_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH
  poland_teams AS (
    SELECT team.id
    FROM public."tbl_Teams" AS team
    JOIN public."tbl_Countries" AS country ON country.id = team.country_id
    WHERE team.club_id IS NULL
      AND (
        upper(trim(country.fifa_code::text)) = 'POL'
        OR lower(trim(country.name)) = 'polska'
      )
  ),
  base_matches AS (
    SELECT
      match.id AS match_id,
      match.match_date,
      opponent.country_id AS original_country_id
    FROM public."tbl_Matches" AS match
    JOIN public."tbl_Teams" AS opponent
      ON opponent.id = CASE
        WHEN match.home_team_id IN (SELECT id FROM poland_teams) THEN match.away_team_id
        ELSE match.home_team_id
      END
    WHERE match.editorial_status = 'VERIFIED'
      AND match.match_status = 'FINISHED'
      AND match.result_type IS DISTINCT FROM 'WALKOVER'
      AND opponent.club_id IS NULL
      AND opponent.country_id IS NOT NULL
      AND (
        match.home_team_id IN (SELECT id FROM poland_teams)
        OR match.away_team_id IN (SELECT id FROM poland_teams)
      )
  )
  SELECT base.match_id
  FROM base_matches AS base
  WHERE public.football_successor_of(base.original_country_id, base.match_date) = p_country_id
  ORDER BY base.match_id;
$$;

REVOKE ALL ON FUNCTION public.get_poland_match_ids_for_football_country(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_poland_match_ids_for_football_country(uuid) TO service_role;

-- ---------------------------------------------------------------------------
-- 4) Katalog meczów: kraj rywala, jego następca i konfederacja rywala z dnia meczu
-- ---------------------------------------------------------------------------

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
    )
  ),
  federation_dict AS (
    SELECT (row_number() OVER (ORDER BY federation.short_name) - 1)::int AS idx, federation.id, federation.short_name, federation.full_name
    FROM public."tbl_Federations" AS federation
    WHERE federation.id IN (SELECT opponent_federation_id FROM match_opponent)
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
    -- 069: [id, name, fifa_code] — kraje rozegrania; od 070 także kraje rywali i ich następcy.
    'countries', (SELECT COALESCE(jsonb_agg(jsonb_build_array(id, name, fifa_code) ORDER BY idx), '[]'::jsonb) FROM country_dict),
    -- 070: [short_name, full_name] — konfederacje rywali z dnia meczu.
    'federations', (SELECT COALESCE(jsonb_agg(jsonb_build_array(short_name, full_name) ORDER BY idx), '[]'::jsonb) FROM federation_dict),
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

COMMIT;
