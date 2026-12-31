'use client'

import { useState, useTransition } from 'react'
import AdminSelectField from '@/components/admin/AdminSelectField'
import { createCityInline } from '@/app/admin/cities/actions'
import { createClubInline, linkClubToWikidata } from '@/app/admin/clubs/actions'
import type { AdminCountryOption } from '@/lib/db/cities'
import type { AdminFederation } from '@/lib/db/countries'
import type { AdminPersonBirthCityOption } from '@/lib/db/people'
import {
  MATCH_IMPORT_CLUB_CREATED_EVENT,
  type ImportPersonOption,
  type PendingClub,
  type PendingPerson,
} from '@/lib/matchImport/apply'
import { formatCityWithFifa } from '@/lib/utils/cityLabel'
import { voivodeshipFromText } from '@/lib/constants/voivodeships'
import { foldText } from '@/lib/matchImport/normalize'
import AddPersonModal from './AddPersonModal'
import { MATCH_PERSON_CREATED_EVENT } from './PersonPickerField'
import { renderCreateCityInlineForm } from '../inlineCreateForms'

/**
 * Import meczu z pliku — etap 2b/3 (2026-12-03): ramki w wierszach formularza dla osób i klubów,
 * których nie ma w bazie („+”) albo jest kilku kandydatów („?”). Kandydata wybiera się kliknięciem,
 * nową osobę / nowy klub zakłada się w oknie wypełnionym danymi z pliku. Ramka zostawia w formularzu
 * puste pole ukryte (`hiddenName`) — tablice równoległe składu (osoba / pozycja / klub) się nie rozjeżdżają.
 * Atrybut `data-import-pending` liczy MatchEditFormShell przed zapisem (ostrzeżenie o pustych miejscach).
 */

export type ClubCreatedDetail = { key: string; option: { id: string; label: string } }

const BOX = {
  choose: 'border-amber-600/70 bg-amber-950/30',
  new: 'border-sky-700/70 bg-sky-950/30',
}
const LINK_BUTTON = 'rounded border border-neutral-700 bg-neutral-900 px-1.5 py-0.5 text-[11px] font-semibold text-neutral-200 hover:bg-neutral-800'

