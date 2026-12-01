// Applies a Route_Link found in the address, on load and in place. Pure of
// DOM and clock: the page passes the fragment, the time and the show callback.
import type { ChoiceOutcome, Game } from "../game.js";

export interface AddressFollowerDeps {
  game: Pick<Game, "applyRouteLink">;
  nowMs: () => number;
  show: (outcome: ChoiceOutcome) => void;
}

export interface AddressFollower {
  /** The page just opened with this fragment: apply it unless it is empty. */
  applyOnLoad(fragment: string): void;
  /** The fragment changed without a reload: apply a Route_Link, else keep the choice. */
  onHashChange(fragment: string): void;
  /** The page wrote this link to the address itself; its fragment is not applied again. */
  noteWritten(link: string | undefined): void;
}

/** The fragment of an address, without the `#`; empty when there is none. */
function fragmentOf(address: string): string {
  const at = address.indexOf("#");
  return at < 0 ? "" : address.slice(at + 1);
}

function hasRouteLinkPart(fragment: string): boolean {
  const params = new URLSearchParams(fragment.startsWith("#") ? fragment.slice(1) : fragment);
  return params.has("from") || params.has("to");
}

export function createAddressFollower(deps: AddressFollowerDeps): AddressFollower {
  let lastWritten = "";
  const apply = (fragment: string): void => {
    deps.show(deps.game.applyRouteLink(fragment, deps.nowMs()));
  };
  return {
    applyOnLoad(fragment) {
      if (fragment !== "") apply(fragment);
    },
    onHashChange(fragment) {
      const body = fragment.startsWith("#") ? fragment.slice(1) : fragment;
      if (!hasRouteLinkPart(body)) return;
      if (body === lastWritten) return;
      apply(fragment);
    },
    noteWritten(link) {
      lastWritten = link === undefined ? "" : fragmentOf(link);
    },
  };
}
