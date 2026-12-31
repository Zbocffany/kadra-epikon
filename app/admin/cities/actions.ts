'use server'

import { redirect } from 'next/navigation'
import { revalidatePath, revalidateTag } from 'next/cache'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { publicDataChanged } from '@/lib/actions/publicData'
import type { InlineCreateState } from '@/lib/types/admin'
import { requireAdminAccess } from '@/lib/auth/admin'
import { fetchAllRows } from '@/lib/db/pagination'
import { groupCityHistoryPatterns, type CityHistoryPattern } from '@/lib/db/cityHistoryPatterns'
import { describePlace, lookupCityCoordinates, otherPlacesWarning, type CityLookup } from '@/lib/wikidata/cities'
import { normalizeWikidataId } from '@/lib/wikidata/clubs'
import {
  getTrimmedNullable,
  getTrimmedString,
  inlineError,
  inlineSuccess,
  inlineWarning,
  redirectWithAdded,
  redirectWithError,
  redirectWithNotice,
  redirectWithSaved,
} from '@/lib/actions/admin'

function revalidateCityCaches(cityId: string): void {
  revalidateTag('public-cities', 'max')
  revalidateTag('public-stadiums', 'max')
  revalidatePath('/admin/cities')
  revalidatePath(`/admin/cities/${cityId}`)
  revalidatePath('/cities')
  revalidatePath('/stadiums')
  revalidatePath(`/cities/${cityId}`)
  publicDataChanged()
}

async function isPolandCountryId(countryId: string): Promise<boolean> {
  const supabase = createServiceRoleClient()
  const { data, error } = await supabase
    .from('tbl_Countries')
    .select('name, fifa_code')
    .eq('id', countryId)
    .maybeSingle()

  if (error) {
    throw new Error('Błąd walidacji kraju. Spróbuj ponownie.')
  }

  const fifaCode = data?.fifa_code?.toUpperCase() ?? ''
  const countryName = data?.name?.trim().toLowerCase() ?? ''
  return fifaCode === 'POL' || countryName === 'polska'
}

async function countryNameById(countryId: string | null): Promise<string | null> {
  if (!countryId) return null
  const { data } = await createServiceRoleClient().from('tbl_Countries').select('name').eq('id', countryId).maybeSingle()
  return data?.name ?? null
}

// ---------------------------------------------------------------------------------------------------
// Współrzędne z Wikidata (2026-12-30, prośba użytkownika): nowe miasto dostaje je przy zapisie — z linku z pliku
// importu (sekcja [MIASTA], ukryte pole `wiki_link`), inaczej po nazwie i kraju; zapis tylko przy jednym pasującym
// miejscu (lib/wikidata/cities.ts), inaczej komunikat. Identyfikator innego miasta — możliwy duplikat: współrzędne
// bez identyfikatora (indeks unikalny 106), w okienku najpierw ostrzeżenie.
// ---------------------------------------------------------------------------------------------------

type CityCoordinates = { latitude: number; longitude: number; wikidata_id: string | null }
type CoordinatesOutcome = {
  coordinates: CityCoordinates | null
  notice: { text: string; tone: 'info' | 'warning' }
  // Miasto z tym samym identyfikatorem Wikidata (możliwy duplikat).
  duplicate: { name: string; wikidataId: string } | null
}

const NO_COORDINATES_HINT = 'uzupełnisz je na stronie miasta („Pobierz z Wikidata” albo ręcznie)'

async function coordinatesForNewCity(input: { name: string; countryId: string; voivodeship: string | null; link: string | null }): Promise<CoordinatesOutcome> {
  let result: CityLookup
  try {
    result = await lookupCityCoordinates({ name: input.name, country: await countryNameById(input.countryId), voivodeship: input.voivodeship, link: input.link })
  } catch {
    return { coordinates: null, duplicate: null, notice: { tone: 'warning', text: `Bez współrzędnych: Wikidata nie odpowiada — ${NO_COORDINATES_HINT}.` } }
  }
  if (result.status !== 'found') {
    return { coordinates: null, duplicate: null, notice: { tone: 'warning', text: `Bez współrzędnych: ${result.message} — ${NO_COORDINATES_HINT}.` } }
  }
  const { place } = result
  const others = otherPlacesWarning(result.others)
  const { data: owner } = await createServiceRoleClient().from('tbl_Cities').select('city_name').eq('wikidata_id', place.id).maybeSingle()
  if (owner) {
    return {
      coordinates: { latitude: place.lat, longitude: place.lon, wikidata_id: null },
      duplicate: { name: owner.city_name ?? '—', wikidataId: place.id },
      notice: { tone: 'warning', text: `Współrzędne z Wikidata (${describePlace(place)}) bez identyfikatora — ma go już miasto „${owner.city_name ?? '—'}” (możliwy duplikat).${others ? ` ${others}` : ''}` },
    }
  }
  return {
    coordinates: { latitude: place.lat, longitude: place.lon, wikidata_id: place.id },
    duplicate: null,
    notice: others
      ? { tone: 'warning', text: `Współrzędne z Wikidata: ${describePlace(place)}. ${others}` }
      : { tone: 'info', text: `Współrzędne z Wikidata: ${describePlace(place)}.` },
  }
}

