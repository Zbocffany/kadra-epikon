-- 094_public_match_summary_assists_misses.sql
--
-- Mecze → Gole (decyzja użytkownika 2026-12-16): zbiór „podsumowanie meczu” (`match-summary`, migracja 093) w formacie 2
-- — przy golu asystent, przy meczu niewykorzystane rzuty karne (obronione i chybione). Rozwinięcie meczu pokazuje
-- asysty i niewykorzystane karne, widok Karne — karne Polski i rywala (gole / wszystkie).
--
-- Wynik (zmiany wobec 093 — dopisane na końcu krotek, format 1 czyta je bez zmian):
--   { version,
--     people:  [[id, first_name, last_name, nickname], ...]   — strzelcy, asystenci, wykonawcy i bramkarze karnych,
--     matches: [[matchIdx, htHome, htAway,
--                [[minuta, doliczona, strona, rodzaj, strzelec, asystent], ...],
--                [[minuta, doliczona, strona, rodzaj, wykonawca, bramkarz], ...]], ...] }
--   Gol: asystent — numer w `people` (-1 = bez asysty w danych); tylko przy zwykłym golu (GOAL) — przy karnym i
--   samobójczym asysty nie ma (konwencja 027; 9 samobójczych z wpisaną drugą osobą — pomijane).
--   Niewykorzystany karny (MATCH_PENALTY_SAVED / MATCH_PENALTY_MISSED): strona — drużyna wykonawcy (team_id; sprawdzone
--   2026-12-16 na 24 zdarzeniach: zgodna ze składem wykonawcy), rodzaj — 0 obroniony, 1 chybiony, bramkarz — przy
--   obronionym, gdy wpisany (dziś 3 z 18), inaczej -1. Kolejność: minuta, doliczona, event_order, id.
--
-- Bez podbicia wersji cache: format zbioru w rejestrze 1 → 2 (inny klucz cache). Kolejność wdrożenia: najpierw ta
-- migracja, potem kod (lib/public/data/server.ts odrzuca odpowiedź bez nowych pól — nie zapisze jej w cache jako f=2).

BEGIN;

CREATE OR REPLACE FUNCTION public.get_public_match_summary()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  -- Budowa jak 093: pośrednie wyniki liczone raz (MATERIALIZED), numery osób ze słownika jsonb liczone przed
  -- sortowaniem (bez złączeń między CTE).
  WITH
  match_list AS MATERIALIZED (
    SELECT
      m.idx,
      m.id AS match_id,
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
    )
  ),
  person_idx AS MATERIALIZED (
    SELECT COALESCE(jsonb_object_agg(p.id::text, p.idx), '{}'::jsonb) AS by_id
    FROM people_list AS p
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
        COALESCE((pi.by_id ->> me.second_id::text)::int, -1)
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
  )
  SELECT jsonb_build_object(
    'version', (SELECT version FROM public."tbl_Public_Cache_Version" WHERE cache_key = 'global'),
    'people', (
      SELECT COALESCE(jsonb_agg(jsonb_build_array(p.id, p.first_name, p.last_name, p.nickname) ORDER BY p.idx), '[]'::jsonb)
      FROM people_list AS p
    ),
    'matches', (
      SELECT COALESCE(
        jsonb_agg(
          jsonb_build_array(ml.idx, ml.home_goals_ht, ml.away_goals_ht, COALESCE(mi.goals, '[]'::jsonb), COALESCE(mi.misses, '[]'::jsonb))
          ORDER BY ml.idx
        ),
        '[]'::jsonb
      )
      FROM match_list AS ml
      LEFT JOIN match_items AS mi ON mi.match_idx = ml.idx
    )
  );
$$;

REVOKE ALL ON FUNCTION public.get_public_match_summary() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_match_summary() TO service_role;

COMMIT;
