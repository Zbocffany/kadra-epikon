-- 091_players_rival_goals.sql
--
-- Okrągłe liczby → Rywale (decyzja użytkownika 2026-12-15): „kto strzelił Polsce 100. gola” i kolejni strzelcy rywali.
-- Zbiór piłkarzy miał kolejność goli tylko po stronie Polski (089: teamGoals w części poland). Ta migracja dodaje ją
-- po stronie rywali.
--
-- get_public_players_data() (090) — w części rivals klucz teamGoals (dotąd pusta lista):
--   teamGoals: [[matchIdx, strzelec1, strzelec2, …], ...] — gole rywala Polski w meczu po kolei (minuta, doliczona,
--   event_order, id — jak 085 / 088 / 089): GOAL / PENALTY_GOAL / OWN_GOAL zaliczone drużynie rywala (team_id
--   zdarzenia = drużyna, której gol się liczy — sprawdzone 2026-12-15: 558 + 41 z karnych + 15 samobójczych Polaków
--   = 614 straconych, każdy ze strzelcem); numer osoby z części rivals, -1 = samobójczy Polaka, -2 = bez strzelca
--   w części rivals. Numer osoby ze słownika jsonb, jak w 089.
--   Część poland — te same dane; przy okazji numer strzelca liczony przed sortowaniem goli (jak u rywali, niżej).
--   Klient sprzed zmiany nie czyta teamGoals rywali (pusta lista = brak danych).
--
-- Bez zmian w widoku v_player_match_facts, bez nowych tabel i indeksów (zdarzenia po match_id — indeks jest).
-- Na końcu podbijamy wersję public cache.

