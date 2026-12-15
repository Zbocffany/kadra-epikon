-- 093_public_match_summary.sql
--
-- Mecze → Wyniki (decyzja użytkownika 2026-12-15): przebieg wyniku — do przerwy, pierwszy gol, najwyższe prowadzenie
-- i strata, odwrócone i roztrwonione mecze, gole rozstrzygające w końcówce, przebieg gol po golu w rozwinięciu.
-- Pierwsza część zbioru „podsumowanie meczu” (`match-summary`): zamiast pełnych zbiorów piłkarzy (374 KB po kompresji,
-- 6–8 s na zimno przed 092) mały zbiór tylko z tym, czego potrzebują zakładki Meczów. Później dojdą kartki, zmiany
-- i debiutanci (zakładki Gole / Kartki / Skład) — nowy format w rejestrze.
--
-- Wynik:
--   { version,
--     people:  [[id, first_name, last_name, nickname], ...]   — strzelcy goli (obu drużyn, także samobójczych),
--     matches: [[matchIdx, htHome, htAway, [[minuta, doliczona, strona, rodzaj, strzelec], ...]], ...] }
--   matchIdx — numer meczu z katalogu (v_public_matches.idx); mecze liczone do statystyk, bez walkowerów (jak 062).
--   htHome / htAway — wynik do przerwy z tbl_Matches (home_goals_ht / away_goals_ht; null = nie wpisany).
--   Gole po kolei: minuta, doliczona (0 = brak), kolejność event_order, id — jak 085 / 088 / 089.
--   strona — drużyna, której gol się liczy (team_id zdarzenia): 1 gospodarz, 2 gość (0 — drużyna spoza meczu);
--   rodzaj — 0 gol, 1 z karnego, 2 samobójczy; strzelec — numer w `people`, -1 = bez strzelca w danych.
--   Bez serii rzutów karnych (wynik serii jest w katalogu).
--
-- Sprawdzone 2026-12-15 (tylko odczyt): w każdym z 525 meczów do statystyk (z walkowerem) liczba goli zgodna z wynikiem,
-- wynik do przerwy zgodny z golami do 45. minuty (z doliczonym 45+), każdy gol z minutą.
--
-- Bez podbicia wersji cache: nowa funkcja i nowy zbiór, w cache nie ma jeszcze nic do odświeżenia.

BEGIN;

CREATE OR REPLACE FUNCTION public.get_public_match_summary()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  -- Budowa jak 091 / 092: pośrednie wyniki liczone raz (MATERIALIZED), złączenia z tabelami po indeksach, numer
  -- strzelca ze słownika jsonb liczony przed sortowaniem goli (bez złączeń między CTE).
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
  goal_events AS MATERIALIZED (
    SELECT
      ml.idx AS match_idx,
      event.minute,
      COALESCE(event.minute_extra, 0) AS minute_extra,
      CASE WHEN event.team_id = ml.home_team_id THEN 1 WHEN event.team_id = ml.away_team_id THEN 2 ELSE 0 END AS side,
      CASE event.event_type::text WHEN 'PENALTY_GOAL' THEN 1 WHEN 'OWN_GOAL' THEN 2 ELSE 0 END AS kind,
      event.primary_person_id AS person_id,
      COALESCE(event.event_order, 0) AS event_order,
      event.id
    FROM match_list AS ml
    JOIN public."tbl_Match_Events" AS event
      ON event.match_id = ml.match_id
      AND event.event_type::text IN ('GOAL', 'PENALTY_GOAL', 'OWN_GOAL')
  ),
  scorers AS MATERIALIZED (
    SELECT
      person.id,
      person.first_name,
      person.last_name,
      person.nickname,
      (row_number() OVER (ORDER BY person.id) - 1)::int AS idx
    FROM public."tbl_People" AS person
    WHERE person.id IN (SELECT ge.person_id FROM goal_events AS ge WHERE ge.person_id IS NOT NULL)
  ),
  scorer_idx AS MATERIALIZED (
    SELECT COALESCE(jsonb_object_agg(s.id::text, s.idx), '{}'::jsonb) AS by_id
    FROM scorers AS s
  ),
  coded_goals AS MATERIALIZED (
    SELECT
      ge.match_idx,
      ge.minute,
      ge.minute_extra,
      ge.event_order,
      ge.id,
      jsonb_build_array(
        ge.minute,
        ge.minute_extra,
        ge.side,
        ge.kind,
        COALESCE((si.by_id ->> ge.person_id::text)::int, -1)
      ) AS goal
    FROM goal_events AS ge
    CROSS JOIN scorer_idx AS si
  ),
  match_goals AS MATERIALIZED (
    SELECT cg.match_idx, jsonb_agg(cg.goal ORDER BY cg.minute, cg.minute_extra, cg.event_order, cg.id) AS goals
    FROM coded_goals AS cg
    GROUP BY cg.match_idx
  )
  SELECT jsonb_build_object(
    'version', (SELECT version FROM public."tbl_Public_Cache_Version" WHERE cache_key = 'global'),
    'people', (
      SELECT COALESCE(jsonb_agg(jsonb_build_array(s.id, s.first_name, s.last_name, s.nickname) ORDER BY s.idx), '[]'::jsonb)
      FROM scorers AS s
    ),
    'matches', (
      SELECT COALESCE(
        jsonb_agg(jsonb_build_array(ml.idx, ml.home_goals_ht, ml.away_goals_ht, COALESCE(mg.goals, '[]'::jsonb)) ORDER BY ml.idx),
        '[]'::jsonb
      )
      FROM match_list AS ml
      LEFT JOIN match_goals AS mg ON mg.match_idx = ml.idx
    )
  );
$$;

REVOKE ALL ON FUNCTION public.get_public_match_summary() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_match_summary() TO service_role;

COMMIT;
