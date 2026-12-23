'use server'

import { revalidatePath, revalidateTag } from 'next/cache'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { publicDataChanged } from '@/lib/actions/publicData'
import type { InlineCreateState } from '@/lib/types/admin'
import { requireAdminAccess } from '@/lib/auth/admin'
import { STADIUM_SHORT_NAME_MAX, stadiumNeedsShortName } from '@/lib/stadiums/stadiumName'
import {
  getTrimmedNullable,
  getTrimmedString,
  inlineError,
  inlineSuccess,
  redirectWithAdded,
  redirectWithError,
  redirectWithSaved,
} from '@/lib/actions/admin'

function revalidateStadiumCaches(stadiumId: string | null = null): void {
  revalidateTag('public-stadiums', 'max')
  revalidatePath('/admin/stadiums')
  revalidatePath('/stadiums')
  if (stadiumId) revalidatePath(`/admin/stadiums/${stadiumId}`)
  publicDataChanged()
}

// 103: krótka nazwa — do 30 znaków, wymagana przy dłuższej nazwie; null = komunikat do pokazania.
function shortNameProblem(name: string, shortName: string | null, subject = 'Nazwa stadionu'): string | null {
  if (shortName && shortName.length > STADIUM_SHORT_NAME_MAX) return `Krótka nazwa może mieć najwyżej ${STADIUM_SHORT_NAME_MAX} znaków.`
  if (!shortName && stadiumNeedsShortName(name)) {
    return `${subject} ma ponad ${STADIUM_SHORT_NAME_MAX} znaków — podaj krótką nazwę (tabele na telefonie, wykresy, filtry).`
  }
  return null
}

export async function createStadium(formData: FormData): Promise<void> {
  await requireAdminAccess()
  const name = getTrimmedString(formData, 'name')
  const shortName = getTrimmedNullable(formData, 'short_name')
  const stadiumCityId = getTrimmedString(formData, 'stadium_city_id')

  if (!name) {
    redirectWithError('/admin/stadiums', 'Nazwa stadionu jest wymagana.')
  }

  if (!stadiumCityId) {
    redirectWithError('/admin/stadiums', 'Miasto stadionu jest wymagane.')
  }

  const shortProblem = shortNameProblem(name, shortName)
  if (shortProblem) redirectWithError('/admin/stadiums', shortProblem)

  const supabase = createServiceRoleClient()

  const { error } = await supabase.from('tbl_Stadiums').insert({
    id: crypto.randomUUID(),
    name,
    short_name: shortName,
    stadium_city_id: stadiumCityId,
  })

  if (error) {
    if (error.code === '23505') {
      redirectWithError('/admin/stadiums', 'Stadion o tej nazwie już istnieje.')
    }

    redirectWithError('/admin/stadiums', 'Wystąpił błąd bazy danych. Spróbuj ponownie.')
  }

  revalidateStadiumCaches()
  redirectWithAdded('/admin/stadiums', name)
}

export async function createStadiumInline(
  prevState: InlineCreateState,
  formData: FormData
): Promise<InlineCreateState> {
  await requireAdminAccess()
  const name = getTrimmedString(formData, 'name')
  const shortName = getTrimmedNullable(formData, 'short_name')
  const stadiumCityId = getTrimmedString(formData, 'stadium_city_id')

  if (!name) {
    return inlineError(prevState, 'Nazwa stadionu jest wymagana.')
  }

  if (!stadiumCityId) {
    return inlineError(prevState, 'Miasto stadionu jest wymagane.')
  }

  const shortProblem = shortNameProblem(name, shortName)
  if (shortProblem) return inlineError(prevState, shortProblem)

  const supabase = createServiceRoleClient()
  const id = crypto.randomUUID()

  const { data: city, error: cityError } = await supabase
    .from('tbl_Cities')
    .select('city_name')
    .eq('id', stadiumCityId)
    .maybeSingle()

  if (cityError || !city) {
    return inlineError(prevState, 'Wybrano nieprawidłowe miasto stadionu.')
  }

  const { error } = await supabase.from('tbl_Stadiums').insert({
    id,
    name,
    short_name: shortName,
    stadium_city_id: stadiumCityId,
  })

  if (error) {
    if (error.code === '23505') {
      return inlineError(prevState, 'Stadion o tej nazwie już istnieje.')
    }

    return inlineError(prevState, 'Wystąpił błąd bazy danych. Spróbuj ponownie.')
  }

  const label = city.city_name ? `${name} (${city.city_name})` : name

  revalidateStadiumCaches(id)
  return inlineSuccess(prevState, id, label)
}

