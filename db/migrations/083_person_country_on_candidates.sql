-- 083_person_country_on_candidates.sql
--
-- Poprawka reguły kraju osoby w danym dniu (081), 2026-12-06. Luka: osoba urodzona na terenie późniejszej NRD,
-- która reprezentowała RFN (Helmut Schön — Drezno, trener RFN), dostawała NRD, bo reguła „miasto urodzenia
-- w dniu meczu” zastępowała kraj z listy. Teraz każdy kraj z listy daje kandydatów:
--   • miasto  — kraj z listy = dzisiejszy kraj miasta urodzenia → kraj miasta w tym dniu (Habermann 1989 → NRD);
--   • wpis    — kraj z listy inny niż dzisiejszy kraj miasta urodzenia, wstecz po następcach (urodzony we Lwowie,
--               reprezentuje Polskę → Polska; sędzia RFN urodzony w Lipsku z wpisanym RFN → RFN);
--   • następca — kraj z listy wstecz po następcach (Niemcy w 1974 → RFN, Rosja w 1987 → ZSRR).
-- Kolejność: kraj drużyny, którą osoba prowadzi w meczu (Schön przy RFN → RFN; Guimarães przy Kostaryce → Kostaryka),
-- potem kraj jeszcze niezastąpiony przez następcę, potem wpis, miasto, następca, na końcu nazwa.
-- Sukcesje krajów (tbl_Successions, football_successor_of, statystyki drużyn i karta Kraje) — bez zmian.

BEGIN;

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
  listed AS (
    SELECT
      entry.country_id,
      (entry.country_id = person.city_today AND EXISTS (SELECT 1 FROM city_on_date)) AS is_homeland
    FROM public."tbl_Person_Countries" AS entry
    CROSS JOIN person
    WHERE entry.person_id = p_person_id
  ),
  candidates AS (
    -- miasto (1): kraj miasta urodzenia w tym dniu
    SELECT (SELECT country_id FROM city_on_date) AS country_id, 1 AS kind
    FROM listed WHERE listed.is_homeland
    UNION ALL
    -- wpis (0) albo następca (2): kraj z listy wstecz po następcach
    SELECT public.football_predecessor_on(listed.country_id, p_date), CASE WHEN listed.is_homeland THEN 2 ELSE 0 END
    FROM listed
  )
  SELECT candidates.country_id
  FROM candidates
  JOIN public."tbl_Countries" AS country ON country.id = candidates.country_id
  ORDER BY
    (candidates.country_id = p_prefer_country_id) IS TRUE DESC,
    public.country_succeeded_on(candidates.country_id, p_date),
    candidates.kind,
    country.name
  LIMIT 1
$$;

REVOKE ALL ON FUNCTION public.person_country_on(uuid, date, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.person_country_on(uuid, date, uuid) TO service_role;

-- Zbiór sędziów liczy kraje funkcją person_country_on — odświeżenie cache publicznych danych.
INSERT INTO public."tbl_Public_Cache_Version" ("cache_key", "version", "updated_at")
VALUES ('global', 1, now())
ON CONFLICT ("cache_key") DO UPDATE
  SET "version" = public."tbl_Public_Cache_Version"."version" + 1,
      "updated_at" = now();

COMMIT;
