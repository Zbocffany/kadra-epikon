-- 063: wspólna warstwa danych publicznych (Kadra V2) — katalog meczów, dane piłkarzy, statystyki roczne.
--
-- 1) Reguła widoczności (decyzja z 2026-11-26), w jednym miejscu:
--      is_public_match       — mecz widoczny publicznie: status redakcyjny COMPLETE/VERIFIED
--                              albo mecz zaplanowany (SCHEDULED, zakładka „Najbliższe”);
--      is_public_stats_match — mecz liczony do statystyk: COMPLETE/VERIFIED i już nie SCHEDULED.
--    Mecze DRAFT / PARTIAL nie pojawiają się nigdzie w części publicznej.
--
-- 2) v_public_matches — publiczne mecze z numerem idx (ORDER BY match_date, id).
--    Numer jest wspólny dla wszystkich zbiorów danych z tej samej wersji: fakty (np. występy)
--    wskazują mecz numerem z katalogu, zamiast powtarzać jego opis w każdej paczce.
--
-- 3) Funkcje zbiorów danych (wywołuje je tylko serwer, rola service_role). Każda zwraca "version" —
--    wersję public cache odczytaną w tej samej migawce co dane. Zbiory o tej samej wersji są ze sobą spójne
--    (te same mecze, te same numery), więc przeglądarka może je łączyć.
--
--    get_public_match_catalog():
--      { version,
--        countries:    [[id, name], ...]             -- kraje miejsc meczów
--        cities:       [[id, name], ...]
--        stadiums:     [[id, name], ...]
--        teams:        [[name, fifa_code], ...]
--        competitions: [name, ...]
--        levels:       [name, ...]
--        matches: [[id, date, time, match_status, result_type, editorial_status,
--                   competitionIdx, levelIdx, homeTeamIdx, awayTeamIdx, polandSide,
--                   home_goals, away_goals, home_shootout_goals, away_shootout_goals,
--                   walkoverWinnerSide, cityIdx, stadiumIdx, venueCountryIdx, polandVenue,
--                   attendance, polandCoachNames, isStatsMatch], ...] }
--        polandSide / walkoverWinnerSide: 1 = gospodarz, 2 = gość, 0 = brak
--        polandVenue (z perspektywy Polski): 0 = nieznane, 1 = dom, 2 = wyjazd, 3 = neutralny
--
--    get_public_players_data():
--      { version, countries: [[name, fifa_code], ...],
--        poland: { people, facts }, rivals: { people, facts } }
--        people: jak w get_public_players_payload (062), indeksy osób osobno w każdej części
--        facts:  [personIdx, matchIdx (katalog), side, flags, goals, assists, yellow, red, minutes, secondYellow]
--        Reguły występów, flag i list osób bez zmian względem 062, tylko na meczach is_public_stats_match.
--
--    get_public_match_year_stats():
--      { version, coaches, topAppearances, topScorers: [[year, personId, name, count], ...] }
--        Jak statystyki roczne z get_admin_matches_list (055), tylko na meczach is_public_stats_match.
--
-- Brak nowych tabel (bez nowych triggerów). Indeks na kolumnach warunku widoczności.

BEGIN;

