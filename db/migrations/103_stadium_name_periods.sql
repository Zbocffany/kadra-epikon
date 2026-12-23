-- 103_stadium_name_periods.sql
--
-- Dawne nazwy i krótkie nazwy stadionów (decyzje użytkownika 2026-12-20 i 2026-12-23, TODO 1d).
--
-- Stadion to jeden wpis przez całą historię obiektu; tbl_Stadiums.name to obecna (najnowsza) nazwa — bez nazw
-- sponsorskich (Westfalenstadion, nie Signal Iduna Park). Obiekt przebudowany etapami, na którym cały czas grano,
-- to ten sam wpis (Legia); wyburzony i zbudowany od nowa — osobny wpis (Lubin), chyba że zachował nazwę (Wembley).
--
--   tbl_Stadiums.short_name — krótka nazwa (do 30 znaków; NULL = pełna) do tabel na telefonie, wykresów i filtrów.
--     Wymagana przy nazwach dłuższych niż 30 znaków — pilnuje formularz admina i Kontrole (bez CHECK w bazie, żeby
--     migracja nie wymagała uzupełnienia nazw od razu).
--   tbl_Stadium_Name_Periods (stadium_id, name, short_name, note, valid_from, valid_to) — wcześniejsze nazwy z okresami
--     jak u klubów (071): valid_from NULL = od początku, valid_to wymagane, obie daty włącznie; okresy jednego stadionu
--     nie mogą na siebie nachodzić (trigger). short_name okresu — krótka wersja tej dawnej nazwy (NULL = jej pełna
--     nazwa, nigdy dzisiejsza krótka). note — uwaga o obiekcie z tego okresu, np. „stary stadion, rozebrany w 2003 r.”
--     (okres może mieć tę samą nazwę co obecna — tylko po to, żeby strona meczu pokazała uwagę; statystyki się nie dzielą).
--     Nazwy sponsorskie nie trafiają do okresów.
--   stadium_name_on(stadion, dzień) — nazwa stadionu w danym dniu (service_role), jak club_name_on.
--
-- get_public_match_catalog() (101) — format 7 w rejestrze: słownik stadionów [id, name, short_name, periods];
--   krotki meczów bez zmian. Klient sprzed zmiany czyta [id, name].
-- get_public_search_index() (074) — format 3: w krotce stadionu na końcu dawne nazwy (wyszukiwarka znajduje „Heysel”).
--
-- RLS + polityki admin/editor + trigger wersji public cache na nowej tabeli (§3); na końcu podbicie wersji.

BEGIN;

ALTER TABLE public."tbl_Stadiums" ADD COLUMN IF NOT EXISTS short_name text NULL;

ALTER TABLE public."tbl_Stadiums" DROP CONSTRAINT IF EXISTS "chk_tbl_Stadiums_short_name";
ALTER TABLE public."tbl_Stadiums"
  ADD CONSTRAINT "chk_tbl_Stadiums_short_name"
  CHECK (short_name IS NULL OR (btrim(short_name) <> '' AND char_length(short_name) <= 30));

COMMENT ON COLUMN public."tbl_Stadiums".short_name IS
  'Krótka nazwa (do 30 znaków; NULL = pełna) — tabele na telefonie, wykresy, filtry. Wymagana przy nazwach ponad 30 znaków (formularz admina, Kontrole).';

CREATE TABLE IF NOT EXISTS public."tbl_Stadium_Name_Periods" (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  stadium_id uuid NOT NULL,
  name text NOT NULL,
  short_name text NULL,
  note text NULL,
  valid_from date NULL,
  valid_to date NOT NULL,
  CONSTRAINT "tbl_Stadium_Name_Periods_pkey" PRIMARY KEY (id),
  CONSTRAINT "tbl_Stadium_Name_Periods_stadium_id_fkey"
    FOREIGN KEY (stadium_id) REFERENCES public."tbl_Stadiums" (id) ON DELETE CASCADE,
  CONSTRAINT "chk_tbl_Stadium_Name_Periods_name" CHECK (btrim(name) <> ''),
  CONSTRAINT "chk_tbl_Stadium_Name_Periods_short_name"
    CHECK (short_name IS NULL OR (btrim(short_name) <> '' AND char_length(short_name) <= 30)),
  CONSTRAINT "chk_tbl_Stadium_Name_Periods_note" CHECK (note IS NULL OR btrim(note) <> ''),
  CONSTRAINT "chk_tbl_Stadium_Name_Periods_range" CHECK (valid_from IS NULL OR valid_from <= valid_to)
);

