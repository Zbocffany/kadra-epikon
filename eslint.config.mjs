import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Rozdział Admin / Public (patrz .github/copilot-instructions.md, sekcja 9).
// Pliki publicznej warstwy Kadra V2 nie mogą sięgać do panelu admina: komponentów, akcji, autoryzacji
// ani modułów danych admina (lib/db/* poza publicCache). Lista rośnie z każdą przebudowaną kartą —
// stare publiczne karty (jeszcze na kodzie admina) dopisujemy tu w trakcie ich przebudowy.
const PUBLIC_V2_FILES = [
  "lib/public/**",
  "lib/matches/**",
  "components/kadra-v2/**",
  "components/navigation/**",
  "components/matches/PublicMatches*.tsx",
  "components/people/PublicPlayers*.tsx",
  "components/people/PublicCoaches*.tsx",
  "components/people/PublicReferees*.tsx",
  "components/venues/**",
  "components/countries/**",
  "components/clubs/PublicClubsV2.tsx",
  "components/clubs/PublicClubsTable.tsx",
  "components/milestones/**",
  "app/clubs/page.tsx",
  "app/cities/page.tsx",
  "app/countries/page.tsx",
  "app/stadiums/page.tsx",
  "app/players/**",
  "app/coaches/**",
  "app/referees/**",
  "app/milestones/**",
  "app/streaks/**",
  "app/matches/page.tsx",
  "app/matches/layout.tsx",
  "app/api/public/**",
];

const ADMIN_BOUNDARY_MESSAGE =
  "Kod publiczny (Kadra V2) nie importuje kodu admina. Użyj warstwy lib/public (zbiory danych, filtry) albo neutralnych modułów lib/matches.";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: PUBLIC_V2_FILES,
    ignores: ["**/*.test.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/components/admin/*", "@/app/admin/*", "@/lib/actions/*", "@/lib/auth/*", "@/lib/types/admin"],
              message: ADMIN_BOUNDARY_MESSAGE,
            },
            {
              group: ["@/lib/db/*", "!@/lib/db/publicCache"],
              message: ADMIN_BOUNDARY_MESSAGE,
            },
          ],
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
