-- 087_public_countries.sql
--
-- Mapy Europy i świata kart V2 (Mecze, Frekwencja, Sędziowie): nazwa kraju bez danych po wskazaniu („Gwinea · 0
-- meczów”, decyzja użytkownika 2026-12-10). Mapa zna tylko kod FIFA kształtu, a zbiory kart mają wyłącznie kraje
-- ze swoich meczów — stąd mały zbiór `countries` ze wszystkimi krajami z bazy (w bazie są wszystkie kraje z federacją
-- piłkarską, także te, z którymi Polska nie grała; 226 wierszy, każdy z kodem FIFA). Pobierany dopiero po otwarciu
-- mapy (nie ma go w PAGE_DATASETS), ok. 2 KB po kompresji.
--
-- Wynik: { version, countries: [[kod FIFA, nazwa], ...] } — kolejność po nazwie. Dawne państwa (ZSRR, NRD) też są —
-- nie mają kształtu na dzisiejszej mapie, więc mapa ich nie użyje.
--
-- Bez podbicia wersji cache: nowa funkcja i nowy zbiór, w cache nie ma jeszcze nic do odświeżenia.

BEGIN;

CREATE OR REPLACE FUNCTION public.get_public_countries()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object(
    'version', (SELECT version FROM public."tbl_Public_Cache_Version" WHERE cache_key = 'global'),
    'countries', (
      SELECT COALESCE(jsonb_agg(jsonb_build_array(trim(country.fifa_code::text), country.name) ORDER BY country.name), '[]'::jsonb)
      FROM public."tbl_Countries" AS country
      WHERE country.name IS NOT NULL
        AND country.fifa_code IS NOT NULL
        AND trim(country.fifa_code::text) <> ''
    )
  );
$$;

REVOKE ALL ON FUNCTION public.get_public_countries() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_countries() TO service_role;

COMMIT;
