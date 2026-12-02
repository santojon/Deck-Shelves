#!/usr/bin/env node
// Copies the installed core's backend package, and the data library's it runs on, into
// src/backend/, where the repository keeps them so the package carries every Python file at its
// path in the tree. Run it again whenever the core's version changes; `package.py --backend` tells
// when they differ.
import { cpSync, rmSync } from "node:fs";
import { createRequire, findPackageJSON } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const CORE_BACKEND = "deck_shelves_backend";
export const DATA_BACKEND = "shelveslabs_data";
export const BACKEND_PACKAGES = [CORE_BACKEND, DATA_BACKEND];

export const withoutCaches = (source) => !source.includes("__pycache__");

// The data library is the core's dependency, found the way the core itself finds it.
function installed(root) {
  const core = createRequire(path.join(root, "package.json")).resolve("@deck-shelves/core/package.json");
  const data = findPackageJSON("@shelveslabs/data", core);
  return [
    [CORE_BACKEND, path.dirname(core)],
    [DATA_BACKEND, path.dirname(data)],
  ];
}

export function copyCoreBackend(root = ROOT) {
  for (const [name, from] of installed(root)) {
    const target = path.join(root, "src", "backend", name);
    rmSync(target, { recursive: true, force: true });
    cpSync(path.join(from, "backend", name), target, { recursive: true, filter: withoutCaches });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) copyCoreBackend();
