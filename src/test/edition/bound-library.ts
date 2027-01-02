// The library binding over a stand-in client and a stand-in backend.
import { clientOf } from "../../client/client";
import { libraryPort } from "../../ports/library";
import type { PageMoves } from "../../ports/navigation";
import type { PowerGuard } from "../../ports/power";
import { type FakeClientOptions, type FakeOverview, fakeBackend, fakeClient } from "./fake-client";
import { quietLog } from "./fake-loader";

type Answers = NonNullable<Parameters<typeof fakeBackend>[0]>;

// A backend that reads nothing from the disk, as on a system without the client's library files.
export const NO_DISK: Answers = {
  get_library_locations: () => ({ supported: false, libraries: [], appLibrary: {} }),
  get_shortcut_tags: () => ({ ok: true, tags: {} }),
};

export interface Place {
  /** The client runs on Windows or macOS. */
  desktop?: boolean;
  /** What the backend answers, by method. */
  backend?: Answers;
  /** What holds the library's own loading while a game runs. */
  guard?: PowerGuard;
  /** More of what the client's global object holds. */
  scope?: Record<string, unknown>;
}

const NO_MOVES: Pick<PageMoves, "open"> = { open() {} };

/** What the binding is made over, with a navigation that opens nothing unless one is given. */
export function sources(
  fake: ReturnType<typeof fakeClient>,
  navigation = NO_MOVES,
  place: Place = {},
) {
  const backend = fakeBackend(place.backend ?? NO_DISK);
  return {
    backend,
    from: {
      client: clientOf(fake.scope),
      navigation,
      desktop: place.desktop === true,
      call: backend.call,
      account: () => fake.state.account,
      guard: place.guard,
    },
  };
}

export function library(options: FakeClientOptions = {}, place: Place = {}) {
  const fake = fakeClient(options);
  Object.assign(fake.scope, place.scope);
  const navigation: string[] = [];
  const navigate = { open: (path: string) => void navigation.push(path) };
  const { backend, from } = sources(fake, navigate, place);
  return { fake, backend, navigation, ...libraryPort(from, quietLog) };
}

export const game = (more: Record<string, unknown> = {}): FakeOverview => ({
  appid: 10,
  display_name: "Aurora Drift",
  app_type: 1,
  GetGameID: () => "10",
  ...more,
});

/** Lets what the backend was asked be answered: a few turns, as its calls pass through a few hands. */
export async function answered(): Promise<void> {
  for (let turn = 0; turn < 10; turn += 1) await Promise.resolve();
}
