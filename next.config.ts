import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Wyłączamy client-side router cache dla wszystkich segmentów.
  // Bez tego App Router trzyma w przeglądarce stary RSC payload nawet po
  // revalidateTag/revalidatePath – publiczne strony "starzeją się" do F5.
  // Cache po stronie serwera (unstable_cache + getPublicCacheKey) zostaje aktywny.
  // `static` musi wynosić co najmniej 30 s (wymóg Next) — dotyczy tylko segmentów statycznych;
  // publiczne strony z danymi są dynamiczne, więc dla nich obowiązuje `dynamic: 0`.
  experimental: {
    staleTimes: {
      dynamic: 0,
      static: 30,
    },
  },
  // Flagi (public/flags) zmieniają się rzadko: przeglądarka trzyma je rok i nie pyta o nie przy każdym wejściu
  // (domyślnie Vercel każe sprawdzać każdy plik z public przy każdym wyświetleniu strony).
  // Zmiana treści flag = nowy katalog (scripts/sync-flag-icons.mjs, lib/flags/fifaFlagMap.ts).
  async headers() {
    return [
      {
        source: '/flags/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
    ];
  },
};

export default nextConfig;
