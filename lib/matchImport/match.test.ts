import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildImportPreview, indexPeople, matchCity, matchClub, matchPerson, type DbCity, type DbClub, type DbPerson, type ImportDb, type MatchContext } from './match'
import { parseKadraImport, type ImportPerson } from './parse'

const person = (over: Partial<DbPerson>): DbPerson => ({
  id: over.id ?? Math.random().toString(36).slice(2),
  firstName: null,
  lastName: null,
  nickname: null,
  birthDate: null,
  birthCityId: null,
  countryCodes: [],
  ...over,
})
const filePerson = (over: Partial<ImportPerson>): ImportPerson => ({
  line: 1,
  firstName: null,
  lastName: null,
  nickname: null,
  birthDate: null,
  birthYear: null,
  deathDate: null,
  birthPlace: null,
  birthPlaceCountry: null,
  link: null,
  notes: [],
  ...over,
})
const noCity = () => null

describe('matchPerson', () => {
  const db = indexPeople([
    person({ id: 'marcin', firstName: 'Marcin', lastName: 'Żewłakow', birthDate: '1976-04-22' }),
    person({ id: 'michal', firstName: 'Michał', lastName: 'Żewłakow', birthDate: '1976-04-22' }),
    person({ id: 'rijkaard', firstName: 'Frank', lastName: 'Rijkaard', birthDate: '1962-09-30' }),
    person({ id: 'dziekan', firstName: 'Dariusz', lastName: 'Dziekanowski', birthDate: '1962-09-30' }),
    person({ id: 'susic', firstName: 'Safet', lastName: 'Susić', birthDate: '1955-04-13' }),
    person({ id: 'urban', firstName: 'Jan', lastName: 'Urban', birthDate: '1962-05-04' }),
    person({ id: 'pancev', firstName: 'Darko', lastName: 'Pančev', birthDate: '1965-09-07' }),
  ])

  it('bracia o tej samej dacie i nazwisku: decyduje imię', () => {
    expect(matchPerson(filePerson({ firstName: 'Michał', lastName: 'Żewłakow', birthDate: '1976-04-22' }), db, noCity)).toMatchObject({ mark: 'found', personId: 'michal' })
  })

  it('ta sama data, zupełnie inne nazwisko: nie kandydat (Dziekanowski ≠ Rijkaard)', () => {
    expect(matchPerson(filePerson({ firstName: 'Dariusz', lastName: 'Dziekanowski', birthDate: '1962-09-30' }), db, noCity)).toMatchObject({ mark: 'found', personId: 'dziekan', candidates: [] })
  })

  it('inna pisownia znaków diakrytycznych: pewne, z notatką o pisowni w bazie', () => {
    const r = matchPerson(filePerson({ firstName: 'Safet', lastName: 'Sušić', birthDate: '1955-04-13' }), db, noCity)
    expect(r).toMatchObject({ mark: 'found', personId: 'susic', note: 'w bazie: Safet Susić' })
  })

  it('to samo nazwisko, inna data: do wyboru (np. literówka w dacie)', () => {
    const r = matchPerson(filePerson({ firstName: 'Jan', lastName: 'Urban', birthDate: '1962-05-14' }), db, noCity)
    expect(r.mark).toBe('choose')
    expect(r.candidates[0]).toMatchObject({ id: 'urban', reason: 'podobne imię i nazwisko, inna data (w bazie 04.05.1962)' })
  })

  it('inna transkrypcja, ta sama data: do wyboru (Panczew / Pančev)', () => {
    const r = matchPerson(filePerson({ firstName: 'Darko', lastName: 'Panczew', birthDate: '1965-09-07' }), db, noCity)
    expect(r.mark).toBe('choose')
    expect(r.candidates[0]).toMatchObject({ id: 'pancev', reason: 'ta sama data, inna pisownia nazwiska' })
  })

  it('brak w bazie: nowa osoba', () => {
    expect(matchPerson(filePerson({ firstName: 'Ulf', lastName: 'Kirsten', birthDate: '1965-12-04' }), db, noCity).mark).toBe('new')
  })
})

