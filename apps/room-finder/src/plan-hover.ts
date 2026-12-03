// Hover on the floor plan with a mouse: over a Room the pointer becomes a
// hand and a line under the plan names the Room, so a visitor sees that a
// Room can be clicked before clicking. Pure of globals: the canvas, the line
// and the hit test are passed in. A touch or a pen does not hover, and the
// keyboard has the kit's own place focus, so only the mouse is followed.
import { hoverLine, kindLabel } from "./voice.js";

export interface HoverEvent {
  pointerType?: string;
  offsetX?: number;
  offsetY?: number;
}

export interface HoverCanvas {
  style: { cursor: string };
  addEventListener(type: string, handler: (event: HoverEvent) => void): void;
}

export interface PlanHoverOptions {
  canvas: HoverCanvas;
  /** The line under the plan; only its text is written. */
  line: { textContent: string | null };
  rooms: readonly { id: string; name: string; category: string }[];
  /** The id of the Room under a point of the canvas (CSS pixels), if any. */
  placeAt: (x: number, y: number) => string | undefined;
}

export function wirePlanHover(options: PlanHoverOptions): void {
  const { canvas, line, rooms, placeAt } = options;
  let shown: string | undefined;

  function show(roomId: string | undefined): void {
    if (roomId === shown) return;
    shown = roomId;
    const room = roomId === undefined ? undefined : rooms.find((r) => r.id === roomId);
    canvas.style.cursor = room === undefined ? "" : "pointer";
    line.textContent = room === undefined ? "" : hoverLine(room.name, kindLabel(room.category));
  }

  canvas.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse" || event.offsetX === undefined || event.offsetY === undefined) return;
    show(placeAt(event.offsetX, event.offsetY));
  });
  canvas.addEventListener("pointerleave", () => show(undefined));
}
