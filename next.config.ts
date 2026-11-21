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
};

export default nextConfig;
