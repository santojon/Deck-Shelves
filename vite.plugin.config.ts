import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { bundlePackages } from "./scripts/build/bundle-packages.mjs";
import { qaFlags } from "./scripts/build/qa-flags.mjs";
import { variantCatalogs } from "./scripts/build/variant-catalogs.mjs";

export default defineConfig(({ mode }) => {
  const isProd = mode === "production";
  const qa = qaFlags(process.env, mode);
  return {
    plugins: [
      react({ jsxRuntime: "automatic" }),
      bundlePackages(import.meta.dirname, path.join(import.meta.dirname, "build", "bundle-packages.json")),
      variantCatalogs(),
    ],
    define: {
      "process.env.NODE_ENV": JSON.stringify(isProd ? "production" : "development"),
      __DEV__: JSON.stringify(!isProd),
      __QA__: JSON.stringify(qa),
      __QA_ON__: JSON.stringify(Object.keys(qa).length > 0),
    },
    resolve: {
      alias: [
        { find: /^react$/, replacement: "@shelveslabs/ui/host-react" },
        { find: /^react\/jsx-runtime$/, replacement: "@shelveslabs/ui/host-react/jsx-runtime" },
        { find: /^@host\/api$/, replacement: path.resolve(import.meta.dirname, "src/shims/host-api.ts") },
      ],
    },
    build: {
      target: "es2020",
      outDir: "dist",
      emptyOutDir: true,
      sourcemap: !isProd,
      minify: isProd ? "esbuild" : false,
      lib: {
        entry: path.resolve(import.meta.dirname, "src/index.tsx"),
      },
      rollupOptions: {
        // The QA harness runs nothing when it is loaded, so a build without flags drops all of it.
        treeshake: { moduleSideEffects: (id) => !id.includes(`${path.sep}src${path.sep}qa${path.sep}`) },
        output: [
          {
            // ES: what a plugin loader `import()`s. Real code-split chunks
            // (see manualChunks below) — a loader loads them as needed.
            format: "es",
            // Library builds keep whitespace by default; the plugin is the final consumer.
            minify: isProd ? true : undefined,
            entryFileNames: "index.js",
            chunkFileNames: "chunks/[name]-[hash].js",
            assetFileNames: "assets/[name]-[hash][extname]",
          },
        ],
      },
    },
  };
});