COMMENT ON TABLE public."tbl_Stadium_Name_Periods" IS
  'Dawne nazwy stadionu z okresami (obecna = tbl_Stadiums.name); obie daty włącznie, valid_from NULL = od początku. Bez nazw sponsorskich.';

CREATE INDEX IF NOT EXISTS "idx_tbl_Stadium_Name_Periods_stadium_to"
  ON public."tbl_Stadium_Name_Periods" (stadium_id, valid_to);

CREATE OR REPLACE FUNCTION public.check_stadium_name_period_overlap()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public."tbl_Stadium_Name_Periods" AS other
    WHERE other.stadium_id = NEW.stadium_id
      AND other.id <> NEW.id
      AND daterange(other.valid_from, other.valid_to, '[]') && daterange(NEW.valid_from, NEW.valid_to, '[]')
  ) THEN
    RAISE EXCEPTION 'Okresy nazw stadionu nie mogą na siebie nachodzić.'
      USING ERRCODE = '23P01';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.check_stadium_name_period_overlap() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS "trg_tbl_Stadium_Name_Periods_no_overlap" ON public."tbl_Stadium_Name_Periods";
CREATE TRIGGER "trg_tbl_Stadium_Name_Periods_no_overlap"
BEFORE INSERT OR UPDATE ON public."tbl_Stadium_Name_Periods"
FOR EACH ROW
EXECUTE FUNCTION public.check_stadium_name_period_overlap();

DROP TRIGGER IF EXISTS "trg_public_cache_version_stadium_name_periods" ON public."tbl_Stadium_Name_Periods";
CREATE TRIGGER "trg_public_cache_version_stadium_name_periods"
AFTER INSERT OR UPDATE OR DELETE ON public."tbl_Stadium_Name_Periods"
FOR EACH STATEMENT
EXECUTE FUNCTION public.bump_public_cache_version();

ALTER TABLE public."tbl_Stadium_Name_Periods" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."tbl_Stadium_Name_Periods" FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tbl_Stadium_Name_Periods_select_admin_editor" ON public."tbl_Stadium_Name_Periods";
DROP POLICY IF EXISTS "tbl_Stadium_Name_Periods_insert_admin_editor" ON public."tbl_Stadium_Name_Periods";
DROP POLICY IF EXISTS "tbl_Stadium_Name_Periods_update_admin_editor" ON public."tbl_Stadium_Name_Periods";
DROP POLICY IF EXISTS "tbl_Stadium_Name_Periods_delete_admin_editor" ON public."tbl_Stadium_Name_Periods";

CREATE POLICY "tbl_Stadium_Name_Periods_select_admin_editor" ON public."tbl_Stadium_Name_Periods" FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public."tbl_User_Roles" ur WHERE ur."auth_user_id" = auth.uid() AND ur."is_active" = true AND ur."role" IN ('ADMIN', 'EDITOR')));
CREATE POLICY "tbl_Stadium_Name_Periods_insert_admin_editor" ON public."tbl_Stadium_Name_Periods" FOR INSERT TO authenticated
WITH CHECK (EXISTS (SELECT 1 FROM public."tbl_User_Roles" ur WHERE ur."auth_user_id" = auth.uid() AND ur."is_active" = true AND ur."role" IN ('ADMIN', 'EDITOR')));
CREATE POLICY "tbl_Stadium_Name_Periods_update_admin_editor" ON public."tbl_Stadium_Name_Periods" FOR UPDATE TO authenticated
USING (EXISTS (SELECT 1 FROM public."tbl_User_Roles" ur WHERE ur."auth_user_id" = auth.uid() AND ur."is_active" = true AND ur."role" IN ('ADMIN', 'EDITOR')))
WITH CHECK (EXISTS (SELECT 1 FROM public."tbl_User_Roles" ur WHERE ur."auth_user_id" = auth.uid() AND ur."is_active" = true AND ur."role" IN ('ADMIN', 'EDITOR')));
CREATE POLICY "tbl_Stadium_Name_Periods_delete_admin_editor" ON public."tbl_Stadium_Name_Periods" FOR DELETE TO authenticated
USING (EXISTS (SELECT 1 FROM public."tbl_User_Roles" ur WHERE ur."auth_user_id" = auth.uid() AND ur."is_active" = true AND ur."role" IN ('ADMIN', 'EDITOR')));

