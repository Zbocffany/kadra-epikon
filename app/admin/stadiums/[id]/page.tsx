import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createCityInline } from '@/app/admin/cities/actions'
import { addStadiumNamePeriod, deleteStadium, deleteStadiumNamePeriod, updateStadium } from '../actions'
import { getAdminCountriesOptions } from '@/lib/db/cities'
import type { AdminCountryOption } from '@/lib/db/cities'
import { VOIVODESHIP_OPTIONS } from '@/lib/constants/voivodeships'
import { getAdminCities } from '@/lib/db/clubs'
import { getAdminStadiumDetails, getStadiumNamePeriods } from '@/lib/db/stadiums'
import { STADIUM_SHORT_NAME_MAX } from '@/lib/stadiums/stadiumName'
import ConfirmSubmitButton from '@/components/admin/ConfirmSubmitButton'
import GlossyDisclosureCircle from '@/components/admin/GlossyDisclosureCircle'
import { formatCityWithFifa } from '@/lib/utils/cityLabel'
import AdminSelectField from '@/components/admin/AdminSelectField'
import {
  DetailsPageContainer,
  DetailsPageHeader,
  DetailsPageContent,
} from '@/components/admin/DetailsPageLayout'
import CountryFlag from '@/components/CountryFlag'
import type { DetailPageParams, DetailPageSearchParams } from '@/lib/types/admin'

type Params = DetailPageParams
type SearchParams = DetailPageSearchParams

// 1956-12-31 → 31.12.1956
function formatDayDate(date: string): string {
  const [year, month, day] = date.split('-')
  return `${day}.${month}.${year}`
}