BEGIN;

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
  ),
  -- Klasyczny hat-trick (085): trzy gole z rzędu tego samego zawodnika w jednej połowie, bez żadnego innego gola
  -- pomiędzy (także samobójczego i gola bez strzelca w danych). Połowy: 1.–45. (z doliczonym 45+), 46.–90. (z 90+),
  -- w meczu z dogrywką 91.–105. i 106.–120.; mecz bez dogrywki — wszystko po 45. minucie to druga połowa.
  -- Kolejność goli: minuta, doliczona, event_order, id (jak klucz czasu w 076 / 079). Bez serii rzutów karnych.
  match_goals AS MATERIALIZED (
    SELECT
      event.match_id,
      CASE WHEN event.event_type::text = 'OWN_GOAL' THEN NULL ELSE event.primary_person_id END AS scorer_id,
      CASE
        WHEN event.minute <= 45 THEN 1
        WHEN event.minute <= 90
          OR match.result_type::text NOT IN ('EXTRA_TIME', 'EXTRA_TIME_AND_PENALTIES', 'GOLDEN_GOAL') THEN 2
        WHEN event.minute <= 105 THEN 3
        ELSE 4
      END AS half,
      row_number() OVER (
        PARTITION BY event.match_id
        ORDER BY event.minute, COALESCE(event.minute_extra, 0), COALESCE(event.event_order, 0), event.id
      ) AS seq
    FROM public."tbl_Match_Events" AS event
    JOIN match_poland AS mpol ON mpol.match_id = event.match_id
    JOIN public."tbl_Matches" AS match ON match.id = event.match_id
    WHERE event.event_type::text IN ('GOAL', 'PENALTY_GOAL', 'OWN_GOAL')
  ),
  classic_hat_tricks AS MATERIALIZED (
    SELECT DISTINCT goal.match_id, goal.scorer_id AS person_id
    FROM (
      SELECT
        match_goals.match_id,
        match_goals.scorer_id,
        match_goals.half,
        lag(match_goals.scorer_id, 1) OVER by_match AS prev1_scorer,
        lag(match_goals.scorer_id, 2) OVER by_match AS prev2_scorer,
        lag(match_goals.half, 1) OVER by_match AS prev1_half,
        lag(match_goals.half, 2) OVER by_match AS prev2_half
      FROM match_goals
      WINDOW by_match AS (PARTITION BY match_goals.match_id ORDER BY match_goals.seq)
    ) AS goal
    WHERE goal.scorer_id IS NOT NULL
      AND goal.prev1_scorer = goal.scorer_id
      AND goal.prev2_scorer = goal.scorer_id
      AND goal.prev1_half = goal.half
      AND goal.prev2_half = goal.half
  ),
  -- Występy z klasycznym hat-trickiem: [personIdx, matchIdx] (jak klucz krotki facts).
  hat_tricks_by_part AS (
    SELECT
      f.part,
      jsonb_agg(jsonb_build_array(f.person_idx, f.match_idx) ORDER BY f.person_idx, f.match_idx) AS hat_tricks
    FROM part_facts AS f
    JOIN match_poland AS mpol ON mpol.idx = f.match_idx
    JOIN classic_hat_tricks AS ht ON ht.match_id = mpol.match_id AND ht.person_id = f.person_id
    GROUP BY f.part
  ),
  -- Minuty goli w czasie gry strzelca (088), tylko część Polska: minuta gola minus wejście na boisko (jak minute_count
  -- w 079 — pierwszy skład od 0, wejście w minucie m od m − 1; bez doliczonego czasu). Kolejność goli jak w 085.
  goal_minutes AS MATERIALIZED (
    SELECT
      f.part,
      f.person_idx,
      f.match_idx,
      jsonb_agg(
        GREATEST(0, event.minute - COALESCE(entry.offset_minute, 0))
        ORDER BY event.minute, COALESCE(event.minute_extra, 0), COALESCE(event.event_order, 0), event.id
      ) AS minutes
    FROM part_facts AS f
    JOIN match_poland AS mpol ON mpol.idx = f.match_idx
    JOIN public."tbl_Match_Events" AS event
      ON event.match_id = mpol.match_id
      AND event.event_type::text IN ('GOAL', 'PENALTY_GOAL')
      AND event.primary_person_id = f.person_id
    -- Wejście z ławki: jak sub_on w 079 — przy kilku wpisach ostatni (najwyższe id).
    LEFT JOIN LATERAL (
      SELECT CASE WHEN sub.minute > 0 THEN sub.minute - 1 ELSE sub.minute END AS offset_minute
      FROM public."tbl_Match_Events" AS sub
      WHERE sub.match_id = mpol.match_id
        AND sub.event_type::text = 'SUBSTITUTION'
        AND sub.secondary_person_id = f.person_id
      ORDER BY sub.id DESC
      LIMIT 1
    ) AS entry ON f.is_starting IS NOT TRUE
    WHERE f.part = 'poland'
      AND f.goal_count > 0
    GROUP BY f.part, f.person_idx, f.match_idx
  ),
  goal_minutes_by_part AS (
    SELECT
      gm.part,
      jsonb_agg(jsonb_build_array(gm.person_idx, gm.match_idx) || gm.minutes ORDER BY gm.person_idx, gm.match_idx) AS goal_minutes
    FROM goal_minutes AS gm
    GROUP BY gm.part
  ),
  -- Gole Polski po kolei (089), tylko część Polska: strzelec każdego gola (personIdx), -1 = samobójczy rywala,
  -- -2 = bez strzelca w danych. Kolejność jak w 085 / 088.
  -- Numer osoby ze słownika jsonb (jeden wiersz), nie ze złączenia z part_people: planer szacuje CTE na 1 wiersz
  -- i wybierał pętlę zagnieżdżoną (każdy gol × wszystkie osoby obu części — ok. +1 s).
  poland_person_idx AS MATERIALIZED (
    SELECT COALESCE(jsonb_object_agg(pp.person_id::text, pp.person_idx), '{}'::jsonb) AS by_id
    FROM part_people AS pp
    WHERE pp.part = 'poland'
  ),
  -- Numer strzelca liczony przed sortowaniem (091): w jednym kroku sortowanie niosło w każdym wierszu cały słownik
  -- (u rywali ok. 5 tys. osób — 165 MB na dysku, ok. 6 s; u Polski ok. 0,15 s).
  team_goal_events AS MATERIALIZED (
    SELECT
      mpol.idx AS match_idx,
      CASE
        WHEN event.event_type::text = 'OWN_GOAL' THEN -1
        ELSE COALESCE((ppi.by_id ->> event.primary_person_id::text)::int, -2)
      END AS code,
      event.minute,
      COALESCE(event.minute_extra, 0) AS minute_extra,
      COALESCE(event.event_order, 0) AS event_order,
      event.id
    FROM match_poland AS mpol
    CROSS JOIN poland_person_idx AS ppi
    JOIN public."tbl_Match_Events" AS event
      ON event.match_id = mpol.match_id
      AND event.event_type::text IN ('GOAL', 'PENALTY_GOAL', 'OWN_GOAL')
      AND event.team_id = mpol.poland_team_id
  ),
  team_goals AS MATERIALIZED (
    SELECT tge.match_idx, jsonb_agg(tge.code ORDER BY tge.minute, tge.minute_extra, tge.event_order, tge.id) AS scorers
    FROM team_goal_events AS tge
    GROUP BY tge.match_idx
  ),
  -- Gole rywali Polski po kolei (091), część Rywale: strzelec każdego gola (personIdx części rivals), -1 = samobójczy
  -- Polaka, -2 = bez strzelca w danych. Słownik i kolejność jak w team_goals (089).
  rivals_person_idx AS MATERIALIZED (
    SELECT COALESCE(jsonb_object_agg(pp.person_id::text, pp.person_idx), '{}'::jsonb) AS by_id
    FROM part_people AS pp
    WHERE pp.part = 'rivals'
  ),
  rival_goal_events AS MATERIALIZED (
    SELECT
      mpol.idx AS match_idx,
      CASE
        WHEN event.event_type::text = 'OWN_GOAL' THEN -1
        ELSE COALESCE((rpi.by_id ->> event.primary_person_id::text)::int, -2)
      END AS code,
      event.minute,
      COALESCE(event.minute_extra, 0) AS minute_extra,
      COALESCE(event.event_order, 0) AS event_order,
      event.id
    FROM match_poland AS mpol
    CROSS JOIN rivals_person_idx AS rpi
    JOIN public."tbl_Match_Events" AS event
      ON event.match_id = mpol.match_id
      AND event.event_type::text IN ('GOAL', 'PENALTY_GOAL', 'OWN_GOAL')
      AND event.team_id = CASE WHEN mpol.poland_team_id = mpol.home_team_id THEN mpol.away_team_id ELSE mpol.home_team_id END
    WHERE mpol.poland_team_id IS NOT NULL
  ),
  rival_goals AS MATERIALIZED (
    SELECT rge.match_idx, jsonb_agg(rge.code ORDER BY rge.minute, rge.minute_extra, rge.event_order, rge.id) AS scorers
    FROM rival_goal_events AS rge
    GROUP BY rge.match_idx
  ),
  -- Wejścia z ławki (090), tylko część Polska: minuta zmiany — do numeru debiutanta (ta sama minuta = ten sam numer).
  sub_entries AS MATERIALIZED (
    SELECT f.person_idx, f.match_idx, entry.minute, entry.minute_extra
    FROM part_facts AS f
    JOIN match_poland AS mpol ON mpol.idx = f.match_idx
    JOIN LATERAL (
      SELECT sub.minute, COALESCE(sub.minute_extra, 0) AS minute_extra
      FROM public."tbl_Match_Events" AS sub
      WHERE sub.match_id = mpol.match_id
        AND sub.event_type::text = 'SUBSTITUTION'
        AND sub.secondary_person_id = f.person_id
      ORDER BY sub.id DESC
      LIMIT 1
    ) AS entry ON true
    WHERE f.part = 'poland'
      AND f.played
      AND f.is_starting IS NOT TRUE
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
      'extras', COALESCE((SELECT extras FROM extras_by_part WHERE part = 'poland'), '[]'::jsonb),
      'hatTricks', COALESCE((SELECT hat_tricks FROM hat_tricks_by_part WHERE part = 'poland'), '[]'::jsonb),
      'goalMinutes', COALESCE((SELECT goal_minutes FROM goal_minutes_by_part WHERE part = 'poland'), '[]'::jsonb),
      'teamGoals', COALESCE(
        (SELECT jsonb_agg(jsonb_build_array(tg.match_idx) || tg.scorers ORDER BY tg.match_idx) FROM team_goals AS tg),
        '[]'::jsonb
      ),
      'subOn', COALESCE(
        (SELECT jsonb_agg(jsonb_build_array(se.person_idx, se.match_idx, se.minute, se.minute_extra) ORDER BY se.person_idx, se.match_idx) FROM sub_entries AS se),
        '[]'::jsonb
      )
    ),
    'rivals', jsonb_build_object(
      'people', COALESCE((SELECT people FROM people_by_part WHERE part = 'rivals'), '[]'::jsonb),
      'facts', COALESCE((SELECT facts FROM facts_by_part WHERE part = 'rivals'), '[]'::jsonb),
      'extras', COALESCE((SELECT extras FROM extras_by_part WHERE part = 'rivals'), '[]'::jsonb),
      'hatTricks', COALESCE((SELECT hat_tricks FROM hat_tricks_by_part WHERE part = 'rivals'), '[]'::jsonb),
      'goalMinutes', '[]'::jsonb,
      'teamGoals', COALESCE(
        (SELECT jsonb_agg(jsonb_build_array(rg.match_idx) || rg.scorers ORDER BY rg.match_idx) FROM rival_goals AS rg),
        '[]'::jsonb
      ),
      'subOn', '[]'::jsonb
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