export function ImportPendingPerson({
  pending,
  hiddenName,
  onResolve,
  onManual,
  cities,
  countries,
  federations,
  autoActivateYoungPlayer = false,
}: {
  pending: PendingPerson
  hiddenName?: string
  onResolve: (option: ImportPersonOption) => void
  onManual: () => void
  cities: AdminPersonBirthCityOption[]
  countries: AdminCountryOption[]
  federations: AdminFederation[]
  autoActivateYoungPlayer?: boolean
}) {
  const [modalOpen, setModalOpen] = useState(false)
  return (
    <div data-import-pending="person" className={`rounded-md border px-2 py-1.5 text-xs ${BOX[pending.mark]}`}>
      {hiddenName ? <input type="hidden" name={hiddenName} value="" /> : null}
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        <span className={pending.mark === 'choose' ? 'font-semibold text-amber-200' : 'font-semibold text-sky-300'}>
          {pending.mark === 'choose' ? '? do wyboru' : '+ do założenia'}
        </span>
        <span className="font-medium text-neutral-100">{pending.name}</span>
        <span className="text-neutral-400">
          {[pending.birth, pending.birthPlace].filter(Boolean).join(', ')}
        </span>
      </div>
      {pending.candidates.length ? (
        <ul className="mt-1 space-y-0.5">
          {pending.candidates.map((c) => (
            <li key={c.option.id} className="flex flex-wrap items-center gap-1.5">
              <button type="button" onClick={() => onResolve(c.option)} className={LINK_BUTTON}>
                Wybierz
              </button>
              <span className="text-neutral-200">{c.label}</span>
              <span className="text-neutral-500">— {c.reason}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mt-1 flex flex-wrap gap-1.5">
        <button type="button" onClick={() => setModalOpen(true)} className={LINK_BUTTON}>
          {pending.mark === 'choose' ? 'To nowa osoba — dodaj' : 'Dodaj osobę'}
        </button>
        <button type="button" onClick={onManual} className={LINK_BUTTON}>
          Wybierz ręcznie
        </button>
      </div>
      <AddPersonModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSuccess={(person) => {
          const option: ImportPersonOption = { ...person, birth_date: pending.prefill.birthDate || null }
          window.dispatchEvent(new CustomEvent(MATCH_PERSON_CREATED_EVENT, { detail: option }))
          onResolve(option)
        }}
        cities={cities}
        countries={countries}
        federations={federations}
        autoActivateYoungPlayer={autoActivateYoungPlayer}
        prefill={pending.prefill}
      />
    </div>
  )
}

function ImportClubModal({
  pending,
  onClose,
  cityOptions,
  countries,
  federations,
}: {
  pending: PendingClub
  onClose: () => void
  cityOptions: AdminPersonBirthCityOption[]
  countries: AdminCountryOption[]
  federations: AdminFederation[]
}) {
  // Propozycja polskimi literami (konwencja bazy); w ramce widać pisownię z pliku.
  const [name, setName] = useState(pending.proposedName)
  const [cityId, setCityId] = useState(pending.cityId ?? '')
  const [cities, setCities] = useState(cityOptions)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const newCityPrefill =
    !pending.cityId && pending.proposedCityName
      ? {
          name: pending.proposedCityName,
          countryId: countries.find((country) => foldText(country.name) === foldText(pending.countryName ?? ''))?.id ?? '',
          voivodeship: voivodeshipFromText(pending.cityVoivodeship),
          link: pending.cityLink,
        }
      : undefined

  function create() {
    // Przypomnienie o mieście klubu (z pliku), gdy nie zostało wybrane ani dodane.
    if (
      !cityId &&
      pending.cityName &&
      !window.confirm(`Nie wybrano miasta klubu (z pliku: ${pending.cityName}). Dodać klub bez miasta?`)
    ) {
      return
    }
    setError(null)
    startTransition(async () => {
      const formData = new FormData()
      formData.set('name', name)
      formData.set('club_city_id', cityId)
      // Identyfikator Wikidata z linku w pliku — serwer zapisze go przy nowym klubie, jeśli pasuje (nazwa, kraj).
      formData.set('wikidata_id', pending.wikidataId ?? '')
      formData.set('import_name', pending.name)
      const result = await createClubInline({ ok: false, version: 0 }, formData)
      if (!result.ok || !result.id) {
        setError(result.error ?? result.warning ?? 'Nie udało się dodać klubu.')
        return
      }
      const detail: ClubCreatedDetail = { key: pending.key, option: { id: result.id, label: result.label ?? name } }
      window.dispatchEvent(new CustomEvent(MATCH_IMPORT_CLUB_CREATED_EVENT, { detail }))
      onClose()
    })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="w-full max-w-md space-y-4 rounded-lg border border-neutral-700 bg-neutral-900 p-6 shadow-xl">
        <h2 className="text-lg font-semibold text-neutral-100">Dodaj nowy klub</h2>
        <div className="space-y-1 rounded-md border border-sky-800 bg-sky-950/40 p-3 text-xs text-sky-200">
          <p>Dane z pliku importu — sprawdź nazwę (w krótkiej formie, jak inne kluby w bazie) i miasto.</p>
          {pending.note ? <p className="font-semibold text-amber-200">Uwaga: {pending.note} — upewnij się, że to nie ten sam klub.</p> : null}
          {!pending.cityId && pending.cityName ? (
            <p className="font-semibold text-amber-200">
              Miasta „{pending.cityName}”{pending.countryName ? ` (${pending.countryName})` : ''} nie ma w bazie — kliknij w pole „Miasto klubu”
              i w nim okrągły „+” po prawej (Dodaj miasto): nazwa, kraj i województwo są już wpisane.
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="import_club_name" className="text-sm font-medium text-neutral-300">
            Nazwa klubu
          </label>
          <input
            id="import_club_name"
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
          />
        </div>
        <AdminSelectField
          name="import_club_city_id"
          label="Miasto klubu"
          required={false}
          emptyOptionLabel="— brak —"
          selectedId={cityId || null}
          options={cities.map((city) => ({ id: city.id, label: formatCityWithFifa(city.city_name, city.current_country_fifa_code) }))}
          displayKey="label"
          placeholder="Wpisz, aby filtrować miasta..."
          addButtonLabel="+ Dodaj miasto"
          addDialogTitle="Nowe miasto"
          emptyResultsMessage="Brak wyników - możesz dodać nowe miasto poniżej."
          createAction={createCityInline}
          onSelectedIdChange={setCityId}
          onOptionCreated={(option) => {
            setCities((prev) =>
              prev.some((city) => city.id === option.id)
                ? prev
                : [...prev, { id: option.id, city_name: option.label ?? '—', current_country_id: null, current_country_name: null, current_country_fifa_code: null }]
            )
          }}
          inlineForm={renderCreateCityInlineForm({ scope: 'import_club', countries, federations, prefill: newCityPrefill })}
        />
        {error ? <div className="rounded-md bg-red-900/30 p-3 text-sm text-red-300">{error}</div> : null}
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="flex-1 rounded-md border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-medium text-neutral-300 hover:bg-neutral-800 disabled:opacity-50"
          >
            Anuluj
          </button>
          <button
            type="button"
            onClick={create}
            disabled={isPending || !name.trim()}
            className="flex-1 rounded-md border border-neutral-600 bg-neutral-800 px-4 py-2 text-sm font-medium text-neutral-100 hover:bg-neutral-700 disabled:opacity-50"
          >
            {isPending ? 'Dodawanie...' : 'Dodaj klub'}
          </button>
        </div>
      </div>
    </div>
  )
}

export function ImportPendingClub({
  pending,
  hiddenName,
  onResolve,
  onManual,
  cityOptions,
  countries,
  federations,
}: {
  pending: PendingClub
  hiddenName?: string
  onResolve: (teamId: string, label: string) => void
  onManual: () => void
  cityOptions: AdminPersonBirthCityOption[]
  countries: AdminCountryOption[]
  federations: AdminFederation[]
}) {
  const [modalOpen, setModalOpen] = useState(false)
  // „Wybierz”: klub dostaje identyfikator Wikidata z linku w pliku (zapis od razu; przy kolejnym meczu dopasuje się
  // na pewno). Komunikat tylko, gdy coś się nie zgadza (inny identyfikator, duplikat, link do innego klubu).
  function choose(teamId: string, label: string) {
    onResolve(teamId, label)
    if (!pending.wikidataId) return
    linkClubToWikidata(teamId, pending.wikidataId, pending.name)
      .then((result) => {
        if (result.message) window.alert(result.message)
      })
      .catch(() => {})
  }
  return (
    <div data-import-pending="club" className={`rounded-md border px-2 py-1.5 text-xs ${BOX[pending.mark]}`}>
      {hiddenName ? <input type="hidden" name={hiddenName} value="" /> : null}
      <div className="flex flex-wrap items-center gap-x-1.5">
        <span className={pending.mark === 'choose' ? 'font-semibold text-amber-200' : 'font-semibold text-sky-300'}>
          {pending.mark === 'choose' ? '?' : '+'}
        </span>
        <span className="font-medium text-neutral-100">{pending.name}</span>
        {pending.wikidataId ? (
          <a
            href={`https://www.wikidata.org/wiki/${pending.wikidataId}`}
            target="_blank"
            rel="noreferrer"
            title="Klub z linku w pliku — w Wikidata"
            className="text-[11px] text-sky-300 underline-offset-2 hover:underline"
          >
            Wikidata
          </a>
        ) : null}
      </div>
      {pending.note ? <div className="text-[11px] text-neutral-500">{pending.note}</div> : null}
      {pending.candidates.map((c) => (
        <div key={c.teamId} className="mt-0.5 flex flex-wrap items-center gap-1">
          <button type="button" onClick={() => choose(c.teamId, c.label)} className={LINK_BUTTON}>
            Wybierz
          </button>
          <span className="text-neutral-200">{c.label}</span>
        </div>
      ))}
      <div className="mt-1 flex flex-wrap gap-1">
        <button type="button" onClick={() => setModalOpen(true)} className={LINK_BUTTON}>
          Dodaj klub
        </button>
        <button type="button" onClick={onManual} className={LINK_BUTTON}>
          Ręcznie
        </button>
      </div>
      {modalOpen ? (
        <ImportClubModal pending={pending} onClose={() => setModalOpen(false)} cityOptions={cityOptions} countries={countries} federations={federations} />
      ) : null}
    </div>
  )
}
