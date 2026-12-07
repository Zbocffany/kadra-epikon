import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildApplyPayload } from './apply'
import { buildImportPreview, type ImportDb, type MatchContext } from './match'
import { parseKadraImport } from './parse'

const parsed = parseKadraImport(fs.readFileSync(new URL('./__fixtures__/1987-08-19_nrd.txt', import.meta.url), 'utf8'))

const db: ImportDb = {
  people: [
    { id: 'wandzik', firstName: 'Józef', lastName: 'Wandzik', nickname: null, birthDate: '1963-08-13', birthCityId: 'tg', countryCodes: ['POL'] },
    { id: 'prusik', firstName: 'Waldemar', lastName: 'Prusik', nickname: null, birthDate: '1961-07-27', birthCityId: 'wro', countryCodes: ['POL'] },
  ],
  cities: [
    { id: 'tg', name: 'Tarnowskie Góry', countryName: 'Polska' },
    { id: 'wro', name: 'Wrocław', countryName: 'Polska' },
    { id: 'lipsk', name: 'Lipsk', countryName: 'Niemcy' },
    { id: 'lub', name: 'Lubin', countryName: 'Polska' },
  ],
  clubs: [
    { id: 'gornik', name: 'Górnik Zabrze', cityId: null, otherNames: [], teamId: 'team-gornik' },
    { id: 'slask', name: 'Śląsk Wrocław', cityId: 'wro', otherNames: [], teamId: 'team-slask' },
  ],
  stadiums: [],
  appearances: [],
}
const ctx: MatchContext = {
  matchDate: '1987-08-19',
  matchTime: null,
  attendance: null,
  stadiumId: null,
  cityId: 'lub',
  homeTeamName: 'Polska',
  awayTeamName: 'NRD',
  homeFifa: 'POL',
  competitionName: 'Towarzyski',
  finalScore: null,
  existingParticipants: 0,
  homeCountryId: 'pol',
  awayCountryId: 'gdr',
  homeTeamId: 'team-pl',
  awayTeamId: 'team-gdr',
}

describe('buildApplyPayload — data śmierci i województwo z nowego formatu', () => {
  // Plik NRD przerobiony na nowy format: kolumna „Data śm.” u Króla (FIKCYJNA data — tylko na potrzeby
  // testu) i sekcja [MIASTA] z województwem Zawadzkiego.
  const text = fs
    .readFileSync(new URL('./__fixtures__/1987-08-19_nrd.txt', import.meta.url), 'utf8')
    .replace('Paweł | Król | - | 10.10.1960 | Zawadzkie |', 'Paweł | Król | - | 10.10.1960 | 01.01.2099 | Zawadzkie |')
    .replace('[POLSKA – PIERWSZY SKŁAD]', '[MIASTA]\nZawadzkie | Polska | opolskie | -\n\n[POLSKA – PIERWSZY SKŁAD]')
  const p = parseKadraImport(text)

  it('prefill: data śmierci i województwo nowego miasta', () => {
    expect(p.errors).toEqual([])
    const { payload } = buildApplyPayload(buildImportPreview(p.data!, p.warnings, db, ctx))
    const krol = payload.home.players.find((s) => s.pending?.name === 'Paweł Król')
    expect(krol?.pending?.prefill).toMatchObject({ deathDate: '2099-01-01', birthCityName: 'Zawadzkie', birthCityVoivodeship: 'opolskie' })
  })
})

