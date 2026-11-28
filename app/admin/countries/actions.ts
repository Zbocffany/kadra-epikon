'use server'

import { revalidatePath, revalidateTag } from 'next/cache'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { publicDataChanged } from '@/lib/actions/publicData'
import type { InlineCreateState } from '@/lib/types/admin'
import { requireAdminAccess } from '@/lib/auth/admin'
import {
  getTrimmedNullable,
  getTrimmedString,
  inlineError,
  inlineSuccess,
  mapDbError,
  redirectWithAdded,
  redirectWithError,
  redirectWithSaved,
} from '@/lib/actions/admin'

function revalidateCountryCaches(countryId: string | null = null): void {
  revalidateTag('public-countries', 'max')
  revalidateTag('public-statistics', 'max')
  revalidateTag('public-stadiums', 'max')
  revalidatePath('/admin/countries')
  revalidatePath('/countries')
  revalidatePath('/statistics')
  revalidatePath('/stadiums')
  if (countryId) {
    revalidatePath(`/admin/countries/${countryId}`)
    revalidatePath(`/countries/${countryId}`)
  }
  publicDataChanged()
}

function normalizeFifaCode(raw: FormDataEntryValue | null): string | null {
  const val = (typeof raw === 'string' ? raw : '').trim().toUpperCase()
  return val ? val : null
}

async function ensureCountryTeamExists(countryId: string): Promise<void> {
  const supabase = createServiceRoleClient()

  const { error } = await supabase
    .from('tbl_Teams')
    .upsert({ id: crypto.randomUUID(), country_id: countryId, club_id: null }, {
      onConflict: 'country_id',
      ignoreDuplicates: true,
    })

  if (error) {
    throw new Error('Nie udało się zarejestrować drużyny dla kraju.')
  }
}

export async function createCountry(formData: FormData): Promise<void> {
  await requireAdminAccess()
  const name = getTrimmedString(formData, 'name')
  const fifaCode = normalizeFifaCode(formData.get('fifa_code'))
  const federationId = getTrimmedNullable(formData, 'federation_id')

  if (!name) {
    redirectWithError('/admin/countries', 'Nazwa kraju jest wymagana.')
  }

  if (fifaCode && !/^[A-Z]{3}$/.test(fifaCode)) {
    redirectWithError('/admin/countries', 'Kod FIFA musi miec 3 wielkie litery, np. POL.')
  }

  const supabase = createServiceRoleClient()
  const id = crypto.randomUUID()

  const { error } = await supabase.from('tbl_Countries').insert({
    id,
    name,
    fifa_code: fifaCode,
    federation_id: federationId,
  })

  if (error) {
    if (error.code === '23505') {
      if (error.message.includes('fifa_code')) {
        redirectWithError('/admin/countries', `Kod FIFA ${fifaCode} już istnieje.`)
      }
      redirectWithError('/admin/countries', 'Rekord z taka wartością już istnieje.')
    }

    redirectWithError('/admin/countries', 'Wystąpił błąd bazy danych. Spróbuj ponownie.')
  }

  try {
    await ensureCountryTeamExists(id)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Nie udało się utworzyć drużyny dla kraju.'
    redirectWithError('/admin/countries', message)
  }

  revalidateCountryCaches(id)
  redirectWithAdded('/admin/countries', name)
}

export async function createCountryInline(
  prevState: InlineCreateState,
  formData: FormData
): Promise<InlineCreateState> {
  await requireAdminAccess()
  const name = getTrimmedString(formData, 'name')
  const fifaCode = normalizeFifaCode(formData.get('fifa_code'))
  const federationId = getTrimmedNullable(formData, 'federation_id')

  if (!name) {
    return inlineError(prevState, 'Nazwa kraju jest wymagana.')
  }

  if (fifaCode && !/^[A-Z]{3}$/.test(fifaCode)) {
    return inlineError(prevState, 'Kod FIFA musi miec 3 wielkie litery, np. POL.')
  }

  const supabase = createServiceRoleClient()
  const id = crypto.randomUUID()

  const { error } = await supabase.from('tbl_Countries').insert({
    id,
    name,
    fifa_code: fifaCode,
    federation_id: federationId,
  })

  if (error) {
    return inlineError(prevState, mapDbError(error, 'Rekord z taka wartością już istnieje.'))
  }

  try {
    await ensureCountryTeamExists(id)
  } catch (err) {
    return inlineError(
      prevState,
      err instanceof Error ? err.message : 'Nie udało się utworzyć drużyny dla kraju.'
    )
  }

  return inlineSuccess(prevState, id, name)
}

