-- 072_clubs_card.sql
--
-- Karta Kluby (Kadra V2): zbiór „klub zawodnika w meczu” (player-clubs).
--
-- Dla każdego zawodnika w składzie meczu Polski (te same mecze co get_public_players_data: statystyczne,
-- bez walkowerów, bez powołanych spoza kadry meczowej) — klub, w którym grał w dniu meczu:
-- wpisany w składzie (club_team_id), a bez wpisu — okres gry zawodnika z dnia meczu (tbl_Person_Team_Periods),
-- jak na stronie meczu. Występy, gole i minuty karta bierze z faktów piłkarzy (players-poland / players-rivals),
-- łącząc je z tym zbiorem po (osoba, numer meczu) — jedna definicja występu i gola dla kart Piłkarze i Kluby.
-- Bez v_player_match_facts (bez zdarzeń meczowych) — zbiór jest lekki.
--
-- Wynik: { version, poland: <część>, rivals: <część> } — części jak w get_public_players_data (zawodnik po stronie
-- Polski / rywala); serwer dzieli je na zbiory player-clubs-poland i player-clubs-rivals (tryb Polska nie pobiera rywali).
-- Część: { clubs:   [[id, obecna nazwa, kod FIFA kraju klubu, nazwa kraju klubu]],  (kraj = obecny kraj miasta klubu)
--          periods: [[clubIdx, dawna nazwa, od, do]],                                (071, do nazw z dnia meczu)
--          people:  [personId],
--          facts:   [[personIdx, matchIdx (katalog), clubIdx]] }

BEGIN;

CREATE OR REPLACE FUNCTION public.get_public_player_clubs()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH
  poland_country AS (
    SELECT id FROM public."tbl_Countries" WHERE name ILIKE 'Polska' LIMIT 1
  ),
  match_poland AS MATERIALIZED (
    SELECT
      m.idx,
      m.id AS match_id,
      m.match_date,
      CASE
        WHEN home.country_id = (SELECT id FROM poland_country) THEN m.home_team_id
        WHEN away.country_id = (SELECT id FROM poland_country) THEN m.away_team_id
      END AS poland_team_id
    FROM public.v_public_matches AS m
    JOIN public."tbl_Teams" AS home ON home.id = m.home_team_id
    JOIN public."tbl_Teams" AS away ON away.id = m.away_team_id
    WHERE m.is_stats_match
      AND m.result_type IS DISTINCT FROM 'WALKOVER'
      AND (home.country_id = (SELECT id FROM poland_country) OR away.country_id = (SELECT id FROM poland_country))
  ),
  -- Część jak w get_public_players_data: zawodnik po stronie Polski = „poland”, po stronie rywala = „rivals”.
  appearances AS MATERIALIZED (
    SELECT
      mp.person_id,
      mpol.idx AS match_idx,
      mpol.match_date,
      mp.club_team_id,
      CASE WHEN mp.team_id = mpol.poland_team_id THEN 'poland' ELSE 'rivals' END AS part
    FROM public."tbl_Match_Participants" AS mp
    JOIN match_poland AS mpol ON mpol.match_id = mp.match_id
    WHERE mp.role::text = 'PLAYER'
      AND mp.squad_role::text IS DISTINCT FROM 'CALLED_UP'
      AND mp.team_id IS NOT NULL
  ),
  resolved AS MATERIALIZED (
    SELECT a.part, a.person_id, a.match_idx, team.club_id
    FROM appearances AS a
    LEFT JOIN LATERAL (
      SELECT period.club_team_id
      FROM public."tbl_Person_Team_Periods" AS period
      WHERE a.club_team_id IS NULL
        AND period.person_id = a.person_id
        AND period.valid_from <= a.match_date
        AND (period.valid_to IS NULL OR period.valid_to >= a.match_date)
      ORDER BY period.valid_from DESC
      LIMIT 1
    ) AS derived ON true
    JOIN public."tbl_Teams" AS team ON team.id = COALESCE(a.club_team_id, derived.club_team_id)
    WHERE team.club_id IS NOT NULL
  ),
  -- Numery osób i klubów od razu z dense_rank() — bez złączeń między wynikami pośrednimi (planer szacuje je na
  -- 1 wiersz i wybiera pętle zagnieżdżone: przy ~15 tys. wpisów to przekroczenie limitu czasu, jak kiedyś w 063).
  numbered AS MATERIALIZED (
    SELECT
      r.part,
      r.person_id,
      r.match_idx,
      r.club_id,
      (dense_rank() OVER (PARTITION BY r.part ORDER BY r.person_id) - 1)::int AS person_idx,
      (dense_rank() OVER (PARTITION BY r.part ORDER BY r.club_id) - 1)::int AS club_idx
    FROM resolved AS r
  ),
  part_people AS MATERIALIZED (
    SELECT DISTINCT n.part, n.person_idx, n.person_id
    FROM numbered AS n
  ),
  club_info AS MATERIALIZED (
    SELECT
      pc.part,
      pc.club_idx,
      club.id,
      club.name,
      country.fifa_code::text AS fifa_code,
      country.name AS country_name
    FROM (SELECT DISTINCT n.part, n.club_idx, n.club_id FROM numbered AS n) AS pc
    JOIN public."tbl_Clubs" AS club ON club.id = pc.club_id
    LEFT JOIN public."tbl_Cities" AS city ON city.id = club.club_city_id
    LEFT JOIN public."tbl_Countries" AS country ON country.id = city.current_country_id
  ),
  part_json AS (
    SELECT
      parts.part,
      jsonb_build_object(
        'clubs', (
          SELECT COALESCE(jsonb_agg(jsonb_build_array(ci.id, ci.name, ci.fifa_code, ci.country_name) ORDER BY ci.club_idx), '[]'::jsonb)
          FROM club_info AS ci
          WHERE ci.part = parts.part
        ),
        'periods', (
          SELECT COALESCE(jsonb_agg(jsonb_build_array(ci.club_idx, p.name, p.valid_from, p.valid_to) ORDER BY ci.club_idx, p.valid_to), '[]'::jsonb)
          FROM club_info AS ci
          JOIN public."tbl_Club_Name_Periods" AS p ON p.club_id = ci.id
          WHERE ci.part = parts.part
        ),
        'people', (
          SELECT COALESCE(jsonb_agg(pp.person_id ORDER BY pp.person_idx), '[]'::jsonb)
          FROM part_people AS pp
          WHERE pp.part = parts.part
        ),
        'facts', (
          SELECT COALESCE(jsonb_agg(jsonb_build_array(n.person_idx, n.match_idx, n.club_idx) ORDER BY n.match_idx, n.person_idx), '[]'::jsonb)
          FROM numbered AS n
          WHERE n.part = parts.part
        )
      ) AS data
    FROM (VALUES ('poland'), ('rivals')) AS parts(part)
  )
  SELECT jsonb_build_object(
    'version', (SELECT version FROM public."tbl_Public_Cache_Version" WHERE cache_key = 'global'),
    'poland', (SELECT data FROM part_json WHERE part = 'poland'),
    'rivals', (SELECT data FROM part_json WHERE part = 'rivals')
  )
$$;

REVOKE ALL ON FUNCTION public.get_public_player_clubs() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_player_clubs() TO service_role;

COMMIT;
