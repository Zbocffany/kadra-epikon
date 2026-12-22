-- 101_competition_editions.sql
--
-- Edycje rozgrywek (decyzje użytkownika 2026-12-22, rotacja „w edycji”): MŚ, ME i Liga Narodów. Edycja = rozgrywki
-- + oficjalny rok; jedna edycja obejmuje eliminacje, baraże i turniej finałowy (granicę faz liczy kod z etapu).
-- W bazie tylko rozgrywki i rok — nazwy („Mistrzostwa Europy 2024”) i skróty („ME 2024”, „LN 2024/25”) buduje kod.
-- Towarzyskie, Nieoficjalne i Igrzyska Olimpijskie — bez edycji (IO: §23, w rotacji jak towarzyskie).
--
--   tbl_Competition_Editions (id, competition_id, year) — unikalne (competition_id, year). Euro 2020 = rok 2020
--   (finały w 2021), Liga Narodów 2024/25 = rok 2024.
--   tbl_Matches.edition_id uuid NULL → tbl_Competition_Editions (ON DELETE RESTRICT), indeks.
--
-- Rok edycji z reguły (competition_edition_year):
--   MŚ / ME, eliminacje i baraże — najbliższy rok turnieju nie wcześniejszy niż rok meczu
--     (MŚ: 1930, 1934, 1938, 1950 + 4n; ME: 1960 + 4n);
--   MŚ / ME, turniej finałowy — rok meczu (wyjątek: finały ME w 2021 = ME 2020);
--   Liga Narodów — rok parzysty: rok meczu, nieparzysty: rok meczu − 1.
--
-- Trigger trg_tbl_Matches_edition (BEFORE INSERT / UPDATE, wiersz): puste edition_id — wylicza edycję i w razie potrzeby
-- dopisuje ją do słownika; zmiana rozgrywek, etapu albo daty bez zmiany edycji — wylicza od nowa (mecz zmieniony
-- na towarzyski traci edycję). Edycja innych rozgrywek niż mecz — błąd. Ręczny wybór edycji (formularz admina)
-- zostaje, dopóki nie zmienią się rozgrywki, etap ani data.
--
-- get_public_match_catalog() (098) — format 6 w rejestrze: w krotce meczu nowe pole NA KOŃCU (editionYear).
--   Klient sprzed zmiany czyta 27 pierwszych pól.
--
-- RLS + polityki admin/editor + trigger wersji public cache na nowej tabeli (§3); na końcu podbicie wersji.

BEGIN;

CREATE TABLE IF NOT EXISTS public."tbl_Competition_Editions" (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  competition_id uuid NOT NULL,
  year smallint NOT NULL,
  CONSTRAINT "tbl_Competition_Editions_pkey" PRIMARY KEY (id),
  CONSTRAINT "tbl_Competition_Editions_competition_id_fkey"
    FOREIGN KEY (competition_id) REFERENCES public."tbl_Competitions" (id) ON DELETE CASCADE,
  CONSTRAINT "uq_tbl_Competition_Editions_competition_year" UNIQUE (competition_id, year),
  CONSTRAINT "chk_tbl_Competition_Editions_year" CHECK (year BETWEEN 1900 AND 2100)
);

COMMENT ON TABLE public."tbl_Competition_Editions" IS
  'Edycje MŚ, ME i Ligi Narodów: rozgrywki + oficjalny rok (Euro 2020 = 2020, LN 2024/25 = 2024). Nazwy i skróty buduje kod.';

DROP TRIGGER IF EXISTS "trg_public_cache_version_competition_editions" ON public."tbl_Competition_Editions";
CREATE TRIGGER "trg_public_cache_version_competition_editions"
AFTER INSERT OR UPDATE OR DELETE ON public."tbl_Competition_Editions"
FOR EACH STATEMENT
EXECUTE FUNCTION public.bump_public_cache_version();