export async function createFederationInline(
  prevState: InlineCreateState,
  formData: FormData
): Promise<InlineCreateState> {
  await requireAdminAccess()
  const shortName = (formData.get('short_name') as string | null)?.trim().toUpperCase() ?? ''
  const fullName = (formData.get('full_name') as string | null)?.trim() ?? ''
  const foundationYearRaw = (formData.get('foundation_year') as string | null)?.trim() ?? ''

  if (!shortName) {
    return {
      ok: false,
      error: 'Skrót federacji jest wymagany.',
      version: prevState.version + 1,
    }
  }

  if (!fullName) {
    return {
      ok: false,
      error: 'Pełna nazwa federacji jest wymagana.',
      version: prevState.version + 1,
    }
  }

  const foundationYear = foundationYearRaw ? Number(foundationYearRaw) : null
  if (foundationYearRaw && Number.isNaN(foundationYear)) {
    return {
      ok: false,
      error: 'Rok założenia musi byc liczba.',
      version: prevState.version + 1,
    }
  }

  const supabase = createServiceRoleClient()
  const id = crypto.randomUUID()

  const { error } = await supabase.from('tbl_Federations').insert({
    id,
    short_name: shortName,
    full_name: fullName,
    foundation_year: foundationYear,
  })

  if (error) {
    return {
      ok: false,
      error:
        error.code === '23505'
          ? 'Federacja o tym skrócie już istnieje.'
          : 'Wystąpił błąd bazy danych. Spróbuj ponownie.',
      version: prevState.version + 1,
    }
  }

  return {
    ok: true,
    id,
    label: shortName,
    version: prevState.version + 1,
  }
}

export async function updateCountry(formData: FormData): Promise<void> {
  await requireAdminAccess()
  const id = getTrimmedString(formData, 'id')
  const name = getTrimmedString(formData, 'name')
  const fifaCode = normalizeFifaCode(formData.get('fifa_code'))
  const federationId = getTrimmedNullable(formData, 'federation_id')

  if (!id) {
    redirectWithError('/admin/countries', 'Brak ID kraju do edycji.')
  }

  if (!name) {
    redirectWithError(`/admin/countries/${id}`, 'Nazwa kraju jest wymagana.')
  }

  if (fifaCode && !/^[A-Z]{3}$/.test(fifaCode)) {
    redirectWithError(`/admin/countries/${id}`, 'Kod FIFA musi miec 3 wielkie litery, np. POL.')
  }

  const supabase = createServiceRoleClient()

  const { error } = await supabase
    .from('tbl_Countries')
    .update({
      name,
      fifa_code: fifaCode,
      federation_id: federationId,
    })
    .eq('id', id)

  if (error) {
    if (error.code === '23505') {
      redirectWithError(`/admin/countries/${id}`, 'Rekord z taka wartością już istnieje.')
    }

    redirectWithError(`/admin/countries/${id}`, 'Wystąpił błąd bazy danych. Spróbuj ponownie.')
  }

  revalidateCountryCaches(id)
  redirectWithSaved(`/admin/countries/${id}`)
}

export async function deleteCountry(formData: FormData): Promise<void> {
  await requireAdminAccess()
  const id = getTrimmedString(formData, 'id')

  if (!id) {
    redirectWithError('/admin/countries', 'Brak ID kraju do usunięcia.')
  }

  const supabase = createServiceRoleClient()

  const { data: country } = await supabase
    .from('tbl_Countries')
    .select('name')
    .eq('id', id)
    .maybeSingle()

  const { error } = await supabase.from('tbl_Countries').delete().eq('id', id)

  if (error) {
    redirectWithError(
      `/admin/countries/${id}`,
      error.code === '23503'
        ? 'Nie można usunąć kraju — jest powiązany z innymi danymi.'
        : 'Wystąpił błąd bazy danych. Spróbuj ponownie.'
    )
  }

  revalidateCountryCaches(id)
  redirectWithAdded('/admin/countries', `Usunięto kraj: ${country?.name ?? id}`)
}

