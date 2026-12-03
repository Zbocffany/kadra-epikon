'use client'

import { useState } from 'react'
import AdminSelectField from '@/components/admin/AdminSelectField'
import { createCountryInline } from '@/app/admin/countries/actions'
import { VOIVODESHIP_OPTIONS } from '@/lib/constants/voivodeships'
import type { AdminCountryOption } from '@/lib/db/cities'
import type { AdminFederation } from '@/lib/db/countries'
import CityPeriodsBuilder from './CityPeriodsBuilder'

type InlineCreatedOption = {
  id: string
  label?: string
}

type CityCountryHistoryFieldsProps = {
  scope: string
  countries: AdminCountryOption[]
  federations: AdminFederation[]
  onCountryOptionCreated?: (option: InlineCreatedOption) => void
  /** Import z pliku: kraj i województwo wpisane wstępnie. */
  initialCountryId?: string
  initialVoivodeship?: string
}

/**
 * Pola nowego miasta pod nazwą (inline-formularz `renderCreateCityInlineForm`): kraj, województwo
 * i historia przynależności. Osobny komponent kliencki, bo wybrany kraj trzeba trzymać w stanie —
 * zawęża gotowe historie w `CityPeriodsBuilder` do miast z tego kraju (2026-12-03), a
 * `renderCreateCityInlineForm` wywołuje też strona serwerowa (formularz klubu na stronie meczu).
 */
export default function CityCountryHistoryFields({
  scope,
  countries,
  federations,
  onCountryOptionCreated,
  initialCountryId = '',
  initialVoivodeship = '',
}: CityCountryHistoryFieldsProps) {
  const [countryId, setCountryId] = useState(initialCountryId)

  return (
    <>
      <AdminSelectField
        name="country_id"
        label="Kraj"
        required
        selectedId={initialCountryId || undefined}
        options={countries.map((country) => ({ id: country.id, label: country.name }))}
        displayKey="label"
        placeholder="Wpisz, aby filtrować kraje..."
        addButtonLabel="+ Dodaj kraj"
        addDialogTitle="Nowy kraj"
        emptyResultsMessage="Brak wyników - możesz dodać nowy kraj poniżej."
        createAction={createCountryInline}
        onSelectedIdChange={setCountryId}
        onOptionCreated={onCountryOptionCreated}
        inlineForm={(
          <div className="space-y-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${scope}_city_country_name`} className="text-xs text-neutral-400">
                Nazwa kraju
              </label>
              <input
                id={`${scope}_city_country_name`}
                name="name"
                type="text"
                required
                className="rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${scope}_city_country_fifa`} className="text-xs text-neutral-400">
                Kod FIFA
              </label>
              <input
                id={`${scope}_city_country_fifa`}
                name="fifa_code"
                type="text"
                maxLength={3}
                className="uppercase rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${scope}_city_country_federation`} className="text-xs text-neutral-400">
                Federacja
              </label>
              <select
                id={`${scope}_city_country_federation`}
                name="federation_id"
                className="rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
              >
                <option value="">— brak —</option>
                {federations.map((federation) => (
                  <option key={federation.id} value={federation.id}>
                    {federation.short_name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      />

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${scope}_city_voivodeship`} className="text-xs text-neutral-400">
          Województwo (tylko Polska)
        </label>
        <select
          id={`${scope}_city_voivodeship`}
          name="voivodeship"
          defaultValue={initialVoivodeship}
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

      <CityPeriodsBuilder
        scope={scope}
        countries={countries}
        federations={federations}
        currentCountryId={countryId}
        onCountryOptionCreated={onCountryOptionCreated}
      />
    </>
  )
}
