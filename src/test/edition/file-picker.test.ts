import { describe, expect, it, vi } from "vitest";
import { filePickerPort, type Picker } from "../../ports/file-picker";

// A picker that answers each call in turn from `answers`; a function answer is called instead.
function pickerOf(...answers: unknown[]) {
  const calls: unknown[][] = [];
  const pick: Picker = vi.fn(async (...args: unknown[]) => {
    calls.push(args);
    const answer = answers[calls.length - 1];
    return typeof answer === "function" ? answer() : answer;
  });
  return { pick, calls };
}

const refuse = () => {
  throw new Error("refused");
};

describe("the file picker", () => {
  it("is left out without the loader's picker", () => {
    expect(filePickerPort(undefined)).toBeUndefined();
  });

  it("asks for a settings file in the long form first, filtered by its extension", async () => {
    const { pick, calls } = pickerOf("/home/deck/Desktop/shelves.json");
    const port = filePickerPort(pick);
    const path = await port?.pickFile({ start: "/home/deck/Desktop", extensions: ["json"] });
    expect(path).toBe("/home/deck/Desktop/shelves.json");
    const long = [0, "/home/deck/Desktop", true, true, undefined, ["json"], false, false];
    expect(calls).toEqual([long]);
  });

  it("lists only full backups when the core asks for them", async () => {
    const { pick, calls } = pickerOf({ realpath: "/home/deck/Documents/deck-shelves.slvault" });
    const start = "/home/deck";
    const path = await filePickerPort(pick)?.pickFile({ start, extensions: ["slvault"] });
    expect(path).toBe("/home/deck/Documents/deck-shelves.slvault");
    expect(calls).toEqual([[0, "/home/deck", true, true, undefined, ["slvault"], false, false]]);
  });

  it("lets an image be any file, and tries shorter forms while one answers nothing", async () => {
    const { pick, calls } = pickerOf(undefined, refuse, { realpath: "/pics/cover.webp" });
    const path = await filePickerPort(pick)?.pickFile({
      start: "/pics",
      extensions: ["png", "jpg"],
    });
    expect(path).toBe("/pics/cover.webp");
    expect(calls).toEqual([
      [0, "/pics", true, true, undefined, ["png", "jpg"], false, true],
      [0, "/pics", true, true],
      [0, "/pics"],
    ]);
  });

  it("reads the path under the names the picker has given it, or from a list", async () => {
    const named = [{ path: "/a" }, { strPath: "/a" }, { file_path: "/a" }];
    for (const answer of [...named, ["/a"], [{ filepath: "/a" }]]) {
      const { pick } = pickerOf(answer);
      const path = await filePickerPort(pick)?.pickFile({ start: "/", extensions: ["json"] });
      expect(path).toBe("/a");
    }
  });

  it("answers none when every form is cancelled or refused", async () => {
    const { pick, calls } = pickerOf(undefined, refuse);
    const path = await filePickerPort(pick)?.pickFile({ start: "/", extensions: ["json"] });
    expect(path).toBeUndefined();
    expect(calls).toHaveLength(2);
  });

  it("asks for a folder in the long form, then the short one", async () => {
    const { pick, calls } = pickerOf({}, "/media/card");
    expect(await filePickerPort(pick)?.pickFolder({ start: "/media" })).toBe("/media/card");
    expect(calls).toEqual([
      [1, "/media", false, true, undefined, undefined, false, false],
      [1, "/media"],
    ]);
  });

  it("survives a picker that throws before it answers", async () => {
    const pick: Picker = () => {
      throw new Error("not here");
    };
    expect(await filePickerPort(pick)?.pickFolder()).toBeUndefined();
  });
});
