-- 068: usunięcie starej paczki trenerów i sędziów (get_public_staff_payload, 059/064).
--
-- Nałożyć DOPIERO PO wdrożeniu kodu z kartą Sędziowie V2 (067) — wcześniejsza wersja strony /referees
-- wywołuje tę funkcję. Trenerzy (066) i Sędziowie (067) czytają już własne zbiory danych.

BEGIN;

DROP FUNCTION IF EXISTS public.get_public_staff_payload();

COMMIT;