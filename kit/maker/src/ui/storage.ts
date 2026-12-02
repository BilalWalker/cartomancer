// The browser's key-value storage for the Autosave. Reaching it can throw
// (storage switched off, a private window); then a stand-in keeps nothing and
// refuses every write, so the page shows the not-kept note.

import type { AutosaveStorage } from "../model/autosave.js";

export interface StorageWindow {
  readonly localStorage: AutosaveStorage;
}

export function browserStorage(win: StorageWindow): AutosaveStorage {
  try {
    return win.localStorage;
  } catch {
    return {
      getItem: () => null,
      setItem: () => {
        throw new Error("storage-unavailable");
      },
      removeItem: () => undefined,
    };
  }
}