CREATE OR REPLACE FUNCTION public.is_public_match(p_editorial_status text, p_match_status text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT COALESCE(p_editorial_status IN ('COMPLETE', 'VERIFIED'), false)
      OR COALESCE(p_match_status = 'SCHEDULED', false)
$$;

CREATE OR REPLACE FUNCTION public.is_public_stats_match(p_editorial_status text, p_match_status text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT COALESCE(p_editorial_status IN ('COMPLETE', 'VERIFIED'), false)
     AND COALESCE(p_match_status <> 'SCHEDULED', true)
$$;

CREATE INDEX IF NOT EXISTS idx_tbl_matches_editorial_status_match_status
  ON public."tbl_Matches" (editorial_status, match_status);

CREATE OR REPLACE VIEW public.v_public_matches
WITH (security_invoker = true)
AS
SELECT
  (row_number() OVER (ORDER BY match.match_date, match.id) - 1)::int AS idx,
  match.id,
  match.match_date,
  match.match_time,
  match.match_status::text AS match_status,
  match.result_type::text AS result_type,
  match.editorial_status::text AS editorial_status,
  match.competition_id,
  match.match_level_id,
  match.home_team_id,
  match.away_team_id,
  match.home_goals,
  match.away_goals,
  match.home_shootout_goals,
  match.away_shootout_goals,
  match.walkover_winner_team_id,
  match.match_city_id,
  match.match_stadium_id,
  match.attendance,
  public.is_public_stats_match(match.editorial_status::text, match.match_status::text) AS is_stats_match
FROM public."tbl_Matches" AS match
WHERE public.is_public_match(match.editorial_status::text, match.match_status::text);

REVOKE ALL ON public.v_public_matches FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.v_public_matches TO service_role;

-- ---------------------------------------------------------------------------
-- Katalog meczów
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
  country_dict AS (
    SELECT (row_number() OVER (ORDER BY country.id) - 1)::int AS idx, country.id, country.name
    FROM public."tbl_Countries" AS country
    WHERE country.id IN (SELECT venue_country_id FROM match_base)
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
    'countries', (SELECT COALESCE(jsonb_agg(jsonb_build_array(id, name) ORDER BY idx), '[]'::jsonb) FROM country_dict),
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
            m.is_stats_match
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
    )
  )
$$;

REVOKE ALL ON FUNCTION public.get_public_match_catalog() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_match_catalog() TO service_role;

-- ---------------------------------------------------------------------------
-- Piłkarze Polski i rywali
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_public_players_data()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  -- Budowa odporna na złe szacunki planera: pośrednie wyniki liczone raz (MATERIALIZED),
  -- złączenia tylko z tabelami po indeksach, numery osób z dense_rank() zamiast złączeń między CTE.
  WITH
  poland_country AS (
    SELECT id FROM public."tbl_Countries" WHERE name ILIKE 'Polska' LIMIT 1
  ),
  -- Mecze liczone do statystyk, z drużyną Polski (bez walkowerów — jak 062).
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
  poland_flags AS MATERIALIZED (
    SELECT
      mp.person_id,
      bool_or(mp.team_id = mpol.poland_team_id) AS has_represented_poland,
      bool_or(
        mp.team_id IS NOT NULL
        AND mp.team_id <> mpol.poland_team_id
        AND (
          mp.is_starting IS TRUE
          OR EXISTS (
            SELECT 1
            FROM public."tbl_Match_Events" AS event
            WHERE event.match_id = mp.match_id
              AND event.event_type::text = 'SUBSTITUTION'
              AND event.secondary_person_id = mp.person_id
          )
        )
      ) AS has_played_against_poland
    FROM public."tbl_Match_Participants" AS mp
    JOIN match_poland AS mpol ON mpol.match_id = mp.match_id
    WHERE mp.role::text = 'PLAYER'
      AND mpol.poland_team_id IS NOT NULL
    GROUP BY mp.person_id
  ),
  facts AS MATERIALIZED (
    SELECT
      f.person_id,
      f.is_poland_player,
      f.is_starting,
      f.played,
      f.is_captain,
      f.goal_count,
      f.assist_count,
      f.yellow_card_count,
      f.red_card_count,
      f.minute_count,
      f.second_yellow_card_count,
      mpol.idx AS match_idx,
      CASE WHEN f.team_id = mpol.home_team_id THEN 1 WHEN f.team_id = mpol.away_team_id THEN 2 ELSE 0 END AS side,
      CASE WHEN f.is_poland_player THEN 'poland' ELSE 'rivals' END AS part
    FROM public.v_player_match_facts AS f
    JOIN match_poland AS mpol ON mpol.match_id = f.match_id
  ),
  -- Części jak dotychczasowy widok: Polska = reprezentanci z wierszami po stronie Polski,
  -- Rywale = zawodnicy, którzy zagrali przeciw Polsce (wiersze po stronie rywala).
  part_facts AS MATERIALIZED (
    SELECT
      f.*,
      flags.has_represented_poland,
      flags.has_played_against_poland,
      (dense_rank() OVER (PARTITION BY f.part ORDER BY f.person_id) - 1)::int AS person_idx
    FROM facts AS f
    JOIN poland_flags AS flags ON flags.person_id = f.person_id
    WHERE (f.part = 'poland' AND flags.has_represented_poland)
       OR (f.part = 'rivals' AND flags.has_played_against_poland)
  ),
  part_people AS MATERIALIZED (
    SELECT DISTINCT part, person_id, person_idx, has_represented_poland, has_played_against_poland
    FROM part_facts
  ),
  people_base AS MATERIALIZED (
    SELECT
      pp.part,
      pp.person_idx,
      person.id,
      person.first_name,
      person.last_name,
      person.nickname,
      person.birth_date,
      person.death_date,
      -- Jak resolveCityCountry(): historyczny = okres z dnia urodzenia, inaczej aktualny;
      -- aktualny = okres otwarty, inaczej najpóźniejszy; bez okresów = fallback.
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
      (CASE WHEN pp.has_represented_poland THEN 1 ELSE 0 END)
        | (CASE WHEN pp.has_played_against_poland THEN 2 ELSE 0 END)
        | (CASE WHEN person.is_active IS TRUE THEN 4 ELSE 0 END) AS poland_bits
    FROM part_people AS pp
    JOIN public."tbl_People" AS person ON person.id = pp.person_id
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
  ),
  people_by_part AS (
    SELECT
      pb.part,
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
          pb.poland_bits
        )
        ORDER BY pb.person_idx
      ) AS people
    FROM people_base AS pb
    GROUP BY pb.part
  ),
  facts_by_part AS (
    SELECT
      f.part,
      jsonb_agg(
        jsonb_build_array(
          f.person_idx,
          f.match_idx,
          f.side,
          (CASE WHEN f.is_starting IS TRUE THEN 1 ELSE 0 END)
            | (CASE WHEN f.is_starting IS NULL THEN 2 ELSE 0 END)
            | (CASE WHEN f.played THEN 4 ELSE 0 END)
            | (CASE WHEN f.is_poland_player THEN 8 ELSE 0 END)
            | (CASE WHEN f.is_captain THEN 16 ELSE 0 END),
          f.goal_count,
          f.assist_count,
          f.yellow_card_count,
          f.red_card_count,
          f.minute_count,
          f.second_yellow_card_count
        )
        ORDER BY f.person_idx, f.match_idx
      ) AS facts
    FROM part_facts AS f
    GROUP BY f.part
  )
  SELECT jsonb_build_object(
    'version', (SELECT version FROM public."tbl_Public_Cache_Version" WHERE cache_key = 'global'),
    'countries', (
      SELECT COALESCE(jsonb_agg(jsonb_build_array(name, fifa_code) ORDER BY idx), '[]'::jsonb)
      FROM country_dict
    ),
    'poland', jsonb_build_object(
      'people', COALESCE((SELECT people FROM people_by_part WHERE part = 'poland'), '[]'::jsonb),
      'facts', COALESCE((SELECT facts FROM facts_by_part WHERE part = 'poland'), '[]'::jsonb)
    ),
    'rivals', jsonb_build_object(
      'people', COALESCE((SELECT people FROM people_by_part WHERE part = 'rivals'), '[]'::jsonb),
      'facts', COALESCE((SELECT facts FROM facts_by_part WHERE part = 'rivals'), '[]'::jsonb)
    )
  )
