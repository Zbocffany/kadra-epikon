type IconProps = { className?: string }

const base = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
}

export function BallIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <circle cx="12" cy="12" r="10.5" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.2" />
      <path d="M12 7.2l3.6 2.6-1.4 4.2H9.8L8.4 9.8z" fill="#0f172a" />
      <path d="M12 1.6v5.6M15.6 9.8l5.3-1.8M14.2 14l3.3 4.6M9.8 14l-3.3 4.6M8.4 9.8L3.1 8" stroke="#0f172a" strokeWidth="1.2" />
      <path d="M20.9 8l-1.4 4.9 2.1 1.3M17.5 18.6l-2.4 3.2M6.5 18.6l2.4 3.2M3.1 8l1.4 4.9-2.1 1.3M8 2.4l4-.8 4 .8" fill="none" stroke="#0f172a" strokeWidth="1.1" />
    </svg>
  )
}

export function PersonIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6z" />
    </svg>
  )
}

export function ShirtIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <path d="M8.5 3.5L3 6.5l2 4.5 2.5-1v10.5h9V10l2.5 1 2-4.5-5.5-3c-.6 1.6-1.9 2.5-3.5 2.5s-2.9-.9-3.5-2.5z" />
    </svg>
  )
}

export function GoalIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <path d="M2.5 19V5.5h19V19" />
      <path d="M2.5 9.5h19M2.5 14h19M7 5.5V19M11.5 5.5V19M16 5.5V19" strokeWidth="1" />
    </svg>
  )
}

export function PitchIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <rect x="2" y="5" width="20" height="14" rx="1" />
      <path d="M12 5v14" />
      <circle cx="12" cy="12" r="2.6" />
      <path d="M2 9h3v6H2M22 9h-3v6h3" />
    </svg>
  )
}

export function CalendarIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
      <path d="M7.5 14h2M11 14h2M14.5 14h2M7.5 17.5h2M11 17.5h2" strokeWidth="2" />
    </svg>
  )
}

export function ChevronDownIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base} strokeWidth={2.4}>
      <path d="M6 9.5l6 6 6-6" />
    </svg>
  )
}

export function CaretRightIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M8 5l9 7-9 7z" fill="currentColor" />
    </svg>
  )
}
