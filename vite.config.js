import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = dirname(fileURLToPath(import.meta.url));

/* duas páginas, o mesmo app: / = Breno · /benicio = Benício (v31) */
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(raiz, "index.html"),
        benicio: resolve(raiz, "benicio.html"),
      },
    },
  },
});