export async function saveCountryHistoryEvent(formData: FormData): Promise<void> {
  await requireAdminAccess()
  const countryId = getTrimmedString(formData, 'country_id')
  const eventId = getTrimmedNullable(formData, 'event_id')
  const title = getTrimmedNullable(formData, 'title')
  const description = getTrimmedNullable(formData, 'description')
  const eventType = getTrimmedNullable(formData, 'event_type')
  const eventDateRaw = getTrimmedNullable(formData, 'event_date')
  const eventDatePrecision = getTrimmedNullable(formData, 'event_date_precision')
  const eventOrderRaw = getTrimmedNullable(formData, 'event_order')
  const predecessorId = getTrimmedNullable(formData, 'predecessor_id')
  const successorId = getTrimmedNullable(formData, 'successor_id')

  if (!countryId) redirectWithError('/admin/countries', 'Brak ID kraju.')
  if (!title) redirectWithError(`/admin/countries/${countryId}`, 'Tytuł zdarzenia jest wymagany.')

  if (predecessorId && predecessorId === countryId) {
    redirectWithError(`/admin/countries/${countryId}`, 'Poprzednik nie może być tym samym krajem.')
  }

  if (successorId && successorId === countryId) {
    redirectWithError(`/admin/countries/${countryId}`, 'Następnik nie może być tym samym krajem.')
  }

  const eventOrder = eventOrderRaw ? parseInt(eventOrderRaw, 10) : null
  const eventDate = eventDateRaw || null
  const precision = eventDate ? (eventDatePrecision || 'DAY') : null

  const supabase = createServiceRoleClient()
  const finalEventId = eventId ?? crypto.randomUUID()

  if (eventId) {
    const { error: updateError } = await supabase
      .from('tbl_Country_History')
      .update({
        title,
        description,
        event_type: eventType,
        event_date: eventDate,
        event_date_precision: precision,
        event_order: eventOrder,
      })
      .eq('id', eventId)
      .eq('country_id', countryId)

    if (updateError) {
      redirectWithError(`/admin/countries/${countryId}`, 'Wystąpił błąd bazy danych. Spróbuj ponownie.')
    }
  } else {
    const { error: insertError } = await supabase.from('tbl_Country_History').insert({
      id: finalEventId,
      country_id: countryId,
      title,
      description,
      event_type: eventType,
      event_date: eventDate,
      event_date_precision: precision,
      event_order: eventOrder,
    })

    if (insertError) {
      redirectWithError(`/admin/countries/${countryId}`, 'Wystąpił błąd bazy danych. Spróbuj ponownie.')
    }
  }

  // Successor relation: current country -> successor (scoped to this event)
  if (successorId) {
    const { data: existingSuccessor, error: existingSuccessorError } = await supabase
      .from('tbl_Successions')
      .select('id')
      .eq('precountry_id', countryId)
      .eq('source_event_id', finalEventId)
      .maybeSingle()

    if (existingSuccessorError) {
      redirectWithError(`/admin/countries/${countryId}`, 'Wystąpił błąd bazy danych. Spróbuj ponownie.')
    }

    if (existingSuccessor) {
      const { error: updateSuccessorError } = await supabase
        .from('tbl_Successions')
        .update({
          postcountry_id: successorId,
          source_event_id: finalEventId,
          effective_date: eventDate,
        })
        .eq('id', existingSuccessor.id)

      if (updateSuccessorError) {
        if (updateSuccessorError.code === '23505') {
          redirectWithError(`/admin/countries/${countryId}`, 'Wybrany następnik jest już przypisany do innej sukcesji.')
        }
        redirectWithError(`/admin/countries/${countryId}`, 'Wystąpił błąd bazy danych. Spróbuj ponownie.')
      }
    } else {
      const { error: insertSuccessorError } = await supabase.from('tbl_Successions').insert({
        id: crypto.randomUUID(),
        precountry_id: countryId,
        postcountry_id: successorId,
        source_event_id: finalEventId,
        effective_date: eventDate,
      })

      if (insertSuccessorError) {
        if (insertSuccessorError.code === '23505') {
          redirectWithError(`/admin/countries/${countryId}`, 'Wybrany następnik jest już przypisany do innej sukcesji.')
        }
        redirectWithError(`/admin/countries/${countryId}`, 'Wystąpił błąd bazy danych. Spróbuj ponownie.')
      }
    }
  } else {
    // Only remove successor linked to THIS event, not all successors for this country
    const { error: deleteSuccessorError } = await supabase
      .from('tbl_Successions')
      .delete()
      .eq('precountry_id', countryId)
      .eq('source_event_id', finalEventId)

    if (deleteSuccessorError) {
      redirectWithError(`/admin/countries/${countryId}`, 'Wystąpił błąd bazy danych. Spróbuj ponownie.')
    }
  }

  // Predecessor relation: predecessor -> current country (scoped to this event)
  if (predecessorId) {
    const { data: existingPredecessor, error: existingPredecessorError } = await supabase
      .from('tbl_Successions')
      .select('id')
      .eq('postcountry_id', countryId)
      .eq('source_event_id', finalEventId)
      .maybeSingle()

    if (existingPredecessorError) {
      redirectWithError(`/admin/countries/${countryId}`, 'Wystąpił błąd bazy danych. Spróbuj ponownie.')
    }

    if (existingPredecessor) {
      const { error: updatePredecessorError } = await supabase
        .from('tbl_Successions')
        .update({
          precountry_id: predecessorId,
          source_event_id: finalEventId,
          effective_date: eventDate,
        })
        .eq('id', existingPredecessor.id)

      if (updatePredecessorError) {
        if (updatePredecessorError.code === '23505') {
          redirectWithError(`/admin/countries/${countryId}`, 'Wybrany poprzednik ma już przypisanego innego sukcesora.')
        }
        redirectWithError(`/admin/countries/${countryId}`, 'Wystąpił błąd bazy danych. Spróbuj ponownie.')
      }
    } else {
      const { error: insertPredecessorError } = await supabase.from('tbl_Successions').insert({
        id: crypto.randomUUID(),
        precountry_id: predecessorId,
        postcountry_id: countryId,
        source_event_id: finalEventId,
        effective_date: eventDate,
      })

      if (insertPredecessorError) {
        if (insertPredecessorError.code === '23505') {
          redirectWithError(`/admin/countries/${countryId}`, 'Wybrany poprzednik ma już przypisanego innego sukcesora.')
        }
        redirectWithError(`/admin/countries/${countryId}`, 'Wystąpił błąd bazy danych. Spróbuj ponownie.')
      }
    }
  } else {
    // Only remove predecessor linked to THIS event, not all predecessors for this country
    const { error: deletePredecessorError } = await supabase
      .from('tbl_Successions')
      .delete()
      .eq('postcountry_id', countryId)
      .eq('source_event_id', finalEventId)

    if (deletePredecessorError) {
      redirectWithError(`/admin/countries/${countryId}`, 'Wystąpił błąd bazy danych. Spróbuj ponownie.')
    }
  }

  revalidateCountryCaches(countryId)
  redirectWithSaved(`/admin/countries/${countryId}`)
}