ALTER TABLE public."tbl_Competition_Editions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."tbl_Competition_Editions" FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tbl_Competition_Editions_select_admin_editor" ON public."tbl_Competition_Editions";
DROP POLICY IF EXISTS "tbl_Competition_Editions_insert_admin_editor" ON public."tbl_Competition_Editions";
DROP POLICY IF EXISTS "tbl_Competition_Editions_update_admin_editor" ON public."tbl_Competition_Editions";
DROP POLICY IF EXISTS "tbl_Competition_Editions_delete_admin_editor" ON public."tbl_Competition_Editions";

CREATE POLICY "tbl_Competition_Editions_select_admin_editor" ON public."tbl_Competition_Editions" FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public."tbl_User_Roles" ur WHERE ur."auth_user_id" = auth.uid() AND ur."is_active" = true AND ur."role" IN ('ADMIN', 'EDITOR')));
CREATE POLICY "tbl_Competition_Editions_insert_admin_editor" ON public."tbl_Competition_Editions" FOR INSERT TO authenticated
WITH CHECK (EXISTS (SELECT 1 FROM public."tbl_User_Roles" ur WHERE ur."auth_user_id" = auth.uid() AND ur."is_active" = true AND ur."role" IN ('ADMIN', 'EDITOR')));
CREATE POLICY "tbl_Competition_Editions_update_admin_editor" ON public."tbl_Competition_Editions" FOR UPDATE TO authenticated
USING (EXISTS (SELECT 1 FROM public."tbl_User_Roles" ur WHERE ur."auth_user_id" = auth.uid() AND ur."is_active" = true AND ur."role" IN ('ADMIN', 'EDITOR')))
WITH CHECK (EXISTS (SELECT 1 FROM public."tbl_User_Roles" ur WHERE ur."auth_user_id" = auth.uid() AND ur."is_active" = true AND ur."role" IN ('ADMIN', 'EDITOR')));
CREATE POLICY "tbl_Competition_Editions_delete_admin_editor" ON public."tbl_Competition_Editions" FOR DELETE TO authenticated
USING (EXISTS (SELECT 1 FROM public."tbl_User_Roles" ur WHERE ur."auth_user_id" = auth.uid() AND ur."is_active" = true AND ur."role" IN ('ADMIN', 'EDITOR')));

ALTER TABLE public."tbl_Matches" ADD COLUMN IF NOT EXISTS edition_id uuid;

