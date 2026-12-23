// The packages the bundle carries code of, as the build saw them: the package's manifest and bill of
// materials list them, and their notices go into the package's third-party notices.
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";

const LICENSE_FILES = ["LICENSE", "LICENSE.md", "LICENSE.txt"];
const NOTICE_FILES = ["THIRD_PARTY_NOTICES", "THIRD_PARTY_NOTICES.md"];

function manifestIn(dir) {
  const file = path.join(dir, "package.json");
  if (!existsSync(file)) return undefined;
  const { name, version, license } = JSON.parse(readFileSync(file, "utf8"));
  // A package.json without a name only sets the module type of its folder.
  return name && version ? { name, version, license: license ?? "", dir } : undefined;
}

function packageOf(id, known) {
  const dir = path.dirname(id.split("?")[0]);
  if (!known.has(dir)) {
    const parent = path.dirname(dir);
    known.set(dir, manifestIn(dir) ?? (parent === dir ? undefined : packageOf(dir, known)));
  }
  return known.get(dir);
}

// A module the bundle kept some code of; virtual modules have no file.
const shipped = (bundle) =>
  Object.values(bundle)
    .flatMap((file) => (file.type === "chunk" ? Object.entries(file.modules) : []))
    .filter(([id, module]) => path.isAbsolute(id) && module.renderedLength > 0)
    .map(([id]) => id);

function packagesIn(bundle, own) {
  const known = new Map();
  const found = new Map();
  for (const id of shipped(bundle)) {
    const owner = packageOf(id, known);
    if (owner && owner.dir !== own) found.set(`${owner.name}@${owner.version}`, owner);
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** A build plugin that writes the packages the bundle has code of to `out`, the project's own left out. */
export function bundlePackages(root, out) {
  const own = realpathSync(root);
  return {
    name: "bundle-packages",
    generateBundle(_, bundle) {
      mkdirSync(path.dirname(out), { recursive: true });
      writeFileSync(out, `${JSON.stringify(packagesIn(bundle, own), null, 2)}\n`);
    },
  };
}

const firstOf = (dir, names) =>
  names.map((name) => path.join(dir, name)).find((file) => existsSync(file));

function section(pkg) {
  const rule = "-".repeat(79);
  const texts = [LICENSE_FILES, NOTICE_FILES]
    .map((names) => firstOf(pkg.dir, names))
    .filter(Boolean)
    .map((file) => readFileSync(file, "utf8").trim());
  return [rule, `${pkg.name} ${pkg.version} (${pkg.license})`, rule, "", ...texts].join("\n");
}

/** The notices of the packages the bundle carries: each one's license and its own notices. */
export function noticesText(packages) {
  const head = [
    "Third-party notices for Deck Shelves",
    "====================================",
    "",
    "The plugin's bundle carries code of the packages below, each under its own license.",
  ];
  return `${[...head, ...packages.map((pkg) => `\n${section(pkg)}`)].join("\n")}\n`;
}
