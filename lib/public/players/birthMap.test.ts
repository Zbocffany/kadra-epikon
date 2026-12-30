import { describe, expect, it } from 'vitest'
import { birthMapClasses, birthMapClassLabel, birthMapClassOf, birthMapRampStep, birthPlaceOf, buildBirthMap } from '@/lib/public/players/birthMap'
import type { PublicPlayer } from '@/lib/public/players/players'
import type { BirthCity } from '@/lib/public/venues/birthplaces'

function player(id: string, birth: { name?: string | null; current?: string | null; fifa?: string | null; currentFifa?: string | null } = {}): PublicPlayer {
  return {
    id,
    first_name: 'Jan',
    last_name: id,
    nickname: null,
    birth_country_name: birth.name ?? null,
    birth_country_fifa_code: birth.fifa ?? null,
    birth_country_current_name: birth.current ?? null,
    birth_country_current_fifa_code: birth.currentFifa ?? null,
  } as unknown as PublicPlayer
}

function city(name: string, voivodeship: string | null, country: [string, string] | null = null): BirthCity {
  return { id: name, name, voivodeship, countryName: country?.[0] ?? null, countryFifa: country?.[1] ?? null, lat: null, lon: null }
}

describe('birthPlaceOf', () => {
  it('przypisuje województwo, ówczesną Polskę, zagranicę i brak danych', () => {
    expect(birthPlaceOf(player('a', { name: 'Polska' }), city('Chorzów', 'Śląskie'))).toMatchObject({ kind: 'voivodeship', key: 'śląskie', name: 'Śląskie' })
    expect(birthPlaceOf(player('b', { name: 'Polska' }), city('Lwów', null, ['Ukraina', 'UKR']))).toMatchObject({ kind: 'former', key: 'former:Ukraina', name: 'Ukraina', fifa: 'UKR' })
    // Ten sam dzisiejszy kraj, ale urodzony już na Ukrainie — za granicą.
    expect(birthPlaceOf(player('u', { name: 'Ukraina' }), city('Kowel', null, ['Ukraina', 'UKR']))).toMatchObject({ kind: 'abroad', key: 'abroad:Ukraina' })
    expect(birthPlaceOf(player('c', { name: 'Francja' }), city('Troyes', null, ['Francja', 'FRA']))).toMatchObject({ kind: 'abroad', key: 'abroad:Francja' })
    // Bez miasta: dzisiejszy następca kraju urodzenia.
    expect(birthPlaceOf(player('d', { name: 'ZSRR', current: 'Rosja', currentFifa: 'RUS' }), null)).toMatchObject({ kind: 'abroad', name: 'Rosja', fifa: 'RUS' })
    // Miasto w Polsce bez wpisanego województwa (np. Jaworzno) i brak danych.
    expect(birthPlaceOf(player('e', { name: 'Polska' }), city('Jaworzno', null, ['Polska', 'POL']))).toMatchObject({ kind: 'unknown' })
    expect(birthPlaceOf(player('f'), null)).toMatchObject({ kind: 'unknown' })
  })
})

describe('buildBirthMap', () => {
  it('grupuje zawodników, liczy dorobek i zostawia puste województwa', () => {
    const cities = new Map<string, BirthCity>([
      ['a', city('Chorzów', 'Śląskie')],
      ['b', city('Katowice', 'Śląskie')],
      ['c', city('Lwów', null, ['Ukraina', 'UKR'])],
      ['e', city('Kowel', null, ['Ukraina', 'UKR'])],
    ])
    const map = buildBirthMap(
      [
        { player: player('a', { name: 'Polska' }), appearances: 10, goals: 2, stats: {} },
        { player: player('b', { name: 'Polska' }), appearances: 30, goals: 0, stats: {} },
        { player: player('c', { name: 'Polska' }), appearances: 5, goals: 1, stats: {} },
        { player: player('d'), appearances: 1, goals: 0, stats: {} },
        { player: player('e', { name: 'Ukraina' }), appearances: 3, goals: 0, stats: {} },
      ],
      cities,
      ['śląskie', 'opolskie'],
    )
    expect(map.total).toBe(5)
    expect(map.voivodeships.map((group) => [group.key, group.people.length, group.appearances, group.goals])).toEqual([
      ['śląskie', 2, 40, 2],
      ['opolskie', 0, 0, 0],
    ])
    // Kolejność w grupie: najwięcej występów.
    expect(map.voivodeships[0].people.map((person) => person.player.id)).toEqual(['b', 'a'])
    expect(map.former.map((group) => [group.key, group.people.length])).toEqual([['former:Ukraina', 1]])
    expect(map.abroad.map((group) => [group.key, group.people.length])).toEqual([['abroad:Ukraina', 1]])
    expect(map.unknown?.people.map((person) => person.player.id)).toEqual(['d'])
  })
})

describe('klasy koloru', () => {
  it('kwantyle przy wielu wartościach, pojedyncze wartości przy niewielu', () => {
    const values = [6, 10, 12, 17, 18, 19, 21, 22, 26, 27, 34, 47, 47, 51, 59, 72]
    const bounds = birthMapClasses(values)
    expect(bounds).toEqual([17, 21, 27, 47, 72])
    expect(birthMapClassOf(0, bounds)).toBe(0)
    expect(birthMapClassOf(18, bounds)).toBe(2)
    expect(birthMapClassOf(72, bounds)).toBe(5)
    expect(birthMapClassLabel(1, bounds)).toBe('1–17')
    expect(birthMapClassLabel(5, bounds)).toBe('48–72')
    expect(birthMapClasses([0, 1, 1, 3])).toEqual([1, 3])
    expect(birthMapClassLabel(2, [1, 3])).toBe('2–3')
    expect(birthMapRampStep(1, 2)).toBe(2)
    // Ułamki: „do …”, potem przedziały od poprzedniej granicy.
    const comma = (value: number) => value.toFixed(2).replace('.', ',')
    expect(birthMapClassLabel(1, [0.25, 0.4], comma, false)).toBe('do 0,25')
    expect(birthMapClassLabel(2, [0.25, 0.4], comma, false)).toBe('0,25–0,40')
    expect(birthMapRampStep(0, 2)).toBe(0)
  })
})

describe('województwa', () => {
  it('lekka lista nazw zgadza się ze ścieżkami mapy', async () => {
    const { VOIVODESHIP_KEYS } = await import('@/lib/public/maps/voivodeshipKeys')
    const { VOIVODESHIP_SHAPES } = await import('@/lib/public/maps/polandVoivodeships')
    expect([...VOIVODESHIP_KEYS].sort()).toEqual(VOIVODESHIP_SHAPES.map((shape) => shape.name).sort())
  })
})
