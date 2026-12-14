#!/usr/bin/env node
// Removes build output, the folders the package is laid out from and zips, on any OS.
import { rmSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

for (const dir of ["build", "dist", ".send", "py_modules", "defaults"]) {
  rmSync(resolve(root, dir), { recursive: true, force: true });
}
// The zips, and the manifest, bill of materials and sums the packager writes beside one.
const PACKAGED = /\.zip$|^deck-shelves-v.+\.(manifest\.json|cdx\.json|sha256)$/;
for (const entry of readdirSync(root)) {
  if (PACKAGED.test(entry)) rmSync(resolve(root, entry), { force: true });
}