describe('matchCity', () => {
  const cities: DbCity[] = [
    { id: 'zav', name: 'Zavidovici', countryName: 'Bośnia i Hercegowina' },
    { id: 'dus', name: 'Duszniki (Wielkopolska)', countryName: 'Polska' },
    { id: 'fr1', name: 'Frankfurt', countryName: 'Niemcy' },
    { id: 'fr2', name: 'Frankfurt', countryName: 'Stany Zjednoczone' },
  ]
  it('bez znaków diakrytycznych i dopisku w nawiasie', () => {
    expect(matchCity('Zavidovići', 'Bośnia i Hercegowina', cities)).toMatchObject({ mark: 'found', cityId: 'zav', note: 'w bazie: Zavidovici' })
    expect(matchCity('Duszniki', 'Polska', cities)).toMatchObject({ mark: 'found', cityId: 'dus' })
  })
  it('ta sama nazwa w kilku krajach: decyduje kraj', () => {
    expect(matchCity('Frankfurt', 'Niemcy', cities)).toMatchObject({ mark: 'found', cityId: 'fr1' })
    expect(matchCity('Frankfurt', null, cities).mark).toBe('choose')
  })
  it('nowe miasto i brak danych', () => {
    expect(matchCity('Gnaschwitz', 'Niemcy', cities).mark).toBe('new')
    expect(matchCity(null, null, cities).mark).toBe('missing')
  })
})

describe('matchClub', () => {
  const cityNames: Record<string, string> = { bel: 'Belgrad', liz: 'Lizbona', lodz: 'Łódź', par: 'Paryż' }
  const cityName = (id: string | null) => (id ? cityNames[id] ?? null : null)
  const clubs: DbClub[] = [
    { id: 'partizan', name: 'Partizan Belgrad', cityId: 'bel', otherNames: [], teamId: null },
    { id: 'sporting', name: 'Sporting Lizbona', cityId: 'liz', otherNames: [], teamId: null },
    { id: 'widzew', name: 'Widzew', cityId: 'lodz', otherNames: [], teamId: null },
    { id: 'psg', name: 'PSG', cityId: 'par', otherNames: [], teamId: null },
    { id: 'parisfc', name: 'Paris FC', cityId: 'par', otherNames: [], teamId: null },
    { id: 'none', name: 'brak klubu', cityId: null, otherNames: [], teamId: null },
  ]
  const club = (name: string, city: string | null) => ({ line: 1, name, city, country: null, link: null, notes: [] })

  it('nazwa bez przedrostków i bez miasta: pewne (FK Partizan, Sporting CP, Widzew Łódź)', () => {
    expect(matchClub(club('FK Partizan', 'Belgrad'), clubs, cityName)).toMatchObject({ mark: 'found', clubId: 'partizan', note: 'w bazie: Partizan Belgrad' })
    expect(matchClub(club('Sporting CP', 'Lizbona'), clubs, cityName)).toMatchObject({ mark: 'found', clubId: 'sporting' })
    expect(matchClub(club('Widzew Łódź', 'Łódź'), clubs, cityName)).toMatchObject({ mark: 'found', clubId: 'widzew' })
  })
  it('zupełnie inna nazwa: kluby z tego samego miasta do wyboru (Paris Saint-Germain → PSG)', () => {
    const r = matchClub(club('Paris Saint-Germain', 'Paryż'), clubs, cityName)
    expect(r.mark).toBe('choose')
    expect(r.candidates.map((c) => c.id)).toEqual(expect.arrayContaining(['psg', 'parisfc']))
  })
  it('inne kluby z tego samego miasta to nie kandydaci: „+ nowe” z podpowiedzią', () => {
    const berlin: DbClub[] = [
      { id: 'union', name: 'Union Berlin', cityId: 'ber', otherNames: [], teamId: null },
      { id: 'hertha', name: 'Hertha Berlin', cityId: 'ber', otherNames: [], teamId: null },
    ]
    const r = matchClub(club('Dynamo Berlin', 'Berlin'), berlin, (id) => (id === 'ber' ? 'Berlin' : null))
    expect(r).toMatchObject({ mark: 'new', candidates: [], note: 'w tym mieście w bazie: Hertha Berlin, Union Berlin' })
  })
  it('„brak klubu” i nowy klub', () => {
    expect(matchClub(club('brak klubu', null), clubs, cityName)).toMatchObject({ mark: 'found', clubId: 'none' })
    expect(matchClub(club('Lokomotive Lipsk', 'Lipsk'), clubs, cityName).mark).toBe('new')
  })
})

