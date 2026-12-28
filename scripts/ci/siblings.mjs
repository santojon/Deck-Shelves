#!/usr/bin/env node
// Clones and builds, beside the repository, every library package.json takes by `link:../<repo>`,
// and the ones those take in turn, from their `next` branch: the line these links are for. A
// folder already there, a clone or a link to one, is used as it is.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const BRANCH = "next";
const OWNERS = { steam: "open-gaming-tools", "game-criteria": "open-gaming-tools" };

const call = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: "inherit" });

export function linkedRepos(manifest) {
  const specs = Object.values({ ...manifest.dependencies, ...manifest.devDependencies });
  return specs.flatMap((spec) => /^link:\.\.\/([\w.-]+)$/.exec(spec)?.[1] ?? []);
}

function clone(repo, target) {
  const owner = OWNERS[repo] ?? "ShelvesLabs";
  const url = `https://github.com/${owner}/${repo}.git`;
  call("git", ["clone", "--depth=1", `--branch=${BRANCH}`, url, target]);
}

function prepare(dir) {
  const manifest = JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8"));
  for (const repo of linkedRepos(manifest)) {
    const target = path.resolve(dir, "..", repo);
    if (existsSync(target)) continue;
    clone(repo, target);
    prepare(target);
    call("pnpm", ["install", "--frozen-lockfile"], target);
    call("pnpm", ["run", "build"], target);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) prepare(ROOT);
