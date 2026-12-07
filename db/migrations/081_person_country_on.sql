-- 081_person_country_on.sql
--
-- Kraj osoby w danym dniu (2026-12-06) — „kogo reprezentowała w tym meczu”: sędzia i trener na stronie meczu,
-- wybór osoby w formularzu meczu. Jedna definicja w SQL (jak football_successor_of z 070).
--
-- Dane: lista krajów reprezentowanych (tbl_Person_Countries, bez dat) + historia miasta urodzenia
-- (tbl_City_Country_Periods) + następcy krajów (tbl_Successions). Bez nowych danych. Dla każdego kraju z listy:
--   1) kraj z listy = dzisiejszy kraj miasta urodzenia → kraj, do którego miasto należało w tym dniu
--      (Habermann: Niemcy, Weissensee w 1989 → NRD; Łobanowski: Ukraina, Kijów w 1989 → ZSRR);
--   2) inaczej wstecz po następcach, jeśli w tym dniu następca jeszcze nie istniał
--      (Niemcy w 1980 → RFN, Rosja w 1987 → ZSRR, Serbia w 1999 → Jugosławia);
--   3) inaczej kraj z listy (urodzony we Lwowie, reprezentuje Polskę → Polska).
-- Kilka krajów na liście: najpierw kraj drużyny, którą osoba prowadzi w tym meczu (trener z dwoma obywatelstwami:
-- Guimarães, Brazylia + Kostaryka, jako trener Kostaryki → Kostaryka; parametr p_prefer_country_id, u sędziego NULL),
-- potem kraj, który w tym dniu nie był już zastąpiony przez następcę, potem kraj z reguły 1 (miasto urodzenia),
-- potem nazwa. Osoba bez listy → NULL.

BEGIN;

-- Poprzednik kraju w danym dniu: wstecz po następcach, dopóki następca powstał po tym dniu.
CREATE OR REPLACE FUNCTION public.football_predecessor_on(p_country_id uuid, p_date date)
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  WITH RECURSIVE walk AS (
    SELECT p_country_id AS country_id, ARRAY[]::uuid[] AS traversed, 0 AS depth

    UNION ALL

    SELECT predecessor.precountry_id, walk.traversed || predecessor.id, walk.depth + 1
    FROM walk
    JOIN LATERAL (
      SELECT succession.id, succession.precountry_id
      FROM public."tbl_Successions" AS succession
      WHERE succession.postcountry_id = walk.country_id
        AND succession.precountry_id IS NOT NULL
        AND succession.effective_date IS NOT NULL
        AND succession.effective_date > p_date
        AND NOT succession.id = ANY(walk.traversed)
      ORDER BY succession.effective_date ASC, succession.id ASC
      LIMIT 1
    ) AS predecessor ON true
    WHERE walk.depth < 32
  )
  SELECT country_id FROM walk ORDER BY depth DESC LIMIT 1
$$;

-- Czy kraj był w tym dniu już zastąpiony przez następcę (ostatnia zmiana do tego dnia: kraj jako poprzednik)?
-- Niemcy: 1980 → tak (Niemcy → RFN 1945), 2000 → nie (RFN → Niemcy 1990). Kraj bez następców → nie.
CREATE OR REPLACE FUNCTION public.country_succeeded_on(p_country_id uuid, p_date date)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE((
    SELECT succession.precountry_id = p_country_id
    FROM public."tbl_Successions" AS succession
    WHERE (succession.precountry_id = p_country_id OR succession.postcountry_id = p_country_id)
      AND succession.effective_date IS NOT NULL
      AND succession.effective_date <= p_date
    ORDER BY succession.effective_date DESC, (succession.postcountry_id = p_country_id) DESC
    LIMIT 1
  ), false)
$$;

CREATE OR REPLACE FUNCTION public.person_country_on(p_person_id uuid, p_date date, p_prefer_country_id uuid DEFAULT NULL)
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  WITH person AS (
    SELECT person.birth_city_id, city.current_country_id AS city_today
    FROM public."tbl_People" AS person
    LEFT JOIN public."tbl_Cities" AS city ON city.id = person.birth_city_id
    WHERE person.id = p_person_id
  ),
  city_on_date AS (
    SELECT period.country_id
    FROM public."tbl_City_Country_Periods" AS period
    JOIN person ON period.city_id = person.birth_city_id
    WHERE p_date >= COALESCE(period.valid_from, '-infinity'::date)
      AND p_date <= COALESCE(period.valid_to, 'infinity'::date)
    LIMIT 1
  ),
  resolved AS (
    SELECT
      CASE
        WHEN listed.country_id = person.city_today AND EXISTS (SELECT 1 FROM city_on_date)
          THEN (SELECT country_id FROM city_on_date)
        ELSE public.football_predecessor_on(listed.country_id, p_date)
      END AS country_id,
      (listed.country_id = person.city_today AND EXISTS (SELECT 1 FROM city_on_date)) AS by_city
    FROM public."tbl_Person_Countries" AS listed
    CROSS JOIN person
    WHERE listed.person_id = p_person_id
  )
  SELECT resolved.country_id
  FROM resolved
  JOIN public."tbl_Countries" AS country ON country.id = resolved.country_id
  ORDER BY
    (resolved.country_id = p_prefer_country_id) IS TRUE DESC,
    public.country_succeeded_on(resolved.country_id, p_date),
    resolved.by_city DESC,
    country.name
  LIMIT 1
$$;

-- Dla aplikacji: wiele osób, jeden dzień (strona meczu, wybór osoby w formularzu meczu). p_prefer_country_ids —
-- równoległa lista (kraj drużyny trenera w meczu) albo NULL.
CREATE OR REPLACE FUNCTION public.get_people_countries_on(p_person_ids uuid[], p_date date, p_prefer_country_ids uuid[] DEFAULT NULL)
RETURNS TABLE (person_id uuid, country_id uuid, country_name text, fifa_code text)
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT people.id, country.id, country.name, btrim(country.fifa_code)
  FROM unnest(p_person_ids, COALESCE(p_prefer_country_ids, ARRAY[]::uuid[])) AS people(id, prefer_country_id)
  JOIN public."tbl_Countries" AS country ON country.id = public.person_country_on(people.id, p_date, people.prefer_country_id)
  WHERE people.id IS NOT NULL
$$;

REVOKE ALL ON FUNCTION public.football_predecessor_on(uuid, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.country_succeeded_on(uuid, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.person_country_on(uuid, date, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_people_countries_on(uuid[], date, uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.football_predecessor_on(uuid, date) TO service_role;
GRANT EXECUTE ON FUNCTION public.country_succeeded_on(uuid, date) TO service_role;
GRANT EXECUTE ON FUNCTION public.person_country_on(uuid, date, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_people_countries_on(uuid[], date, uuid[]) TO service_role;

COMMIT;
