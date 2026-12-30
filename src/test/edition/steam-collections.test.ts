import type { CollectionChange, CollectionEditor } from "@open-gaming-tools/steam";
import { describe, expect, it, vi } from "vitest";
import { steamCollectionsPort } from "../../ports/steam-collections";

const DONE: CollectionChange = { ok: true, result: "done", id: "uc-1" };
const REFUSED: CollectionChange = { ok: false, reason: "name-taken" };

function port(answer: CollectionChange) {
  const order: string[] = [];
  const change = (name: string) => async (...args: unknown[]) => {
    order.push([name, ...args].join(" "));
    return answer;
  };
  const report = vi.fn(() => ({ store: true }));
  const editor = {
    create: change("create"),
    rename: change("rename"),
    add: change("add"),
    remove: change("remove"),
    delete: change("delete"),
    report,
  } as unknown as CollectionEditor;
  return { order, report, port: steamCollectionsPort(editor, () => order.push("answered")) };
}

describe("the user's Steam collections", () => {
  it("are changed by the client's editor, each call once and with what was asked", async () => {
    const { order, port: collections } = port(DONE);
    await collections.create("Couch", [10, 20]);
    await collections.rename("uc-1", "Sofa");
    await collections.add("uc-1", [30]);
    await collections.remove("uc-1", [10]);
    await collections.delete("uc-1");
    expect(order.filter((step) => step !== "answered")).toEqual([
      "create Couch 10,20",
      "rename uc-1 Sofa",
      "add uc-1 30",
      "remove uc-1 10",
      "delete uc-1",
    ]);
  });

  it("are made from a filter with the filter as it was given", async () => {
    const createDynamic = vi.fn(async () => DONE);
    const answered = vi.fn();
    const editor = { createDynamic } as unknown as CollectionEditor;
    const filter = { features: { all: ["deck-verified"] }, tags: { any: [19, 492] } } as const;
    const { createDynamic: make } = steamCollectionsPort(editor, answered);
    expect(await make?.("Verified", filter)).toEqual(DONE);
    expect(createDynamic.mock.calls).toEqual([["Verified", filter]]);
    expect(answered).toHaveBeenCalledTimes(1);
  });

  it("are read again before the answer reaches whoever asked, a refusal included", async () => {
    for (const answer of [DONE, REFUSED]) {
      const { order, port: collections } = port(answer);
      const got = await collections.create("Couch", [10]).then((change) => {
        order.push("told");
        return change;
      });
      expect(got).toEqual(answer);
      expect(order).toEqual(["create Couch 10", "answered", "told"]);
    }
  });

  it("report what the client takes at each ask, and change nothing by it", () => {
    const { order, report, port: collections } = port(DONE);
    collections.report();
    collections.report();
    expect(report).toHaveBeenCalledTimes(2);
    expect(order).toEqual([]);
  });
});
