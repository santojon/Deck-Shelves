// The backend the package carries: the edition's modules main.py reaches through its imports, by
// file name, and the core's backend package and the data library's kept beside them. A module
// nothing imports any more stays out of it.
//
//   node scripts/build/backend-modules.mjs <folder>   copy that backend into <folder>
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BACKEND_PACKAGES, withoutCaches } from "./core-backend.mjs";

const IMPORT = /^(?:from\s+([\w.]+)\s+import|import\s+([\w.]+))/gm;

const importsOf = (file) =>
  [...readFileSync(file, "utf8").matchAll(IMPORT)].map((m) => (m[1] ?? m[2]).split(".")[0]);

export function backendModules(root) {
  const folder = path.join(root, "src", "backend");
  const reached = new Set();
  const pending = importsOf(path.join(root, "main.py"));
  while (pending.length > 0) {
    const name = pending.pop();
    const file = path.join(folder, `${name}.py`);
    if (reached.has(name) || !existsSync(file)) continue;
    reached.add(name);
    pending.push(...importsOf(file));
  }
  return [...reached].sort().map((name) => `${name}.py`);
}

export function copyBackend(root, folder) {
  const from = path.join(root, "src", "backend");
  mkdirSync(folder, { recursive: true });
  for (const name of backendModules(root)) copyFileSync(path.join(from, name), path.join(folder, name));
  for (const name of BACKEND_PACKAGES)
    cpSync(path.join(from, name), path.join(folder, name), { recursive: true, filter: withoutCaches });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  copyBackend(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", ".."), process.argv[2]);
}
