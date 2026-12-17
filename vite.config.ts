import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";
import { pageTemplate } from "./src/build/page-plugin.ts";

// CLOUDFLARE_ENV=<env> picks the wrangler.jsonc environment at build time (see npm run build:<site>).
export default defineConfig({
  plugins: [pageTemplate(), cloudflare()],
  build: { minify: false },
});