type DraftPeriodInput = {
  country_id: string
  valid_from: string | null
  valid_to: string | null
  description: string | null
}

/**
 * Gotowe historie przynależności (ciągi okresów, które mają już miasta w bazie) — lista do wyboru
 * w `CityPeriodsBuilder` przy zakładaniu miasta. Liczone na bieżąco: ok. 1,7 tys. okresów
 * i 3 tys. miast (kilka zapytań stronicowanych), wołane dopiero po kliknięciu „Gotowa historia”.
 */
export async function getCityHistoryPatterns(): Promise<CityHistoryPattern[]> {
  await requireAdminAccess()
  const supabase = createServiceRoleClient()
  type PeriodRow = { city_id: string; country_id: string; valid_from: string | null; valid_to: string | null }
  type CityRow = { id: string; city_name: string | null }
  const [periods, cities] = await Promise.all([
    fetchAllRows<PeriodRow>((from, to) =>
      supabase
        .from('tbl_City_Country_Periods')
        .select('city_id, country_id, valid_from, valid_to')
        .order('id', { ascending: true })
        .range(from, to)
    ),
    fetchAllRows<CityRow>((from, to) =>
      supabase.from('tbl_Cities').select('id, city_name').order('id', { ascending: true }).range(from, to)
    ),
  ])
  const names = new Map(cities.map((city) => [city.id, city.city_name ?? '']))
  return groupCityHistoryPatterns(periods, names)
}

/**
 * Parsuje `periods_json` z inline-formularza miasta (CityPeriodsBuilder).
 * Zwraca { periods, error } — error oznacza, że input jest niepoprawny
 * (parsowanie, brak country_id, brak obu dat).
 *
 * Twarde naruszenia kolejności / nakładek / wielu otwartych okresów
 * zostaną zablokowane przez constraints z migracji 038 podczas INSERT —
 * tu robimy tylko sanity check pól, żeby zatrzymać oczywiste błędy
 * przed dotknięciem bazy.
 */
function parsePeriodsJson(raw: string | null): {
  periods: DraftPeriodInput[]
  error: string | null
} {
  if (!raw) return { periods: [], error: null }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { periods: [], error: 'Niepoprawny format historii kraju.' }
  }
  if (!Array.isArray(parsed)) {
    return { periods: [], error: 'Niepoprawny format historii kraju.' }
  }

  const result: DraftPeriodInput[] = []
  for (let i = 0; i < parsed.length; i++) {
    const item = parsed[i]
    if (!item || typeof item !== 'object') {
      return { periods: [], error: `Okres #${i + 1}: niepoprawne dane.` }
    }
    const obj = item as Record<string, unknown>
    const countryId = typeof obj.country_id === 'string' ? obj.country_id.trim() : ''
    const validFromRaw =
      typeof obj.valid_from === 'string' && obj.valid_from.trim() ? obj.valid_from.trim() : null
    const validToRaw =
      typeof obj.valid_to === 'string' && obj.valid_to.trim() ? obj.valid_to.trim() : null
    const descriptionRaw =
      typeof obj.description === 'string' && obj.description.trim() ? obj.description.trim() : null

    if (!countryId) {
      return { periods: [], error: `Okres #${i + 1}: wybierz kraj.` }
    }
    if (!validFromRaw && !validToRaw) {
      return {
        periods: [],
        error: `Okres #${i + 1}: podaj przynajmniej datę „Od” lub „Do”.`,
      }
    }
    if (validFromRaw && validToRaw && validFromRaw > validToRaw) {
      return {
        periods: [],
        error: `Okres #${i + 1}: data „Od” jest późniejsza niż „Do”.`,
      }
    }

    result.push({
      country_id: countryId,
      valid_from: validFromRaw,
      valid_to: validToRaw,
      description: descriptionRaw,
    })
  }

  return { periods: result, error: null }
}

