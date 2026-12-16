import { describe, expect, it } from 'vitest'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import { indexPlayerFacts, matchKeepers, periodPeople, sharedRanks, topTies } from '@/lib/public/matches/periodPeople'
import type { PlayersDataset } from '@/lib/public/players/players'

// Mecz — tylko pola używane przez ludzi okresu. Polska gospodarzem; wynik „a:b” z perspektywy Polski.
const match = (id: string, date: string, coach: string | null, score = '1:0') => {
  const [home, away] = score.split(':').map(Number)
  return { id, date, polandCoach: coach, polandSide: 1, finalScore: score, homeGoals: home, awayGoals: away, status: 'FINISHED', resultType: 'REGULAR' } as unknown as PublicMatch
}

// Osoba: [id, imię, nazwisko, pseudonim, urodzony, zmarły, kraj ur., dziś, reprezentowane, prowadzone, role, kontekst].
const person = (id: string, first: string, last: string) => [id, first, last, null, null, null, null, null, [], [], 1, 1]

// Flagi: 4 zagrał, 8 Polska, pozycja << 5 (1 = bramkarz).
const PLAYED = 4 | 8
const KEEPER = PLAYED | (1 << 5)
const fact = (personIdx: number, matchIdx: number, flags: number, goals: number, minutes: number) =>
  [personIdx, matchIdx, 1, flags, goals, 0, 0, 0, minutes, 0]

const matches = [
  match('m1', '2024-03-21', 'Michał Probierz'),
  match('m2', '2024-06-16', 'Michał Probierz', '1:2'),
  match('m3', '2024-10-12', 'Michał Probierz, Jan Urban', '1:1'),
]
const dataset = {
  version: 1,
  countries: [],
  people: [person('a', 'Robert', 'Lewandowski'), person('b', 'Piotr', 'Zieliński'), person('c', 'Wojciech', 'Szczęsny'), person('d', 'Łukasz', 'Skorupski'), person('e', 'Adam', 'Buksa')],
  facts: [
    fact(0, 0, PLAYED, 1, 90), fact(0, 1, PLAYED, 0, 90), fact(0, 2, PLAYED, 1, 60),
    fact(1, 0, PLAYED, 1, 90), fact(1, 1, PLAYED, 1, 90), fact(1, 2, PLAYED, 0, 90),
    fact(2, 0, KEEPER, 0, 90), fact(2, 1, KEEPER, 0, 90),
    fact(3, 2, KEEPER, 0, 90),
    // Na ławce (bez flagi „zagrał”) — nie liczy się.
    fact(4, 0, 8, 0, 0),
  ],
} as unknown as PlayersDataset

describe('periodPeople', () => {
  const index = indexPlayerFacts(dataset, matches)
  const people = periodPeople(matches, index)

  it('występy: więcej meczów, przy remisie więcej minut', () => {
    expect(people.players.map((player) => [player.short, player.apps, player.minutes])).toEqual([
      ['P. Zieliński', 3, 270],
      ['R. Lewandowski', 3, 240],
      ['W. Szczęsny', 2, 180],
      ['Ł. Skorupski', 1, 90],
    ])
  })

  it('strzelcy: gole bez ławki, remis alfabetycznie i „+N”', () => {
    expect(people.scorers.map((player) => [player.name, player.goals])).toEqual([['Robert Lewandowski', 2], ['Piotr Zieliński', 2]])
    expect(topTies(people.scorers)).toBe(1)
  })

  it('bramkarze: mecze w bramce', () => {
    expect(people.keepers.map((player) => [player.name, player.keeper])).toEqual([['Wojciech Szczęsny', 2], ['Łukasz Skorupski', 1]])
  })

  it('trenerzy: chronologicznie, wspólnie prowadzący — każdy z pełnym meczem', () => {
    expect(people.coaches.map((coach) => [coach.surname, coach.matches, `${coach.wins}-${coach.draws}-${coach.losses}`])).toEqual([
      ['Probierz', 3, '1-1-1'],
      ['Urban', 1, '0-1-0'],
    ])
  })

  it('bez zbioru zawodników — sami trenerzy', () => {
    const coachesOnly = periodPeople(matches, null)
    expect(coachesOnly.players).toEqual([])
    expect(coachesOnly.coaches).toHaveLength(2)
  })
})

describe('sharedRanks', () => {
  it('miejsca ex aequo', () => {
    expect(sharedRanks([5, 3, 3, 1], (a, b) => a === b)).toEqual([1, 2, 2, 4])
  })
})

describe('matchKeepers', () => {
  // Mecz m1: Skorupski z ławki (30 min), Szczęsny w wyjściowym składzie (60 min); m2 — bez danych o składzie.
  const nick = [...person('f', 'Edson', 'Arantes'), null]
  nick[3] = 'Pelé'
  const keepers = {
    ...dataset,
    people: [...dataset.people, nick],
    facts: [
      fact(3, 0, KEEPER, 0, 30),
      fact(2, 0, KEEPER | 1, 0, 60),
      fact(0, 0, PLAYED | 1, 0, 90),
      fact(5, 2, KEEPER | 1, 0, 90),
    ],
  } as unknown as PlayersDataset
  const index = indexPlayerFacts(keepers, matches)

  it('najpierw wyjściowy skład, potem zmiennik; tylko bramkarze', () => {
    expect(matchKeepers(index, 'm1')).toEqual([
      { name: 'Wojciech Szczęsny', surname: 'Szczęsny', minutes: 60, starting: true },
      { name: 'Łukasz Skorupski', surname: 'Skorupski', minutes: 30, starting: false },
    ])
  })

  it('pseudonim zamiast nazwiska; brak składu — pusta lista', () => {
    expect(matchKeepers(index, 'm3').map((keeper) => keeper.surname)).toEqual(['Pelé'])
    expect(matchKeepers(index, 'm2')).toEqual([])
  })
})