describe('matchClub — skróty i identyfikator Wikidata (2026-12-04)', () => {
  const cityNames: Record<string, string> = { aux: 'Auxerre', mtp: 'Montpellier', mec: 'Mechelen', ein: 'Eindhoven', lodz: 'Łódź' }
  const cityName = (id: string | null) => (id ? cityNames[id] ?? null : null)
  const clubs: DbClub[] = [
    { id: 'aja', name: 'AJ Auxerre', cityId: 'aux', otherNames: [], teamId: 't-aja' },
    { id: 'mhsc', name: 'Montpellier HSC', cityId: 'mtp', otherNames: [], teamId: 't-mhsc' },
    { id: 'krc', name: 'KRC Mechelen', cityId: 'mec', otherNames: [], teamId: 't-krc' },
    { id: 'kv', name: 'KV Mechelen', cityId: 'mec', otherNames: [], teamId: 't-kv', wikidataId: 'Q1124541' },
    { id: 'fce', name: 'FC Eindhoven', cityId: 'ein', otherNames: [], teamId: 't-fce' },
    { id: 'lks', name: 'ŁKS Łódź', cityId: 'lodz', otherNames: [], teamId: 't-lks', wikidataId: 'Q345142' },
    { id: 'widzew', name: 'Widzew', cityId: 'lodz', otherNames: [], teamId: 't-widzew' },
  ]
  const club = (name: string, city: string | null) => ({ line: 1, name, city, country: null, link: null, notes: [] })
  const ids = (r: ReturnType<typeof matchClub>) => r.candidates.map((c) => c.id)

  it('nazwa bez skrótu klubu: „?” z właściwym klubem (Auxerre, Montpellier)', () => {
    expect(matchClub(club('Auxerre', 'Auxerre'), clubs, cityName)).toMatchObject({ mark: 'choose', candidates: [{ id: 'aja', reason: 'ta sama nazwa bez skrótu' }] })
    expect(matchClub(club('Montpellier', 'Montpellier'), clubs, cityName)).toMatchObject({ mark: 'choose', candidates: [{ id: 'mhsc' }] })
  })
  it('pełne słowo zamiast litery skrótu: Racing Mechelen → KRC Mechelen, nie KV Mechelen', () => {
    const r = matchClub(club('Racing Mechelen', 'Mechelen'), clubs, cityName)
    expect(r.mark).toBe('choose')
    expect(ids(r)).toEqual(['krc'])
  })
  it('sama nazwa miasta przy dwóch klubach z tego miasta: oba do wyboru', () => {
    expect(ids(matchClub(club('Mechelen', 'Mechelen'), clubs, cityName)).sort()).toEqual(['krc', 'kv'])
  })
  it('inny skrót to nie pewność: PSV Eindhoven najwyżej „?” przy FC Eindhoven', () => {
    expect(matchClub(club('PSV Eindhoven', 'Eindhoven'), clubs, cityName).mark).not.toBe('found')
  })
  it('identyfikator z linku: pewne nawet przy zupełnie innej nazwie', () => {
    const r = matchClub(club('Racing Malines', 'Malines'), clubs, cityName, { id: 'Q1124541', label: 'KV Mechelen', isClub: null })
    expect(r).toMatchObject({ mark: 'found', clubId: 'kv', clubTeamId: 't-kv', note: 'w bazie: KV Mechelen (ten sam identyfikator Wikidata)' })
  })
  it('link wskazuje inny klub niż nazwa: „?” z oboma', () => {
    const r = matchClub(club('Widzew Łódź', 'Łódź'), clubs, cityName, { id: 'Q345142', label: 'ŁKS Łódź', isClub: null })
    expect(r.mark).toBe('choose')
    expect(ids(r)).toEqual(['lks', 'widzew'])
    expect(r.note).toBe('link z pliku wskazuje inny klub niż nazwa — sprawdź')
  })
  it('klub pewny po nazwie z innym identyfikatorem w bazie: ostrzeżenie', () => {
    const r = matchClub(club('ŁKS Łódź', 'Łódź'), clubs, cityName, { id: 'Q13360190', label: 'ŁKS Łódź (plażowa)', isClub: false })
    expect(r.mark).toBe('found')
    expect(r.note).toContain('w bazie: Q345142 — sprawdź, czy to ten klub')
  })
  it('identyfikator spoza bazy przechodzi dalej (do zapisu przy „Wybierz” / „Dodaj klub”)', () => {
    const r = matchClub(club('Auxerre', 'Auxerre'), clubs, cityName, { id: 'Q201914', label: 'AJ Auxerre', isClub: true })
    expect(r).toMatchObject({ mark: 'choose', wikidata: { id: 'Q201914', isClub: true } })
  })
})

