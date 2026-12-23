'use client'

// Oś meczu (Mecze → Skład, rozwinięcie meczu; 2026-12-22, propozycja zaakceptowana przez użytkownika): gole i zmiany obu
// drużyn na osi minut — Polska nad osią, rywal pod nią; pasek osi — stan meczu z perspektywy Polski (prowadzi / remis /
// przegrywa), żeby było widać, przy jakim wyniku trener zmieniał i co zmienili zmiennicy. Gol zmiennika Polski — piłka ze
// strzałką ▲. Zmiany w tej samej minucie — jeden znaczek z liczbą. Zdarzenia bez minuty pomijamy; doliczony czas stoi
// tuż za końcem połowy (nie dalej niż minuta). Pasek bez stanu (szary), gdy przebieg niepewny (liczba goli w danych
// niezgodna z wynikiem albo gol bez minuty).

import type { ReactNode } from 'react'
import { GoalIcon, OwnGoalIcon, PenaltyGoalIcon } from '@/components/icons'
import { useKvDesktop } from '@/components/kadra-v2/KadraV2Presentation'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import type { FlowGoal, FlowSub, MatchFlow } from '@/lib/public/matches/results'
import type { Bench } from '@/lib/public/matches/squad'
import { formatGoalMinute } from '@/lib/public/matches/summary'
import { shortDisplayName } from '@/lib/public/people'
import { pluralPl } from '@/lib/public/format'

type Timed = { minute: number | null; extra: number }
type Marker = { key: string; pos: number; width: number; node: ReactNode; tooltip: string }
type Placed = Marker & { level: number }
type State = 'lead' | 'draw' | 'trail'

const LEVEL_PX = 20
const ICON_PX = 18
// Szerokość osi do układania znaczków (komputer: rozwinięcie do 56rem minus podpisy, telefon: ok. 390 px ekranu).
const PLOT_PX = { desktop: 760, phone: 280 }

const STATE_COLOR: Record<State, string> = { lead: 'var(--kv-chart-win)', draw: 'var(--kv-chart-draw)', trail: 'var(--kv-chart-loss)' }
const STATE_WORDS: Record<State, string> = { lead: 'Polska prowadziła', draw: 'remis', trail: 'Polska przegrywała' }
const LEGEND: ReadonlyArray<{ state: State; label: string }> = [
  { state: 'lead', label: 'Polska prowadzi' },
  { state: 'draw', label: 'Remis' },
  { state: 'trail', label: 'Polska przegrywa' },
]

function positionOf(event: Timed, length: number): number | null {
  if (event.minute === null) return null
  return Math.min(length, event.minute) + Math.min(event.extra, 9) * 0.1
}

// Znaczki jednego rzędu: kolejne poziomy, gdy nachodzą na siebie (od osi na zewnątrz).
function stack(markers: readonly Marker[], pxPerMinute: number): { placed: Placed[]; levels: number } {
  const ends: number[] = []
  const placed: Placed[] = []
  for (const marker of [...markers].sort((a, b) => a.pos - b.pos)) {
    const left = marker.pos * pxPerMinute - marker.width / 2
    let level = ends.findIndex((end) => left >= end + 2)
    if (level === -1) {
      level = ends.length
      ends.push(0)
    }
    ends[level] = left + marker.width
    placed.push({ ...marker, level })
  }
  return { placed, levels: ends.length }
}

function stateOf(diff: number): State {
  return diff > 0 ? 'lead' : diff < 0 ? 'trail' : 'draw'
}

