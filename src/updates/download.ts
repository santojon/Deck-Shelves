// The download behind the updates page: the backend saves the release's package once its digest
// matches and its version is newer than the installed one. Without a digest nothing is fetched;
// without an update or a package, or when the download fails, the release's page opens instead.
import type { BackendPort, Logger } from "@deck-shelves/core";
import type { Translate } from "@deck-shelves/core/presentation";
import { textOf } from "../client/values";
import { memberOf } from "../ports/shape";
import type { UpdateAnswer } from "./check";

export type DownloadTell = "update" | "success" | "error";

export interface DownloadReach {
  readonly call: BackendPort["call"];
  /** Shows a toast of the plugin's update notices. */
  readonly tell: (kind: DownloadTell, body: string) => void;
  readonly texts: () => Translate;
  readonly browse: (address: string) => void;
  /** The releases' page, where an answer names no release of its own. */
  readonly releases: string;
  readonly log: Logger;
}

type Saved = { readonly path: string } | { readonly error: string };

async function save(reach: DownloadReach, answer: UpdateAnswer): Promise<Saved> {
  const asked = { url: answer.assetUrl, filename: answer.assetName, sha256: answer.assetDigest };
  const reply = await reach.call("download_release", asked).catch((error: unknown) => ({
    ok: false,
    error: String(error),
  }));
  const path = textOf(memberOf(reply, "path"));
  if (memberOf(reply, "ok") === true && path) return { path };
  return { error: textOf(memberOf(reply, "error")) ?? "unknown" };
}

// The release's own page, else the releases'. Only a page under the releases' opens: the answer
// comes from the network or from the renderer's storage, and a press opens it in the browser.
function pageOf(reach: DownloadReach, answer: UpdateAnswer | undefined): string {
  const page = answer?.releaseUrl;
  return page?.startsWith(`${reach.releases}/`) ? page : reach.releases;
}

function told(reach: DownloadReach, answer: UpdateAnswer, saved: Saved): void {
  const t = reach.texts();
  if ("path" in saved) {
    reach.tell("success", t("update_downloaded", { path: saved.path }));
    return;
  }
  reach.log.info("the update was not saved", { error: saved.error });
  // The backend answers a missing, unsupported or mismatched digest with a `digest_` error.
  const unverified = saved.error.startsWith("digest_");
  reach.tell("error", t(unverified ? "update_verify_failed" : "update_download_failed"));
  if (!unverified) reach.browse(pageOf(reach, answer));
}

async function offer(reach: DownloadReach, answer: UpdateAnswer | undefined): Promise<void> {
  if (!answer?.hasUpdate || !answer.assetUrl || !answer.assetName) {
    reach.browse(pageOf(reach, answer));
    return;
  }
  const t = reach.texts();
  // Fail closed: an update that cannot be checked against the release's digest is never fetched.
  if (!answer.assetDigest) {
    reach.tell("error", t("update_verify_failed"));
    return;
  }
  reach.tell("update", t("update_downloading", { version: answer.latestVersion ?? "" }));
  told(reach, answer, await save(reach, answer));
}

/** Runs the download for the last answer; a second press while one runs does nothing. */
export function updateDownload(reach: DownloadReach) {
  let running = false;
  return async (answer: UpdateAnswer | undefined): Promise<void> => {
    if (running) return;
    running = true;
    try {
      await offer(reach, answer);
    } finally {
      running = false;
    }
  };
}