export async function updateStadium(formData: FormData): Promise<void> {
  await requireAdminAccess()
  const id = getTrimmedString(formData, 'id')
  const name = getTrimmedString(formData, 'name')
  const shortName = getTrimmedNullable(formData, 'short_name')
  const stadiumCityId = getTrimmedString(formData, 'stadium_city_id')

  if (!id) {
    redirectWithError('/admin/stadiums', 'Brak ID stadionu do edycji.')
  }

  if (!name) {
    redirectWithError(`/admin/stadiums/${id}`, 'Nazwa stadionu jest wymagana.')
  }

  if (!stadiumCityId) {
    redirectWithError(`/admin/stadiums/${id}`, 'Miasto stadionu jest wymagane.')
  }

  const shortProblem = shortNameProblem(name, shortName)
  if (shortProblem) redirectWithError(`/admin/stadiums/${id}?mode=edit`, shortProblem)

  const supabase = createServiceRoleClient()

  const { error } = await supabase
    .from('tbl_Stadiums')
    .update({
      name,
      short_name: shortName,
      stadium_city_id: stadiumCityId,
    })
    .eq('id', id)

  if (error) {
    if (error.code === '23505') {
      redirectWithError(`/admin/stadiums/${id}`, 'Stadion o tej nazwie już istnieje.')
    }

    redirectWithError(`/admin/stadiums/${id}`, 'Wystąpił błąd bazy danych. Spróbuj ponownie.')
  }

  revalidateStadiumCaches(id)
  redirectWithSaved(`/admin/stadiums/${id}`)
}

export async function deleteStadium(formData: FormData): Promise<void> {
  await requireAdminAccess()
  const id = getTrimmedString(formData, 'id')

  if (!id) {
    redirectWithError('/admin/stadiums', 'Brak ID stadionu do usunięcia.')
  }

  const supabase = createServiceRoleClient()

  const { data: stadium } = await supabase
    .from('tbl_Stadiums')
    .select('name')
    .eq('id', id)
    .maybeSingle()

  const { error } = await supabase.from('tbl_Stadiums').delete().eq('id', id)

  if (error) {
    redirectWithError(
      `/admin/stadiums/${id}`,
      error.code === '23503'
        ? 'Nie można usunąć stadionu — jest powiązany z innymi danymi.'
        : 'Wystąpił błąd bazy danych. Spróbuj ponownie.'
    )
  }

  revalidateStadiumCaches(id)
  redirectWithAdded('/admin/stadiums', `Usunięto stadion: ${stadium?.name ?? id}`)
}

// 103: dawna nazwa stadionu z okresem (obecna nazwa zostaje w polu „Nazwa”). Bez nazw sponsorskich.
export async function addStadiumNamePeriod(formData: FormData): Promise<void> {
  await requireAdminAccess()
  const stadiumId = getTrimmedString(formData, 'stadium_id')
  const name = getTrimmedString(formData, 'name')
  const shortName = getTrimmedNullable(formData, 'short_name')
  const note = getTrimmedNullable(formData, 'note')
  const validFrom = getTrimmedNullable(formData, 'valid_from')
  const validTo = getTrimmedNullable(formData, 'valid_to')

  if (!stadiumId) redirectWithError('/admin/stadiums', 'Brak ID stadionu.')
  const back = `/admin/stadiums/${stadiumId}`
  if (!name) redirectWithError(back, 'Podaj dawną nazwę stadionu.')
  if (!validTo) redirectWithError(back, 'Podaj datę „do” (ostatni dzień pod tą nazwą).')
  if (validFrom && validFrom > validTo) redirectWithError(back, 'Data „od” nie może być późniejsza niż „do”.')
  const shortProblem = shortNameProblem(name, shortName, 'Dawna nazwa')
  if (shortProblem) redirectWithError(back, shortProblem)

  const supabase = createServiceRoleClient()
  const { error } = await supabase.from('tbl_Stadium_Name_Periods').insert({
    stadium_id: stadiumId,
    name,
    short_name: shortName,
    note,
    valid_from: validFrom,
    valid_to: validTo,
  })

  if (error) {
    if (error.code === '23P01') redirectWithError(back, 'Ten okres nachodzi na inną wpisaną nazwę tego stadionu.')
    redirectWithError(back, 'Wystąpił błąd bazy danych. Spróbuj ponownie.')
  }

  revalidateStadiumCaches(stadiumId)
  redirectWithSaved(back)
}

export async function deleteStadiumNamePeriod(formData: FormData): Promise<void> {
  await requireAdminAccess()
  const stadiumId = getTrimmedString(formData, 'stadium_id')
  const periodId = getTrimmedString(formData, 'period_id')

  if (!stadiumId || !periodId) redirectWithError('/admin/stadiums', 'Brak danych.')

  const supabase = createServiceRoleClient()
  const { error } = await supabase
    .from('tbl_Stadium_Name_Periods')
    .delete()
    .eq('id', periodId)
    .eq('stadium_id', stadiumId)

  if (error) redirectWithError(`/admin/stadiums/${stadiumId}`, 'Wystąpił błąd bazy danych. Spróbuj ponownie.')

  revalidateStadiumCaches(stadiumId)
  redirectWithSaved(`/admin/stadiums/${stadiumId}`)
}