describe('buildImportPreview — mecz NRD 1987 na małej bazie', () => {
  const parsed = parseKadraImport(fs.readFileSync(new URL('./__fixtures__/1987-08-19_nrd.txt', import.meta.url), 'utf8'))
  const db: ImportDb = {
    people: [
      person({ id: 'wandzik', firstName: 'Józef', lastName: 'Wandzik', birthDate: '1963-08-13', birthCityId: 'tg', countryCodes: ['POL'] }),
      person({ id: 'stange', firstName: 'Bernd', lastName: 'Stange', birthDate: '1948-03-14', birthCityId: 'dg', countryCodes: ['GDR'] }),
      person({ id: 'urban', firstName: 'Jan', lastName: 'Urban', birthDate: '1962-05-14', birthCityId: 'jaw', countryCodes: ['POL'] }),
    ],
    cities: [
      { id: 'tg', name: 'Tarnowskie Góry', countryName: 'Polska' },
      { id: 'dg', name: 'Doberschau-Gaussig', countryName: 'Niemcy' },
      { id: 'jaw', name: 'Jaworzno', countryName: 'Polska' },
      { id: 'zab', name: 'Zabrze', countryName: 'Polska' },
      { id: 'lub', name: 'Lubin', countryName: 'Polska' },
    ],
    clubs: [
      { id: 'gornik', name: 'Górnik Zabrze', cityId: 'zab', otherNames: [], teamId: null },
      { id: 'osasuna', name: 'Osasuna', cityId: null, otherNames: [], teamId: null },
    ],
    stadiums: [{ id: 'arena', name: 'Zagłębie Arena', cityId: 'lub' }],
    appearances: [
      { personId: 'urban', date: '1987-04-01', clubId: 'gornik' },
      { personId: 'urban', date: '1990-03-28', clubId: 'osasuna' },
    ],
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
  const preview = parsed.data ? buildImportPreview(parsed.data, parsed.warnings, db, ctx) : null

  it('osoby: pewne, nowe; miejsce urodzenia inne niż w bazie (≠)', () => {
    const byName = (name: string) => [preview?.referee, ...(preview?.coaches ?? []), ...(preview?.players ?? [])].find((p) => p?.name === name)
    expect(byName('Józef Wandzik')).toMatchObject({ mark: 'found', personId: 'wandzik', birthPlace: { mark: 'found' } })
    expect(byName('Bernd Stange')).toMatchObject({ mark: 'found', birthPlace: { mark: 'different', dbValue: 'Doberschau-Gaussig (Niemcy)' } })
    expect(byName('Ulf Kirsten')).toMatchObject({ mark: 'new', personId: null })
    // klub: Górnik jak w poprzednim meczu — bez flagi
    expect(byName('Jan Urban')?.club).toMatchObject({ mark: 'found', clubId: 'gornik', differsFromNeighbours: false })
  })

  it('pola meczu: puste w bazie → uzupełni; stadionu nie ma w bazie', () => {
    const f = (label: string) => preview?.fields.find((x) => x.label === label)
    expect(f('Data')?.mark).toBe('found')
    expect(f('Godzina (czas polski)')).toMatchObject({ mark: 'new', fileValue: '17:00' })
    expect(f('Frekwencja')).toMatchObject({ mark: 'new', fileValue: '30000' })
    expect(f('Stadion')?.note).toContain('w tym mieście: Zagłębie Arena')
    expect(f('Miasto meczu')?.mark).toBe('found')
  })

  it('stadion po dawnej nazwie (103): plik z nazwą z dnia meczu trafia w stadion z okresem tej nazwy', () => {
    const withPeriods: ImportDb = {
      ...db,
      stadiums: [
        ...db.stadiums,
        { id: 'gos', name: 'Stadion GOS', cityId: 'lub', otherNames: ['Stadion 40-lecia Powrotu Ziem Zachodnich i Północnych do Macierzy'] },
      ],
    }
    const found = parsed.data ? buildImportPreview(parsed.data, parsed.warnings, withPeriods, ctx) : null
    expect(found?.fields.find((x) => x.label === 'Stadion')?.note).toContain('stadion jest w bazie: Stadion GOS')
    expect(found?.apply.stadiumId).toBe('gos')
    expect(found?.apply.newStadium).toBeNull()
  })

  it('liczniki i nowe miasta', () => {
    expect(preview?.counts.found).toBe(3)
    const newCities = preview?.newCities.map((c) => c.name) ?? []
    expect(newCities).toEqual(expect.arrayContaining(['Riesa', 'Jejsk', 'Lipsk']))
    // Stange jest w bazie (jego miejsce urodzenia to „≠”, nie nowe miasto); wycofanych pomijamy.
    expect(newCities).not.toContain('Gnaschwitz')
    expect(newCities).not.toContain('Walentynowo')
    expect(preview?.events).toEqual({ total: 10, polska: 6, rywal: 4 })
    // Zdarzenia i drużyny do formularza zdarzeń (Polska gospodarzem).
    expect(preview?.eventList).toHaveLength(10)
    expect(preview?.teams).toMatchObject({ polandSide: 'home', polandTeamId: 'team-pl', rivalTeamId: 'team-gdr' })
  })
})
