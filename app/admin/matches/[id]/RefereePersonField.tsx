'use client'

import { useEffect, useState } from 'react'
import type { AdminMatchParticipantPersonOption } from '@/lib/db/matches'
import type { AdminPersonBirthCityOption } from '@/lib/db/people'
import type { AdminCountryOption } from '@/lib/db/cities'
import type { AdminFederation } from '@/lib/db/countries'
import PersonPickerField, { MATCH_PERSON_CREATED_EVENT, peopleSearchUrl } from './PersonPickerField'
import { MATCH_IMPORT_APPLY_EVENT, type ImportApplyPayload, type PendingPerson } from '@/lib/matchImport/apply'
import { ImportPendingPerson } from './ImportPending'

type RefereePersonFieldProps = {
  name: string
  /** Data meczu — kod kraju sędziego w wyszukiwarce osób (kraj w dniu meczu). */
  matchDate?: string
  value: string
  people: AdminMatchParticipantPersonOption[]
  placeholder: string
  cities: AdminPersonBirthCityOption[]
  countries: AdminCountryOption[]
  federations: AdminFederation[]
}

export default function RefereePersonField({
  name,
  value,
  people: initialPeople,
  placeholder,
  cities,
  countries,
  federations,
  matchDate,
}: RefereePersonFieldProps) {
  const [people, setPeople] = useState<AdminMatchParticipantPersonOption[]>(initialPeople)
  const [selectedPersonId, setSelectedPersonId] = useState(value)
  // Sędzia z importu pliku, którego nie ma w bazie albo jest kilku kandydatów (2026-12-03).
  const [pending, setPending] = useState<PendingPerson | null>(null)

  useEffect(() => {
    setPeople(initialPeople)
  }, [initialPeople])

  useEffect(() => {
    setSelectedPersonId(value)
  }, [value])

  function handlePeopleUpdate(newPerson: AdminMatchParticipantPersonOption) {
    setPeople((prev) => {
      if (prev.some((person) => person.id === newPerson.id)) {
        return prev
      }

      return [...prev, newPerson].sort((a, b) => a.label.localeCompare(b.label, 'pl'))
    })
  }

  useEffect(() => {
    function handlePersonCreated(event: Event) {
      const customEvent = event as CustomEvent<AdminMatchParticipantPersonOption>
      const createdPerson = customEvent.detail

      if (!createdPerson) return
      handlePeopleUpdate(createdPerson)
    }

    window.addEventListener(MATCH_PERSON_CREATED_EVENT, handlePersonCreated)
    return () => window.removeEventListener(MATCH_PERSON_CREATED_EVENT, handlePersonCreated)
  }, [])

  useEffect(() => {
    function handleImport(event: Event) {
      const slot = (event as CustomEvent<ImportApplyPayload>).detail?.referee
      if (!slot) return
      if (slot.option) handlePeopleUpdate(slot.option)
      setSelectedPersonId(slot.personId ?? '')
      setPending(slot.pending)
    }
    window.addEventListener(MATCH_IMPORT_APPLY_EVENT, handleImport)
    return () => window.removeEventListener(MATCH_IMPORT_APPLY_EVENT, handleImport)
  }, [])

  if (pending) {
    return (
      <ImportPendingPerson
        pending={pending}
        hiddenName={name}
        onResolve={(option) => {
          handlePeopleUpdate(option)
          setSelectedPersonId(option.id)
          setPending(null)
        }}
        onManual={() => setPending(null)}
        cities={cities}
        countries={countries}
        federations={federations}
      />
    )
  }

  return (
    <PersonPickerField
      name={name}
      value={selectedPersonId}
      people={people}
      searchUrl={peopleSearchUrl(matchDate)}
      placeholder={placeholder}
      onChange={setSelectedPersonId}
      onPeopleUpdate={handlePeopleUpdate}
      addButtonTitle="Dodaj nową osobę"
      cities={cities}
      countries={countries}
      federations={federations}
    />
  )
}