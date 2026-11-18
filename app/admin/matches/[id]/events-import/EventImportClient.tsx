'use client'

import Link from 'next/link'
import { useState } from 'react'
import type { AdminMatchEvent, AdminMatchParticipant } from '@/lib/db/matches'

type EventInput = Pick<AdminMatchEvent, 'event_type' | 'minute' | 'minute_extra' | 'team_id' | 'primary_person_id' | 'secondary_person_id' | 'notes'>
type Snapshot = { match: { id: string; home_team_id: string; away_team_id: string; final_score: string | null }; players: AdminMatchParticipant[]; events: AdminMatchEvent[] }
type Payload = { events: EventInput[]; confirmWithoutReplacement?: boolean }

function sameEvents(expected: EventInput[], stored: AdminMatchEvent[]) {
  const fields = ['event_type', 'minute', 'minute_extra', 'team_id', 'primary_person_id', 'secondary_person_id', 'notes'] as const
  const ordered = [...stored].sort((a, b) => (a.event_order ?? 0) - (b.event_order ?? 0))
  return expected.length === ordered.length && expected.every((event, i) => ordered[i].event_order === i + 1 && fields.every(field => event[field] === ordered[i][field]))
}

export default function EventImportClient({ matchId, title }: { matchId: string; title: string }) {
  const [text, setText] = useState('')
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [validated, setValidated] = useState<Payload | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('Wczytaj stan meczu, a następnie wklej przygotowaną listę.')
  const endpoint = `/api/admin/matches/${encodeURIComponent(matchId)}/events`

  async function readMatch() {
    const response = await fetch(endpoint, { cache: 'no-store' })
    const data = await response.json()
    if (!response.ok) throw new Error(data.error ?? `Błąd odczytu: ${response.status}`)
    if (data.match?.id !== matchId) throw new Error('Odczytano inny mecz.')
    setSnapshot(data)
    return data as Snapshot
  }

  async function run(action: 'read' | 'validate' | 'save') {
    setBusy(true)
    try {
      if (action === 'read') {
        setValidated(null)
        const data = await readMatch()
        setMessage(`Odczytano ${data.players.length} zawodników i ${data.events.length} zdarzeń.`)
        return
      }
      if (action === 'validate') {
        setValidated(null)
        const data = await readMatch()
        if (data.events.length) throw new Error('Mecz ma już zdarzenia. Import nie nadpisuje istniejących wpisów.')
        const input = JSON.parse(text)
        if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Oczekiwany obiekt JSON z polem events.')
        const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...input, dryRun: true }) })
        const result = await response.json()
        if (!response.ok || result.valid !== true) throw new Error(result.errors?.join('\n') ?? result.error ?? 'Walidacja nie powiodła się.')
        setValidated({ events: result.events, ...(input.confirmWithoutReplacement === true ? { confirmWithoutReplacement: true } : {}) })
        setMessage(`Próba poprawna: ${result.count} zdarzeń. Nie zapisano danych.`)
        return
      }
      if (!validated) throw new Error('Najpierw sprawdź aktualną listę bez zapisu.')
      const payload = validated
      // Any failure after this point requires another explicit read/validation, never an automatic POST retry.
      setValidated(null)
      const before = await readMatch()
      if (before.events.length) throw new Error('Zdarzenia już istnieją. Zapis zatrzymany.')
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, dryRun: false }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? result.errors?.join('\n') ?? `Błąd zapisu: ${response.status}`)
      const after = await readMatch()
      if (!sameEvents(payload.events, after.events)) throw new Error('Żądanie zapisu wykonane, ale odczyt różni się od listy. Nie ponawiaj importu; sprawdź zdarzenia.')
      setMessage(`Zapisano i zweryfikowano ${after.events.length} zdarzeń.${result.warning ? ` Ostrzeżenie: ${result.warning}` : ''}`)
    } catch (error) {
      setValidated(null)
      setMessage(`${error instanceof Error ? error.message : 'Nieznany błąd'} Nie ponawiaj zapisu bez sprawdzenia stanu meczu.`)
    } finally {
      setBusy(false)
    }
  }

  const label = (id: string | null) => snapshot?.players.find(p => p.person_id === id)?.person_name ?? id ?? '—'
  const preview = validated?.events ?? snapshot?.events ?? []
  const goalsFor = (teamId: string) => snapshot?.events.filter(event => event.team_id === teamId && ['GOAL', 'OWN_GOAL', 'PENALTY_GOAL'].includes(event.event_type)).length ?? 0
  return (
    <main className="mx-auto max-w-6xl space-y-5 p-6">
      <Link href={`/admin/matches/${matchId}?mode=edit`} className="underline">Wróć do meczu</Link>
      <h1 className="text-2xl font-semibold">Import zdarzeń meczu</h1>
      <p>{title}</p>
      <p>Import dotyczy wyłącznie zdarzeń i wymaga wcześniej dodanych składów. Istniejące zdarzenia blokują zapis. Podczas importu nie zapisuj meczu w innej karcie.</p>
      <button type="button" disabled={busy} onClick={() => void run('read')} className="rounded border px-4 py-2 disabled:opacity-40">Odczytaj stan meczu</button>
      {snapshot && <p>Zawodnicy: {snapshot.players.length}. Zapisane zdarzenia: {snapshot.events.length}. Gole ze zdarzeń (bez serii karnych): {goalsFor(snapshot.match.home_team_id)}:{goalsFor(snapshot.match.away_team_id)}.</p>}
      <label className="block space-y-2">Lista zdarzeń (JSON)
        <textarea aria-label="Lista zdarzeń (JSON)" rows={12} value={text} disabled={busy} onChange={event => { setText(event.target.value); setValidated(null) }} className="block w-full rounded border border-neutral-600 bg-neutral-950 p-3 font-mono text-sm text-neutral-100" />
      </label>
      <div className="flex gap-3">
        <button type="button" disabled={busy || !text.trim()} onClick={() => void run('validate')} className="rounded border px-4 py-2 disabled:opacity-40">Sprawdź bez zapisu</button>
        <button type="button" disabled={busy || !validated} onClick={() => void run('save')} className="rounded border border-emerald-600 px-4 py-2 disabled:opacity-40">Zapisz zatwierdzone zdarzenia</button>
      </div>
      <p role="status" className="whitespace-pre-wrap rounded border p-3">{busy ? 'Trwa operacja…' : message}</p>
      {preview.length > 0 && <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <caption className="text-left font-semibold">{validated ? 'Podgląd sprawdzonej listy' : 'Zdarzenia odczytane z bazy'}</caption>
        <thead><tr><th>Minuta</th><th>Typ</th><th>Drużyna</th><th>Osoba główna (przy zmianie: schodzący)</th><th>Druga osoba (przy zmianie: wchodzący)</th></tr></thead>
        <tbody>{preview.map((event, i) => <tr key={i} className="border-t"><td>{event.minute ?? '?'}{event.minute_extra !== null ? `+${event.minute_extra}` : ''}</td><td>{event.event_type}</td><td>{event.team_id === snapshot?.match.home_team_id ? 'Gospodarze' : 'Goście'}</td><td>{label(event.primary_person_id)}</td><td>{label(event.secondary_person_id)}</td></tr>)}</tbody>
      </table></div>}
    </main>
  )
}
