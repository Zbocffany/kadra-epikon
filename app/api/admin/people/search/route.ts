import { type NextRequest } from 'next/server'
import { checkAdminApi } from '@/lib/auth/api'
import { createServiceRoleClient } from '@/lib/supabase/server'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(request: NextRequest) {
  const session = await checkAdminApi()
  if (!session) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const q = request.nextUrl.searchParams.get('q')?.trim() ?? ''

  const supabase = createServiceRoleClient()
  type PersonRow = { id: string; first_name: string | null; last_name: string | null; nickname: string | null; birth_date: string | null }

  const query = supabase
    .from('tbl_People')
    .select('id, first_name, last_name, nickname, birth_date')
    .order('last_name', { ascending: true, nullsFirst: false })
    .order('first_name', { ascending: true, nullsFirst: false })
    .limit(50)

  const { data, error } = q
    ? await query.or(
        `last_name.ilike.%${q}%,first_name.ilike.%${q}%,nickname.ilike.%${q}%`
      )
    : await query

  if (error) {
    return Response.json({ error: error.message }, { status: 500 })
  }

  const personIds = ((data ?? []) as PersonRow[]).map((p) => p.id)

  // Kod kraju przy nazwisku. W formularzu meczu (parametr date) — kraj osoby w dniu meczu (migracja 081:
  // Habermann w 1989 → GDR), a przy dwóch obywatelstwach kraj drużyny z parametru team. Bez daty — pierwszy kraj
  // z listy osoby w kolejności nazw (stała kolejność zamiast przypadkowej).
  const dateParam = request.nextUrl.searchParams.get('date')
  const teamParam = request.nextUrl.searchParams.get('team')
  const matchDate = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : null
  const representedCountriesByPersonId = new Map<string, string | null>()
  if (personIds.length > 0 && matchDate) {
    let preferCountryId: string | null = null
    if (teamParam && UUID.test(teamParam)) {
      const { data: team } = await supabase.from('tbl_Teams').select('country_id').eq('id', teamParam).maybeSingle()
      preferCountryId = (team?.country_id as string | null) ?? null
    }
    const { data: countriesOnDate, error: countriesError } = await supabase.rpc('get_people_countries_on', {
      p_person_ids: personIds,
      p_date: matchDate,
      p_prefer_country_ids: personIds.map(() => preferCountryId),
    })
    if (countriesError) {
      return Response.json({ error: countriesError.message }, { status: 500 })
    }
    for (const row of (countriesOnDate ?? []) as Array<{ person_id: string; fifa_code: string | null }>) {
      representedCountriesByPersonId.set(row.person_id, row.fifa_code)
    }
  } else if (personIds.length > 0) {
    const { data: countryLinks, error: linksError } = await supabase
      .from('tbl_Person_Countries')
      .select('person_id, country_id')
      .in('person_id', personIds)

    if (!linksError && countryLinks) {
      const countryIds = [...new Set(countryLinks.map((link) => link.country_id).filter(Boolean))]
      if (countryIds.length > 0) {
        const { data: countries } = await supabase
          .from('tbl_Countries')
          .select('id, name, fifa_code')
          .in('id', countryIds)

        const countryById = new Map((countries ?? []).map((c) => [c.id as string, c as { name: string | null; fifa_code: string | null }]))
        const sortedLinks = [...countryLinks].sort((a, b) =>
          (countryById.get(a.country_id)?.name ?? '').localeCompare(countryById.get(b.country_id)?.name ?? '', 'pl')
        )
        for (const link of sortedLinks) {
          if (!representedCountriesByPersonId.has(link.person_id)) {
            representedCountriesByPersonId.set(link.person_id, countryById.get(link.country_id)?.fifa_code ?? null)
          }
        }
      }
    }
  }

  const results = ((data ?? []) as PersonRow[]).map((person) => {
    const first = person.first_name?.trim() ?? ''
    const last = person.last_name?.trim() ?? ''
    const nickname = person.nickname?.trim() ?? ''
    const fullName = `${first} ${last}`.trim()
    const label = (fullName && nickname) ? nickname : (nickname || fullName || '—')

    return {
      id: person.id,
      label,
      firstName: first,
      lastName: last,
      nickname,
      birth_date: person.birth_date ?? null,
      represented_country_fifa_code: representedCountriesByPersonId.get(person.id) ?? null,
    }
  })

  return Response.json(results)
}
