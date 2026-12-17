-- 096_public_match_summary_substitutes.sql
--
-- Mecze → Kartki → Zmiennicy (decyzja użytkownika 2026-12-16): „po ilu minutach od wejścia zmiennik dostał kartkę”
-- i minuty gry zmienników od wejścia. Zbiór „podsumowanie meczu” (`match-summary`, migracje 093–095) w formacie 4 —
-- liczby dopisane na końcu krotek z 095 (format 3 czyta je bez zmian):
--   kartka: [minuta, doliczona, strona, rodzaj, zawodnik, na boisku, kolejność, minuta wejścia, doliczona wejścia]
--           — minuta wejścia ukaranego zmiennika i doliczona minuta wejścia (na boisku = 1), inaczej null (wejście
--           i kartka w tej samej minucie meczu, np. 90. i 90+4 — czas od wejścia z doliczonych minut);
--   zmiana: [minuta, doliczona, strona, kto zszedł, kolejność, minuta zejścia wchodzącego]
--           — kiedy zawodnik, który wszedł, opuścił boisko: zmieniony albo z czerwoną kartką (drugą żółtą); null —
--           grał do końca meczu (albo nie wiadomo, kto wszedł).
-- Reszta bez zmian (opis krotek — migracja 095). Kolejność zdarzeń jak w 095: minuta · 10000 + doliczona · 100 +
-- event_order — zejście liczy się tylko po wejściu (zmiana później, czerwona w tej samej chwili albo później).
--
-- Bez podbicia wersji cache: format zbioru w rejestrze 3 → 4 (inny klucz cache — serwer deweloperski mógł zapisać
-- format 3). Kolejność wdrożenia: najpierw ta migracja, potem kod (lib/public/data/server.ts odrzuca odpowiedź bez
-- nowych pól).

BEGIN;

