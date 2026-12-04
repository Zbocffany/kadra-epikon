'use server'

import { revalidatePath, revalidateTag } from 'next/cache'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { requireAdminAccess } from '@/lib/auth/admin'
import { publicDataChanged } from '@/lib/actions/publicData'
import { fetchAllRows } from '@/lib/db/pagination'
import { formatClubWithLocation } from '@/lib/utils/clubLabel'
import { fetchWikidataInfo, normalizeWikidataId, wikidataMismatch } from '@/lib/wikidata/clubs'
import type { InlineCreateState } from '@/lib/types/admin'
import {
  getTrimmedNullable,
  getTrimmedString,
  inlineError,
  inlineSuccess,
  redirectWithAdded,
  redirectWithError,
  redirectWithSaved,
} from '@/lib/actions/admin'

function revalidateClubCaches(clubId: string | null = null): void {
  revalidateTag('public-clubs', 'max')
  if (clubId) revalidateTag(`public-club:${clubId}`, 'max')
  revalidatePath('/admin/clubs')
  revalidatePath('/clubs')
  if (clubId) {
    revalidatePath(`/admin/clubs/${clubId}`)
    revalidatePath(`/clubs/${clubId}`)
  }
  publicDataChanged()
}

// Nowy klub o nazwie, która jest dawną nazwą istniejącego klubu z tego samego miasta (albo bez miasta),
// to prawie na pewno duplikat — zwraca komunikat z podpowiedzią, null = można dodać.
async function formerNameConflict(name: string, cityId: string | null): Promise<string | null> {
  const supabase = createServiceRoleClient()
  const pattern = name.replace(/[\\%_]/g, (char) => `\\${char}`)
  const { data: periods, error } = await supabase
    .from('tbl_Club_Name_Periods')
    .select('club_id, name, valid_from, valid_to')
    .ilike('name', pattern)
  if (error || !periods?.length) return null

  const { data: clubs } = await supabase
    .from('tbl_Clubs')
    .select('id, name, club_city_id')
    .in('id', [...new Set(periods.map((period) => period.club_id))])
  const club = (clubs ?? []).find((candidate) => !cityId || !candidate.club_city_id || candidate.club_city_id === cityId)
  if (!club) return null

  const period = periods.find((candidate) => candidate.club_id === club.id)
  const years = period ? `${period.valid_from ? period.valid_from.slice(0, 4) : 'od początku'}–${period.valid_to.slice(0, 4)}` : ''
  return `„${name}” to dawna nazwa klubu ${club.name}${years ? ` (${years})` : ''}. Wybierz ten klub z listy — wyszukiwarka znajduje go także po dawnej nazwie.`
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Dzisiejszy kraj miasta klubu (do porównania z krajem w Wikidata).
async function cityCountryName(cityId: string | null): Promise<string | null> {
  if (!cityId) return null
  const supabase = createServiceRoleClient()
  const { data: city } = await supabase.from('tbl_Cities').select('current_country_id').eq('id', cityId).maybeSingle()
  if (!city?.current_country_id) return null
  const { data: country } = await supabase.from('tbl_Countries').select('name').eq('id', city.current_country_id).maybeSingle()
  return country?.name ?? null
}

/**
 * Czy identyfikator Wikidata opisuje ten klub (klub, kraj, nazwa — lib/wikidata/clubs.ts)? checked = false, gdy
 * Wikidata nie odpowiedziała (wtedy nic nie zapisujemy i nie niepokoimy komunikatem).
 */
async function clubWikidataProblem(wikidataId: string, names: string[], country: string | null): Promise<{ checked: boolean; problem: string | null }> {
  try {
    const info = (await fetchWikidataInfo([wikidataId])).get(wikidataId)
    if (!info) return { checked: true, problem: `${wikidataId} nie istnieje w Wikidata` }
    return { checked: true, problem: wikidataMismatch(info, { names, country }) }
  } catch {
    return { checked: false, problem: null }
  }
}

/**
 * Import meczu (2026-12-04): klub wybrany w ramce („Wybierz”) dostaje identyfikator Wikidata z linku w pliku — przy
 * kolejnym meczu dopasuje się na pewno. Zapis od razu (jak „Dodaj klub”), tylko gdy klub nie ma identyfikatora,
 * nikt inny go nie ma, a Wikidata opisuje go jako ten klub. message: komunikat dla Ciebie (null = nic ważnego).
 */
export async function linkClubToWikidata(
  clubTeamId: string,
  wikidataIdRaw: string,
  fileName: string | null
): Promise<{ ok: boolean; message: string | null }> {
  await requireAdminAccess()
  const wikidataId = normalizeWikidataId(wikidataIdRaw)
  if (!wikidataId || !UUID.test(clubTeamId)) return { ok: false, message: null }
  const supabase = createServiceRoleClient()
  const { data: team } = await supabase.from('tbl_Teams').select('club_id').eq('id', clubTeamId).maybeSingle()
  if (!team?.club_id) return { ok: false, message: null }
  const { data: club } = await supabase.from('tbl_Clubs').select('id, name, club_city_id, wikidata_id').eq('id', team.club_id).maybeSingle()
  if (!club) return { ok: false, message: null }
  if (club.wikidata_id === wikidataId) return { ok: true, message: null }
  if (club.wikidata_id) {
    return {
      ok: false,
      message: `Klub ${club.name} ma już w bazie inny identyfikator Wikidata (${club.wikidata_id}) niż link z pliku (${wikidataId}). Nie zmieniłem go — sprawdź, czy wybrałeś właściwy klub.`,
    }
  }
  const { data: owner } = await supabase.from('tbl_Clubs').select('name').eq('wikidata_id', wikidataId).maybeSingle()
  if (owner) {
    return {
      ok: false,
      message: `Identyfikator Wikidata z linku (${wikidataId}) ma już klub ${owner.name}. Jeśli to ten sam klub co ${club.name}, w bazie jest duplikat.`,
    }
  }
  const { data: periods } = await supabase.from('tbl_Club_Name_Periods').select('name').eq('club_id', club.id)
  const names = [club.name, ...(periods ?? []).map((p) => p.name), fileName].filter((n): n is string => Boolean(n))
  const { checked, problem } = await clubWikidataProblem(wikidataId, names, await cityCountryName(club.club_city_id))
  if (!checked) return { ok: false, message: null }
  if (problem) return { ok: false, message: `Nie zapisałem identyfikatora Wikidata przy klubie ${club.name}: ${problem}. Sprawdź, czy wybrałeś właściwy klub.` }
  const { error } = await supabase.from('tbl_Clubs').update({ wikidata_id: wikidataId }).eq('id', club.id).is('wikidata_id', null)
  if (error) return { ok: false, message: null }
  revalidateClubCaches(club.id)
  return { ok: true, message: null }
}

async function ensureClubTeamExists(clubId: string): Promise<void> {
  const supabase = createServiceRoleClient()

  const { error } = await supabase
    .from('tbl_Teams')
    .upsert({ id: crypto.randomUUID(), country_id: null, club_id: clubId }, {
      onConflict: 'club_id',
      ignoreDuplicates: true,
    })

  if (error) {
    throw new Error('Nie udało się zarejestrować drużyny dla klubu.')
  }
}

export async function createClubInline(
  prevState: InlineCreateState,
  formData: FormData
): Promise<InlineCreateState> {
  await requireAdminAccess()
  const name = getTrimmedString(formData, 'name')
  const clubCityId = getTrimmedNullable(formData, 'club_city_id')

  if (!name) {
    return inlineError(prevState, 'Nazwa klubu jest wymagana.')
  }

  const conflict = await formerNameConflict(name, clubCityId)
  if (conflict) return inlineError(prevState, conflict)

  const supabase = createServiceRoleClient()
  const clubId = crypto.randomUUID()

  // Import meczu: identyfikator Wikidata z linku w pliku — tylko wolny i opisujący ten klub (nazwa, kraj).
  let wikidataId = normalizeWikidataId(getTrimmedNullable(formData, 'wikidata_id'))
  if (wikidataId) {
    const { data: owner } = await supabase.from('tbl_Clubs').select('id').eq('wikidata_id', wikidataId).maybeSingle()
    const names = [name, getTrimmedNullable(formData, 'import_name')].filter((n): n is string => Boolean(n))
    const check = owner ? null : await clubWikidataProblem(wikidataId, names, await cityCountryName(clubCityId))
    if (!check?.checked || check.problem) wikidataId = null
  }

  const { error: clubError } = await supabase.from('tbl_Clubs').insert({
    id: clubId,
    name,
    club_city_id: clubCityId,
    ...(wikidataId ? { wikidata_id: wikidataId } : {}),
  })

  if (clubError) {
    if (clubError.code === '23505') {
      return inlineError(prevState, `Klub o nazwie "${name}" już istnieje.`)
    }
    return inlineError(prevState, 'Wystąpił błąd bazy danych. Spróbuj ponownie.')
  }

  // The DB trigger (trg_tbl_clubs_create_team) auto-creates the team row on insert.
  // We query the actual team ID instead of generating our own, which would be wrong.
  const { data: teamData, error: teamQueryError } = await supabase
    .from('tbl_Teams')
    .select('id')
    .eq('club_id', clubId)
    .single()

  if (teamQueryError || !teamData?.id) {
    console.error('Team lookup error after club insert:', teamQueryError)
    await supabase.from('tbl_Clubs').delete().eq('id', clubId)
    return inlineError(prevState, 'Nie udało się pobrać drużyny dla nowego klubu.')
  }

  let cityName: string | null = null
  let fifaCode: string | null = null
  if (clubCityId) {
    const { data: city } = await supabase
      .from('tbl_Cities')
      .select('city_name, current_country_id')
      .eq('id', clubCityId)
      .maybeSingle()
    cityName = city?.city_name ?? null

    if (city?.current_country_id) {
      const { data: country } = await supabase
        .from('tbl_Countries')
        .select('fifa_code')
        .eq('id', city.current_country_id)
        .maybeSingle()
      fifaCode = country?.fifa_code ?? null
    }
  }

  revalidateClubCaches(clubId)

  return inlineSuccess(prevState, teamData.id, formatClubWithLocation(name, cityName, fifaCode))
}

export async function createClub(formData: FormData): Promise<void> {
  await requireAdminAccess()
  const name = getTrimmedString(formData, 'name')
  const club_city_id = getTrimmedNullable(formData, 'club_city_id')

  if (!name) {
    redirectWithError('/admin/clubs', 'Nazwa klubu jest wymagana.')
  }

  const conflict = await formerNameConflict(name, club_city_id)
  if (conflict) redirectWithError('/admin/clubs', conflict)

  const supabase = createServiceRoleClient()
  const id = crypto.randomUUID()

  const { error } = await supabase.from('tbl_Clubs').insert({
    id,
    name,
    club_city_id,
  })

  if (error) {
    if (error.code === '23505') {
      redirectWithError('/admin/clubs', `Klub o nazwie „${name}" już istnieje.`)
    }
    redirectWithError('/admin/clubs', 'Wystąpił błąd bazy danych. Spróbuj ponownie.')
  }

  try {
    await ensureClubTeamExists(id)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Nie udało się utworzyć drużyny dla klubu.'
    console.error('ensureClubTeamExists error:', err)
    redirectWithError('/admin/clubs', message)
  }

  revalidateClubCaches(id)

  redirectWithAdded('/admin/clubs', name)
}

export async function updateClub(formData: FormData): Promise<void> {
  await requireAdminAccess()
  const id = getTrimmedString(formData, 'id')
  const name = getTrimmedString(formData, 'name')
  const club_city_id = getTrimmedNullable(formData, 'club_city_id')
  const stadium_id = getTrimmedNullable(formData, 'stadium_id')
  // Pole „Wikidata” (migracja 080): „Q201914” albo adres strony Wikidata; puste = brak.
  const hasWikidataField = formData.has('wikidata_id')
  const wikidataRaw = getTrimmedNullable(formData, 'wikidata_id')
  const wikidata_id = normalizeWikidataId(wikidataRaw)

  if (!id) {
    redirectWithError('/admin/clubs', 'Brak ID klubu do edycji.')
  }

  if (!name) {
    redirectWithError(`/admin/clubs/${id}`, 'Nazwa klubu jest wymagana.')
  }

  if (wikidataRaw && !wikidata_id) {
    redirectWithError(`/admin/clubs/${id}`, 'Identyfikator Wikidata to litera Q i cyfry, np. Q201914 (albo adres strony Wikidata).')
  }

  const supabase = createServiceRoleClient()

  const { error } = await supabase
    .from('tbl_Clubs')
    .update({
      name,
      club_city_id,
      stadium_id,
      ...(hasWikidataField ? { wikidata_id } : {}),
    })
    .eq('id', id)

  if (error) {
    if (error.code === '23505' && error.message.includes('wikidata')) {
      const { data: owner } = await supabase.from('tbl_Clubs').select('name').eq('wikidata_id', wikidata_id ?? '').maybeSingle()
      redirectWithError(`/admin/clubs/${id}`, `Identyfikator ${wikidata_id} ma już klub ${owner?.name ?? 'w bazie'}.`)
    }
    if (error.code === '23505') {
      redirectWithError(`/admin/clubs/${id}`, 'Klub o tej nazwie już istnieje.')
    }
    redirectWithError(`/admin/clubs/${id}`, 'Wystąpił błąd bazy danych. Spróbuj ponownie.')
  }

  const { data: team } = await supabase
    .from('tbl_Teams')
    .select('id')
    .eq('club_id', id)
    .maybeSingle()

  if (team?.id) {
    // PostgREST tnie do 1000 wierszy bez .range() — klub może mieć >1000 meczów.
    const matches = await fetchAllRows<{ id: string }>((from, to) =>
      supabase
        .from('tbl_Matches')
        .select('id')
        .or(`home_team_id.eq.${team.id},away_team_id.eq.${team.id}`)
        .order('id', { ascending: true })
        .range(from, to)
    )

    const matchIds = [...new Set(matches.map((match) => match.id).filter(Boolean))]
    for (const matchId of matchIds) {
      revalidateTag(`public-match:${matchId}`, 'max')
    }
  }

  revalidatePath('/admin/clubs')
  revalidatePath(`/admin/clubs/${id}`)
  revalidateTag('public-clubs', 'max')
  revalidateTag(`public-club:${id}`, 'max')
  publicDataChanged()

  redirectWithSaved(`/admin/clubs/${id}`)
}

export async function deleteClub(formData: FormData): Promise<void> {
  await requireAdminAccess()
  const id = getTrimmedString(formData, 'id')

  if (!id) {
    redirectWithError('/admin/clubs', 'Brak ID klubu do usunięcia.')
  }

  const supabase = createServiceRoleClient()

  // Cały cascade + walidacja "czy klub ma powiązane mecze" żyje w RPC
  // (migracja 040). Dzięki temu jest transakcyjny: crash w środku cofa całość,
  // a jednoczesne dodanie meczu między walidacją a delete jest niemożliwe.
  const { data, error } = await supabase
    .rpc('admin_delete_club', { p_club_id: id })
    .single<{ deleted: boolean; match_count: number; club_name: string | null }>()

  if (error) {
    console.error('admin_delete_club RPC error:', error)
    redirectWithError(
      `/admin/clubs/${id}`,
      'Wystąpił błąd bazy danych podczas usuwania klubu. Spróbuj ponownie.'
    )
  }

  if (!data) {
    redirectWithError(`/admin/clubs/${id}`, 'Brak odpowiedzi z bazy przy usuwaniu klubu.')
  }

  if (!data.deleted) {
    if (data.club_name === null) {
      redirectWithError('/admin/clubs', 'Klub nie istnieje lub został już usunięty.')
    }
    const totalMatches = data.match_count
    redirectWithError(
      `/admin/clubs/${id}`,
      `Nie można usunąć klubu — drużyna tego klubu jest powiązana z ${totalMatches} ${
        totalMatches === 1 ? 'meczem' : 'meczami'
      }. Najpierw usuń lub przepisz te mecze.`
    )
  }

  revalidateClubCaches(id)

  redirectWithAdded('/admin/clubs', `Usunięto klub: ${data.club_name ?? id}`)
}

export async function saveClubHistoryEvent(formData: FormData): Promise<void> {
  await requireAdminAccess()
  const clubId = getTrimmedString(formData, 'club_id')
  const eventId = getTrimmedNullable(formData, 'event_id')
  const title = getTrimmedNullable(formData, 'title')
  const description = getTrimmedNullable(formData, 'description')
  const eventType = getTrimmedNullable(formData, 'event_type')
  const eventDateRaw = getTrimmedNullable(formData, 'event_date')
  const eventDatePrecision = getTrimmedNullable(formData, 'event_date_precision')
  const eventOrderRaw = getTrimmedNullable(formData, 'event_order')

  if (!clubId) redirectWithError('/admin/clubs', 'Brak ID klubu.')
  if (!title) redirectWithError(`/admin/clubs/${clubId}`, 'Tytuł zdarzenia jest wymagany.')

  const eventOrder = eventOrderRaw ? parseInt(eventOrderRaw, 10) : null
  const eventDate = eventDateRaw || null
  const precision = eventDate ? (eventDatePrecision || 'DAY') : null

  const supabase = createServiceRoleClient()
  const finalEventId = eventId ?? crypto.randomUUID()

  if (eventId) {
    const { error: updateError } = await supabase
      .from('tbl_Club_History')
      .update({
        title,
        description,
        event_type: eventType,
        event_date: eventDate,
        event_date_precision: precision,
        event_order: eventOrder,
      })
      .eq('id', eventId)
      .eq('club_id', clubId)

    if (updateError) {
      redirectWithError(`/admin/clubs/${clubId}`, 'Wystąpił błąd bazy danych. Spróbuj ponownie.')
    }
  } else {
    const { error: insertError } = await supabase.from('tbl_Club_History').insert({
      id: finalEventId,
      club_id: clubId,
      title,
      description,
      event_type: eventType,
      event_date: eventDate,
      event_date_precision: precision,
      event_order: eventOrder,
    })

    if (insertError) {
      redirectWithError(`/admin/clubs/${clubId}`, 'Wystąpił błąd bazy danych. Spróbuj ponownie.')
    }
  }

  revalidateClubCaches(clubId)

  redirectWithSaved(`/admin/clubs/${clubId}`)
}

// 071: dawna nazwa klubu z okresem (obecna nazwa zostaje w polu „Nazwa”).
export async function addClubNamePeriod(formData: FormData): Promise<void> {
  await requireAdminAccess()
  const clubId = getTrimmedString(formData, 'club_id')
  const name = getTrimmedString(formData, 'name')
  const validFrom = getTrimmedNullable(formData, 'valid_from')
  const validTo = getTrimmedNullable(formData, 'valid_to')

  if (!clubId) redirectWithError('/admin/clubs', 'Brak ID klubu.')
  const back = `/admin/clubs/${clubId}`
  if (!name) redirectWithError(back, 'Podaj dawną nazwę klubu.')
  if (!validTo) redirectWithError(back, 'Podaj datę „do” (ostatni dzień pod tą nazwą).')
  if (validFrom && validFrom > validTo) redirectWithError(back, 'Data „od” nie może być późniejsza niż „do”.')

  const supabase = createServiceRoleClient()
  const { error } = await supabase.from('tbl_Club_Name_Periods').insert({
    club_id: clubId,
    name,
    valid_from: validFrom,
    valid_to: validTo,
  })

  if (error) {
    if (error.code === '23P01') redirectWithError(back, 'Ten okres nachodzi na inną wpisaną nazwę tego klubu.')
    redirectWithError(back, 'Wystąpił błąd bazy danych. Spróbuj ponownie.')
  }

  revalidateClubCaches(clubId)
  redirectWithSaved(back)
}

export async function deleteClubNamePeriod(formData: FormData): Promise<void> {
  await requireAdminAccess()
  const clubId = getTrimmedString(formData, 'club_id')
  const periodId = getTrimmedString(formData, 'period_id')

  if (!clubId || !periodId) redirectWithError('/admin/clubs', 'Brak danych.')

  const supabase = createServiceRoleClient()
  const { error } = await supabase
    .from('tbl_Club_Name_Periods')
    .delete()
    .eq('id', periodId)
    .eq('club_id', clubId)

  if (error) redirectWithError(`/admin/clubs/${clubId}`, 'Wystąpił błąd bazy danych. Spróbuj ponownie.')

  revalidateClubCaches(clubId)
  redirectWithSaved(`/admin/clubs/${clubId}`)
}

export async function deleteClubHistoryEvent(formData: FormData): Promise<void> {
  await requireAdminAccess()
  const clubId = getTrimmedString(formData, 'club_id')
  const eventId = getTrimmedString(formData, 'event_id')

  if (!clubId || !eventId) redirectWithError('/admin/clubs', 'Brak danych.')

  const supabase = createServiceRoleClient()

  const { error } = await supabase
    .from('tbl_Club_History')
    .delete()
    .eq('id', eventId)
    .eq('club_id', clubId)

  if (error) {
    redirectWithError(`/admin/clubs/${clubId}`, 'Wystąpił błąd serwera. Spróbuj ponownie.')
  }

  revalidateClubCaches(clubId)

  redirectWithSaved(`/admin/clubs/${clubId}`)
}


