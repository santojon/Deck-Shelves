import { TAB_ICON_MARKUP } from "@deck-shelves/core/presentation";
import { expect, it } from "vitest";
import manifestIcon from "../../../assets/tab-icon.svg?raw";

const shapes = (svg: string) =>
  Array.from(svg.matchAll(/<rect\s+([^>]*?)\s*\/?>/g), (rect) => rect[1].replace(/\s+/g, " "));

it("gives the loader's manifest the icon the core draws in the panel", () => {
  expect(shapes(manifestIcon)).toHaveLength(4);
  expect(shapes(manifestIcon)).toEqual(shapes(TAB_ICON_MARKUP));
});