CREATE OR REPLACE FUNCTION public.get_public_match_summary()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  -- Budowa jak 093–095: pośrednie wyniki liczone raz (MATERIALIZED), numery osób i krajów ze słowników jsonb liczone
  -- przed sortowaniem (bez złączeń między CTE), zdarzenia meczu po indeksie (match_id, event_type).
  WITH
  match_list AS MATERIALIZED (
    SELECT
      m.idx,
      m.id AS match_id,
      m.match_date,
      m.home_team_id,
      m.away_team_id,
      match.home_goals_ht,
      match.away_goals_ht
    FROM public.v_public_matches AS m
    JOIN public."tbl_Matches" AS match ON match.id = m.id
    WHERE m.is_stats_match
      AND m.result_type IS DISTINCT FROM 'WALKOVER'
  ),
  match_events AS MATERIALIZED (
    SELECT
      ml.idx AS match_idx,
      event.event_type::text AS event_type,
      event.minute,
      COALESCE(event.minute_extra, 0) AS minute_extra,
      CASE WHEN event.team_id = ml.home_team_id THEN 1 WHEN event.team_id = ml.away_team_id THEN 2 ELSE 0 END AS side,
      event.primary_person_id AS person_id,
      CASE WHEN event.event_type::text IN ('GOAL', 'MATCH_PENALTY_SAVED') THEN event.secondary_person_id END AS second_id,
      COALESCE(event.event_order, 0) AS event_order,
      event.id
    FROM match_list AS ml
    JOIN public."tbl_Match_Events" AS event
      ON event.match_id = ml.match_id
      AND event.event_type::text IN ('GOAL', 'PENALTY_GOAL', 'OWN_GOAL', 'MATCH_PENALTY_SAVED', 'MATCH_PENALTY_MISSED')
  ),
  -- Kartki zawodników z ich rolą w składzie meczu (trenerzy pominięci). Klucz czasu jak w 079:
  -- minuta · 10000 + doliczona · 100 + event_order.
  card_events AS MATERIALIZED (
    SELECT
      ml.idx AS match_idx,
      ml.match_id,
      event.id,
      event.minute,
      COALESCE(event.minute_extra, 0) AS minute_extra,
      COALESCE(event.event_order, 0) AS event_order,
      CASE
        WHEN event.minute IS NULL THEN NULL
        ELSE event.minute * 10000 + COALESCE(event.minute_extra, 0) * 100 + COALESCE(event.event_order, 0)
      END AS time_key,
      CASE WHEN event.team_id = ml.home_team_id THEN 1 WHEN event.team_id = ml.away_team_id THEN 2 ELSE 0 END AS side,
      CASE event.event_type::text WHEN 'YELLOW_CARD' THEN 0 WHEN 'SECOND_YELLOW_CARD' THEN 1 ELSE 2 END AS kind,
      event.primary_person_id AS person_id,
      participant.role AS participant_role,
      participant.is_starting
    FROM match_list AS ml
    JOIN public."tbl_Match_Events" AS event
      ON event.match_id = ml.match_id
      AND event.event_type::text IN ('YELLOW_CARD', 'SECOND_YELLOW_CARD', 'RED_CARD')
    LEFT JOIN LATERAL (
      SELECT mp.role::text AS role, mp.is_starting
      FROM public."tbl_Match_Participants" AS mp
      WHERE mp.match_id = ml.match_id
        AND mp.person_id = event.primary_person_id
      ORDER BY (mp.role::text = 'PLAYER') DESC
      LIMIT 1
    ) AS participant ON true
    WHERE participant.role IS NULL OR participant.role = 'PLAYER'
  ),
  card_roles AS MATERIALIZED (
    SELECT
      ce.match_idx,
      ce.id,
      ce.minute,
      ce.minute_extra,
      ce.event_order,
      ce.side,
      ce.kind,
      ce.person_id,
      CASE
        WHEN ce.participant_role IS NULL THEN 3
        WHEN ce.is_starting IS TRUE THEN
          CASE WHEN off_sub.time_key IS NOT NULL AND ce.time_key IS NOT NULL AND off_sub.time_key < ce.time_key THEN 2 ELSE 0 END
        WHEN on_sub.time_key IS NOT NULL AND (ce.time_key IS NULL OR on_sub.time_key <= ce.time_key) THEN
          CASE
            WHEN off_sub.time_key IS NOT NULL AND ce.time_key IS NOT NULL
              AND off_sub.time_key > on_sub.time_key AND off_sub.time_key < ce.time_key THEN 2
            ELSE 1
          END
        ELSE 2
      END AS on_pitch,
      on_sub.time_key / 10000 AS on_minute,
      on_sub.time_key / 100 % 100 AS on_extra
    FROM card_events AS ce
    LEFT JOIN LATERAL (
      SELECT min(sub.minute * 10000 + COALESCE(sub.minute_extra, 0) * 100 + COALESCE(sub.event_order, 0)) AS time_key
      FROM public."tbl_Match_Events" AS sub
      WHERE sub.match_id = ce.match_id
        AND sub.event_type::text = 'SUBSTITUTION'
        AND sub.secondary_person_id = ce.person_id
    ) AS on_sub ON true
    LEFT JOIN LATERAL (
      SELECT min(sub.minute * 10000 + COALESCE(sub.minute_extra, 0) * 100 + COALESCE(sub.event_order, 0)) AS time_key
      FROM public."tbl_Match_Events" AS sub
      WHERE sub.match_id = ce.match_id
        AND sub.event_type::text = 'SUBSTITUTION'
        AND sub.primary_person_id = ce.person_id
    ) AS off_sub ON true
  ),
  -- Zmiany: kto zszedł (wyjściowy skład / zmiennik) — do minut na boisku obu grup; od 096 także kiedy wchodzący
  -- opuścił boisko (zmieniony albo z czerwoną kartką) — minuty gry zmiennika od wejścia.
  sub_events AS MATERIALIZED (
    SELECT
      ml.idx AS match_idx,
      event.id,
      event.minute,
      COALESCE(event.minute_extra, 0) AS minute_extra,
      COALESCE(event.event_order, 0) AS event_order,
      CASE WHEN event.team_id = ml.home_team_id THEN 1 WHEN event.team_id = ml.away_team_id THEN 2 ELSE 0 END AS side,
      CASE WHEN off_player.is_starting IS TRUE THEN 0 WHEN off_player.is_starting IS FALSE THEN 1 ELSE 2 END AS off_role,
      LEAST(on_off.minute, on_red.minute) AS on_exit
    FROM match_list AS ml
    JOIN public."tbl_Match_Events" AS event
      ON event.match_id = ml.match_id
      AND event.event_type::text = 'SUBSTITUTION'
    LEFT JOIN LATERAL (
      SELECT mp.is_starting
      FROM public."tbl_Match_Participants" AS mp
      WHERE mp.match_id = ml.match_id
        AND mp.person_id = event.primary_person_id
        AND mp.role::text = 'PLAYER'
      LIMIT 1
    ) AS off_player ON true
    LEFT JOIN LATERAL (
      SELECT min(later.minute) AS minute
      FROM public."tbl_Match_Events" AS later
      WHERE later.match_id = ml.match_id
        AND later.event_type::text = 'SUBSTITUTION'
        AND later.primary_person_id = event.secondary_person_id
        AND later.minute * 10000 + COALESCE(later.minute_extra, 0) * 100 + COALESCE(later.event_order, 0)
          > event.minute * 10000 + COALESCE(event.minute_extra, 0) * 100 + COALESCE(event.event_order, 0)
    ) AS on_off ON true
    LEFT JOIN LATERAL (
      SELECT min(red.minute) AS minute
      FROM public."tbl_Match_Events" AS red
      WHERE red.match_id = ml.match_id
        AND red.event_type::text IN ('SECOND_YELLOW_CARD', 'RED_CARD')
        AND red.primary_person_id = event.secondary_person_id
        AND red.minute * 10000 + COALESCE(red.minute_extra, 0) * 100 + COALESCE(red.event_order, 0)
          >= event.minute * 10000 + COALESCE(event.minute_extra, 0) * 100 + COALESCE(event.event_order, 0)
    ) AS on_red ON true
  ),
  starters AS MATERIALIZED (
    SELECT
      ml.idx AS match_idx,
      count(*) FILTER (WHERE mp.team_id = ml.home_team_id)::int AS home_n,
      count(*) FILTER (WHERE mp.team_id = ml.away_team_id)::int AS away_n
    FROM match_list AS ml
    JOIN public."tbl_Match_Participants" AS mp
      ON mp.match_id = ml.match_id
      AND mp.role::text = 'PLAYER'
      AND mp.is_starting IS TRUE
    GROUP BY ml.idx
  ),
  referee_list AS MATERIALIZED (
    SELECT DISTINCT ON (ml.idx)
      ml.idx AS match_idx,
      mp.person_id,
      public.person_country_on(mp.person_id, ml.match_date) AS country_id
    FROM match_list AS ml
    JOIN public."tbl_Match_Participants" AS mp
      ON mp.match_id = ml.match_id
      AND mp.role::text = 'REFEREE'
    ORDER BY ml.idx, mp.person_id
  ),
  people_list AS MATERIALIZED (
    SELECT
      person.id,
      person.first_name,
      person.last_name,
      person.nickname,
      (row_number() OVER (ORDER BY person.id) - 1)::int AS idx
    FROM public."tbl_People" AS person
    WHERE person.id IN (
      SELECT me.person_id FROM match_events AS me WHERE me.person_id IS NOT NULL
      UNION
      SELECT me.second_id FROM match_events AS me WHERE me.second_id IS NOT NULL
      UNION
      SELECT cr.person_id FROM card_roles AS cr WHERE cr.person_id IS NOT NULL
      UNION
      SELECT rl.person_id FROM referee_list AS rl
    )
  ),
  person_idx AS MATERIALIZED (
    SELECT COALESCE(jsonb_object_agg(p.id::text, p.idx), '{}'::jsonb) AS by_id
    FROM people_list AS p
  ),
  country_list AS MATERIALIZED (
    SELECT
      country.id,
      country.name,
      country.fifa_code::text AS fifa_code,
      (row_number() OVER (ORDER BY country.id) - 1)::int AS idx
    FROM public."tbl_Countries" AS country
    WHERE country.id IN (SELECT rl.country_id FROM referee_list AS rl WHERE rl.country_id IS NOT NULL)
  ),
  country_idx AS MATERIALIZED (
    SELECT COALESCE(jsonb_object_agg(c.id::text, c.idx), '{}'::jsonb) AS by_id
    FROM country_list AS c
  ),
  coded_events AS MATERIALIZED (
    SELECT
      me.match_idx,
      me.event_type IN ('MATCH_PENALTY_SAVED', 'MATCH_PENALTY_MISSED') AS is_miss,
      me.minute,
      me.minute_extra,
      me.event_order,
      me.id,
      jsonb_build_array(
        me.minute,
        me.minute_extra,
        me.side,
        CASE me.event_type
          WHEN 'PENALTY_GOAL' THEN 1
          WHEN 'OWN_GOAL' THEN 2
          WHEN 'MATCH_PENALTY_MISSED' THEN 1
          ELSE 0
        END,
        COALESCE((pi.by_id ->> me.person_id::text)::int, -1),
        COALESCE((pi.by_id ->> me.second_id::text)::int, -1),
        me.event_order
      ) AS item
    FROM match_events AS me
    CROSS JOIN person_idx AS pi
  ),
  match_items AS MATERIALIZED (
    SELECT
      ce.match_idx,
      COALESCE(jsonb_agg(ce.item ORDER BY ce.minute, ce.minute_extra, ce.event_order, ce.id) FILTER (WHERE NOT ce.is_miss), '[]'::jsonb) AS goals,
      COALESCE(jsonb_agg(ce.item ORDER BY ce.minute, ce.minute_extra, ce.event_order, ce.id) FILTER (WHERE ce.is_miss), '[]'::jsonb) AS misses
    FROM coded_events AS ce
    GROUP BY ce.match_idx
  ),
  -- Krotki kartek budowane przed sortowaniem — sortowanie z dołączonym słownikiem osób szło na dysk (ok. 160 MB, 6 s).
  coded_cards AS MATERIALIZED (
    SELECT
      cr.match_idx,
      cr.minute,
      cr.minute_extra,
      cr.event_order,
      cr.id,
      jsonb_build_array(
        cr.minute,
        cr.minute_extra,
        cr.side,
        cr.kind,
        COALESCE((pi.by_id ->> cr.person_id::text)::int, -1),
        cr.on_pitch,
        cr.event_order,
        CASE WHEN cr.on_pitch = 1 THEN cr.on_minute END,
        CASE WHEN cr.on_pitch = 1 THEN cr.on_extra END
      ) AS item
    FROM card_roles AS cr
    CROSS JOIN person_idx AS pi
  ),
  match_cards AS MATERIALIZED (
    SELECT
      cc.match_idx,
      jsonb_agg(cc.item ORDER BY cc.minute NULLS LAST, cc.minute_extra, cc.event_order, cc.id) AS cards
    FROM coded_cards AS cc
    GROUP BY cc.match_idx
  ),
  match_subs AS MATERIALIZED (
    SELECT
      se.match_idx,
      jsonb_agg(
        jsonb_build_array(se.minute, se.minute_extra, se.side, se.off_role, se.event_order, se.on_exit)
        ORDER BY se.minute NULLS LAST, se.minute_extra, se.event_order, se.id
      ) AS subs
    FROM sub_events AS se
    GROUP BY se.match_idx
  ),
  match_referee AS MATERIALIZED (
    SELECT
      rl.match_idx,
      jsonb_build_array(
        COALESCE((pi.by_id ->> rl.person_id::text)::int, -1),
        COALESCE((ci.by_id ->> rl.country_id::text)::int, -1)
      ) AS referee
    FROM referee_list AS rl
    CROSS JOIN person_idx AS pi
    CROSS JOIN country_idx AS ci
  )
  SELECT jsonb_build_object(
    'version', (SELECT version FROM public."tbl_Public_Cache_Version" WHERE cache_key = 'global'),
    'people', (
      SELECT COALESCE(jsonb_agg(jsonb_build_array(p.id, p.first_name, p.last_name, p.nickname) ORDER BY p.idx), '[]'::jsonb)
      FROM people_list AS p
    ),
    'countries', (
      SELECT COALESCE(jsonb_agg(jsonb_build_array(c.name, c.fifa_code) ORDER BY c.idx), '[]'::jsonb)
      FROM country_list AS c
    ),
    'matches', (
      SELECT COALESCE(
        jsonb_agg(
          jsonb_build_array(
            ml.idx,
            ml.home_goals_ht,
            ml.away_goals_ht,
            COALESCE(mi.goals, '[]'::jsonb),
            COALESCE(mi.misses, '[]'::jsonb),
            COALESCE(mc.cards, '[]'::jsonb),
            COALESCE(ms.subs, '[]'::jsonb),
            jsonb_build_array(COALESCE(st.home_n, 0), COALESCE(st.away_n, 0)),
            mr.referee
          )
          ORDER BY ml.idx
        ),
        '[]'::jsonb
      )
      FROM match_list AS ml
      LEFT JOIN match_items AS mi ON mi.match_idx = ml.idx
      LEFT JOIN match_cards AS mc ON mc.match_idx = ml.idx
      LEFT JOIN match_subs AS ms ON ms.match_idx = ml.idx
      LEFT JOIN starters AS st ON st.match_idx = ml.idx
      LEFT JOIN match_referee AS mr ON mr.match_idx = ml.idx
    )
  );
$$;

REVOKE ALL ON FUNCTION public.get_public_match_summary() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_match_summary() TO service_role;

COMMIT;
