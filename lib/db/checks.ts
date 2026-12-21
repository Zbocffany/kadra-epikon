// Panel admina → Kontrole (dane bez cache — panel admina zawsze czyta bieżący stan bazy).

import { createServiceRoleClient } from '@/lib/supabase/server'
import type { ActivityCheck } from '@/lib/admin/activityCheck'

// Kontrola „Aktywność piłkarzy” (migracja 099): osoby do przejrzenia przy danych progach wieku.
export async function getAdminActivityCheck(activeOver: number, inactiveUpto: number): Promise<ActivityCheck> {
  const supabase = createServiceRoleClient()
  const { data, error } = await supabase.rpc('get_admin_activity_check', {
    p_active_over: activeOver,
    p_inactive_upto: inactiveUpto,
  })
  if (error) throw new Error(`get_admin_activity_check: ${error.message}`)
  const check = data as ActivityCheck | null
  return { activeOver, inactiveUpto, rows: check?.rows ?? [] }
}
