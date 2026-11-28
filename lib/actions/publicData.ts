import { invalidatePublicCacheVersion } from '@/lib/db/publicCache'

/**
 * Wołane przez każdą akcję admina (i adminowe API) po zapisie, obok revalidateTag / revalidatePath.
 *
 * Unieważnia lokalną wersję public cache — następny odczyt pobierze nową wersję z bazy
 * (samą wersję w bazie podbijają triggery bump_public_cache_version), więc zmiana jest widoczna od razu.
 *
 * Zbiorów danych NIE przeliczamy tu z wyprzedzeniem (od 2026-11-28): przeliczenie po każdym zapisie
 * dawało dziesiątki ciężkich zapytań w czasie jednej sesji wpisywania meczu i wyczerpywało budżet operacji
 * dyskowych bazy. Zbiór liczy się przy pierwszym wejściu na kartę po zmianie (raz), dalej idzie z cache / CDN.
 */
export function publicDataChanged(): void {
  invalidatePublicCacheVersion()
}
