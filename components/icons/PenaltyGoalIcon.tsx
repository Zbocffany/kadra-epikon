import type { SVGProps } from 'react'

// Gol z rzutu karnego: piłka jak przy zwykłym golu + zielony znaczek „K” w rogu (2026-12-01; wcześniej siatka bramki —
// nie odróżniała się od ikon obronionego i spudłowanego karnego).
export default function PenaltyGoalIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      {...props}
    >
      <image href="/icons/goal.png" x="0" y="0" width="20" height="20" preserveAspectRatio="xMidYMid meet" />
      <circle cx="17.5" cy="17.5" r="6" fill="#15803d" stroke="#ffffff" strokeWidth="1.3" />
      <text
        x="17.5"
        y="20.4"
        textAnchor="middle"
        fontSize="8.5"
        fontWeight="800"
        fontFamily="Arial, Helvetica, sans-serif"
        fill="#ffffff"
      >
        K
      </text>
    </svg>
  )
}
