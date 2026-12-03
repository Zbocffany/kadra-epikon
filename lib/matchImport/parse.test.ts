import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { importPersonName, parseKadraImport } from './parse'

const fixture = (name: string) => fs.readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), 'utf8')

describe('parseKadraImport — prawdziwe pliki z ChatGPT', () => {
  it('Polska – Jugosławia 1990: bez błędów i ostrzeżeń, wszystkie sekcje', () => {
    const { data, errors, warnings } = parseKadraImport(fixture('1990-03-28_jugoslawia.txt'))
    expect(errors).toEqual([])
    expect(warnings).toEqual([])
    expect(data?.match).toMatchObject({
      home: 'Polska',
      away: 'Jugosławia',
      date: '1990-03-28',
      time: '20:15',
      score: [0, 0],
      attendance: 10000,
      captainPoland: 'Zbigniew Kaczmarek',
      captainRival: 'Zlatko Vujović',
      stadium: { name: 'Stadion Widzewa', city: 'Łódź', country: 'Polska' },
    })
    expect(data?.match.notes.frekwencja?.[0]).toContain('Trybuna Robotnicza')
    expect(data?.referee).toMatchObject({ firstName: 'László', lastName: 'Molnár', birthDate: '1949-06-28', birthPlace: 'Kalaznó', refereeCountry: 'Węgry' })
    expect(data?.coaches.map((c) => [c.team, c.lastName])).toEqual([
      ['Polska', 'Strejlau'],
      ['Rywal', 'Osim'],
    ])
    expect(data?.clubs).toHaveLength(18)
    const count = (team: string, section: string) => data?.players.filter((p) => p.team === team && p.section === section).length
    expect([count('Polska', 'starting'), count('Polska', 'bench'), count('Polska', 'withdrawn')]).toEqual([11, 4, 1])
    expect([count('Rywal', 'starting'), count('Rywal', 'bench')]).toEqual([11, 1])
    const urban = data?.players.find((p) => p.lastName === 'Urban')
    expect(urban).toMatchObject({ birthDate: '1962-05-14', birthPlace: 'Jaworzno', club: 'CA Osasuna', position: 'P' })
    // uwagi „#” przypisane do linii powyżej
    expect(data?.players.find((p) => p.lastName === 'Bako')?.notes).toEqual(['Wszedł w 46. minucie.'])
    expect(data?.events).toHaveLength(4)
    expect(data?.events[0]).toMatchObject({ minute: 46, team: 'Polska', type: 'zmiana', player: 'Jarosław Bako', other: 'Józef Wandzik' })
  })

  it('Polska – NRD 1987: karny, żółte kartki bez minuty, uwagi w [UWAGI]', () => {
    const { data, errors, warnings } = parseKadraImport(fixture('1987-08-19_nrd.txt'))
    expect(errors).toEqual([])
    expect(warnings).toEqual([])
    expect(data?.match.score).toEqual([2, 0])
    expect(data?.match.halfTime).toEqual([1, 0])
    expect(data?.events.filter((e) => e.minute === null).map((e) => e.type)).toEqual(['żółta', 'żółta', 'żółta'])
    expect(data?.events[0]).toMatchObject({ minute: 21, type: 'gol karny', player: 'Paweł Król', other: null })
    expect(data?.events.find((e) => e.type === 'gol')?.other).toBe('?')
    expect(data?.remarks.some((r) => r.startsWith('# Maciej | Szczęsny'))).toBe(true)
  })
})

