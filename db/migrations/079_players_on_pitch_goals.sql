-- 079_players_on_pitch_goals.sql
--
-- Karta Piłkarze → Ogólne → widok „Bilans”: bramki strzelone i stracone przez drużynę zawodnika, gdy był na boisku
-- (+ / − / +/−).
--
-- v_player_match_facts (078) — nowe kolumny NA KOŃCU:
--   pitch_goals_for      -- gole drużyny zawodnika w czasie jego gry (GOAL, PENALTY_GOAL, OWN_GOAL przeciwnika)
--   pitch_goals_against  -- gole przeciwnika w czasie jego gry
--   Czas gry: od wejścia (pierwszy skład — od początku) do zmiany albo czerwonej kartki; klucz
--   minuta · 10000 + doliczona · 100 + event_order (jak gole puszczone przez bramkarza, 076). Bez serii rzutów karnych.
--   Czerwona kartka kończy czas gry teraz dla wszystkich zawodników (sent_off — dotąd tylko bramkarz; liczby bramkarza
--   bez zmian).
--
-- get_public_players_data() (078) — w krotce facts dwa nowe pola NA KOŃCU: [..., secondYellow, pitchFor, pitchAgainst].
--   Klient sprzed zmiany czyta 10 pierwszych pól, nowy przy starych danych bierze 0.
--
-- Bez nowych tabel i indeksów (podzapytanie po match_id — indeks jest). Na końcu podbijamy wersję public cache.

BEGIN;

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
    CASE WHEN base.result_type IN ('EXTRA_TIME', 'EXTRA_TIME_AND_PENALTIES', 'GOLDEN_GOAL') THEN 120 ELSE 90 END AS regular_end,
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
  -- Minuty w dogrywce: czas na boisku (jak minute_count — od wejścia do zejścia) po 90. minucie; tylko mecze z dogrywką.
  CASE
    WHEN NOT played OR regular_end <> 120 THEN 0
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
      f.player_position,
      f.own_goal_count,
      f.penalty_goal_count,
      f.penalty_saved_count,
      f.penalty_missed_count,
      f.shootout_scored_count,
      f.shootout_saved_count,
      f.shootout_missed_count,
      f.gk_conceded_count,
      f.gk_penalty_conceded_count,
      f.gk_penalty_saved_count,
      f.gk_penalty_missed_count,
      f.gk_shootout_conceded_count,
      f.gk_shootout_saved_count,
      f.gk_shootout_missed_count,
      f.et_goal_count,
      f.et_minute_count,
      f.pitch_goals_for,
      f.pitch_goals_against,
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
            | (CASE WHEN f.is_captain THEN 16 ELSE 0 END)
            -- Pozycja w meczu (bity 32–224): kod << 5 — 1 bramkarz, 2 obrońca, 3 pomocnik, 4 napastnik, 0 brak.
            | (CASE f.player_position
                 WHEN 'GOALKEEPER' THEN 32
                 WHEN 'DEFENDER' THEN 64
                 WHEN 'MIDFIELDER' THEN 96
                 WHEN 'ATTACKER' THEN 128
                 ELSE 0
               END),
          f.goal_count,
          f.assist_count,
          f.yellow_card_count,
          f.red_card_count,
          f.minute_count,
          f.second_yellow_card_count,
          -- Bramki w czasie gry zawodnika (079): jego drużyny / przeciwnika.
          f.pitch_goals_for,
          f.pitch_goals_against
        )
        ORDER BY f.person_idx, f.match_idx
      ) AS facts
    FROM part_facts AS f
    GROUP BY f.part
  ),
  -- Liczby rzadkie (karne, samobóje, bramkarz, dogrywka) — tylko występy, przy których nie wszystkie są zerami.
  extras_by_part AS (
    SELECT
      f.part,
      jsonb_agg(
        jsonb_build_array(
          f.person_idx,
          f.match_idx,
          f.own_goal_count,
          f.penalty_goal_count,
          f.penalty_saved_count,
          f.penalty_missed_count,
          f.shootout_scored_count,
          f.shootout_saved_count,
          f.shootout_missed_count,
          f.gk_conceded_count,
          f.gk_penalty_conceded_count,
          f.gk_penalty_saved_count,
          f.gk_penalty_missed_count,
          f.gk_shootout_conceded_count,
          f.gk_shootout_saved_count,
          f.gk_shootout_missed_count,
          f.et_goal_count,
          f.et_minute_count
        )
        ORDER BY f.person_idx, f.match_idx
      ) AS extras
    FROM part_facts AS f
    WHERE f.own_goal_count + f.penalty_goal_count + f.penalty_saved_count + f.penalty_missed_count + f.shootout_scored_count + f.shootout_saved_count + f.shootout_missed_count
        + f.gk_conceded_count + f.gk_penalty_conceded_count + f.gk_penalty_saved_count + f.gk_penalty_missed_count + f.gk_shootout_conceded_count + f.gk_shootout_saved_count + f.gk_shootout_missed_count
        + f.et_goal_count + f.et_minute_count > 0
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
      'facts', COALESCE((SELECT facts FROM facts_by_part WHERE part = 'poland'), '[]'::jsonb),
      'extras', COALESCE((SELECT extras FROM extras_by_part WHERE part = 'poland'), '[]'::jsonb)
    ),
    'rivals', jsonb_build_object(
      'people', COALESCE((SELECT people FROM people_by_part WHERE part = 'rivals'), '[]'::jsonb),
      'facts', COALESCE((SELECT facts FROM facts_by_part WHERE part = 'rivals'), '[]'::jsonb),
      'extras', COALESCE((SELECT extras FROM extras_by_part WHERE part = 'rivals'), '[]'::jsonb)
    )
  )
$$;

REVOKE ALL ON FUNCTION public.get_public_players_data() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_players_data() TO service_role;

-- Wymuszenie odświeżenia cache publicznych danych (klucze getPublicCacheKey zawierają wersję).
INSERT INTO public."tbl_Public_Cache_Version" ("cache_key", "version", "updated_at")
VALUES ('global', 1, now())
ON CONFLICT ("cache_key") DO UPDATE
  SET "version" = public."tbl_Public_Cache_Version"."version" + 1,
      "updated_at" = now();

COMMIT;
