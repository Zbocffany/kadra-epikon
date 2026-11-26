import { after } from 'next/server'
import { invalidatePublicCacheVersion } from '@/lib/db/publicCache'
import { warmPublicDatasets } from '@/lib/public/data/server'

/**
 * Wołane przez każdą akcję admina (i adminowe API) po zapisie, obok revalidateTag / revalidatePath.
 *
 * 1. Unieważnia lokalną wersję public cache — następny odczyt pobierze nową wersję z bazy
 *    (samą wersję w bazie podbijają triggery bump_public_cache_version).
 * 2. Po wysłaniu odpowiedzi przelicza w tle publiczne zbiory danych (rejestr lib/public/data)
 *    dla nowej wersji, żeby pierwszy odwiedzający nie czekał na funkcje SQL.
 *    Seria zapisów w trakcie przeliczania kończy się jednym dodatkowym przejściem.
 */
export function publicDataChanged(): void {
  invalidatePublicCacheVersion()
  after(warmPublicDatasets)
}