function CityInlineForm({ countries }: { countries: AdminCountryOption[] }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="inline_city_name" className="text-xs text-neutral-400">
          Nazwa miasta
        </label>
        <input
          id="inline_city_name"
          name="city_name"
          type="text"
          required
          className="rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="inline_city_country" className="text-xs text-neutral-400">
          Kraj
        </label>
        <select
          id="inline_city_country"
          name="country_id"
          required
          className="rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
        >
          <option value="">- wybierz -</option>
          {countries.map((country) => (
            <option key={country.id} value={country.id}>
              {country.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="inline_city_voivodeship" className="text-xs text-neutral-400">
          Województwo (tylko Polska)
        </label>
        <select
          id="inline_city_voivodeship"
          name="voivodeship"
          className="rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
        >
          <option value="">- brak -</option>
          {VOIVODESHIP_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}

export default async function AdminStadiumDetailsPage({
  params,
  searchParams,
}: {
  params: Params
  searchParams: SearchParams
}) {
  const { id } = await params
  const { mode, saved, error } = await searchParams

  const [stadium, cities, countries, namePeriods] = await Promise.all([
    getAdminStadiumDetails(id),
    getAdminCities(),
    getAdminCountriesOptions(),
    getStadiumNamePeriods(id),
  ])

  if (!stadium) {
    notFound()
  }

  const isEdit = mode === 'edit'
  const stadiumSummary = [stadium.name, stadium.city_name ? `(${stadium.city_name})` : null]
    .filter(Boolean)
    .join(' ')

  const fields = (
    <div className="mt-6 rounded-lg border border-neutral-800 bg-neutral-900/60 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-lg font-semibold text-neutral-100">{stadiumSummary || '—'}</p>
          {!isEdit && stadium.short_name ? <p className="mt-0.5 text-sm text-neutral-400">Krótka nazwa: {stadium.short_name}</p> : null}
        </div>
        <CountryFlag
          fifaCode={stadium.country_fifa_code}
          countryName={stadium.country_name ?? '—'}
          className="h-7 w-[42px]"
        />
      </div>

      {isEdit ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label htmlFor="name" className="text-sm font-medium text-neutral-300">
              Nazwa stadionu <span className="text-red-400">*</span>
            </label>
            <input
              id="name"
              name="name"
              type="text"
              required
              defaultValue={stadium.name ?? ''}
              className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 focus:border-neutral-500 focus:outline-none focus:ring-1 focus:ring-neutral-500"
            />
            <p className="text-xs text-neutral-500">Obecna nazwa, bez nazwy sponsora (Stadion Narodowy, nie PGE Narodowy). Dawne nazwy — sekcja „Dawne nazwy” pod formularzem.</p>
          </div>

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label htmlFor="short_name" className="text-sm font-medium text-neutral-300">
              Krótka nazwa (do {STADIUM_SHORT_NAME_MAX} znaków)
            </label>
            <input
              id="short_name"
              name="short_name"
              type="text"
              maxLength={STADIUM_SHORT_NAME_MAX}
              defaultValue={stadium.short_name ?? ''}
              className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 focus:border-neutral-500 focus:outline-none focus:ring-1 focus:ring-neutral-500"
            />
            <p className="text-xs text-neutral-500">
              Wymagana, gdy nazwa ma ponad {STADIUM_SHORT_NAME_MAX} znaków — tabele na telefonie, wykresy, filtry. Bez patrona
              i bez miasta, które stoi obok (Stadion Legii, Stadion Dyskobolii). Puste = pełna nazwa.
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <AdminSelectField
              name="stadium_city_id"
              label="Miasto stadionu"
              required
              selectedId={stadium.stadium_city_id}
              options={cities.map((c) => ({ id: c.id, label: formatCityWithFifa(c.city_name, c.current_country_fifa_code) }))}
              displayKey="label"
              addButtonLabel="+ Dodaj miasto"
              addDialogTitle="Nowe miasto"
              emptyResultsMessage="Brak wyników - możesz dodać nowe miasto poniżej."
              createAction={createCityInline}
              inlineForm={<CityInlineForm countries={countries} />}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-neutral-300">Kraj stadionu</label>
            <p className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-200">
              {stadium.country_name ?? '—'}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  )

  return (
    <DetailsPageContainer>
      <DetailsPageHeader
        title={stadium.name ?? '-'}
        backLabel="Powrót do listy stadionów"
        backHref="/admin/stadiums"
        editHref={`/admin/stadiums/${stadium.id}?mode=edit`}
        deleteAction={deleteStadium}
        deleteId={stadium.id}
      />

      <DetailsPageContent
        title={null}
        breadcrumb={null}
        saved={saved}
        error={error}
        isEdit={isEdit}
        editContent={
          <form action={updateStadium} className="space-y-4">
            <input type="hidden" name="id" value={stadium.id} />
            {fields}

            <div className="flex items-center justify-end gap-2 pt-2">
              <Link
                href={`/admin/stadiums/${stadium.id}`}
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
        viewContent={(
          <>
            {fields}
            <details open={namePeriods.length > 0} className="mt-4 overflow-hidden rounded-lg border border-neutral-800 group/names">
              <summary className="flex cursor-pointer list-none items-center justify-between bg-neutral-900 px-3 py-2 text-xs font-semibold uppercase tracking-widest text-neutral-500 marker:content-none">
                <span>Dawne nazwy</span>
                <GlossyDisclosureCircle rotateClassName="group-open/names:rotate-180" />
              </summary>

              <div className="space-y-4 p-3">
                <p className="text-xs leading-relaxed text-neutral-500">
                  Obecna nazwa to pole „Nazwa stadionu” ({stadium.name}). Tu wpisz wcześniejsze nazwy z okresami — przy meczach
                  z tych dni pokaże się dawna nazwa, a statystyki liczą się dla stadionu jako całości. Bez nazw sponsorskich.
                  Obie daty włącznie; puste „od” = od początku. Krótka nazwa — jak przy stadionie (wymagana przy nazwie ponad
                  {' '}{STADIUM_SHORT_NAME_MAX} znaków; pusta = pełna dawna nazwa). Uwaga — o obiekcie z tego okresu, np. „stary stadion,
                  rozebrany w 2003 r.” (okres może mieć obecną nazwę, gdy chodzi tylko o uwagę).
                </p>

                {namePeriods.length > 0 ? (
                  <ul className="flex flex-col gap-1.5">
                    {namePeriods.map((period) => (
                      <li key={period.id} className="flex items-center justify-between gap-3 rounded-md border border-neutral-800 bg-neutral-900/70 px-3 py-1.5">
                        <span className="text-sm text-neutral-200">
                          <span className="font-semibold">{period.name}</span>
                          {period.short_name ? <span className="ml-2 text-xs text-neutral-400">krótko: {period.short_name}</span> : null}
                          <span className="ml-2 font-mono text-xs text-neutral-400">
                            {period.valid_from ? formatDayDate(period.valid_from) : 'od początku'} – {formatDayDate(period.valid_to)}
                          </span>
                          {period.note ? <span className="ml-2 text-xs text-neutral-400">({period.note})</span> : null}
                        </span>
                        <form action={deleteStadiumNamePeriod}>
                          <input type="hidden" name="stadium_id" value={id} />
                          <input type="hidden" name="period_id" value={period.id} />
                          <ConfirmSubmitButton
                            type="submit"
                            confirmMessage={`Czy na pewno chcesz usunąć nazwę „${period.name}”?`}
                            className="rounded-md border border-neutral-700 bg-neutral-900 px-2.5 py-1 text-xs font-semibold text-neutral-200 hover:bg-neutral-800"
                          >
                            Usuń
                          </ConfirmSubmitButton>
                        </form>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-neutral-500">Brak — wszędzie obowiązuje obecna nazwa.</p>
                )}

                <form action={addStadiumNamePeriod} className="grid items-end gap-3 sm:grid-cols-[2fr_1.2fr_1fr_1fr]">
                  <input type="hidden" name="stadium_id" value={id} />
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="stadium_name_period_name" className="text-xs text-neutral-400">Dawna nazwa <span className="text-red-400">*</span></label>
                    <input id="stadium_name_period_name" name="name" type="text" required className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 focus:border-neutral-500 focus:outline-none" />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="stadium_name_period_short" className="text-xs text-neutral-400">Krótka (do {STADIUM_SHORT_NAME_MAX} znaków)</label>
                    <input id="stadium_name_period_short" name="short_name" type="text" maxLength={STADIUM_SHORT_NAME_MAX} className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 focus:border-neutral-500 focus:outline-none" />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="stadium_name_period_from" className="text-xs text-neutral-400">Od (puste = od początku)</label>
                    <input id="stadium_name_period_from" name="valid_from" type="date" className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 focus:border-neutral-500 focus:outline-none" />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="stadium_name_period_to" className="text-xs text-neutral-400">Do (ostatni dzień) <span className="text-red-400">*</span></label>
                    <input id="stadium_name_period_to" name="valid_to" type="date" required className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 focus:border-neutral-500 focus:outline-none" />
                  </div>
                  <div className="flex flex-col gap-1.5 sm:col-span-3">
                    <label htmlFor="stadium_name_period_note" className="text-xs text-neutral-400">Uwaga o obiekcie (opcjonalnie)</label>
                    <input id="stadium_name_period_note" name="note" type="text" placeholder="np. stary stadion, rozebrany w 2003 r." className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 focus:border-neutral-500 focus:outline-none placeholder:text-neutral-600" />
                  </div>
                  <button type="submit" className="rounded-md bg-neutral-100 px-3 py-2 text-xs font-semibold text-neutral-900 hover:bg-white">
                    Dodaj nazwę
                  </button>
                </form>
              </div>
            </details>
          </>
        )}
      />
    </DetailsPageContainer>
  )
}
