import { describe, expect, it } from 'vitest'
import {
  countryMatches,
  fetchWikidataInfo,
  normalizeWikidataId,
  parseWikiLink,
  resolveWikidataIds,
  wikidataMismatch,
  type FetchLike,
  type WikidataInfo,
} from './clubs'

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })

describe('parseWikiLink / normalizeWikidataId', () => {
  it('Wikipedia (także mobilna i z podkreśleniami), Wikidata, inne adresy', () => {
    expect(parseWikiLink('https://pl.wikipedia.org/wiki/%C5%81KS_%C5%81%C3%B3d%C5%BA_(pi%C5%82ka_no%C5%BCna)')).toEqual({ kind: 'wikipedia', lang: 'pl', title: 'ŁKS Łódź (piłka nożna)' })
    expect(parseWikiLink('https://en.m.wikipedia.org/wiki/K.R.C._Mechelen')).toEqual({ kind: 'wikipedia', lang: 'en', title: 'K.R.C. Mechelen' })
    expect(parseWikiLink('https://www.wikidata.org/wiki/Q345142')).toEqual({ kind: 'wikidata', id: 'Q345142' })
    expect(parseWikiLink('https://pl.wikipedia.org/wiki/…')).toBeNull()
    expect(parseWikiLink('https://www.transfermarkt.pl/aj-auxerre/startseite/verein/290')).toBeNull()
    expect(parseWikiLink('?')).toBeNull()
    expect(normalizeWikidataId(' q925935 ')).toBe('Q925935')
    expect(normalizeWikidataId('https://www.wikidata.org/wiki/Q925935')).toBe('Q925935')
    expect(normalizeWikidataId('925935')).toBeNull()
  })
})

describe('resolveWikidataIds', () => {
  it('jedno zapytanie na język; normalizacja tytułu i przekierowanie', async () => {
    const calls: string[] = []
    const fake: FetchLike = async (url) => {
      calls.push(url)
      const titles = new URL(url).searchParams.get('titles')
      if (url.startsWith('https://pl.')) {
        expect(titles).toBe('GKS Katowice (piłka nożna)|Auxerre')
        return json({ query: { pages: [{ title: 'GKS Katowice (piłka nożna)', pageprops: { wikibase_item: 'Q925935' } }, { title: 'Auxerre', pageprops: { wikibase_item: 'Q6440' } }] } })
      }
      return json({
        query: {
          normalized: [{ from: 'raufoss Fotball', to: 'Raufoss Fotball' }],
          redirects: [{ from: 'Raufoss Fotball', to: 'Raufoss IL' }],
          pages: [{ title: 'Raufoss IL', pageprops: { wikibase_item: 'Q630890' } }, { title: 'Brak takiego', missing: true }],
        },
      })
    }
    const result = await resolveWikidataIds(
      [
        'https://pl.wikipedia.org/wiki/GKS_Katowice_(pi%C5%82ka_no%C5%BCna)',
        'https://pl.wikipedia.org/wiki/Auxerre',
        'https://en.wikipedia.org/wiki/raufoss_Fotball',
        'https://en.wikipedia.org/wiki/Brak_takiego',
        'https://www.wikidata.org/wiki/Q196107',
      ],
      fake
    )
    expect(calls).toHaveLength(2)
    expect(Object.fromEntries(result)).toEqual({
      'https://pl.wikipedia.org/wiki/GKS_Katowice_(pi%C5%82ka_no%C5%BCna)': 'Q925935',
      'https://pl.wikipedia.org/wiki/Auxerre': 'Q6440',
      'https://en.wikipedia.org/wiki/raufoss_Fotball': 'Q630890',
      'https://www.wikidata.org/wiki/Q196107': 'Q196107',
    })
  })
})

describe('fetchWikidataInfo', () => {
  it('nazwy, kraj po polsku, czy klub; przekierowany identyfikator', async () => {
    const fake: FetchLike = async (url) => {
      const ids = new URL(url).searchParams.get('ids')
      if (ids === 'Q31') return json({ entities: { Q31: { id: 'Q31', labels: { pl: { value: 'Belgia' } } } } })
      return json({
        entities: {
          Q1095408: {
            id: 'Q1095408',
            labels: { en: { value: 'K.R.C. Mechelen' }, nl: { value: 'KRC Mechelen' } },
            aliases: { en: [{ value: 'Racing Mechelen' }] },
            sitelinks: { enwiki: { title: 'K.R.C. Mechelen' } },
            claims: { P31: [{ mainsnak: { datavalue: { value: { id: 'Q476028' } } } }], P17: [{ mainsnak: { datavalue: { value: { id: 'Q31' } } } }] },
          },
          Q1: { id: 'Q2', redirects: { from: 'Q1', to: 'Q2' }, labels: { pl: { value: 'Auxerre' } }, claims: { P31: [{ mainsnak: { datavalue: { value: { id: 'Q484170' } } } }] } },
          Q404: { id: 'Q404', missing: '' },
        },
      })
    }
    const info = await fetchWikidataInfo(['Q1095408', 'Q1', 'Q404', 'nie-id'], fake)
    expect(info.get('Q1095408')).toMatchObject({ label: 'K.R.C. Mechelen', countries: ['Belgia'], isClub: true })
    expect(info.get('Q1095408')?.names).toContain('Racing Mechelen')
    expect(info.get('Q1')).toMatchObject({ id: 'Q2', label: 'Auxerre', isClub: false })
    expect(info.has('Q404')).toBe(false)
  })
})

describe('wikidataMismatch', () => {
  const krc: WikidataInfo = { id: 'Q1095408', label: 'K.R.C. Mechelen', names: ['K.R.C. Mechelen', 'KRC Mechelen', 'Racing Mechelen'], countries: ['Belgia'], isClub: true }
  it('pasuje: nazwa z bazy albo z pliku, kraj zgodny', () => {
    expect(wikidataMismatch(krc, { names: ['KRC Mechelen'], country: 'Belgia' })).toBeNull()
    expect(wikidataMismatch(krc, { names: ['KV Mechelen', 'Racing Mechelen'], country: null })).toBeNull()
  })
  it('nie pasuje: inny klub z tego samego miasta, inny kraj, nie klub', () => {
    expect(wikidataMismatch(krc, { names: ['KV Mechelen'], country: 'Belgia' })).toContain('nazwa nie pasuje')
    expect(wikidataMismatch(krc, { names: ['KRC Mechelen'], country: 'Holandia' })).toContain('z kraju: Belgia')
    expect(wikidataMismatch({ ...krc, isClub: false }, { names: ['KRC Mechelen'], country: 'Belgia' })).toContain('to nie klub')
    const batumi: WikidataInfo = { id: 'Q1', label: 'Dinamo Batumi', names: ['Dinamo Batumi'], countries: ['Gruzja'], isClub: true }
    expect(wikidataMismatch(batumi, { names: ['Dinamo Tbilisi'], country: 'Gruzja' })).not.toBeNull()
  })
  it('kraje nazwane inaczej', () => {
    expect(countryMatches('Anglia', ['Wielka Brytania'])).toBe(true)
    expect(countryMatches('Chiny', ['Chińska Republika Ludowa'])).toBe(true)
    expect(countryMatches('Francja', ['Belgia'])).toBe(false)
  })
})
