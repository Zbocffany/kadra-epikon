'use server'

import { revalidatePath } from 'next/cache'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { requireAdminAccess } from '@/lib/auth/admin'
import { revalidatePeopleCaches } from '@/lib/actions/people'

export type SetPersonActiveResult = { ok: true } | { ok: false, error: string }

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Kontrole → Aktywność piłkarzy: przełącznik w wierszu zapisuje sam znacznik is_active, bez wchodzenia w edycję osoby.
export async function setPersonActive(personId: string, isActive: boolean): Promise<SetPersonActiveResult> {
  await requireAdminAccess()
  if (!UUID_RE.test(personId) || typeof isActive !== 'boolean') return { ok: false, error: 'Błędne dane osoby.' }

  const supabase = createServiceRoleClient()
  const { data, error } = await supabase
    .from('tbl_People')
    .update({ is_active: isActive })
    .eq('id', personId)
    .select('id')

  if (error) return { ok: false, error: 'Błąd bazy danych — nie zapisano.' }
  if (!data?.length) return { ok: false, error: 'Nie ma już takiej osoby w bazie.' }

  revalidatePeopleCaches(personId)
  revalidatePath('/admin/checks', 'layout')
  return { ok: true }
}
