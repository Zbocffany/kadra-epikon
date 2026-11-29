-- 071_club_name_periods.sql
--
-- Dawne nazwy klubów (np. Legia Warszawa jako CWKS w latach 1949–1956).
--
-- Klub to jeden wpis przez całą historię; tbl_Clubs.name to obecna nazwa. Tu wpisuje się wcześniejsze nazwy
-- z okresami (fuzja = zmiana nazwy klubu, który trwa dalej). Klub bez okresów wszędzie ma obecną nazwę.
-- valid_from NULL = od początku; valid_to wymagane; obie daty włącznie. Gdy znany jest tylko rok zmiany,
-- nowa nazwa obowiązuje od 1 stycznia tego roku (poprzednia do 31 grudnia roku wcześniejszego).
-- Okresy jednego klubu nie mogą na siebie nachodzić (trigger). RLS + polityki admin/editor + wersja public cache.
--
-- club_name_on(klub, dzień): nazwa klubu w danym dniu — do składów meczów i kolejnych zbiorów (karta Kluby).

BEGIN;

CREATE TABLE IF NOT EXISTS public."tbl_Club_Name_Periods" (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL,
  name text NOT NULL,
  valid_from date NULL,
  valid_to date NOT NULL,
  CONSTRAINT "tbl_Club_Name_Periods_pkey" PRIMARY KEY (id),
  CONSTRAINT "tbl_Club_Name_Periods_club_id_fkey"
    FOREIGN KEY (club_id) REFERENCES public."tbl_Clubs" (id) ON DELETE CASCADE,
  CONSTRAINT "chk_tbl_Club_Name_Periods_name" CHECK (btrim(name) <> ''),
  CONSTRAINT "chk_tbl_Club_Name_Periods_range" CHECK (valid_from IS NULL OR valid_from <= valid_to)
);

CREATE INDEX IF NOT EXISTS "idx_tbl_Club_Name_Periods_club_to"
  ON public."tbl_Club_Name_Periods" (club_id, valid_to);

CREATE OR REPLACE FUNCTION public.check_club_name_period_overlap()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public."tbl_Club_Name_Periods" AS other
    WHERE other.club_id = NEW.club_id
      AND other.id <> NEW.id
      AND daterange(other.valid_from, other.valid_to, '[]') && daterange(NEW.valid_from, NEW.valid_to, '[]')
  ) THEN
    RAISE EXCEPTION 'Okresy nazw klubu nie mogą na siebie nachodzić.'
      USING ERRCODE = '23P01';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.check_club_name_period_overlap() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS "trg_tbl_Club_Name_Periods_no_overlap" ON public."tbl_Club_Name_Periods";
CREATE TRIGGER "trg_tbl_Club_Name_Periods_no_overlap"
BEFORE INSERT OR UPDATE ON public."tbl_Club_Name_Periods"
FOR EACH ROW
EXECUTE FUNCTION public.check_club_name_period_overlap();

DROP TRIGGER IF EXISTS "trg_public_cache_version_club_name_periods" ON public."tbl_Club_Name_Periods";
CREATE TRIGGER "trg_public_cache_version_club_name_periods"
AFTER INSERT OR UPDATE OR DELETE ON public."tbl_Club_Name_Periods"
FOR EACH STATEMENT
EXECUTE FUNCTION public.bump_public_cache_version();

ALTER TABLE public."tbl_Club_Name_Periods" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."tbl_Club_Name_Periods" FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tbl_Club_Name_Periods_select_admin_editor" ON public."tbl_Club_Name_Periods";
DROP POLICY IF EXISTS "tbl_Club_Name_Periods_insert_admin_editor" ON public."tbl_Club_Name_Periods";
DROP POLICY IF EXISTS "tbl_Club_Name_Periods_update_admin_editor" ON public."tbl_Club_Name_Periods";
DROP POLICY IF EXISTS "tbl_Club_Name_Periods_delete_admin_editor" ON public."tbl_Club_Name_Periods";

CREATE POLICY "tbl_Club_Name_Periods_select_admin_editor" ON public."tbl_Club_Name_Periods" FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public."tbl_User_Roles" ur WHERE ur."auth_user_id" = auth.uid() AND ur."is_active" = true AND ur."role" IN ('ADMIN', 'EDITOR')));
CREATE POLICY "tbl_Club_Name_Periods_insert_admin_editor" ON public."tbl_Club_Name_Periods" FOR INSERT TO authenticated
WITH CHECK (EXISTS (SELECT 1 FROM public."tbl_User_Roles" ur WHERE ur."auth_user_id" = auth.uid() AND ur."is_active" = true AND ur."role" IN ('ADMIN', 'EDITOR')));
CREATE POLICY "tbl_Club_Name_Periods_update_admin_editor" ON public."tbl_Club_Name_Periods" FOR UPDATE TO authenticated
USING (EXISTS (SELECT 1 FROM public."tbl_User_Roles" ur WHERE ur."auth_user_id" = auth.uid() AND ur."is_active" = true AND ur."role" IN ('ADMIN', 'EDITOR')))
WITH CHECK (EXISTS (SELECT 1 FROM public."tbl_User_Roles" ur WHERE ur."auth_user_id" = auth.uid() AND ur."is_active" = true AND ur."role" IN ('ADMIN', 'EDITOR')));
CREATE POLICY "tbl_Club_Name_Periods_delete_admin_editor" ON public."tbl_Club_Name_Periods" FOR DELETE TO authenticated
USING (EXISTS (SELECT 1 FROM public."tbl_User_Roles" ur WHERE ur."auth_user_id" = auth.uid() AND ur."is_active" = true AND ur."role" IN ('ADMIN', 'EDITOR')));

-- Nazwa klubu w danym dniu: okres obejmujący dzień, a bez okresu — obecna nazwa.
CREATE OR REPLACE FUNCTION public.club_name_on(p_club_id uuid, p_date date)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(period.name, club.name)
  FROM public."tbl_Clubs" AS club
  LEFT JOIN LATERAL (
    SELECT p.name
    FROM public."tbl_Club_Name_Periods" AS p
    WHERE p.club_id = club.id
      AND (p.valid_from IS NULL OR p.valid_from <= p_date)
      AND p_date <= p.valid_to
    ORDER BY p.valid_to
    LIMIT 1
  ) AS period ON true
  WHERE club.id = p_club_id
$$;

REVOKE ALL ON FUNCTION public.club_name_on(uuid, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.club_name_on(uuid, date) TO service_role;

COMMIT;