export async function getCityCurrentCountry(
  cityId: string
): Promise<{ id: string; name: string } | null> {
  if (!cityId) return null
  await requireAdminAccess()
  const supabase = createServiceRoleClient()

  const { data: city } = await supabase
    .from('tbl_Cities')
    .select('current_country_id')
    .eq('id', cityId)
    .maybeSingle()

  const countryId = city?.current_country_id
  if (!countryId) return null

  const { data: country } = await supabase
    .from('tbl_Countries')
    .select('id, name')
    .eq('id', countryId)
    .maybeSingle()

  return country ? { id: country.id, name: country.name } : null
}

export async function createCity(formData: FormData): Promise<void> {
  await requireAdminAccess()
  const cityName = getTrimmedString(formData, 'city_name')
  const countryId = getTrimmedString(formData, 'country_id')
  const voivodeship = getTrimmedNullable(formData, 'voivodeship')
  const force = formData.get('force') === '1'
  const wikiLink = getTrimmedNullable(formData, 'wiki_link')

  if (!cityName) {
    redirectWithError('/admin/cities', 'Nazwa miasta jest wymagana.')
  }

  if (!countryId) {
    redirectWithError('/admin/cities', 'Kraj jest wymagany.')
  }

  if (voivodeship) {
    const isPoland = await isPolandCountryId(countryId)
    if (!isPoland) {
      redirectWithError('/admin/cities', 'Województwo można ustawić tylko dla miast w Polsce.')
    }
  }

  const supabase = createServiceRoleClient()

  if (!force) {
    const { data: existing } = await supabase
      .from('tbl_Cities')
      .select('id')
      .ilike('city_name', cityName)
      .limit(1)
    if (existing?.length) {
      redirect(`/admin/cities?create=1&warn_dup=1&pc_name=${encodeURIComponent(cityName)}`)
    }
  }

  const cityId = crypto.randomUUID()
  const outcome = await coordinatesForNewCity({ name: cityName, countryId, voivodeship, link: wikiLink })

  const { error: cityError } = await supabase.from('tbl_Cities').insert({
    id: cityId,
    city_name: cityName,
    voivodeship,
    current_country_id: countryId,
    ...(outcome.coordinates ?? {}),
  })

  if (cityError) {
    redirectWithError('/admin/cities', 'Wystąpił błąd bazy danych. Spróbuj ponownie.')
  }

  revalidateCityCaches(cityId)
  redirectWithAdded('/admin/cities', `${cityName}. ${outcome.notice.text}`)
}

