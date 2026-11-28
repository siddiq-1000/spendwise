import path from "node:path";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));
const apiProxy = process.env.VITE_API_PROXY ?? "http://127.0.0.1:8000";
const serviceWorkerBuildId = Date.now().toString(36);
const hashedAsset = /^assets\/.+-[A-Za-z0-9_-]{6,}\.(?:js|css|woff2?|ttf|otf)$/;

export default defineConfig({
  base: "/",
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "spendwise-pwa-cache-version",
      apply: "build",
      async writeBundle(options) {
        const outputDir = options.dir ?? path.resolve(projectRoot, "dist");
        const workerPath = path.resolve(outputDir, "sw.js");
        const manifestPath = path.resolve(outputDir, ".vite/manifest.json");
        const [source, manifestText] = await Promise.all([
          readFile(workerPath, "utf8"),
          readFile(manifestPath, "utf8"),
        ]);
        const manifest = JSON.parse(manifestText) as Record<string, { file?: string; css?: string[] }>;
        const assets = Object.values(manifest)
          .flatMap((entry) => [entry.file, ...(entry.css ?? [])])
          .filter((file): file is string => Boolean(file && hashedAsset.test(file)))
          .map((file) => `/${file}`);
        const versioned = source
          .replaceAll("__SPENDWISE_BUILD_ID__", serviceWorkerBuildId)
          .replace('["__SPENDWISE_PRECACHE_ASSETS__"]', JSON.stringify([...new Set(assets)]));
        await writeFile(workerPath, versioned);
      },
    },
  ],
  server: {
    proxy: {
      "/api": apiProxy,
      "/static": apiProxy,
    },
  },
  resolve: {
    alias: { "@": path.resolve(projectRoot, "src") },
  },
  build: {
    assetsDir: "assets",
    manifest: true,
    sourcemap: false,
  },
});
