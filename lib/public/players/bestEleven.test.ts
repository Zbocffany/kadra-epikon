import { describe, expect, it } from 'vitest'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import type { PlayerPosition, PlayerRow, PublicPlayer } from '@/lib/public/players/players'
import { buildBestEleven, elevenCandidates } from '@/lib/public/players/bestEleven'

const match = (idx: number, date: string) => ({ idx, id: `m${idx}`, date }) as PublicMatch

type Appearance = { m: PublicMatch, pos: PlayerPosition, start?: boolean, minutes?: number, goals?: number, assists?: number }

const player = (lastName: string, apps: Appearance[]): PublicPlayer => ({
  id: lastName,
  first_name: 'Jan',
  last_name: lastName,
  nickname: null,
  rows: apps.map(({ m, pos, start = true, minutes = 90, goals = 0, assists = 0 }) => ({
    match: m,
    isPolandPlayer: true,
    isStarting: start,
    played: true,
    isCaptain: false,
    position: pos,
    minutes,
    goals,
    assists,
  }) as PlayerRow),
}) as PublicPlayer

// Wyjściowa jedenastka meczu w formacji d-m-a (nazwiska z prefiksem i numerem).
function lineup(m: PublicMatch, prefix: string, def: number, mid: number, att: number): PublicPlayer[] {
  const shape: PlayerPosition[] = ['GK', ...Array(def).fill('DEF'), ...Array(mid).fill('MID'), ...Array(att).fill('ATT')]
  return shape.map((pos, index) => player(`${prefix}${String(index).padStart(2, '0')}`, [{ m, pos }]))
}

const lastNames = (players: { player: PublicPlayer }[]) => players.map((entry) => entry.player.last_name)

describe('buildBestEleven', () => {
  it('formacja: najczęstsza w zestawie, przy remisie — z nowszym meczem; mecze spoza zestawu się nie liczą', () => {
    const [a, b, c, d] = [match(0, '2016-01-01'), match(1, '2017-01-01'), match(2, '2018-01-01'), match(3, '2019-01-01')]
    const players = [...lineup(a, 'a', 4, 4, 2), ...lineup(b, 'b', 3, 5, 2), ...lineup(c, 'c', 4, 4, 2), ...lineup(d, 'd', 3, 5, 2)]
    expect(buildBestEleven(players, new Set([0, 1, 2, 3])).formation).toMatchObject({ label: '3-5-2', matches: 2, total: 4 })
    expect(buildBestEleven(players, new Set([0, 1, 2])).formation).toMatchObject({ label: '4-4-2', matches: 2, total: 3 })
  })

  it('kolejność: występy, minuty, gole, asysty, nazwisko', () => {
    const [m1, m2] = [match(0, '2020-01-01'), match(1, '2020-02-01')]
    const players = [
      player('Zieliński', [{ m: m1, pos: 'MID' }, { m: m2, pos: 'MID' }]),
      player('Adamski', [{ m: m1, pos: 'MID', minutes: 90, goals: 1 }]),
      player('Borek', [{ m: m1, pos: 'MID', minutes: 90, goals: 1, assists: 1 }]),
      player('Cichy', [{ m: m1, pos: 'MID', minutes: 90, goals: 1, assists: 1 }]),
      player('Dudek', [{ m: m2, pos: 'MID', minutes: 91 }]),
    ]
    expect(lastNames(elevenCandidates(players, new Set([0, 1])))).toEqual(['Zieliński', 'Dudek', 'Borek', 'Cichy', 'Adamski'])
  })

  it('mecze zawodnika w zestawie — od najstarszego (kluby w szczegółach), bez meczów spoza zestawu', () => {
    const [m1, m2, m3] = [match(5, '2022-03-01'), match(2, '2021-06-01'), match(9, '2023-01-01')]
    const [entry] = elevenCandidates([player('Nowak', [{ m: m1, pos: 'DEF' }, { m: m3, pos: 'DEF' }, { m: m2, pos: 'DEF' }])], new Set([2, 5]))
    expect(entry.matches.map((m) => m.idx)).toEqual([2, 5])
    expect([entry.first.idx, entry.last.idx]).toEqual([2, 5])
  })

  it('pozycja: najczęstsza, przy remisie — z nowszego występu; pełna linia — zawodnik idzie do rezerwowych', () => {
    const matches = Array.from({ length: 4 }, (_, index) => match(index, `2021-0${index + 1}-01`))
    const base = matches.flatMap((m) => lineup(m, `x${m.idx}`, 4, 4, 2))
    // Z ławki (start: false) — wyjściowe jedenastki zostają 4-4-2.
    const twoWay = player('Dwustronny', [
      { m: matches[0], pos: 'DEF', start: false }, { m: matches[1], pos: 'DEF', start: false },
      { m: matches[2], pos: 'ATT', start: false }, { m: matches[3], pos: 'ATT', start: false },
    ])
    const strikers = ['Napastnik', 'Snajper', 'Strzelec'].map((name) => player(name, matches.slice(0, 3).map((m) => ({ m, pos: 'ATT' as const, start: false }))))
    const eleven = buildBestEleven([...base, twoWay, ...strikers], new Set([0, 1, 2, 3]))
    expect(eleven.formation?.label).toBe('4-4-2')
    // Dwustronny: 2 × obrońca, 2 × napastnik — nowszy występ jako napastnik; ma najwięcej występów (4), więc wchodzi.
    expect(lastNames(eleven.lines.ATT)).toEqual(['Dwustronny', 'Napastnik'])
    expect(lastNames(eleven.bench).slice(0, 2)).toEqual(['Snajper', 'Strzelec'])
    expect(eleven.bench).toHaveLength(5)
    expect(eleven.lines.GK).toHaveLength(1)
    expect(eleven.lines.DEF).toHaveLength(4)
    expect(eleven.lines.MID).toHaveLength(4)
    expect(eleven.matches).toBe(4)
  })

  it('brak meczów w zestawie — bez formacji i bez zawodników', () => {
    const players = lineup(match(0, '2000-01-01'), 'a', 4, 4, 2)
    const eleven = buildBestEleven(players, new Set([5]))
    expect(eleven.formation).toBeNull()
    expect(eleven.bench).toEqual([])
    expect(eleven.matches).toBe(0)
  })

  it('jedenastka rywala: zawodnicy i formacja drużyny przeciwnej, Polacy pominięci', () => {
    const m = match(0, '2001-01-01')
    const rivals = lineup(m, 'r', 3, 5, 2).map((p) => ({ ...p, rows: p.rows.map((row) => ({ ...row, isPolandPlayer: false })) }))
    const poles = lineup(m, 'p', 4, 4, 2)
    const eleven = buildBestEleven([...poles, ...rivals], new Set([0]), 5, undefined, 'rival')
    expect(eleven.formation).toMatchObject({ label: '3-5-2', matches: 1, total: 1 })
    expect(lastNames(eleven.lines.DEF).every((name) => name?.startsWith('r'))).toBe(true)
    expect(buildBestEleven([...poles, ...rivals], new Set([0])).formation?.label).toBe('4-4-2')
  })
})
