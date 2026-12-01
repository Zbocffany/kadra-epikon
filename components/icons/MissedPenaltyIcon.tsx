import type { SVGProps } from 'react'

// Karny spudłowany (obok, nad, słupek, poprzeczka): piłka + czerwony znaczek z białym „✕” w rogu (2026-12-01 — ta sama
// rodzina co gol z karnego „K” i karny obroniony; wcześniej siatka bramki, podobna do pozostałych ikon karnych).
export default function MissedPenaltyIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      {...props}
    >
      <image href="/icons/goal.png" x="0" y="0" width="20" height="20" preserveAspectRatio="xMidYMid meet" />
      <circle cx="17.5" cy="17.5" r="6" fill="#dc2626" stroke="#ffffff" strokeWidth="1.3" />
      <path d="M15.2 15.2 19.8 19.8M19.8 15.2 15.2 19.8" stroke="#ffffff" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}
