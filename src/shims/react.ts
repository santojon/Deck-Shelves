// The client's React and React DOM, which the plugin draws with: `react` and `react/jsx-runtime`
// resolve to the UI library's stand-ins, bound here before anything draws. Without the client's
// React DOM the panels still draw with its React, and the Home's area finds no way to draw.
import { createClientReact } from "@open-gaming-tools/steam";
import { bindClientReact, bindHostReact } from "@shelveslabs/ui/host-react";

const client = createClientReact();

if (!bindClientReact(client)) {
  const react = client.react();
  if (!react) throw new Error("Deck Shelves: React global is not available in the Deck runtime.");
  bindHostReact(react);
}