$$;

REVOKE ALL ON FUNCTION public.get_public_players_data() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_players_data() TO service_role;

-- ---------------------------------------------------------------------------
-- Statystyki roczne karty Mecze (trenerzy, najwięcej występów, najlepsi strzelcy Polski)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_public_match_year_stats()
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
  poland_participants AS (
    SELECT
      to_char(match.match_date, 'YYYY') AS year,
      mp.match_id,
      mp.person_id,
      mp.role,
      mp.is_starting
    FROM public."tbl_Match_Participants" AS mp
    JOIN public.v_public_matches AS match ON match.id = mp.match_id
    JOIN public."tbl_Teams" AS team ON team.id = mp.team_id
    WHERE team.country_id = (SELECT id FROM poland_country)
      AND match.is_stats_match
      AND match.result_type IS DISTINCT FROM 'WALKOVER'
  ),
  -- Jak get_admin_matches_list (055): imię i nazwisko przed pseudonimem.
  person_names AS (
    SELECT
      person.id,
      COALESCE(
        NULLIF(concat_ws(' ', NULLIF(trim(person.first_name), ''), NULLIF(trim(person.last_name), '')), ''),
        NULLIF(trim(person.nickname), ''),
        '—'
      ) AS name
    FROM public."tbl_People" AS person
    WHERE person.id IN (SELECT person_id FROM poland_participants)
  ),
  coach_counts AS (
    SELECT year, person_id, count(*) AS cnt
    FROM poland_participants
    WHERE role::text = 'COACH'
    GROUP BY year, person_id
  ),
  appearance_counts AS (
    SELECT pp.year, pp.person_id, count(*) AS cnt
    FROM poland_participants AS pp
    WHERE pp.role::text = 'PLAYER'
      AND (
        pp.is_starting IS TRUE
        OR EXISTS (
          SELECT 1
          FROM public."tbl_Match_Events" AS event
          WHERE event.match_id = pp.match_id
            AND event.event_type::text = 'SUBSTITUTION'
            AND event.secondary_person_id = pp.person_id
        )
      )
    GROUP BY pp.year, pp.person_id
  ),
  goal_counts AS (
    SELECT players.year, players.person_id, count(*) AS cnt
    FROM (
      SELECT DISTINCT year, match_id, person_id
      FROM poland_participants
      WHERE role::text = 'PLAYER'
    ) AS players
    JOIN public."tbl_Match_Events" AS event
      ON event.match_id = players.match_id
     AND event.primary_person_id = players.person_id
    WHERE event.event_type::text IN ('GOAL', 'PENALTY_GOAL')
    GROUP BY players.year, players.person_id
  ),
  -- rank() zachowuje remisy na granicy; ostateczne cięcie (2 / 3) robi aplikacja.
  top_appearances AS (
    SELECT * FROM (
      SELECT *, rank() OVER (PARTITION BY year ORDER BY cnt DESC) AS rnk FROM appearance_counts
    ) AS ranked
    WHERE rnk <= 2
  ),
  top_scorers AS (
    SELECT * FROM (
      SELECT *, rank() OVER (PARTITION BY year ORDER BY cnt DESC) AS rnk FROM goal_counts
    ) AS ranked
    WHERE rnk <= 3
  )
  SELECT jsonb_build_object(
    'version', (SELECT version FROM public."tbl_Public_Cache_Version" WHERE cache_key = 'global'),
    'coaches', (
      SELECT COALESCE(jsonb_agg(jsonb_build_array(c.year, c.person_id, n.name, c.cnt) ORDER BY c.year, c.person_id), '[]'::jsonb)
      FROM coach_counts AS c
      JOIN person_names AS n ON n.id = c.person_id
    ),
    'topAppearances', (
      SELECT COALESCE(jsonb_agg(jsonb_build_array(a.year, a.person_id, n.name, a.cnt) ORDER BY a.year, a.person_id), '[]'::jsonb)
      FROM top_appearances AS a
      JOIN person_names AS n ON n.id = a.person_id
    ),
    'topScorers', (
      SELECT COALESCE(jsonb_agg(jsonb_build_array(g.year, g.person_id, n.name, g.cnt) ORDER BY g.year, g.person_id), '[]'::jsonb)
      FROM top_scorers AS g
      JOIN person_names AS n ON n.id = g.person_id
    )
  )
$$;

REVOKE ALL ON FUNCTION public.get_public_match_year_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_match_year_stats() TO service_role;

-- Wymuszenie odświeżenia cache publicznych danych (klucze getPublicCacheKey zawierają wersję).
INSERT INTO public."tbl_Public_Cache_Version" ("cache_key", "version", "updated_at")
VALUES ('global', 1, now())
ON CONFLICT ("cache_key") DO UPDATE
  SET "version" = public."tbl_Public_Cache_Version"."version" + 1,
      "updated_at" = now();

COMMIT;
