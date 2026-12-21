-- 099_admin_activity_check.sql
--
-- Panel admina → Kontrole → „Aktywność piłkarzy” (pomysł użytkownika 2026-12-21). Znacznik tbl_People.is_active =
-- jeszcze gra w piłkę (na dowolnym poziomie), więc dwie listy osób do przejrzenia:
--   'active'   — aktywni, a raczej już nie grają: zmarli, bez daty urodzenia, starsi niż p_active_over lat, trenerzy,
--                sędziowie;
--   'inactive' — nieaktywni, a mogą jeszcze grać: piłkarze żyjący, najwyżej p_inactive_upto lat.
-- Brane są osoby z udziałem w jakimkolwiek meczu (piłkarz w kadrze meczowej — bez samych powołań, trener, sędzia),
-- także w meczach niepublicznych (admin widzi wszystko).
--
-- get_admin_activity_check(p_active_over, p_inactive_upto) → jsonb:
--   { activeOver, inactiveUpto, rows: [{ list, id, firstName, lastName, nickname, birthDate, deathDate, isActive, age,
--     side ('PL' — grał w kadrze Polski, 'RIVAL' — grał tylko przeciw Polsce, 'NONE' — nie grał), coach, referee,
--     matches (mecze w kadrze meczowej jako piłkarz), lastMatchDate, lastTeamName, lastTeamFifa }] }
--
-- Tylko odczyt, bez nowych tabel i indeksów (jedno przejście po tbl_Match_Participants, złączenia po kluczach
-- głównych); funkcja tylko dla service_role (panel admina). Danych publicznych nie zmienia — bez podbicia wersji cache.

BEGIN;

CREATE OR REPLACE FUNCTION public.get_admin_activity_check(
  p_active_over integer DEFAULT 45,
  p_inactive_upto integer DEFAULT 35
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH
  poland AS (
    SELECT COALESCE(
      (SELECT id FROM public."tbl_Countries" WHERE fifa_code = 'POL' LIMIT 1),
      (SELECT id FROM public."tbl_Countries" WHERE name ILIKE 'Polska' LIMIT 1)
    ) AS id
  ),
  part AS MATERIALIZED (
    SELECT
      mp.id AS participant_id,
      mp.person_id,
      mp.role::text AS role,
      mp.match_id,
      mp.team_id,
      m.match_date,
      team.country_id
    FROM public."tbl_Match_Participants" AS mp
    JOIN public."tbl_Matches" AS m ON m.id = mp.match_id
    LEFT JOIN public."tbl_Teams" AS team ON team.id = mp.team_id
    WHERE mp.role::text IN ('COACH', 'REFEREE')
       OR (mp.role::text = 'PLAYER' AND mp.squad_role::text IS DISTINCT FROM 'CALLED_UP')
  ),
  roles AS (
    SELECT
      person_id,
      bool_or(role = 'PLAYER' AND country_id = (SELECT id FROM poland)) AS pl_player,
      bool_or(role = 'PLAYER') AS player,
      bool_or(role = 'COACH') AS coach,
      bool_or(role = 'REFEREE') AS referee,
      count(DISTINCT match_id) FILTER (WHERE role = 'PLAYER') AS matches
    FROM part
    GROUP BY person_id
  ),
  -- Ostatni mecz jako piłkarz i drużyna, w której wtedy był (kraj albo klub).
  last_player AS (
    SELECT DISTINCT ON (person_id) person_id, match_date, team_id
    FROM part
    WHERE role = 'PLAYER'
    ORDER BY person_id, match_date DESC, participant_id DESC
  ),
  candidates AS (
    SELECT
      person.id,
      person.first_name,
      person.last_name,
      person.nickname,
      person.birth_date,
      person.death_date,
      COALESCE(person.is_active, false) AS is_active,
      CASE WHEN person.birth_date IS NULL THEN NULL ELSE date_part('year', age(current_date, person.birth_date))::int END AS age,
      roles.pl_player,
      roles.player,
      roles.coach,
      roles.referee,
      roles.matches
    FROM public."tbl_People" AS person
    JOIN roles ON roles.person_id = person.id
  ),
  listed AS (
    SELECT
      c.*,
      CASE
        WHEN c.is_active AND (
          c.death_date IS NOT NULL
          OR c.birth_date IS NULL
          OR c.age > p_active_over
          OR c.coach
          OR c.referee
        ) THEN 'active'
        WHEN NOT c.is_active AND c.player AND c.death_date IS NULL AND c.age <= p_inactive_upto THEN 'inactive'
      END AS list
    FROM candidates AS c
  )
  SELECT jsonb_build_object(
    'activeOver', p_active_over,
    'inactiveUpto', p_inactive_upto,
    'rows', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'list', l.list,
            'id', l.id,
            'firstName', l.first_name,
            'lastName', l.last_name,
            'nickname', l.nickname,
            'birthDate', l.birth_date,
            'deathDate', l.death_date,
            'isActive', l.is_active,
            'age', l.age,
            'side', CASE WHEN l.pl_player THEN 'PL' WHEN l.player THEN 'RIVAL' ELSE 'NONE' END,
            'coach', l.coach,
            'referee', l.referee,
            'matches', l.matches,
            'lastMatchDate', lp.match_date,
            'lastTeamName', CASE
              WHEN team.country_id IS NOT NULL THEN country.name
              WHEN team.club_id IS NOT NULL THEN club.name
            END,
            'lastTeamFifa', CASE WHEN team.country_id IS NOT NULL THEN country.fifa_code::text END
          )
          ORDER BY l.last_name, l.first_name, l.id
        )
        FROM listed AS l
        LEFT JOIN last_player AS lp ON lp.person_id = l.id
        LEFT JOIN public."tbl_Teams" AS team ON team.id = lp.team_id
        LEFT JOIN public."tbl_Countries" AS country ON country.id = team.country_id
        LEFT JOIN public."tbl_Clubs" AS club ON club.id = team.club_id
        WHERE l.list IS NOT NULL
      ),
      '[]'::jsonb
    )
  )
$$;

REVOKE ALL ON FUNCTION public.get_admin_activity_check(integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_activity_check(integer, integer) TO service_role;

COMMIT;