export async function createCityInline(
  prevState: InlineCreateState,
  formData: FormData
): Promise<InlineCreateState> {
  await requireAdminAccess()
  const cityName = getTrimmedString(formData, 'city_name')
  const countryId = getTrimmedString(formData, 'country_id')
  const voivodeship = getTrimmedNullable(formData, 'voivodeship')
  const force = getTrimmedString(formData, 'force') === '1'
  const periodsJson = getTrimmedNullable(formData, 'periods_json')
  const wikiLink = getTrimmedNullable(formData, 'wiki_link')

  if (!cityName) {
    return inlineError(prevState, 'Nazwa miasta jest wymagana.')
  }

  if (!countryId) {
    return inlineError(prevState, 'Kraj jest wymagany.')
  }

  if (voivodeship) {
    try {
      const isPoland = await isPolandCountryId(countryId)
      if (!isPoland) {
        return inlineError(prevState, 'Województwo można ustawić tylko dla miast w Polsce.')
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Błąd walidacji kraju. Spróbuj ponownie.'
      return inlineError(prevState, message)
    }
  }

  const { periods, error: periodsError } = parsePeriodsJson(periodsJson)
  if (periodsError) {
    return inlineError(prevState, periodsError)
  }

  const supabase = createServiceRoleClient()

  if (!force) {
    const { data: existing } = await supabase
      .from('tbl_Cities')
      .select('id')
      .ilike('city_name', cityName)
      .limit(1)
    if (existing?.length) {
      return inlineWarning(prevState, `Miasto "${cityName}" już istnieje w bazie. Czy na pewno chcesz dodać kolejny wpis?`)
    }
  }

  const outcome = await coordinatesForNewCity({ name: cityName, countryId, voivodeship, link: wikiLink })
  if (outcome.duplicate && !force) {
    return inlineWarning(
      prevState,
      `W bazie jest już miasto „${outcome.duplicate.name}” — w Wikidata to to samo miejsce (${outcome.duplicate.wikidataId}). Czy na pewno chcesz dodać kolejny wpis?`
    )
  }

  const cityId = crypto.randomUUID()

  const { error: cityError } = await supabase.from('tbl_Cities').insert({
    id: cityId,
    city_name: cityName,
    voivodeship,
    current_country_id: countryId,
    ...(outcome.coordinates ?? {}),
  })

  if (cityError) {
    return inlineError(prevState, 'Wystąpił błąd bazy danych. Spróbuj ponownie.')
  }

  if (periods.length > 0) {
    // Wstaw okresy w kolejności rosnącej (sort po valid_from), żeby błędy
    // constraintów (EXCLUDE, UNIQUE open) wyłapać przewidywalnie.
    const sorted = [...periods].sort((a, b) => {
      const af = a.valid_from ?? ''
      const bf = b.valid_from ?? ''
      return af.localeCompare(bf)
    })

    const rows = sorted.map((p) => ({
      id: crypto.randomUUID(),
      city_id: cityId,
      country_id: p.country_id,
      valid_from: p.valid_from,
      valid_to: p.valid_to,
      description: p.description,
    }))

    const { error: periodsInsertError } = await supabase
      .from('tbl_City_Country_Periods')
      .insert(rows)

    if (periodsInsertError) {
      // Rollback: usuń utworzone miasto, żeby nie zostawić śmietnika.
      // Trigger sync_city_current_country nie utworzył jeszcze okresów,
      // więc samo DELETE wystarczy. Periods nie wstawiły się w ogóle.
      await supabase.from('tbl_Cities').delete().eq('id', cityId)

      const message =
        periodsInsertError.code === '23P01'
          ? 'Okresy historii kraju nakładają się na siebie. Popraw daty.'
          : periodsInsertError.code === '23505'
          ? 'Miasto może mieć tylko jeden otwarty okres (bez daty „Do”).'
          : periodsInsertError.code === '23514'
          ? 'Każdy okres musi mieć datę „Od” lub „Do”, a „Od” nie może być późniejsza niż „Do”.'
          : 'Błąd zapisu historii kraju. Spróbuj ponownie.'
      return inlineError(prevState, message)
    }
  }

  revalidateCityCaches(cityId)
  return inlineSuccess(prevState, cityId, cityName, outcome.notice)
}

// Pole współrzędnej z formularza („52,2297” albo „52.2297”); puste — null; NaN — zła wartość.
function coordinateValue(raw: string | null): number | null {
  if (raw === null) return null
  const value = Number(raw.replace(',', '.'))
  return Number.isFinite(value) ? Math.round(value * 1e5) / 1e5 : Number.NaN
}

/**
 * Strona miasta → „Pobierz z Wikidata”: identyfikator zapisany przy mieście, inaczej nazwa, kraj i województwo.
 * Zapis tylko przy jednym pasującym miejscu; identyfikator innego miasta — komunikat o duplikacie, bez zapisu.
 */
export async function refreshCityCoordinates(formData: FormData): Promise<void> {
  await requireAdminAccess()
  const id = getTrimmedString(formData, 'id')
  if (!id) redirectWithError('/admin/cities', 'Brak ID miasta.')
  const path = `/admin/cities/${id}`
  const supabase = createServiceRoleClient()
  const { data: city } = await supabase
    .from('tbl_Cities')
    .select('city_name, voivodeship, current_country_id, wikidata_id')
    .eq('id', id)
    .maybeSingle()
  if (!city) redirectWithError('/admin/cities', 'Nie ma takiego miasta.')

  let result: CityLookup | null = null
  try {
    result = await lookupCityCoordinates({
      name: city.city_name ?? '',
      country: await countryNameById(city.current_country_id),
      voivodeship: city.voivodeship,
      wikidataId: city.wikidata_id,
    })
  } catch {
    result = null
  }
  if (!result) redirectWithError(path, 'Wikidata nie odpowiada — spróbuj za chwilę.')
  if (result.status !== 'found') redirectWithError(path, `Nie zapisano współrzędnych: ${result.message}. Możesz je wpisać ręcznie (Edytuj).`)

  const { place } = result
  const { data: owner } = await supabase.from('tbl_Cities').select('city_name').eq('wikidata_id', place.id).neq('id', id).maybeSingle()
  if (owner) {
    redirectWithError(path, `Identyfikator ${place.id} ma już miasto „${owner.city_name ?? '—'}” — to pewnie to samo miasto (duplikat). Nic nie zapisano.`)
  }
  const { error } = await supabase.from('tbl_Cities').update({ latitude: place.lat, longitude: place.lon, wikidata_id: place.id }).eq('id', id)
  if (error) redirectWithError(path, 'Wystąpił błąd bazy danych. Spróbuj ponownie.')

  revalidateCityCaches(id)
  const others = otherPlacesWarning(result.others)
  redirectWithNotice(path, `Zapisano współrzędne z Wikidata: ${describePlace(place)} (${place.lat}, ${place.lon}).${others ? ` ${others}` : ''}`)
}

export async function updateCity(formData: FormData): Promise<void> {
  await requireAdminAccess()
  const id = getTrimmedString(formData, 'id')
  const cityName = getTrimmedString(formData, 'city_name')
  const countryId = getTrimmedString(formData, 'country_id')
  const voivodeship = getTrimmedNullable(formData, 'voivodeship')
  // Współrzędne i Wikidata (106) — tylko gdy formularz ma te pola.
  const hasCoordinateFields = formData.has('latitude')
  const latitude = coordinateValue(getTrimmedNullable(formData, 'latitude'))
  const longitude = coordinateValue(getTrimmedNullable(formData, 'longitude'))
  const wikidataRaw = getTrimmedNullable(formData, 'wikidata_id')
  const wikidataId = normalizeWikidataId(wikidataRaw)

  if (!id) {
    redirectWithError('/admin/cities', 'Brak ID miasta do edycji.')
  }

  if (hasCoordinateFields) {
    if ((latitude === null) !== (longitude === null)) {
      redirectWithError(`/admin/cities/${id}?mode=edit`, 'Podaj obie współrzędne (szerokość i długość) albo żadnej.')
    }
    if (latitude !== null && (Number.isNaN(latitude) || latitude < -90 || latitude > 90)) {
      redirectWithError(`/admin/cities/${id}?mode=edit`, 'Szerokość geograficzna to liczba od -90 do 90 (np. 52.22977).')
    }
    if (longitude !== null && (Number.isNaN(longitude) || longitude < -180 || longitude > 180)) {
      redirectWithError(`/admin/cities/${id}?mode=edit`, 'Długość geograficzna to liczba od -180 do 180 (np. 21.01178).')
    }
    if (wikidataRaw && !wikidataId) {
      redirectWithError(`/admin/cities/${id}?mode=edit`, 'Identyfikator Wikidata to litera Q i cyfry, np. Q270 (albo adres strony Wikidata).')
    }
  }

  if (!cityName) {
    redirectWithError(`/admin/cities/${id}`, 'Nazwa miasta jest wymagana.')
  }

  if (!countryId) {
    redirectWithError(`/admin/cities/${id}`, 'Kraj jest wymagany.')
  }

  if (voivodeship) {
    const isPoland = await isPolandCountryId(countryId)
    if (!isPoland) {
      redirectWithError(`/admin/cities/${id}`, 'Województwo można ustawić tylko dla miast w Polsce.')
    }
  }

  const supabase = createServiceRoleClient()

  const { error: cityError } = await supabase
    .from('tbl_Cities')
    .update({
      city_name: cityName,
      voivodeship: voivodeship,
      current_country_id: countryId,
      ...(hasCoordinateFields ? { latitude, longitude, wikidata_id: wikidataId } : {}),
    })
    .eq('id', id)

  if (cityError) {
    if (cityError.code === '23505' && wikidataId) {
      const { data: owner } = await supabase.from('tbl_Cities').select('city_name').eq('wikidata_id', wikidataId).maybeSingle()
      redirectWithError(`/admin/cities/${id}?mode=edit`, `Identyfikator ${wikidataId} ma już miasto „${owner?.city_name ?? 'w bazie'}”.`)
    }
    redirectWithError(`/admin/cities/${id}`, 'Wystąpił błąd bazy danych. Spróbuj ponownie.')
  }

  // Jeśli miasto ma otwarty okres historyczny, zsynchronizuj jego country_id
  // (Żeby tbl_Cities.current_country_id i otwarty okres pozostawały spójne).
  // Trigger sync_city_current_country zadziała w drugą stronę i tak.
  const { data: openPeriod } = await supabase
    .from('tbl_City_Country_Periods')
    .select('id')
    .eq('city_id', id)
    .is('valid_to', null)
    .maybeSingle()

  if (openPeriod?.id) {
    const { error: updatePeriodError } = await supabase
      .from('tbl_City_Country_Periods')
      .update({ country_id: countryId })
      .eq('id', openPeriod.id)

    if (updatePeriodError) {
      redirectWithError(`/admin/cities/${id}`, 'Błąd zapisu powiązania miasto–kraj. Spróbuj ponownie.')
    }
  }

  revalidateCityCaches(id)
  redirectWithSaved(`/admin/cities/${id}`)
}

export async function deleteCity(formData: FormData): Promise<void> {
  await requireAdminAccess()
  const id = getTrimmedString(formData, 'id')

  if (!id) {
    redirectWithError('/admin/cities', 'Brak ID miasta do usunięcia.')
  }

  const supabase = createServiceRoleClient()

  const { data: city } = await supabase
    .from('tbl_Cities')
    .select('city_name')
    .eq('id', id)
    .maybeSingle()

  const { error: periodsError } = await supabase
    .from('tbl_City_Country_Periods')
    .delete()
    .eq('city_id', id)

  if (periodsError) {
    redirectWithError(`/admin/cities/${id}`, 'Nie można usunąć powiązań miasta. Spróbuj ponownie.')
  }

  const { error: cityError } = await supabase.from('tbl_Cities').delete().eq('id', id)

  if (cityError) {
    redirectWithError(
      `/admin/cities/${id}`,
      cityError.code === '23503'
        ? 'Nie można usunąć miasta — jest powiązane z innymi danymi.'
        : 'Wystąpił błąd bazy danych. Spróbuj ponownie.'
    )
  }

  revalidateCityCaches(id)
  redirectWithAdded('/admin/cities', `Usunięto miasto: ${city?.city_name ?? id}`)
}

export async function saveCityPeriod(formData: FormData): Promise<void> {
  await requireAdminAccess()
  const cityId = getTrimmedString(formData, 'city_id')
  const periodId = getTrimmedNullable(formData, 'period_id')
  const countryId = getTrimmedString(formData, 'country_id')
  const validFrom = getTrimmedNullable(formData, 'valid_from')
  const validTo = getTrimmedNullable(formData, 'valid_to')
  const description = getTrimmedNullable(formData, 'description')

  if (!cityId) {
    redirectWithError('/admin/cities', 'Brak ID miasta.')
  }

  if (!countryId) {
    redirectWithError(`/admin/cities/${cityId}`, 'Kraj jest wymagany.')
  }

  const supabase = createServiceRoleClient()

  if (periodId) {
    const { error } = await supabase
      .from('tbl_City_Country_Periods')
      .update({ country_id: countryId, valid_from: validFrom, valid_to: validTo, description })
      .eq('id', periodId)

    if (error) {
      redirectWithError(`/admin/cities/${cityId}`, 'Błąd zapisu okresu. Spróbuj ponownie.')
    }
  } else {
    const { error } = await supabase.from('tbl_City_Country_Periods').insert({
      id: crypto.randomUUID(),
      city_id: cityId,
      country_id: countryId,
      valid_from: validFrom,
      valid_to: validTo,
      description,
    })

    if (error) {
      redirectWithError(`/admin/cities/${cityId}`, 'Błąd zapisu okresu. Spróbuj ponownie.')
    }
  }

  // Spójność tbl_Cities.current_country_id <-> otwarty okres pilnuje trigger
  // sync_city_current_country. Brak NULL/NULL jest egzekwowany przez CHECK
  // w tbl_City_Country_Periods (patrz migracja 038).

  revalidateCityCaches(cityId)
  redirectWithSaved(`/admin/cities/${cityId}`)
}

export async function deleteCityPeriod(formData: FormData): Promise<void> {
  await requireAdminAccess()
  const cityId = getTrimmedString(formData, 'city_id')
  const periodId = getTrimmedString(formData, 'period_id')

  if (!cityId || !periodId) {
    redirectWithError('/admin/cities', 'Brak danych do usunięcia.')
  }

  const supabase = createServiceRoleClient()

  const { error } = await supabase
    .from('tbl_City_Country_Periods')
    .delete()
    .eq('id', periodId)

  if (error) {
    redirectWithError(`/admin/cities/${cityId}`, 'Błąd usunięcia okresu. Spróbuj ponownie.')
  }

  revalidateCityCaches(cityId)
  redirectWithSaved(`/admin/cities/${cityId}`)
}