-- Nazwa stadionu w danym dniu: okres obejmujący dzień, a bez okresu — obecna nazwa.
CREATE OR REPLACE FUNCTION public.stadium_name_on(p_stadium_id uuid, p_date date)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(period.name, stadium.name)
  FROM public."tbl_Stadiums" AS stadium
  LEFT JOIN LATERAL (
    SELECT p.name
    FROM public."tbl_Stadium_Name_Periods" AS p
    WHERE p.stadium_id = stadium.id
      AND (p.valid_from IS NULL OR p.valid_from <= p_date)
      AND p_date <= p.valid_to
    ORDER BY p.valid_to
    LIMIT 1
  ) AS period ON true
  WHERE stadium.id = p_stadium_id
$$;

REVOKE ALL ON FUNCTION public.stadium_name_on(uuid, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.stadium_name_on(uuid, date) TO service_role;

-- Katalog meczów (101) — zmienione tylko stadium_dict i słownik 'stadiums' (format 7).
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
    SELECT (row_number() OVER (ORDER BY stadium.id) - 1)::int AS idx, stadium.id, stadium.name, stadium.short_name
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
    -- 103: [id, name, short_name, periods] — krótka nazwa (NULL = pełna) i dawne nazwy z okresami
    -- [name, short_name, valid_from, valid_to, note] od najstarszej (NULL = brak okresów); nazwę z dnia meczu wybiera klient.
    'stadiums', (
      SELECT COALESCE(jsonb_agg(jsonb_build_array(stadium.id, stadium.name, stadium.short_name, periods.list) ORDER BY stadium.idx), '[]'::jsonb)
      FROM stadium_dict AS stadium
      LEFT JOIN LATERAL (
        SELECT jsonb_agg(jsonb_build_array(p.name, p.short_name, p.valid_from, p.valid_to, p.note) ORDER BY p.valid_to) AS list
        FROM public."tbl_Stadium_Name_Periods" AS p
        WHERE p.stadium_id = stadium.id
      ) AS periods ON true
    ),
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

-- Indeks wyszukiwarki (074) — zmieniony tylko słownik 'stadiums' (format 3).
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
    -- 103: na końcu dawne nazwy stadionu „|” albo NULL (okres z tą samą nazwą co obecna — tylko uwaga o obiekcie — pomijany).
    'stadiums', (
      SELECT COALESCE(jsonb_agg(jsonb_build_array(stadium.id, stadium.name, city.city_name, trim(country.fifa_code::text), vs.weight, former.names)), '[]'::jsonb)
      FROM venue_stadiums AS vs
      JOIN public."tbl_Stadiums" AS stadium ON stadium.id = vs.stadium_id
      LEFT JOIN public."tbl_Cities" AS city ON city.id = stadium.stadium_city_id
      LEFT JOIN public."tbl_Countries" AS country ON country.id = city.current_country_id
      LEFT JOIN (
        SELECT p.stadium_id, string_agg(DISTINCT p.name, '|') AS names
        FROM public."tbl_Stadium_Name_Periods" AS p
        JOIN public."tbl_Stadiums" AS owner ON owner.id = p.stadium_id
        WHERE p.name <> owner.name
        GROUP BY p.stadium_id
      ) AS former ON former.stadium_id = stadium.id
    )
  )
$$;

REVOKE ALL ON FUNCTION public.get_public_search_index() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_search_index() TO service_role;

-- Wymuszenie odświeżenia cache publicznych danych (klucze getPublicCacheKey zawierają wersję).
INSERT INTO public."tbl_Public_Cache_Version" ("cache_key", "version", "updated_at")
VALUES ('global', 1, now())
ON CONFLICT ("cache_key") DO UPDATE
  SET "version" = public."tbl_Public_Cache_Version"."version" + 1,
      "updated_at" = now();

COMMIT;
