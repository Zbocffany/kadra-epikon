import { describe, expect, it } from 'vitest'
import { decodeSearchIndex, searchEntries, searchGroupLimit, type SearchIndexDataset } from '@/lib/public/search/search'

const dataset: SearchIndexDataset = {
  version: 1,
  countries: [['c-pl', 'Polska', 'POL', 430], ['c-nl', 'Holandia', 'NED', 20], ['c-de', 'Niemcy', 'GER', 22], ['c-pf', 'Polinezja Francuska', 'TAH', 0]],
  people: [
    ['p-urban', 'Jan', 'Urban', null, 1962, ['POL'], 3, 21],
    ['p-jan', 'Jan', 'Tomaszewski', null, 1948, ['POL'], 1, 60],
    ['p-zico', 'Artur', 'Antunes Coimbra', 'Zico', 1953, [], 1, 2],
    ['p-ref', 'Pierluigi', 'Collina', null, 1960, ['ITA'], 4, 3],
  ],
  clubs: [
    ['k-legia', 'Legia Warszawa', 'CWKS Warszawa|WKS Warszawa', 'Warszawa', 'POL', 500],
    ['k-legia-w', 'Legia Wrocław', null, 'Wrocław', 'POL', 1],
  ],
  cities: [['m-waw', 'Warszawa', 'POL', 160], ['m-kra', 'Kraków', 'POL', 90], ['m-kru', 'Kragujevac', 'SRB', 1]],
  stadiums: [
    ['s-nar', 'Stadion Narodowy', 'Warszawa', 'POL', 60],
    ['s-ama', 'Stadion Amiki', 'Wronki', 'POL', 1],
    ['s-sla', 'Stadion Śląski', 'Chorzów', 'POL', 50],
    ['s-sp', 'Stadio Diego Armando Maradona', 'Neapol', 'ITA', 1, 'Stadio San Paolo'],
  ],
}

const entries = decodeSearchIndex(dataset)

describe('wyszukiwarka', () => {
  it('osoba: flaga, rok urodzenia i funkcje', () => {
    const [group] = searchEntries(entries, 'urban')
    expect(group.kind).toBe('person')
    expect(group.hits[0]).toMatchObject({
      label: 'Jan Urban',
      href: '/people/p-urban',
      year: 1962,
      roles: ['Piłkarz', 'Trener'],
      flags: [{ fifa: 'POL', name: 'Polska' }],
    })
  })

  it('słowa w dowolnej kolejności, bez polskich znaków, po początkach słów', () => {
    expect(searchEntries(entries, 'urban jan')[0].hits.map((hit) => hit.id)).toEqual(['p-urban'])
    expect(searchEntries(entries, 'jan')[0].hits.map((hit) => hit.id)).toEqual(['p-jan', 'p-urban'])
    expect(searchEntries(entries, 'legia wroc')[0].hits.map((hit) => hit.id)).toEqual(['k-legia-w'])
    expect(searchEntries(entries, 'ban')).toEqual([])
  })

  it('pseudonim i pełne nazwisko', () => {
    expect(searchEntries(entries, 'zico')[0].hits[0].label).toBe('Zico')
    expect(searchEntries(entries, 'coimbra')[0].hits[0].id).toBe('p-zico')
  })

  it('kluby po dawnej nazwie, z informacją, po której', () => {
    const clubs = searchEntries(entries, 'cwks').find((group) => group.kind === 'club')
    expect(clubs?.hits[0]).toMatchObject({ id: 'k-legia', matchedFormer: 'CWKS Warszawa' })
    expect(searchEntries(entries, 'legia').find((group) => group.kind === 'club')?.hits.map((hit) => [hit.id, hit.matchedFormer])).toEqual([
      ['k-legia', null],
      ['k-legia-w', null],
    ])
  })

  it('stadiony po dawnej nazwie (format 3, 103), po mieście — bez informacji o dawnej nazwie', () => {
    expect(searchEntries(entries, 'san paolo')[0].hits[0]).toMatchObject({ id: 's-sp', label: 'Stadio Diego Armando Maradona', matchedFormer: 'Stadio San Paolo' })
    expect(searchEntries(entries, 'neapol')[0].hits[0]).toMatchObject({ id: 's-sp', matchedFormer: null })
    expect(searchEntries(entries, 'maradona')[0].hits[0]).toMatchObject({ id: 's-sp', matchedFormer: null })
  })

  it('wszystkie dopasowania grupy, od najważniejszych (waga = mecze), potem alfabetycznie', () => {
    expect(searchEntries(entries, 'stadio')[0].hits.map((hit) => hit.id)).toEqual(['s-nar', 's-sla', 's-sp', 's-ama'])
    expect(searchEntries(entries, 'kra')[0].hits.map((hit) => hit.id)).toEqual(['m-kra', 'm-kru'])
    expect(searchEntries(entries, 'pol').find((group) => group.kind === 'country')?.hits.map((hit) => hit.id)).toEqual(['c-pl', 'c-pf'])
  })

  it('ile podpowiedzi widać od razu: jedna grupa 12, dwie po 7, więcej po 5', () => {
    expect([1, 2, 3, 5].map(searchGroupLimit)).toEqual([12, 7, 5, 5])
  })

  it('grupy w stałej kolejności: osoby, kluby, kraje, miasta, stadiony', () => {
    expect(searchEntries(entries, 'warszawa').map((group) => group.kind)).toEqual(['club', 'city', 'stadium'])
    expect(searchEntries(entries, 'narodowy')[0].hits[0]).toMatchObject({ href: '/stadiums?q=Stadion%20Narodowy', detail: 'Warszawa' })
  })
})