describe('buildApplyPayload — NRD 1987', () => {
  const preview = buildImportPreview(parsed.data!, parsed.warnings, db, ctx)
  const { payload, summary } = buildApplyPayload(preview)

  it('Polska u siebie: zawodnicy Polski w „home”, NRD w „away”; wycofani pominięci', () => {
    expect(payload.home.players).toHaveLength(14)
    expect(payload.away.players).toHaveLength(13)
    expect(payload.home.players.filter((p) => p.squadRole === 'STARTING')).toHaveLength(11)
    expect(summary.skipped).toBe(2)
  })

  it('osoba z bazy: id i etykieta; klub z bazy: drużyna klubowa', () => {
    const wandzik = payload.home.players.find((p) => p.personId === 'wandzik')
    expect(wandzik).toMatchObject({ option: { label: 'Józef Wandzik' }, clubTeamId: 'team-gornik', position: 'GOALKEEPER', pending: null })
  })

  it('nowa osoba: ramka z danymi z pliku do okna „Dodaj osobę”, reprezentowany kraj drużyny', () => {
    const kirsten = payload.away.players.find((p) => p.pending?.name === 'Ulf Kirsten')
    expect(kirsten?.personId).toBeNull()
    expect(kirsten?.pending).toMatchObject({
      mark: 'new',
      prefill: { firstName: 'Ulf', lastName: 'Kirsten', birthDate: '1965-12-04', birthCityName: 'Riesa', birthCityCountry: 'Niemcy', representedCountryId: 'gdr' },
    })
    // Lipsk jest w bazie — miasto urodzenia od razu wybrane
    expect(payload.away.players.find((p) => p.pending?.name === 'René Müller')?.pending?.prefill.birthCityId).toBe('lipsk')
  })

  it('nowy klub: wspólny klucz dla wszystkich zawodników tego klubu', () => {
    const dresden = payload.away.players.filter((p) => p.pendingClub?.name === 'Dynamo Drezno')
    expect(dresden.length).toBe(4)
    expect(new Set(dresden.map((p) => p.pendingClub?.key)).size).toBe(1)
    // w małej bazie testowej są tylko Górnik i Śląsk: 13 klubów z pliku − 2 = 11 do założenia
    expect(summary.pendingClubs).toBe(11)
  })

  it('propozycje do założenia tylko polskimi literami; w ramce pisownia z pliku', () => {
    const doschner = payload.away.players.find((p) => p.pending?.name === 'Matthias Döschner')
    expect(doschner?.pending?.prefill).toMatchObject({ firstName: 'Matthias', lastName: 'Doschner' })
    const thom = payload.away.players.find((p) => p.pending?.name === 'Andreas Thom')
    expect(thom?.pending?.prefill.birthCityName).toBe('Rudersdorf bei Berlin')
  })

  it('kapitan, trenerzy, sędzia, pola meczu', () => {
    const captain = payload.home.players.find((p) => p.key === payload.home.captainKey)
    expect(captain?.personId).toBe('prusik')
    expect(payload.away.captainKey).not.toBeNull()
    expect(payload.home.coaches[0].pending?.name).toBe('Wojciech Łazarek')
    // Trener — bez kraju drużyny (okno podpowie kraj urodzenia).
    expect(payload.home.coaches[0].pending?.prefill.representedCountryId).toBeNull()
    expect(payload.referee?.pending?.prefill.representedCountryId).toBeNull()
    expect(payload.match).toMatchObject({ matchTime: '17:00', attendance: 30000, stadiumId: null, newStadium: { name: expect.stringContaining('Stadion 40-lecia'), city: 'Lubin' } })
  })
})

describe('buildApplyPayload — identyfikator Wikidata z linku klubu (2026-12-04)', () => {
  const clubWikidata = new Map([
    ['https://pl.wikipedia.org/wiki/BFC_Dynamo', { id: 'Q154085', label: 'BFC Dynamo', isClub: true }],
    // link do artykułu, który nie jest klubem — identyfikator nie trafi do ramki
    ['https://pl.wikipedia.org/wiki/Dynamo_Drezno', { id: 'Q1731', label: 'Drezno', isClub: false }],
    // identyfikator klubu z bazy — pewne dopasowanie mimo innej nazwy
    ['https://pl.wikipedia.org/wiki/Lech_Pozna%C5%84', { id: 'Q49704', label: 'Lech Poznań', isClub: null }],
  ])
  const clubs = [...db.clubs, { id: 'lech', name: 'KKS Lech', cityId: null, otherNames: [], teamId: 'team-lech', wikidataId: 'Q49704' }]
  const preview = buildImportPreview(parsed.data!, parsed.warnings, { ...db, clubs, clubWikidata }, ctx)
  const { payload } = buildApplyPayload(preview)
  const slots = [...payload.home.players, ...payload.away.players]

  it('nowy klub ze sprawdzonym identyfikatorem: ramka go niesie (zapis przy „Wybierz” / „Dodaj klub”)', () => {
    expect(slots.find((s) => s.pendingClub?.name === 'Dynamo Berlin')?.pendingClub?.wikidataId).toBe('Q154085')
    expect(slots.find((s) => s.pendingClub?.name === 'Dynamo Drezno')?.pendingClub?.wikidataId).toBeNull()
  })
  it('klub z bazy po identyfikatorze: od razu w składzie', () => {
    expect(preview.clubs.find((c) => c.fileValue === 'Lech Poznań')).toMatchObject({ mark: 'found', clubTeamId: 'team-lech' })
  })
})