export default function MatchTimeline({ flow, match, bench, rival }: { flow: MatchFlow; match: PublicMatch; bench: Bench; rival: { name: string; short: string } }) {
  const desktop = useKvDesktop()
  const length = flow.length > 0 ? flow.length : 90
  const domain = length + 1
  const pxPerMinute = (desktop ? PLOT_PX.desktop : PLOT_PX.phone) / domain
  const pct = (pos: number) => `${(pos / domain) * 100}%`
  const homeFirst = (own: number, other: number) => (match.polandSide === 2 ? `${other}:${own}` : `${own}:${other}`)
  const benchGoal = new Map(bench.goals.map((item) => [item.goal, item]))

  // Gole: Polska (także samobójcze rywala) nad osią, rywal pod osią.
  const goalMarker = (goal: FlowGoal, index: number): Marker | null => {
    const pos = positionOf(goal, length)
    if (pos === null) return null
    const sub = benchGoal.get(goal)
    const who = goal.scorer ? shortDisplayName(goal.scorer) : 'strzelec nieznany'
    const kind = goal.kind === 'penalty' ? ' z karnego' : goal.kind === 'own' ? ' samobójczy' : ''
    const assist = goal.assist ? `, asysta: ${shortDisplayName(goal.assist)}` : ''
    const after = sub
      ? ` · zmiennik (wszedł ${formatGoalMinute(sub.sub)}${sub.after === null ? '' : sub.after === 0 ? ', gol w minucie wejścia' : `, gol ${sub.after} min po wejściu`})`
      : ''
    const Icon = goal.kind === 'own' ? OwnGoalIcon : goal.kind === 'penalty' ? PenaltyGoalIcon : GoalIcon
    return {
      key: `g${index}`,
      pos,
      width: ICON_PX,
      tooltip: `${formatGoalMinute(goal)} — gol${kind}: ${who}${assist}${after}. Wynik ${homeFirst(goal.scoreFor, goal.scoreAgainst)}`,
      node: (
        <span className="relative inline-flex">
          <Icon className="h-4 w-4" />
          {sub ? <span className="absolute -right-1.5 -top-1.5 text-[9px] font-black leading-none text-[var(--kv-green-bright)]">▲</span> : null}
        </span>
      ),
    }
  }

  // Zmiany: w tej samej minucie — jeden znaczek z liczbą.
  const subMarkers = (subs: readonly FlowSub[], polish: boolean): Marker[] => {
    const groups = new Map<string, FlowSub[]>()
    for (const sub of subs) {
      if (sub.polish !== polish || sub.minute === null) continue
      const key = `${sub.minute}+${sub.extra}`
      groups.set(key, [...(groups.get(key) ?? []), sub])
    }
    return [...groups.entries()].map(([key, list]) => {
      const minute = formatGoalMinute(list[0])
      const tooltip = polish
        ? list.map((sub) => `${minute} ▲ ${sub.on ? shortDisplayName(sub.on) : 'nieznany'} za ▼ ${sub.off ? shortDisplayName(sub.off) : 'nieznany'}`).join('\n')
        : `${minute} — ${list.length} ${pluralPl(list.length, 'zmiana', 'zmiany', 'zmian')} rywala`
      return {
        key: `s${polish ? 'p' : 'r'}${key}`,
        pos: positionOf(list[0], length) ?? 0,
        width: list.length > 1 ? 22 : 14,
        tooltip,
        node: (
          <span className={`inline-flex items-baseline text-[12px] font-black leading-none ${polish ? 'text-[var(--kv-green-bright)]' : 'text-[var(--kv-text-subtle)]'}`}>
            ▲{list.length > 1 ? <span className="text-[10px] font-bold text-[var(--kv-text-muted)]">{list.length}</span> : null}
          </span>
        ),
      }
    })
  }

  const polandGoals = flow.goals.map((goal, index) => (goal.polish ? goalMarker(goal, index) : null)).filter((marker): marker is Marker => marker !== null)
  const rivalGoals = flow.goals.map((goal, index) => (goal.polish ? null : goalMarker(goal, index))).filter((marker): marker is Marker => marker !== null)
  const rows = {
    polandSubs: stack(subMarkers(flow.subs, true), pxPerMinute),
    polandGoals: stack(polandGoals, pxPerMinute),
    rivalGoals: stack(rivalGoals, pxPerMinute),
    rivalSubs: stack(subMarkers(flow.subs, false), pxPerMinute),
  }
  if (rows.polandSubs.placed.length + rows.polandGoals.placed.length + rows.rivalGoals.placed.length + rows.rivalSubs.placed.length === 0) return null

  // Stan meczu na pasku osi — od gola do gola.
  const known = flow.complete && flow.goals.every((goal) => goal.minute !== null)
  const segments: Array<{ from: number; to: number; state: State; tooltip: string }> = []
  if (known) {
    let from = 0
    let fromLabel = "0'"
    let state: State = 'draw'
    let score = homeFirst(0, 0)
    for (const goal of flow.goals) {
      const pos = positionOf(goal, length) ?? from
      if (pos > from) segments.push({ from, to: pos, state, tooltip: `${fromLabel}–${formatGoalMinute(goal)}: ${STATE_WORDS[state]} (${score})` })
      from = Math.max(from, pos)
      fromLabel = formatGoalMinute(goal)
      state = stateOf(goal.scoreFor - goal.scoreAgainst)
      score = homeFirst(goal.scoreFor, goal.scoreAgainst)
    }
    segments.push({ from, to: domain, state, tooltip: `${fromLabel}–koniec: ${STATE_WORDS[state]} (${score})` })
  }

  const ticks = [15, 30, 45, 60, 75, 90, 105, 120].filter((minute) => minute <= length)
  const row = (data: { placed: Placed[]; levels: number }, up: boolean) =>
    data.levels === 0 ? null : (
      <div className="relative" style={{ height: data.levels * LEVEL_PX }}>
        {data.placed.map((marker) => (
          <span
            key={marker.key}
            className="absolute flex h-5 -translate-x-1/2 items-center justify-center"
            style={{ left: pct(marker.pos), [up ? 'bottom' : 'top']: marker.level * LEVEL_PX }}
            data-tooltip={marker.tooltip}
          >
            {marker.node}
          </span>
        ))}
      </div>
    )
  const label = (text: string, short: string) => (
    <span className="truncate text-[12px] font-semibold text-[var(--kv-text-muted)]">
      <span className="md:hidden">{short}</span>
      <span className="max-md:hidden">{text}</span>
    </span>
  )
  const polandHeight = (rows.polandSubs.levels + rows.polandGoals.levels) * LEVEL_PX
  const rivalHeight = (rows.rivalSubs.levels + rows.rivalGoals.levels) * LEVEL_PX

  return (
    <div className="min-w-0 max-w-[56rem] pt-2.5">
      <div className="mb-1 text-[12px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">Oś meczu</div>
      <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-2 max-md:grid-cols-[2.5rem_minmax(0,1fr)]">
        <div className="flex flex-col justify-end pb-0.5" style={{ height: Math.max(polandHeight, LEVEL_PX) }}>{label('Polska', 'POL')}</div>
        <div className="relative mx-2.5 flex flex-col justify-end" style={{ height: Math.max(polandHeight, LEVEL_PX) }}>
          {row(rows.polandSubs, true)}
          {row(rows.polandGoals, true)}
        </div>
        <div />
        <div className="relative mx-2.5 my-1 h-2 rounded-full bg-[var(--kv-chip-border)]">
          {segments.map((segment, index) => (
            <span
              key={index}
              className="absolute -top-1.5 h-5"
              style={{ left: pct(segment.from), width: pct(segment.to - segment.from) }}
              data-tooltip={segment.tooltip}
            >
              <span
                className={`absolute inset-x-0 top-1.5 h-2 ${index === 0 ? 'rounded-l-full' : ''} ${index === segments.length - 1 ? 'rounded-r-full' : ''}`}
                style={{ backgroundColor: STATE_COLOR[segment.state] }}
              />
            </span>
          ))}
          {length >= 45 ? <span className="pointer-events-none absolute -top-1 h-4 w-px bg-[var(--kv-text-subtle)]" style={{ left: pct(45.5) }} /> : null}
          {length > 90 ? <span className="pointer-events-none absolute -top-1 h-4 w-px bg-[var(--kv-text-subtle)]" style={{ left: pct(90.5) }} /> : null}
        </div>
        <div className="flex flex-col justify-start pt-0.5" style={{ height: Math.max(rivalHeight, LEVEL_PX) }}>{label(rival.name, rival.short)}</div>
        <div className="relative mx-2.5" style={{ height: Math.max(rivalHeight, LEVEL_PX) }}>
          {row(rows.rivalGoals, false)}
          {row(rows.rivalSubs, false)}
        </div>
        <div />
        <div className="relative mx-2.5 h-4 text-[11px] tabular-nums text-[var(--kv-text-subtle)]">
          {ticks.map((minute) => (
            <span key={minute} className="absolute -translate-x-1/2" style={{ left: pct(minute) }}>
              {minute}&apos;
            </span>
          ))}
        </div>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[var(--kv-text-muted)]">
        {known
          ? LEGEND.map((item) => (
              <span key={item.state} className="inline-flex items-center gap-1.5">
                <span className="h-2 w-4 rounded-full" style={{ backgroundColor: STATE_COLOR[item.state] }} />
                {item.label}
              </span>
            ))
          : null}
        <span className="inline-flex items-center gap-1">
          <span className="text-[12px] font-black text-[var(--kv-green-bright)]">▲</span>
          zmiana
        </span>
        {bench.goals.length > 0 ? (
          <span className="inline-flex items-center gap-1">
            <span className="relative inline-flex">
              <GoalIcon className="h-3.5 w-3.5" />
              <span className="absolute -right-1.5 -top-1.5 text-[8px] font-black leading-none text-[var(--kv-green-bright)]">▲</span>
            </span>
            <span className="ml-1">gol zmiennika</span>
          </span>
        ) : null}
      </div>
    </div>
  )
}
