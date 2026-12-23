import { describe, expect, it, vi } from "vitest";
import { earlierRecordsPort } from "../../ports/earlier-records";
import { PREFIX } from "../../ports/storage";

// Records as the 3.4 line leaves them, beside one of this line and one of somebody else.
const KEPT: Record<string, string> = {
  "deck-shelves-account-v1": '{"salt":"00112233445566778899aabbccddeeff"}',
  "ds-history-v1": "[1001,1002]",
  ds_usage_v1: '{"v":1}',
  "ds-pinned-games-v1": "[1003]",
  [`${PREFIX}account-v1`]: '{"salt":"ffeeddccbbaa99887766554433221100"}',
  "other-plugin": "theirs",
};

const storage = () => ({ getItem: vi.fn((key: string) => KEPT[key] ?? null) });

describe("the earlier records", () => {
  it("read a record of the 3.4 line by its own name, as the text stored", async () => {
    const earlier = earlierRecordsPort(storage());
    expect(await earlier.read("ds-history-v1")).toBe("[1001,1002]");
    expect(await earlier.read("ds_usage_v1")).toBe('{"v":1}');
    expect(await earlier.read("deck-shelves-account-v1")).toBe(KEPT["deck-shelves-account-v1"]);
    expect(await earlier.read("ds-temp-queue-v1")).toBeUndefined();
  });

  it("read nothing under a name that line never used, this line's own included", async () => {
    const renderer = storage();
    const earlier = earlierRecordsPort(renderer);
    expect(await earlier.read(`${PREFIX}account-v1`)).toBeUndefined();
    expect(await earlier.read("other-plugin")).toBeUndefined();
    expect(renderer.getItem).not.toHaveBeenCalled();
  });

  it("have no member that writes", () => {
    expect(Object.keys(earlierRecordsPort(storage()))).toEqual(["read"]);
  });
});