describe('parseKadraImport — przykład z prompta (data śmierci, sekcja [MIASTA])', () => {
  const prompt = fs.readFileSync(new URL('../../scripts/import_matches/PROMPT_CHATGPT_KADRA_IMPORT.txt', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
  const example = prompt.split('=== POCZĄTEK PRZYKŁADU ===\n')[1].split('=== KONIEC PRZYKŁADU ===')[0]

  it('wczytuje się bez błędów (przykład jest skrócony — ostrzeżenia o sumach są dopuszczalne)', () => {
    const { data, errors } = parseKadraImport(example)
    expect(errors).toEqual([])
    expect(data?.coaches.find((c) => c.lastName === 'Boniek')).toMatchObject({ birthDate: '1956-03-03', deathDate: null, birthPlace: 'Bydgoszcz' })
    expect(data?.players.find((p) => p.lastName === 'Żurawski')).toMatchObject({ club: 'Wisła Kraków', position: 'N', birthPlace: 'Poznań' })
    expect(data?.cities.find((c) => c.name === 'Ostrowiec Świętokrzyski')).toMatchObject({ country: 'Polska', voivodeship: 'świętokrzyskie' })
    expect(data?.cities.find((c) => c.name === 'Vannes')?.voivodeship).toBeNull()
  })
})

describe('parseKadraImport — błędy i ostrzeżenia', () => {
  const base = fixture('1990-03-28_jugoslawia.txt')

  it('bez linii KONIEC: błąd (plik ucięty), brak danych', () => {
    const { data, errors } = parseKadraImport(base.replace(/\nKONIEC\s*$/, '\n'))
    expect(data).toBeNull()
    expect(errors[0].message).toContain('KONIEC')
  })

  it('zła liczba kolumn i zła data: błąd z numerem linii', () => {
    const broken = base
      .replace('Józef | Wandzik | - | 13.08.1963 | Tarnowskie Góry | Polska | Górnik Zabrze | B |', 'Józef | Wandzik | - | 13.08.1963 | Tarnowskie Góry | Polska | Górnik Zabrze |')
      .replace('Dariusz | Wdowczyk | - | 25.09.1962', 'Dariusz | Wdowczyk | - | 31.02.1962')
    const { data, errors } = parseKadraImport(broken)
    expect(data).toBeNull()
    expect(errors.map((e) => e.message)).toEqual(
      expect.arrayContaining([expect.stringContaining('8 kolumn zamiast 9'), expect.stringContaining('zła data „31.02.1962”')])
    )
    expect(errors.every((e) => typeof e.line === 'number')).toBe(true)
  })

  it('klub spoza [KLUBY]: błąd', () => {
    const { errors } = parseKadraImport(base.replace('| Celtic | O |', '| Celtic Glasgow | O |'))
    expect(errors.map((e) => e.message)).toContain('klubu „Celtic Glasgow” nie ma w sekcji [KLUBY]')
  })

  it('niezgodności w danych to ostrzeżenia: suma kontrolna, zmiana w 45. minucie, schodzący spoza boiska', () => {
    const changed = base
      .replace('46 | Polska | zmiana | Jarosław Bako | Józef Wandzik', '45 | Polska | zmiana | Jarosław Bako | Józef Wandzik')
      .replace('Zmiany: 3 | 1', 'Zmiany: 4 | 1')
      .replace('82 | Polska | zmiana | Robert Warzycha | Krzysztof Warzycha', '82 | Polska | zmiana | Robert Warzycha | Jan Kowalski')
    const { data, warnings } = parseKadraImport(changed)
    expect(data).not.toBeNull()
    const messages = warnings.map((w) => w.message)
    expect(messages).toEqual(
      expect.arrayContaining([
        expect.stringContaining('zmiana w 45. minucie'),
        expect.stringContaining('podsumowanie „zmiany”: w pliku 4:1, policzone 3:1'),
        expect.stringContaining('schodzący „Jan Kowalski” nie jest w tej chwili na boisku'),
      ])
    )
  })

  it('blok kodu (```text) i CRLF nie przeszkadzają', () => {
    const { errors } = parseKadraImport('```text\r\n' + base.replace(/\n/g, '\r\n') + '\r\n```')
    expect(errors).toEqual([])
  })

  it('nazwa w zdarzeniach: pseudonim albo imię i nazwisko', () => {
    expect(importPersonName({ firstName: 'Ricardo', lastName: 'Izecson dos Santos Leite', nickname: 'Kaká' })).toBe('Kaká')
    expect(importPersonName({ firstName: 'Jan', lastName: 'Urban', nickname: null })).toBe('Jan Urban')
  })
})
