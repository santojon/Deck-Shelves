// What GitHub's answers say of the plugin's releases: the version, the release's page and its
// package with the package's digest. A draft, or a release whose tag is not a version, is skipped.
import { held, itemsOf, textOf } from "../client/values";
import { memberOf } from "../ports/shape";

export interface ReleaseAsset {
  readonly address: string;
  readonly name: string;
  /** `sha256:<hex>` as GitHub gives it; the download is refused without it. */
  readonly digest?: string;
}

export interface Release {
  readonly version: string;
  readonly page?: string;
  readonly asset?: ReleaseAsset;
}

interface Version {
  readonly core: readonly number[];
  readonly pre?: readonly string[];
}

const VERSION = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;
const NUMERIC = /^\d+$/;

function versionOf(text: string): Version | undefined {
  const found = VERSION.exec(text.trim());
  if (!found) return undefined;
  return { core: [1, 2, 3].map((at) => Number(found[at])), pre: found[4]?.split(".") };
}

// Numbers by value and below words, words in ASCII order.
function compareParts(x: string, y: string): number {
  const xNumber = NUMERIC.test(x);
  if (xNumber && NUMERIC.test(y)) return Math.sign(Number(x) - Number(y));
  if (xNumber !== NUMERIC.test(y)) return xNumber ? -1 : 1;
  return Number(x > y) - Number(x < y);
}

// A shorter list of parts ranks below a longer one that starts the same.
function comparePre(a: readonly string[], b: readonly string[]): number {
  const order = a.map((part, at) => (at < b.length ? compareParts(part, b[at]) : 0));
  return order.find((step) => step !== 0) ?? Math.sign(a.length - b.length);
}

// A version without a pre-release ranks above every one with it.
function compareRelease(a?: readonly string[], b?: readonly string[]): number {
  if (!a || !b) return Number(!a) - Number(!b);
  return comparePre(a, b);
}

/** Whether `candidate` is a version newer than `current`, by SemVer's precedence. */
export function isNewer(candidate: string, current: string): boolean {
  const [a, b] = [versionOf(candidate), versionOf(current)];
  if (!a || !b) return false;
  const core = a.core.map((part, at) => Math.sign(part - b.core[at])).find((step) => step !== 0);
  return (core ?? compareRelease(a.pre, b.pre)) > 0;
}

const zipNamed = (asset: unknown) =>
  textOf(memberOf(asset, "name"))?.toLowerCase().endsWith(".zip") === true &&
  textOf(memberOf(asset, "browser_download_url")) !== undefined;

// The release's first package: a .zip with an address.
function assetOf(release: unknown): ReleaseAsset | undefined {
  const asset = itemsOf(memberOf(release, "assets")).find(zipNamed);
  const address = textOf(memberOf(asset, "browser_download_url"));
  const name = textOf(memberOf(asset, "name"));
  if (!address || !name) return undefined;
  return held({ address, name, digest: textOf(memberOf(asset, "digest")) });
}

/** One release of GitHub's answer. */
export function releaseOf(value: unknown): Release | undefined {
  const version = textOf(memberOf(value, "tag_name"))?.replace(/^v/, "");
  if (memberOf(value, "draft") === true || !version || !versionOf(version)) return undefined;
  return held({ version, page: textOf(memberOf(value, "html_url")), asset: assetOf(value) });
}

const newer = (best: Release | undefined, next: Release | undefined) =>
  next && (!best || isNewer(next.version, best.version)) ? next : best;

/** The newest release of a list GitHub answered, pre-releases among them. */
export const newestOf = (list: unknown): Release | undefined =>
  itemsOf(list).map(releaseOf).reduce(newer, undefined);

/** A release as the plugin kept it, read back. */
export function keptRelease(value: unknown): Release | undefined {
  const version = textOf(memberOf(value, "version"));
  if (!version || !versionOf(version)) return undefined;
  const asset = memberOf(value, "asset");
  const address = textOf(memberOf(asset, "address"));
  const name = textOf(memberOf(asset, "name"));
  return held({
    version,
    page: textOf(memberOf(value, "page")),
    asset: address && name ? held({ address, name, digest: textOf(memberOf(asset, "digest")) }) : undefined,
  });
}
