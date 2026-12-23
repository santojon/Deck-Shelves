// The client's own texts, by token: in the user's language, and in the one it falls back to.
import type { ClientTexts } from "@open-gaming-tools/steam";

/** A token's text in the user's language and in the fallback one, each once. */
export const textsFor = (texts: ClientTexts, token: string): string[] =>
  Array.from(new Set([texts.text(token), texts.fallbackText(token)].flatMap((text) => text ?? [])));

/** A token's text in the user's language, else in the fallback one. */
export const textFor = (texts: ClientTexts, token: string): string | undefined =>
  textsFor(texts, token)[0];
