-- Nieznana minuta (NULL) dozwolona wyłącznie dla zwykłej żółtej kartki.

BEGIN;

ALTER TABLE public."tbl_Match_Events"
  ALTER COLUMN "minute" DROP NOT NULL;

ALTER TABLE public."tbl_Match_Events"
  DROP CONSTRAINT IF EXISTS "chk_tbl_Match_Events_minute_unknown_only_yellow";
ALTER TABLE public."tbl_Match_Events"
  ADD CONSTRAINT "chk_tbl_Match_Events_minute_unknown_only_yellow"
  CHECK ("minute" IS NOT NULL OR "event_type"::text = 'YELLOW_CARD');

ALTER TABLE public."tbl_Match_Events"
  DROP CONSTRAINT IF EXISTS "chk_tbl_Match_Events_minute_extra_requires_minute";
ALTER TABLE public."tbl_Match_Events"
  ADD CONSTRAINT "chk_tbl_Match_Events_minute_extra_requires_minute"
  CHECK ("minute" IS NOT NULL OR "minute_extra" IS NULL);

COMMIT;
