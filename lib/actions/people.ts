import { revalidatePath, revalidateTag } from 'next/cache'
import { publicDataChanged } from '@/lib/actions/publicData'

/**
 * Po zapisie osoby (karta Ludzie, Kontrole → Aktywność piłkarzy): cache publicznych widoków osób i stron admina.
 * Wersję cache w bazie podbija trigger trg_public_cache_version_people (migracja 032).
 */
export function revalidatePeopleCaches(personId: string | null = null): void {
  revalidateTag('public-people', 'max')
  if (personId) revalidateTag(`public-person:${personId}`, 'max')
  revalidatePath('/admin/people')
  revalidatePath('/players')
  revalidatePath('/coaches')
  revalidatePath('/referees')
  if (personId) {
    revalidatePath(`/admin/people/${personId}`)
    revalidatePath(`/people/${personId}`)
  }
  publicDataChanged()
}
