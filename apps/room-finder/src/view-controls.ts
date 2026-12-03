// Two buttons for the view of the plan: one zooms in on the visitor and
// keeps them in the middle while they walk, the other fits the whole plan
// again. They are two plain buttons, not a switch: the kit ends
// following when the plan is dragged and has no way to ask whether it still
// follows, so a switch could show the wrong state. Pure of globals: the
// document, the view handle and the canvas size are passed in.
import { isViewError } from "@kit/index.js";
import type { FullMapHandle } from "@kit/index.js";

import type { ControlDocument, ControlLiveRegion, ControlNode } from "./control-dom.js";
import { followLabel, followStarted, viewNotice, wholeFloorLabel, wholeFloorShown } from "./voice.js";

/** How many metres of floor the followed view shows across the canvas. */
export const FOLLOW_SPAN_M = 25;

export interface ViewControlsOptions {
  doc: ControlDocument;
  /** The existing #position-controls landmark. */
  container: ControlNode;
  /** The view of the plan, or undefined when it could not start. */
  handle: () => Pick<FullMapHandle, "getView" | "zoomAt" | "fit" | "follow"> | undefined;
  /** The CSS size of the canvas now. */
  canvasSize: () => { width: number; height: number };
  liveRegion: ControlLiveRegion;
}

export interface ViewControls {
  follow: ControlNode;
  wholeFloor: ControlNode;
}

export function wireViewControls(options: ViewControlsOptions): ViewControls {
  const { doc, container, handle, canvasSize, liveRegion } = options;

  /** Says a refusal of the view in plain words; true when there was one. */
  function refused(result: unknown): boolean {
    if (!isViewError(result)) return false;
    liveRegion.textContent = viewNotice(result.message);
    return true;
  }

  const follow = doc.createElement("button");
  follow.type = "button";
  follow.id = "follow-me";
  follow.textContent = followLabel();
  follow.addEventListener("click", () => {
    const view = handle();
    if (view === undefined) return;
    const now = view.getView();
    if (refused(now)) return;
    const { width, height } = canvasSize();
    const zoom = (now as { zoom: number }).zoom;
    const wanted = width / FOLLOW_SPAN_M;
    // Only ever zoom in: a visitor who is already closer keeps their zoom.
    if (zoom > 0 && wanted > zoom && refused(view.zoomAt({ x: width / 2, y: height / 2 }, wanted / zoom))) return;
    if (refused(view.follow())) return;
    liveRegion.textContent = followStarted();
  });

  const wholeFloor = doc.createElement("button");
  wholeFloor.type = "button";
  wholeFloor.id = "whole-floor";
  wholeFloor.textContent = wholeFloorLabel();
  wholeFloor.addEventListener("click", () => {
    const view = handle();
    if (view === undefined) return;
    if (refused(view.fit())) return;
    liveRegion.textContent = wholeFloorShown();
  });

  const row = doc.createElement("div");
  row.id = "view-controls";
  row.append(follow, wholeFloor);
  container.append(row);
  return { follow, wholeFloor };
}
