import Link from 'next/link'
import { notFound } from 'next/navigation'
import { deleteCity, updateCity, saveCityPeriod, deleteCityPeriod, refreshCityCoordinates } from '../actions'
import { createCountryInline } from '@/app/admin/countries/actions'
import {
  getAdminCityDetails,
  getAdminCountriesOptions,
  getCityCountryPeriods,
} from '@/lib/db/cities'
import { validateCityCountryPeriods } from '@/lib/db/cityPeriodsValidation'
import { getAdminFederations } from '@/lib/db/countries'
import AdminSelectField from '@/components/admin/AdminSelectField'
import ConfirmSubmitButton from '@/components/admin/ConfirmSubmitButton'
import AdminCancelLink from '@/components/admin/AdminCancelLink'
import GlossyDisclosureCircle from '@/components/admin/GlossyDisclosureCircle'
import CountryFlag from '@/components/CountryFlag'
import { VOIVODESHIP_OPTIONS } from '@/lib/constants/voivodeships'
import {
  DetailsPageContainer,
  DetailsPageHeader,
  DetailsPageContent,
} from '@/components/admin/DetailsPageLayout'
import type { DetailPageParams } from '@/lib/types/admin'

type Params = DetailPageParams
type SearchParams = Promise<{
  mode?: string
  saved?: string
  error?: string
  period?: string
}>

function formatYear(date: string | null): string {
  if (!date) return '—'
  return date.slice(0, 4)
}

