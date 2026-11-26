import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// Ten sam alias co w tsconfig.json ("@/*" → katalog główny), żeby testy mogły importować moduły jak aplikacja.
// Uwaga (Windows): testy uruchamiać ze ścieżki z wielką literą dysku (C:\…), inaczej Vitest ładuje moduły podwójnie.
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('.', import.meta.url)),
    },
  },
})
