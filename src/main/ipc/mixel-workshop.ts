import type { mixelWorkshop } from "../core/mixel-workshop.ts";
import type { IpcHandle } from "./registrar.ts";

import type { mixelLibrary } from "../core/mixel-library.ts";

export function registerMixelWorkshopIpc(handle: IpcHandle, workshop: ReturnType<typeof mixelWorkshop>, library: ReturnType<typeof mixelLibrary>): void {
  handle("studio:mixel-library.catalog", library.catalog);
  handle("studio:mixel-library.view", library.show);
  handle("studio:mixel-account.sign-in", workshop.open);
  handle("studio:mixel-account.read", workshop.read);
  handle("studio:mixel-account.membership", p => workshop.membership(p.owner));
  handle("studio:mixel-account.friends", p => workshop.friends(p.owner));
  handle("studio:mixel-account.sign-out", async () => { library.close(); return workshop.signOut(); });
  handle("studio:mixel-account.poll", workshop.poll);
  handle("studio:mixel-account.cancel", workshop.cancel);
}