// 070: okres, w którym kraj należał do innej konfederacji (albo do żadnej) — mecze z tych dni liczą się do niej.
export async function addCountryFederationPeriod(formData: FormData): Promise<void> {
  await requireAdminAccess()
  const countryId = getTrimmedString(formData, 'country_id')
  const federationId = getTrimmedNullable(formData, 'federation_id')
  const validFrom = getTrimmedNullable(formData, 'valid_from')
  const validTo = getTrimmedNullable(formData, 'valid_to')

  if (!countryId) redirectWithError('/admin/countries', 'Brak ID kraju.')
  const back = `/admin/countries/${countryId}`
  if (!validTo) redirectWithError(back, 'Podaj datę „do” (ostatni dzień w tej konfederacji).')
  if (validFrom && validFrom > validTo) redirectWithError(back, 'Data „od” nie może być późniejsza niż „do”.')

  const supabase = createServiceRoleClient()
  const { error } = await supabase.from('tbl_Country_Federation_Periods').insert({
    country_id: countryId,
    federation_id: federationId,
    valid_from: validFrom,
    valid_to: validTo,
  })

  if (error) {
    if (error.code === '23P01') redirectWithError(back, 'Ten okres nachodzi na inny wpisany okres tego kraju.')
    redirectWithError(back, 'Wystąpił błąd bazy danych. Spróbuj ponownie.')
  }

  revalidateCountryCaches(countryId)
  redirectWithSaved(back)
}

export async function deleteCountryFederationPeriod(formData: FormData): Promise<void> {
  await requireAdminAccess()
  const countryId = getTrimmedString(formData, 'country_id')
  const periodId = getTrimmedString(formData, 'period_id')

  if (!countryId || !periodId) redirectWithError('/admin/countries', 'Brak danych.')

  const supabase = createServiceRoleClient()
  const { error } = await supabase
    .from('tbl_Country_Federation_Periods')
    .delete()
    .eq('id', periodId)
    .eq('country_id', countryId)

  if (error) redirectWithError(`/admin/countries/${countryId}`, 'Wystąpił błąd bazy danych. Spróbuj ponownie.')

  revalidateCountryCaches(countryId)
  redirectWithSaved(`/admin/countries/${countryId}`)
}

export async function deleteCountryHistoryEvent(formData: FormData): Promise<void> {
  await requireAdminAccess()
  const countryId = getTrimmedString(formData, 'country_id')
  const eventId = getTrimmedString(formData, 'event_id')

  if (!countryId || !eventId) redirectWithError('/admin/countries', 'Brak danych.')

  const supabase = createServiceRoleClient()
  const { error: deleteSuccessionsError } = await supabase
    .from('tbl_Successions')
    .delete()
    .eq('source_event_id', eventId)

  if (deleteSuccessionsError) {
    redirectWithError(`/admin/countries/${countryId}`, 'Błąd usuwania powiązanych sukcesji. Spróbuj ponownie.')
  }

  const { error } = await supabase
    .from('tbl_Country_History')
    .delete()
    .eq('id', eventId)
    .eq('country_id', countryId)

  if (error) {
    redirectWithError(`/admin/countries/${countryId}`, 'Wystąpił błąd serwera. Spróbuj ponownie.')
  }

  revalidateCountryCaches(countryId)
  redirectWithSaved(`/admin/countries/${countryId}`)
}


