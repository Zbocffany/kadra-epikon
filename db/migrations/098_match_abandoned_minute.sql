-- 098_match_abandoned_minute.sql
--
-- Mecz przerwany, w którym zaliczono wynik z boiska (uwaga użytkownika 2026-12-21: Malta – Polska 0:2, 7.12.1980,
-- el. MŚ — przerwany w 77. minucie, wynik utrzymany). Status zostaje FINISHED z wynikiem (ABANDONED = mecz bez wyniku,
-- poza statystykami), a nowa kolumna mówi, kiedy mecz się skończył:
--
--   tbl_Matches.abandoned_minute smallint NULL — minuta przerwania (NULL = rozegrany do końca). Tylko mecz zakończony
--   (FINISHED); bez dogrywki 1–89, z dogrywką 1–119 (przerwanie w doliczonym czasie = mecz pełny, pole puste).
--
-- Minuty gry liczą się do minuty przerwania (jak do 90. / 120. w meczu pełnym):
--   v_player_match_facts (079) — regular_end = LEAST(abandoned_minute, 90 / 120); minuty w dogrywce — ze znacznika
--   has_extra_time (dotąd regular_end = 120). Kolumny widoku bez zmian, więc get_public_players_data (092) — bez zmian.
--   Malta 1980: 11 Polaków 90 → 77 minut; zmiennicy Malty (weszli w 52. i 74.): 39 → 26, 17 → 4.
--
-- v_public_matches (063) — nowa kolumna abandoned_minute NA KOŃCU.
-- get_public_match_catalog() (086) — format 5 w rejestrze: w krotce meczu nowe pole NA KOŃCU (abandonedMinute).
--   Klient sprzed zmiany czyta 26 pierwszych pól; nowy bez pola (stary format) przyjmuje NULL — split w server.ts
--   rzuca błąd, gdy pola brak (nałóż migrację).
--
-- Bez nowych tabel i indeksów (kolumna czytana tylko razem z wierszem meczu). Trigger wersji public cache na
-- tbl_Matches już jest; na końcu i tak podbijamy wersję (zmienione widoki i funkcja).

BEGIN;

ALTER TABLE public."tbl_Matches" ADD COLUMN IF NOT EXISTS abandoned_minute smallint;

COMMENT ON COLUMN public."tbl_Matches".abandoned_minute IS
  'Mecz przerwany, w którym zaliczono wynik z boiska: minuta przerwania (NULL = rozegrany do końca). Minuty gry liczą się do niej.';

ALTER TABLE public."tbl_Matches" DROP CONSTRAINT IF EXISTS "chk_tbl_Matches_abandoned_minute";
ALTER TABLE public."tbl_Matches"
  ADD CONSTRAINT "chk_tbl_Matches_abandoned_minute"
  CHECK (
    abandoned_minute IS NULL
    OR (
      match_status = 'FINISHED'
      AND abandoned_minute >= 1
      AND abandoned_minute < CASE
        WHEN result_type::text IN ('EXTRA_TIME', 'EXTRA_TIME_AND_PENALTIES', 'GOLDEN_GOAL') THEN 120
        ELSE 90
      END
    )
  );

-- 063 + abandoned_minute na końcu (CREATE OR REPLACE VIEW pozwala tylko dopisać kolumny na końcu).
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
  public.is_public_stats_match(match.editorial_status::text, match.match_status::text) AS is_stats_match,
  match.abandoned_minute
FROM public."tbl_Matches" AS match
WHERE public.is_public_match(match.editorial_status::text, match.match_status::text);

REVOKE ALL ON public.v_public_matches FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.v_public_matches TO service_role;

