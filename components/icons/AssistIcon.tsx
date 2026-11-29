import type { SVGProps } from 'react'

// Asysta = but piłkarski (korki), w kolorze tekstu (jak ławka i zegar). Do 2026-11-29: „A” w białym kółku —
// w małym rozmiarze nieczytelne (białe kółko).
export default function AssistIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      {...props}
    >
      {/* Cholewka i nosek buta */}
      <path
        d="M3 15.6V9.4C3 7.5 4.1 6.4 5.9 6.4h3.4c.6 0 1.1.3 1.4.8l1.8 3 6.3 1.5c1.8.4 2.9 1.8 2.9 3.4v.5z"
        fill="currentColor"
      />
      {/* Podeszwa */}
      <path d="M3 16.5h18.7v.9c0 .5-.4.9-.9.9H3.9c-.5 0-.9-.4-.9-.9z" fill="currentColor" />
      {/* Korki */}
      <rect x="4.6" y="18.7" width="2.1" height="1.9" rx="0.5" fill="currentColor" />
      <rect x="9" y="18.7" width="2.1" height="1.9" rx="0.5" fill="currentColor" />
      <rect x="14.2" y="18.7" width="2.1" height="1.9" rx="0.5" fill="currentColor" />
      <rect x="18.4" y="18.7" width="2.1" height="1.9" rx="0.5" fill="currentColor" />
    </svg>
  )
}