export default async function AdminCityDetailsPage({
  params,
  searchParams,
}: {
  params: Params
  searchParams: SearchParams
}) {
  const { id } = await params
  const { mode, saved, error, period } = await searchParams

  const [city, countries, federations, periods] = await Promise.all([
    getAdminCityDetails(id),
    getAdminCountriesOptions(),
    getAdminFederations(),
    getCityCountryPeriods(id),
  ])

  if (!city) {
    notFound()
  }

  const isEdit = mode === 'edit'
  const isPeriodModalOpen = Boolean(period)
  const isNewPeriod = period === 'new'
  const selectedPeriod = period && period !== 'new'
    ? periods.find((p) => p.id === period) ?? null
    : null
  const historyPeriods = periods.filter((p) => p.valid_from || p.valid_to)
  // Walidację puszczamy tylko po okresach z datami — wiersz NULL/NULL "cały okres"
  // wstawiany przez pole "Kraj" przy tworzeniu miasta nie powinien fałszować raportu
  // (jako drugi otwarty okres albo duplikat sąsiedni). Patrz purgeRedundantOpenAllPeriods.
  const periodsForValidation = historyPeriods.length > 0 ? historyPeriods : periods
  const periodIssues = validateCityCountryPeriods(periodsForValidation)

  const countryOptions = countries.map((c) => ({ id: c.id, label: c.name }))

  const inlineCountryForm = (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="inline_country_name" className="text-xs text-neutral-400">
            Nazwa kraju
          </label>
          <input
            id="inline_country_name"
            name="name"
            type="text"
            required
            className="rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="inline_country_fifa" className="text-xs text-neutral-400">
            Kod FIFA
          </label>
          <input
            id="inline_country_fifa"
            name="fifa_code"
            type="text"
            maxLength={3}
            className="uppercase rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
          />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="inline_country_federation" className="text-xs text-neutral-400">
          Federacja
        </label>
        <select
          id="inline_country_federation"
          name="federation_id"
          className="rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
        >
          <option value="">— brak —</option>
          {federations.map((f) => (
            <option key={f.id} value={f.id}>
              {f.short_name}
            </option>
          ))}
        </select>
      </div>
    </div>
  )

  const fields = (
    <div className="mt-6 rounded-lg border border-neutral-800 bg-neutral-900/60 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-lg font-semibold text-neutral-100">
            {city.city_name}
            {city.country_fifa_code ? ` (${city.country_fifa_code})` : ''}
          </p>
          {city.voivodeship && (
            <p className="mt-0.5 text-sm text-neutral-400">{city.voivodeship}</p>
          )}
        </div>
        <CountryFlag
          fifaCode={city.country_fifa_code}
          countryName={city.country_name ?? '—'}
          className="h-7 w-[42px]"
        />
      </div>

      {!isEdit ? (
        // Współrzędne (mapy miast, stadionów i urodzeń) — skąd są i czy są; „Pobierz z Wikidata” poza formularzem edycji.
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-neutral-800 pt-3 text-sm">
          {city.latitude !== null && city.longitude !== null ? (
            <p className="text-neutral-300">
              Współrzędne: <span className="font-mono">{city.latitude}, {city.longitude}</span>
              {' · '}
              <a
                href={`https://www.openstreetmap.org/?mlat=${city.latitude}&mlon=${city.longitude}#map=11/${city.latitude}/${city.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="underline hover:text-neutral-100"
              >
                mapa
              </a>
              {city.wikidata_id ? (
                <>
                  {' · Wikidata: '}
                  <a href={`https://www.wikidata.org/wiki/${city.wikidata_id}`} target="_blank" rel="noreferrer" className="font-mono underline hover:text-neutral-100">
                    {city.wikidata_id}
                  </a>
                </>
              ) : null}
            </p>
          ) : (
            <p className="text-amber-300 light:text-amber-700">Brak współrzędnych — miasta nie ma na mapach miast, stadionów i urodzeń.</p>
          )}
          <form action={refreshCityCoordinates}>
            <input type="hidden" name="id" value={city.id} />
            <button
              type="submit"
              title={city.wikidata_id ? `Współrzędne z pozycji ${city.wikidata_id}` : 'Szuka miasta w Wikidata po nazwie, kraju i województwie — zapisuje tylko przy jednym pasującym miejscu'}
              className="rounded-md border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-neutral-200 hover:bg-neutral-800"
            >
              Pobierz z Wikidata
            </button>
          </form>
        </div>
      ) : null}

      {isEdit ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label htmlFor="city_name" className="text-sm font-medium text-neutral-300">
              Nazwa miasta <span className="text-red-400">*</span>
            </label>
            <input
              id="city_name"
              name="city_name"
              type="text"
              required
              defaultValue={city.city_name ?? ''}
              className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 focus:border-neutral-500 focus:outline-none focus:ring-1 focus:ring-neutral-500"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <AdminSelectField
              name="country_id"
              label="Kraj"
              required
              selectedId={city.current_country_id}
              options={countryOptions}
              displayKey="label"
              addButtonLabel="+ Dodaj kraj"
              addDialogTitle="Nowy kraj"
              emptyResultsMessage="Brak wyników — możesz dodać nowy kraj poniżej."
              createAction={createCountryInline}
              inlineForm={inlineCountryForm}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="voivodeship" className="text-sm font-medium text-neutral-300">
              Województwo
            </label>
            <select
              id="voivodeship"
              name="voivodeship"
              defaultValue={city.voivodeship ?? ''}
              className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 focus:border-neutral-500 focus:outline-none focus:ring-1 focus:ring-neutral-500"
            >
              <option value="">— brak —</option>
              {VOIVODESHIP_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {/* Współrzędne (106): obie albo żadna; kropka albo przecinek. Wikidata — „Q…” albo adres strony. */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="latitude" className="text-sm font-medium text-neutral-300">
              Szerokość geograficzna
            </label>
            <input
              id="latitude"
              name="latitude"
              type="text"
              inputMode="decimal"
              placeholder="np. 52.22977"
              defaultValue={city.latitude ?? ''}
              className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 font-mono text-sm text-neutral-100 focus:border-neutral-500 focus:outline-none focus:ring-1 focus:ring-neutral-500"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="longitude" className="text-sm font-medium text-neutral-300">
              Długość geograficzna
            </label>
            <input
              id="longitude"
              name="longitude"
              type="text"
              inputMode="decimal"
              placeholder="np. 21.01178"
              defaultValue={city.longitude ?? ''}
              className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 font-mono text-sm text-neutral-100 focus:border-neutral-500 focus:outline-none focus:ring-1 focus:ring-neutral-500"
            />
          </div>
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label htmlFor="wikidata_id" className="text-sm font-medium text-neutral-300">
              Wikidata
            </label>
            <input
              id="wikidata_id"
              name="wikidata_id"
              type="text"
              placeholder="np. Q270"
              defaultValue={city.wikidata_id ?? ''}
              className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 font-mono text-sm text-neutral-100 focus:border-neutral-500 focus:outline-none focus:ring-1 focus:ring-neutral-500"
            />
            <p className="text-xs text-neutral-500">
              Jedna pozycja Wikidata = jedno miasto. Po zapisie „Pobierz z Wikidata” weźmie współrzędne z tej pozycji.
            </p>
          </div>
        </div>
      ) : null}
    </div>
  )

  return (
    <DetailsPageContainer>
      <DetailsPageHeader
        title={city.city_name ?? '—'}
        backLabel="Powrót do listy miast"
        backHref="/admin/cities"
        editHref={`/admin/cities/${city.id}?mode=edit`}
        deleteAction={deleteCity}
        deleteId={city.id}
      />

      <DetailsPageContent
        title={null}
        breadcrumb={null}
        saved={saved}
        error={error}
        isEdit={isEdit}
        editContent={
          <form action={updateCity} className="space-y-4">
            <input type="hidden" name="id" value={city.id} />
            {fields}
            <div className="flex items-center justify-end gap-2 pt-2">
              <Link
                href={`/admin/cities/${city.id}`}
                className="rounded-md border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-neutral-200 hover:bg-neutral-800"
              >
                Anuluj
              </Link>
              <button
                type="submit"
                className="rounded-md bg-neutral-100 px-3 py-1.5 text-xs font-semibold text-neutral-900 hover:bg-white"
              >
                Zapisz
              </button>
            </div>
          </form>
        }
        viewContent={fields}
      />

      <div className="mt-6 rounded-xl border border-neutral-800 bg-neutral-950 p-6">
        <details open className="overflow-hidden rounded-lg border border-neutral-800 group/det">
          <summary className="flex cursor-pointer list-none items-center justify-between bg-neutral-900 px-3 py-2 text-xs font-semibold uppercase tracking-widest text-neutral-500 marker:content-none">
            <span>Historia</span>
            <GlossyDisclosureCircle rotateClassName="group-open/det:rotate-180" />
          </summary>

          <div className="p-3">
            <div className="mb-4 flex items-center justify-end">
              <Link
                href={`/admin/cities/${id}?period=new`}
                className="rounded-md bg-neutral-100 px-3 py-1.5 text-xs font-semibold text-neutral-900 hover:bg-white"
              >
                + Dodaj okres
              </Link>
            </div>

            {periodIssues.length > 0 && (
              <ul className="mb-4 space-y-1.5 rounded-lg border border-amber-700/60 bg-amber-950/40 p-3 text-xs">
                {periodIssues.map((issue, i) => (
                  <li
                    key={i}
                    className={
                      issue.level === 'error'
                        ? 'flex items-start gap-2 text-red-200'
                        : 'flex items-start gap-2 text-amber-200'
                    }
                  >
                    <span
                      aria-hidden
                      className={
                        issue.level === 'error'
                          ? 'mt-0.5 inline-block h-2 w-2 shrink-0 rounded-full bg-red-400'
                          : 'mt-0.5 inline-block h-2 w-2 shrink-0 rounded-full bg-amber-400'
                      }
                    />
                    <span>{issue.message}</span>
                  </li>
                ))}
              </ul>
            )}

            {historyPeriods.length > 0 ? (
              <div className="relative flex flex-col">
                {historyPeriods.map((p, i) => (
                  <div key={p.id} className="relative flex items-start gap-4 pb-6 last:pb-0">
                    {i < historyPeriods.length - 1 && (
                      <div className="absolute left-[11px] top-6 bottom-0 w-px bg-neutral-700" />
                    )}
                    <Link
                      href={`/admin/cities/${id}?period=${p.id}`}
                      className="group relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-neutral-600 bg-neutral-900 transition-colors hover:border-neutral-300 hover:bg-neutral-800"
                      title="Szczegóły okresu"
                    >
                      <span className="h-2 w-2 rounded-full bg-neutral-500 transition-colors group-hover:bg-neutral-300" />
                    </Link>
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <CountryFlag
                          fifaCode={p.country_fifa_code}
                          countryName={p.country_name ?? '—'}
                          className="h-5 w-[30px]"
                        />
                      </div>
                      <span className="font-mono text-xs text-neutral-500">
                        {p.valid_from && p.valid_to
                          ? `${formatYear(p.valid_from)} do ${formatYear(p.valid_to)}`
                          : p.valid_from && !p.valid_to
                          ? `Od ${formatYear(p.valid_from)}`
                          : !p.valid_from && p.valid_to
                          ? `Do ${formatYear(p.valid_to)}`
                          : ''}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mb-1 text-sm text-neutral-500">Brak wpisów w historii.</p>
            )}
          </div>
        </details>
      </div>

      {isPeriodModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 py-6">
          <div className="w-full max-w-lg rounded-xl border border-neutral-700 bg-neutral-950 p-6 shadow-2xl">
            <div className="mb-4">
              <h2 className="text-lg font-semibold text-neutral-100">
                {isNewPeriod ? 'Nowy okres przynależności' : 'Szczegóły okresu'}
              </h2>
            </div>

            <form action={saveCityPeriod} className="space-y-4">
              <input type="hidden" name="city_id" value={id} />
              {!isNewPeriod && selectedPeriod && (
                <input type="hidden" name="period_id" value={selectedPeriod.id} />
              )}

              <AdminSelectField
                name="country_id"
                label="Kraj"
                required
                selectedId={selectedPeriod?.country_id ?? null}
                options={countryOptions}
                displayKey="label"
                addButtonLabel="+ Dodaj kraj"
                addDialogTitle="Nowy kraj"
                emptyResultsMessage="Brak wyników — możesz dodać nowy kraj poniżej."
                createAction={createCountryInline}
                inlineForm={inlineCountryForm}
              />

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs text-neutral-400">Od</label>
                  <input
                    name="valid_from"
                    type="date"
                    defaultValue={selectedPeriod?.valid_from ?? ''}
                    className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 focus:border-neutral-500 focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs text-neutral-400">Do</label>
                  <input
                    name="valid_to"
                    type="date"
                    defaultValue={selectedPeriod?.valid_to ?? ''}
                    className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 focus:border-neutral-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs text-neutral-400">Opis</label>
                <textarea
                  name="description"
                  rows={3}
                  defaultValue={selectedPeriod?.description ?? ''}
                  className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 focus:border-neutral-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                {!isNewPeriod && selectedPeriod ? (
                  <ConfirmSubmitButton
                    type="submit"
                    formAction={deleteCityPeriod}
                    confirmMessage="Czy na pewno chcesz usunąć ten okres przynależności?"
                    className="rounded-md border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-neutral-200 hover:bg-neutral-800"
                  >
                    Usuń okres
                  </ConfirmSubmitButton>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="rounded-md bg-neutral-100 px-3 py-1.5 text-xs font-semibold text-neutral-900 hover:bg-white"
                  >
                    Zapisz okres
                  </button>
                  <AdminCancelLink
                    href={`/admin/cities/${id}`}
                    className="rounded-md border border-neutral-700 bg-neutral-900 px-2.5 py-1 text-xs font-semibold text-neutral-300 hover:bg-neutral-800"
                  >
                    Anuluj
                  </AdminCancelLink>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </DetailsPageContainer>
  )
}

