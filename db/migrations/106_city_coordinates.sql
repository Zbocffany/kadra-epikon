-- 106_city_coordinates.sql
--
-- Karta Miasta i stadiony → mapa miast (decyzja użytkownika 2026-12-30): kropki miast na mapie z ujęciami
-- Europa · Świat · Polska, jak w Klubach; wielkość kropki = mecze, stadiony albo średnia frekwencja.
-- Miasto dostaje współrzędne (WGS84, stopnie dziesiętne; 5 miejsc po przecinku ≈ 1 m) i identyfikator Wikidata
-- (jak tbl_Clubs.wikidata_id z 080): jedna pozycja Wikidata = jedno miasto (indeks unikalny).
--
-- Współrzędne są pełne albo puste (obie naraz). Pusty = brak; mapa pomija takie miasto i pokazuje je w zestawieniu
-- „poza mapą”.
-- Wypełnienie: osobna migracja (miasta meczów i miasta urodzenia reprezentantów, z Wikidata, sprawdzone).
-- Nowe miasta: admin pobiera współrzędne z Wikidata przy zapisie (link do Wikipedii z importu meczu albo wyszukanie
-- po nazwie i kraju); poprawki — pola na stronie miasta w adminie.
--
-- Trigger wersji public cache na tbl_Cities już jest (032). Kolumny trafią do publicznego zbioru danych dopiero
-- w migracji z wypełnieniem.

BEGIN;

ALTER TABLE public."tbl_Cities"
  ADD COLUMN IF NOT EXISTS latitude numeric(7, 5) NULL,
  ADD COLUMN IF NOT EXISTS longitude numeric(8, 5) NULL,
  ADD COLUMN IF NOT EXISTS wikidata_id text NULL;

ALTER TABLE public."tbl_Cities" DROP CONSTRAINT IF EXISTS "chk_tbl_Cities_coordinates";
ALTER TABLE public."tbl_Cities"
  ADD CONSTRAINT "chk_tbl_Cities_coordinates" CHECK (
    (latitude IS NULL) = (longitude IS NULL)
    AND (latitude IS NULL OR latitude BETWEEN -90 AND 90)
    AND (longitude IS NULL OR longitude BETWEEN -180 AND 180)
  );

ALTER TABLE public."tbl_Cities" DROP CONSTRAINT IF EXISTS "chk_tbl_Cities_wikidata_id";
ALTER TABLE public."tbl_Cities"
  ADD CONSTRAINT "chk_tbl_Cities_wikidata_id" CHECK (wikidata_id IS NULL OR wikidata_id ~ '^Q[1-9][0-9]*$');

CREATE UNIQUE INDEX IF NOT EXISTS "uq_tbl_Cities_wikidata_id"
  ON public."tbl_Cities" (wikidata_id)
  WHERE wikidata_id IS NOT NULL;

COMMIT;

-- Kontrola: trzy nowe kolumny (oczekiwane: latitude numeric 7,5 · longitude numeric 8,5 · wikidata_id text).
SELECT column_name, data_type, numeric_precision, numeric_scale
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'tbl_Cities' AND column_name IN ('latitude', 'longitude', 'wikidata_id')
ORDER BY column_name;
