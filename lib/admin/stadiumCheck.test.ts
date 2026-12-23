import { describe, expect, it } from 'vitest'
import { buildStadiumCheck, type StadiumCheckMatch, type StadiumCheckStadium } from '@/lib/admin/stadiumCheck'

function stadium(overrides: Partial<StadiumCheckStadium> & Pick<StadiumCheckStadium, 'id' | 'name'>): StadiumCheckStadium {
  return { shortName: null, cityId: 'solna', cityName: 'Solna', periods: [], clubs: [], ...overrides }
}

function match(overrides: Partial<StadiumCheckMatch> & Pick<StadiumCheckMatch, 'id'>): StadiumCheckMatch {
  return { date: '2004-06-05', editorialStatus: 'VERIFIED', cityId: 'solna', cityName: 'Solna', stadiumId: 'rasunda', ...overrides }
}

const stadiums: StadiumCheckStadium[] = [
  stadium({ id: 'rasunda', name: 'Rasundastadion' }),
  stadium({
    id: 'lubin',
    name: 'Stadion 40-lecia Powrotu Ziem Zachodnich i Północnych do Macierzy',
    cityId: 'lubin',
    cityName: 'Lubin',
    periods: [{ id: 'p1', name: 'Stadion Republikański im. Tofiqa Bahramova', short_name: null, valid_from: null, valid_to: '1993-01-01', note: null }],
  }),
  stadium({ id: 'legia', name: 'Stadion Legii Warszawa im. Marszałka Józefa Piłsudskiego', shortName: 'Stadion Legii', cityId: 'waw', cityName: 'Warszawa' }),
  stadium({ id: 'allianz', name: 'Allianz Arena', cityId: 'muc', cityName: 'Monachium', clubs: ['Bayern Monachium'] }),
]

const matches: StadiumCheckMatch[] = [
  match({ id: 'ok' }),
  match({ id: 'sztokholm', date: '2003-09-10', cityId: 'sto', cityName: 'Sztokholm' }),
  match({ id: 'szkic', editorialStatus: 'PARTIAL', cityId: 'sto', cityName: 'Sztokholm' }),
  match({ id: 'lubin', stadiumId: 'lubin', cityId: 'lubin', cityName: 'Lubin' }),
  match({ id: 'legia', stadiumId: 'legia', cityId: 'waw', cityName: 'Warszawa' }),
  match({ id: 'bez', stadiumId: null, cityId: 'x', cityName: 'X' }),
]

describe('kontrola stadionów', () => {
  const rows = buildStadiumCheck(stadiums, matches)

  it('mecz w innym mieście niż stadion — bez szkiców PARTIAL i meczów bez stadionu', () => {
    expect(rows.filter((row) => row.list === 'city').map((row) => [row.matchId, row.detail])).toEqual([
      ['sztokholm', '2003-09-10: miasto meczu Sztokholm, stadion w mieście Solna'],
    ])
  })

  it('długa nazwa bez krótkiej — obecna i dawna; z krótką nie ma uwagi', () => {
    expect(rows.filter((row) => row.list === 'short').map((row) => [row.stadiumId, row.detail])).toEqual([
      ['lubin', 'obecna nazwa — 65 znaków'],
      ['lubin', 'dawna nazwa „Stadion Republikański im. Tofiqa Bahramova” — 42 znaki'],
    ])
  })

  it('stadion bez meczów — z klubem, dla którego jest domowy', () => {
    expect(rows.filter((row) => row.list === 'unused').map((row) => [row.stadiumId, row.detail])).toEqual([
      ['allianz', 'stadion domowy: Bayern Monachium'],
    ])
  })
})