CREATE OR REPLACE VIEW public.v_player_match_facts
WITH (security_invoker = true)
AS
WITH poland_country AS (
  SELECT id FROM public."tbl_Countries" WHERE name ILIKE 'Polska' LIMIT 1
),
base AS (
  SELECT
    mp.person_id,
    mp.match_id,
    mp.team_id,
    mp.is_starting,
    mp.is_captain,
    mp.player_position::text AS player_position,
    match.result_type::text AS result_type,
    -- 098: mecz przerwany, w którym zaliczono wynik z boiska — minuta przerwania (NULL = rozegrany do końca).
    match.abandoned_minute,
    CASE
      WHEN home.country_id = (SELECT id FROM poland_country) THEN match.home_team_id
      WHEN away.country_id = (SELECT id FROM poland_country) THEN match.away_team_id
    END AS poland_team_id
  FROM public."tbl_Match_Participants" AS mp
  JOIN public."tbl_Matches" AS match ON match.id = mp.match_id
  JOIN public."tbl_Teams" AS home ON home.id = match.home_team_id
  JOIN public."tbl_Teams" AS away ON away.id = match.away_team_id
  WHERE mp.role::text = 'PLAYER'
    AND mp.squad_role::text IS DISTINCT FROM 'CALLED_UP'
    AND match.result_type::text IS DISTINCT FROM 'WALKOVER'
),
enriched AS (
  SELECT
    base.*,
    sub_on.minute AS sub_on_minute,
    sub_off.minute AS sub_off_minute,
    sub_off.minute_extra AS sub_off_extra,
    COALESCE(ev.own_goals, 0) AS own_goal_count,
    COALESCE(ev.penalty_goals, 0) AS penalty_goal_count,
    COALESCE(ev.penalty_saved, 0) AS penalty_saved_count,
    COALESCE(ev.penalty_missed, 0) AS penalty_missed_count,
    COALESCE(ev.shootout_scored, 0) AS shootout_scored_count,
    COALESCE(ev.shootout_saved, 0) AS shootout_saved_count,
    COALESCE(ev.shootout_missed, 0) AS shootout_missed_count,
    COALESCE(gk.conceded, 0) AS gk_conceded_count,
    COALESCE(gk.penalty_conceded, 0) AS gk_penalty_conceded_count,
    COALESCE(gk.penalty_saved, 0) AS gk_penalty_saved_count,
    COALESCE(gk.penalty_missed, 0) AS gk_penalty_missed_count,
    COALESCE(gk.shootout_conceded, 0) AS gk_shootout_conceded_count,
    COALESCE(gk.shootout_saved, 0) AS gk_shootout_saved_count,
    COALESCE(gk.shootout_missed, 0) AS gk_shootout_missed_count,
    COALESCE(ev.et_goals, 0) AS et_goal_count,
    COALESCE(pitch.goals_for, 0) AS pitch_for_count,
    COALESCE(pitch.goals_against, 0) AS pitch_against_count,
    (base.is_starting IS TRUE OR sub_on.minute IS NOT NULL) AS played,
    base.result_type IN ('EXTRA_TIME', 'EXTRA_TIME_AND_PENALTIES', 'GOLDEN_GOAL') AS has_extra_time,
    -- Koniec meczu bez doliczonego czasu: 90, z dogrywką 120; 098 — mecz przerwany: minuta przerwania (minuty gry
    -- do niej — zawodnik bez zmiany ma tyle minut, ile trwał mecz; wejście w minucie przerwania = 1 minuta).
    LEAST(
      COALESCE(base.abandoned_minute, 120),
      CASE WHEN base.result_type IN ('EXTRA_TIME', 'EXTRA_TIME_AND_PENALTIES', 'GOLDEN_GOAL') THEN 120 ELSE 90 END
    ) AS regular_end,
    COALESCE(ev.goals, 0) AS goal_count,
    COALESCE(ev.assists, 0) AS assist_count,
    COALESCE(ev.yellows, 0) AS yellow_card_count,
    COALESCE(ev.reds, 0) AS red_card_count,
    COALESCE(ev.second_yellows, 0) AS second_yellow_card_count
  FROM base
  -- Przy kilku wpisach bierzemy ostatni (najwyższe id), tak jak dotychczasowa mapa w TS.
  LEFT JOIN LATERAL (
    SELECT
      event.minute,
      event.minute * 10000 + COALESCE(event.minute_extra, 0) * 100 + COALESCE(event.event_order, 0) AS time_key
    FROM public."tbl_Match_Events" AS event
    WHERE event.match_id = base.match_id
      AND event.event_type::text = 'SUBSTITUTION'
      AND event.secondary_person_id = base.person_id
    ORDER BY event.id DESC
    LIMIT 1
  ) AS sub_on ON base.is_starting IS NOT TRUE
  LEFT JOIN LATERAL (
    SELECT
      event.minute,
      COALESCE(event.minute_extra, 0) AS minute_extra,
      event.minute * 10000 + COALESCE(event.minute_extra, 0) * 100 + COALESCE(event.event_order, 0) AS time_key
    FROM public."tbl_Match_Events" AS event
    WHERE event.match_id = base.match_id
      AND event.event_type::text = 'SUBSTITUTION'
      AND event.primary_person_id = base.person_id
    ORDER BY event.id DESC
    LIMIT 1
  ) AS sub_off ON true
  LEFT JOIN LATERAL (
    SELECT
      count(*) FILTER (WHERE event.event_type::text IN ('GOAL', 'PENALTY_GOAL') AND event.primary_person_id = base.person_id) AS goals,
      count(*) FILTER (WHERE event.event_type::text IN ('GOAL', 'PENALTY_GOAL') AND event.secondary_person_id = base.person_id) AS assists,
      count(*) FILTER (WHERE event.event_type::text = 'YELLOW_CARD' AND event.primary_person_id = base.person_id) AS yellows,
      count(*) FILTER (WHERE event.event_type::text IN ('RED_CARD', 'SECOND_YELLOW_CARD') AND event.primary_person_id = base.person_id) AS reds,
      count(*) FILTER (WHERE event.event_type::text = 'SECOND_YELLOW_CARD' AND event.primary_person_id = base.person_id) AS second_yellows,
      -- Karne i samobóje zawodnika (wykonawca / strzelec = primary_person_id).
      count(*) FILTER (WHERE event.event_type::text = 'OWN_GOAL' AND event.primary_person_id = base.person_id) AS own_goals,
      count(*) FILTER (WHERE event.event_type::text = 'PENALTY_GOAL' AND event.primary_person_id = base.person_id) AS penalty_goals,
      count(*) FILTER (WHERE event.event_type::text = 'MATCH_PENALTY_SAVED' AND event.primary_person_id = base.person_id) AS penalty_saved,
      count(*) FILTER (WHERE event.event_type::text = 'MATCH_PENALTY_MISSED' AND event.primary_person_id = base.person_id) AS penalty_missed,
      count(*) FILTER (WHERE event.event_type::text = 'PENALTY_SHOOTOUT_SCORED' AND event.primary_person_id = base.person_id) AS shootout_scored,
      count(*) FILTER (WHERE event.event_type::text = 'PENALTY_SHOOTOUT_SAVED' AND event.primary_person_id = base.person_id) AS shootout_saved,
      count(*) FILTER (WHERE event.event_type::text = 'PENALTY_SHOOTOUT_MISSED' AND event.primary_person_id = base.person_id) AS shootout_missed,
      -- Gole w dogrywce: mecz z dogrywką, minuta > 90 (doliczony czas 2. połowy = 90 + minute_extra — nie liczy się).
      count(*) FILTER (
        WHERE event.event_type::text IN ('GOAL', 'PENALTY_GOAL')
          AND event.primary_person_id = base.person_id
          AND base.result_type IN ('EXTRA_TIME', 'EXTRA_TIME_AND_PENALTIES', 'GOLDEN_GOAL')
          AND event.minute > 90
      ) AS et_goals
    FROM public."tbl_Match_Events" AS event
    WHERE event.match_id = base.match_id
      AND (event.primary_person_id = base.person_id OR event.secondary_person_id = base.person_id)
  ) AS ev ON true
  -- Zejście z boiska po czerwonej kartce (bez zmiany) — koniec czasu gry bramkarza i bramek w czasie gry (079: wszyscy).
  LEFT JOIN LATERAL (
    SELECT event.minute * 10000 + COALESCE(event.minute_extra, 0) * 100 + COALESCE(event.event_order, 0) AS time_key
    FROM public."tbl_Match_Events" AS event
    WHERE event.match_id = base.match_id
      AND event.event_type::text IN ('RED_CARD', 'SECOND_YELLOW_CARD')
      AND event.primary_person_id = base.person_id
    ORDER BY 1
    LIMIT 1
  ) AS sent_off ON true
  -- Bramkarz: zdarzenia drużyny przeciwnej (team_id = drużyna, której zaliczono gola / wykonawca karnego) w czasie,
  -- gdy był na boisku: od wejścia (pierwszy skład — od początku) do zmiany albo czerwonej kartki. Gol w tej samej
  -- chwili co zmiana (ten sam klucz) — dla schodzącego. Seria rzutów karnych — bramkarz, który skończył mecz.
  LEFT JOIN LATERAL (
    SELECT
      count(*) FILTER (WHERE event.event_type::text IN ('GOAL', 'PENALTY_GOAL', 'OWN_GOAL')) AS conceded,
      count(*) FILTER (WHERE event.event_type::text = 'PENALTY_GOAL') AS penalty_conceded,
      count(*) FILTER (WHERE event.event_type::text = 'MATCH_PENALTY_SAVED') AS penalty_saved,
      count(*) FILTER (WHERE event.event_type::text = 'MATCH_PENALTY_MISSED') AS penalty_missed,
      count(*) FILTER (WHERE event.event_type::text = 'PENALTY_SHOOTOUT_SCORED') AS shootout_conceded,
      count(*) FILTER (WHERE event.event_type::text = 'PENALTY_SHOOTOUT_SAVED') AS shootout_saved,
      count(*) FILTER (WHERE event.event_type::text = 'PENALTY_SHOOTOUT_MISSED') AS shootout_missed
    FROM public."tbl_Match_Events" AS event
    WHERE event.match_id = base.match_id
      AND event.team_id IS DISTINCT FROM base.team_id
      AND (
        (
          event.event_type::text IN ('GOAL', 'PENALTY_GOAL', 'OWN_GOAL', 'MATCH_PENALTY_SAVED', 'MATCH_PENALTY_MISSED')
          AND event.minute * 10000 + COALESCE(event.minute_extra, 0) * 100 + COALESCE(event.event_order, 0)
            > CASE WHEN base.is_starting IS TRUE THEN -1 ELSE sub_on.time_key END
          AND event.minute * 10000 + COALESCE(event.minute_extra, 0) * 100 + COALESCE(event.event_order, 0)
            <= LEAST(COALESCE(sub_off.time_key, 99999999), COALESCE(sent_off.time_key, 99999999))
        )
        OR (
          event.event_type::text IN ('PENALTY_SHOOTOUT_SCORED', 'PENALTY_SHOOTOUT_SAVED', 'PENALTY_SHOOTOUT_MISSED')
          AND sub_off.time_key IS NULL
          AND sent_off.time_key IS NULL
        )
      )
  ) AS gk ON base.player_position = 'GOALKEEPER' AND (base.is_starting IS TRUE OR sub_on.minute IS NOT NULL)
  -- Bramki w czasie gry zawodnika (079): gole jego drużyny (team_id zdarzenia = drużyna, której zaliczono gola — także
  -- samobój przeciwnika) i przeciwnika, od wejścia (pierwszy skład — od początku) do zmiany albo czerwonej kartki;
  -- ten sam klucz czasu co u bramkarza (gol w tej samej chwili co zmiana — dla schodzącego). Bez serii rzutów karnych.
  LEFT JOIN LATERAL (
    SELECT
      count(*) FILTER (WHERE event.team_id = base.team_id) AS goals_for,
      count(*) FILTER (WHERE event.team_id IS DISTINCT FROM base.team_id) AS goals_against
    FROM public."tbl_Match_Events" AS event
    WHERE event.match_id = base.match_id
      AND event.event_type::text IN ('GOAL', 'PENALTY_GOAL', 'OWN_GOAL')
      AND event.minute * 10000 + COALESCE(event.minute_extra, 0) * 100 + COALESCE(event.event_order, 0)
        > CASE WHEN base.is_starting IS TRUE THEN -1 ELSE sub_on.time_key END
      AND event.minute * 10000 + COALESCE(event.minute_extra, 0) * 100 + COALESCE(event.event_order, 0)
        <= LEAST(COALESCE(sub_off.time_key, 99999999), COALESCE(sent_off.time_key, 99999999))
  ) AS pitch ON (base.is_starting IS TRUE OR sub_on.minute IS NOT NULL)
  WHERE base.poland_team_id IS NOT NULL
)
SELECT
  person_id,
  match_id,
  team_id,
  poland_team_id,
  (team_id IS NOT NULL AND team_id = poland_team_id) AS is_poland_player,
  is_starting,
  played,
  NOT played AS bench,
  goal_count::int AS goal_count,
  assist_count::int AS assist_count,
  yellow_card_count::int AS yellow_card_count,
  red_card_count::int AS red_card_count,
  CASE
    WHEN NOT played THEN 0
    ELSE GREATEST(
      0,
      LEAST(
        GREATEST(
          0,
          CASE
            WHEN sub_off_minute IS NULL THEN regular_end
            WHEN sub_off_extra > 0 THEN sub_off_minute
            ELSE sub_off_minute - 1
          END
        ),
        regular_end
      )
      - CASE
          WHEN is_starting IS TRUE THEN 0
          WHEN sub_on_minute > 0 THEN sub_on_minute - 1
          ELSE sub_on_minute
        END
    )
  END::int AS minute_count,
  second_yellow_card_count::int AS second_yellow_card_count,
  COALESCE(is_captain, false) AS is_captain,
  player_position,
  own_goal_count::int AS own_goal_count,
  penalty_goal_count::int AS penalty_goal_count,
  penalty_saved_count::int AS penalty_saved_count,
  penalty_missed_count::int AS penalty_missed_count,
  shootout_scored_count::int AS shootout_scored_count,
  shootout_saved_count::int AS shootout_saved_count,
  shootout_missed_count::int AS shootout_missed_count,
  gk_conceded_count::int AS gk_conceded_count,
  gk_penalty_conceded_count::int AS gk_penalty_conceded_count,
  gk_penalty_saved_count::int AS gk_penalty_saved_count,
  gk_penalty_missed_count::int AS gk_penalty_missed_count,
  gk_shootout_conceded_count::int AS gk_shootout_conceded_count,
  gk_shootout_saved_count::int AS gk_shootout_saved_count,
  gk_shootout_missed_count::int AS gk_shootout_missed_count,
  et_goal_count::int AS et_goal_count,
  -- Minuty w dogrywce: czas na boisku (jak minute_count — od wejścia do zejścia) po 90. minucie; tylko mecze z dogrywką
  -- (098: znacznik has_extra_time zamiast regular_end = 120 — dogrywka przerwana kończy się przed 120. minutą).
  CASE
    WHEN NOT played OR NOT has_extra_time THEN 0
    ELSE GREATEST(
      0,
      LEAST(
        GREATEST(
          0,
          CASE
            WHEN sub_off_minute IS NULL THEN regular_end
            WHEN sub_off_extra > 0 THEN sub_off_minute
            ELSE sub_off_minute - 1
          END
        ),
        regular_end
      )
      - GREATEST(
          90,
          CASE
            WHEN is_starting IS TRUE THEN 0
            WHEN sub_on_minute > 0 THEN sub_on_minute - 1
            ELSE sub_on_minute
          END
        )
    )
  END::int AS et_minute_count,
  pitch_for_count::int AS pitch_goals_for,
  pitch_against_count::int AS pitch_goals_against
FROM enriched;

REVOKE ALL ON public.v_player_match_facts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.v_player_match_facts TO service_role;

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
            m.abandoned_minute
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

-- Malta – Polska 0:2 (7.12.1980, el. MŚ): przerwany w 77. minucie, zaliczono wynik z boiska.
UPDATE public."tbl_Matches"
SET abandoned_minute = 77
WHERE id = '1c4ea378-75a3-4b64-ae28-f7bf325778f6';

-- Wymuszenie odświeżenia cache publicznych danych (klucze getPublicCacheKey zawierają wersję).
INSERT INTO public."tbl_Public_Cache_Version" ("cache_key", "version", "updated_at")
VALUES ('global', 1, now())
ON CONFLICT ("cache_key") DO UPDATE
  SET "version" = public."tbl_Public_Cache_Version"."version" + 1,
      "updated_at" = now();

COMMIT;
