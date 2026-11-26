-- 065: funkcje SECURITY DEFINER w schemacie public wyłącznie dla service_role.
--
-- Problem (stan z 2026-11-26): Supabase domyślnie nadaje rolom anon i authenticated prawo EXECUTE
-- do każdej nowej funkcji w schemacie public. Migracje robiły tylko „REVOKE ALL … FROM PUBLIC”,
-- które tych jawnych uprawnień nie odbiera. W efekcie wszystkie funkcje SECURITY DEFINER
-- (działające z uprawnieniami właściciela, z pominięciem RLS) dało się wywołać kluczem anon
-- przez /rest/v1/rpc/… — m.in. get_admin_* (zwracają też mecze DRAFT / PARTIAL)
-- i recalculate_match_score (zapisuje dane).
--
-- Aplikacja wywołuje funkcje wyłącznie kluczem service_role (lib/supabase/server.ts);
-- klucz anon służy tylko do logowania (lib/supabase/auth.ts, middleware.ts).
-- Funkcje wyzwalaczy nie potrzebują EXECUTE u roli wykonującej zapis.
--
-- Zmiana:
--   1) każda istniejąca funkcja SECURITY DEFINER w public: EXECUTE tylko dla service_role;
--   2) nowe funkcje tworzone przez postgres w public nie dostają już automatycznie EXECUTE dla anon / authenticated
--      (nadal obowiązuje konwencja: REVOKE ALL … FROM PUBLIC, anon, authenticated + GRANT EXECUTE … TO service_role).
-- Brak nowych tabel, warunków WHERE i JOIN.

BEGIN;

DO $$
DECLARE
  fn regprocedure;
BEGIN
  FOR fn IN
    SELECT p.oid::regprocedure
    FROM pg_proc AS p
    JOIN pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef
      AND p.prokind = 'f'
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', fn);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn);
  END LOOP;
END
$$;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated;

COMMIT;
