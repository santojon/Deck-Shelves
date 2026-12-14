// The loader's entry: it calls the default export once for each load of the plugin.
import "./shims/react";
import { definePlugin } from "@host/api";
import { startEdition } from "./edition";
import { loaderOf } from "./ports/loader";

export default definePlugin((api?: unknown) => startEdition(loaderOf(api)));
