import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The gallery project root is the workspace root, so it can import the recipe
// files straight out of the skill folder (recharts-skill/references/recipes).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    chunkSizeWarningLimit: 1500,
  },
});
