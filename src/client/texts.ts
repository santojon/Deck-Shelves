// The client's own texts, by token: in the user's language, and in the one it falls back to.
import { methodOf } from "../ports/shape";
import { textOf, tried } from "./values";

const READERS = ["LocalizeString", "LocalizeStringFromFallback"];

// An unknown token comes back empty, or as the token itself.
function read(texts: unknown, reader: string, token: string): string | undefined {
  const text = textOf(tried(() => methodOf(texts, reader)?.(token)))?.trim();
  return text && !text.startsWith("#") ? text : undefined;
}

/** A token's text in the user's language and in the fallback one, each once. */
export const textsFor = (texts: unknown, token: string): string[] =>
  Array.from(new Set(READERS.flatMap((reader) => read(texts, reader, token) ?? [])));

/** A token's text in the user's language, else in the fallback one. */
export const textFor = (texts: unknown, token: string): string | undefined =>
  textsFor(texts, token)[0];
