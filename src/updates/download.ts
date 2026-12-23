// The download behind the updates page: the backend asks GitHub for the version's release again and
// saves its package once the digest that answer gives matches and the version is newer. A failed download says why in a sentence of its own and opens
// nothing; the release's page opens only for a release with no package to save.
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

// No error means the backend gave no answer, and it may still be saving.
type Saved = { readonly path: string } | { readonly error?: string };

async function save(reach: DownloadReach, answer: UpdateAnswer): Promise<Saved> {
  const asked = { version: answer.latestVersion };
  const reply = await reach.call("download_release", asked).catch((error: unknown) => {
    reach.log.warn("the backend gave the download no answer", { error: String(error) });
  });
  const path = textOf(memberOf(reply, "path"));
  if (memberOf(reply, "ok") === true && path) return { path };
  return { error: textOf(memberOf(reply, "error")) };
}

// The sentence for each code the backend answers a download that saved nothing with; any other
// code gets the plain one.
const FAILURES = new Map([
  ["digest_missing", "update_verify_failed"],
  ["digest_unsupported", "update_verify_failed"],
  ["digest_invalid", "update_verify_failed"],
  ["digest_mismatch", "update_verify_failed"],
  ["no_package", "update_failed_address"],
  ["download redirected off the release hosts", "update_failed_address"],
  ["version_not_newer", "update_failed_version"],
  ["version_unknown", "update_failed_installed"],
  ["pre_release_off", "update_failed_pre_release"],
  // Another download is still on its way, and its file may land in Downloads.
  ["busy", "update_failed_unanswered"],
  ["no download folder", "update_failed_folder"],
  ["download exceeds the size cap", "update_failed_size"],
  ["timed-out", "update_failed_time"],
  ["offline", "update_failed_network"],
  ["network", "update_failed_network"],
  ["not_saved", "update_failed_disk"],
]);

const failureText = (error: string | undefined) =>
  error === undefined ? "update_failed_unanswered" : (FAILURES.get(error) ?? "update_failed");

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
  // A warning, so the code reaches the plugin's log on the device.
  reach.log.warn("the update was not saved", {
    error: saved.error,
    version: answer.latestVersion,
    current: answer.currentVersion,
  });
  reach.tell("error", t(failureText(saved.error)));
}

// Whether the answer has a newer release; without an answer or without one, the press says so.
function newerIn(reach: DownloadReach, answer: UpdateAnswer | undefined): answer is UpdateAnswer {
  if (answer?.hasUpdate) return true;
  if (answer) reach.tell("success", reach.texts()("update_latest"));
  else reach.tell("error", reach.texts()("update_no_answer"));
  return false;
}

async function offer(reach: DownloadReach, answer: UpdateAnswer | undefined): Promise<void> {
  if (!newerIn(reach, answer)) return;
  if (!answer.assetUrl || !answer.assetName) {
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

const offersPackage = (answer: UpdateAnswer | undefined) =>
  answer?.hasUpdate === true && answer.assetUrl !== null;

// The answer at hand, unless it offers nothing to download and a fresh one can be had: then the
// fresh one, none when the network gave no answer.
async function usable(
  answer: UpdateAnswer | undefined,
  fresh: (() => Promise<UpdateAnswer | undefined>) | undefined,
): Promise<UpdateAnswer | undefined> {
  if (offersPackage(answer) || !fresh) return answer;
  return fresh();
}

/** Runs the download for an answer, or says there is no newer version or no answer; a second
 *  press while one runs does nothing. `fresh` gives the answer to use when the one at hand
 *  offers nothing to download. */
export function updateDownload(reach: DownloadReach) {
  let running = false;
  return async (
    answer: UpdateAnswer | undefined,
    fresh?: () => Promise<UpdateAnswer | undefined>,
  ): Promise<void> => {
    if (running) return;
    running = true;
    try {
      await offer(reach, await usable(answer, fresh));
    } finally {
      running = false;
    }
  };
}
