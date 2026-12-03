import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { importPersonName, parseKadraImport } from './parse'
import { buildEventRows, findByName, formResolver, type FilePlayerRef, type FormSquadRow } from './events'

const parsed = parseKadraImport(fs.readFileSync(new URL('./__fixtures__/1987-08-19_nrd.txt', import.meta.url), 'utf8'))
const players: FilePlayerRef[] = parsed.data!.players.map((p) => ({ line: p.line, team: p.team, eventName: importPersonName(p) }))
const teams = { polandSide: 'home' as const, polandTeamId: 'team-pl', rivalTeamId: 'team-gdr' }
const teamIds = { polska: 'team-pl', rywal: 'team-gdr' }

// Formularz po imporcie: każdy wiersz z kluczem importu; osoby założone z ramek mają nazwiska polskimi literami.
const formRows: FormSquadRow[] = parsed.data!.players
  .filter((p) => p.section !== 'withdrawn')
  .map((p) => ({
    side: p.team === 'Polska' ? 'home' : 'away',
    importKey: `line-${p.line}`,
    personId: `id-${p.lastName}`,
    label: `${p.firstName} ${p.lastName === 'Zötzsche' ? 'Zotzsche' : p.lastName}`,
    pending: false,
  }))

describe('findByName', () => {
  it('bez znaków diakrytycznych, podobna transkrypcja, brak', () => {
    const list = [{ label: 'Uwe Zotzsche' }, { label: 'Krzysztof Warzycha' }]
    expect(findByName('Uwe Zötzsche', list).item?.label).toBe('Uwe Zotzsche')
    expect(findByName('Krzysztof Warzicha', list).item?.label).toBe('Krzysztof Warzycha')
    expect(findByName('Jan Kowalski', list).problem).toBe('nie ma w składzie formularza')
  })
})

describe('buildEventRows + formResolver — NRD 1987', () => {
  it('wszystkie zdarzenia dopasowane przez klucze wierszy importu', () => {
    const { events, problems } = buildEventRows(parsed.data!.events, formResolver(players, formRows, teams), teamIds)
    expect(problems).toBe(0)
    const rows = events.map((e) => e.row)
    expect(rows[0]).toMatchObject({ minute: '21', eventType: 'PENALTY_GOAL', teamId: 'team-pl', primaryPersonId: 'id-Król', secondaryPersonId: '' })
    // zmiana: schodzący (Marciniak) jako pierwszy, wchodzący (Araszkiewicz) jako drugi
    expect(rows[1]).toMatchObject({ minute: '46', eventType: 'SUBSTITUTION', primaryPersonId: 'id-Marciniak', secondaryPersonId: 'id-Araszkiewicz' })
    expect(rows[3]).toMatchObject({ minute: '62', eventType: 'GOAL', primaryPersonId: 'id-Prusik', secondaryPersonId: '' })
    expect(rows[9]).toMatchObject({ minute: '?', eventType: 'YELLOW_CARD', teamId: 'team-gdr', primaryPersonId: 'id-Zötzsche' })
  })

  it('osoba wybrana ręcznie w wierszu importu: zdarzenie trafia do niej (klucz, nie nazwisko)', () => {
    const changed = formRows.map((r) => (r.label === 'Ulf Kirsten' ? { ...r, personId: 'id-inny', label: 'Ulf Kirsten (inny)' } : r))
    const { events } = buildEventRows(parsed.data!.events, formResolver(players, changed, teams), teamIds)
    expect(events.find((e) => e.line && e.type === 'żółta' && e.team === 'Rywal')?.row.primaryPersonId).toBe('id-inny')
  })

  it('osoba w ramce bez decyzji: zdarzenie do uzupełnienia', () => {
    const pending = formRows.map((r) => (r.label === 'Paweł Król' ? { ...r, personId: '', pending: true } : r))
    const { events, problems } = buildEventRows(parsed.data!.events, formResolver(players, pending, teams), teamIds)
    expect(problems).toBe(2)
    expect(events[0].player.problem).toBe('osoba w ramce składu czeka na wybór lub dodanie')
  })

  it('wiersze bez kluczy (skład zapisany wcześniej): dopasowanie po nazwie', () => {
    const saved = formRows.map((r) => ({ ...r, importKey: null }))
    expect(buildEventRows(parsed.data!.events, formResolver(players, saved, teams), teamIds).problems).toBe(0)
  })
})
