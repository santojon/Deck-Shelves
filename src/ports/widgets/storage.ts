// The free space of each library folder, as the client reads its drive.
import type { FolderSpace, LibraryFolder, Logger } from "@deck-shelves/core";
import type { InstallFolder } from "@open-gaming-tools/steam";
import type { Client } from "../../client/client";
import { answered, held } from "../../client/values";
import type { Call } from "../device/system";
import { namedBy } from "../library";
import { type Folder, placement } from "../library/backend";

const pathOf = (path: string | undefined) => path?.replace(/[/\\]+$/, "");

type Known = Pick<LibraryFolder, "id" | "name">;

function spaceOf(folder: InstallFolder, known: Known | undefined): FolderSpace[] {
  const { freeBytes, mounted } = folder;
  if (freeBytes === undefined || mounted === false) return [];
  const id = known?.id ?? String(folder.index);
  const name = known?.name ?? folder.label ?? folder.drive ?? folder.path ?? id;
  return [held({ id, name, freeBytes, totalBytes: folder.capacityBytes })];
}

/** Each folder has the library's name for it, or the client's where the backend told none. */
export function storageOf(client: Pick<Client, "installFolders" | "texts">, call: Call, log: Logger) {
  const named = namedBy(client.texts);
  const placed = async (): Promise<readonly Folder[]> => {
    try {
      return (await placement(call)).folders;
    } catch (error) {
      log.warn("the folders' names were not read", { error: String(error) });
      return [];
    }
  };
  return async (): Promise<readonly FolderSpace[] | undefined> => {
    if (!client.installFolders.report().store) return undefined;
    const folders = answered(client.installFolders.list(), "folders");
    const known = new Map((await placed()).map((folder) => [pathOf(folder.path), named(folder)]));
    return folders.flatMap((folder) => spaceOf(folder, known.get(pathOf(folder.path))));
  };
}
