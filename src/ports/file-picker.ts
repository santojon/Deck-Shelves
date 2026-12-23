// A file or a folder the user picks through the loader's picker, where the core's own picker has no
// folders to list. The picker takes the kind first (0 a file, 1 a folder) and where to start; its
// longer form also says what it lists and filters by extension. Each form is tried in turn.
import type { FilePickerPort } from "@deck-shelves/core";
import { textOf } from "../client/values";
import { memberOf } from "./shape";

export type Picker = (...args: unknown[]) => Promise<unknown>;

const FILE = 0;
const FOLDER = 1;
// The fields the picker's answer has named the path under.
const PATH_FIELDS = ["realpath", "path", "strPath", "filepath", "file_path", "selectedPath"];
// An image may be any file the user points at; another kind of file only the extensions asked for.
const IMAGES = new Set(["png", "jpg", "jpeg", "webp", "gif", "bmp"]);

function pathIn(answer: unknown): string | undefined {
  if (Array.isArray(answer)) return pathIn(answer[0]);
  if (typeof answer === "string") return textOf(answer);
  const field = PATH_FIELDS.find((name) => memberOf(answer, name) != null);
  return field === undefined ? undefined : textOf(String(memberOf(answer, field)));
}

// The first form that answers a path; one that throws or answers none counts as none.
async function firstPath(pick: Picker, forms: readonly unknown[][]): Promise<string | undefined> {
  for (const form of forms) {
    const answer = await Promise.resolve()
      .then(() => pick(...form))
      .catch(() => undefined);
    const path = pathIn(answer);
    if (path) return path;
  }
  return undefined;
}

function fileForms(start: string, extensions: readonly string[] | undefined): unknown[][] {
  const images = extensions?.some((extension) => IMAGES.has(extension)) === true;
  const long = [FILE, start, true, true, undefined, extensions, false, images];
  return images ? [long, [FILE, start, true, true], [FILE, start]] : [long, [FILE, start]];
}

/** The port over the loader's picker; none without one. */
export function filePickerPort(pick: Picker | undefined): FilePickerPort | undefined {
  if (!pick) return undefined;
  return {
    pickFile: (options = {}) => firstPath(pick, fileForms(options.start ?? "", options.extensions)),
    pickFolder: ({ start = "" } = {}) =>
      firstPath(pick, [
        [FOLDER, start, false, true, undefined, undefined, false, false],
        [FOLDER, start],
      ]),
  };
}
