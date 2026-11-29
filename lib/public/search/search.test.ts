import { describe, expect, it } from 'vitest'
import { decodeSearchIndex, searchEntries, type SearchIndexDataset } from '@/lib/public/search/search'

const dataset: SearchIndexDataset = {
  version: 1,
  countries: [['c-pl', 'Polska', 'POL'], ['c-nl', 'Holandia', 'NED'], ['c-de', 'Niemcy', 'GER']],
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
  cities: [['m-waw', 'Warszawa', 'POL']],
  stadiums: [['s-nar', 'Stadion Narodowy', 'Warszawa', 'POL']],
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

  it('grupy w stałej kolejności: osoby, kluby, kraje, miasta, stadiony', () => {
    expect(searchEntries(entries, 'warszawa').map((group) => group.kind)).toEqual(['club', 'city', 'stadium'])
    expect(searchEntries(entries, 'narodowy')[0].hits[0]).toMatchObject({ href: '/stadiums?q=Stadion%20Narodowy', detail: 'Warszawa' })
  })
})
