import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { existsSync } from "node:fs";
import { componentTagger } from "lovable-tagger";
import { viteStaticCopy } from "vite-plugin-static-copy";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [
    react(),
    viteStaticCopy({
      targets: ["standard_fonts", "cmaps", "wasm", "iccs"]
        .filter(dir => existsSync(path.resolve(__dirname, "node_modules/pdfjs-dist", dir)))
        .map(dir => ({ src: "node_modules/pdfjs-dist/" + dir + "/*", dest: "lib/oz-pdf/" + dir })),
    }),
    mode === "development" && componentTagger(),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  define: {
    "process.env": {},
  },
}));
