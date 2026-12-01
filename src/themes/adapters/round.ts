import { getAllStyleText, rootVar } from "../detect";
import { focusRingClasses, gamepadDialogClasses } from "../../runtime/host/decky";
import type { ThemeAdapter } from "../types";

// The theme declares its corner radius on the root, which holds whatever the client's class names are.
export function roundThemeRadius(doc: Document): string | null {
  const v = rootVar(doc, "--round-radius-size");
  return /^\d*\.?\d+px$/.test(v) && parseFloat(v) > 0 ? v : null;
}

// For the plugin's own screens, which carry no theme flag: the theme's radius, or the screen's own.
export const THEMED_RADIUS = "var(--round-radius-size)";
export const themedRadius = (fallback: string): string => `var(--round-radius-size, ${fallback})`;

const ROUND_OUTLINE = "calc(var(--round-radius-size) + 2px)";
const HIDDEN_OUTLINE = /\.Focusable:focus\s*\{\s*outline:\s*none;\s*animation:\s*none;?\s*\}\s*\.[\w-]+\s*\{\s*outline:\s*none;\s*animation:\s*none;?\s*\}/;

let ringMemo: { text: string; mode: string | null } | null = null;

// The theme styles Steam's focus ring by class name. When its text names none of this client's classes
// (the theme loader has no names for the client yet), the ring follows the theme's outline option here.
export function roundRingMode(): string | null {
  const text = getAllStyleText();
  if (ringMemo?.text === text) return ringMemo.mode;
  let mode: string | null = null;
  if (!text.includes(String(gamepadDialogClasses.Button))) {
    if (text.includes(ROUND_OUTLINE)) mode = "round";
    else if (HIDDEN_OUTLINE.test(text)) mode = "hidden";
  }
  ringMemo = { text, mode };
  return mode;
}

export const roundTheme: ThemeAdapter = {
  id: "round",
  label: "Round",
  scope: "document",
  flags: ["data-ds-round", "data-ds-round-ring"],
  read: (doc) => {
    const on = !!roundThemeRadius(doc);
    return { "data-ds-round": on ? "1" : null, "data-ds-round-ring": on ? roundRingMode() : null };
  },
  css: () => `
    [data-ds-round-ring="round"] .${focusRingClasses.FocusRing} {
      border-radius: calc(var(--round-radius-size) + 2px);
    }
    [data-ds-round-ring="hidden"] .${focusRingClasses.FocusRing} {
      outline: none;
      animation: none;
    }
  `,
};
