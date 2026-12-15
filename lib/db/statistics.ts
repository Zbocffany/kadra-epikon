import { unstable_cache } from 'next/cache'
import { getPublicCacheKey } from '@/lib/db/publicCache'
import { createServiceRoleClient } from '@/lib/supabase/server'

async function loadPolandMatchIdsForFootballCountry(countryId: string): Promise<string[]> {
  const supabase = createServiceRoleClient()
  const { data, error } = await supabase.rpc('get_poland_match_ids_for_football_country', {
    p_country_id: countryId,
  })

  if (error) throw new Error(`get_poland_match_ids_for_football_country: ${error.message}`)
  return ((data ?? []) as Array<{ match_id: string }>).map((row) => row.match_id)
}

export async function getPublicPolandMatchIdsForFootballCountry(
  countryId: string,
): Promise<string[]> {
  const cacheKey = await getPublicCacheKey('public-statistics', 'country-matches', countryId)
  return unstable_cache(
    () => loadPolandMatchIdsForFootballCountry(countryId),
    cacheKey,
    {
      revalidate: 3600,
      tags: ['public-statistics', 'public-countries', `public-statistics:${countryId}`],
    },
  )()
}