ALTER TABLE public."tbl_Matches" DROP CONSTRAINT IF EXISTS "tbl_Matches_edition_id_fkey";
ALTER TABLE public."tbl_Matches"
  ADD CONSTRAINT "tbl_Matches_edition_id_fkey"
  FOREIGN KEY (edition_id) REFERENCES public."tbl_Competition_Editions" (id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS "idx_tbl_Matches_edition_id" ON public."tbl_Matches" (edition_id);

COMMENT ON COLUMN public."tbl_Matches".edition_id IS
  'Edycja MŚ / ME / LN (eliminacje, baraże i finały jednej edycji). Puste wypełnia trigger z rozgrywek, etapu i daty; towarzyskie i IO bez edycji.';

-- Rok edycji z nazw rozgrywek i etapu oraz daty meczu; NULL = rozgrywki bez edycji.
CREATE OR REPLACE FUNCTION public.competition_edition_year(p_competition text, p_level text, p_date date)
RETURNS smallint
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT (
    CASE
      WHEN p_competition = 'Mistrzostwa Świata' THEN
        CASE
          WHEN p_level IN ('Eliminacje', 'Baraż') THEN
            CASE
              WHEN y <= 1930 THEN 1930
              WHEN y <= 1934 THEN 1934
              WHEN y <= 1938 THEN 1938
              ELSE 1950 + 4 * GREATEST(0, CEIL((y - 1950) / 4.0)::int)
            END
          ELSE y
        END
      WHEN p_competition = 'Mistrzostwa Europy' THEN
        CASE
          WHEN p_level IN ('Eliminacje', 'Baraż') THEN 1960 + 4 * GREATEST(0, CEIL((y - 1960) / 4.0)::int)
          WHEN y = 2021 THEN 2020
          ELSE y
        END
      WHEN p_competition = 'Liga Narodów' THEN y - (y % 2)
    END
  )::smallint
  FROM (SELECT EXTRACT(YEAR FROM p_date)::int AS y) AS d
$$;

REVOKE ALL ON FUNCTION public.competition_edition_year(text, text, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.competition_edition_year(text, text, date) TO service_role;

-- Słownik edycji z istniejących meczów i przypisanie meczów.
INSERT INTO public."tbl_Competition_Editions" (competition_id, year)
SELECT DISTINCT m.competition_id, public.competition_edition_year(c.name, l.name, m.match_date)
FROM public."tbl_Matches" AS m
JOIN public."tbl_Competitions" AS c ON c.id = m.competition_id
LEFT JOIN public."tbl_Match_Levels" AS l ON l.id = m.match_level_id
WHERE public.competition_edition_year(c.name, l.name, m.match_date) IS NOT NULL
ON CONFLICT (competition_id, year) DO NOTHING;

UPDATE public."tbl_Matches" AS m
SET edition_id = derived.edition_id
FROM (
  SELECT mm.id, edition.id AS edition_id
  FROM public."tbl_Matches" AS mm
  JOIN public."tbl_Competitions" AS c ON c.id = mm.competition_id
  LEFT JOIN public."tbl_Match_Levels" AS l ON l.id = mm.match_level_id
  JOIN public."tbl_Competition_Editions" AS edition
    ON edition.competition_id = mm.competition_id
   AND edition.year = public.competition_edition_year(c.name, l.name, mm.match_date)
) AS derived
WHERE derived.id = m.id
  AND m.edition_id IS DISTINCT FROM derived.edition_id;

-- Edycja meczu: wyliczana, gdy pusta albo gdy zmieniły się rozgrywki / etap / data (a edycja nie).
CREATE OR REPLACE FUNCTION public.set_match_edition()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_year smallint;
  v_edition_competition uuid;
BEGIN
  IF NEW.edition_id IS NULL
     OR (
       TG_OP = 'UPDATE'
       AND NEW.edition_id IS NOT DISTINCT FROM OLD.edition_id
       AND (
         NEW.competition_id IS DISTINCT FROM OLD.competition_id
         OR NEW.match_level_id IS DISTINCT FROM OLD.match_level_id
         OR NEW.match_date IS DISTINCT FROM OLD.match_date
       )
     )
  THEN
    SELECT public.competition_edition_year(c.name, l.name, NEW.match_date)
    INTO v_year
    FROM public."tbl_Competitions" AS c
    LEFT JOIN public."tbl_Match_Levels" AS l ON l.id = NEW.match_level_id
    WHERE c.id = NEW.competition_id;

    IF v_year IS NULL THEN
      NEW.edition_id := NULL;
    ELSE
      INSERT INTO public."tbl_Competition_Editions" (competition_id, year)
      VALUES (NEW.competition_id, v_year)
      ON CONFLICT (competition_id, year) DO NOTHING;

      SELECT e.id INTO NEW.edition_id
      FROM public."tbl_Competition_Editions" AS e
      WHERE e.competition_id = NEW.competition_id AND e.year = v_year;
    END IF;
  ELSE
    SELECT e.competition_id INTO v_edition_competition
    FROM public."tbl_Competition_Editions" AS e
    WHERE e.id = NEW.edition_id;

    IF v_edition_competition IS DISTINCT FROM NEW.competition_id THEN
      RAISE EXCEPTION 'Edycja należy do innych rozgrywek niż mecz.'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.set_match_edition() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS "trg_tbl_Matches_edition" ON public."tbl_Matches";
CREATE TRIGGER "trg_tbl_Matches_edition"
BEFORE INSERT OR UPDATE OF competition_id, match_level_id, match_date, edition_id ON public."tbl_Matches"
FOR EACH ROW
EXECUTE FUNCTION public.set_match_edition();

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

-- Wymuszenie odświeżenia cache publicznych danych (klucze getPublicCacheKey zawierają wersję).
INSERT INTO public."tbl_Public_Cache_Version" ("cache_key", "version", "updated_at")
VALUES ('global', 1, now())
ON CONFLICT ("cache_key") DO UPDATE
  SET "version" = public."tbl_Public_Cache_Version"."version" + 1,
      "updated_at" = now();

COMMIT;
